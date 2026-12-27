/**
 * Pure transformation logic for building the normalized Prime Parts & Relics catalog
 * from WFCD/warframe-items JSON files and warframestat.us vaultTrader data.
 *
 * Kept dependency-free in plain ESM so both scripts/build-data.mjs and Vitest
 * can import it directly.
 */

export const EQUIPMENT_CATEGORIES = [
  'Warframes',
  'Primary',
  'Secondary',
  'Melee',
  'Archwing',
  'Arch-Gun',
  'Arch-Melee',
  'Sentinels',
  'Pets',
];

const RELIC_TIER_RE = /^(Lith|Meso|Neo|Axi|Vanguard)\s+(.+)\s+Intact$/;
const PRIME_NAME_RE = /\bPrime\b/;

/**
 * Derive true relic drop rarity strictly from the Intact drop chance.
 * Upstream WFCD/DE drop data often labels 25.33% Intact drops as "Uncommon".
 *
 * @param {number} intactChance
 * @returns {'Common' | 'Uncommon' | 'Rare'}
 */
export function deriveRarityFromIntactChance(intactChance) {
  if (intactChance >= 20) return 'Common';
  if (intactChance >= 5) return 'Uncommon';
  return 'Rare';
}

/**
 * Standard Radiant drop chances corresponding to each rarity tier.
 * @param {'Common' | 'Uncommon' | 'Rare'} rarity
 * @returns {number}
 */
export function getRadiantChance(rarity) {
  switch (rarity) {
    case 'Common':
      return 16.67;
    case 'Uncommon':
      return 20;
    case 'Rare':
      return 10;
  }
}

/**
 * Deduplicate and pick top N drop locations sorted by descending chance.
 * @param {Array<{location?: string, chance?: number, rarity?: string}> | undefined} drops
 * @param {number} limit
 */
export function topDropLocations(drops, limit = 5) {
  if (!Array.isArray(drops) || drops.length === 0) return [];
  const bestByLocation = new Map();
  for (const drop of drops) {
    if (!drop || typeof drop.location !== 'string') continue;
    const loc = drop.location.trim();
    if (!loc || /Relic/i.test(loc)) continue;
    const chance = typeof drop.chance === 'number' ? Math.round(drop.chance * 100) / 100 : 0;
    const prev = bestByLocation.get(loc);
    if (!prev || chance > prev.chance) {
      bestByLocation.set(loc, { location: loc, chance });
    }
  }
  return Array.from(bestByLocation.values())
    .sort((a, b) => b.chance - a.chance || a.location.localeCompare(b.location))
    .slice(0, limit);
}

const STATUS_RANK = {
  unvaulted: 0,
  resurgence: 1,
  vaulted: 2,
};

const RARITY_RANK = {
  Common: 0,
  Uncommon: 1,
  Rare: 2,
};

/**
 * Natural relic ID comparison (e.g. "Axi A2" before "Axi A10").
 */
