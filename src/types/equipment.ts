import type { MissionDrop } from './catalog';

export type EquipmentRawCategory =
  | 'Warframes'
  | 'Primary'
  | 'Secondary'
  | 'Melee'
  | 'Archwing'
  | 'Arch-Gun'
  | 'Arch-Melee'
  | 'Sentinels'
  | 'Pets'
  | 'SentinelWeapons'
  | 'Necramech'
  | 'K-Drive'
  | 'Zaw'
  | 'Kitgun'
  | 'Amp';

export type EquipmentSourceTag = 'adversary' | 'variant' | 'syndicate' | 'modular' | 'drops';

export interface EquipmentPart {
  id: string;
  name: string;
  required: number;
  drops: MissionDrop[];
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: EquipmentRawCategory;
  type: string;
  masteryReq: number;
  /** Present and set to 40 for Kuva, Tenet, Coda, Paracesis, and Necramechs. */
  maxLevelCap?: number;
  releaseDate: string | null;
  imageName: string | null;
  wikiUrl: string;
  sourceTags: EquipmentSourceTag[];
  sourceLabel: string | null;
  parts: EquipmentPart[];
  itemDrops: MissionDrop[];
}

export interface EquipmentCatalogStats {
  totalItems: number;
  multiPartItems: number;
  singleItems: number;
  itemsWithDrops: number;
}

export interface EquipmentCatalog {
  schemaVersion: number;
  generatedAt: string;
  stats: EquipmentCatalogStats;
  items: EquipmentItem[];
}

export type EquipmentCategoryGroup =
  | 'Warframes'
  | 'Primary'
  | 'Secondary'
  | 'Melee'
  | 'Vehicles'
  | 'Companions'
  | 'Modular';

export type EquipmentCategoryFilter = 'All' | EquipmentCategoryGroup;

export type EquipmentStatusFilter = 'need' | 'tracked' | 'owned' | 'mastered' | 'all';

export type EquipmentSourceFilter = 'all' | EquipmentSourceTag;

export interface EquipmentFilterOptions {
  search: string;
  category: EquipmentCategoryFilter;
  status: EquipmentStatusFilter;
  source: EquipmentSourceFilter;
  sort: 'name' | 'closest' | 'newest';
}
