import { describe, expect, it } from 'vitest';
import {
  buildProfileUrl,
  getMasteryXpThreshold,
  isProfileJson,
  parseProfileImport,
} from '../lib/profileImport';
import {
  createEmptyTrackerState,
  setPartCount,
  toggleItemMastered,
  toggleTrackedEquipment,
} from '../state/storage';
import type { Catalog } from '../types/catalog';
import type { EquipmentCatalog } from '../types/equipment';

const PRIME_CATALOG: Catalog = {
  schemaVersion: 1,
  generatedAt: '2026-12-27T00:00:00.000Z',
  resurgence: { active: false, expiry: null, relicCount: 0 },
  stats: { totalItems: 2, totalRelics: 0, unvaultedRelics: 0, resurgenceRelics: 0, vaultedRelics: 0 },
  items: [
    {
      id: '/Lotus/Powersuits/Pacifist/BaruukPrime',
      name: 'Baruuk Prime',
      category: 'Warframes',
      type: 'Warframe',
      masteryReq: 0,
      releaseDate: null,
      imageName: null,
      availability: 'vaulted',
      parts: [{ id: 'b-bp', name: 'Blueprint', required: 1, ducats: 100, rarity: 'Rare', availability: 'vaulted', relics: [], missionDrops: [] }],
    },
    {
      id: '/Lotus/Weapons/Tenno/BratonPrime',
      name: 'Braton Prime',
      category: 'Primary',
      type: 'Rifle',
      masteryReq: 8,
      releaseDate: null,
      imageName: null,
      availability: 'unvaulted',
      parts: [],
    },
  ],
  relics: {},
};

const EQUIPMENT_CATALOG: EquipmentCatalog = {
  schemaVersion: 1,
  generatedAt: '2026-12-27T00:00:00.000Z',
  stats: { totalItems: 2, multiPartItems: 0, singleItems: 2, itemsWithDrops: 0 },
  items: [
    {
      id: '/Lotus/Weapons/Grineer/KuvaSobek',
      name: 'Kuva Sobek',
      category: 'Primary',
      type: 'Shotgun',
      masteryReq: 15,
      maxLevelCap: 40,
      releaseDate: null,
      imageName: null,
      wikiUrl: 'https://wiki.warframe.com/w/Kuva_Sobek',
      sourceTags: ['adversary'],
      sourceLabel: 'Kuva Lich',
      parts: [],
      itemDrops: [],
    },
    {
      id: '/Lotus/Powersuits/EntratiMech/Voidrig',
      name: 'Voidrig',
      category: 'Necramech',
      type: 'Necramech',
      masteryReq: 0,
      maxLevelCap: 40,
      releaseDate: null,
      imageName: null,
      wikiUrl: 'https://wiki.warframe.com/w/Voidrig',
      sourceTags: [],
      sourceLabel: 'Necramech',
      parts: [],
      itemDrops: [],
    },
  ],
};

