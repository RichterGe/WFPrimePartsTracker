import { beforeEach, describe, expect, it } from 'vitest';
import {
  craftItem,
  createEmptyTrackerState,
  cyclePartOwned,
  decrementPartOwned,
  exportTrackerJson,
  loadTrackerState,
  parseImportedState,
  saveTrackerState,
  setPartCount,
  setPreferences,
  STORAGE_KEY,
  toggleItemMastered,
  toggleItemOwned,
  togglePartOwned,
} from '../state/storage';
import type { Catalog, PrimeItem } from '../types/catalog';

const SAMPLE_ITEM: PrimeItem = {
  id: 'baruuk-prime',
  name: 'Baruuk Prime',
  category: 'Warframes',
  type: 'Warframe',
  masteryReq: 0,
  releaseDate: '2022-12-14',
  imageName: null,
  availability: 'vaulted',
  parts: [
    { id: 'bp', name: 'Blueprint', required: 1, ducats: 100, rarity: 'Rare', availability: 'vaulted', relics: [], missionDrops: [] },
    { id: 'barrel', name: 'Barrel', required: 2, ducats: 15, rarity: 'Common', availability: 'vaulted', relics: [], missionDrops: [] },
  ],
};

const SAMPLE_CATALOG: Catalog = {
  schemaVersion: 1,
  generatedAt: '2026-12-27T00:00:00.000Z',
  resurgence: { active: false, expiry: null, relicCount: 0 },
  stats: { totalItems: 2, totalRelics: 0, unvaultedRelics: 0, resurgenceRelics: 0, vaultedRelics: 0 },
  items: [
    SAMPLE_ITEM,
    {
      id: 'ash-prime',
      name: 'Ash Prime',
      category: 'Warframes',
      type: 'Warframe',
      masteryReq: 0,
      releaseDate: '2015-07-07',
      imageName: null,
      availability: 'vaulted',
      parts: [
        { id: 'ash-bp', name: 'Blueprint', required: 1, ducats: 15, rarity: 'Common', availability: 'vaulted', relics: [], missionDrops: [] },
      ],
    },
  ],
  relics: {},
};

describe('tracker storage and state reducers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('toggles owned parts and updates multi-count parts', () => {
    let state = createEmptyTrackerState();
    state = togglePartOwned(state, 'barrel', 2);
    expect(state.ownedParts.barrel).toBe(2);

    state = togglePartOwned(state, 'barrel', 2);
    expect(state.ownedParts.barrel).toBeUndefined();

    state = setPartCount(state, 'barrel', 3);
    expect(state.ownedParts.barrel).toBe(3);

    state = craftItem(state, SAMPLE_ITEM);
    expect(state.ownedParts.barrel).toBe(1); // keeps 1 spare
    expect(state.completedItems['baruuk-prime']).toEqual({ crafted: true });
  });

  it('toggles owned and mastered states linearly', () => {
    let state = createEmptyTrackerState();
    state = toggleItemOwned(state, 'baruuk-prime');
    expect(state.completedItems['baruuk-prime']).toEqual({ crafted: true });

    state = toggleItemOwned(state, 'baruuk-prime');
    expect(state.completedItems['baruuk-prime']).toBeUndefined();

    state = toggleItemOwned(state, 'baruuk-prime');
    state = toggleItemMastered(state, 'baruuk-prime');
    expect(state.completedItems['baruuk-prime']).toEqual({ crafted: true, mastered: true });

    // Unmastering steps back cleanly to Owned; toggling Owned clears it completely
    state = toggleItemMastered(state, 'baruuk-prime');
    expect(state.completedItems['baruuk-prime']).toEqual({ crafted: true });

    state = toggleItemOwned(state, 'baruuk-prime');
    expect(state.completedItems['baruuk-prime']).toBeUndefined();
  });

  it('roundtrips localStorage and survives corrupted data', () => {
    let state = createEmptyTrackerState();
    state = setPartCount(state, 'bp', 1);
    saveTrackerState(state);

    const loaded = loadTrackerState();
    expect(loaded.ownedParts.bp).toBe(1);

    window.localStorage.setItem(STORAGE_KEY, '{not-valid-json');
    expect(loadTrackerState().ownedParts).toEqual({});
  });

  it('parses native backup JSON export and simple missingParts migration JSON', () => {
    let state = createEmptyTrackerState();
    state = setPartCount(state, 'bp', 1);
    const json = exportTrackerJson(state);

    const backupResult = parseImportedState(json, SAMPLE_CATALOG);
    expect(backupResult.ok).toBe(true);
    if (backupResult.ok) {
      expect(backupResult.format).toBe('backup');
      expect(backupResult.state.ownedParts.bp).toBe(1);
    }

    const migrationResult = parseImportedState(
      JSON.stringify({
        missingParts: {
          'Baruuk Prime': ['Blueprint', 'Barrel'],
          'Unknown Prime': ['Stock'],
        },
      }),
      SAMPLE_CATALOG,
    );
    expect(migrationResult.ok).toBe(true);
    if (migrationResult.ok) {
      expect(migrationResult.format).toBe('missingParts');
      // 2 barrels required, 1 listed missing => 1 owned
      expect(migrationResult.state.ownedParts.barrel).toBe(1);
      expect(migrationResult.state.ownedParts.bp).toBeUndefined();
      // Ash Prime not listed => mastered
      expect(migrationResult.state.completedItems['ash-prime']?.mastered).toBe(true);
      expect(migrationResult.summary.unmatchedItems).toEqual(['Unknown Prime']);
    }

    expect(parseImportedState('invalid', SAMPLE_CATALOG).ok).toBe(false);
  });

  it('defaults to Table (compact) view and persists groupByCategory', () => {
    const empty = createEmptyTrackerState();
    expect(empty.preferences.viewMode).toBe('compact');
    expect(empty.preferences.groupByCategory).toBe(false);

    const updated = setPreferences(empty, { viewMode: 'cards', groupByCategory: true });
    saveTrackerState(updated);
    const loaded = loadTrackerState();
    expect(loaded.preferences.viewMode).toBe('cards');
    expect(loaded.preferences.groupByCategory).toBe(true);
  });

  it('cycles multi-copy parts (0 -> 1 -> 2 -> 0) and decrements cleanly', () => {
    let state = createEmptyTrackerState();
    // Single-copy part toggles 0 <-> 1
    state = cyclePartOwned(state, 'bp', 1);
    expect(state.ownedParts.bp).toBe(1);
    state = cyclePartOwned(state, 'bp', 1);
    expect(state.ownedParts.bp).toBeUndefined();

    // Multi-copy part increments 0 -> 1 -> 2 -> 0
    state = cyclePartOwned(state, 'barrel', 2);
    expect(state.ownedParts.barrel).toBe(1);
    state = cyclePartOwned(state, 'barrel', 2);
    expect(state.ownedParts.barrel).toBe(2);
    state = decrementPartOwned(state, 'barrel');
    expect(state.ownedParts.barrel).toBe(1);
    state = cyclePartOwned(state, 'barrel', 2);
    expect(state.ownedParts.barrel).toBe(2);
    state = cyclePartOwned(state, 'barrel', 2);
    expect(state.ownedParts.barrel).toBeUndefined();
    state = decrementPartOwned(state, 'barrel');
    expect(state.ownedParts.barrel).toBeUndefined();
  });
});
