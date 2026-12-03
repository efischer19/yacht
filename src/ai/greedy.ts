import {
  countFaces,
  getLegalScoreCells,
  getRollsRemaining,
  upperCategoryIdForFace,
  type CategoryId,
  type GameState,
  type LegalScoreCell,
  type RulesetConfig,
} from '../engine';
import type { TurnDecision } from './types';

const SACRIFICE_WEIGHT: Readonly<Record<string, number>> = {
  ones: 1,
  twos: 2,
  threes: 4,
  'one-pair': 5,
  'three-pairs': 6,
  'six-of-a-kind': 7,
  yacht: 8,
  'full-straight': 9,
  'large-straight': 10,
  'large-straight-exact': 10,
  villa: 11,
  tower: 11,
  fours: 12,
  'four-of-a-kind': 13,
  'four-of-a-kind-face': 13,
  'five-of-a-kind-face': 13,
  'two-pairs': 14,
  'full-house': 15,
  'full-house-sum': 15,
  'small-straight': 16,
  'small-straight-exact': 16,
  fives: 17,
  'three-of-a-kind': 18,
  'three-of-a-kind-face': 18,
  sixes: 19,
  chance: 25,
};

const HIGH_VALUE_STOP_CATEGORIES: ReadonlySet<CategoryId> = new Set([
  'yacht',
  'six-of-a-kind',
  'full-straight',
  'large-straight',
  'large-straight-exact',
  'villa',
  'tower',
  'full-house',
]);

function effectiveScore(cell: LegalScoreCell, config: RulesetConfig): number {
  return cell.score + (cell.triggersMultiYachtBonus ? config.multiYachtBonusPoints : 0);
}

function chooseBestImmediateScore(
  legalCells: readonly LegalScoreCell[],
  config: RulesetConfig,
): LegalScoreCell {
  let best = legalCells[0]!;
  let bestScore = effectiveScore(best, config);
  let bestSacrifice = SACRIFICE_WEIGHT[best.categoryId] ?? 15;

  for (let i = 1; i < legalCells.length; i++) {
    const candidate = legalCells[i]!;
    const candScore = effectiveScore(candidate, config);
    const candSacrifice = SACRIFICE_WEIGHT[candidate.categoryId] ?? 15;

    if (candScore > bestScore) {
      best = candidate;
      bestScore = candScore;
      bestSacrifice = candSacrifice;
    } else if (candScore === bestScore) {
      // On ties (especially 0-point dumps), sacrifice lower-value categories first
      if (candScore === 0 ? candSacrifice < bestSacrifice : candSacrifice > bestSacrifice) {
        best = candidate;
        bestSacrifice = candSacrifice;
      }
    }
  }
  return best;
}

function findLongestSequentialMask(dice: readonly number[]): {
  readonly mask: boolean[];
  readonly runLength: number;
} {
  const uniqueSorted = Array.from(new Set(dice)).sort((a, b) => a - b);
  let bestStart = 0;
  let bestLen = 1;
  let currStart = 0;
  let currLen = 1;

  for (let i = 1; i < uniqueSorted.length; i++) {
    if ((uniqueSorted[i] as number) === (uniqueSorted[i - 1] as number) + 1) {
      currLen += 1;
      if (currLen > bestLen) {
        bestLen = currLen;
        bestStart = currStart;
      }
    } else {
      currStart = i;
      currLen = 1;
    }
  }

  const runValues = new Set(uniqueSorted.slice(bestStart, bestStart + bestLen));
  const used = new Set<number>();
  const mask = dice.map((d) => {
    if (runValues.has(d) && !used.has(d)) {
      used.add(d);
      return true;
    }
    return false;
  });

  return { mask, runLength: bestLen };
}

