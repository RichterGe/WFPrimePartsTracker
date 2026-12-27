import type {
  EquipmentCategoryFilter,
  EquipmentCategoryGroup,
  EquipmentFilterOptions,
  EquipmentItem,
  EquipmentRawCategory,
} from '../types/equipment';
import type { TrackerState } from '../types/tracker';

export const EQUIPMENT_GROUP_ORDER: ReadonlyArray<EquipmentCategoryGroup> = [
  'Warframes',
  'Primary',
  'Secondary',
  'Melee',
  'Vehicles',
  'Companions',
  'Modular',
];

export const EQUIPMENT_CATEGORY_FILTERS: ReadonlyArray<EquipmentCategoryFilter> = [
  'All',
  ...EQUIPMENT_GROUP_ORDER,
];

export function getEquipmentGroup(category: EquipmentRawCategory): EquipmentCategoryGroup {
  switch (category) {
    case 'Archwing':
    case 'Arch-Gun':
    case 'Arch-Melee':
    case 'Necramech':
    case 'K-Drive':
      return 'Vehicles';
    case 'Sentinels':
    case 'Pets':
    case 'SentinelWeapons':
      return 'Companions';
    case 'Zaw':
    case 'Kitgun':
    case 'Amp':
      return 'Modular';
    default:
      return category;
  }
}

export function getEquipmentCategoryLabel(category: EquipmentRawCategory): string {
  if (category === 'SentinelWeapons') return 'Companion Weapon';
  if (category === 'Pets') return 'Companion';
  if (category === 'Sentinels') return 'Sentinel';
  return category;
}

export function groupEquipmentByCategory(
  items: EquipmentItem[],
): Array<{ group: EquipmentCategoryGroup; items: EquipmentItem[] }> {
  const buckets = new Map<EquipmentCategoryGroup, EquipmentItem[]>();
  for (const item of items) {
    const group = getEquipmentGroup(item.category);
    const list = buckets.get(group);
    if (list) list.push(item);
    else buckets.set(group, [item]);
  }
  return EQUIPMENT_GROUP_ORDER.filter((g) => buckets.has(g)).map((group) => ({
    group,
    items: buckets.get(group)!,
  }));
}

export interface EquipmentProgress {
  ownedRequired: number;
  totalRequired: number;
  missingCount: number;
  completionRatio: number;
  isReadyToBuild: boolean;
  isOwned: boolean;
  isMastered: boolean;
  isTracked: boolean;
}

export function getEquipmentProgress(item: EquipmentItem, state: TrackerState): EquipmentProgress {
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
  const isOwned = Boolean(completed?.crafted) && !isMastered;
  const isTracked = Boolean(state.trackedEquipment?.[item.id]);
  const isReadyToBuild = totalRequired > 0 && missingCount === 0 && !isMastered && !isOwned;
  const completionRatio = totalRequired > 0 ? ownedRequired / totalRequired : isMastered ? 1 : 0;

  return {
    ownedRequired,
    totalRequired,
    missingCount,
    completionRatio,
    isReadyToBuild,
    isOwned,
    isMastered,
    isTracked,
  };
}

export interface EquipmentSummary {
  totalItems: number;
  masteredCount: number;
  ownedCount: number;
  trackedCount: number;
  readyCount: number;
  partsNeededCount: number;
}

export function getEquipmentSummary(items: EquipmentItem[], state: TrackerState): EquipmentSummary {
  let masteredCount = 0;
  let ownedCount = 0;
  let trackedCount = 0;
  let readyCount = 0;
  let partsNeededCount = 0;

  for (const item of items) {
    const prog = getEquipmentProgress(item, state);
    if (prog.isMastered) {
      masteredCount++;
      continue;
    }
    if (prog.isTracked) trackedCount++;
    if (prog.isOwned) {
      ownedCount++;
      continue;
    }
    if (prog.isReadyToBuild) readyCount++;
    else partsNeededCount += prog.missingCount;
  }

  return {
    totalItems: items.length,
    masteredCount,
    ownedCount,
    trackedCount,
    readyCount,
    partsNeededCount,
  };
}

function equipmentMatchesSearch(item: EquipmentItem, query: string): boolean {
  if (!query) return true;
  if (item.name.toLowerCase().includes(query)) return true;
  if (item.category.toLowerCase().includes(query)) return true;
  if (item.type.toLowerCase().includes(query)) return true;
  if (item.sourceLabel && item.sourceLabel.toLowerCase().includes(query)) return true;

  for (const part of item.parts) {
    if (part.name.toLowerCase().includes(query)) return true;
    for (const drop of part.drops) {
      if (drop.location.toLowerCase().includes(query)) return true;
    }
  }
  for (const drop of item.itemDrops) {
    if (drop.location.toLowerCase().includes(query)) return true;
  }
  return false;
}

export function filterAndSortEquipment(
  items: EquipmentItem[],
  state: TrackerState,
  options: EquipmentFilterOptions,
): EquipmentItem[] {
  const query = options.search.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (options.category !== 'All' && getEquipmentGroup(item.category) !== options.category) {
      return false;
    }

    const prog = getEquipmentProgress(item, state);
    switch (options.status) {
      case 'need':
        if (prog.isMastered || prog.isOwned) return false;
        break;
      case 'tracked':
        if (!prog.isTracked || prog.isMastered) return false;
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

    if (options.source !== 'all' && !item.sourceTags.includes(options.source)) {
      return false;
    }

    if (!equipmentMatchesSearch(item, query)) return false;

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sort) {
      case 'closest': {
        const progA = getEquipmentProgress(a, state);
        const progB = getEquipmentProgress(b, state);
        if (progA.isReadyToBuild !== progB.isReadyToBuild) {
          return progA.isReadyToBuild ? -1 : 1;
        }
        if (progA.isTracked !== progB.isTracked) {
          return progA.isTracked ? -1 : 1;
        }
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
