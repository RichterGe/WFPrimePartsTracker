import { useEffect, useRef } from 'react';
import { EQUIPMENT_CATEGORY_FILTERS } from '../lib/equipmentFilters';
import type {
  EquipmentFilterOptions,
  EquipmentSourceFilter,
  EquipmentStatusFilter,
} from '../types/equipment';
import './FilterBar.css';

interface EquipmentFilterBarProps {
  filters: EquipmentFilterOptions;
  groupByCategory: boolean;
  onChangeFilters: (patch: Partial<EquipmentFilterOptions>) => void;
  onToggleGroupByCategory: (group: boolean) => void;
}

export function EquipmentFilterBar({
  filters,
  groupByCategory,
  onChangeFilters,
  onToggleGroupByCategory,
}: EquipmentFilterBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <section className="filter-bar" aria-label="Filter and search Warframe equipment">
      <div className="container filter-stack">
        <div className="filter-top-row">
          <div className="search-wrap">
            <svg
              className="search-icon"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              ref={inputRef}
              id="equipment-search-input"
              type="search"
              className="search-input"
              value={filters.search}
              onChange={(e) => onChangeFilters({ search: e.target.value })}
              placeholder="Search frame, weapon, part, or drop source…"
              aria-label="Search equipment, parts, or sources"
            />
            {filters.search ? (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear search"
                onClick={() => {
                  onChangeFilters({ search: '' });
                  inputRef.current?.focus();
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            ) : (
              <span className="search-hint" aria-hidden="true">
                /
              </span>
            )}
          </div>

          <select
            id="equipment-status-filter"
            className="filter-select"
            aria-label="Filter equipment by status"
            value={filters.status}
            onChange={(e) => onChangeFilters({ status: e.target.value as EquipmentStatusFilter })}
          >
            <option value="need">Need to Farm</option>
            <option value="tracked">★ Tracked Only</option>
            <option value="owned">Owned (To Level)</option>
            <option value="mastered">Mastered</option>
            <option value="all">All Statuses</option>
          </select>

          <select
            id="equipment-source-filter"
            className="filter-select"
            aria-label="Filter equipment by source"
            value={filters.source}
            onChange={(e) => onChangeFilters({ source: e.target.value as EquipmentSourceFilter })}
          >
            <option value="all">All Sources</option>
            <option value="drops">Has Drop Info</option>
            <option value="adversary">Kuva / Tenet / Coda</option>
            <option value="variant">Vandal / Wraith / Prisma</option>
            <option value="syndicate">Syndicate</option>
            <option value="modular">Modular / K-Drive / Amp</option>
          </select>

          <select
            id="equipment-sort-select"
            className="filter-select"
            aria-label="Sort equipment"
            value={filters.sort}
            onChange={(e) =>
              onChangeFilters({ sort: e.target.value as EquipmentFilterOptions['sort'] })
            }
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="closest">Sort: Closest / Tracked</option>
            <option value="newest">Sort: Newest Release</option>
          </select>
        </div>

        <div className="filter-bottom-row">
          <div className="category-pills" role="group" aria-label="Filter equipment by category">
            {EQUIPMENT_CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                className="cat-pill"
                aria-pressed={filters.category === cat}
                onClick={() => onChangeFilters({ category: cat })}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="filter-toggles">
            <label className="vaulted-toggle" htmlFor="equipment-group-by-category">
              <input
                id="equipment-group-by-category"
                type="checkbox"
                checked={groupByCategory}
                onChange={(e) => onToggleGroupByCategory(e.target.checked)}
              />
              <span>Group by category</span>
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
