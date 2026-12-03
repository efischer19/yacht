import { describe, expect, it } from 'vitest';
import {
  createDefaultSoloSeat,
  downgradeIncompatibleEvSeats,
  isValidSeatConfig,
  isValidSeatController,
  type SeatConfig,
} from './seats';

describe('seats', () => {
  it('validates seat controllers and configs', () => {
    expect(isValidSeatController({ type: 'human' })).toBe(true);
    expect(isValidSeatController({ type: 'cpu-greedy' })).toBe(true);
    expect(isValidSeatController({ type: 'cpu-ev' })).toBe(true);
    expect(isValidSeatController({ type: 'cpu-llm', profileId: 'local-1' })).toBe(true);
    expect(
      isValidSeatController({ type: 'cpu-llm', profileId: 'local-1', persona: 'Bold' }),
    ).toBe(true);
    expect(isValidSeatController({ type: 'cpu-llm', profileId: 123 })).toBe(false);
    expect(isValidSeatController({ type: 'unknown' })).toBe(false);
    expect(isValidSeatController(null)).toBe(false);

    expect(isValidSeatConfig(createDefaultSoloSeat()[0])).toBe(true);
    expect(isValidSeatConfig({ id: '', name: 'A', controller: { type: 'human' } })).toBe(false);
    expect(isValidSeatConfig({ id: 's1', name: '  ', controller: { type: 'human' } })).toBe(false);
  });

  it('downgrades cpu-ev seats to cpu-greedy on non-standard rulesets only', () => {
    const seats: SeatConfig[] = [
      { id: 's1', name: 'Alice', controller: { type: 'human' } },
      { id: 's2', name: 'EV Bot', controller: { type: 'cpu-ev' } },
      { id: 's3', name: 'Greedy Bot', controller: { type: 'cpu-greedy' } },
    ];

    const onStandard = downgradeIncompatibleEvSeats(seats, true);
    expect(onStandard.downgradedNames).toEqual([]);
    expect(onStandard.seats[1]?.controller.type).toBe('cpu-ev');

    const onNonStandard = downgradeIncompatibleEvSeats(seats, false);
    expect(onNonStandard.downgradedNames).toEqual(['EV Bot']);
    expect(onNonStandard.seats[1]?.controller.type).toBe('cpu-greedy');
    expect(onNonStandard.seats[0]?.controller.type).toBe('human');
  });
});
