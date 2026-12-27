import { describe, expect, it } from 'vitest';
import {
  filterAndSortEquipment,
  getEquipmentGroup,
  getEquipmentSummary,
  groupEquipmentByCategory,
} from '../lib/equipmentFilters';
import {
  craftItem,
  createEmptyTrackerState,
  toggleItemMastered,
  toggleTrackedEquipment,
} from '../state/storage';
import type { EquipmentItem } from '../types/equipment';

const ITEMS: EquipmentItem[] = [
  {
    id: 'qorvex',
    name: 'Qorvex',
    category: 'Warframes',
    type: 'Warframe',
    masteryReq: 0,
    releaseDate: '2023-12-13',
    imageName: null,
    wikiUrl: 'https://wiki.warframe.com/w/Qorvex',
    sourceTags: ['drops'],
    sourceLabel: 'Mission / Bounty',
    parts: [
      { id: 'q-bp', name: 'Blueprint', required: 1, drops: [] },
      { id: 'q-sys', name: 'Systems', required: 1, drops: [{ location: 'Entrati Lab Bounty', chance: 12.4 }] },
    ],
    itemDrops: [],
  },
  {
    id: 'kuva-sobek',
    name: 'Kuva Sobek',
    category: 'Primary',
    type: 'Shotgun',
    masteryReq: 15,
    releaseDate: '2024-05-15',
    imageName: null,
    wikiUrl: 'https://wiki.warframe.com/w/Kuva_Sobek',
    sourceTags: ['adversary'],
    sourceLabel: 'Kuva Lich',
    parts: [],
    itemDrops: [],
  },
  {
    id: 'voidrig',
    name: 'Voidrig',
    category: 'Necramech',
    type: 'Necramech',
    masteryReq: 0,
    releaseDate: '2020-08-25',
    imageName: null,
    wikiUrl: 'https://wiki.warframe.com/w/Voidrig',
    sourceTags: [],
    sourceLabel: 'Necramech',
    parts: [],
    itemDrops: [],
  },
  {
    id: 'balla',
    name: 'Balla',
    category: 'Zaw',
    type: 'Zaw Component',
    masteryReq: 0,
    releaseDate: '2017-10-12',
    imageName: null,
    wikiUrl: 'https://wiki.warframe.com/w/Balla',
    sourceTags: ['modular'],
    sourceLabel: 'Zaw',
    parts: [],
    itemDrops: [],
  },
];

describe('equipment filters, grouping, and tracking', () => {
  it('groups Vehicles and Modular categories cleanly', () => {
    expect(getEquipmentGroup('Necramech')).toBe('Vehicles');
    expect(getEquipmentGroup('K-Drive')).toBe('Vehicles');
    expect(getEquipmentGroup('Zaw')).toBe('Modular');
    expect(getEquipmentGroup('Kitgun')).toBe('Modular');
    expect(getEquipmentGroup('Amp')).toBe('Modular');
    expect(getEquipmentGroup('SentinelWeapons')).toBe('Companions');

    const grouped = groupEquipmentByCategory([ITEMS[3], ITEMS[2], ITEMS[1], ITEMS[0]]);
    expect(grouped.map((g) => g.group)).toEqual(['Warframes', 'Primary', 'Vehicles', 'Modular']);
  });

  it('filters by tracked wishlist, source tag, and drop search', () => {
    let state = createEmptyTrackerState();
    state = toggleTrackedEquipment(state, 'kuva-sobek');
    state = toggleItemMastered(state, 'balla');

    const tracked = filterAndSortEquipment(ITEMS, state, {
      search: '',
      category: 'All',
      status: 'tracked',
      source: 'all',
      sort: 'name',
    });
    expect(tracked.map((i) => i.name)).toEqual(['Kuva Sobek']);

    const adversaries = filterAndSortEquipment(ITEMS, state, {
      search: '',
      category: 'All',
      status: 'need',
      source: 'adversary',
      sort: 'name',
    });
    expect(adversaries.map((i) => i.name)).toEqual(['Kuva Sobek']);

    const byDrop = filterAndSortEquipment(ITEMS, state, {
      search: 'entrati lab',
      category: 'All',
      status: 'all',
      source: 'all',
      sort: 'name',
    });
    expect(byDrop.map((i) => i.name)).toEqual(['Qorvex']);

    expect(getEquipmentSummary(ITEMS, state)).toEqual({
      totalItems: 4,
      masteredCount: 1,
      ownedCount: 0,
      trackedCount: 1,
      readyCount: 0,
      partsNeededCount: 2,
    });

    // Generalized craftItem marks non-Prime multi-part items as Owned (To Level), not Mastered
    state = craftItem(state, ITEMS[0]);
    expect(state.completedItems.qorvex).toEqual({ crafted: true });
    expect(state.completedItems.qorvex?.mastered).toBeUndefined();

    // Owned items are hidden from 'need' and shown in 'owned'
    const ownedOnly = filterAndSortEquipment(ITEMS, state, {
      search: '',
      category: 'All',
      status: 'owned',
      source: 'all',
      sort: 'name',
    });
    expect(ownedOnly.map((i) => i.name)).toEqual(['Qorvex']);

    const needOnly = filterAndSortEquipment(ITEMS, state, {
      search: '',
      category: 'All',
      status: 'need',
      source: 'all',
      sort: 'name',
    });
    expect(needOnly.map((i) => i.name)).toEqual(['Kuva Sobek', 'Voidrig']);

    expect(getEquipmentSummary(ITEMS, state)).toEqual({
      totalItems: 4,
      masteredCount: 1,
      ownedCount: 1,
      trackedCount: 1,
      readyCount: 0,
      partsNeededCount: 0,
    });
  });
});
