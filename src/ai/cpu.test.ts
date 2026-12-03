import { describe, expect, it } from 'vitest';
import {
  buildCustomRuleset,
  computePlayerTotals,
  createGame,
  getLegalScoreCells,
  PRESET_CLASSIC_13,
  PRESET_MAXI,
  PRESET_NORDIC,
  PRESET_YACHT,
  rollDice,
  scoreCategory,
  setHoldMask,
  withColumns,
  type GameState,
  type RulesetConfig,
} from '../engine';
import { downgradeIncompatibleEvSeats, type SeatConfig } from '../types/seats';
import { chooseEvDecision } from './ev';
import { chooseGreedyDecision } from './greedy';
import { validateTurnDecision } from './types';
import { createWorkerCpuAgent } from './workerClient';

function simulateGame(
  ruleset: RulesetConfig,
  modes: readonly ('greedy' | 'ev')[],
  seed: string,
): GameState {
  let state = createGame({
    seed,
    ruleset,
    playerCount: modes.length,
    fairness: 'shared',
  });

  let guard = 0;
  while (state.status === 'playing' && guard < 2000) {
    guard += 1;
    if (state.rollsUsed === 0) {
      state = rollDice(state, ruleset);
    }
    const mode = modes[state.currentPlayerIndex]!;
    const decision =
      mode === 'ev' && ruleset.isStandard
        ? chooseEvDecision(state, ruleset)
        : chooseGreedyDecision(state, ruleset);

    const validated = validateTurnDecision(decision, state, ruleset);
    expect(validated.ok).toBe(true);

    if (decision.action === 'reroll') {
      state = setHoldMask(state, decision.holdMask, ruleset);
      state = rollDice(state, ruleset);
    } else {
      state = scoreCategory(state, ruleset, decision.categoryId, decision.columnIndex).state;
    }
  }

  expect(state.status).toBe('finished');
  return state;
}

