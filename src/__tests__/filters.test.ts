import { describe, expect, it } from 'vitest';
import {
  filterAndSortItems,
  getDucatDelta,
  getItemProgress,
  getOverallSummary,
  groupItemsByCategory,
  isNonStandardDucats,
} from '../lib/filters';
import { createEmptyTrackerState, setPartCount, toggleItemMastered, toggleItemOwned } from '../state/storage';
import type { PrimeItem, RelicInfo } from '../types/catalog';

const RELICS: Record<string, RelicInfo> = {
  'Axi B9': {
    id: 'Axi B9',
    tier: 'Axi',
    code: 'B9',
    status: 'vaulted',
    farmLocations: [],
    rewards: [],
  },
  'Meso S16': {
    id: 'Meso S16',
    tier: 'Meso',
    code: 'S16',
    status: 'unvaulted',
    farmLocations: [],
    rewards: [],
  },
};

const ITEMS: PrimeItem[] = [
  {
    id: 'baruuk',
    name: 'Baruuk Prime',
    category: 'Warframes',
    type: 'Warframe',
    masteryReq: 0,
    releaseDate: '2022-12-14',
    imageName: null,
    availability: 'vaulted',
    parts: [
      {
        id: 'baruuk-bp',
        name: 'Blueprint',
        required: 1,
        ducats: 100,
        rarity: 'Rare',
        availability: 'vaulted',
        relics: [{ relicId: 'Axi B9', rarity: 'Rare', intactChance: 2, radiantChance: 10 }],
        missionDrops: [],
      },
      {
        id: 'baruuk-sys',
        name: 'Systems',
        required: 1,
        ducats: 15,
        rarity: 'Common',
        availability: 'vaulted',
        relics: [],
        missionDrops: [],
      },
    ],
  },
  {
    id: 'corufell',
    name: 'Corufell Prime',
    category: 'Melee',
    type: 'Melee',
    masteryReq: 10,
    releaseDate: '2026-08-01',
    imageName: null,
    availability: 'unvaulted',
    parts: [
      {
        id: 'corufell-bp',
        name: 'Blueprint',
        required: 1,
        ducats: 15,
        rarity: 'Common',
        availability: 'unvaulted',
        relics: [{ relicId: 'Meso S16', rarity: 'Common', intactChance: 25.33, radiantChance: 16.67 }],
        missionDrops: [],
      },
    ],
  },
  {
    id: 'nautilus',
    name: 'Nautilus Prime',
    category: 'Sentinels',
    type: 'Sentinel',
    masteryReq: 0,
    releaseDate: '2024-08-21',
    imageName: null,
    availability: 'resurgence',
    parts: [
      {
        id: 'nautilus-bp',
        name: 'Blueprint',
        required: 1,
        ducats: 45,
        rarity: 'Uncommon',
        availability: 'resurgence',
        relics: [],
        missionDrops: [],
      },
    ],
  },
];

