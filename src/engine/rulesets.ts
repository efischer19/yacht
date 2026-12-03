export type CategoryId = string;

export type ColumnMode = 'free' | 'down' | 'up';

export type RulesetId = 'classic13' | 'yacht' | 'nordic' | 'maxi' | 'custom';

export interface CategoryDef {
  readonly id: CategoryId;
  readonly label: string;
  readonly section: 'upper' | 'lower';
  readonly description: string;
  readonly faceValue?: number;
  readonly jokerFixedScore?: number;
  readonly minDice: number;
  readonly minSides: number;
  readonly evaluate: (dice: number[], config: RulesetConfig) => number;
}

export interface RulesetConfig {
  readonly id: RulesetId;
  readonly name: string;
  readonly isStandard: boolean;
  readonly diceCount: number;
  readonly dieSides: number;
  readonly rollsPerTurn: number;
  readonly bankUnusedRolls: boolean;
  readonly upperBonusThreshold: number | null;
  readonly upperBonusPoints: number;
  readonly allowMultiYachtBonus: boolean;
  readonly multiYachtBonusPoints: number;
  readonly jokerRules: boolean;
  readonly columns: readonly ColumnMode[];
  readonly categories: readonly CategoryDef[];
}

export interface RulesetSpec {
  readonly id: RulesetId;
  readonly name: string;
  readonly diceCount: number;
  readonly dieSides: number;
  readonly rollsPerTurn: number;
  readonly bankUnusedRolls: boolean;
  readonly upperBonusThreshold: number | null;
  readonly upperBonusPoints: number;
  readonly allowMultiYachtBonus: boolean;
  readonly multiYachtBonusPoints: number;
  readonly jokerRules: boolean;
  readonly columns: readonly ColumnMode[];
  readonly categoryIds: readonly CategoryId[];
}

export const ALLOWED_DIE_SIDES = [4, 6, 8, 10] as const;
export type AllowedDieSides = (typeof ALLOWED_DIE_SIDES)[number];

export const UPPER_FACE_IDS: readonly CategoryId[] = [
  'ones',
  'twos',
  'threes',
  'fours',
  'fives',
  'sixes',
  'sevens',
  'eights',
  'nines',
  'tens',
] as const;

const UPPER_FACE_LABELS: readonly string[] = [
  'Ones',
  'Twos',
  'Threes',
  'Fours',
  'Fives',
  'Sixes',
  'Sevens',
  'Eights',
  'Nines',
  'Tens',
] as const;

export function upperCategoryIdForFace(face: number): CategoryId | undefined {
  return UPPER_FACE_IDS[face - 1];
}

export function sumDice(dice: readonly number[]): number {
  let total = 0;
  for (const d of dice) {
    total += d;
  }
  return total;
}

export function countFaces(dice: readonly number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const d of dice) {
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  return counts;
}

