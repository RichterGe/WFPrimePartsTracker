import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EquipmentFilterBar } from './components/EquipmentFilterBar';
import { EquipmentTable } from './components/EquipmentTable';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { ImportExportModal } from './components/ImportExportModal';
import { PrimeCard } from './components/PrimeCard';
import { PrimeTable } from './components/PrimeTable';
import { UndoToast } from './components/UndoToast';
import {
  filterAndSortEquipment,
  getEquipmentSummary,
} from './lib/equipmentFilters';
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
  toggleItemOwned,
  togglePartOwned,
  toggleTrackedEquipment,
  type CraftableItem,
} from './state/storage';
import type { Catalog } from './types/catalog';
import type { EquipmentCatalog, EquipmentFilterOptions, EquipmentItem } from './types/equipment';
import type {
  AppTab,
  FilterOptions,
  TrackerState,
  UndoEntry,
  ViewMode,
  WarframePlatform,
} from './types/tracker';

const DEFAULT_PRIME_FILTERS: FilterOptions = {
  search: '',
  category: 'All',
  status: 'need',
  availability: 'all',
  sort: 'name',
};

const DEFAULT_EQUIPMENT_FILTERS: EquipmentFilterOptions = {
  search: '',
  category: 'All',
  status: 'need',
  source: 'all',
  sort: 'name',
};

