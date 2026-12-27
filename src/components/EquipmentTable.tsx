import { Fragment, useEffect, useRef, useState } from 'react';
import {
  getEquipmentCategoryLabel,
  getEquipmentProgress,
  groupEquipmentByCategory,
} from '../lib/equipmentFilters';
import {
  fetchWikiAcquisition,
  getCachedWikiAcquisition,
  type WikiAcquisitionResult,
} from '../lib/wikiAcquisition';
import type { MissionDrop } from '../types/catalog';
import type { EquipmentItem, EquipmentPart } from '../types/equipment';
import type { TrackerState } from '../types/tracker';
import { FloatingPopover } from './FloatingPopover';
import './PrimeTable.css';
import './EquipmentTable.css';

interface EquipmentTableProps {
  items: EquipmentItem[];
  state: TrackerState;
  groupByCategory: boolean;
  onCyclePart: (partId: string, required: number) => void;
  onDecrementPart: (partId: string) => void;
  onToggleTracked: (item: EquipmentItem) => void;
  onCraftItem: (item: EquipmentItem) => void;
  onToggleOwned: (item: EquipmentItem) => void;
  onToggleMastered: (item: EquipmentItem) => void;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

function EquipmentThumb({ name, imageName }: { name: string; imageName: string | null }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="table-thumb">
      {imageName && !imgFailed ? (
        <img
          src={`https://cdn.warframestat.us/img/${imageName}`}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span className="table-thumb-fallback" aria-hidden="true">
          {getInitials(name)}
        </span>
      )}
    </div>
  );
}

function getPrimarySourceTone(item: EquipmentItem): string {
  if (item.sourceTags.includes('adversary')) return 'adversary';
  if (item.sourceTags.includes('syndicate')) return 'syndicate';
  if (item.sourceTags.includes('variant')) return 'variant';
  if (item.sourceTags.includes('modular')) return 'modular';
  if (item.sourceTags.includes('drops')) return 'drops';
  return 'default';
}