describe('CPU opponents (greedy & EV)', () => {
  it('validates TurnDecision strictly against legal moves', () => {
    let state = createGame({ seed: 'val-test', ruleset: PRESET_CLASSIC_13 });
    state = rollDice(state, PRESET_CLASSIC_13);

    expect(
      validateTurnDecision(
        { action: 'reroll', holdMask: [true, false, true, false, false], commentary: '  Going for it!  ' },
        state,
        PRESET_CLASSIC_13,
      ),
    ).toEqual({
      ok: true,
      decision: {
        action: 'reroll',
        holdMask: [true, false, true, false, false],
        commentary: 'Going for it!',
      },
    });

    // Wrong holdMask length
    expect(
      validateTurnDecision({ action: 'reroll', holdMask: [true, false] }, state, PRESET_CLASSIC_13)
        .ok,
    ).toBe(false);

    // Reroll with 0 rolls left
    const finalRoll = rollDice(rollDice(state, PRESET_CLASSIC_13), PRESET_CLASSIC_13);
    expect(
      validateTurnDecision(
        { action: 'reroll', holdMask: [false, false, false, false, false] },
        finalRoll,
        PRESET_CLASSIC_13,
      ).ok,
    ).toBe(false);

    // Illegal category
    expect(
      validateTurnDecision(
        { action: 'score', categoryId: 'nonexistent', columnIndex: 0 },
        finalRoll,
        PRESET_CLASSIC_13,
      ).ok,
    ).toBe(false);

    // Valid score
    expect(
      validateTurnDecision(
        { action: 'score', categoryId: 'chance', columnIndex: 0 },
        finalRoll,
        PRESET_CLASSIC_13,
      ).ok,
    ).toBe(true);
  });

  it('cpu-greedy plays valid full games on Maxi, Triple Column, and Custom d8/d10 rulesets', () => {
    const maxiFinal = simulateGame(PRESET_MAXI, ['greedy', 'greedy', 'greedy'], 'maxi-3seat');
    expect(computePlayerTotals(maxiFinal.scorecards[0]!, PRESET_MAXI).filledCount).toBe(20);

    const triple = withColumns(PRESET_CLASSIC_13, ['free', 'down', 'up']);
    const tripleFinal = simulateGame(triple, ['greedy'], 'triple-greedy');
    expect(computePlayerTotals(tripleFinal.scorecards[0]!, triple).filledCount).toBe(39);

    const customD8 = buildCustomRuleset({
      name: '4d8 Custom',
      diceCount: 4,
      dieSides: 8,
      rollsPerTurn: 4,
      bankUnusedRolls: true,
      columns: ['free'],
      upperBonusThreshold: 72,
      upperBonusPoints: 40,
      allowMultiYachtBonus: false,
      multiYachtBonusPoints: 0,
      jokerRules: false,
      categoryIds: ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'yacht', 'chance'],
    });
    const d8Final = simulateGame(customD8, ['greedy'], 'd8-greedy');
    expect(computePlayerTotals(d8Final.scorecards[0]!, customD8).filledCount).toBe(10);
  });

  it('cpu-ev plays strong full games on Classic 13, Yacht, and Nordic and respects standard gate', () => {
    const classicFinal = simulateGame(
      PRESET_CLASSIC_13,
      ['greedy', 'greedy', 'greedy', 'ev'],
      'classic-4seat-mixed',
    );
    const evTotal = computePlayerTotals(classicFinal.scorecards[3]!, PRESET_CLASSIC_13).grandTotal;
    expect(evTotal).toBeGreaterThan(140);

    const yachtFinal = simulateGame(PRESET_YACHT, ['ev'], 'yacht-ev');
    expect(computePlayerTotals(yachtFinal.scorecards[0]!, PRESET_YACHT).filledCount).toBe(12);

    const nordicFinal = simulateGame(PRESET_NORDIC, ['ev'], 'nordic-ev');
    expect(computePlayerTotals(nordicFinal.scorecards[0]!, PRESET_NORDIC).filledCount).toBe(15);

    // Immediately scores a rolled Yacht
    const base = createGame({ seed: 'yacht-check', ruleset: PRESET_CLASSIC_13 });
    const rolledYacht: GameState = { ...base, dice: [6, 6, 6, 6, 6], rollsUsed: 1 };
    const decision = chooseEvDecision(rolledYacht, PRESET_CLASSIC_13);
    expect(decision).toEqual({ action: 'score', categoryId: 'yacht', columnIndex: 0 });

    // Non-standard fallback safety
    const maxiRolled = rollDice(createGame({ seed: 'maxi-ev', ruleset: PRESET_MAXI }), PRESET_MAXI);
    const fallbackDecision = chooseEvDecision(maxiRolled, PRESET_MAXI);
    expect(validateTurnDecision(fallbackDecision, maxiRolled, PRESET_MAXI).ok).toBe(true);
  });

  it('downgrades EV seats when configuring a 3-seat Maxi game', () => {
    const seats: SeatConfig[] = [
      { id: '1', name: 'Human', controller: { type: 'human' } },
      { id: '2', name: 'Greedy', controller: { type: 'cpu-greedy' } },
      { id: '3', name: 'EV', controller: { type: 'cpu-ev' } },
    ];
    const { seats: next, downgradedNames } = downgradeIncompatibleEvSeats(
      seats,
      PRESET_MAXI.isStandard,
    );
    expect(downgradedNames).toEqual(['EV']);
    expect(next.every((s) => s.controller.type !== 'cpu-ev')).toBe(true);
    expect(getLegalScoreCells(rollDice(createGame({ seed: 'm', ruleset: PRESET_MAXI }), PRESET_MAXI), PRESET_MAXI).length).toBe(20);
  });

  it('worker client respects AbortSignal cancellation', async () => {
    const agent = createWorkerCpuAgent('greedy', () => 'normal');
    const state = rollDice(
      createGame({ seed: 'abort-test', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const ac = new AbortController();
    ac.abort();
    await expect(agent.chooseAction(state, 0, ac.signal)).rejects.toThrow(/aborted/i);
  });
});
