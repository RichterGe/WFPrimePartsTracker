# Warframe Prime Parts Tracker

A lightweight, generic web app for tracking missing Warframe Prime equipment parts—automatically enriched with **Void Relic sources**, **true drop rarities**, **Intact/Radiant chances**, **top farm nodes**, **Vaulted vs. Farmable status**, and active **Prime Resurgence (Varzia)** rotations.

All progress is stored locally in your browser (`localStorage`) with one-click JSON export/import and undo support.

## Features

- **Automatic Catalog Pipeline (`scripts/build-data.mjs`)**: Compiles a normalized `public/data/catalog.json` directly from [`WFCD/warframe-items`](https://github.com/WFCD/warframe-items) and `api.warframestat.us/pc/vaultTrader`.
  - Derives rarity strictly from Intact drop chances (`≥20%` Common, `5–19%` Uncommon, `<5%` Rare) instead of trusting inconsistent upstream rarity strings.
  - Computes real Vaulted / Farmable / Prime Resurgence status from live relic drop tables and Varzia's current stock.
  - Handles multi-copy parts (`Afuris Prime` ×2 barrels/receivers), composite Prime crafting chains (`Akvasto Prime` → ×2 `Vasto Prime`), and non-relic mission-dropped Primes (`Sagek Prime`, `Galariak Prime`).
- **Cards & Compact Table Views**: Switch between detailed cards with inline relic chips and a fast spreadsheet-like table.
- **Powerful Search & Filters**: Search by Prime name, part name, or **relic ID** (e.g., `Axi A24`), filter by category, completion status (`Unmastered`, `Missing Parts`, `1 Part Away`, `Ready to Build`, `Mastered`), and availability. Press `/` to focus search.
- **Relic Hover/Click Popovers**: Inspect rarity, Intact/Radiant drop percentages, and top mission drop nodes for every unvaulted relic.
- **Generic & Portable Storage**: Export/import native backup JSON files, or migrate from a spreadsheet using the simple `{ "missingParts": { "Baruuk Prime": ["Blueprint", "Systems"] } }` format.

## Local Development

```bash
npm install
npm run build:data   # Fetch latest WFCD items/relics & generate public/data/catalog.json
npm run dev          # Start Vite dev server
```

### Testing & Production Build

```bash
npm test             # Run Vitest unit tests
npm run build        # Type-check and build dist/
npm run preview      # Preview production bundle locally
```

## Deploying to GitHub Pages

1. Push this repository to GitHub on branch `main`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) rebuilds the catalog daily at 06:00 UTC, runs tests, builds the app, and deploys automatically.

## Roadmap / Extensibility

The normalized `catalog.json` already retains full per-relic `rewards` arrays, `farmLocations`, and `warframe.market` item slugs (`marketSlug`), making it straightforward to add:
- **Tier 2**: Best Relics to Crack planner (ranking relics by how many needed parts they drop) & Void Fissure fast lookup.
- **Tier 3**: Optional daily Platinum price snapshots & Ducats-per-Platinum hints.

## Data & Attribution

- Item, component, and relic data: [`WFCD/warframe-items`](https://github.com/WFCD/warframe-items) (MIT)
- Prime Resurgence worldstate: [`warframestat.us`](https://drops.warframestat.us/)
- Warframe names and artwork belong to Digital Extremes. This is an unofficial fan tool.