function DropTooltipList({
  title,
  drops,
  ownedHint,
}: {
  title: string;
  drops: MissionDrop[];
  ownedHint?: string;
}) {
  return (
    <>
      <div className="part-tooltip-head">
        <span className="part-tooltip-name">{title}</span>
      </div>
      {ownedHint && <p className="part-tooltip-hint">{ownedHint}</p>}
      {drops.length > 0 ? (
        <div className="part-tooltip-section">
          <div className="part-tooltip-section-title">Drop Locations</div>
          <ul className="part-tooltip-relic-list">
            {drops.map((drop) => (
              <li key={drop.location} className="part-tooltip-relic-row">
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--text-secondary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {drop.location}
                </span>
                <span className="part-tooltip-relic-meta" style={{ color: '#6ad3a0' }}>
                  {drop.chance}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="part-tooltip-note">
          No automated mission drop table entry — check the Wiki link for vendor, Dojo, or quest details.
        </p>
      )}
    </>
  );
}

function EquipmentPartPill({
  part,
  owned,
  onCyclePart,
  onDecrementPart,
}: {
  part: EquipmentPart;
  owned: number;
  onCyclePart: (partId: string, required: number) => void;
  onDecrementPart: (partId: string) => void;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [tipOpen, setTipOpen] = useState(false);

  const isOwned = owned >= part.required;
  const isPartial = owned > 0 && owned < part.required;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={[
          'table-part-btn',
          isOwned ? 'table-part-btn--owned' : '',
          isPartial ? 'table-part-btn--partial' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => onCyclePart(part.id, part.required)}
        onContextMenu={(e) => {
          if (part.required > 1) {
            e.preventDefault();
            onDecrementPart(part.id);
          }
        }}
        onMouseEnter={() => setTipOpen(true)}
        onMouseLeave={() => setTipOpen(false)}
        onFocus={() => setTipOpen(true)}
        onBlur={() => setTipOpen(false)}
      >
        {part.drops.length > 0 && <span className="eq-drop-dot" aria-hidden="true" />}
        <span>{part.name}</span>
        {part.required > 1 && (
          <span className="table-part-count">
            {Math.min(owned, part.required)}/{part.required}
          </span>
        )}
      </button>

      <FloatingPopover
        anchorRef={btnRef}
        open={tipOpen}
        interactive={false}
        className="part-tooltip"
      >
        <DropTooltipList
          title={part.name}
          drops={part.drops}
          ownedHint={
            part.required > 1
              ? `Owned ${Math.min(owned, part.required)}/${part.required} · Click +1 · Right-click −1`
              : undefined
          }
        />
      </FloatingPopover>
    </>
  );
}

function SingleSourceBadge({ item }: { item: EquipmentItem }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const hasDrops = item.itemDrops.length > 0;
  const tone = getPrimarySourceTone(item);

  if (!item.sourceLabel) {
    return <span className="eq-single-none">Single item</span>;
  }

  return (
    <>
      <span
        ref={ref}
        className={`eq-source-badge eq-source-badge--${tone}`}
        tabIndex={hasDrops ? 0 : undefined}
        onMouseEnter={hasDrops ? () => setTipOpen(true) : undefined}
        onMouseLeave={hasDrops ? () => setTipOpen(false) : undefined}
        onFocus={hasDrops ? () => setTipOpen(true) : undefined}
        onBlur={hasDrops ? () => setTipOpen(false) : undefined}
      >
        {item.sourceLabel}
      </span>
      {hasDrops && (
        <FloatingPopover
          anchorRef={ref}
          open={tipOpen}
          interactive={false}
          className="part-tooltip"
        >
          <DropTooltipList title={item.name} drops={item.itemDrops} />
        </FloatingPopover>
      )}
    </>
  );
}

const WIKI_HOVER_DELAY_MS = 220;

function EquipmentWikiLink({ item }: { item: EquipmentItem }) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<WikiAcquisitionResult | null>(() =>
    getCachedWikiAcquisition(item.wikiUrl),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function loadIfNeeded() {
    const cached = getCachedWikiAcquisition(item.wikiUrl);
    if (cached) {
      setResult(cached);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    fetchWikiAcquisition(item.wikiUrl)
      .then((data) => {
        setResult(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Could not load wiki snippet.');
        setLoading(false);
      });
  }

  function handleEnter() {
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    const cached = getCachedWikiAcquisition(item.wikiUrl);
    if (cached) {
      setResult(cached);
      setError(null);
      setOpen(true);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      setOpen(true);
      loadIfNeeded();
    }, WIKI_HOVER_DELAY_MS);
  }

  function handleLeave() {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setOpen(false);
  }

  return (
    <>
      <a
        ref={linkRef}
        className="eq-wiki-link"
        href={item.wikiUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${item.name} on Warframe Wiki (hover for acquisition summary)`}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        onFocus={handleEnter}
        onBlur={handleLeave}
      >
        <svg
          className="eq-wiki-icon"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M12 10.7v5.3M12 7.6h.01"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
        <span>Wiki ↗</span>
      </a>

      <FloatingPopover
        anchorRef={linkRef}
        open={open}
        interactive={false}
        className="part-tooltip wiki-tooltip"
      >
        <div className="part-tooltip-head">
          <span className="part-tooltip-name">{item.name}</span>
          <span className="wiki-tooltip-badge">
            {result ? result.section : 'Acquisition'}
          </span>
        </div>

        {loading && !result && (
          <p className="wiki-tooltip-status">Loading acquisition summary from Warframe Wiki…</p>
        )}

        {error && !result && (
          <p className="wiki-tooltip-status">
            Couldn&apos;t load preview ({error}). Click to open the full wiki page.
          </p>
        )}

        {result && result.paragraphs.length > 0 && (
          <div className="wiki-tooltip-body">
            {result.paragraphs.map((para, idx) => (
              <p key={idx} className="wiki-tooltip-para">
                {para}
              </p>
            ))}
          </div>
        )}

        {result && result.paragraphs.length === 0 && (
          <p className="wiki-tooltip-status">
            No acquisition summary paragraph found — click to open the full wiki page.
          </p>
        )}

        <div className="wiki-tooltip-foot">
          <span>Warframe Wiki (CC BY-SA)</span>
          <span>Click to open ↗</span>
        </div>
      </FloatingPopover>
    </>
  );
}

export function EquipmentTable({
  items,
  state,
  groupByCategory,
  onCyclePart,
  onDecrementPart,
  onToggleTracked,
  onCraftItem,
  onToggleOwned,
  onToggleMastered,
}: EquipmentTableProps) {
  const groups = groupByCategory ? groupEquipmentByCategory(items) : [{ group: null, items }];

  return (
    <div className="prime-table-wrap">
      <table className="prime-table">
        <thead>
          <tr>
            <th>Equipment</th>
            <th>Parts / Source</th>
            <th>Acquisition</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(({ group, items: groupItems }) => (
            <Fragment key={group ?? 'all'}>
              {group && (
                <tr className="table-group-row">
                  <td colSpan={4}>
                    <span className="table-group-label">
                      <span>{group}</span>
                      <span className="table-group-count">{groupItems.length}</span>
                    </span>
                  </td>
                </tr>
              )}
              {groupItems.map((item) => {
                const prog = getEquipmentProgress(item, state);
                const subParts = [
                  !groupByCategory ? getEquipmentCategoryLabel(item.category) : null,
                  item.parts.length > 0 && item.sourceLabel ? item.sourceLabel : null,
                ].filter(Boolean);

                return (
                  <tr
                    key={item.id}
                    className={[
                      prog.isReadyToBuild ? 'table-row--ready' : '',
                      prog.isOwned ? 'table-row--owned' : '',
                      prog.isMastered ? 'table-row--mastered' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <td>
                      <div className="table-item-cell">
                        <EquipmentThumb name={item.name} imageName={item.imageName} />
                        <div className="table-item-text">
                          <div className="table-item-name">{item.name}</div>
                          {(subParts.length > 0 || prog.isOwned) && (
                            <div className="table-item-sub">
                              {subParts.length > 0 && <span>{subParts.join(' · ')}</span>}
                              {subParts.length > 0 && prog.isOwned && (
                                <span aria-hidden="true">·</span>
                              )}
                              {prog.isOwned && <span className="table-owned-tag">Owned</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {item.parts.length > 0 ? (
                        <div className="table-parts-cell">
                          {item.parts.map((part) => (
                            <EquipmentPartPill
                              key={part.id}
                              part={part}
                              owned={state.ownedParts[part.id] ?? 0}
                              onCyclePart={onCyclePart}
                              onDecrementPart={onDecrementPart}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="eq-source-cell">
                          <SingleSourceBadge item={item} />
                        </div>
                      )}
                    </td>
                    <td>
                      <EquipmentWikiLink item={item} />
                    </td>
                    <td>
                      <div className="table-actions-cell">
                        <button
                          type="button"
                          className="eq-star-btn"
                          aria-pressed={prog.isTracked}
                          aria-label={prog.isTracked ? `Untrack ${item.name}` : `Track ${item.name}`}
                          title={prog.isTracked ? 'Remove from tracked list' : 'Track item'}
                          onClick={() => onToggleTracked(item)}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill={prog.isTracked ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          >
                            <path
                              d="M12 2.8l2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.34l-5.7 3 1.09-6.35-4.61-4.49 6.37-.93L12 2.8z"
                              stroke="currentColor"
                              strokeWidth="1.9"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                        {!prog.isMastered &&
                          (prog.isReadyToBuild ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              title="Consume parts and mark as Owned (To Level)"
                              onClick={() => onCraftItem(item)}
                            >
                              Craft
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={`btn btn-sm${prog.isOwned ? ' btn-owned-active' : ''}`}
                              aria-pressed={prog.isOwned}
                              title={
                                prog.isOwned
                                  ? 'Owned (To Level) — click to unmark'
                                  : 'Mark as Owned (hides from Need to Farm)'
                              }
                              onClick={() => onToggleOwned(item)}
                            >
                              {prog.isOwned ? 'Owned' : 'Own'}
                            </button>
                          ))}
                        <button
                          type="button"
                          className={`btn btn-sm${prog.isOwned ? ' btn-primary' : ''}`}
                          onClick={() => onToggleMastered(item)}
                        >
                          {prog.isMastered ? 'Unmaster' : 'Master'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
