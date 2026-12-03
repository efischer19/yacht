import { describe, expect, it, vi } from 'vitest';
import { createGame, PRESET_CLASSIC_13, rollDice, scoreCategory } from '../engine';
import {
  loadLlmProfiles,
  normalizeOpenAiCompletionsUrl,
  saveLlmProfiles,
  type LlmProfile,
} from '../types/llm';
import {
  createLlmOpponentAgent,
  parseJsonFromLlmText,
  testOpenAiConnection,
  type ChromeLanguageModelApi,
} from './llmAdapter';

const OPENAI_PROFILE: LlmProfile = {
  id: 'local-ollama',
  name: 'Local Ollama',
  backend: 'openai-compat',
  baseUrl: 'http://localhost:11434',
  model: 'llama3.2',
  timeoutMs: 5000,
};

const CHROME_PROFILE: LlmProfile = {
  id: 'chrome-builtin',
  name: 'Chrome Prompt API',
  backend: 'chrome-prompt',
  timeoutMs: 5000,
};

function makeFetchMock(responses: ReadonlyArray<string | Error>): typeof fetch {
  let idx = 0;
  return vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const next = responses[idx++] ?? responses[responses.length - 1]!;
    if (next instanceof Error) {
      throw next;
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: next } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as unknown as typeof fetch;
}

