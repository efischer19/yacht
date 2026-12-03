export type SeatController =
  | { readonly type: 'human' }
  | { readonly type: 'cpu-greedy' }
  | { readonly type: 'cpu-ev' }
  | { readonly type: 'cpu-llm'; readonly profileId: string; readonly persona?: string };

export interface SeatConfig {
  readonly id: string;
  readonly name: string;
  readonly controller: SeatController;
}

export interface TurnLogEntry {
  readonly id: string;
  readonly seatIndex: number;
  readonly seatName: string;
  readonly kind: 'roll' | 'score' | 'fallback' | 'system';
  readonly message: string;
  readonly commentary?: string;
  readonly timestamp: number;
}

export function createDefaultSoloSeat(): SeatConfig[] {
  return [{ id: 'seat-1', name: 'Player 1', controller: { type: 'human' } }];
}

export function isValidSeatController(value: unknown): value is SeatController {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  if (c['type'] === 'human' || c['type'] === 'cpu-greedy' || c['type'] === 'cpu-ev') {
    return true;
  }
  if (c['type'] === 'cpu-llm') {
    return (
      typeof c['profileId'] === 'string' &&
      (c['persona'] === undefined || typeof c['persona'] === 'string')
    );
  }
  return false;
}

export function isValidSeatConfig(value: unknown): value is SeatConfig {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c['id'] === 'string' &&
    c['id'].length > 0 &&
    typeof c['name'] === 'string' &&
    c['name'].trim().length > 0 &&
    isValidSeatController(c['controller'])
  );
}

export function downgradeIncompatibleEvSeats(
  seats: readonly SeatConfig[],
  isStandard: boolean,
): { readonly seats: SeatConfig[]; readonly downgradedNames: string[] } {
  if (isStandard) {
    return { seats: [...seats], downgradedNames: [] };
  }
  const downgradedNames: string[] = [];
  const next = seats.map((seat) => {
    if (seat.controller.type === 'cpu-ev') {
      downgradedNames.push(seat.name);
      return { ...seat, controller: { type: 'cpu-greedy' as const } };
    }
    return seat;
  });
  return { seats: next, downgradedNames };
}
