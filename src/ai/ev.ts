import {
  computeColumnTotals,
  getLegalScoreCells,
  getRollsRemaining,
  type CategoryId,
  type GameState,
  type LegalScoreCell,
  type RulesetConfig,
} from '../engine';
import { chooseGreedyDecision } from './greedy';
import type { TurnDecision } from './types';

interface RerollOutcome {
  readonly dice: readonly number[];
  readonly prob: number;
}

const FACTORIAL = [1, 1, 2, 6, 24, 120] as const;

let cachedMultisets5d6: number[][] | null = null;
let cachedMultisetIndex: Map<number, number> | null = null;
let cachedRerollDistributions: Map<number, RerollOutcome[]> | null = null;

function multisetKey(sortedDice: readonly number[]): number {
  let key = 0;
  for (let i = 0; i < sortedDice.length; i++) {
    key = key * 7 + (sortedDice[i] as number);
  }
  return key;
}

function generateSortedMultisets(count: number, minFace: number, acc: number[], out: number[][]): void {
  if (acc.length === count) {
    out.push([...acc]);
    return;
  }
  for (let face = minFace; face <= 6; face++) {
    acc.push(face);
    generateSortedMultisets(count, face, acc, out);
    acc.pop();
  }
}

function multinomialCount(sortedDice: readonly number[]): number {
  const n = sortedDice.length;
  let denom = 1;
  let run = 1;
  for (let i = 1; i < n; i++) {
    if (sortedDice[i] === sortedDice[i - 1]) {
      run += 1;
    } else {
      denom *= FACTORIAL[run] ?? 1;
      run = 1;
    }
  }
  denom *= FACTORIAL[run] ?? 1;
  return (FACTORIAL[n] ?? 1) / denom;
}

function ensureTables(): {
  readonly multisets5: readonly (readonly number[])[];
  readonly indexMap: ReadonlyMap<number, number>;
  readonly distributions: ReadonlyMap<number, readonly RerollOutcome[]>;
} {
  if (!cachedMultisets5d6 || !cachedMultisetIndex || !cachedRerollDistributions) {
    const multisets5: number[][] = [];
    generateSortedMultisets(5, 1, [], multisets5);
    const indexMap = new Map<number, number>();
    multisets5.forEach((m, idx) => indexMap.set(multisetKey(m), idx));

    const distributions = new Map<number, RerollOutcome[]>();
    for (let k = 0; k <= 5; k++) {
      const combos: number[][] = [];
      generateSortedMultisets(k, 1, [], combos);
      const total = 6 ** k;
      distributions.set(
        k,
        combos.map((dice) => ({
          dice,
          prob: multinomialCount(dice) / total,
        })),
      );
    }

    cachedMultisets5d6 = multisets5;
    cachedMultisetIndex = indexMap;
    cachedRerollDistributions = distributions;
  }
  return {
    multisets5: cachedMultisets5d6,
    indexMap: cachedMultisetIndex,
    distributions: cachedRerollDistributions,
  };
}

const RESERVATION_VALUE: Readonly<Record<CategoryId, number>> = {
  ones: 2.0,
  twos: 5.0,
  threes: 8.5,
  fours: 11.5,
  fives: 14.5,
  sixes: 17.5,
  'one-pair': 9.5,
  'two-pairs': 15.0,
  'three-of-a-kind': 16.0,
  'three-of-a-kind-face': 12.0,
  'four-of-a-kind': 14.0,
  'four-of-a-kind-face': 14.0,
  'full-house': 18.0,
  'full-house-sum': 17.0,
  'small-straight': 22.0,
  'small-straight-exact': 11.0,
  'large-straight': 24.0,
  'large-straight-exact': 14.0,
  yacht: 18.0,
  chance: 20.5,
};

function scoreCellUtility(
  cell: LegalScoreCell,
  config: RulesetConfig,
  upperSum: number,
  openUpperCount: number,
): number {
  const cat = config.categories.find((c) => c.id === cell.categoryId);
  const rawPoints =
    cell.score + (cell.triggersMultiYachtBonus ? config.multiYachtBonusPoints : 0);

  let upperBonusValue = 0;
  if (
    cat &&
    cat.section === 'upper' &&
    cat.faceValue !== undefined &&
    config.upperBonusThreshold !== null
  ) {
    const threshold = config.upperBonusThreshold;
    const bonusPts = config.upperBonusPoints;
    const alreadyEarned = upperSum >= threshold;
    if (!alreadyEarned) {
      const nextUpper = upperSum + cell.score;
      if (nextUpper >= threshold) {
        // Locking in the bonus immediately is worth its full face value
        upperBonusValue = bonusPts;
      } else {
        // Weight progress relative to par (3 * face) smoothly
        const par = cat.faceValue * 3;
        const deltaFromPar = cell.score - par;
        const weight = openUpperCount > 1 ? bonusPts / 22 : 0;
        upperBonusValue = deltaFromPar * weight;
      }
    }
  }

  // Preserve high-opportunity categories when scoring weak/zero rolls
  const reservation = RESERVATION_VALUE[cell.categoryId] ?? 10;
  return rawPoints + upperBonusValue - reservation * 0.55;
}

function bestTerminalForDice(
  dice: readonly number[],
  state: GameState,
  config: RulesetConfig,
  upperSum: number,
  openUpperCount: number,
): { readonly cell: LegalScoreCell; readonly utility: number } {
  const probeState: GameState = { ...state, dice, rollsUsed: Math.max(1, state.rollsUsed) };
  const legal = getLegalScoreCells(probeState, config);
  let bestCell = legal[0]!;
  let bestUtility = -Infinity;

  for (const cell of legal) {
    const util = scoreCellUtility(cell, config, upperSum, openUpperCount);
    if (util > bestUtility) {
      bestUtility = util;
      bestCell = cell;
    }
  }

  return { cell: bestCell, utility: bestUtility };
}

