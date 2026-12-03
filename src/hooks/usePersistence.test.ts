import { describe, expect, it } from 'vitest';
import { createGame, PRESET_CLASSIC_13, rollDice } from '../engine';
import { createDefaultSoloSeat } from '../types/seats';
import {
  clearSavedGame,
  loadSavedGame,
  loadThemePreference,
  saveGameSnapshot,
  saveThemePreference,
  SAVED_GAME_STORAGE_KEY,
  type SavedGameSnapshot,
} from './usePersistence';

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('usePersistence', () => {
  it('saves, loads, and clears a valid game snapshot', () => {
    const storage = makeMemoryStorage();
    const game = rollDice(
      createGame({ seed: 'persist-test', ruleset: PRESET_CLASSIC_13 }),
      PRESET_CLASSIC_13,
    );
    const snapshot: SavedGameSnapshot = {
      version: 1,
      game,
      seats: createDefaultSoloSeat(),
      turnLog: [
        {
          id: 'log-1',
          seatIndex: 0,
          seatName: 'Player 1',
          kind: 'roll',
          message: 'Rolled 1, 2, 3, 4, 5',
          timestamp: 12345,
        },
      ],
      savedAt: 12345,
    };

    saveGameSnapshot(snapshot, storage);
    const loaded = loadSavedGame(storage);
    expect(loaded).toEqual(snapshot);

    clearSavedGame(storage);
    expect(loadSavedGame(storage)).toBeNull();
  });

  it('returns null on corrupted or mismatched localStorage payloads', () => {
    const storage = makeMemoryStorage();
    storage.setItem(SAVED_GAME_STORAGE_KEY, '{not-json');
    expect(loadSavedGame(storage)).toBeNull();

    storage.setItem(SAVED_GAME_STORAGE_KEY, JSON.stringify({ version: 2 }));
    expect(loadSavedGame(storage)).toBeNull();
  });

  it('persists and loads theme preference safely', () => {
    const storage = makeMemoryStorage();
    expect(loadThemePreference(storage)).toBe('system');
    saveThemePreference('dark', storage);
    expect(loadThemePreference(storage)).toBe('dark');
    saveThemePreference('light', storage);
    expect(loadThemePreference(storage)).toBe('light');
  });
});