const MAX_UNDO = 20;

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('primes');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [equipmentCatalog, setEquipmentCatalog] = useState<EquipmentCatalog | null>(null);
  const [equipmentError, setEquipmentError] = useState<string | null>(null);
  const [equipmentLoading, setEquipmentLoading] = useState(false);

  const [state, setState] = useState<TrackerState>(() => loadTrackerState());
  const [primeFilters, setPrimeFilters] = useState<FilterOptions>(DEFAULT_PRIME_FILTERS);
  const [equipmentFilters, setEquipmentFilters] = useState<EquipmentFilterOptions>(
    DEFAULT_EQUIPMENT_FILTERS,
  );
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

  const fetchEquipmentCatalog = useCallback(async () => {
    setEquipmentError(null);
    setEquipmentLoading(true);
    try {
      const url = new URL('./data/equipment.json', window.location.href).toString();
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} loading equipment.json`);
      }
      const data = (await res.json()) as EquipmentCatalog;
      setEquipmentCatalog(data);
    } catch (err) {
      setEquipmentError(
        err instanceof Error ? err.message : 'Could not load Warframe equipment catalog.',
      );
    } finally {
      setEquipmentLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    if (
      (activeTab === 'equipment' || importModalOpen) &&
      !equipmentCatalog &&
      !equipmentLoading &&
      !equipmentError
    ) {
      void fetchEquipmentCatalog();
    }
  }, [activeTab, importModalOpen, equipmentCatalog, equipmentLoading, equipmentError, fetchEquipmentCatalog]);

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
    (item: CraftableItem & { name: string }) => {
      setState((prev) => {
        pushUndo(`Crafted ${item.name} (Owned)`, prev);
        return craftItem(prev, item);
      });
    },
    [pushUndo],
  );

  const handleToggleOwned = useCallback(
    (item: { id: string; name: string }) => {
      setState((prev) => {
        const rec = prev.completedItems[item.id];
        const wasOwned = Boolean(rec?.crafted) && !rec?.mastered;
        pushUndo(`${wasOwned ? 'Unmarked owned:' : 'Marked owned:'} ${item.name}`, prev);
        return toggleItemOwned(prev, item.id);
      });
    },
    [pushUndo],
  );

  const handleToggleMastered = useCallback(
    (item: { id: string; name: string }) => {
      setState((prev) => {
        const wasMastered = Boolean(prev.completedItems[item.id]?.mastered);
        pushUndo(`${wasMastered ? 'Unmastered' : 'Mastered'} ${item.name}`, prev);
        return toggleItemMastered(prev, item.id);
      });
    },
    [pushUndo],
  );

  const handleToggleTrackedEquipment = useCallback((item: EquipmentItem) => {
    setState((prev) => toggleTrackedEquipment(prev, item.id));
  }, []);

  const handleChangeViewMode = useCallback((viewMode: ViewMode) => {
    setState((prev) => setPreferences(prev, { viewMode }));
  }, []);

  const handleToggleVaultedRelics = useCallback((showVaultedRelics: boolean) => {
    setState((prev) => setPreferences(prev, { showVaultedRelics }));
  }, []);

  const handleToggleGroupByCategory = useCallback((groupByCategory: boolean) => {
    setState((prev) => setPreferences(prev, { groupByCategory }));
  }, []);

  const handleSaveProfilePrefs = useCallback(
    (prefs: { warframeAccountId?: string; warframePlatform?: WarframePlatform }) => {
      setState((prev) => setPreferences(prev, prefs));
    },
    [],
  );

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

      setActiveTab('primes');
      setPrimeFilters((prev) => ({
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

  const primeSummary = useMemo(
    () =>
      catalog
        ? getOverallSummary(catalog.items, state)
        : {
            totalItems: 0,
            masteredCount: 0,
            ownedCount: 0,
            readyCount: 0,
            partsNeededCount: 0,
            unmasteredItemsCount: 0,
          },
    [catalog, state],
  );

  const equipmentSummary = useMemo(
    () => (equipmentCatalog ? getEquipmentSummary(equipmentCatalog.items, state) : null),
    [equipmentCatalog, state],
  );

  const filteredPrimes = useMemo(() => {
    if (!catalog) return [];
    return filterAndSortItems(catalog.items, catalog.relics, state, primeFilters);
  }, [catalog, state, primeFilters]);

  const filteredEquipment = useMemo(() => {
    if (!equipmentCatalog) return [];
    return filterAndSortEquipment(equipmentCatalog.items, state, equipmentFilters);
  }, [equipmentCatalog, state, equipmentFilters]);

  const activePrimeGrouping = state.preferences.groupByCategory && primeFilters.category === 'All';
  const activeEquipmentGrouping =
    state.preferences.groupByCategory && equipmentFilters.category === 'All';

  const hasActivePrimeFilters =
    primeFilters.search.trim() !== '' ||
    primeFilters.category !== 'All' ||
    primeFilters.status !== 'need' ||
    primeFilters.availability !== 'all';

  const hasActiveEquipmentFilters =
    equipmentFilters.search.trim() !== '' ||
    equipmentFilters.category !== 'All' ||
    equipmentFilters.status !== 'need' ||
    equipmentFilters.source !== 'all';

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        primeSummary={primeSummary}
        equipmentSummary={equipmentSummary}
        equipmentTotalCount={equipmentCatalog?.stats.totalItems ?? null}
        resurgence={catalog?.resurgence ?? { active: false, expiry: null, relicCount: 0 }}
        generatedAt={catalog?.generatedAt ?? null}
        viewMode={state.preferences.viewMode}
        onChangeTab={setActiveTab}
        onChangeViewMode={handleChangeViewMode}
        onOpenImportExport={() => setImportModalOpen(true)}
      />

      {activeTab === 'primes' ? (
        <FilterBar
          filters={primeFilters}
          showVaultedRelics={state.preferences.showVaultedRelics}
          groupByCategory={state.preferences.groupByCategory}
          onChangeFilters={(patch) => setPrimeFilters((prev) => ({ ...prev, ...patch }))}
          onToggleVaultedRelics={handleToggleVaultedRelics}
          onToggleGroupByCategory={handleToggleGroupByCategory}
        />
      ) : (
        <EquipmentFilterBar
          filters={equipmentFilters}
          groupByCategory={state.preferences.groupByCategory}
          onChangeFilters={(patch) => setEquipmentFilters((prev) => ({ ...prev, ...patch }))}
          onToggleGroupByCategory={handleToggleGroupByCategory}
        />
      )}

      <main className="main-content">
        <div className="container">
          {activeTab === 'primes' && (
            <>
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
                      Showing <strong>{filteredPrimes.length}</strong> of{' '}
                      <strong>{catalog.items.length}</strong> Prime sets
                      {primeFilters.search.trim() ? ` matching “${primeFilters.search.trim()}”` : ''}
                    </span>
                    {hasActivePrimeFilters && (
                      <button
                        type="button"
                        className="results-clear-btn"
                        onClick={() => setPrimeFilters(DEFAULT_PRIME_FILTERS)}
                      >
                        Reset filters
                      </button>
                    )}
                  </div>

                  {filteredPrimes.length === 0 ? (
                    <div className="state-panel">
                      <h2>No matching Prime sets</h2>
                      <p>
                        {primeFilters.status === 'owned' && primeSummary.ownedCount === 0
                          ? 'No Prime equipment is currently marked as Owned (To Level).'
                          : primeFilters.status === 'mastered' && primeSummary.masteredCount === 0
                            ? 'You haven’t marked any Prime equipment as mastered yet.'
                            : 'Try clearing your search or loosening the status and availability filters.'}
                      </p>
                      {hasActivePrimeFilters && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setPrimeFilters(DEFAULT_PRIME_FILTERS)}
                        >
                          Reset filters
                        </button>
                      )}
                    </div>
                  ) : state.preferences.viewMode === 'compact' ? (
                    <PrimeTable
                      items={filteredPrimes}
                      relics={catalog.relics}
                      state={state}
                      showVaultedRelics={state.preferences.showVaultedRelics}
                      groupByCategory={activePrimeGrouping}
                      onCyclePart={handleCyclePart}
                      onDecrementPart={handleDecrementPart}
                      onCraftItem={handleCraftItem}
                      onToggleOwned={handleToggleOwned}
                      onToggleMastered={handleToggleMastered}
                    />
                  ) : activePrimeGrouping ? (
                    <div className="category-sections">
                      {groupItemsByCategory(filteredPrimes).map(({ group, items: groupItems }) => (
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
                                onToggleOwned={handleToggleOwned}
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
                      {filteredPrimes.map((item) => (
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
                          onToggleOwned={handleToggleOwned}
                          onToggleMastered={handleToggleMastered}
                          onJumpToItem={handleJumpToItem}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {activeTab === 'equipment' && (
            <>
              {equipmentError && (
                <div className="state-panel" role="alert">
                  <h2>Could not load equipment catalog</h2>
                  <p>{equipmentError}</p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void fetchEquipmentCatalog()}
                  >
                    Retry
                  </button>
                </div>
              )}

              {!equipmentError && (equipmentLoading || !equipmentCatalog) && (
                <div className="skeleton-grid" aria-label="Loading Warframe equipment catalog">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="skeleton-card" />
                  ))}
                </div>
              )}

              {!equipmentError && equipmentCatalog && (
                <>
                  <div className="results-meta">
                    <span>
                      Showing <strong>{filteredEquipment.length}</strong> of{' '}
                      <strong>{equipmentCatalog.items.length}</strong> items
                      {equipmentFilters.search.trim()
                        ? ` matching “${equipmentFilters.search.trim()}”`
                        : ''}
                    </span>
                    {hasActiveEquipmentFilters && (
                      <button
                        type="button"
                        className="results-clear-btn"
                        onClick={() => setEquipmentFilters(DEFAULT_EQUIPMENT_FILTERS)}
                      >
                        Reset filters
                      </button>
                    )}
                  </div>

                  {filteredEquipment.length === 0 ? (
                    <div className="state-panel">
                      <h2>No matching equipment</h2>
                      <p>
                        {equipmentFilters.status === 'tracked' &&
                        (equipmentSummary?.trackedCount ?? 0) === 0
                          ? 'Star any item in Need to Farm view to build your quick tracking list.'
                          : equipmentFilters.status === 'owned' &&
                              (equipmentSummary?.ownedCount ?? 0) === 0
                            ? 'No equipment is currently marked as Owned (To Level).'
                            : equipmentFilters.status === 'mastered' &&
                                (equipmentSummary?.masteredCount ?? 0) === 0
                              ? 'You haven’t marked any non-Prime equipment as mastered yet.'
                              : 'Try clearing your search or loosening the status and source filters.'}
                      </p>
                      {hasActiveEquipmentFilters && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setEquipmentFilters(DEFAULT_EQUIPMENT_FILTERS)}
                        >
                          Reset filters
                        </button>
                      )}
                    </div>
                  ) : (
                    <EquipmentTable
                      items={filteredEquipment}
                      state={state}
                      groupByCategory={activeEquipmentGrouping}
                      onCyclePart={handleCyclePart}
                      onDecrementPart={handleDecrementPart}
                      onToggleTracked={handleToggleTrackedEquipment}
                      onCraftItem={handleCraftItem}
                      onToggleOwned={handleToggleOwned}
                      onToggleMastered={handleToggleMastered}
                    />
                  )}
                </>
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
          equipmentCatalog={equipmentCatalog}
          equipmentLoading={equipmentLoading}
          state={state}
          onClose={() => setImportModalOpen(false)}
          onImportState={handleImportState}
          onSaveProfilePrefs={handleSaveProfilePrefs}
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
