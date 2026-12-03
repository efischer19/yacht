import {
  buildCustomRuleset,
  dehydrateRuleset,
  hydrateRuleset,
  type ColumnMode,
  type RulesetConfig,
  type RulesetId,
  type RulesetSpec,
} from './rulesets';

const CLASSIC_13_SPEC: RulesetSpec = {
  id: 'classic13',
  name: 'Classic 13',
  diceCount: 5,
  dieSides: 6,
  rollsPerTurn: 3,
  bankUnusedRolls: false,
  upperBonusThreshold: 63,
  upperBonusPoints: 35,
  allowMultiYachtBonus: true,
  multiYachtBonusPoints: 100,
  jokerRules: true,
  columns: ['free'],
  categoryIds: [
    'ones',
    'twos',
    'threes',
    'fours',
    'fives',
    'sixes',
    'three-of-a-kind',
    'four-of-a-kind',
    'full-house',
    'small-straight',
    'large-straight',
    'yacht',
    'chance',
  ],
};

const YACHT_SPEC: RulesetSpec = {
  id: 'yacht',
  name: 'Yacht',
  diceCount: 5,
  dieSides: 6,
  rollsPerTurn: 3,
  bankUnusedRolls: false,
  upperBonusThreshold: null,
  upperBonusPoints: 0,
  allowMultiYachtBonus: false,
  multiYachtBonusPoints: 0,
  jokerRules: false,
  columns: ['free'],
  categoryIds: [
    'ones',
    'twos',
    'threes',
    'fours',
    'fives',
    'sixes',
    'three-of-a-kind',
    'four-of-a-kind',
    'full-house',
    'small-straight',
    'large-straight',
    'yacht',
  ],
};

const NORDIC_SPEC: RulesetSpec = {
  id: 'nordic',
  name: 'Nordic',
  diceCount: 5,
  dieSides: 6,
  rollsPerTurn: 3,
  bankUnusedRolls: false,
  upperBonusThreshold: 63,
  upperBonusPoints: 50,
  allowMultiYachtBonus: false,
  multiYachtBonusPoints: 0,
  jokerRules: false,
  columns: ['free'],
  categoryIds: [
    'ones',
    'twos',
    'threes',
    'fours',
    'fives',
    'sixes',
    'one-pair',
    'two-pairs',
    'three-of-a-kind-face',
    'four-of-a-kind-face',
    'small-straight-exact',
    'large-straight-exact',
    'full-house-sum',
    'chance',
    'yacht',
  ],
};

const MAXI_SPEC: RulesetSpec = {
  id: 'maxi',
  name: 'Maxi',
  diceCount: 6,
  dieSides: 6,
  rollsPerTurn: 3,
  bankUnusedRolls: true,
  upperBonusThreshold: 84,
  upperBonusPoints: 100,
  allowMultiYachtBonus: false,
  multiYachtBonusPoints: 0,
  jokerRules: false,
  columns: ['free'],
  categoryIds: [
    'ones',
    'twos',
    'threes',
    'fours',
    'fives',
    'sixes',
    'one-pair',
    'two-pairs',
    'three-pairs',
    'three-of-a-kind-face',
    'four-of-a-kind-face',
    'five-of-a-kind-face',
    'small-straight-exact',
    'large-straight-exact',
    'full-straight',
    'full-house-sum',
    'villa',
    'tower',
    'chance',
    'six-of-a-kind',
  ],
};

export const PRESET_CLASSIC_13: RulesetConfig = hydrateRuleset(CLASSIC_13_SPEC);
export const PRESET_YACHT: RulesetConfig = hydrateRuleset(YACHT_SPEC);
export const PRESET_NORDIC: RulesetConfig = hydrateRuleset(NORDIC_SPEC);
export const PRESET_MAXI: RulesetConfig = hydrateRuleset(MAXI_SPEC);

export const DEFAULT_CUSTOM_RULESET: RulesetConfig = buildCustomRuleset({
  name: 'Custom',
  diceCount: 5,
  dieSides: 6,
  rollsPerTurn: 3,
  bankUnusedRolls: false,
  columns: ['free'],
  upperBonusThreshold: 63,
  upperBonusPoints: 35,
  allowMultiYachtBonus: false,
  multiYachtBonusPoints: 100,
  jokerRules: false,
  categoryIds: CLASSIC_13_SPEC.categoryIds,
});

export const BUILTIN_PRESETS: readonly RulesetConfig[] = [
  PRESET_CLASSIC_13,
  PRESET_YACHT,
  PRESET_NORDIC,
  PRESET_MAXI,
];

export function getPresetRuleset(id: RulesetId): RulesetConfig {
  switch (id) {
    case 'classic13':
      return PRESET_CLASSIC_13;
    case 'yacht':
      return PRESET_YACHT;
    case 'nordic':
      return PRESET_NORDIC;
    case 'maxi':
      return PRESET_MAXI;
    case 'custom':
      return DEFAULT_CUSTOM_RULESET;
  }
}

export function withColumns(config: RulesetConfig, columns: readonly ColumnMode[]): RulesetConfig {
  return hydrateRuleset({
    ...dehydrateRuleset(config),
    columns,
  });
}
