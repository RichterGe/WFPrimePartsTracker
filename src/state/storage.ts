import type { Catalog, PrimeItem } from '../types/catalog';
import type { TrackerPreferences, TrackerState } from '../types/tracker';

export const STORAGE_KEY = 'wf-prime-tracker:v1';

export function createEmptyTrackerState(): TrackerState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    ownedParts: {},
    completedItems: {},
    preferences: {
      showVaultedRelics: false,
      viewMode: 'compact',
      groupByCategory: false,
    },
  };
}

function sanitizeOwnedParts(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const [k, v] of Object.entries(raw)) {
    const n = typeof v === 'number' ? Math.floor(v) : Number.NaN;
    if (typeof k === 'string' && k.length > 0 && Number.isFinite(n) && n > 0) {
      result[k] = n;
    }
  }
  return result;
}

function sanitizeCompletedItems(raw: unknown): TrackerState['completedItems'] {
  const result: TrackerState['completedItems'] = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k !== 'string' || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const rec = v as Record<string, unknown>;
    const crafted = Boolean(rec.crafted);
    const mastered = Boolean(rec.mastered);
    if (crafted || mastered) {
      result[k] = {
        ...(crafted ? { crafted: true } : {}),
        ...(mastered ? { mastered: true } : {}),
      };
    }
  }
  return result;
}

function sanitizeTrackedEquipment(raw: unknown): Record<string, true> {
  const result: Record<string, true> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.length > 0 && v) {
      result[k] = true;
    }
  }
  return result;
}

const VALID_PLATFORMS = new Set(['pc', 'ps4', 'xb1', 'swi']);

function sanitizePreferences(raw: unknown): TrackerPreferences {
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const accountId =
    typeof rec.warframeAccountId === 'string' && rec.warframeAccountId.trim().length > 0
      ? rec.warframeAccountId.trim()
      : undefined;
  const platform =
    typeof rec.warframePlatform === 'string' && VALID_PLATFORMS.has(rec.warframePlatform)
      ? (rec.warframePlatform as TrackerPreferences['warframePlatform'])
      : undefined;
  return {
    showVaultedRelics: Boolean(rec.showVaultedRelics),
    viewMode: rec.viewMode === 'cards' ? 'cards' : 'compact',
    groupByCategory: Boolean(rec.groupByCategory),
    ...(accountId ? { warframeAccountId: accountId } : {}),
    ...(platform ? { warframePlatform: platform } : {}),
  };
}

export function loadTrackerState(storage: Storage = window.localStorage): TrackerState {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyTrackerState();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
      return createEmptyTrackerState();
    }
    const trackedEquipment = sanitizeTrackedEquipment(parsed.trackedEquipment);
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      ownedParts: sanitizeOwnedParts(parsed.ownedParts),
      completedItems: sanitizeCompletedItems(parsed.completedItems),
      ...(Object.keys(trackedEquipment).length > 0 ? { trackedEquipment } : {}),
      preferences: sanitizePreferences(parsed.preferences),
    };
  } catch {
    return createEmptyTrackerState();
  }
}

export function saveTrackerState(state: TrackerState, storage: Storage = window.localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota exceeded or unavailable; keep app usable in memory.
  }
}

function touch(state: TrackerState): TrackerState {
  return {
    ...state,
    updatedAt: new Date().toISOString(),
  };
}

export function setPartCount(state: TrackerState, partId: string, count: number): TrackerState {
  const nextCount = Math.max(0, Math.floor(count));
  const nextOwned = { ...state.ownedParts };
  if (nextCount === 0) {
    delete nextOwned[partId];
  } else {
    nextOwned[partId] = nextCount;
  }
  return touch({
    ...state,
    ownedParts: nextOwned,
  });
}

export function togglePartOwned(state: TrackerState, partId: string, required: number): TrackerState {
  const current = state.ownedParts[partId] ?? 0;
  const next = current >= required ? 0 : required;
  return setPartCount(state, partId, next);
}

