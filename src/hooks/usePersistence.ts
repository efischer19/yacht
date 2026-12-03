import { isValidGameState, type GameState } from '../engine';
import { isValidSeatConfig, type SeatConfig, type TurnLogEntry } from '../types/seats';

export const SAVED_GAME_STORAGE_KEY = 'yacht:saved-game:v1';
export const THEME_STORAGE_KEY = 'yacht:theme:v1';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface SavedGameSnapshot {
  readonly version: 1;
  readonly game: GameState;
  readonly seats: readonly SeatConfig[];
  readonly turnLog: readonly TurnLogEntry[];
  readonly savedAt: number;
}

function isValidTurnLogEntry(value: unknown): value is TurnLogEntry {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c['id'] === 'string' &&
    typeof c['seatIndex'] === 'number' &&
    typeof c['seatName'] === 'string' &&
    (c['kind'] === 'roll' ||
      c['kind'] === 'score' ||
      c['kind'] === 'fallback' ||
      c['kind'] === 'system') &&
    typeof c['message'] === 'string' &&
    typeof c['timestamp'] === 'number' &&
    (c['commentary'] === undefined || typeof c['commentary'] === 'string')
  );
}

export function isValidSavedGameSnapshot(value: unknown): value is SavedGameSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  if (c['version'] !== 1) return false;
  if (!isValidGameState(c['game'])) return false;
  if (
    !Array.isArray(c['seats']) ||
    c['seats'].length !== c['game'].playerCount ||
    !c['seats'].every(isValidSeatConfig)
  ) {
    return false;
  }
  if (!Array.isArray(c['turnLog']) || !c['turnLog'].every(isValidTurnLogEntry)) {
    return false;
  }
  if (typeof c['savedAt'] !== 'number') return false;
  return true;
}

export function loadSavedGame(storage?: Pick<Storage, 'getItem'>): SavedGameSnapshot | null {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return null;
  try {
    const raw = target.getItem(SAVED_GAME_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidSavedGameSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGameSnapshot(
  snapshot: SavedGameSnapshot,
  storage?: Pick<Storage, 'setItem'>,
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(SAVED_GAME_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / private-browsing errors cleanly
  }
}

export function clearSavedGame(storage?: Pick<Storage, 'removeItem'>): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.removeItem(SAVED_GAME_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export function loadThemePreference(storage?: Pick<Storage, 'getItem'>): ThemePreference {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return 'system';
  try {
    const raw = target.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(
  theme: ThemePreference,
  storage?: Pick<Storage, 'setItem'>,
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors cleanly
  }
}
