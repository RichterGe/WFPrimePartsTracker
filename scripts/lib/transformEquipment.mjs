/**
 * Pure transformation logic for building the normalized non-Prime masterable
 * Equipment catalog (Warframes, weapons, vehicles, companions, and modular items).
 *
 * Kept dependency-free in plain ESM so scripts/build-data.mjs and Vitest
 * can both import it directly.
 */

import { topDropLocations } from './transformCatalog.mjs';

export const EQUIPMENT_SOURCE_CATEGORIES = [
  'Warframes',
  'Primary',
  'Secondary',
  'Melee',
  'Archwing',
  'Arch-Gun',
  'Arch-Melee',
  'Sentinels',
  'Pets',
  'SentinelWeapons',
  'Misc',
];

const PRIME_NAME_RE = /\bPrime\b/;
const ADVERSARY_RE = /(?:^(?:Kuva|Tenet|Coda)\b|\bCoda\b)/i;
const VARIANT_RE = /\b(Vandal|Wraith|Prisma|Mara|Dex|Carmine)\b/i;
const SYNDICATE_PREFIX_RE = /^(Rakta|Sancti|Secura|Synoid|Telos|Vaykor)\b/i;
const SYNDICATE_DROP_RE =
  /(Steel Meridian|Arbiters of Hexis|Cephalon Suda|The Perrin Sequence|Red Veil|New Loka|Ostron|Solaris United|Entrati|Vox Solaris|The Quills|Holdfasts|Cavia|The Hex|Conclave|Ventkids)/i;

// Entrati Kitgun chambers that are masterable in-game even though WFCD flags masterable: false.
const EXTRA_MODULAR_KITGUNS = new Set(['Sporelacer', 'Vermisplicer']);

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

function makeWikiUrl(item) {
  if (typeof item.wikiaUrl === 'string' && item.wikiaUrl.startsWith('http')) {
    return item.wikiaUrl;
  }
  return `https://wiki.warframe.com/w/${encodeURIComponent(item.name.trim().replace(/\s+/g, '_'))}`;
}

/**
 * Determine clean source tags and display label for a non-Prime item.
 * @returns {{ sourceTags: string[], sourceLabel: string | null }}
 */
export function classifyEquipmentSource(item, category, hasPartDrops, itemDrops) {
  const tags = [];
  let sourceLabel = null;
  const name = item.name;

  if (/^Kuva\b/i.test(name)) {
    tags.push('adversary');
    sourceLabel = 'Kuva Lich';
  } else if (/^Tenet\b/i.test(name)) {
    tags.push('adversary');
    sourceLabel = 'Sister of Parvos';
  } else if (/\bCoda\b/i.test(name)) {
    tags.push('adversary');
    sourceLabel = 'Technocyte Coda';
  }

  if (VARIANT_RE.test(name)) {
    tags.push('variant');
    if (!sourceLabel) {
      const m = VARIANT_RE.exec(name);
      sourceLabel = m ? m[1] : 'Variant';
    }
  }

  // Detect Syndicate weapons by prefix or drop entry
  const syndicateDrop = itemDrops.find((d) => SYNDICATE_DROP_RE.test(d.location));
  if (SYNDICATE_PREFIX_RE.test(name) || syndicateDrop) {
    tags.push('syndicate');
    if (!sourceLabel) {
      sourceLabel = syndicateDrop ? syndicateDrop.location.split(',')[0].trim() : 'Syndicate';
    }
  }

  if (category === 'Zaw' || category === 'Kitgun' || category === 'Amp') {
    tags.push('modular');
    if (!sourceLabel) {
      sourceLabel =
        item.name === 'Sirocco' ? 'Drifter / Amp' : category === 'Amp' ? 'Amp Prism' : category;
    }
  } else if (category === 'K-Drive') {
    tags.push('modular');
    if (!sourceLabel) sourceLabel = 'Ventkids (K-Drive)';
  } else if (category === 'Necramech') {
    if (!sourceLabel) sourceLabel = 'Necramech';
  }

  if (hasPartDrops || itemDrops.length > 0) {
    tags.push('drops');
    if (!sourceLabel) {
      sourceLabel = 'Mission / Bounty';
    }
  }

  if (!sourceLabel && typeof item.bpCost === 'number' && item.bpCost > 0) {
    sourceLabel = 'Blueprint';
  }

  return { sourceTags: tags, sourceLabel };
}

/**
 * Determine if an entry should be included in the non-Prime equipment catalog
 * and return its normalized category name (or null to skip).
 */
