import type { Catalog, EquipmentCategory } from '../types/catalog';
import type { EquipmentCatalog, EquipmentRawCategory } from '../types/equipment';
import type { TrackerState, WarframePlatform } from '../types/tracker';

export const PROFILE_PLATFORMS: ReadonlyArray<{
  id: WarframePlatform;
  label: string;
  baseUrl: string;
}> = [
  { id: 'pc', label: 'PC (Cross-Save)', baseUrl: 'https://api.warframe.com/cdn/getProfileViewingData.php' },
  { id: 'ps4', label: 'PlayStation', baseUrl: 'https://api-ps4.warframe.com/cdn/getProfileViewingData.php' },
  { id: 'xb1', label: 'Xbox', baseUrl: 'https://api-xb1.warframe.com/cdn/getProfileViewingData.php' },
  { id: 'swi', label: 'Nintendo Switch', baseUrl: 'https://api-swi.warframe.com/cdn/getProfileViewingData.php' },
];

export const ACCOUNT_ID_RE = /^[a-f0-9]{24}$/i;

export function buildProfileUrl(platform: WarframePlatform, accountId: string): string {
  const entry = PROFILE_PLATFORMS.find((p) => p.id === platform) ?? PROFILE_PLATFORMS[0];
  return `${entry.baseUrl}?playerId=${encodeURIComponent(accountId.trim())}`;
}

const SUIT_CATEGORIES = new Set<EquipmentCategory | EquipmentRawCategory>([
  'Warframes',
  'Archwing',
  'Sentinels',
  'Pets',
  'K-Drive',
  'Necramech',
]);

/**
 * Mastery affinity threshold matching Warframe's exact XP caps.
 * - Suits (Warframes, Archwings, Sentinels, Pets, K-Drives): 900,000 (Rank 30)
 * - Necramechs: 1,600,000 (Rank 40, 5 Forma)
 * - Weapons / modular: 450,000 (Rank 30)
 * - Rank 40 weapons (Kuva, Tenet, Coda, Paracesis): 800,000 (Rank 40, 5 Forma)
 */
export function getMasteryXpThreshold(
  category: EquipmentCategory | EquipmentRawCategory,
  maxLevelCap: number | undefined,
  requireRank40: boolean,
): number {
  const isSuit = SUIT_CATEGORIES.has(category);
  const isRank40 = maxLevelCap === 40 || category === 'Necramech';
  if (isSuit) {
    return requireRank40 && isRank40 ? 1_600_000 : 900_000;
  }
  return requireRank40 && isRank40 ? 800_000 : 450_000;
}

interface RawProfileObject {
  DisplayName?: unknown;
  PlayerLevel?: unknown;
  LoadOutInventory?: {
    XPInfo?: unknown;
  };
}

function extractProfileObject(parsed: unknown): RawProfileObject | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.Results) && obj.Results[0] && typeof obj.Results[0] === 'object') {
    const first = obj.Results[0] as RawProfileObject;
    if (first.LoadOutInventory && Array.isArray(first.LoadOutInventory.XPInfo)) {
      return first;
    }
  }
  const direct = obj as RawProfileObject;
  if (direct.LoadOutInventory && Array.isArray(direct.LoadOutInventory.XPInfo)) {
    return direct;
  }
  return null;
}

export function isProfileJson(rawText: string): boolean {
  try {
    return extractProfileObject(JSON.parse(rawText)) !== null;
  } catch {
    return false;
  }
}

export interface ProfileImportSuccess {
  ok: true;
  state: TrackerState;
  summary: {
    displayName: string | null;
    masteryRank: number | null;
    matchedPrimes: number;
    matchedEquipment: number;
    newlyMasteredPrimes: number;
    newlyMasteredEquipment: number;
    inProgressCount: number;
    xpEntriesRead: number;
  };
}

export interface ProfileImportError {
  ok: false;
  error: string;
}

export function parseProfileImport(
  rawText: string,
  primeCatalog: Catalog,
  equipmentCatalog: EquipmentCatalog | null,
  currentState: TrackerState,
  options: { requireRank40?: boolean } = {},
): ProfileImportSuccess | ProfileImportError {
  const requireRank40 = options.requireRank40 !== false;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'could not parse input.'}`,
    };
  }

  const profile = extractProfileObject(parsed);
  if (!profile) {
    return {
      ok: false,
      error:
        'Could not find LoadOutInventory.XPInfo in this JSON. Make sure you copied the entire page from getProfileViewingData.php.',
    };
  }

  const xpInfo = profile.LoadOutInventory!.XPInfo as Array<unknown>;
  const xpByType = new Map<string, number>();
  for (const row of xpInfo) {
    if (!row || typeof row !== 'object') continue;
    const rec = row as Record<string, unknown>;
    if (typeof rec.ItemType !== 'string' || typeof rec.XP !== 'number') continue;
    const prev = xpByType.get(rec.ItemType) ?? 0;
    if (rec.XP > prev) {
      xpByType.set(rec.ItemType, rec.XP);
    }
  }

  const nextCompleted = { ...currentState.completedItems };
  let matchedPrimes = 0;
  let newlyMasteredPrimes = 0;
  let matchedEquipment = 0;
  let newlyMasteredEquipment = 0;
  let inProgressCount = 0;

  for (const item of primeCatalog.items) {
    const xp = xpByType.get(item.id);
    if (xp === undefined || xp <= 0) continue;
    const threshold = getMasteryXpThreshold(item.category, undefined, requireRank40);
    if (xp >= threshold) {
      matchedPrimes++;
      if (!nextCompleted[item.id]?.mastered) {
        newlyMasteredPrimes++;
        nextCompleted[item.id] = {
          ...nextCompleted[item.id],
          mastered: true,
        };
      }
    } else {
      inProgressCount++;
    }
  }

  if (equipmentCatalog) {
    for (const item of equipmentCatalog.items) {
      const xp = xpByType.get(item.id);
      if (xp === undefined || xp <= 0) continue;
      const threshold = getMasteryXpThreshold(item.category, item.maxLevelCap, requireRank40);
      if (xp >= threshold) {
        matchedEquipment++;
        if (!nextCompleted[item.id]?.mastered) {
          newlyMasteredEquipment++;
          nextCompleted[item.id] = {
            ...nextCompleted[item.id],
            mastered: true,
          };
        }
      } else {
        inProgressCount++;
      }
    }
  }

  const nextState: TrackerState = {
    ...currentState,
    updatedAt: new Date().toISOString(),
    completedItems: nextCompleted,
  };

  return {
    ok: true,
    state: nextState,
    summary: {
      displayName: typeof profile.DisplayName === 'string' ? profile.DisplayName : null,
      masteryRank: typeof profile.PlayerLevel === 'number' ? profile.PlayerLevel : null,
      matchedPrimes,
      matchedEquipment,
      newlyMasteredPrimes,
      newlyMasteredEquipment,
      inProgressCount,
      xpEntriesRead: xpByType.size,
    },
  };
}
