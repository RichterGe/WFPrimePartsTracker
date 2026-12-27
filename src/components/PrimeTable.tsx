import { Fragment, useRef, useState } from 'react';
import {
  getDisplayCategoryLabel,
  getDucatDelta,
  getItemProgress,
  groupItemsByCategory,
  STANDARD_DUCATS,
} from '../lib/filters';
import type { PartRelicRef, PrimeItem, PrimePart, RelicInfo } from '../types/catalog';
import type { TrackerState } from '../types/tracker';
import { FloatingPopover } from './FloatingPopover';
import { RelicChip, type RelicPartDropInfo } from './RelicChip';
import './PrimeTable.css';

interface PrimeTableProps {
  items: PrimeItem[];
  relics: Record<string, RelicInfo>;
  state: TrackerState;
  showVaultedRelics: boolean;
  groupByCategory: boolean;
  onCyclePart: (partId: string, required: number) => void;
  onDecrementPart: (partId: string) => void;
  onCraftItem: (item: PrimeItem) => void;
  onToggleOwned: (item: PrimeItem) => void;
  onToggleMastered: (item: PrimeItem) => void;
}

const AVAILABILITY_LABEL = {
  unvaulted: 'Farmable',
  resurgence: 'Resurgence',
  vaulted: 'Vaulted',
} as const;

const STATUS_SHORT = {
  unvaulted: 'Farmable',
  resurgence: 'Varzia',
  vaulted: 'Vaulted',
} as const;