/**
 * Increment a part count up to required, wrapping back to 0 once complete (0 -> 1 -> 2 -> 0).
 * For single-copy parts this behaves identically to togglePartOwned.
 */
export function cyclePartOwned(state: TrackerState, partId: string, required: number): TrackerState {
  const current = state.ownedParts[partId] ?? 0;
  if (required <= 1) {
    return setPartCount(state, partId, current >= 1 ? 0 : 1);
  }
  const next = current < required ? current + 1 : 0;
  return setPartCount(state, partId, next);
}

/**
 * Decrement an owned part count by 1 (clamped at 0).
 */
export function decrementPartOwned(state: TrackerState, partId: string): TrackerState {
  const current = state.ownedParts[partId] ?? 0;
  return setPartCount(state, partId, Math.max(0, current - 1));
}

export function toggleItemOwned(state: TrackerState, itemId: string): TrackerState {
  const prev = state.completedItems[itemId] ?? {};
  const wasOwned = Boolean(prev.crafted) && !prev.mastered;
  const nextCompleted = { ...state.completedItems };
  if (wasOwned) {
    delete nextCompleted[itemId];
  } else {
    nextCompleted[itemId] = {
      crafted: true,
    };
  }
  return touch({
    ...state,
    completedItems: nextCompleted,
  });
}

export function toggleItemMastered(state: TrackerState, itemId: string): TrackerState {
  const prev = state.completedItems[itemId] ?? {};
  const nextMastered = !prev.mastered;
  const nextCompleted = { ...state.completedItems };
  if (!nextMastered && !prev.crafted) {
    delete nextCompleted[itemId];
  } else {
    nextCompleted[itemId] = {
      ...prev,
      mastered: nextMastered || undefined,
    };
  }
  return touch({
    ...state,
    completedItems: nextCompleted,
  });
}

export function toggleTrackedEquipment(state: TrackerState, itemId: string): TrackerState {
  const prev = state.trackedEquipment ?? {};
  const nextTracked = { ...prev };
  if (nextTracked[itemId]) {
    delete nextTracked[itemId];
  } else {
    nextTracked[itemId] = true;
  }
  const hasAny = Object.keys(nextTracked).length > 0;
  return touch({
    ...state,
    trackedEquipment: hasAny ? nextTracked : undefined,
  });
}

export interface CraftableItem {
  id: string;
  parts: ReadonlyArray<{ id: string; required: number }>;
}

export function craftItem(state: TrackerState, item: CraftableItem): TrackerState {
  const nextOwned = { ...state.ownedParts };
  for (const part of item.parts) {
    const current = nextOwned[part.id] ?? 0;
    const remaining = Math.max(0, current - part.required);
    if (remaining === 0) {
      delete nextOwned[part.id];
    } else {
      nextOwned[part.id] = remaining;
    }
  }
  return touch({
    ...state,
    ownedParts: nextOwned,
    completedItems: {
      ...state.completedItems,
      [item.id]: {
        crafted: true,
      },
    },
  });
}

export function setPreferences(
  state: TrackerState,
  patch: Partial<TrackerPreferences>,
): TrackerState {
  return touch({
    ...state,
    preferences: {
      ...state.preferences,
      ...patch,
    },
  });
}

export function exportTrackerJson(state: TrackerState): string {
  return JSON.stringify(state, null, 2);
}

export interface ImportParseResult {
  ok: true;
  state: TrackerState;
  format: 'backup' | 'missingParts';
  summary: {
    ownedPartEntries: number;
    completedItems: number;
    unmatchedItems: string[];
  };
}

export interface ImportParseError {
  ok: false;
  error: string;
}

/**
 * Normalize item/part names for forgiving matching in simple JSON imports.
 */
