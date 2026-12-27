export type AppTab = 'primes' | 'equipment';

export type ViewMode = 'cards' | 'compact';

export type WarframePlatform = 'pc' | 'ps4' | 'xb1' | 'swi';

export interface CompletedItemRecord {
  crafted?: boolean;
  mastered?: boolean;
}

export interface TrackerPreferences {
  showVaultedRelics: boolean;
  viewMode: ViewMode;
  groupByCategory: boolean;
  warframeAccountId?: string;
  warframePlatform?: WarframePlatform;
}

export interface TrackerState {
  version: 1;
  updatedAt: string;
  /** Map of PrimePart.id or EquipmentPart.id -> owned count (0 or omitted means not owned). */
  ownedParts: Record<string, number>;
  /** Map of PrimeItem.id or EquipmentItem.id -> completion flags. */
  completedItems: Record<string, CompletedItemRecord>;
  /** Map of EquipmentItem.id -> true for starred / wishlisted non-Prime items. */
  trackedEquipment?: Record<string, true>;
  preferences: TrackerPreferences;
}

export interface UndoEntry {
  id: string;
  label: string;
  snapshot: TrackerState;
}

export type CategoryFilter =
  | 'All'
  | 'Warframes'
  | 'Primary'
  | 'Secondary'
  | 'Melee'
  | 'Archwing'
  | 'Companions';

export type StatusFilter = 'need' | 'missing' | 'ready' | 'almost' | 'owned' | 'mastered' | 'all';

export type AvailabilityFilter = 'all' | 'farmable' | 'unvaulted' | 'resurgence' | 'vaulted';

export type SortOption = 'name' | 'closest' | 'newest';

export interface FilterOptions {
  search: string;
  category: CategoryFilter;
  status: StatusFilter;
  availability: AvailabilityFilter;
  sort: SortOption;
}