describe('LLM adapter & profiles', () => {
  it('normalizes OpenAI-compatible URLs cleanly', () => {
    expect(normalizeOpenAiCompletionsUrl('http://localhost:11434')).toBe(
      'http://localhost:11434/v1/chat/completions',
    );
    expect(normalizeOpenAiCompletionsUrl('http://localhost:11434/v1/')).toBe(
      'http://localhost:11434/v1/chat/completions',
    );
    expect(normalizeOpenAiCompletionsUrl('https://api.example.com/v1/chat/completions')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
  });

  it('persists and filters valid LLM profiles in storage', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    saveLlmProfiles([OPENAI_PROFILE, CHROME_PROFILE], storage);
    expect(loadLlmProfiles(storage)).toEqual([OPENAI_PROFILE, CHROME_PROFILE]);
  });

  it('parses direct JSON and fenced JSON outputs', () => {
    expect(parseJsonFromLlmText('{"action":"score","categoryId":"chance","columnIndex":0}')).toEqual({
      ok: true,
      data: { action: 'score', categoryId: 'chance', columnIndex: 0 },
    });
    expect(
      parseJsonFromLlmText('```json\n{"action":"reroll","holdMask":[true,false,false,false,false]}\n```'),
    ).toEqual({
      ok: true,
      data: { action: 'reroll', holdMask: [true, false, false, false, false] },
    });
    expect(parseJsonFromLlmText('not json at all').ok).toBe(false);
  });

  it('returns valid TurnDecision and commentary on OpenAI-compat response', async () => {
    const state = rollDice(
      createGame({ seed: 'llm-valid', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const onFallback = vi.fn();
    const fetchMock = makeFetchMock([
      '```json\n{"action":"reroll","holdMask":[true,false,true,false,false],"commentary":"Chasing a big upper score!"}\n```',
    ]);

    const agent = createLlmOpponentAgent({
      profile: OPENAI_PROFILE,
      seatName: 'Llama Bot',
      persona: 'Bold strategist',
      onFallback,
      fetchImpl: fetchMock,
    });

    const decision = await agent.chooseAction(state, 0, new AbortController().signal);
    expect(decision).toEqual({
      action: 'reroll',
      holdMask: [true, false, true, false, false],
      commentary: 'Chasing a big upper score!',
    });
    expect(onFallback).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once on malformed JSON and succeeds when retry is valid', async () => {
    const state = rollDice(
      createGame({ seed: 'llm-retry', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const onFallback = vi.fn();
    const fetchMock = makeFetchMock([
      'I think I will keep the sixes!',
      '{"action":"score","categoryId":"chance","columnIndex":0,"commentary":"Fixed JSON!"}',
    ]);

    const agent = createLlmOpponentAgent({
      profile: OPENAI_PROFILE,
      seatName: 'Retry Bot',
      onFallback,
      fetchImpl: fetchMock,
    });

    const decision = await agent.chooseAction(state, 0, new AbortController().signal);
    expect(decision).toEqual({
      action: 'score',
      categoryId: 'chance',
      columnIndex: 0,
      commentary: 'Fixed JSON!',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('falls back to cpu-greedy after two illegal category responses', async () => {
    let state = rollDice(
      createGame({ seed: 'llm-illegal', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    state = scoreCategory(state, PRESET_CLASSIC_13, 'chance', 0).state;
    state = rollDice(state, PRESET_CLASSIC_13);

    const onFallback = vi.fn();
    const fetchMock = makeFetchMock([
      '{"action":"score","categoryId":"chance","columnIndex":0}',
      '{"action":"score","categoryId":"made-up-category","columnIndex":0}',
    ]);

    const agent = createLlmOpponentAgent({
      profile: OPENAI_PROFILE,
      seatName: 'Hallucinator',
      onFallback,
      fetchImpl: fetchMock,
    });

    const decision = await agent.chooseAction(state, 0, new AbortController().signal);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(decision.action === 'reroll' || decision.action === 'score').toBe(true);
  });

  it('falls back to cpu-greedy on network errors without stalling', async () => {
    const state = rollDice(
      createGame({ seed: 'llm-neterr', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const onFallback = vi.fn();
    const fetchMock = makeFetchMock([new Error('Failed to fetch')]);

    const agent = createLlmOpponentAgent({
      profile: OPENAI_PROFILE,
      seatName: 'Offline Bot',
      onFallback,
      fetchImpl: fetchMock,
    });

    const decision = await agent.chooseAction(state, 0, new AbortController().signal);
    expect(onFallback).toHaveBeenCalledWith('Failed to fetch');
    expect(decision.action === 'reroll' || decision.action === 'score').toBe(true);
  });

  it('supports Chrome Built-in Prompt API with responseConstraint and handles unavailable fallback', async () => {
    const state = rollDice(
      createGame({ seed: 'chrome-api', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const destroy = vi.fn();
    const promptFn = vi.fn(async () =>
      JSON.stringify({
        action: 'score',
        categoryId: 'chance',
        columnIndex: 0,
        commentary: 'On-device Gemini Nano!',
      }),
    );
    const mockApi: ChromeLanguageModelApi = {
      availability: vi.fn(async () => 'available' as const),
      create: vi.fn(async () => ({ prompt: promptFn, destroy })),
    };

    const onFallback = vi.fn();
    const agent = createLlmOpponentAgent({
      profile: CHROME_PROFILE,
      seatName: 'Nano Bot',
      onFallback,
      languageModelApi: mockApi,
    });

    const decision = await agent.chooseAction(state, 0, new AbortController().signal);
    expect(decision).toEqual({
      action: 'score',
      categoryId: 'chance',
      columnIndex: 0,
      commentary: 'On-device Gemini Nano!',
    });
    expect(promptFn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        responseConstraint: expect.objectContaining({ anyOf: expect.any(Array) }),
      }),
    );
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(onFallback).not.toHaveBeenCalled();

    // Unavailable Chrome Prompt API falls back cleanly
    const unavailableApi: ChromeLanguageModelApi = {
      availability: vi.fn(async () => 'unavailable' as const),
      create: vi.fn(),
    };
    const onFallback2 = vi.fn();
    const agent2 = createLlmOpponentAgent({
      profile: CHROME_PROFILE,
      seatName: 'Nano Bot',
      onFallback: onFallback2,
      languageModelApi: unavailableApi,
    });
    await agent2.chooseAction(state, 0, new AbortController().signal);
    expect(onFallback2).toHaveBeenCalledTimes(1);
  });

  it('propagates AbortSignal cancellation without invoking fallback', async () => {
    const state = rollDice(
      createGame({ seed: 'llm-abort', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const onFallback = vi.fn();
    const ac = new AbortController();
    ac.abort();

    const agent = createLlmOpponentAgent({
      profile: OPENAI_PROFILE,
      seatName: 'Abort Bot',
      onFallback,
      fetchImpl: makeFetchMock(['{"action":"score","categoryId":"chance","columnIndex":0}']),
    });

    await expect(agent.chooseAction(state, 0, ac.signal)).rejects.toThrow(/Aborted/);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('tests OpenAI-compatible connection with clear feedback', async () => {
    const ok = await testOpenAiConnection(
      OPENAI_PROFILE,
      new AbortController().signal,
      makeFetchMock(['{"ok":true}']),
    );
    expect(ok.ok).toBe(true);

    const fail = await testOpenAiConnection(
      OPENAI_PROFILE,
      new AbortController().signal,
      makeFetchMock([new Error('CORS blocked')]),
    );
    expect(fail.ok).toBe(false);
    expect(fail.message).toContain('CORS');
  });
});
