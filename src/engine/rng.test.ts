import { describe, expect, it } from 'vitest';
import {
  createRngState,
  cyrb128,
  deriveRoundRngState,
  deriveSeatRngState,
  generateRandomSeed,
  getDailySeed,
  isValidRngState,
  nextRandom,
  rollDiceSlotAligned,
  rollDie,
} from './rng';

describe('rng', () => {
  it('cyrb128 produces stable unsigned 32-bit hashes', () => {
    const a = cyrb128('2026-12-02');
    const b = cyrb128('2026-12-02');
    const c = cyrb128('2026-12-03');
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    for (const lane of a) {
      expect(Number.isInteger(lane)).toBe(true);
      expect(lane).toBeGreaterThanOrEqual(0);
      expect(lane).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it('mulberry32 is deterministic and resumable across JSON serialization', () => {
    let cursorA = createRngState('amber-harbor');
    const sequenceA: number[] = [];
    for (let i = 0; i < 20; i++) {
      const step = nextRandom(cursorA);
      expect(step.value).toBeGreaterThanOrEqual(0);
      expect(step.value).toBeLessThan(1);
      sequenceA.push(step.value);
      cursorA = step.nextState;
    }

    // Advance 7 steps, serialize to JSON, deserialize, and finish the remaining 13 steps
    let cursorB = createRngState('amber-harbor');
    const sequenceB: number[] = [];
    for (let i = 0; i < 7; i++) {
      const step = nextRandom(cursorB);
      sequenceB.push(step.value);
      cursorB = step.nextState;
    }
    const restored: unknown = JSON.parse(JSON.stringify(cursorB));
    expect(isValidRngState(restored)).toBe(true);
    let cursorRestored = restored as typeof cursorB;
    for (let i = 0; i < 13; i++) {
      const step = nextRandom(cursorRestored);
      sequenceB.push(step.value);
      cursorRestored = step.nextState;
    }

    expect(sequenceB).toEqual(sequenceA);
    expect(cursorRestored.draws).toBe(20);
  });

  it('rollDie covers the full 1..sides range for d4, d6, d8, and d10', () => {
    for (const sides of [4, 6, 8, 10]) {
      let rng = createRngState(`sides-${sides}`);
      const seen = new Set<number>();
      for (let i = 0; i < 250; i++) {
        const res = rollDie(rng, sides);
        expect(res.die).toBeGreaterThanOrEqual(1);
        expect(res.die).toBeLessThanOrEqual(sides);
        seen.add(res.die);
        rng = res.nextState;
      }
      expect(seen.size).toBe(sides);
    }
  });

  it('rollDiceSlotAligned keeps held dice and aligns unheld slots in shared mode', () => {
    const roundRng = deriveRoundRngState('shared-seed', 0);
    // Initial roll for both players
    const p1Roll1 = rollDiceSlotAligned(roundRng, [], [], 5, 6);
    const p2Roll1 = rollDiceSlotAligned(roundRng, [], [], 5, 6);
    expect(p1Roll1.dice).toEqual(p2Roll1.dice);

    // Player 1 holds index 0; Player 2 holds index 1
    const p1Roll2 = rollDiceSlotAligned(
      p1Roll1.nextState,
      p1Roll1.dice,
      [true, false, false, false, false],
      5,
      6,
    );
    const p2Roll2 = rollDiceSlotAligned(
      p2Roll1.nextState,
      p2Roll1.dice,
      [false, true, false, false, false],
      5,
      6,
    );

    // Held indices kept their values
    expect(p1Roll2.dice[0]).toBe(p1Roll1.dice[0]);
    expect(p2Roll2.dice[1]).toBe(p2Roll1.dice[1]);
    // Unheld slots 2, 3, 4 received identical draws for both players
    expect(p1Roll2.dice.slice(2)).toEqual(p2Roll2.dice.slice(2));
    expect(p1Roll2.nextState).toEqual(p2Roll2.nextState);
  });

  it('deriveSeatRngState gives independent streams per seat', () => {
    const s0 = deriveSeatRngState('same-seed', 0);
    const s1 = deriveSeatRngState('same-seed', 1);
    expect(s0).not.toEqual(s1);
    expect(deriveSeatRngState('same-seed', 0)).toEqual(s0);
  });

  it('formats daily seeds and generates 2-word slug seeds', () => {
    expect(getDailySeed(new Date(2026, 11, 2))).toBe('2026-12-02');
    expect(getDailySeed(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(getDailySeed()).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const slug1 = generateRandomSeed('fixed-entropy-1');
    const slug2 = generateRandomSeed('fixed-entropy-1');
    const slug3 = generateRandomSeed('fixed-entropy-2');
    expect(slug1).toBe(slug2);
    expect(slug1).not.toBe(slug3);
    expect(slug1).toMatch(/^[a-z]+-[a-z]+$/);
    expect(generateRandomSeed()).toMatch(/^[a-z]+-[a-z]+$/);
  });

  it('validates RngState safely', () => {
    expect(isValidRngState({ state: 123, draws: 4 })).toBe(true);
    expect(isValidRngState(null)).toBe(false);
    expect(isValidRngState('bad')).toBe(false);
    expect(isValidRngState({ state: -1, draws: 0 })).toBe(false);
    expect(isValidRngState({ state: 1.5, draws: 0 })).toBe(false);
    expect(isValidRngState({ state: 1, draws: -2 })).toBe(false);
  });
});
