import {
  getLegalScoreCells,
  getRollsRemaining,
  type CategoryId,
  type GameState,
  type RulesetConfig,
} from '../engine';

export type TurnDecision =
  | { readonly action: 'reroll'; readonly holdMask: boolean[]; readonly commentary?: string }
  | {
      readonly action: 'score';
      readonly categoryId: CategoryId;
      readonly columnIndex: number;
      readonly commentary?: string;
    };

export interface OpponentAgent {
  chooseAction(state: GameState, seatIndex: number, signal: AbortSignal): Promise<TurnDecision>;
}

export type ValidationResult =
  | { readonly ok: true; readonly decision: TurnDecision }
  | { readonly ok: false; readonly reason: string };

const MAX_COMMENTARY_LENGTH = 180;

function sanitizeCommentary(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0) return undefined;
  return trimmed.slice(0, MAX_COMMENTARY_LENGTH);
}

export function validateTurnDecision(
  raw: unknown,
  state: GameState,
  config: RulesetConfig,
): ValidationResult {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, reason: 'Response must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const action = obj['action'];
  const commentary = sanitizeCommentary(obj['commentary']);

  if (action === 'reroll') {
    const rollsRemaining = getRollsRemaining(state, config);
    if (rollsRemaining <= 0) {
      return {
        ok: false,
        reason: 'No rolls remaining this turn; you must choose action "score".',
      };
    }
    const holdMask = obj['holdMask'];
    if (
      !Array.isArray(holdMask) ||
      holdMask.length !== config.diceCount ||
      !holdMask.every((v) => typeof v === 'boolean')
    ) {
      return {
        ok: false,
        reason: `holdMask must be a boolean array of length ${config.diceCount}.`,
      };
    }
    return {
      ok: true,
      decision: {
        action: 'reroll',
        holdMask: [...holdMask],
        ...(commentary !== undefined ? { commentary } : {}),
      },
    };
  }

  if (action === 'score') {
    const categoryId = obj['categoryId'];
    const rawCol = obj['columnIndex'];
    if (typeof categoryId !== 'string' || categoryId.length === 0) {
      return { ok: false, reason: 'categoryId must be a non-empty string.' };
    }
    const columnIndex = rawCol === undefined && config.columns.length === 1 ? 0 : rawCol;
    if (
      typeof columnIndex !== 'number' ||
      !Number.isInteger(columnIndex) ||
      columnIndex < 0 ||
      columnIndex >= config.columns.length
    ) {
      return {
        ok: false,
        reason: `columnIndex must be an integer between 0 and ${config.columns.length - 1}.`,
      };
    }
    const legal = getLegalScoreCells(state, config);
    const isLegal = legal.some(
      (cell) => cell.categoryId === categoryId && cell.columnIndex === columnIndex,
    );
    if (!isLegal) {
      const legalSummary = legal
        .map((c) => `${c.categoryId}@col${c.columnIndex}`)
        .join(', ');
      return {
        ok: false,
        reason: `Category "${categoryId}" in column ${columnIndex} is not legal. Legal options: ${legalSummary}.`,
      };
    }
    return {
      ok: true,
      decision: {
        action: 'score',
        categoryId,
        columnIndex,
        ...(commentary !== undefined ? { commentary } : {}),
      },
    };
  }

  return { ok: false, reason: 'action must be either "reroll" or "score".' };
}
