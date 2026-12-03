import {
  deriveRoundRngState,
  deriveSeatRngState,
  isValidRngState,
  rollDiceSlotAligned,
  type FairnessMode,
  type RngState,
} from './rng';
import {
  dehydrateRuleset,
  hydrateRuleset,
  isValidRulesetSpec,
  upperCategoryIdForFace,
  type CategoryId,
  type ColumnMode,
  type RulesetConfig,
  type RulesetSpec,
} from './rulesets';

export interface PlayerScorecard {
  readonly columns: ReadonlyArray<Readonly<Record<CategoryId, number | null>>>;
  readonly multiYachtBonuses: readonly number[];
  readonly bankedRolls: number;
}

export interface GameState {
  readonly seed: string;
  readonly fairness: FairnessMode;
  readonly rulesetSpec: RulesetSpec;
  readonly playerCount: number;
  readonly currentPlayerIndex: number;
  readonly roundIndex: number;
  readonly dice: readonly number[];
  readonly held: readonly boolean[];
  readonly rollsUsed: number;
  readonly turnRng: RngState;
  readonly seatRngs: readonly RngState[];
  readonly scorecards: readonly PlayerScorecard[];
  readonly status: 'playing' | 'finished';
}

export interface CreateGameOptions {
  readonly seed: string;
  readonly ruleset: RulesetConfig;
  readonly playerCount?: number;
  readonly fairness?: FairnessMode;
}

export interface LegalScoreCell {
  readonly categoryId: CategoryId;
  readonly columnIndex: number;
  readonly score: number;
  readonly isJoker: boolean;
  readonly triggersMultiYachtBonus: boolean;
}

export interface ScoreRecord {
  readonly playerIndex: number;
  readonly roundIndex: number;
  readonly categoryId: CategoryId;
  readonly columnIndex: number;
  readonly score: number;
  readonly isJoker: boolean;
  readonly multiYachtBonusAwarded: number;
  readonly dice: readonly number[];
}

export interface ColumnTotals {
  readonly upperSum: number;
  readonly upperBonus: number;
  readonly lowerSum: number;
  readonly multiYachtBonusTotal: number;
  readonly total: number;
}

export interface PlayerTotals {
  readonly columns: readonly ColumnTotals[];
  readonly grandTotal: number;
  readonly filledCount: number;
  readonly totalCells: number;
}

function createEmptyScorecard(config: RulesetConfig): PlayerScorecard {
  const columns = config.columns.map(() => {
    const map: Record<CategoryId, number | null> = {};
    for (const cat of config.categories) {
      map[cat.id] = null;
    }
    return map;
  });
  return {
    columns,
    multiYachtBonuses: config.columns.map(() => 0),
    bankedRolls: 0,
  };
}

export function createGame(options: CreateGameOptions): GameState {
  const playerCount = Math.min(8, Math.max(1, Math.trunc(options.playerCount ?? 1)));
  const fairness: FairnessMode = options.fairness ?? 'shared';
  const rulesetSpec = dehydrateRuleset(options.ruleset);
  const seatRngs = Array.from({ length: playerCount }, (_, idx) =>
    deriveSeatRngState(options.seed, idx),
  );
  const turnRng =
    fairness === 'shared'
      ? deriveRoundRngState(options.seed, 0)
      : (seatRngs[0] as RngState);

  return {
    seed: options.seed,
    fairness,
    rulesetSpec,
    playerCount,
    currentPlayerIndex: 0,
    roundIndex: 0,
    dice: [],
    held: Array.from({ length: options.ruleset.diceCount }, () => false),
    rollsUsed: 0,
    turnRng,
    seatRngs,
    scorecards: Array.from({ length: playerCount }, () => createEmptyScorecard(options.ruleset)),
    status: 'playing',
  };
}

export function getTotalRollsAvailable(state: GameState, config: RulesetConfig): number {
  const scorecard = state.scorecards[state.currentPlayerIndex] as PlayerScorecard;
  return config.rollsPerTurn + (config.bankUnusedRolls ? scorecard.bankedRolls : 0);
}

export function getRollsRemaining(state: GameState, config: RulesetConfig): number {
  if (state.status !== 'playing') return 0;
  return Math.max(0, getTotalRollsAvailable(state, config) - state.rollsUsed);
}

