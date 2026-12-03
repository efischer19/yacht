import { describe, expect, it } from 'vitest';
import {
  computeColumnTotals,
  computePlayerTotals,
  createGame,
  getLegalScoreCells,
  getRollsRemaining,
  isAllDiceMatching,
  isGameOver,
  isValidGameState,
  rollDice,
  scoreCategory,
  setHoldMask,
  toggleHold,
  type GameState,
} from './game';
import { PRESET_CLASSIC_13, PRESET_MAXI, PRESET_NORDIC, withColumns } from './presets';
import { buildCustomRuleset } from './rulesets';

describe('game engine', () => {
  it('runs a full deterministic solo Classic 13 game to completion', () => {
    const runGame = () => {
      let state = createGame({ seed: 'solo-deterministic', ruleset: PRESET_CLASSIC_13 });
      expect(computePlayerTotals(state.scorecards[0]!, PRESET_CLASSIC_13).filledCount).toBe(0);
      expect(getRollsRemaining(state, PRESET_CLASSIC_13)).toBe(3);
      expect(getLegalScoreCells(state, PRESET_CLASSIC_13)).toEqual([]);

      // Cannot hold before first roll
      expect(toggleHold(state, 0, PRESET_CLASSIC_13)).toBe(state);
      expect(setHoldMask(state, [true, false, false, false, false], PRESET_CLASSIC_13)).toBe(state);

      for (let turn = 0; turn < 13; turn++) {
        state = rollDice(state, PRESET_CLASSIC_13);
        expect(state.dice).toHaveLength(5);
        expect(state.rollsUsed).toBe(1);

        state = toggleHold(state, 0, PRESET_CLASSIC_13);
        expect(state.held[0]).toBe(true);
        // Out-of-range index is a safe no-op
        expect(toggleHold(state, -1, PRESET_CLASSIC_13)).toBe(state);
        expect(toggleHold(state, 9, PRESET_CLASSIC_13)).toBe(state);
        // Wrong-length mask is a safe no-op
        expect(setHoldMask(state, [true], PRESET_CLASSIC_13)).toBe(state);

        state = setHoldMask(state, [true, true, false, false, false], PRESET_CLASSIC_13);
        state = rollDice(state, PRESET_CLASSIC_13);
        state = rollDice(state, PRESET_CLASSIC_13);
        // 4th roll is a no-op
        const afterMax = rollDice(state, PRESET_CLASSIC_13);
        expect(afterMax).toBe(state);

        const legal = getLegalScoreCells(state, PRESET_CLASSIC_13);
        expect(legal.length).toBeGreaterThan(0);
        const best = [...legal].sort((a, b) => b.score - a.score)[0]!;
        const scored = scoreCategory(state, PRESET_CLASSIC_13, best.categoryId, best.columnIndex);
        state = scored.state;
      }

      expect(state.status).toBe('finished');
      expect(isGameOver(state, PRESET_CLASSIC_13)).toBe(true);
      expect(getRollsRemaining(state, PRESET_CLASSIC_13)).toBe(0);
      expect(rollDice(state, PRESET_CLASSIC_13)).toBe(state);
      return state;
    };

    const run1 = runGame();
    const run2 = runGame();
    expect(run1).toEqual(run2);
    const totals = computePlayerTotals(run1.scorecards[0]!, PRESET_CLASSIC_13);
    expect(totals.filledCount).toBe(13);
    expect(totals.totalCells).toBe(13);
    expect(totals.grandTotal).toBeGreaterThan(0);
  });

  it('throws on illegal scoring attempts', () => {
    let state = createGame({ seed: 'illegal-check', ruleset: PRESET_CLASSIC_13 });
    expect(() => scoreCategory(state, PRESET_CLASSIC_13, 'ones', 0)).toThrow(/Illegal score move/);

    state = rollDice(state, PRESET_CLASSIC_13);
    state = scoreCategory(state, PRESET_CLASSIC_13, 'ones', 0).state;
    state = rollDice(state, PRESET_CLASSIC_13);
    expect(() => scoreCategory(state, PRESET_CLASSIC_13, 'ones', 0)).toThrow(/Illegal score move/);
  });

  it('enforces upper bonus thresholds accurately', () => {
    const state = createGame({ seed: 'bonus-test', ruleset: PRESET_CLASSIC_13 });
    const withUpper63: GameState = {
      ...state,
      scorecards: [
        {
          ...state.scorecards[0]!,
          columns: [
            {
              ...state.scorecards[0]!.columns[0]!,
              ones: 3,
              twos: 6,
              threes: 9,
              fours: 12,
              fives: 15,
              sixes: 18,
            },
          ],
        },
      ],
    };
    const totals = computeColumnTotals(withUpper63.scorecards[0]!, PRESET_CLASSIC_13, 0);
    expect(totals.upperSum).toBe(63);
    expect(totals.upperBonus).toBe(35);
    expect(totals.total).toBe(98);

    // Nordic gives +50 at 63+
    const nordicState = createGame({ seed: 'nordic-bonus', ruleset: PRESET_NORDIC });
    const nordic63: GameState = {
      ...nordicState,
      scorecards: [
        {
          ...nordicState.scorecards[0]!,
          columns: [
            {
              ...nordicState.scorecards[0]!.columns[0]!,
              ones: 3,
              twos: 6,
              threes: 9,
              fours: 12,
              fives: 15,
              sixes: 18,
            },
          ],
        },
      ],
    };
    expect(computeColumnTotals(nordic63.scorecards[0]!, PRESET_NORDIC, 0).upperBonus).toBe(50);
  });

  it('enforces Multi-Yacht +100 bonus and all three Joker placement branches', () => {
    const base = createGame({ seed: 'joker-seed', ruleset: PRESET_CLASSIC_13 });
    expect(isAllDiceMatching([], PRESET_CLASSIC_13)).toBe(false);
    expect(isAllDiceMatching([4, 4, 4, 4, 4], PRESET_CLASSIC_13)).toBe(true);

    // Case 1: yacht scored 50, matching upper (fours) is OPEN -> MUST score fours + gets +100 bonus
    const case1: GameState = {
      ...base,
      dice: [4, 4, 4, 4, 4],
      rollsUsed: 1,
      scorecards: [
        {
          ...base.scorecards[0]!,
          columns: [{ ...base.scorecards[0]!.columns[0]!, yacht: 50 }],
        },
      ],
    };
    const legal1 = getLegalScoreCells(case1, PRESET_CLASSIC_13);
    expect(legal1).toEqual([
      {
        categoryId: 'fours',
        columnIndex: 0,
        score: 20,
        isJoker: true,
        triggersMultiYachtBonus: true,
      },
    ]);
    const scored1 = scoreCategory(case1, PRESET_CLASSIC_13, 'fours', 0);
    expect(scored1.entry.multiYachtBonusAwarded).toBe(100);
    expect(scored1.state.scorecards[0]!.multiYachtBonuses[0]).toBe(1);
    expect(
      computeColumnTotals(scored1.state.scorecards[0]!, PRESET_CLASSIC_13, 0).multiYachtBonusTotal,
    ).toBe(100);

    // Case 2: yacht scored 50, matching upper (fours) is FILLED -> open lower categories score full fixed points
    const case2: GameState = {
      ...case1,
      scorecards: [
        {
          ...case1.scorecards[0]!,
          columns: [{ ...case1.scorecards[0]!.columns[0]!, yacht: 50, fours: 12 }],
        },
      ],
    };
    const legal2 = getLegalScoreCells(case2, PRESET_CLASSIC_13);
    expect(legal2.every((c) => c.isJoker && c.triggersMultiYachtBonus)).toBe(true);
    expect(legal2.find((c) => c.categoryId === 'full-house')?.score).toBe(25);
    expect(legal2.find((c) => c.categoryId === 'small-straight')?.score).toBe(30);
    expect(legal2.find((c) => c.categoryId === 'large-straight')?.score).toBe(40);
    expect(legal2.find((c) => c.categoryId === 'chance')?.score).toBe(20);
    expect(legal2.some((c) => c.categoryId === 'ones')).toBe(false);

    // Case 3: yacht scored 0 (zeroed), matching upper filled, ALL lower filled -> fallback to open upper (0 pts), NO +100 bonus
    const case3: GameState = {
      ...case1,
      scorecards: [
        {
          ...case1.scorecards[0]!,
          columns: [
            {
              ones: null,
              twos: 4,
              threes: 9,
              fours: 12,
              fives: 15,
              sixes: 18,
              'three-of-a-kind': 15,
              'four-of-a-kind': 20,
              'full-house': 25,
              'small-straight': 30,
              'large-straight': 40,
              yacht: 0,
              chance: 20,
            },
          ],
        },
      ],
    };
    const legal3 = getLegalScoreCells(case3, PRESET_CLASSIC_13);
    expect(legal3).toEqual([
      {
        categoryId: 'ones',
        columnIndex: 0,
        score: 0,
        isJoker: true,
        triggersMultiYachtBonus: false,
      },
    ]);
  });

  it('banks unused rolls in Maxi ruleset and spends them on later turns', () => {
    let state = createGame({ seed: 'maxi-bank', ruleset: PRESET_MAXI });
    expect(getRollsRemaining(state, PRESET_MAXI)).toBe(3);

    // Turn 1: roll once and score -> banks 2 unused rolls
    state = rollDice(state, PRESET_MAXI);
    const legal1 = getLegalScoreCells(state, PRESET_MAXI);
    state = scoreCategory(state, PRESET_MAXI, legal1[0]!.categoryId, 0).state;
    expect(state.scorecards[0]!.bankedRolls).toBe(2);

    // Turn 2: now has 3 + 2 = 5 rolls available!
    expect(getRollsRemaining(state, PRESET_MAXI)).toBe(5);
    state = rollDice(state, PRESET_MAXI);
    state = rollDice(state, PRESET_MAXI);
    state = rollDice(state, PRESET_MAXI);
    state = rollDice(state, PRESET_MAXI);
    expect(state.rollsUsed).toBe(4);
    expect(getRollsRemaining(state, PRESET_MAXI)).toBe(1);

    // Score after 4 rolls -> 1 banked roll remains
    const legal2 = getLegalScoreCells(state, PRESET_MAXI);
    state = scoreCategory(state, PRESET_MAXI, legal2[0]!.categoryId, 0).state;
    expect(state.scorecards[0]!.bankedRolls).toBe(1);
  });

  it('enforces multi-column free, down, and up ordering', () => {
    const mini = buildCustomRuleset({
      name: 'Mini Triple',
      diceCount: 3,
      dieSides: 4,
      rollsPerTurn: 2,
      bankUnusedRolls: false,
      columns: ['free', 'down', 'up'],
      upperBonusThreshold: null,
      upperBonusPoints: 0,
      allowMultiYachtBonus: false,
      multiYachtBonusPoints: 0,
      jokerRules: false,
      categoryIds: ['ones', 'twos', 'chance'],
    });

    let state = createGame({ seed: 'triple-col', ruleset: mini });
    state = rollDice(state, mini);

    const legal = getLegalScoreCells(state, mini);
    // Col 0 (free): ones, twos, chance
    expect(legal.filter((c) => c.columnIndex === 0).map((c) => c.categoryId)).toEqual([
      'ones',
      'twos',
      'chance',
    ]);
    // Col 1 (down): only topmost ('ones')
    expect(legal.filter((c) => c.columnIndex === 1).map((c) => c.categoryId)).toEqual(['ones']);
    // Col 2 (up): only bottommost ('chance')
    expect(legal.filter((c) => c.columnIndex === 2).map((c) => c.categoryId)).toEqual(['chance']);

    // Score all 3 cells in col 1 (down) in order to verify full column is skipped cleanly
    for (const expectedId of ['ones', 'twos', 'chance']) {
      const currLegal = getLegalScoreCells(state, mini).filter((c) => c.columnIndex === 1);
      expect(currLegal.map((c) => c.categoryId)).toEqual([expectedId]);
      state = scoreCategory(state, mini, expectedId, 1).state;
      state = rollDice(state, mini);
    }
    expect(getLegalScoreCells(state, mini).filter((c) => c.columnIndex === 1)).toEqual([]);

    // Also test withColumns helper on Classic 13
    const tripleClassic = withColumns(PRESET_CLASSIC_13, ['free', 'down', 'up']);
    expect(tripleClassic.columns).toHaveLength(3);
  });

  it('supports Shared Dice Stream vs Independent Streams across multiple seats', () => {
    // Shared mode: player 0 and player 1 get identical first roll in round 0
    let shared = createGame({
      seed: 'fair-table',
      ruleset: PRESET_CLASSIC_13,
      playerCount: 2,
      fairness: 'shared',
    });
    shared = rollDice(shared, PRESET_CLASSIC_13);
    const p0Roll = [...shared.dice];
    shared = scoreCategory(shared, PRESET_CLASSIC_13, 'chance', 0).state;
    expect(shared.currentPlayerIndex).toBe(1);
    expect(shared.roundIndex).toBe(0);

    shared = rollDice(shared, PRESET_CLASSIC_13);
    expect(shared.dice).toEqual(p0Roll);
    shared = scoreCategory(shared, PRESET_CLASSIC_13, 'chance', 0).state;
    expect(shared.currentPlayerIndex).toBe(0);
    expect(shared.roundIndex).toBe(1);

    // Independent mode: each seat advances its own PRNG cursor
    let indep = createGame({
      seed: 'fair-table',
      ruleset: PRESET_CLASSIC_13,
      playerCount: 2,
      fairness: 'independent',
    });
    indep = rollDice(indep, PRESET_CLASSIC_13);
    const indepP0 = [...indep.dice];
    indep = scoreCategory(indep, PRESET_CLASSIC_13, 'chance', 0).state;
    indep = rollDice(indep, PRESET_CLASSIC_13);
    expect(indep.dice).not.toEqual(indepP0);
  });

  it('validates GameState safely for localStorage restoration', () => {
    const valid = rollDice(createGame({ seed: 'valid', ruleset: PRESET_CLASSIC_13 }), PRESET_CLASSIC_13);
    expect(isValidGameState(JSON.parse(JSON.stringify(valid)))).toBe(true);

    expect(isValidGameState(null)).toBe(false);
    expect(isValidGameState({ ...valid, seed: '' })).toBe(false);
    expect(isValidGameState({ ...valid, fairness: 'random' })).toBe(false);
    expect(isValidGameState({ ...valid, rulesetSpec: {} })).toBe(false);
    expect(isValidGameState({ ...valid, playerCount: 0 })).toBe(false);
    expect(isValidGameState({ ...valid, currentPlayerIndex: 5 })).toBe(false);
    expect(isValidGameState({ ...valid, roundIndex: -1 })).toBe(false);
    expect(isValidGameState({ ...valid, dice: [1, 2] })).toBe(false);
    expect(isValidGameState({ ...valid, dice: [1, 2, 3, 4, 99] })).toBe(false);
    expect(isValidGameState({ ...valid, held: [true] })).toBe(false);
    expect(isValidGameState({ ...valid, rollsUsed: -1 })).toBe(false);
    expect(isValidGameState({ ...valid, turnRng: null })).toBe(false);
    expect(isValidGameState({ ...valid, seatRngs: [] })).toBe(false);
    expect(isValidGameState({ ...valid, status: 'paused' })).toBe(false);
    expect(isValidGameState({ ...valid, scorecards: [] })).toBe(false);
    expect(isValidGameState({ ...valid, scorecards: [null] })).toBe(false);
    expect(
      isValidGameState({
        ...valid,
        scorecards: [{ ...valid.scorecards[0]!, bankedRolls: -1 }],
      }),
    ).toBe(false);
    expect(
      isValidGameState({
        ...valid,
        scorecards: [{ ...valid.scorecards[0]!, multiYachtBonuses: [] }],
      }),
    ).toBe(false);
    expect(
      isValidGameState({
        ...valid,
        scorecards: [{ ...valid.scorecards[0]!, columns: [] }],
      }),
    ).toBe(false);
    expect(
      isValidGameState({
        ...valid,
        scorecards: [{ ...valid.scorecards[0]!, columns: [null] }],
      }),
    ).toBe(false);
    expect(
      isValidGameState({
        ...valid,
        scorecards: [
          {
            ...valid.scorecards[0]!,
            columns: [{ ...valid.scorecards[0]!.columns[0]!, ones: -5 }],
          },
        ],
      }),
    ).toBe(false);
  });
});
