import {
  computeColumnTotals,
  getLegalScoreCells,
  getRollsRemaining,
  hydrateRuleset,
  type GameState,
  type LegalScoreCell,
  type RulesetConfig,
} from '../engine';
import {
  normalizeOpenAiCompletionsUrl,
  type LlmProfile,
} from '../types/llm';
import { chooseGreedyDecision } from './greedy';
import { validateTurnDecision, type OpponentAgent, type TurnDecision } from './types';

export type ChromeLanguageModelAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable';

export interface ChromeLanguageModelSession {
  prompt(
    input: string,
    options?: {
      readonly responseConstraint?: Record<string, unknown>;
      readonly signal?: AbortSignal;
    },
  ): Promise<string>;
  destroy?: () => void;
}

export interface ChromeLanguageModelApi {
  availability(): Promise<ChromeLanguageModelAvailability>;
  create(options?: {
    readonly initialPrompts?: ReadonlyArray<{ readonly role: 'system' | 'user' | 'assistant'; readonly content: string }>;
    readonly signal?: AbortSignal;
  }): Promise<ChromeLanguageModelSession>;
}

declare global {
  interface Window {
    LanguageModel?: ChromeLanguageModelApi;
  }
}

export async function getChromePromptAvailability(
  api?: ChromeLanguageModelApi,
): Promise<ChromeLanguageModelAvailability> {
  const target = api ?? (typeof window !== 'undefined' ? window.LanguageModel : undefined);
  if (!target || typeof target.availability !== 'function') {
    return 'unavailable';
  }
  try {
    return await target.availability();
  } catch {
    return 'unavailable';
  }
}

export function buildDecisionJsonSchema(
  config: RulesetConfig,
  legalCells: readonly LegalScoreCell[],
  rollsRemaining: number,
): Record<string, unknown> {
  const scoreVariant = {
    type: 'object',
    additionalProperties: false,
    required: ['action', 'categoryId', 'columnIndex'],
    properties: {
      action: { const: 'score' },
      categoryId: {
        type: 'string',
        enum: Array.from(new Set(legalCells.map((c) => c.categoryId))),
      },
      columnIndex: {
        type: 'integer',
        minimum: 0,
        maximum: Math.max(0, config.columns.length - 1),
      },
      commentary: { type: 'string', maxLength: 140 },
    },
  };

  if (rollsRemaining <= 0) {
    return scoreVariant;
  }

  const rerollVariant = {
    type: 'object',
    additionalProperties: false,
    required: ['action', 'holdMask'],
    properties: {
      action: { const: 'reroll' },
      holdMask: {
        type: 'array',
        items: { type: 'boolean' },
        minItems: config.diceCount,
        maxItems: config.diceCount,
      },
      commentary: { type: 'string', maxLength: 140 },
    },
  };

  return {
    anyOf: [rerollVariant, scoreVariant],
  };
}

export function buildLlmPrompts(
  state: GameState,
  config: RulesetConfig,
  seatName: string,
  persona?: string,
): { readonly systemPrompt: string; readonly userPrompt: string } {
  const legalCells = getLegalScoreCells(state, config);
  const rollsRemaining = getRollsRemaining(state, config);
  const scorecard = state.scorecards[state.currentPlayerIndex]!;
  const col0Totals = computeColumnTotals(scorecard, config, 0);

  const personaLine =
    persona && persona.trim().length > 0
      ? `Play style / persona: ${persona.trim()}. Reflect it subtly in your strategy and brief commentary.`
      : 'Play smartly to maximize your total score.';

  const systemPrompt = [
    `You are "${seatName}", playing the dice-scorecard game Yacht (${config.name}, ${config.diceCount}d${config.dieSides}).`,
    personaLine,
    'Respond with ONLY a single valid JSON object and no prose outside JSON.',
    rollsRemaining > 0
      ? `Valid formats:\n1) {"action":"reroll","holdMask":[/* ${config.diceCount} booleans: true=keep die, false=reroll */],"commentary":"short 1-sentence quip"}\n2) {"action":"score","categoryId":"<open category id>","columnIndex":<0..${config.columns.length - 1}>,"commentary":"short 1-sentence quip"}`
      : `You have 0 rolls remaining and MUST score now.\nValid format:\n{"action":"score","categoryId":"<open category id>","columnIndex":<0..${config.columns.length - 1}>,"commentary":"short 1-sentence quip"}`,
  ].join('\n');

  const legalLines = legalCells.map((cell) => {
    const cat = config.categories.find((c) => c.id === cell.categoryId);
    const colNote = config.columns.length > 1 ? ` col=${cell.columnIndex}(${config.columns[cell.columnIndex]})` : '';
    const bonusNote = cell.triggersMultiYachtBonus
      ? ` +${config.multiYachtBonusPoints} multi-yacht bonus`
      : '';
    const jokerNote = cell.isJoker ? ' [JOKER]' : '';
    return `- ${cell.categoryId}${colNote}: scores ${cell.score} pts now${bonusNote}${jokerNote} — ${cat?.description ?? ''}`;
  });

  const upperProgress =
    config.upperBonusThreshold !== null
      ? `Upper subtotal (col 0): ${col0Totals.upperSum}/${config.upperBonusThreshold} for +${config.upperBonusPoints} bonus.`
      : 'Upper bonus: none.';

  const bankedNote = config.bankUnusedRolls
    ? `Banked rolls: ${scorecard.bankedRolls} (unused rolls carry over).`
    : '';

  const userPrompt = [
    `Current dice (indices 0..${config.diceCount - 1}): [${state.dice.join(', ')}]`,
    `Rolls remaining this turn: ${rollsRemaining}`,
    upperProgress,
    bankedNote,
    'Legal open categories:',
    ...legalLines,
    'Choose your best legal action now.',
  ]
    .filter((line) => line.length > 0)
    .join('\n');

  return { systemPrompt, userPrompt };
}

