import { useEffect, useRef } from 'react';
import { CATEGORY_GROUPS } from '../lib/filters';
import type {
  AvailabilityFilter,
  FilterOptions,
  SortOption,
  StatusFilter,
} from '../types/tracker';
import './FilterBar.css';

interface FilterBarProps {
  filters: FilterOptions;
  showVaultedRelics: boolean;
  groupByCategory: boolean;
  onChangeFilters: (patch: Partial<FilterOptions>) => void;
  onToggleVaultedRelics: (show: boolean) => void;
  onToggleGroupByCategory: (group: boolean) => void;
}

export function FilterBar({
  filters,
  showVaultedRelics,
  groupByCategory,
  onChangeFilters,
  onToggleVaultedRelics,
  onToggleGroupByCategory,
}: FilterBarProps) {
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
    <section className="filter-bar" aria-label="Filter and search Prime equipment">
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
              id="search-input"
              type="search"
              className="search-input"
              value={filters.search}
              onChange={(e) => onChangeFilters({ search: e.target.value })}
              placeholder="Search Prime, part, or relic (e.g. Axi A24)…"
              aria-label="Search Prime items, parts, or relics"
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
            id="status-filter"
            className="filter-select"
            aria-label="Filter by completion status"
            value={filters.status}
            onChange={(e) => onChangeFilters({ status: e.target.value as StatusFilter })}
          >
            <option value="need">Need Parts</option>
            <option value="missing">Missing Parts</option>
            <option value="almost">1 Part Away</option>
            <option value="ready">Ready to Build</option>
            <option value="owned">Owned (To Level)</option>
            <option value="mastered">Mastered</option>
            <option value="all">All Statuses</option>
          </select>

          <select
            id="availability-filter"
            className="filter-select"
            aria-label="Filter by availability"
            value={filters.availability}
            onChange={(e) => onChangeFilters({ availability: e.target.value as AvailabilityFilter })}
          >
            <option value="all">All Availability</option>
            <option value="farmable">Farmable Now</option>
            <option value="unvaulted">Unvaulted Only</option>
            <option value="resurgence">Prime Resurgence</option>
            <option value="vaulted">Vaulted Only</option>
          </select>

          <select
            id="sort-select"
            className="filter-select"
            aria-label="Sort items"
            value={filters.sort}
            onChange={(e) => onChangeFilters({ sort: e.target.value as SortOption })}
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="closest">Sort: Closest to Done</option>
            <option value="newest">Sort: Newest Release</option>
          </select>
        </div>

        <div className="filter-bottom-row">
          <div className="category-pills" role="group" aria-label="Filter by category">
            {CATEGORY_GROUPS.map((cat) => (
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
            <label className="vaulted-toggle" htmlFor="group-by-category">
              <input
                id="group-by-category"
                type="checkbox"
                checked={groupByCategory}
                onChange={(e) => onToggleGroupByCategory(e.target.checked)}
              />
              <span>Group by category</span>
            </label>

            <label className="vaulted-toggle" htmlFor="show-vaulted-relics">
              <input
                id="show-vaulted-relics"
                type="checkbox"
                checked={showVaultedRelics}
                onChange={(e) => onToggleVaultedRelics(e.target.checked)}
              />
              <span>Show vaulted relics</span>
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