export function longestConsecutiveRun(dice: readonly number[]): number {
  if (dice.length === 0) return 0;
  const unique = Array.from(new Set(dice)).sort((a, b) => a - b);
  let best = 1;
  let current = 1;
  for (let i = 1; i < unique.length; i++) {
    const prev = unique[i - 1] as number;
    const curr = unique[i] as number;
    if (curr === prev + 1) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

function hasExactValues(dice: readonly number[], required: readonly number[]): boolean {
  const set = new Set(dice);
  return required.every((v) => set.has(v));
}

function highestNOfAKindFace(dice: readonly number[], n: number): number {
  const counts = countFaces(dice);
  let best = 0;
  for (const [face, count] of counts.entries()) {
    if (count >= n && face > best) {
      best = face;
    }
  }
  return best;
}

function distinctPairsDescending(dice: readonly number[]): number[] {
  const counts = countFaces(dice);
  const pairs: number[] = [];
  for (const [face, count] of counts.entries()) {
    if (count >= 2) {
      pairs.push(face);
    }
  }
  pairs.sort((a, b) => b - a);
  return pairs;
}

function makeUpperCategory(face: number): CategoryDef {
  const id = UPPER_FACE_IDS[face - 1] as CategoryId;
  const label = UPPER_FACE_LABELS[face - 1] as string;
  return {
    id,
    label,
    section: 'upper',
    faceValue: face,
    minDice: 1,
    minSides: face,
    description: `Sum of all dice showing ${face}.`,
    evaluate: (dice) => {
      let total = 0;
      for (const d of dice) {
        if (d === face) total += face;
      }
      return total;
    },
  };
}

const UPPER_CATALOG: readonly CategoryDef[] = Array.from({ length: 10 }, (_, idx) =>
  makeUpperCategory(idx + 1),
);

const LOWER_CATALOG: readonly CategoryDef[] = [
  {
    id: 'one-pair',
    label: 'One Pair',
    section: 'lower',
    minDice: 2,
    minSides: 4,
    description: 'Two dice showing the same face; scores the sum of the highest pair.',
    evaluate: (dice) => {
      const face = highestNOfAKindFace(dice, 2);
      return face > 0 ? face * 2 : 0;
    },
  },
  {
    id: 'two-pairs',
    label: 'Two Pairs',
    section: 'lower',
    minDice: 4,
    minSides: 4,
    description: 'Two distinct pairs of matching dice; scores the sum of those four dice.',
    evaluate: (dice) => {
      const pairs = distinctPairsDescending(dice);
      if (pairs.length < 2) return 0;
      return ((pairs[0] as number) + (pairs[1] as number)) * 2;
    },
  },
  {
    id: 'three-pairs',
    label: 'Three Pairs',
    section: 'lower',
    minDice: 6,
    minSides: 4,
    description: 'Three distinct pairs of matching dice; scores the sum of those six dice.',
    evaluate: (dice) => {
      const pairs = distinctPairsDescending(dice);
      if (pairs.length < 3) return 0;
      return ((pairs[0] as number) + (pairs[1] as number) + (pairs[2] as number)) * 2;
    },
  },
  {
    id: 'three-of-a-kind',
    label: 'Three of a Kind',
    section: 'lower',
    minDice: 3,
    minSides: 4,
    description: 'At least three matching dice; scores the sum of all dice.',
    evaluate: (dice) => (highestNOfAKindFace(dice, 3) > 0 ? sumDice(dice) : 0),
  },
  {
    id: 'three-of-a-kind-face',
    label: 'Three of a Kind',
    section: 'lower',
    minDice: 3,
    minSides: 4,
    description: 'At least three matching dice; scores three times that face value.',
    evaluate: (dice) => highestNOfAKindFace(dice, 3) * 3,
  },
  {
    id: 'four-of-a-kind',
    label: 'Four of a Kind',
    section: 'lower',
    minDice: 4,
    minSides: 4,
    description: 'At least four matching dice; scores the sum of all dice.',
    evaluate: (dice) => (highestNOfAKindFace(dice, 4) > 0 ? sumDice(dice) : 0),
  },
  {
    id: 'four-of-a-kind-face',
    label: 'Four of a Kind',
    section: 'lower',
    minDice: 4,
    minSides: 4,
    description: 'At least four matching dice; scores four times that face value.',
    evaluate: (dice) => highestNOfAKindFace(dice, 4) * 4,
  },
  {
    id: 'five-of-a-kind-face',
    label: 'Five of a Kind',
    section: 'lower',
    minDice: 5,
    minSides: 4,
    description: 'At least five matching dice; scores five times that face value.',
    evaluate: (dice) => highestNOfAKindFace(dice, 5) * 5,
  },
  {
    id: 'full-house',
    label: 'Full House',
    section: 'lower',
    jokerFixedScore: 25,
    minDice: 5,
    minSides: 4,
    description: 'Three of one face and two of a different face; scores a fixed 25 points.',
    evaluate: (dice) => {
      const counts = countFaces(dice);
      let hasThree = false;
      let hasTwo = false;
      for (const count of counts.values()) {
        if (count === 3) hasThree = true;
        else if (count === 2) hasTwo = true;
      }
      return hasThree && hasTwo ? 25 : 0;
    },
  },
  {
    id: 'full-house-sum',
    label: 'Full House',
    section: 'lower',
    minDice: 5,
    minSides: 4,
    description:
      'Three of one face plus two of a different face; scores the sum of those five dice.',
    evaluate: (dice) => {
      const counts = countFaces(dice);
      const triples: number[] = [];
      const pairs: number[] = [];
      for (const [face, count] of counts.entries()) {
        if (count >= 3) triples.push(face);
        if (count >= 2) pairs.push(face);
      }
      triples.sort((a, b) => b - a);
      pairs.sort((a, b) => b - a);
      for (const t of triples) {
        const pairFace = pairs.find((p) => p !== t);
        if (pairFace !== undefined) {
          return t * 3 + pairFace * 2;
        }
      }
      return 0;
    },
  },
  {
    id: 'villa',
    label: 'Villa (3+3)',
    section: 'lower',
    minDice: 6,
    minSides: 4,
    description: 'Two distinct sets of three matching dice; scores the sum of all six dice.',
    evaluate: (dice) => {
      const counts = countFaces(dice);
      const triples: number[] = [];
      for (const [face, count] of counts.entries()) {
        if (count >= 3) triples.push(face);
      }
      triples.sort((a, b) => b - a);
      if (triples.length < 2) return 0;
      return ((triples[0] as number) + (triples[1] as number)) * 3;
    },
  },
  {
    id: 'tower',
    label: 'Tower (4+2)',
    section: 'lower',
    minDice: 6,
    minSides: 4,
    description: 'Four of one face and two of a different face; scores the sum of those six dice.',
    evaluate: (dice) => {
      const counts = countFaces(dice);
      const quads: number[] = [];
      const pairs: number[] = [];
      for (const [face, count] of counts.entries()) {
        if (count >= 4) quads.push(face);
        if (count >= 2) pairs.push(face);
      }
      quads.sort((a, b) => b - a);
      pairs.sort((a, b) => b - a);
      for (const q of quads) {
        const pairFace = pairs.find((p) => p !== q);
        if (pairFace !== undefined) {
          return q * 4 + pairFace * 2;
        }
      }
      return 0;
    },
  },
  {
    id: 'small-straight',
    label: 'Small Straight',
    section: 'lower',
    jokerFixedScore: 30,
    minDice: 4,
    minSides: 4,
    description: 'Any four sequential faces (e.g. 1-2-3-4); scores 30 points.',
    evaluate: (dice) => (longestConsecutiveRun(dice) >= 4 ? 30 : 0),
  },
  {
    id: 'small-straight-exact',
    label: 'Small Straight (1-5)',
    section: 'lower',
    jokerFixedScore: 15,
    minDice: 5,
    minSides: 6,
    description: 'Exact sequence 1-2-3-4-5; scores 15 points.',
    evaluate: (dice) => (hasExactValues(dice, [1, 2, 3, 4, 5]) ? 15 : 0),
  },
  {
    id: 'large-straight',
    label: 'Large Straight',
    section: 'lower',
    jokerFixedScore: 40,
    minDice: 5,
    minSides: 6,
    description: 'Any five sequential faces (e.g. 1-2-3-4-5 or 2-3-4-5-6); scores 40 points.',
    evaluate: (dice) => (longestConsecutiveRun(dice) >= 5 ? 40 : 0),
  },
  {
    id: 'large-straight-exact',
    label: 'Large Straight (2-6)',
    section: 'lower',
    jokerFixedScore: 20,
    minDice: 5,
    minSides: 6,
    description: 'Exact sequence 2-3-4-5-6; scores 20 points.',
    evaluate: (dice) => (hasExactValues(dice, [2, 3, 4, 5, 6]) ? 20 : 0),
  },
  {
    id: 'full-straight',
    label: 'Full Straight (1-6)',
    section: 'lower',
    jokerFixedScore: 30,
    minDice: 6,
    minSides: 6,
    description: 'Exact sequence 1-2-3-4-5-6; scores 30 points.',
    evaluate: (dice) => (hasExactValues(dice, [1, 2, 3, 4, 5, 6]) ? 30 : 0),
  },
  {
    id: 'yacht',
    label: '5-of-a-Kind / Yacht',
    section: 'lower',
    minDice: 3,
    minSides: 4,
    description:
      'All dice matching (or at least 5 of a kind on 5+ dice); scores 50 points.',
    evaluate: (dice, config) => {
      const target = Math.min(config.diceCount, 5);
      return highestNOfAKindFace(dice, target) > 0 ? 50 : 0;
    },
  },
  {
    id: 'six-of-a-kind',
    label: '6-of-a-Kind (Maxi Yacht)',
    section: 'lower',
    minDice: 6,
    minSides: 4,
    description: 'Six matching dice; scores 100 points.',
    evaluate: (dice) => (highestNOfAKindFace(dice, 6) > 0 ? 100 : 0),
  },
  {
    id: 'chance',
    label: 'Chance',
    section: 'lower',
    minDice: 1,
    minSides: 4,
    description: 'Any combination of dice; scores the sum of all dice.',
    evaluate: (dice) => sumDice(dice),
  },
];

export const CATEGORY_CATALOG: ReadonlyMap<CategoryId, CategoryDef> = new Map(
  [...UPPER_CATALOG, ...LOWER_CATALOG].map((cat) => [cat.id, cat]),
);

export const ALL_LOWER_CATEGORIES: readonly CategoryDef[] = LOWER_CATALOG;

export function getCategoryById(id: CategoryId): CategoryDef | undefined {
  return CATEGORY_CATALOG.get(id);
}

export function getUpperCategoriesForSides(dieSides: number): CategoryDef[] {
  return UPPER_CATALOG.slice(0, dieSides);
}

export function getAvailableLowerCategories(diceCount: number, dieSides: number): CategoryDef[] {
  return LOWER_CATALOG.filter((cat) => cat.minDice <= diceCount && cat.minSides <= dieSides);
}

const STANDARD_PRESET_IDS: ReadonlySet<RulesetId> = new Set(['classic13', 'yacht', 'nordic']);

export function computeIsStandard(spec: {
  readonly id: RulesetId;
  readonly diceCount: number;
  readonly dieSides: number;
  readonly rollsPerTurn: number;
  readonly bankUnusedRolls: boolean;
  readonly columns: readonly ColumnMode[];
}): boolean {
  return (
    STANDARD_PRESET_IDS.has(spec.id) &&
    spec.diceCount === 5 &&
    spec.dieSides === 6 &&
    spec.rollsPerTurn === 3 &&
    !spec.bankUnusedRolls &&
    spec.columns.length === 1 &&
    spec.columns[0] === 'free'
  );
}

export function hydrateRuleset(spec: RulesetSpec): RulesetConfig {
  const categories: CategoryDef[] = [];
  for (const id of spec.categoryIds) {
    const def = CATEGORY_CATALOG.get(id);
    if (!def) {
      throw new Error(`Unknown category ID: ${id}`);
    }
    categories.push(def);
  }
  if (categories.length === 0) {
    throw new Error('Ruleset must contain at least one category.');
  }
  if (spec.columns.length === 0) {
    throw new Error('Ruleset must contain at least one column.');
  }

  return {
    id: spec.id,
    name: spec.name,
    isStandard: computeIsStandard(spec),
    diceCount: spec.diceCount,
    dieSides: spec.dieSides,
    rollsPerTurn: spec.rollsPerTurn,
    bankUnusedRolls: spec.bankUnusedRolls,
    upperBonusThreshold: spec.upperBonusThreshold,
    upperBonusPoints: spec.upperBonusPoints,
    allowMultiYachtBonus: spec.allowMultiYachtBonus,
    multiYachtBonusPoints: spec.multiYachtBonusPoints,
    jokerRules: spec.jokerRules,
    columns: [...spec.columns],
    categories,
  };
}

export function dehydrateRuleset(config: RulesetConfig): RulesetSpec {
  return {
    id: config.id,
    name: config.name,
    diceCount: config.diceCount,
    dieSides: config.dieSides,
    rollsPerTurn: config.rollsPerTurn,
    bankUnusedRolls: config.bankUnusedRolls,
    upperBonusThreshold: config.upperBonusThreshold,
    upperBonusPoints: config.upperBonusPoints,
    allowMultiYachtBonus: config.allowMultiYachtBonus,
    multiYachtBonusPoints: config.multiYachtBonusPoints,
    jokerRules: config.jokerRules,
    columns: [...config.columns],
    categoryIds: config.categories.map((c) => c.id),
  };
}

export interface CustomRulesetInput {
  readonly name?: string;
  readonly diceCount: number;
  readonly dieSides: AllowedDieSides;
  readonly rollsPerTurn: number;
  readonly bankUnusedRolls: boolean;
  readonly columns: readonly ColumnMode[];
  readonly upperBonusThreshold: number | null;
  readonly upperBonusPoints: number;
  readonly allowMultiYachtBonus: boolean;
  readonly multiYachtBonusPoints: number;
  readonly jokerRules: boolean;
  readonly categoryIds: readonly CategoryId[];
}

export function suggestUpperBonusThreshold(diceCount: number, dieSides: number): number {
  const sumOfFaces = (dieSides * (dieSides + 1)) / 2;
  const targetMatches = Math.max(2, Math.round(diceCount * 0.6));
  return sumOfFaces * targetMatches;
}

export function buildCustomRuleset(input: CustomRulesetInput): RulesetConfig {
  const diceCount = Math.min(8, Math.max(3, Math.trunc(input.diceCount)));
  const dieSides: AllowedDieSides = ALLOWED_DIE_SIDES.includes(input.dieSides)
    ? input.dieSides
    : 6;
  const rollsPerTurn = Math.min(5, Math.max(1, Math.trunc(input.rollsPerTurn)));
  const columns: ColumnMode[] = input.columns.length > 0 ? [...input.columns] : ['free'];

  const validCategoryIds = input.categoryIds.filter((id) => {
    const def = CATEGORY_CATALOG.get(id);
    if (!def) return false;
    return def.minDice <= diceCount && def.minSides <= dieSides;
  });

  const finalCategoryIds =
    validCategoryIds.length > 0
      ? validCategoryIds
      : [
          ...getUpperCategoriesForSides(dieSides).map((c) => c.id),
          'three-of-a-kind',
          'yacht',
          'chance',
        ];

  const trimmedName = input.name?.trim();
  return hydrateRuleset({
    id: 'custom',
    name: trimmedName && trimmedName.length > 0 ? trimmedName : 'Custom',
    diceCount,
    dieSides,
    rollsPerTurn,
    bankUnusedRolls: input.bankUnusedRolls,
    upperBonusThreshold:
      input.upperBonusThreshold !== null && input.upperBonusThreshold > 0
        ? Math.trunc(input.upperBonusThreshold)
        : null,
    upperBonusPoints: Math.max(0, Math.trunc(input.upperBonusPoints)),
    allowMultiYachtBonus: input.allowMultiYachtBonus,
    multiYachtBonusPoints: Math.max(0, Math.trunc(input.multiYachtBonusPoints)),
    jokerRules: input.jokerRules,
    columns,
    categoryIds: finalCategoryIds,
  });
}

export function isValidRulesetSpec(value: unknown): value is RulesetSpec {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  const validIds: readonly string[] = ['classic13', 'yacht', 'nordic', 'maxi', 'custom'];
  if (typeof c['id'] !== 'string' || !validIds.includes(c['id'])) return false;
  if (typeof c['name'] !== 'string' || c['name'].length === 0) return false;
  if (typeof c['diceCount'] !== 'number' || c['diceCount'] < 3 || c['diceCount'] > 8) return false;
  if (
    typeof c['dieSides'] !== 'number' ||
    !(ALLOWED_DIE_SIDES as readonly number[]).includes(c['dieSides'])
  ) {
    return false;
  }
  if (typeof c['rollsPerTurn'] !== 'number' || c['rollsPerTurn'] < 1 || c['rollsPerTurn'] > 5) {
    return false;
  }
  if (typeof c['bankUnusedRolls'] !== 'boolean') return false;
  if (c['upperBonusThreshold'] !== null && typeof c['upperBonusThreshold'] !== 'number') {
    return false;
  }
  if (typeof c['upperBonusPoints'] !== 'number') return false;
  if (typeof c['allowMultiYachtBonus'] !== 'boolean') return false;
  if (typeof c['multiYachtBonusPoints'] !== 'number') return false;
  if (typeof c['jokerRules'] !== 'boolean') return false;
  if (
    !Array.isArray(c['columns']) ||
    c['columns'].length === 0 ||
    !c['columns'].every((col) => col === 'free' || col === 'down' || col === 'up')
  ) {
    return false;
  }
  if (
    !Array.isArray(c['categoryIds']) ||
    c['categoryIds'].length === 0 ||
    !c['categoryIds'].every((id) => typeof id === 'string' && CATEGORY_CATALOG.has(id))
  ) {
    return false;
  }
  return true;
}