export function parseJsonFromLlmText(rawText: string): { readonly ok: true; readonly data: unknown } | { readonly ok: false; readonly reason: string } {
  const trimmed = rawText.trim();
  const fencedMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fencedMatch ? (fencedMatch[1] ?? '').trim() : trimmed;

  try {
    return { ok: true, data: JSON.parse(candidate) };
  } catch {
    // Attempt extracting the first JSON object block if the model added surrounding text
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return { ok: true, data: JSON.parse(candidate.slice(start, end + 1)) };
      } catch {
        // Fall through to error
      }
    }
    return { ok: false, reason: 'Output was not valid JSON.' };
  }
}

interface ChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

function combineSignals(
  callerSignal: AbortSignal,
  timeoutMs: number,
): {
  readonly signal: AbortSignal;
  readonly isTimedOut: () => boolean;
  readonly cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort(callerSignal.reason ?? new DOMException('Aborted', 'AbortError'));
  };
  if (callerSignal.aborted) {
    onCallerAbort();
  } else {
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('LLM request timed out', 'TimeoutError'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    isTimedOut: () => timedOut,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      callerSignal.removeEventListener('abort', onCallerAbort);
    },
  };
}

async function callOpenAiCompat(
  profile: LlmProfile,
  messages: readonly ChatMessage[],
  signal: AbortSignal,
  fetchImpl: typeof fetch,
): Promise<string> {
  if (!profile.baseUrl || !profile.model) {
    throw new Error('OpenAI-compatible profile requires baseUrl and model.');
  }
  const url = normalizeOpenAiCompletionsUrl(profile.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (profile.apiKey && profile.apiKey.trim().length > 0) {
    headers['Authorization'] = `Bearer ${profile.apiKey.trim()}`;
  }

  const response = await fetchImpl(url, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model: profile.model,
      messages,
      response_format: { type: 'json_object' },
      temperature: 0.4,
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from LLM endpoint`);
  }

  const payload = (await response.json()) as {
    readonly choices?: ReadonlyArray<{
      readonly message?: { readonly content?: string | null };
    }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.trim().length === 0) {
    throw new Error('LLM endpoint returned an empty message.');
  }
  return content;
}

async function callChromePrompt(
  messages: readonly ChatMessage[],
  schema: Record<string, unknown>,
  signal: AbortSignal,
  api?: ChromeLanguageModelApi,
): Promise<string> {
  const target = api ?? (typeof window !== 'undefined' ? window.LanguageModel : undefined);
  if (!target) {
    throw new Error('Chrome Built-in Prompt API (window.LanguageModel) is unavailable.');
  }
  const availability = await target.availability();
  if (availability !== 'available') {
    throw new Error(`Chrome Prompt API status is "${availability}" (not ready).`);
  }

  const systemMsg = messages.find((m) => m.role === 'system');
  const session = await target.create({
    ...(systemMsg ? { initialPrompts: [{ role: 'system', content: systemMsg.content }] } : {}),
    signal,
  });

  try {
    const conversation = messages
      .filter((m) => m.role !== 'system')
      .map((m) => `${m.role === 'assistant' ? 'Previous response' : 'Instruction'}: ${m.content}`)
      .join('\n\n');
    return await session.prompt(conversation, {
      responseConstraint: schema,
      signal,
    });
  } finally {
    session.destroy?.();
  }
}

export interface CreateLlmAgentOptions {
  readonly profile: LlmProfile | undefined;
  readonly seatName: string;
  readonly persona?: string;
  readonly onFallback: (reason: string) => void;
  readonly fetchImpl?: typeof fetch;
  readonly languageModelApi?: ChromeLanguageModelApi;
}

/**
 * Main-thread BYO LLM OpponentAgent with strict legal-move validation,
 * single error-feedback retry, and automatic fallback to cpu-greedy.
 */
export function createLlmOpponentAgent(options: CreateLlmAgentOptions): OpponentAgent {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  return {
    async chooseAction(state: GameState, _seatIndex: number, callerSignal: AbortSignal): Promise<TurnDecision> {
      if (callerSignal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const config = hydrateRuleset(state.rulesetSpec);
      const fallback = (reason: string): TurnDecision => {
        options.onFallback(reason);
        return chooseGreedyDecision(state, config);
      };

      const profile = options.profile;
      if (!profile) {
        return fallback('No LLM profile configured');
      }

      const legalCells = getLegalScoreCells(state, config);
      const rollsRemaining = getRollsRemaining(state, config);
      const schema = buildDecisionJsonSchema(config, legalCells, rollsRemaining);
      const { systemPrompt, userPrompt } = buildLlmPrompts(
        state,
        config,
        options.seatName,
        options.persona,
      );

      const messages: ChatMessage[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ];

      let lastError = 'Invalid LLM output';

      for (let attempt = 0; attempt < 2; attempt++) {
        if (callerSignal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const { signal, isTimedOut, cleanup } = combineSignals(callerSignal, profile.timeoutMs);
        let rawText: string;
        try {
          rawText =
            profile.backend === 'chrome-prompt'
              ? await callChromePrompt(messages, schema, signal, options.languageModelApi)
              : await callOpenAiCompat(profile, messages, signal, fetchImpl);
        } catch (err) {
          cleanup();
          if (callerSignal.aborted && !isTimedOut()) {
            throw new DOMException('Aborted', 'AbortError');
          }
          const detail = isTimedOut()
            ? 'Request timed out'
            : err instanceof Error
              ? err.message
              : 'Network error';
          return fallback(detail);
        } finally {
          cleanup();
        }

        const parsed = parseJsonFromLlmText(rawText);
        if (!parsed.ok) {
          lastError = parsed.reason;
        } else {
          const validated = validateTurnDecision(parsed.data, state, config);
          if (validated.ok) {
            return validated.decision;
          }
          lastError = validated.reason;
        }

        // First attempt failed validation: retry once with explicit error feedback
        if (attempt === 0) {
          messages.push({ role: 'assistant', content: rawText });
          messages.push({
            role: 'user',
            content: `Validation error: ${lastError} Fix this and return ONLY a single valid JSON object matching the legal moves listed above.`,
          });
        }
      }

      return fallback(lastError);
    },
  };
}

export async function testOpenAiConnection(
  profile: LlmProfile,
  signal: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<{ readonly ok: boolean; readonly message: string }> {
  if (!profile.baseUrl || !profile.model) {
    return { ok: false, message: 'Enter both Base URL and Model name first.' };
  }
  const { signal: combined, isTimedOut, cleanup } = combineSignals(
    signal,
    Math.min(profile.timeoutMs, 10_000),
  );
  try {
    await callOpenAiCompat(
      profile,
      [
        { role: 'system', content: 'Reply with JSON {"ok":true}.' },
        { role: 'user', content: 'Ping' },
      ],
      combined,
      fetchImpl,
    );
    return { ok: true, message: `Connected to ${profile.model} successfully.` };
  } catch (err) {
    if (isTimedOut()) {
      return { ok: false, message: 'Connection timed out after 10s.' };
    }
    const detail = err instanceof Error ? err.message : 'Request failed';
    return {
      ok: false,
      message: `${detail}. Check CORS headers (e.g. OLLAMA_ORIGINS=*) and HTTPS mixed-content rules if calling a local HTTP server.`,
    };
  } finally {
    cleanup();
  }
}
