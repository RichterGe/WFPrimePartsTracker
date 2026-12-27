import type { EquipmentCategory, PrimeItem, PrimePart, Rarity, RelicInfo } from '../types/catalog';
import type { CategoryFilter, FilterOptions, TrackerState } from '../types/tracker';

export const STANDARD_DUCATS: Record<Rarity, number> = {
  Common: 15,
  Uncommon: 45,
  Rare: 100,
};

export function getDucatDelta(part: PrimePart): 'higher' | 'lower' | null {
  if (part.rarity == null || part.ducats <= 0) return null;
  const standard = STANDARD_DUCATS[part.rarity];
  if (part.ducats > standard) return 'higher';
  if (part.ducats < standard) return 'lower';
  return null;
}

export function isNonStandardDucats(part: PrimePart): boolean {
  return getDucatDelta(part) !== null;
}

export type CategoryGroup = Exclude<CategoryFilter, 'All'>;

export const CATEGORY_GROUP_ORDER: ReadonlyArray<CategoryGroup> = [
  'Warframes',
  'Primary',
  'Secondary',
  'Melee',
  'Archwing',
  'Companions',
];

export const CATEGORY_GROUPS: ReadonlyArray<CategoryFilter> = ['All', ...CATEGORY_GROUP_ORDER];

export function getCategoryGroup(category: EquipmentCategory): CategoryGroup {
  if (category === 'Archwing' || category === 'Arch-Gun' || category === 'Arch-Melee') {
    return 'Archwing';
  }
  if (category === 'Sentinels' || category === 'Pets') {
    return 'Companions';
  }
  return category;
}

export function matchesCategoryGroup(category: EquipmentCategory, group: CategoryFilter): boolean {
  if (group === 'All') return true;
  return getCategoryGroup(category) === group;
}

export function groupItemsByCategory(
  items: PrimeItem[],
): Array<{ group: CategoryGroup; items: PrimeItem[] }> {
  const buckets = new Map<CategoryGroup, PrimeItem[]>();
  for (const item of items) {
    const group = getCategoryGroup(item.category);
    const list = buckets.get(group);
    if (list) {
      list.push(item);
    } else {
      buckets.set(group, [item]);
    }
  }
  return CATEGORY_GROUP_ORDER.filter((g) => buckets.has(g)).map((group) => ({
    group,
    items: buckets.get(group)!,
  }));
}

export interface ItemProgress {
  ownedRequired: number;
  totalRequired: number;
  missingCount: number;
  completionRatio: number;
  isReadyToBuild: boolean;
  isOwned: boolean;
  isMastered: boolean;
  isCrafted: boolean;
}

export function getItemProgress(item: PrimeItem, state: TrackerState): ItemProgress {
  let ownedRequired = 0;
  let totalRequired = 0;
  for (const part of item.parts) {
    const owned = state.ownedParts[part.id] ?? 0;
    totalRequired += part.required;
    ownedRequired += Math.min(owned, part.required);
  }
  const missingCount = Math.max(0, totalRequired - ownedRequired);
  const completed = state.completedItems[item.id];
  const isMastered = Boolean(completed?.mastered);
  const isCrafted = Boolean(completed?.crafted);
  const isOwned = isCrafted && !isMastered;
  const isReadyToBuild = totalRequired > 0 && missingCount === 0 && !isMastered && !isOwned;
  const completionRatio = totalRequired > 0 ? ownedRequired / totalRequired : 0;

  return {
    ownedRequired,
    totalRequired,
    missingCount,
    completionRatio,
    isReadyToBuild,
    isOwned,
    isMastered,
    isCrafted,
  };
}

export interface OverallSummary {
  totalItems: number;
  masteredCount: number;
  ownedCount: number;
  readyCount: number;
  partsNeededCount: number;
  unmasteredItemsCount: number;
}