export function compareRelicIds(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

const WARFRAME_PART_ORDER = {
  blueprint: 0,
  neuroptics: 1,
  chassis: 2,
  systems: 3,
};

function compareParts(a, b, isWarframe) {
  const nameA = a.name.toLowerCase();
  const nameB = b.name.toLowerCase();
  if (nameA === 'blueprint' && nameB !== 'blueprint') return -1;
  if (nameB === 'blueprint' && nameA !== 'blueprint') return 1;

  if (isWarframe) {
    const rankA = WARFRAME_PART_ORDER[nameA] ?? 10;
    const rankB = WARFRAME_PART_ORDER[nameB] ?? 10;
    if (rankA !== rankB) return rankA - rankB;
  }

  return a.name.localeCompare(b.name);
}

/**
 * Compute item-level availability from its parts' availabilities.
 * @param {Array<'unvaulted' | 'resurgence' | 'vaulted'>} partStatuses
 * @returns {'unvaulted' | 'resurgence' | 'vaulted'}
 */
export function aggregateAvailability(partStatuses) {
  if (partStatuses.length === 0) return 'vaulted';
  if (partStatuses.every((s) => s === 'unvaulted')) return 'unvaulted';
  if (partStatuses.every((s) => s === 'unvaulted' || s === 'resurgence')) return 'resurgence';
  return 'vaulted';
}

/**
 * Transform raw WFCD datasets + optional vaultTrader response into the normalized Catalog.
 *
 * @param {object} input
 * @param {Record<string, Array<any>>} input.categoryItems
 * @param {Array<any>} input.components
 * @param {Array<any>} input.relics
 * @param {any | null} [input.vaultTrader]
 * @param {string} [input.generatedAt]
 */
export function transformCatalog({
  categoryItems,
  components,
  relics,
  vaultTrader = null,
  generatedAt = new Date().toISOString(),
}) {
  const compMap = new Map();
  for (const comp of components) {
    if (comp?.uniqueName) {
      compMap.set(comp.uniqueName, comp);
    }
  }

  // Index all equipment items by uniqueName so composite weapons (e.g. Akvasto Prime -> Vasto Prime)
  // can resolve sub-item references.
  const equipmentMap = new Map();
  for (const [category, list] of Object.entries(categoryItems)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item?.uniqueName) {
        equipmentMap.set(item.uniqueName, { item, category });
      }
    }
  }

  // Build Set of active Prime Resurgence relic uniqueNames from Varzia's vaultTrader inventory.
  const resurgenceRelicPaths = new Set();
  if (vaultTrader && Array.isArray(vaultTrader.inventory)) {
    for (const entry of vaultTrader.inventory) {
      if (typeof entry?.uniqueName === 'string') {
        resurgenceRelicPaths.add(entry.uniqueName.replace('/StoreItems/', '/'));
      }
    }
  }

  // Resolve relic catalog & reverse part -> relic index.
  /** @type {Record<string, any>} */
  const relicCatalog = {};
  /** @type {Map<string, Array<{relicId: string, rarity: 'Common'|'Uncommon'|'Rare', intactChance: number, radiantChance: number}>>} */
  const partRelicsMap = new Map();
  /** @type {Map<string, string>} */
  const partMarketSlugMap = new Map();

  for (const relic of relics) {
    if (!relic || typeof relic.name !== 'string') continue;
    const match = RELIC_TIER_RE.exec(relic.name);
    if (!match) continue;

    const [, tier, code] = match;
    const relicId = `${tier} ${code}`;
    const farmLocations = topDropLocations(relic.drops, 5);

    /** @type {'unvaulted' | 'resurgence' | 'vaulted'} */
    let status;
    if (resurgenceRelicPaths.has(relic.uniqueName)) {
      status = 'resurgence';
    } else if (Array.isArray(relic.drops) && relic.drops.length > 0) {
      status = 'unvaulted';
    } else {
      status = 'vaulted';
    }

    const rewards = [];
    for (const rw of relic.rewards || []) {
      const rwItem = rw?.item;
      if (!rwItem?.uniqueName || typeof rwItem.name !== 'string') continue;

      const intactChance = typeof rw.chance === 'number' ? Math.round(rw.chance * 100) / 100 : 0;
      const rarity = deriveRarityFromIntactChance(intactChance);
      const radiantChance = getRadiantChance(rarity);

      // Normalize reward uniqueName to match Components.json (Blueprint -> Component fallback).
      let normalizedPartId = rwItem.uniqueName;
      if (!compMap.has(normalizedPartId)) {
        const swapped = normalizedPartId.replace(/Blueprint$/, 'Component');
        if (compMap.has(swapped)) {
          normalizedPartId = swapped;
        }
      }

      const marketSlug = rwItem.warframeMarket?.urlName || undefined;
      if (marketSlug && !partMarketSlugMap.has(normalizedPartId)) {
        partMarketSlugMap.set(normalizedPartId, marketSlug);
      }

      rewards.push({
        partId: normalizedPartId,
        itemName: rwItem.name,
        rarity,
        intactChance,
        ...(marketSlug ? { marketSlug } : {}),
      });

      // Skip Forma in the Prime part reverse index (still preserved on relic.rewards for Tier 2).
      if (/^Forma\b/i.test(rwItem.name)) continue;

      const list = partRelicsMap.get(normalizedPartId) || [];
      // Avoid duplicate entry for the same relic + part
      if (!list.some((x) => x.relicId === relicId)) {
        list.push({
          relicId,
          rarity,
          intactChance,
          radiantChance,
        });
        partRelicsMap.set(normalizedPartId, list);
      }
    }

    relicCatalog[relicId] = {
      id: relicId,
      tier,
      code,
      status,
      farmLocations,
      rewards,
      ...(relic.marketInfo?.urlName ? { marketSlug: relic.marketInfo.urlName } : {}),
    };
  }

  // First pass: collect valid Prime items and aggregate duplicate components.
  const rawItems = [];
  for (const category of EQUIPMENT_CATEGORIES) {
    const list = categoryItems[category];
    if (!Array.isArray(list)) continue;

    for (const item of list) {
      if (!item || typeof item.name !== 'string' || !PRIME_NAME_RE.test(item.name)) continue;
      if (!Array.isArray(item.components) || item.components.length === 0) continue;

      // Aggregate duplicate component uniqueNames (e.g. Akvasto Prime lists Vasto Prime twice).
      const aggregatedCounts = new Map();
      for (const compRef of item.components) {
        if (!compRef?.uniqueName) continue;
        const count = typeof compRef.itemCount === 'number' && compRef.itemCount > 0 ? compRef.itemCount : 1;
        aggregatedCounts.set(compRef.uniqueName, (aggregatedCounts.get(compRef.uniqueName) || 0) + count);
      }

      const parts = [];
      for (const [compUniqueName, required] of aggregatedCounts.entries()) {
        const comp = compMap.get(compUniqueName);
        if (comp) {
          const relicDrops = partRelicsMap.get(compUniqueName) || [];
          const hasNonRelicDrops =
            relicDrops.length === 0 &&
            Array.isArray(comp.drops) &&
            comp.drops.some((d) => typeof d?.location === 'string' && !/Relic/i.test(d.location));
          const hasDucats = typeof comp.ducats === 'number' && comp.ducats > 0;

          if (relicDrops.length > 0 || hasNonRelicDrops || hasDucats) {
            const sortedRelics = [...relicDrops].sort((a, b) => {
              const statusA = relicCatalog[a.relicId]?.status ?? 'vaulted';
              const statusB = relicCatalog[b.relicId]?.status ?? 'vaulted';
              if (STATUS_RANK[statusA] !== STATUS_RANK[statusB]) {
                return STATUS_RANK[statusA] - STATUS_RANK[statusB];
              }
              if (RARITY_RANK[a.rarity] !== RARITY_RANK[b.rarity]) {
                return RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity];
              }
              return compareRelicIds(a.relicId, b.relicId);
            });

            const missionDrops = relicDrops.length === 0 ? topDropLocations(comp.drops, 5) : [];

            let partAvailability = 'vaulted';
            if (
              sortedRelics.some((r) => relicCatalog[r.relicId]?.status === 'unvaulted') ||
              missionDrops.length > 0
            ) {
              partAvailability = 'unvaulted';
            } else if (sortedRelics.some((r) => relicCatalog[r.relicId]?.status === 'resurgence')) {
              partAvailability = 'resurgence';
            }

            // Pick primary rarity from best available relic (lowest rarity rank among active, or overall).
            let rarity = null;
            if (sortedRelics.length > 0) {
              rarity = sortedRelics[0].rarity;
            }

            const marketSlug = partMarketSlugMap.get(compUniqueName) || comp.warframeMarket?.urlName || undefined;

            parts.push({
              id: compUniqueName,
              name: comp.name || compUniqueName.split('/').pop(),
              required,
              ducats: typeof comp.ducats === 'number' ? comp.ducats : 0,
              rarity,
              availability: partAvailability,
              relics: sortedRelics,
              missionDrops,
              ...(marketSlug ? { marketSlug } : {}),
            });
          }
          continue;
        }

        // Check if it references another Prime equipment item (e.g. Bronco Prime -> Akbronco Prime).
        const subEntry = equipmentMap.get(compUniqueName);
        if (subEntry && PRIME_NAME_RE.test(subEntry.item.name)) {
          parts.push({
            id: compUniqueName,
            name: subEntry.item.name,
            required,
            ducats: 0,
            rarity: null,
            availability: 'vaulted', // Resolved in second pass
            relics: [],
            missionDrops: [],
            subItemId: subEntry.item.uniqueName,
          });
        }
      }

      if (parts.length === 0) continue;

      parts.sort((a, b) => compareParts(a, b, category === 'Warframes'));

      rawItems.push({
        id: item.uniqueName,
        name: item.name,
        category,
        type: item.type || category,
        masteryReq: typeof item.masteryReq === 'number' ? item.masteryReq : 0,
        releaseDate: typeof item.releaseDate === 'string' ? item.releaseDate : null,
        imageName: typeof item.imageName === 'string' ? item.imageName : null,
        availability: 'vaulted',
        parts,
        ...(item.warframeMarket?.urlName ? { marketSlug: item.warframeMarket.urlName } : {}),
      });
    }
  }

  // Second pass: compute item-level availability for base items first, then composite items.
  const itemById = new Map(rawItems.map((it) => [it.id, it]));

  for (const it of rawItems) {
    const hasSubItem = it.parts.some((p) => p.subItemId);
    if (!hasSubItem) {
      it.availability = aggregateAvailability(it.parts.map((p) => p.availability));
    }
  }

  for (const it of rawItems) {
    const hasSubItem = it.parts.some((p) => p.subItemId);
    if (hasSubItem) {
      for (const part of it.parts) {
        if (part.subItemId) {
          const referenced = itemById.get(part.subItemId);
          if (referenced) {
            part.availability = referenced.availability;
          }
        }
      }
      it.availability = aggregateAvailability(it.parts.map((p) => p.availability));
    }
  }

  rawItems.sort((a, b) => a.name.localeCompare(b.name));

  // Build summary stats
  let unvaultedRelics = 0;
  let resurgenceRelics = 0;
  let vaultedRelics = 0;
  for (const r of Object.values(relicCatalog)) {
    if (r.status === 'unvaulted') unvaultedRelics++;
    else if (r.status === 'resurgence') resurgenceRelics++;
    else vaultedRelics++;
  }

  return {
    schemaVersion: 1,
    generatedAt,
    resurgence: vaultTrader
      ? {
          active: resurgenceRelicPaths.size > 0,
          expiry: typeof vaultTrader.expiry === 'string' ? vaultTrader.expiry : null,
          relicCount: resurgenceRelics,
        }
      : {
          active: false,
          expiry: null,
          relicCount: 0,
        },
    stats: {
      totalItems: rawItems.length,
      totalRelics: Object.keys(relicCatalog).length,
      unvaultedRelics,
      resurgenceRelics,
      vaultedRelics,
    },
    items: rawItems,
    relics: relicCatalog,
  };
}
