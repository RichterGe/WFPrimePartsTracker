import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { ImportExportModal } from './components/ImportExportModal';
import { PrimeCard } from './components/PrimeCard';
import { PrimeTable } from './components/PrimeTable';
import { UndoToast } from './components/UndoToast';
import { filterAndSortItems, getOverallSummary, groupItemsByCategory } from './lib/filters';
import {
  craftItem,
  createEmptyTrackerState,
  cyclePartOwned,
  decrementPartOwned,
  loadTrackerState,
  saveTrackerState,
  setPartCount,
  setPreferences,
  toggleItemMastered,
  togglePartOwned,
} from './state/storage';
import type { Catalog, PrimeItem } from './types/catalog';
import type { FilterOptions, TrackerState, UndoEntry, ViewMode } from './types/tracker';

const DEFAULT_FILTERS: FilterOptions = {
  search: '',
  category: 'All',
  status: 'need',
  availability: 'all',
  sort: 'name',
};

const MAX_UNDO = 20;

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, setState] = useState<TrackerState>(() => loadTrackerState());
  const [filters, setFilters] = useState<FilterOptions>(DEFAULT_FILTERS);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [activeToast, setActiveToast] = useState<UndoEntry | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const fetchCatalog = useCallback(async () => {
    setLoadError(null);
    try {
      const url = new URL('./data/catalog.json', window.location.href).toString();
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} loading catalog.json`);
      }
      const data = (await res.json()) as Catalog;
      setCatalog(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load Warframe Prime catalog.');
    }
  }, []);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    saveTrackerState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const pushUndo = useCallback((label: string, snapshot: TrackerState) => {
    const entry: UndoEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      snapshot,
    };
    setUndoStack((prev) => [entry, ...prev].slice(0, MAX_UNDO));
    setActiveToast(entry);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast(null);
    }, 6000);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      const [latest, ...rest] = prev;
      if (latest) {
        setState(latest.snapshot);
      }
      return rest;
    });
    setActiveToast(null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  const handleTogglePart = useCallback((partId: string, required: number) => {
    setState((prev) => togglePartOwned(prev, partId, required));
  }, []);

  const handleCyclePart = useCallback((partId: string, required: number) => {
    setState((prev) => cyclePartOwned(prev, partId, required));
  }, []);

  const handleDecrementPart = useCallback((partId: string) => {
    setState((prev) => decrementPartOwned(prev, partId));
  }, []);

  const handleSetPartCount = useCallback((partId: string, count: number) => {
    setState((prev) => setPartCount(prev, partId, count));
  }, []);

  const handleCraftItem = useCallback(
    (item: PrimeItem) => {
      setState((prev) => {
        pushUndo(`Crafted ${item.name}`, prev);
        return craftItem(prev, item);
      });
    },
    [pushUndo],
  );

  const handleToggleMastered = useCallback(
    (item: PrimeItem) => {
      setState((prev) => {
        const wasMastered = Boolean(prev.completedItems[item.id]?.mastered);
        pushUndo(`${wasMastered ? 'Unmastered' : 'Mastered'} ${item.name}`, prev);
        return toggleItemMastered(prev, item.id);
      });
    },
    [pushUndo],
  );

  const handleChangeViewMode = useCallback((viewMode: ViewMode) => {
    setState((prev) => setPreferences(prev, { viewMode }));
  }, []);

  const handleToggleVaultedRelics = useCallback((showVaultedRelics: boolean) => {
    setState((prev) => setPreferences(prev, { showVaultedRelics }));
  }, []);

  const handleToggleGroupByCategory = useCallback((groupByCategory: boolean) => {
    setState((prev) => setPreferences(prev, { groupByCategory }));
  }, []);

  const handleImportState = useCallback(
    (nextState: TrackerState, label: string) => {
      setState((prev) => {
        pushUndo(label, prev);
        return nextState;
      });
    },
    [pushUndo],
  );

  const handleResetState = useCallback(() => {
    setState((prev) => {
      pushUndo('Reset all progress', prev);
      const empty = createEmptyTrackerState();
      return {
        ...empty,
        preferences: prev.preferences,
      };
    });
  }, [pushUndo]);

  const handleJumpToItem = useCallback(
    (itemId: string) => {
      const target = catalog?.items.find((i) => i.id === itemId);
      if (!target) return;

      setFilters((prev) => ({
        ...prev,
        search: target.name,
        category: 'All',
        status: 'all',
        availability: 'all',
      }));
      setHighlightedItemId(itemId);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedItemId(null);
      }, 2000);

      window.setTimeout(() => {
        const el = document.getElementById(`prime-card-${encodeURIComponent(itemId)}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    },
    [catalog],
  );

  const summary = useMemo(
    () => (catalog ? getOverallSummary(catalog.items, state) : {
      totalItems: 0,
      masteredCount: 0,
      readyCount: 0,
      partsNeededCount: 0,
      unmasteredItemsCount: 0,
    }),
    [catalog, state],
  );

  const filteredItems = useMemo(() => {
    if (!catalog) return [];
    return filterAndSortItems(catalog.items, catalog.relics, state, filters);
  }, [catalog, state, filters]);

  const activeGrouping = state.preferences.groupByCategory && filters.category === 'All';

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.category !== 'All' ||
    filters.status !== 'need' ||
    filters.availability !== 'all';

  return (
    <div className="app-shell">
      <Header
        summary={summary}
        resurgence={catalog?.resurgence ?? { active: false, expiry: null, relicCount: 0 }}
        generatedAt={catalog?.generatedAt ?? null}
        viewMode={state.preferences.viewMode}
        onChangeViewMode={handleChangeViewMode}
        onOpenImportExport={() => setImportModalOpen(true)}
      />

      <FilterBar
        filters={filters}
        showVaultedRelics={state.preferences.showVaultedRelics}
        groupByCategory={state.preferences.groupByCategory}
        onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onToggleVaultedRelics={handleToggleVaultedRelics}
        onToggleGroupByCategory={handleToggleGroupByCategory}
      />

      <main className="main-content">
        <div className="container">
          {loadError && (
            <div className="state-panel" role="alert">
              <h2>Could not load Prime catalog</h2>
              <p>{loadError}</p>
              <button type="button" className="btn btn-primary" onClick={() => void fetchCatalog()}>
                Retry
              </button>
            </div>
          )}

          {!loadError && !catalog && (
            <div className="skeleton-grid" aria-label="Loading Prime equipment catalog">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="skeleton-card" />
              ))}
            </div>
          )}

          {!loadError && catalog && (
            <>
              <div className="results-meta">
                <span>
                  Showing <strong>{filteredItems.length}</strong> of{' '}
                  <strong>{catalog.items.length}</strong> Prime sets
                  {filters.search.trim() ? ` matching “${filters.search.trim()}”` : ''}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="results-clear-btn"
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {filteredItems.length === 0 ? (
                <div className="state-panel">
                  <h2>No matching Prime sets</h2>
                  <p>
                    {filters.status === 'mastered' && summary.masteredCount === 0
                      ? 'You haven’t marked any Prime equipment as mastered yet.'
                      : 'Try clearing your search or loosening the status and availability filters.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              ) : state.preferences.viewMode === 'compact' ? (
                <PrimeTable
                  items={filteredItems}
                  relics={catalog.relics}
                  state={state}
                  showVaultedRelics={state.preferences.showVaultedRelics}
                  groupByCategory={activeGrouping}
                  onCyclePart={handleCyclePart}
                  onDecrementPart={handleDecrementPart}
                  onCraftItem={handleCraftItem}
                  onToggleMastered={handleToggleMastered}
                />
              ) : activeGrouping ? (
                <div className="category-sections">
                  {groupItemsByCategory(filteredItems).map(({ group, items: groupItems }) => (
                    <section key={group} className="category-section" aria-label={group}>
                      <h2 className="category-section-heading">
                        <span>{group}</span>
                        <span className="category-section-count">{groupItems.length}</span>
                      </h2>
                      <div className="prime-grid">
                        {groupItems.map((item) => (
                          <PrimeCard
                            key={item.id}
                            item={item}
                            relics={catalog.relics}
                            state={state}
                            showVaultedRelics={state.preferences.showVaultedRelics}
                            isHighlighted={highlightedItemId === item.id}
                            onTogglePart={handleTogglePart}
                            onSetPartCount={handleSetPartCount}
                            onCraftItem={handleCraftItem}
                            onToggleMastered={handleToggleMastered}
                            onJumpToItem={handleJumpToItem}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="prime-grid">
                  {filteredItems.map((item) => (
                    <PrimeCard
                      key={item.id}
                      item={item}
                      relics={catalog.relics}
                      state={state}
                      showVaultedRelics={state.preferences.showVaultedRelics}
                      isHighlighted={highlightedItemId === item.id}
                      onTogglePart={handleTogglePart}
                      onSetPartCount={handleSetPartCount}
                      onCraftItem={handleCraftItem}
                      onToggleMastered={handleToggleMastered}
                      onJumpToItem={handleJumpToItem}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="app-footer">
        <div className="container footer-inner">
          <span>
            Saved locally in your browser. Data powered by{' '}
            <a href="https://github.com/WFCD/warframe-items" target="_blank" rel="noreferrer">
              WFCD/warframe-items
            </a>{' '}
            &amp;{' '}
            <a href="https://drops.warframestat.us/" target="_blank" rel="noreferrer">
              warframestat.us
            </a>
            .
          </span>
          <span>
            Warframe names and artwork belong to Digital Extremes. Unofficial fan tool.
          </span>
        </div>
      </footer>

      {importModalOpen && catalog && (
        <ImportExportModal
          catalog={catalog}
          state={state}
          onClose={() => setImportModalOpen(false)}
          onImportState={handleImportState}
          onResetState={handleResetState}
        />
      )}

      {activeToast && undoStack.length > 0 && (
        <UndoToast
          message={activeToast.label}
          onUndo={handleUndo}
          onDismiss={() => setActiveToast(null)}
        />
      )}
    </div>
  );
}

export default App;