export function getOverallSummary(items: PrimeItem[], state: TrackerState): OverallSummary {
  let masteredCount = 0;
  let ownedCount = 0;
  let readyCount = 0;
  let partsNeededCount = 0;
  let unmasteredItemsCount = 0;

  for (const item of items) {
    const prog = getItemProgress(item, state);
    if (prog.isMastered) {
      masteredCount++;
      continue;
    }
    unmasteredItemsCount++;
    if (prog.isOwned) {
      ownedCount++;
      continue;
    }
    if (prog.isReadyToBuild) {
      readyCount++;
    } else {
      partsNeededCount += prog.missingCount;
    }
  }

  return {
    totalItems: items.length,
    masteredCount,
    ownedCount,
    readyCount,
    partsNeededCount,
    unmasteredItemsCount,
  };
}

function itemMatchesSearch(
  item: PrimeItem,
  relics: Record<string, RelicInfo>,
  query: string,
): boolean {
  if (!query) return true;
  if (item.name.toLowerCase().includes(query)) return true;
  if (item.category.toLowerCase().includes(query)) return true;
  if (item.type.toLowerCase().includes(query)) return true;

  for (const part of item.parts) {
    if (part.name.toLowerCase().includes(query)) return true;
    for (const ref of part.relics) {
      if (ref.relicId.toLowerCase().includes(query)) return true;
      const relic = relics[ref.relicId];
      if (relic && `${relic.tier} ${relic.code}`.toLowerCase().includes(query)) return true;
    }
    for (const drop of part.missionDrops) {
      if (drop.location.toLowerCase().includes(query)) return true;
    }
  }

  return false;
}

export function filterAndSortItems(
  items: PrimeItem[],
  relics: Record<string, RelicInfo>,
  state: TrackerState,
  options: FilterOptions,
): PrimeItem[] {
  const query = options.search.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (!matchesCategoryGroup(item.category, options.category)) return false;

    const prog = getItemProgress(item, state);
    switch (options.status) {
      case 'need':
        if (prog.isMastered || prog.isOwned) return false;
        break;
      case 'missing':
        if (prog.isMastered || prog.isOwned || prog.missingCount === 0) return false;
        break;
      case 'ready':
        if (!prog.isReadyToBuild) return false;
        break;
      case 'almost':
        if (prog.isMastered || prog.isOwned || prog.missingCount !== 1) return false;
        break;
      case 'owned':
        if (!prog.isOwned) return false;
        break;
      case 'mastered':
        if (!prog.isMastered) return false;
        break;
      case 'all':
        break;
    }

    switch (options.availability) {
      case 'farmable':
        if (item.availability !== 'unvaulted' && item.availability !== 'resurgence') return false;
        break;
      case 'unvaulted':
        if (item.availability !== 'unvaulted') return false;
        break;
      case 'resurgence':
        if (item.availability !== 'resurgence') return false;
        break;
      case 'vaulted':
        if (item.availability !== 'vaulted') return false;
        break;
      case 'all':
        break;
    }

    if (!itemMatchesSearch(item, relics, query)) return false;

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sort) {
      case 'closest': {
        const progA = getItemProgress(a, state);
        const progB = getItemProgress(b, state);
        // Ready-to-build sets float to the top
        if (progA.isReadyToBuild !== progB.isReadyToBuild) {
          return progA.isReadyToBuild ? -1 : 1;
        }
        // Mastered sink to the bottom, Owned right above Mastered when viewing 'all'
        if (progA.isMastered !== progB.isMastered) {
          return progA.isMastered ? 1 : -1;
        }
        if (progA.isOwned !== progB.isOwned) {
          return progA.isOwned ? 1 : -1;
        }
        if (progB.completionRatio !== progA.completionRatio) {
          return progB.completionRatio - progA.completionRatio;
        }
        return a.name.localeCompare(b.name);
      }
      case 'newest': {
        const dateA = a.releaseDate ?? '';
        const dateB = b.releaseDate ?? '';
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        return a.name.localeCompare(b.name);
      }
      case 'name':
      default:
        return a.name.localeCompare(b.name);
    }
  });

  return sorted;
}

export function getDisplayCategoryLabel(category: EquipmentCategory): string {
  if (category === 'Sentinels' || category === 'Pets') return 'Companion';
  return category;
}