function chooseFrequencyHoldMask(
  dice: readonly number[],
  openIds: ReadonlySet<CategoryId>,
): { readonly mask: boolean[]; readonly strength: number } {
  const counts = countFaces(dice);
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    // Prefer faces whose upper category is still open, then higher face value
    const aUpperOpen = openIds.has(upperCategoryIdForFace(a[0]) ?? '') ? 1 : 0;
    const bUpperOpen = openIds.has(upperCategoryIdForFace(b[0]) ?? '') ? 1 : 0;
    if (bUpperOpen !== aUpperOpen) return bUpperOpen - aUpperOpen;
    return b[0] - a[0];
  });

  const topGroup = groups[0];
  if (!topGroup) {
    return { mask: dice.map(() => false), strength: 0 };
  }

  const [topFace, topCount] = topGroup;
  const secondGroup = groups[1];
  const wantsMultiGroup =
    openIds.has('full-house') ||
    openIds.has('full-house-sum') ||
    openIds.has('two-pairs') ||
    openIds.has('three-pairs') ||
    openIds.has('villa') ||
    openIds.has('tower');

  // Keep two pairs / triple+pair when multi-group lower categories are open
  if (wantsMultiGroup && topCount >= 2 && secondGroup && secondGroup[1] >= 2) {
    const thirdGroup = groups[2];
    const keepFaces = new Set<number>([topFace, secondGroup[0]]);
    if (openIds.has('three-pairs') && thirdGroup && thirdGroup[1] >= 2) {
      keepFaces.add(thirdGroup[0]);
    }
    const mask = dice.map((d) => keepFaces.has(d));
    const heldCount = mask.filter(Boolean).length;
    if (heldCount < dice.length) {
      return { mask, strength: heldCount * 10 + topFace };
    }
  }

  // If no duplicates at all, hold the single highest face only if helpful, otherwise reroll all
  if (topCount === 1) {
    const highFace = Math.max(...dice);
    const mask = dice.map((d) => d === highFace);
    return { mask, strength: highFace };
  }

  const mask = dice.map((d) => d === topFace);
  return { mask, strength: topCount * 12 + topFace };
}

/**
 * Casual / Greedy CPU that works for ANY RulesetConfig (arbitrary diceCount,
 * dieSides, categories, columns, Joker rules, and banked rolls).
 */
export function chooseGreedyDecision(state: GameState, config: RulesetConfig): TurnDecision {
  const legalCells = getLegalScoreCells(state, config);
  const bestImmediate = chooseBestImmediateScore(legalCells, config);
  const rollsRemaining = getRollsRemaining(state, config);

  if (rollsRemaining <= 0) {
    return {
      action: 'score',
      categoryId: bestImmediate.categoryId,
      columnIndex: bestImmediate.columnIndex,
    };
  }

  // Stop early if we hit a Joker bonus or a strong completed pattern
  if (
    bestImmediate.triggersMultiYachtBonus ||
    (HIGH_VALUE_STOP_CATEGORIES.has(bestImmediate.categoryId) && bestImmediate.score > 0)
  ) {
    return {
      action: 'score',
      categoryId: bestImmediate.categoryId,
      columnIndex: bestImmediate.columnIndex,
    };
  }

  const openIds = new Set(legalCells.map((c) => c.categoryId));
  const straightOpen =
    openIds.has('small-straight') ||
    openIds.has('small-straight-exact') ||
    openIds.has('large-straight') ||
    openIds.has('large-straight-exact') ||
    openIds.has('full-straight');

  const freqChoice = chooseFrequencyHoldMask(state.dice, openIds);
  let chosenMask = freqChoice.mask;

  if (straightOpen) {
    const seq = findLongestSequentialMask(state.dice);
    const minRunToChase = Math.max(3, Math.min(4, config.diceCount - 1));
    if (seq.runLength >= minRunToChase && seq.runLength * 11 > freqChoice.strength) {
      chosenMask = seq.mask;
    }
  }

  // Never waste a reroll holding all dice — score immediately instead
  if (chosenMask.every(Boolean)) {
    return {
      action: 'score',
      categoryId: bestImmediate.categoryId,
      columnIndex: bestImmediate.columnIndex,
    };
  }

  return {
    action: 'reroll',
    holdMask: chosenMask,
  };
}