function getInitials(name: string): string {
  return name
    .replace(/\bPrime\b/i, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

interface TableThumbProps {
  name: string;
  imageName: string | null;
}

function TableThumb({ name, imageName }: TableThumbProps) {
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

interface TablePartPillProps {
  part: PrimePart;
  owned: number;
  relics: Record<string, RelicInfo>;
  showVaultedRelics: boolean;
  onCyclePart: (partId: string, required: number) => void;
  onDecrementPart: (partId: string) => void;
}

const MAX_TOOLTIP_RELICS = 6;

function TablePartPill({
  part,
  owned,
  relics,
  showVaultedRelics,
  onCyclePart,
  onDecrementPart,
}: TablePartPillProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [tipOpen, setTipOpen] = useState(false);

  const isOwned = owned >= part.required;
  const isPartial = owned > 0 && owned < part.required;
  const ducatDelta = getDucatDelta(part);
  const standardDucats = part.rarity ? STANDARD_DUCATS[part.rarity] : null;
  const deltaArrow = ducatDelta === 'higher' ? '↑' : ducatDelta === 'lower' ? '↓' : null;

  const activeRelics = part.relics.filter((r) => {
    const st = relics[r.relicId]?.status ?? 'vaulted';
    return st === 'unvaulted' || st === 'resurgence';
  });
  const vaultedCount = part.relics.length - activeRelics.length;

  const includeVaulted = showVaultedRelics || activeRelics.length === 0;
  const tooltipRelicCandidates = includeVaulted ? part.relics : activeRelics;
  const shownTooltipRelics = tooltipRelicCandidates.slice(0, MAX_TOOLTIP_RELICS);
  const extraTooltipRelics = tooltipRelicCandidates.length - shownTooltipRelics.length;
  const hiddenVaultedCount = !includeVaulted && vaultedCount > 0 ? vaultedCount : 0;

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
        {part.rarity && (
          <span className={`relic-dot relic-dot--${part.rarity}`} aria-hidden="true" />
        )}
        <span>{part.name}</span>
        {part.required > 1 && (
          <span className="table-part-count">
            {Math.min(owned, part.required)}/{part.required}
          </span>
        )}
        {ducatDelta && (
          <span
            className="table-part-ducat-exc"
            aria-label={`${part.ducats} ducats (${ducatDelta} than standard ${standardDucats})`}
          >
            <span
              className={`table-part-ducat-arrow--${ducatDelta}`}
              aria-hidden="true"
            >
              {deltaArrow}
            </span>
            {part.ducats}d
          </span>
        )}
      </button>

      <FloatingPopover
        anchorRef={btnRef}
        open={tipOpen}
        interactive={false}
        className="part-tooltip"
      >
        <div className="part-tooltip-head">
          <span className="part-tooltip-name">{part.name}</span>
          <span className="part-tooltip-badges">
            {part.rarity && (
              <span className={`rarity-label rarity-label--${part.rarity}`}>{part.rarity}</span>
            )}
            {part.ducats > 0 && (
              <span
                className={`part-tooltip-ducats${ducatDelta ? ' part-tooltip-ducats--exc' : ''}`}
              >
                {ducatDelta && (
                  <span className={`table-part-ducat-arrow--${ducatDelta}`} aria-hidden="true">
                    {deltaArrow}
                  </span>
                )}
                {part.ducats}d
                {ducatDelta && standardDucats && (
                  <span style={{ color: 'var(--text-muted)', marginLeft: '0.2rem', fontWeight: 400 }}>
                    (std {standardDucats}d)
                  </span>
                )}
              </span>
            )}
          </span>
        </div>

        {part.required > 1 && (
          <p className="part-tooltip-hint">
            Owned {Math.min(owned, part.required)}/{part.required} · Click +1 · Right-click −1
          </p>
        )}

        {part.subItemId ? (
          <div className="part-tooltip-section">
            <p className="part-tooltip-note">
              Craftable Prime weapon (requires {part.required}× {part.name}).
            </p>
          </div>
        ) : part.relics.length > 0 ? (
          <div className="part-tooltip-section">
            <div className="part-tooltip-section-title">
              {activeRelics.length > 0 && !showVaultedRelics
                ? 'Active Relics'
                : activeRelics.length === 0
                  ? 'Vaulted Relics'
                  : 'Relics'}
            </div>
            <ul className="part-tooltip-relic-list">
              {shownTooltipRelics.map((ref) => {
                const relic = relics[ref.relicId];
                const status = relic?.status ?? 'vaulted';
                const topFarm = status === 'unvaulted' ? relic?.farmLocations[0] : undefined;
                return (
                  <li key={ref.relicId} className="part-tooltip-relic-item">
                    <div className="part-tooltip-relic-row">
                      <span className="part-tooltip-relic-id">
                        <span className={`relic-dot relic-dot--${ref.rarity}`} aria-hidden="true" />
                        <span>{ref.relicId}</span>
                        <span className={`status-badge status-badge--${status}`}>
                          {STATUS_SHORT[status]}
                        </span>
                      </span>
                      <span className="part-tooltip-relic-meta">
                        {ref.intactChance}% / {ref.radiantChance}%
                      </span>
                    </div>
                    {topFarm && (
                      <div className="part-tooltip-farm">
                        {topFarm.location} ({topFarm.chance}%)
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {(extraTooltipRelics > 0 || hiddenVaultedCount > 0) && (
              <p className="part-tooltip-foot">
                {[
                  extraTooltipRelics > 0 ? `+${extraTooltipRelics} more` : null,
                  hiddenVaultedCount > 0 ? `+${hiddenVaultedCount} vaulted` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        ) : part.missionDrops.length > 0 ? (
          <div className="part-tooltip-section">
            <div className="part-tooltip-section-title">Mission Drops</div>
            <ul className="part-tooltip-relic-list">
              {part.missionDrops.slice(0, 3).map((drop) => (
                <li key={drop.location} className="part-tooltip-relic-row">
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    {drop.location}
                  </span>
                  <span className="part-tooltip-relic-meta" style={{ color: '#6ad3a0' }}>
                    {drop.chance}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </FloatingPopover>
    </>
  );
}

interface MissingRelicEntry {
  relicRef: PartRelicRef;
  partDrops: RelicPartDropInfo[];
}

function collectMissingRelics(
  item: PrimeItem,
  relics: Record<string, RelicInfo>,
  state: TrackerState,
  showVaultedRelics: boolean,
): MissingRelicEntry[] {
  const map = new Map<string, MissingRelicEntry>();
  for (const part of item.parts) {
    const owned = state.ownedParts[part.id] ?? 0;
    if (owned >= part.required) continue;
    for (const ref of part.relics) {
      const status = relics[ref.relicId]?.status ?? 'vaulted';
      if (!showVaultedRelics && status === 'vaulted') continue;
      const dropInfo: RelicPartDropInfo = {
        partName: part.name,
        rarity: ref.rarity,
        intactChance: ref.intactChance,
        radiantChance: ref.radiantChance,
      };
      const existing = map.get(ref.relicId);
      if (existing) {
        existing.partDrops.push(dropInfo);
      } else {
        map.set(ref.relicId, { relicRef: ref, partDrops: [dropInfo] });
      }
    }
  }
  return Array.from(map.values());
}

export function PrimeTable({
  items,
  relics,
  state,
  showVaultedRelics,
  groupByCategory,
  onCyclePart,
  onDecrementPart,
  onCraftItem,
  onToggleOwned,
  onToggleMastered,
}: PrimeTableProps) {
  const groups = groupByCategory
    ? groupItemsByCategory(items)
    : [{ group: null, items }];

  return (
    <div className="prime-table-wrap">
      <table className="prime-table">
        <thead>
          <tr>
            <th>Prime Item</th>
            <th>Parts</th>
            <th>Active Relics (Missing)</th>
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
                const prog = getItemProgress(item, state);
                const missingRelics = collectMissingRelics(item, relics, state, showVaultedRelics);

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
                        <TableThumb name={item.name} imageName={item.imageName} />
                        <div className="table-item-text">
                          <div className="table-item-name">{item.name}</div>
                          <div className="table-item-sub">
                            {!groupByCategory && (
                              <>
                                <span>{getDisplayCategoryLabel(item.category)}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className={`table-avail--${item.availability}`}>
                              {AVAILABILITY_LABEL[item.availability]}
                            </span>
                            {prog.isOwned && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="table-owned-tag">Owned</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="table-parts-cell">
                        {item.parts.map((part) => (
                          <TablePartPill
                            key={part.id}
                            part={part}
                            owned={state.ownedParts[part.id] ?? 0}
                            relics={relics}
                            showVaultedRelics={showVaultedRelics}
                            onCyclePart={onCyclePart}
                            onDecrementPart={onDecrementPart}
                          />
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="table-relics-cell">
                        {prog.isOwned ? (
                          <span className="table-no-relics">Owned · To level</span>
                        ) : (
                          <>
                            {missingRelics.slice(0, 4).map(({ relicRef, partDrops }) => (
                              <RelicChip
                                key={relicRef.relicId}
                                relicRef={relicRef}
                                relic={relics[relicRef.relicId]}
                                partDrops={partDrops}
                              />
                            ))}
                            {missingRelics.length > 4 && (
                              <span className="table-no-relics">+{missingRelics.length - 4}</span>
                            )}
                            {missingRelics.length === 0 && (
                              <span className="table-no-relics">
                                {prog.missingCount === 0
                                  ? 'Complete'
                                  : item.parts.some((p) => p.missionDrops.length > 0)
                                    ? 'Mission drops'
                                    : 'Vaulted only'}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="table-actions-cell">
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
                                  : 'Mark as Owned (hides from Need Parts)'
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