describe('filters and sorting', () => {
  it('searches by item name, part name, and relic ID', () => {
    const state = createEmptyTrackerState();

    const byRelic = filterAndSortItems(ITEMS, RELICS, state, {
      search: 'axi b9',
      category: 'All',
      status: 'all',
      availability: 'all',
      sort: 'name',
    });
    expect(byRelic.map((i) => i.name)).toEqual(['Baruuk Prime']);

    const byPart = filterAndSortItems(ITEMS, RELICS, state, {
      search: 'systems',
      category: 'All',
      status: 'all',
      availability: 'all',
      sort: 'name',
    });
    expect(byPart.map((i) => i.name)).toEqual(['Baruuk Prime']);
  });

  it('filters by category group, status, and availability', () => {
    let state = createEmptyTrackerState();
    state = setPartCount(state, 'corufell-bp', 1); // Ready to Build
    state = toggleItemMastered(state, 'nautilus');

    const ready = filterAndSortItems(ITEMS, RELICS, state, {
      search: '',
      category: 'All',
      status: 'ready',
      availability: 'all',
      sort: 'closest',
    });
    expect(ready.map((i) => i.name)).toEqual(['Corufell Prime']);

    const unmastered = filterAndSortItems(ITEMS, RELICS, state, {
      search: '',
      category: 'All',
      status: 'need',
      availability: 'all',
      sort: 'closest',
    });
    expect(unmastered.map((i) => i.name)).toEqual(['Corufell Prime', 'Baruuk Prime']);

    const companions = filterAndSortItems(ITEMS, RELICS, state, {
      search: '',
      category: 'Companions',
      status: 'all',
      availability: 'resurgence',
      sort: 'name',
    });
    expect(companions.map((i) => i.name)).toEqual(['Nautilus Prime']);

    expect(getItemProgress(ITEMS[1], state).isReadyToBuild).toBe(true);
    expect(getOverallSummary(ITEMS, state)).toEqual({
      totalItems: 3,
      masteredCount: 1,
      ownedCount: 0,
      readyCount: 1,
      partsNeededCount: 2,
      unmasteredItemsCount: 2,
    });

    // Marking Baruuk Prime as Owned hides it from Need Parts and shows it in Owned (To Level)
    state = toggleItemOwned(state, 'baruuk');
    expect(
      filterAndSortItems(ITEMS, RELICS, state, {
        search: '',
        category: 'All',
        status: 'need',
        availability: 'all',
        sort: 'name',
      }).map((i) => i.name),
    ).toEqual(['Corufell Prime']);
    expect(
      filterAndSortItems(ITEMS, RELICS, state, {
        search: '',
        category: 'All',
        status: 'owned',
        availability: 'all',
        sort: 'name',
      }).map((i) => i.name),
    ).toEqual(['Baruuk Prime']);
    expect(getOverallSummary(ITEMS, state)).toEqual({
      totalItems: 3,
      masteredCount: 1,
      ownedCount: 1,
      readyCount: 1,
      partsNeededCount: 0,
      unmasteredItemsCount: 2,
    });
  });

  it('detects non-standard ducat values accurately', () => {
    const base = {
      id: 'p',
      name: 'Part',
      required: 1,
      availability: 'unvaulted' as const,
      relics: [],
      missionDrops: [],
    };
    expect(isNonStandardDucats({ ...base, rarity: 'Common', ducats: 15 })).toBe(false);
    expect(isNonStandardDucats({ ...base, rarity: 'Uncommon', ducats: 45 })).toBe(false);
    expect(isNonStandardDucats({ ...base, rarity: 'Rare', ducats: 100 })).toBe(false);
    expect(isNonStandardDucats({ ...base, rarity: 'Common', ducats: 25 })).toBe(true);
    expect(isNonStandardDucats({ ...base, rarity: 'Uncommon', ducats: 65 })).toBe(true);
    expect(isNonStandardDucats({ ...base, rarity: 'Rare', ducats: 65 })).toBe(true);
    expect(isNonStandardDucats({ ...base, rarity: null, ducats: 0 })).toBe(false);

    expect(getDucatDelta({ ...base, rarity: 'Common', ducats: 15 })).toBeNull();
    expect(getDucatDelta({ ...base, rarity: 'Common', ducats: 25 })).toBe('higher');
    expect(getDucatDelta({ ...base, rarity: 'Uncommon', ducats: 65 })).toBe('higher');
    expect(getDucatDelta({ ...base, rarity: 'Uncommon', ducats: 25 })).toBe('lower');
    expect(getDucatDelta({ ...base, rarity: 'Rare', ducats: 65 })).toBe('lower');
    expect(getDucatDelta({ ...base, rarity: null, ducats: 0 })).toBeNull();
  });

  it('groups items into canonical 6-group order merging Arch-Gun and Sentinels', () => {
    const archGun: PrimeItem = {
      id: 'larkspur',
      name: 'Larkspur Prime',
      category: 'Arch-Gun',
      type: 'Arch-Gun',
      masteryReq: 8,
      releaseDate: null,
      imageName: null,
      availability: 'vaulted',
      parts: [],
    };
    const grouped = groupItemsByCategory([ITEMS[2], archGun, ITEMS[1], ITEMS[0]]);
    expect(grouped.map((g) => g.group)).toEqual([
      'Warframes',
      'Melee',
      'Archwing',
      'Companions',
    ]);
    expect(grouped[2].items.map((i) => i.name)).toEqual(['Larkspur Prime']);
    expect(grouped[3].items.map((i) => i.name)).toEqual(['Nautilus Prime']);
  });
});
