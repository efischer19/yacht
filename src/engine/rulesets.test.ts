import { describe, expect, it } from 'vitest';
import {
  ALL_LOWER_CATEGORIES,
  buildCustomRuleset,
  computeIsStandard,
  countFaces,
  dehydrateRuleset,
  getAvailableLowerCategories,
  getCategoryById,
  getUpperCategoriesForSides,
  hydrateRuleset,
  isValidRulesetSpec,
  longestConsecutiveRun,
  suggestUpperBonusThreshold,
  sumDice,
  upperCategoryIdForFace,
} from './rulesets';
import {
  BUILTIN_PRESETS,
  DEFAULT_CUSTOM_RULESET,
  getPresetRuleset,
  PRESET_CLASSIC_13,
  PRESET_MAXI,
  PRESET_NORDIC,
  PRESET_YACHT,
  withColumns,
} from './presets';

describe('rulesets & presets', () => {
  it('defines all 4 built-in presets with expected counts and standard flags', () => {
    expect(BUILTIN_PRESETS).toHaveLength(4);

    expect(PRESET_CLASSIC_13.isStandard).toBe(true);
    expect(PRESET_CLASSIC_13.categories).toHaveLength(13);
    expect(PRESET_CLASSIC_13.upperBonusThreshold).toBe(63);
    expect(PRESET_CLASSIC_13.upperBonusPoints).toBe(35);
    expect(PRESET_CLASSIC_13.allowMultiYachtBonus).toBe(true);
    expect(PRESET_CLASSIC_13.jokerRules).toBe(true);

    expect(PRESET_YACHT.isStandard).toBe(true);
    expect(PRESET_YACHT.categories).toHaveLength(12);
    expect(PRESET_YACHT.upperBonusThreshold).toBeNull();
    expect(PRESET_YACHT.categories.some((c) => c.id === 'chance')).toBe(false);

    expect(PRESET_NORDIC.isStandard).toBe(true);
    expect(PRESET_NORDIC.categories).toHaveLength(15);
    expect(PRESET_NORDIC.upperBonusThreshold).toBe(63);
    expect(PRESET_NORDIC.upperBonusPoints).toBe(50);

    expect(PRESET_MAXI.isStandard).toBe(false);
    expect(PRESET_MAXI.diceCount).toBe(6);
    expect(PRESET_MAXI.bankUnusedRolls).toBe(true);
    expect(PRESET_MAXI.categories).toHaveLength(20);
    expect(PRESET_MAXI.upperBonusThreshold).toBe(84);
    expect(PRESET_MAXI.upperBonusPoints).toBe(100);

    expect(getPresetRuleset('classic13')).toBe(PRESET_CLASSIC_13);
    expect(getPresetRuleset('yacht')).toBe(PRESET_YACHT);
    expect(getPresetRuleset('nordic')).toBe(PRESET_NORDIC);
    expect(getPresetRuleset('maxi')).toBe(PRESET_MAXI);
    expect(getPresetRuleset('custom')).toBe(DEFAULT_CUSTOM_RULESET);
  });

  it('marks multi-column presets as non-standard', () => {
    const triple = withColumns(PRESET_CLASSIC_13, ['free', 'down', 'up']);
    expect(triple.isStandard).toBe(false);
    expect(triple.columns).toEqual(['free', 'down', 'up']);

    expect(
      computeIsStandard({
        id: 'classic13',
        diceCount: 5,
        dieSides: 6,
        rollsPerTurn: 3,
        bankUnusedRolls: false,
        columns: ['down'],
      }),
    ).toBe(false);
  });

  it('evaluates every upper and lower category accurately', () => {
    const evalCat = (id: string, dice: number[], config = PRESET_CLASSIC_13) => {
      const cat = getCategoryById(id);
      expect(cat).toBeDefined();
      return cat!.evaluate(dice, config);
    };

    // Upper categories 1..10
    const upperIds = [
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
    ];
    upperIds.forEach((id, idx) => {
      const face = idx + 1;
      expect(evalCat(id, [face, face, face === 1 ? 2 : 1])).toBe(face * 2);
    });
    expect(upperCategoryIdForFace(1)).toBe('ones');
    expect(upperCategoryIdForFace(10)).toBe('tens');
    expect(upperCategoryIdForFace(11)).toBeUndefined();

    // Pairs
    expect(evalCat('one-pair', [2, 2, 5, 5, 1])).toBe(10);
    expect(evalCat('one-pair', [1, 2, 3, 4, 5])).toBe(0);
    expect(evalCat('two-pairs', [2, 2, 5, 5, 1])).toBe(14);
    expect(evalCat('two-pairs', [4, 4, 4, 4, 1])).toBe(0); // 4-of-a-kind is NOT two distinct pairs
    expect(evalCat('three-pairs', [1, 1, 3, 3, 6, 6], PRESET_MAXI)).toBe(20);
    expect(evalCat('three-pairs', [1, 1, 3, 3, 6, 5], PRESET_MAXI)).toBe(0);

    // Of a kind (sum of all vs face*N)
    expect(evalCat('three-of-a-kind', [4, 4, 4, 2, 6])).toBe(20);
    expect(evalCat('three-of-a-kind', [1, 2, 3, 4, 5])).toBe(0);
    expect(evalCat('three-of-a-kind-face', [4, 4, 4, 2, 6])).toBe(12);
    expect(evalCat('three-of-a-kind-face', [1, 2, 3, 4, 5])).toBe(0);

    expect(evalCat('four-of-a-kind', [5, 5, 5, 5, 2])).toBe(22);
    expect(evalCat('four-of-a-kind', [5, 5, 5, 2, 2])).toBe(0);
    expect(evalCat('four-of-a-kind-face', [5, 5, 5, 5, 2])).toBe(20);
    expect(evalCat('five-of-a-kind-face', [3, 3, 3, 3, 3, 6], PRESET_MAXI)).toBe(15);

    // Full houses, Villa, Tower
    expect(evalCat('full-house', [3, 3, 3, 5, 5])).toBe(25);
    expect(evalCat('full-house', [3, 3, 3, 3, 3])).toBe(0);
    expect(evalCat('full-house-sum', [3, 3, 3, 5, 5])).toBe(19);
    expect(evalCat('full-house-sum', [3, 3, 3, 6, 6, 6], PRESET_MAXI)).toBe(24);
    expect(evalCat('full-house-sum', [6, 6, 6, 6, 2, 2], PRESET_MAXI)).toBe(22);
    expect(evalCat('full-house-sum', [4, 4, 4, 4, 4])).toBe(0);

    expect(evalCat('villa', [2, 2, 2, 6, 6, 6], PRESET_MAXI)).toBe(24);
    expect(evalCat('villa', [2, 2, 2, 6, 6, 5], PRESET_MAXI)).toBe(0);
    expect(evalCat('tower', [5, 5, 5, 5, 2, 2], PRESET_MAXI)).toBe(24);
    expect(evalCat('tower', [2, 2, 2, 2, 5, 5, 5, 5], PRESET_MAXI)).toBe(24);
    expect(evalCat('tower', [5, 5, 5, 5, 5, 5], PRESET_MAXI)).toBe(0);
    expect(evalCat('tower', [5, 5, 5, 2, 2, 1], PRESET_MAXI)).toBe(0);

    // Straights
    expect(longestConsecutiveRun([])).toBe(0);
    expect(longestConsecutiveRun([1, 2, 2, 3, 4])).toBe(4);
    expect(evalCat('small-straight', [1, 2, 3, 4, 6])).toBe(30);
    expect(evalCat('small-straight', [1, 2, 3, 5, 6])).toBe(0);
    expect(evalCat('small-straight-exact', [1, 2, 3, 4, 5])).toBe(15);
    expect(evalCat('small-straight-exact', [2, 3, 4, 5, 6])).toBe(0);
    expect(evalCat('large-straight', [2, 3, 4, 5, 6])).toBe(40);
    expect(evalCat('large-straight', [1, 2, 3, 4, 6])).toBe(0);
    expect(evalCat('large-straight-exact', [2, 3, 4, 5, 6])).toBe(20);
    expect(evalCat('large-straight-exact', [1, 2, 3, 4, 5])).toBe(0);
    expect(evalCat('full-straight', [1, 2, 3, 4, 5, 6], PRESET_MAXI)).toBe(30);
    expect(evalCat('full-straight', [1, 2, 3, 4, 5, 5], PRESET_MAXI)).toBe(0);

    // Yacht, 6-of-a-kind, Chance
    expect(evalCat('yacht', [6, 6, 6, 6, 6])).toBe(50);
    expect(evalCat('yacht', [6, 6, 6, 6, 5])).toBe(0);
    expect(evalCat('six-of-a-kind', [4, 4, 4, 4, 4, 4], PRESET_MAXI)).toBe(100);
    expect(evalCat('six-of-a-kind', [4, 4, 4, 4, 4, 3], PRESET_MAXI)).toBe(0);
    expect(evalCat('chance', [1, 2, 3, 4, 5])).toBe(15);

    // Helpers
    expect(sumDice([1, 2, 3])).toBe(6);
    expect(countFaces([2, 2, 3]).get(2)).toBe(2);
    expect(ALL_LOWER_CATEGORIES.length).toBeGreaterThan(10);
  });

  it('builds and clamps custom rulesets cleanly', () => {
    const d8 = buildCustomRuleset({
      name: 'Octa Dice',
      diceCount: 4,
      dieSides: 8,
      rollsPerTurn: 4,
      bankUnusedRolls: true,
      columns: ['free', 'down'],
      upperBonusThreshold: suggestUpperBonusThreshold(4, 8),
      upperBonusPoints: 40,
      allowMultiYachtBonus: true,
      multiYachtBonusPoints: 100,
      jokerRules: false,
      categoryIds: ['ones', 'eights', 'yacht', 'six-of-a-kind', 'nonexistent', 'chance'],
    });

    expect(d8.id).toBe('custom');
    expect(d8.name).toBe('Octa Dice');
    expect(d8.isStandard).toBe(false);
    expect(d8.diceCount).toBe(4);
    expect(d8.dieSides).toBe(8);
    expect(d8.rollsPerTurn).toBe(4);
    // six-of-a-kind requires 6 dice so it is filtered out; nonexistent is filtered out
    expect(d8.categories.map((c) => c.id)).toEqual(['ones', 'eights', 'yacht', 'chance']);
    // 4-of-a-kind counts as yacht on 4-dice rulesets
    expect(getCategoryById('yacht')!.evaluate([7, 7, 7, 7], d8)).toBe(50);

    // Fallback defaults when inputs are out of bounds or empty
    const fallback = buildCustomRuleset({
      name: '   ',
      diceCount: 99,
      dieSides: 99 as unknown as 6,
      rollsPerTurn: 0,
      bankUnusedRolls: false,
      columns: [],
      upperBonusThreshold: 0,
      upperBonusPoints: -10,
      allowMultiYachtBonus: false,
      multiYachtBonusPoints: -5,
      jokerRules: false,
      categoryIds: [],
    });
    expect(fallback.name).toBe('Custom');
    expect(fallback.diceCount).toBe(8);
    expect(fallback.dieSides).toBe(6);
    expect(fallback.rollsPerTurn).toBe(1);
    expect(fallback.columns).toEqual(['free']);
    expect(fallback.upperBonusThreshold).toBeNull();
    expect(fallback.upperBonusPoints).toBe(0);
    expect(fallback.categories.length).toBeGreaterThan(6);

    expect(getUpperCategoriesForSides(4)).toHaveLength(4);
    expect(getAvailableLowerCategories(3, 4).some((c) => c.id === 'six-of-a-kind')).toBe(false);
    expect(getAvailableLowerCategories(6, 6).some((c) => c.id === 'six-of-a-kind')).toBe(true);
  });

  it('dehydrates, hydrates, and validates RulesetSpec safely', () => {
    const spec = dehydrateRuleset(PRESET_CLASSIC_13);
    expect(isValidRulesetSpec(spec)).toBe(true);
    expect(hydrateRuleset(spec).categories).toHaveLength(13);

    expect(() => hydrateRuleset({ ...spec, categoryIds: ['bad-id'] })).toThrow(/Unknown category/);
    expect(() => hydrateRuleset({ ...spec, categoryIds: [] })).toThrow(/at least one category/);
    expect(() => hydrateRuleset({ ...spec, columns: [] })).toThrow(/at least one column/);

    expect(isValidRulesetSpec(null)).toBe(false);
    expect(isValidRulesetSpec({ ...spec, id: 'invalid' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, name: '' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, diceCount: 2 })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, dieSides: 7 })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, rollsPerTurn: 9 })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, bankUnusedRolls: 'yes' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, upperBonusThreshold: '63' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, upperBonusPoints: '35' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, allowMultiYachtBonus: 1 })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, multiYachtBonusPoints: '100' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, jokerRules: 'no' })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, columns: ['sideways'] })).toBe(false);
    expect(isValidRulesetSpec({ ...spec, categoryIds: ['unknown'] })).toBe(false);
  });
});
