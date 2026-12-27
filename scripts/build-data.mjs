import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EQUIPMENT_CATEGORIES, transformCatalog } from './lib/transformCatalog.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/data/catalog.json');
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

  const [categoryEntries, components, relics, vaultTrader] = await Promise.all([
    Promise.all(
      EQUIPMENT_CATEGORIES.map(async (cat) => [cat, await fetchJson(`${WFCD_BASE}/${cat}.json`)]),
    ),
    fetchJson(`${WFCD_BASE}/Components.json`),
    fetchJson(`${WFCD_BASE}/Relics.json`),
    fetchJson(VAULT_TRADER_URL).catch((err) => {
      console.warn(`Warning: could not fetch vaultTrader (Prime Resurgence): ${err.message}`);
      return null;
    }),
  ]);

  const categoryItems = Object.fromEntries(categoryEntries);
  const catalog = transformCatalog({
    categoryItems,
    components,
    relics,
    vaultTrader,
  });

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(catalog), 'utf8');

  console.log(`Wrote ${OUTPUT_PATH}`);
  console.log(
    `Items: ${catalog.stats.totalItems} | Relics: ${catalog.stats.totalRelics} (unvaulted: ${catalog.stats.unvaultedRelics}, resurgence: ${catalog.stats.resurgenceRelics}, vaulted: ${catalog.stats.vaultedRelics})`,
  );
  if (catalog.resurgence.active) {
    console.log(`Prime Resurgence active until: ${catalog.resurgence.expiry}`);
  }
}

main().catch((err) => {
  console.error('Failed to build catalog:', err);
  process.exit(1);
});