function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Parse imported JSON supporting either:
 * 1. Native TrackerState backup JSON (`{ version: 1, ownedParts, completedItems, ... }`)
 * 2. Friendly missing-parts JSON (`{ missingParts: { "Baruuk Prime": ["Blueprint", "Systems"] } }`)
 *    where listed items are treated as unmastered and unlisted parts of those items are marked owned,
 *    while all Prime items NOT listed in missingParts are marked mastered!
 */
export function parseImportedState(
  rawText: string,
  catalog: Catalog,
): ImportParseResult | ImportParseError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'could not parse input.'}`,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;

  // Format 1: Native TrackerState backup
  if (obj.version === 1 || ('ownedParts' in obj && !('missingParts' in obj))) {
    const ownedParts = sanitizeOwnedParts(obj.ownedParts);
    const completedItems = sanitizeCompletedItems(obj.completedItems);
    const trackedEquipment = sanitizeTrackedEquipment(obj.trackedEquipment);
    const preferences = sanitizePreferences(obj.preferences);
    const nextState: TrackerState = {
      version: 1,
      updatedAt: new Date().toISOString(),
      ownedParts,
      completedItems,
      ...(Object.keys(trackedEquipment).length > 0 ? { trackedEquipment } : {}),
      preferences,
    };
    return {
      ok: true,
      state: nextState,
      format: 'backup',
      summary: {
        ownedPartEntries: Object.keys(ownedParts).length,
        completedItems: Object.keys(completedItems).length,
        unmatchedItems: [],
      },
    };
  }

  // Format 2: Simple missingParts JSON for easy sheet migration
  if (obj.missingParts && typeof obj.missingParts === 'object' && !Array.isArray(obj.missingParts)) {
    const missingMap = obj.missingParts as Record<string, unknown>;
    const itemByNormName = new Map<string, PrimeItem>();
    for (const item of catalog.items) {
      itemByNormName.set(normalizeName(item.name), item);
    }

    const unmatchedItems: string[] = [];
    const matchedItemIds = new Set<string>();
    const ownedParts: Record<string, number> = {};
    const completedItems: TrackerState['completedItems'] = {};

    for (const [rawItemName, rawMissingList] of Object.entries(missingMap)) {
      const matched = itemByNormName.get(normalizeName(rawItemName));
      if (!matched) {
        unmatchedItems.push(rawItemName);
        continue;
      }
      matchedItemIds.add(matched.id);

      const missingNames = Array.isArray(rawMissingList)
        ? rawMissingList.filter((x): x is string => typeof x === 'string').map(normalizeName)
        : [];

      // Count how many copies of each part name are listed as missing
      const missingCounts = new Map<string, number>();
      for (const mn of missingNames) {
        missingCounts.set(mn, (missingCounts.get(mn) || 0) + 1);
      }

      for (const part of matched.parts) {
        const pn = normalizeName(part.name);
        const missingQty = missingCounts.get(pn) ?? 0;
        const ownedQty = Math.max(0, part.required - missingQty);
        if (ownedQty > 0) {
          ownedParts[part.id] = ownedQty;
        }
      }
    }

    // Mark items not mentioned in missingParts as mastered unless explicitly opted out
    const markOthersMastered = obj.markUnlistedMastered !== false;
    if (markOthersMastered) {
      for (const item of catalog.items) {
        if (!matchedItemIds.has(item.id)) {
          completedItems[item.id] = { mastered: true };
        }
      }
    }

    return {
      ok: true,
      state: {
        version: 1,
        updatedAt: new Date().toISOString(),
        ownedParts,
        completedItems,
        preferences: sanitizePreferences(obj.preferences),
      },
      format: 'missingParts',
      summary: {
        ownedPartEntries: Object.keys(ownedParts).length,
        completedItems: Object.keys(completedItems).length,
        unmatchedItems,
      },
    };
  }

  return {
    ok: false,
    error: 'Unrecognized format. Provide a backup JSON (version: 1) or a { "missingParts": { ... } } object.',
  };
}
