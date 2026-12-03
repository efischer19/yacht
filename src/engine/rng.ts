export type FairnessMode = 'shared' | 'independent';

export interface RngState {
  readonly state: number;
  readonly draws: number;
}

/**
 * cyrb128 string hash producing four 32-bit unsigned integers.
 * Pure, deterministic, zero-dependency.
 */
export function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/**
 * Create a serializable mulberry32 PRNG state from any string seed.
 */
export function createRngState(seed: string): RngState {
  const [h1] = cyrb128(seed);
  return { state: h1 >>> 0, draws: 0 };
}

/**
 * Advance mulberry32 by one step, returning a uniform float in [0, 1)
 * alongside the next immutable, JSON-serializable state.
 */
export function nextRandom(rng: RngState): {
  readonly value: number;
  readonly nextState: RngState;
} {
  const nextRaw = (rng.state + 0x6d2b79f5) | 0;
  let t = Math.imul(nextRaw ^ (nextRaw >>> 15), 1 | nextRaw);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return {
    value,
    nextState: { state: nextRaw >>> 0, draws: rng.draws + 1 },
  };
}

/**
 * Roll a single die with faces 1..sides.
 */
export function rollDie(
  rng: RngState,
  sides: number,
): { readonly die: number; readonly nextState: RngState } {
  const { value, nextState } = nextRandom(rng);
  return {
    die: Math.floor(value * sides) + 1,
    nextState,
  };
}

/**
 * Roll `diceCount` dice in deterministic slot order.
 * Always advances the RNG by `diceCount` draws so shared-stream seats stay aligned
 * per slot even when holding different dice.
 */
export function rollDiceSlotAligned(
  rng: RngState,
  currentDice: readonly number[],
  holdMask: readonly boolean[],
  diceCount: number,
  dieSides: number,
): { readonly dice: number[]; readonly nextState: RngState } {
  let cursor = rng;
  const dice: number[] = [];
  const canKeep = currentDice.length === diceCount;
  for (let i = 0; i < diceCount; i++) {
    const rolled = rollDie(cursor, dieSides);
    cursor = rolled.nextState;
    const held = canKeep && holdMask[i] === true;
    const existing = currentDice[i];
    dice.push(held && existing !== undefined ? existing : rolled.die);
  }
  return { dice, nextState: cursor };
}

/**
 * Derive a deterministic per-round PRNG for Shared Dice Stream mode.
 */
export function deriveRoundRngState(seed: string, roundIndex: number): RngState {
  return createRngState(`${seed}:round:${roundIndex}`);
}

/**
 * Derive a deterministic per-seat PRNG for Independent Streams mode.
 */
export function deriveSeatRngState(seed: string, seatIndex: number): RngState {
  return createRngState(`${seed}:seat:${seatIndex}`);
}

/**
 * Format a Date as a deterministic daily seed (YYYY-MM-DD, local calendar date).
 */
export function getDailySeed(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const SEED_ADJECTIVES = [
  'amber', 'azure', 'brisk', 'calm', 'cedar', 'clear', 'coral', 'crisp',
  'dusk', 'fair', 'fresh', 'gilded', 'golden', 'grand', 'harbor', 'ivory',
  'jade', 'keen', 'lively', 'lucky', 'lunar', 'mellow', 'misty', 'noble',
  'nordic', 'ochre', 'open', 'pearl', 'pine', 'placid', 'quiet', 'rapid',
  'regal', 'rosy', 'rustic', 'sable', 'salty', 'sandy', 'scarlet', 'serene',
  'silver', 'sleek', 'smooth', 'solar', 'steady', 'stout', 'sunny', 'swift',
  'tidal', 'timber', 'true', 'velvet', 'vernal', 'vivid', 'warm', 'wild',
  'windy', 'wise', 'witty', 'worthy', 'zenith', 'zesty', 'cobalt', 'copper',
] as const;

const SEED_NOUNS = [
  'anchor', 'atoll', 'bark', 'bay', 'beacon', 'berth', 'bow', 'breeze',
  'buoy', 'cabin', 'cairn', 'cape', 'channel', 'chart', 'clipper', 'coast',
  'compass', 'cove', 'crest', 'current', 'cutter', 'deck', 'dory', 'drift',
  'fjord', 'fleet', 'gale', 'galley', 'gull', 'harbor', 'helm', 'hull',
  'inlet', 'isle', 'jetty', 'keel', 'ketch', 'knot', 'lagoon', 'lantern',
  'ledge', 'marina', 'mast', 'narrows', 'oar', 'pier', 'pilot', 'port',
  'prow', 'quay', 'reef', 'rigging', 'sail', 'schooner', 'shoal', 'skiff',
  'sloop', 'sound', 'spar', 'stern', 'strait', 'swell', 'tide', 'voyage',
] as const;

/**
 * Generate a human-readable 2-word nautical slug seed.
 * Passing an explicit `entropy` string makes generation deterministic for tests.
 */
export function generateRandomSeed(entropy?: string): string {
  const source = entropy ?? `${Date.now()}-${Math.random()}`;
  const rng0 = createRngState(source);
  const step1 = nextRandom(rng0);
  const step2 = nextRandom(step1.nextState);
  const adjIdx = Math.floor(step1.value * SEED_ADJECTIVES.length);
  const nounIdx = Math.floor(step2.value * SEED_NOUNS.length);
  const adj = SEED_ADJECTIVES[adjIdx] as string;
  const noun = SEED_NOUNS[nounIdx] as string;
  return `${adj}-${noun}`;
}

export function isValidRngState(value: unknown): value is RngState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['state'] === 'number' &&
    Number.isInteger(candidate['state']) &&
    candidate['state'] >= 0 &&
    typeof candidate['draws'] === 'number' &&
    Number.isInteger(candidate['draws']) &&
    candidate['draws'] >= 0
  );
}