export function rollDice(state: GameState, config: RulesetConfig): GameState {
  if (state.status !== 'playing' || getRollsRemaining(state, config) <= 0) {
    return state;
  }

  const effectiveHeld =
    state.rollsUsed === 0
      ? Array.from({ length: config.diceCount }, () => false)
      : state.held;

  const rolled = rollDiceSlotAligned(
    state.turnRng,
    state.dice,
    effectiveHeld,
    config.diceCount,
    config.dieSides,
  );

  return {
    ...state,
    dice: rolled.dice,
    held: effectiveHeld,
    rollsUsed: state.rollsUsed + 1,
    turnRng: rolled.nextState,
  };
}

export function toggleHold(state: GameState, dieIndex: number, config: RulesetConfig): GameState {
  if (
    state.status !== 'playing' ||
    state.rollsUsed === 0 ||
    getRollsRemaining(state, config) <= 0 ||
    dieIndex < 0 ||
    dieIndex >= state.held.length
  ) {
    return state;
  }
  const nextHeld = state.held.map((h, idx) => (idx === dieIndex ? !h : h));
  return { ...state, held: nextHeld };
}

export function setHoldMask(
  state: GameState,
  holdMask: readonly boolean[],
  config: RulesetConfig,
): GameState {
  if (
    state.status !== 'playing' ||
    state.rollsUsed === 0 ||
    getRollsRemaining(state, config) <= 0 ||
    holdMask.length !== config.diceCount
  ) {
    return state;
  }
  return { ...state, held: [...holdMask] };
}

export function isAllDiceMatching(dice: readonly number[], config: RulesetConfig): boolean {
  if (dice.length !== config.diceCount || dice.length === 0) return false;
  const first = dice[0];
  return dice.every((d) => d === first);
}

function getColumnOpenCandidates(
  columnScores: Readonly<Record<CategoryId, number | null>>,
  mode: ColumnMode,
  config: RulesetConfig,
): CategoryId[] {
  const openIds: CategoryId[] = [];
  for (const cat of config.categories) {
    if (columnScores[cat.id] === null) {
      openIds.push(cat.id);
    }
  }
  if (openIds.length === 0) return [];
  if (mode === 'down') return [openIds[0] as CategoryId];
  if (mode === 'up') return [openIds[openIds.length - 1] as CategoryId];
  return openIds;
}

export function getLegalScoreCells(
  state: GameState,
  config: RulesetConfig,
  playerIndex: number = state.currentPlayerIndex,
): LegalScoreCell[] {
  if (state.status !== 'playing' || state.rollsUsed === 0) {
    return [];
  }

  const scorecard = state.scorecards[playerIndex] as PlayerScorecard;
  const dice = [...state.dice];
  const allMatching = isAllDiceMatching(dice, config);
  const matchingFace = dice[0] as number;
  const matchingUpperId = upperCategoryIdForFace(matchingFace);

  const cells: LegalScoreCell[] = [];

  for (let colIdx = 0; colIdx < config.columns.length; colIdx++) {
    const colMode = config.columns[colIdx] as ColumnMode;
    const colScores = scorecard.columns[colIdx] as Readonly<Record<CategoryId, number | null>>;
    const candidates = getColumnOpenCandidates(colScores, colMode, config);
    if (candidates.length === 0) continue;

    const yachtCellValue = colScores['yacht'];
    const yachtAlreadyFilled = yachtCellValue !== undefined && yachtCellValue !== null;
    const triggersMultiYachtBonus =
      allMatching &&
      config.allowMultiYachtBonus &&
      yachtAlreadyFilled &&
      yachtCellValue > 0;
    const jokerApplies = allMatching && config.jokerRules && yachtAlreadyFilled;

    let allowedIds = candidates;
    if (jokerApplies) {
      if (matchingUpperId && candidates.includes(matchingUpperId)) {
        allowedIds = [matchingUpperId];
      } else {
        const lowerCandidates = candidates.filter((id) => {
          const def = config.categories.find((c) => c.id === id);
          return def?.section === 'lower';
        });
        allowedIds = lowerCandidates.length > 0 ? lowerCandidates : candidates;
      }
    }

    for (const catId of allowedIds) {
      const catDef = config.categories.find((c) => c.id === catId)!;
      const normalScore = catDef.evaluate(dice, config);
      const score =
        jokerApplies && catDef.section === 'lower' && catDef.jokerFixedScore !== undefined
          ? catDef.jokerFixedScore
          : normalScore;

      cells.push({
        categoryId: catId,
        columnIndex: colIdx,
        score,
        isJoker: jokerApplies,
        triggersMultiYachtBonus,
      });
    }
  }

  return cells;
}