describe('profileImport', () => {
  it('computes exact Rank 30 and Rank 40 XP thresholds', () => {
    expect(getMasteryXpThreshold('Warframes', undefined, true)).toBe(900_000);
    expect(getMasteryXpThreshold('Primary', undefined, true)).toBe(450_000);
    expect(getMasteryXpThreshold('Primary', 40, true)).toBe(800_000);
    expect(getMasteryXpThreshold('Primary', 40, false)).toBe(450_000);
    expect(getMasteryXpThreshold('Necramech', 40, true)).toBe(1_600_000);
    expect(getMasteryXpThreshold('Necramech', 40, false)).toBe(900_000);
    expect(getMasteryXpThreshold('K-Drive', undefined, true)).toBe(900_000);
    expect(getMasteryXpThreshold('Zaw', undefined, true)).toBe(450_000);
  });

  it('builds platform URLs and detects profile JSON shape', () => {
    expect(buildProfileUrl('pc', '505875fb1a4d80894a000000')).toBe(
      'https://api.warframe.com/cdn/getProfileViewingData.php?playerId=505875fb1a4d80894a000000',
    );
    expect(buildProfileUrl('swi', '505875fb1a4d80894a000000')).toBe(
      'https://api-swi.warframe.com/cdn/getProfileViewingData.php?playerId=505875fb1a4d80894a000000',
    );

    expect(
      isProfileJson(JSON.stringify({ Results: [{ LoadOutInventory: { XPInfo: [] } }] })),
    ).toBe(true);
    expect(isProfileJson(JSON.stringify({ version: 1, ownedParts: {} }))).toBe(false);
    expect(isProfileJson('{bad')).toBe(false);
  });

  it('merges mastered items with Rank 40 default and preserves existing parts/tracked/manual state', () => {
    let state = createEmptyTrackerState();
    state = setPartCount(state, 'b-bp', 1);
    state = toggleItemMastered(state, '/Lotus/Weapons/Tenno/BratonPrime');
    state = toggleTrackedEquipment(state, '/Lotus/Weapons/Grineer/KuvaSobek');

    const rawProfile = JSON.stringify({
      Results: [
        {
          DisplayName: 'TennoTest',
          PlayerLevel: 28,
          LoadOutInventory: {
            XPInfo: [
              { ItemType: '/Lotus/Powersuits/Pacifist/BaruukPrime', XP: 950_000 }, // mastered
              { ItemType: '/Lotus/Weapons/Tenno/BratonPrime', XP: 450_000 }, // already mastered manually
              { ItemType: '/Lotus/Weapons/Grineer/KuvaSobek', XP: 450_000 }, // Rank 30 only!
              { ItemType: '/Lotus/Powersuits/EntratiMech/Voidrig', XP: 1_650_000 }, // Rank 40 mastered!
            ],
          },
        },
      ],
    });

    // Strict Rank 40 (default)
    const strictRes = parseProfileImport(rawProfile, PRIME_CATALOG, EQUIPMENT_CATALOG, state, {
      requireRank40: true,
    });
    expect(strictRes.ok).toBe(true);
    if (strictRes.ok) {
      expect(strictRes.summary.displayName).toBe('TennoTest');
      expect(strictRes.summary.masteryRank).toBe(28);
      expect(strictRes.summary.matchedPrimes).toBe(2);
      expect(strictRes.summary.newlyMasteredPrimes).toBe(1);
      expect(strictRes.summary.matchedEquipment).toBe(1);
      expect(strictRes.summary.newlyMasteredEquipment).toBe(1);
      expect(strictRes.summary.inProgressCount).toBe(1); // Kuva Sobek below Rank 40

      expect(strictRes.state.ownedParts['b-bp']).toBe(1); // preserved
      expect(strictRes.state.trackedEquipment?.['/Lotus/Weapons/Grineer/KuvaSobek']).toBe(true); // preserved
      expect(strictRes.state.completedItems['/Lotus/Powersuits/Pacifist/BaruukPrime']?.mastered).toBe(true);
      expect(strictRes.state.completedItems['/Lotus/Powersuits/EntratiMech/Voidrig']?.mastered).toBe(true);
      expect(strictRes.state.completedItems['/Lotus/Weapons/Grineer/KuvaSobek']).toBeUndefined();
    }

    // Opt-in Rank 30
    const r30Res = parseProfileImport(rawProfile, PRIME_CATALOG, EQUIPMENT_CATALOG, state, {
      requireRank40: false,
    });
    expect(r30Res.ok).toBe(true);
    if (r30Res.ok) {
      expect(r30Res.summary.matchedEquipment).toBe(2);
      expect(r30Res.summary.inProgressCount).toBe(0);
      expect(r30Res.state.completedItems['/Lotus/Weapons/Grineer/KuvaSobek']?.mastered).toBe(true);
    }
  });
});