function expectedValueForHeld(
  heldDice: readonly number[],
  valueByMultiset: Float64Array,
  indexMap: ReadonlyMap<number, number>,
  distributions: ReadonlyMap<number, readonly RerollOutcome[]>,
): number {
  const rerollCount = 5 - heldDice.length;
  const dist = distributions.get(rerollCount)!;
  let ev = 0;
  const combined = new Array<number>(5);

  for (const outcome of dist) {
    // Merge two sorted arrays in O(5) without Array.prototype.sort overhead
    let i = 0;
    let j = 0;
    let pos = 0;
    const hLen = heldDice.length;
    const oDice = outcome.dice;
    const oLen = oDice.length;
    while (i < hLen && j < oLen) {
      const hv = heldDice[i] as number;
      const ov = oDice[j] as number;
      if (hv <= ov) {
        combined[pos++] = hv;
        i++;
      } else {
        combined[pos++] = ov;
        j++;
      }
    }
    while (i < hLen) combined[pos++] = heldDice[i++] as number;
    while (j < oLen) combined[pos++] = oDice[j++] as number;

    const key =
      ((((combined[0] as number) * 7 + (combined[1] as number)) * 7 + (combined[2] as number)) * 7 +
        (combined[3] as number)) *
        7 +
      (combined[4] as number);
    const idx = indexMap.get(key)!;
    ev += outcome.prob * (valueByMultiset[idx] as number);
  }
  return ev;
}

/**
 * EV-Heuristic CPU for standard 5d6 single-column rulesets (Classic 13, Yacht, Nordic).
 * Uses exact 5d6 multiset probability tables (252 states) to evaluate all 32 hold masks
 * with 1-step or 2-step dynamic programming weighted by upper-bonus progress.
 */
export function chooseEvDecision(state: GameState, config: RulesetConfig): TurnDecision {
  if (!config.isStandard || config.diceCount !== 5 || config.dieSides !== 6) {
    return chooseGreedyDecision(state, config);
  }

  const scorecard = state.scorecards[state.currentPlayerIndex]!;
  const colTotals = computeColumnTotals(scorecard, config, 0);
  const colScores = scorecard.columns[0]!;
  let openUpperCount = 0;
  for (const cat of config.categories) {
    if (cat.section === 'upper' && colScores[cat.id] === null) {
      openUpperCount += 1;
    }
  }

  const rollsRemaining = getRollsRemaining(state, config);
  if (rollsRemaining <= 0) {
    const { cell } = bestTerminalForDice(
      state.dice,
      state,
      config,
      colTotals.upperSum,
      openUpperCount,
    );
    return {
      action: 'score',
      categoryId: cell.categoryId,
      columnIndex: cell.columnIndex,
    };
  }

  const { multisets5, indexMap, distributions } = ensureTables();

  // V0[i] = terminal utility of scoring multiset i immediately
  const v0 = new Float64Array(multisets5.length);
  for (let i = 0; i < multisets5.length; i++) {
    v0[i] = bestTerminalForDice(
      multisets5[i]!,
      state,
      config,
      colTotals.upperSum,
      openUpperCount,
    ).utility;
  }

  let targetValues = v0;

  // If 2 rolls remain, run one exact DP backup step to get V1[i] for all 252 multisets
  if (rollsRemaining >= 2) {
    const v1 = new Float64Array(multisets5.length);
    for (let i = 0; i < multisets5.length; i++) {
      const dice = multisets5[i]!;
      let bestVal = v0[i] as number;
      const seenHeld = new Set<number>();
      for (let maskBits = 0; maskBits < 31; maskBits++) {
        const held: number[] = [];
        for (let bit = 0; bit < 5; bit++) {
          if ((maskBits & (1 << bit)) !== 0) {
            held.push(dice[bit] as number);
          }
        }
        const key = multisetKey(held);
        if (seenHeld.has(key)) continue;
        seenHeld.add(key);
        const ev = expectedValueForHeld(held, v0, indexMap, distributions);
        if (ev > bestVal) bestVal = ev;
      }
      v1[i] = bestVal;
    }
    targetValues = v1;
  }

  // Evaluate all 32 hold masks for the actual current dice
  const currentSorted = [...state.dice].sort((a, b) => a - b);
  const scoreNowUtility = v0[indexMap.get(multisetKey(currentSorted))!] as number;

  let bestEv = scoreNowUtility;
  let bestMaskBits = 31; // 31 (0b11111) = hold all -> score immediately
  const seenCurrentHeld = new Set<number>();

  for (let maskBits = 0; maskBits < 31; maskBits++) {
    const held: number[] = [];
    for (let bit = 0; bit < 5; bit++) {
      if ((maskBits & (1 << bit)) !== 0) {
        held.push(state.dice[bit] as number);
      }
    }
    held.sort((a, b) => a - b);
    const key = multisetKey(held);
    if (seenCurrentHeld.has(key)) continue;
    seenCurrentHeld.add(key);

    const ev = expectedValueForHeld(held, targetValues, indexMap, distributions);
    if (ev > bestEv + 1e-6) {
      bestEv = ev;
      bestMaskBits = maskBits;
    }
  }

  if (bestMaskBits === 31) {
    const { cell } = bestTerminalForDice(
      state.dice,
      state,
      config,
      colTotals.upperSum,
      openUpperCount,
    );
    return {
      action: 'score',
      categoryId: cell.categoryId,
      columnIndex: cell.columnIndex,
    };
  }

  const holdMask = Array.from({ length: 5 }, (_, bit) => (bestMaskBits & (1 << bit)) !== 0);
  return {
    action: 'reroll',
    holdMask,
  };
}