export function isScorecardComplete(scorecard: PlayerScorecard, config: RulesetConfig): boolean {
  for (let colIdx = 0; colIdx < config.columns.length; colIdx++) {
    const colScores = scorecard.columns[colIdx] as Readonly<Record<CategoryId, number | null>>;
    for (const cat of config.categories) {
      if (colScores[cat.id] === null) return false;
    }
  }
  return true;
}

export function isGameOver(state: GameState, config: RulesetConfig): boolean {
  return state.scorecards.every((sc) => isScorecardComplete(sc, config));
}

export function scoreCategory(
  state: GameState,
  config: RulesetConfig,
  categoryId: CategoryId,
  columnIndex: number = 0,
): { readonly state: GameState; readonly entry: ScoreRecord } {
  const legalCells = getLegalScoreCells(state, config);
  const chosen = legalCells.find(
    (cell) => cell.categoryId === categoryId && cell.columnIndex === columnIndex,
  );
  if (!chosen) {
    throw new Error(`Illegal score move: category "${categoryId}" in column ${columnIndex}`);
  }

  const playerIndex = state.currentPlayerIndex;
  const currentScorecard = state.scorecards[playerIndex] as PlayerScorecard;
  const totalAvailable = getTotalRollsAvailable(state, config);
  const nextBankedRolls = config.bankUnusedRolls
    ? Math.max(0, totalAvailable - state.rollsUsed)
    : 0;

  const updatedColumns = currentScorecard.columns.map((col, idx) =>
    idx === columnIndex ? { ...col, [categoryId]: chosen.score } : col,
  );
  const updatedMultiBonuses = currentScorecard.multiYachtBonuses.map((count, idx) =>
    idx === columnIndex && chosen.triggersMultiYachtBonus ? count + 1 : count,
  );

  const updatedScorecard: PlayerScorecard = {
    columns: updatedColumns,
    multiYachtBonuses: updatedMultiBonuses,
    bankedRolls: nextBankedRolls,
  };

  const nextScorecards = state.scorecards.map((sc, idx) =>
    idx === playerIndex ? updatedScorecard : sc,
  );

  const nextSeatRngs =
    state.fairness === 'independent'
      ? state.seatRngs.map((rng, idx) => (idx === playerIndex ? state.turnRng : rng))
      : state.seatRngs;

  const finished = nextScorecards.every((sc) => isScorecardComplete(sc, config));
  const nextPlayerIndex = (playerIndex + 1) % state.playerCount;
  const nextRoundIndex = nextPlayerIndex === 0 ? state.roundIndex + 1 : state.roundIndex;
  const nextTurnRng =
    state.fairness === 'shared'
      ? deriveRoundRngState(state.seed, nextRoundIndex)
      : (nextSeatRngs[nextPlayerIndex] as RngState);

  const nextState: GameState = {
    ...state,
    currentPlayerIndex: finished ? playerIndex : nextPlayerIndex,
    roundIndex: finished ? state.roundIndex : nextRoundIndex,
    dice: [],
    held: Array.from({ length: config.diceCount }, () => false),
    rollsUsed: 0,
    turnRng: finished ? state.turnRng : nextTurnRng,
    seatRngs: nextSeatRngs,
    scorecards: nextScorecards,
    status: finished ? 'finished' : 'playing',
  };

  const entry: ScoreRecord = {
    playerIndex,
    roundIndex: state.roundIndex,
    categoryId,
    columnIndex,
    score: chosen.score,
    isJoker: chosen.isJoker,
    multiYachtBonusAwarded: chosen.triggersMultiYachtBonus ? config.multiYachtBonusPoints : 0,
    dice: [...state.dice],
  };

  return { state: nextState, entry };
}

export function computeColumnTotals(
  scorecard: PlayerScorecard,
  config: RulesetConfig,
  columnIndex: number,
): ColumnTotals {
  const colScores = scorecard.columns[columnIndex] as Readonly<Record<CategoryId, number | null>>;
  let upperSum = 0;
  let lowerSum = 0;

  for (const cat of config.categories) {
    const val = colScores[cat.id];
    if (val === null || val === undefined) continue;
    if (cat.section === 'upper') {
      upperSum += val;
    } else {
      lowerSum += val;
    }
  }

  const upperBonus =
    config.upperBonusThreshold !== null && upperSum >= config.upperBonusThreshold
      ? config.upperBonusPoints
      : 0;

  const bonusCount = scorecard.multiYachtBonuses[columnIndex] as number;
  const multiYachtBonusTotal = bonusCount * config.multiYachtBonusPoints;

  return {
    upperSum,
    upperBonus,
    lowerSum,
    multiYachtBonusTotal,
    total: upperSum + upperBonus + lowerSum + multiYachtBonusTotal,
  };
}

