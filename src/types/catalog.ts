export type Rarity = 'Common' | 'Uncommon' | 'Rare';

export type Availability = 'unvaulted' | 'resurgence' | 'vaulted';

export type EquipmentCategory =
  | 'Warframes'
  | 'Primary'
  | 'Secondary'
  | 'Melee'
  | 'Archwing'
  | 'Arch-Gun'
  | 'Arch-Melee'
  | 'Sentinels'
  | 'Pets';

export interface MissionDrop {
  location: string;
  chance: number;
}

export interface PartRelicRef {
  relicId: string;
  rarity: Rarity;
  intactChance: number;
  radiantChance: number;
}

export interface PrimePart {
  id: string;
  name: string;
  required: number;
  ducats: number;
  rarity: Rarity | null;
  availability: Availability;
  relics: PartRelicRef[];
  missionDrops: MissionDrop[];
  /** Set when this part is another craftable Prime item (e.g. Vasto Prime for Akvasto Prime). */
  subItemId?: string;
  /** Warframe.market slug reserved for future Tier 3 price integration. */
  marketSlug?: string;
}

export interface PrimeItem {
  id: string;
  name: string;
  category: EquipmentCategory;
  type: string;
  masteryReq: number;
  releaseDate: string | null;
  imageName: string | null;
  availability: Availability;
  parts: PrimePart[];
  marketSlug?: string;
}

export interface RelicReward {
  partId: string;
  itemName: string;
  rarity: Rarity;
  intactChance: number;
  marketSlug?: string;
}

export interface RelicInfo {
  id: string;
  tier: string;
  code: string;
  status: Availability;
  farmLocations: MissionDrop[];
  rewards: RelicReward[];
  marketSlug?: string;
}

export interface CatalogResurgence {
  active: boolean;
  expiry: string | null;
  relicCount: number;
}

export interface CatalogStats {
  totalItems: number;
  totalRelics: number;
  unvaultedRelics: number;
  resurgenceRelics: number;
  vaultedRelics: number;
}

export interface Catalog {
  schemaVersion: number;
  generatedAt: string;
  resurgence: CatalogResurgence;
  stats: CatalogStats;
  items: PrimeItem[];
  relics: Record<string, RelicInfo>;
}
