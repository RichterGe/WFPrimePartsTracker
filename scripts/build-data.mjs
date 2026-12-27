import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EQUIPMENT_CATEGORIES, transformCatalog } from './lib/transformCatalog.mjs';
import { EQUIPMENT_SOURCE_CATEGORIES, transformEquipmentCatalog } from './lib/transformEquipment.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PRIME_OUTPUT_PATH = resolve(__dirname, '../public/data/catalog.json');
const EQUIPMENT_OUTPUT_PATH = resolve(__dirname, '../public/data/equipment.json');
const WFCD_BASE = 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json';
const VAULT_TRADER_URL = 'https://api.warframestat.us/pc/vaultTrader';

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'WFPrimePartsTracker-Builder/1.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function main() {
  console.log('Fetching WFCD item categories, components, and relics...');

  const allCategories = [...new Set([...EQUIPMENT_CATEGORIES, ...EQUIPMENT_SOURCE_CATEGORIES])];

  const [categoryEntries, components, relics, vaultTrader] = await Promise.all([
    Promise.all(allCategories.map(async (cat) => [cat, await fetchJson(`${WFCD_BASE}/${cat}.json`)])),
    fetchJson(`${WFCD_BASE}/Components.json`),
    fetchJson(`${WFCD_BASE}/Relics.json`),
    fetchJson(VAULT_TRADER_URL).catch((err) => {
      console.warn(`Warning: could not fetch vaultTrader (Prime Resurgence): ${err.message}`);
      return null;
    }),
  ]);

  const categoryItems = Object.fromEntries(categoryEntries);
  const generatedAt = new Date().toISOString();

  const primeCatalog = transformCatalog({
    categoryItems,
    components,
    relics,
    vaultTrader,
    generatedAt,
  });

  const equipmentCatalog = transformEquipmentCatalog({
    categoryItems,
    components,
    generatedAt,
  });

  await mkdir(dirname(PRIME_OUTPUT_PATH), { recursive: true });
  await Promise.all([
    writeFile(PRIME_OUTPUT_PATH, JSON.stringify(primeCatalog), 'utf8'),
    writeFile(EQUIPMENT_OUTPUT_PATH, JSON.stringify(equipmentCatalog), 'utf8'),
  ]);

  console.log(`Wrote ${PRIME_OUTPUT_PATH}`);
  console.log(
    `Primes: ${primeCatalog.stats.totalItems} | Relics: ${primeCatalog.stats.totalRelics} (unvaulted: ${primeCatalog.stats.unvaultedRelics}, resurgence: ${primeCatalog.stats.resurgenceRelics}, vaulted: ${primeCatalog.stats.vaultedRelics})`,
  );
  console.log(`Wrote ${EQUIPMENT_OUTPUT_PATH}`);
  console.log(
    `Equipment: ${equipmentCatalog.stats.totalItems} (multi-part: ${equipmentCatalog.stats.multiPartItems}, single: ${equipmentCatalog.stats.singleItems}, with drops: ${equipmentCatalog.stats.itemsWithDrops})`,
  );
  if (primeCatalog.resurgence.active) {
    console.log(`Prime Resurgence active until: ${primeCatalog.resurgence.expiry}`);
  }
}

main().catch((err) => {
  console.error('Failed to build catalogs:', err);
  process.exit(1);
});