export function computePlayerTotals(
  scorecard: PlayerScorecard,
  config: RulesetConfig,
): PlayerTotals {
  const columns: ColumnTotals[] = [];
  let grandTotal = 0;
  let filledCount = 0;

  for (let colIdx = 0; colIdx < config.columns.length; colIdx++) {
    const totals = computeColumnTotals(scorecard, config, colIdx);
    columns.push(totals);
    grandTotal += totals.total;

    const colScores = scorecard.columns[colIdx] as Readonly<Record<CategoryId, number | null>>;
    for (const cat of config.categories) {
      if (colScores[cat.id] !== null && colScores[cat.id] !== undefined) {
        filledCount += 1;
      }
    }
  }

  return {
    columns,
    grandTotal,
    filledCount,
    totalCells: config.columns.length * config.categories.length,
  };
}

export function isValidGameState(value: unknown): value is GameState {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  if (typeof c['seed'] !== 'string' || c['seed'].length === 0) return false;
  if (c['fairness'] !== 'shared' && c['fairness'] !== 'independent') return false;
  if (!isValidRulesetSpec(c['rulesetSpec'])) return false;
  const config = hydrateRuleset(c['rulesetSpec']);

  if (
    typeof c['playerCount'] !== 'number' ||
    !Number.isInteger(c['playerCount']) ||
    c['playerCount'] < 1 ||
    c['playerCount'] > 8
  ) {
    return false;
  }
  const playerCount = c['playerCount'];

  if (
    typeof c['currentPlayerIndex'] !== 'number' ||
    !Number.isInteger(c['currentPlayerIndex']) ||
    c['currentPlayerIndex'] < 0 ||
    c['currentPlayerIndex'] >= playerCount
  ) {
    return false;
  }
  if (
    typeof c['roundIndex'] !== 'number' ||
    !Number.isInteger(c['roundIndex']) ||
    c['roundIndex'] < 0
  ) {
    return false;
  }
  if (
    !Array.isArray(c['dice']) ||
    (c['dice'].length !== 0 && c['dice'].length !== config.diceCount) ||
    !c['dice'].every((d) => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= config.dieSides)
  ) {
    return false;
  }
  if (
    !Array.isArray(c['held']) ||
    c['held'].length !== config.diceCount ||
    !c['held'].every((h) => typeof h === 'boolean')
  ) {
    return false;
  }
  if (
    typeof c['rollsUsed'] !== 'number' ||
    !Number.isInteger(c['rollsUsed']) ||
    c['rollsUsed'] < 0
  ) {
    return false;
  }
  if (!isValidRngState(c['turnRng'])) return false;
  if (
    !Array.isArray(c['seatRngs']) ||
    c['seatRngs'].length !== playerCount ||
    !c['seatRngs'].every((r) => isValidRngState(r))
  ) {
    return false;
  }
  if (c['status'] !== 'playing' && c['status'] !== 'finished') return false;

  if (!Array.isArray(c['scorecards']) || c['scorecards'].length !== playerCount) {
    return false;
  }
  for (const sc of c['scorecards']) {
    if (typeof sc !== 'object' || sc === null) return false;
    const scObj = sc as Record<string, unknown>;
    if (
      typeof scObj['bankedRolls'] !== 'number' ||
      !Number.isInteger(scObj['bankedRolls']) ||
      scObj['bankedRolls'] < 0
    ) {
      return false;
    }
    if (
      !Array.isArray(scObj['multiYachtBonuses']) ||
      scObj['multiYachtBonuses'].length !== config.columns.length ||
      !scObj['multiYachtBonuses'].every(
        (b) => typeof b === 'number' && Number.isInteger(b) && b >= 0,
      )
    ) {
      return false;
    }
    if (!Array.isArray(scObj['columns']) || scObj['columns'].length !== config.columns.length) {
      return false;
    }
    for (const col of scObj['columns']) {
      if (typeof col !== 'object' || col === null) return false;
      const colObj = col as Record<string, unknown>;
      for (const cat of config.categories) {
        const val = colObj[cat.id];
        if (val !== null && (typeof val !== 'number' || !Number.isInteger(val) || val < 0)) {
          return false;
        }
      }
    }
  }
  return true;
}
