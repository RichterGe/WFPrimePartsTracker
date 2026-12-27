import type { EquipmentSummary } from '../lib/equipmentFilters';
import type { OverallSummary } from '../lib/filters';
import type { CatalogResurgence } from '../types/catalog';
import type { AppTab, ViewMode } from '../types/tracker';
import './Header.css';

interface HeaderProps {
  activeTab: AppTab;
  primeSummary: OverallSummary;
  equipmentSummary: EquipmentSummary | null;
  equipmentTotalCount: number | null;
  resurgence: CatalogResurgence;
  generatedAt: string | null;
  viewMode: ViewMode;
  onChangeTab: (tab: AppTab) => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onOpenImportExport: () => void;
}

function formatResurgenceDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatUpdatedDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function Header({
  activeTab,
  primeSummary,
  equipmentSummary,
  equipmentTotalCount,
  resurgence,
  generatedAt,
  viewMode,
  onChangeTab,
  onChangeViewMode,
  onOpenImportExport,
}: HeaderProps) {
  const isPrimes = activeTab === 'primes';
  const totalItems = isPrimes ? primeSummary.totalItems : (equipmentSummary?.totalItems ?? 0);
  const masteredCount = isPrimes
    ? primeSummary.masteredCount
    : (equipmentSummary?.masteredCount ?? 0);
  const masteryPct = totalItems > 0 ? Math.round((masteredCount / totalItems) * 100) : 0;
  const resurgenceUntil = formatResurgenceDate(resurgence.expiry);
  const updatedLabel = formatUpdatedDate(generatedAt);

  return (
    <header className="site-header">
      <div className="container">
        <div className="header-row">
          <div className="header-brand">
            <div className="header-title-row">
              <div className="header-mark" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path d="M12 7L16.2 9.5V14.5L12 17L7.8 14.5V9.5L12 7Z" fill="currentColor" />
                </svg>
              </div>
              <h1 className="header-title">Warframe Parts Tracker</h1>
            </div>
            <p className="header-subtitle">
              <span className="header-subtitle-item">Live Void Relic &amp; mastery lookup</span>
              {updatedLabel && (
                <span className="header-subtitle-item">Data synced {updatedLabel}</span>
              )}
              {resurgence.active && (
                <span className="header-subtitle-item header-resurgence">
                  Prime Resurgence active{resurgenceUntil ? ` until ${resurgenceUntil}` : ''}
                </span>
              )}
            </p>
          </div>

          <div className="header-controls">
            {isPrimes && (
              <div className="view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  id="view-compact-btn"
                  className="view-toggle-btn"
                  aria-pressed={viewMode === 'compact'}
                  onClick={() => onChangeViewMode('compact')}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M4 6h16M4 12h16M4 18h16"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                  Table
                </button>
                <button
                  type="button"
                  id="view-cards-btn"
                  className="view-toggle-btn"
                  aria-pressed={viewMode === 'cards'}
                  onClick={() => onChangeViewMode('cards')}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="3" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="2" />
                    <rect x="13" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="2" />
                    <rect x="3" y="13" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="2" />
                    <rect x="13" y="13" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="2" />
                  </svg>
                  Cards
                </button>
              </div>
            )}

            <button
              type="button"
              id="open-import-export-btn"
              className="btn"
              onClick={onOpenImportExport}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Import / Export
            </button>
          </div>
        </div>

        <nav className="header-tabs" role="tablist" aria-label="Tracker sections">
          <button
            type="button"
            id="tab-primes"
            role="tab"
            className="header-tab"
            aria-selected={activeTab === 'primes'}
            onClick={() => onChangeTab('primes')}
          >
            <span>Primes</span>
            {primeSummary.totalItems > 0 && (
              <span className="header-tab-count">{primeSummary.totalItems}</span>
            )}
          </button>
          <button
            type="button"
            id="tab-equipment"
            role="tab"
            className="header-tab"
            aria-selected={activeTab === 'equipment'}
            onClick={() => onChangeTab('equipment')}
          >
            <span>Equipment</span>
            {equipmentTotalCount != null && (
              <span className="header-tab-count">{equipmentTotalCount}</span>
            )}
          </button>
        </nav>

        <div className="header-metrics" aria-label="Collection progress">
          <div className="metric-item">
            <span className="metric-label">Mastered</span>
            <span className="metric-value">
              {masteredCount} <small>/ {totalItems}</small>
            </span>
          </div>
          <div className="metric-item">
            <span className="metric-label">Owned</span>
            <span
              className={`metric-value${
                (isPrimes ? primeSummary.ownedCount : (equipmentSummary?.ownedCount ?? 0)) > 0
                  ? ' metric-value--owned'
                  : ''
              }`}
            >
              {isPrimes ? primeSummary.ownedCount : (equipmentSummary?.ownedCount ?? 0)}
            </span>
          </div>
          {isPrimes ? (
            <div className="metric-item">
              <span className="metric-label">Ready to Build</span>
              <span
                className={`metric-value${primeSummary.readyCount > 0 ? ' metric-value--gold' : ''}`}
              >
                {primeSummary.readyCount}
              </span>
            </div>
          ) : (
            <div className="metric-item">
              <span className="metric-label">Tracked</span>
              <span
                className={`metric-value${(equipmentSummary?.trackedCount ?? 0) > 0 ? ' metric-value--gold' : ''}`}
              >
                {equipmentSummary?.trackedCount ?? 0}
              </span>
            </div>
          )}
          <div className="metric-item">
            <span className="metric-label">Parts Needed</span>
            <span className="metric-value">
              {isPrimes
                ? primeSummary.partsNeededCount
                : (equipmentSummary?.partsNeededCount ?? 0)}
            </span>
          </div>
          <div className="mastery-bar-wrap">
            <div className="mastery-bar-labels">
              <span>{isPrimes ? 'Prime mastery completion' : 'Equipment mastery completion'}</span>
              <span>{masteryPct}%</span>
            </div>
            <div
              className="mastery-bar-track"
              role="progressbar"
              aria-valuenow={masteryPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={isPrimes ? 'Prime mastery completion' : 'Equipment mastery completion'}
            >
              <div className="mastery-bar-fill" style={{ width: `${masteryPct}%` }} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