function resolveEquipmentCategory(rawCategory, item) {
  if (!item || typeof item.name !== 'string' || !item.uniqueName) return null;
  if (PRIME_NAME_RE.test(item.name)) return null;

  if (rawCategory === 'Misc') {
    if (item.type === 'K-Drive Component' && item.masterable === true) return 'K-Drive';
    if (
      item.type === 'Kitgun Component' &&
      (item.masterable === true || EXTRA_MODULAR_KITGUNS.has(item.name))
    ) {
      return 'Kitgun';
    }
    if (EXTRA_MODULAR_KITGUNS.has(item.name) && /KitGun/i.test(item.uniqueName)) {
      return 'Kitgun';
    }
    if (item.type === 'Amp' && /\bPrism$/i.test(item.name)) return 'Amp';
    return null;
  }

  if (rawCategory === 'Melee' && item.type === 'Zaw Component') {
    return item.masterable === true ? 'Zaw' : null;
  }

  if (rawCategory === 'Warframes' && item.type === 'Necramech') {
    return item.masterable !== false ? 'Necramech' : null;
  }

  if (rawCategory === 'Primary' && item.name === 'Sirocco') {
    return item.masterable !== false ? 'Amp' : null;
  }

  if (item.masterable === false) return null;

  return rawCategory;
}

/**
 * Transform raw WFCD category files + Components.json into normalized EquipmentCatalog.
 */
export function transformEquipmentCatalog({
  categoryItems,
  components,
  generatedAt = new Date().toISOString(),
}) {
  const compMap = new Map();
  for (const comp of components) {
    if (comp?.uniqueName) {
      compMap.set(comp.uniqueName, comp);
    }
  }

  // Deduplicate items sharing the same normalized name (e.g. Grimoire doppelganger vs real Grimoire),
  // preferring the entry with components or drops.
  /** @type {Map<string, any>} */
  const byKey = new Map();

  for (const rawCategory of EQUIPMENT_SOURCE_CATEGORIES) {
    const list = categoryItems[rawCategory];
    if (!Array.isArray(list)) continue;

    for (const item of list) {
      const category = resolveEquipmentCategory(rawCategory, item);
      if (!category) continue;

      const isAdversary = ADVERSARY_RE.test(item.name);
      const isWarframe = category === 'Warframes';
      const itemDrops = topDropLocations(item.drops, 4);

      // Extract non-resource crafting parts (skip for Kuva/Tenet/Coda which drop built from adversaries).
      const parts = [];
      if (!isAdversary && Array.isArray(item.components) && item.components.length > 0) {
        const agg = new Map();
        for (const ref of item.components) {
          if (!ref?.uniqueName) continue;
          const count = typeof ref.itemCount === 'number' && ref.itemCount > 0 ? ref.itemCount : 1;
          agg.set(ref.uniqueName, (agg.get(ref.uniqueName) || 0) + count);
        }

        const resolvedParts = [];
        for (const [compId, required] of agg.entries()) {
          const comp = compMap.get(compId);
          if (!comp) continue;
          const drops = topDropLocations(comp.drops, 4);
          resolvedParts.push({
            id: compId,
            name: comp.name || compId.split('/').pop(),
            required,
            drops,
          });
        }

        // Only keep parts list if there is at least one non-Blueprint component
        // (avoids showing a pointless single "Blueprint" pill on 1-part Market/Dojo weapons).
        const hasNonBp = resolvedParts.some((p) => p.name.toLowerCase() !== 'blueprint');
        if (hasNonBp) {
          resolvedParts.sort((a, b) => compareParts(a, b, isWarframe));
          parts.push(...resolvedParts);
        }
      }

      const hasPartDrops = parts.some((p) => p.drops.length > 0);
      const { sourceTags, sourceLabel } = classifyEquipmentSource(
        item,
        category,
        hasPartDrops,
        itemDrops,
      );

      const maxLevelCap =
        item.maxLevelCap === 40 || category === 'Necramech' ? 40 : undefined;

      const entry = {
        id: item.uniqueName,
        name: item.name,
        category,
        type: item.type || category,
        masteryReq: typeof item.masteryReq === 'number' ? item.masteryReq : 0,
        ...(maxLevelCap ? { maxLevelCap } : {}),
        releaseDate: typeof item.releaseDate === 'string' ? item.releaseDate : null,
        imageName: typeof item.imageName === 'string' ? item.imageName : null,
        wikiUrl: makeWikiUrl(item),
        sourceTags,
        sourceLabel,
        parts,
        itemDrops: parts.length === 0 ? itemDrops : [],
      };

      const dedupeKey = `${category}::${item.name.trim().toLowerCase()}`;
      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, entry);
      } else {
        const existingScore =
          (existing.parts.length > 0 ? 4 : 0) +
          (existing.itemDrops.length > 0 ? 2 : 0) +
          (existing.imageName ? 1 : 0);
        const newScore =
          (entry.parts.length > 0 ? 4 : 0) +
          (entry.itemDrops.length > 0 ? 2 : 0) +
          (entry.imageName ? 1 : 0);
        if (newScore > existingScore) {
          byKey.set(dedupeKey, entry);
        }
      }
    }
  }

  const items = Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));

  let multiPartItems = 0;
  let itemsWithDrops = 0;
  for (const it of items) {
    if (it.parts.length > 0) multiPartItems++;
    if (it.sourceTags.includes('drops')) itemsWithDrops++;
  }

  return {
    schemaVersion: 1,
    generatedAt,
    stats: {
      totalItems: items.length,
      multiPartItems,
      singleItems: items.length - multiPartItems,
      itemsWithDrops,
    },
    items,
  };
}
