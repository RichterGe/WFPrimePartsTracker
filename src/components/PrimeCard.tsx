import { useState } from 'react';
import { getDisplayCategoryLabel, getItemProgress } from '../lib/filters';
import type { PrimeItem, PrimePart, RelicInfo } from '../types/catalog';
import type { TrackerState } from '../types/tracker';
import { RelicChip } from './RelicChip';
import './PrimeCard.css';

interface PrimeCardProps {
  item: PrimeItem;
  relics: Record<string, RelicInfo>;
  state: TrackerState;
  showVaultedRelics: boolean;
  isHighlighted?: boolean;
  onTogglePart: (partId: string, required: number) => void;
  onSetPartCount: (partId: string, count: number) => void;
  onCraftItem: (item: PrimeItem) => void;
  onToggleOwned: (item: PrimeItem) => void;
  onToggleMastered: (item: PrimeItem) => void;
  onJumpToItem: (itemId: string) => void;
}

const AVAILABILITY_LABEL = {
  unvaulted: 'Farmable',
  resurgence: 'Resurgence',
  vaulted: 'Vaulted',
} as const;

const MAX_DEFAULT_RELICS = 4;

function getInitials(name: string): string {
  return name
    .replace(/\bPrime\b/i, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

interface PartRowProps {
  part: PrimePart;
  ownedCount: number;
  relics: Record<string, RelicInfo>;
  showVaultedRelics: boolean;
  onTogglePart: (partId: string, required: number) => void;
  onSetPartCount: (partId: string, count: number) => void;
  onJumpToItem: (itemId: string) => void;
}

function PartRow({
  part,
  ownedCount,
  relics,
  showVaultedRelics,
  onTogglePart,
  onSetPartCount,
  onJumpToItem,
}: PartRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [showVaultedLocal, setShowVaultedLocal] = useState(false);

  const isOwned = ownedCount >= part.required;
  const isPartial = ownedCount > 0 && ownedCount < part.required;

  const activeRelics = part.relics.filter((r) => {
    const st = relics[r.relicId]?.status ?? 'vaulted';
    return st === 'unvaulted' || st === 'resurgence';
  });
  const vaultedRelics = part.relics.filter((r) => (relics[r.relicId]?.status ?? 'vaulted') === 'vaulted');

  const showVaulted = showVaultedRelics || showVaultedLocal;
  const candidateRelics = showVaulted ? part.relics : activeRelics;
  const visibleRelics = expanded ? candidateRelics : candidateRelics.slice(0, MAX_DEFAULT_RELICS);
  const hiddenCount = candidateRelics.length - visibleRelics.length;

  const showStepper = part.required > 1 || ownedCount > 1;

  return (
    <li className={`part-row${isOwned ? ' part-row--owned' : ''}`}>
      <div className="part-main">
        <button
          type="button"
          className={`part-check${isOwned ? ' part-check--owned' : isPartial ? ' part-check--partial' : ''}`}
          aria-pressed={isOwned}
          aria-label={`Mark ${part.name} as ${isOwned ? 'missing' : 'owned'}`}
          onClick={() => onTogglePart(part.id, part.required)}
        >
          {isOwned ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : isPartial ? (
            ownedCount
          ) : null}
        </button>

        <button
          type="button"
          className="part-label-btn"
          onClick={() => onTogglePart(part.id, part.required)}
        >
          <span className="part-name">{part.name}</span>
          {part.required > 1 && <span className="part-req-badge">×{part.required}</span>}
        </button>

        <div className="part-right-meta">
          {showStepper && (
            <div className="qty-stepper" aria-label={`Quantity for ${part.name}`}>
              <button
                type="button"
                className="qty-btn"
                aria-label={`Decrease ${part.name} count`}
                disabled={ownedCount <= 0}
                onClick={() => onSetPartCount(part.id, ownedCount - 1)}
              >
                −
              </button>
              <span className="qty-value">
                {ownedCount}/{part.required}
              </span>
              <button
                type="button"
                className="qty-btn"
                aria-label={`Increase ${part.name} count`}
                onClick={() => onSetPartCount(part.id, ownedCount + 1)}
              >
                +
              </button>
            </div>
          )}

          {part.rarity && (
            <span className={`rarity-label rarity-label--${part.rarity}`}>{part.rarity}</span>
          )}

          {part.ducats > 0 && (
            <span className="part-ducats" title={`${part.ducats} Ducats`}>
              {part.ducats}d
            </span>
          )}
        </div>
      </div>

      {/* Relic / mission / sub-weapon sources (shown for missing parts, or when searching/expanded) */}
      {!isOwned && (
        <div className="part-sources">
          {part.subItemId && (
            <button
              type="button"
              className="subitem-link"
              onClick={() => onJumpToItem(part.subItemId!)}
            >
              <span>Requires {part.required}× {part.name}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M7 17L17 7M17 7H9M17 7v8"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}

          {!part.subItemId && visibleRelics.map((ref) => (
            <RelicChip key={ref.relicId} relicRef={ref} relic={relics[ref.relicId]} />
          ))}

          {!part.subItemId && hiddenCount > 0 && (
            <button
              type="button"
              className="expand-relics-btn"
              onClick={() => setExpanded(true)}
            >
              +{hiddenCount} more
            </button>
          )}

          {!part.subItemId && expanded && candidateRelics.length > MAX_DEFAULT_RELICS && (
            <button
              type="button"
              className="expand-relics-btn"
              onClick={() => setExpanded(false)}
            >
              Show less
            </button>
          )}

          {!part.subItemId && !showVaulted && vaultedRelics.length > 0 && (
            <button
              type="button"
              className="expand-relics-btn"
              onClick={() => setShowVaultedLocal(true)}
            >
              {activeRelics.length === 0
                ? `${vaultedRelics.length} vaulted relic${vaultedRelics.length === 1 ? '' : 's'}`
                : `+${vaultedRelics.length} vaulted`}
            </button>
          )}

          {!part.subItemId && !showVaultedRelics && showVaultedLocal && (
            <button
              type="button"
              className="expand-relics-btn"
              onClick={() => setShowVaultedLocal(false)}
            >
              Hide vaulted
            </button>
          )}

          {!part.subItemId && part.relics.length === 0 && part.missionDrops.slice(0, 2).map((drop) => (
            <span key={drop.location} className="mission-drop-tag" title={drop.location}>
              <span>{drop.location}</span>
              <span>{drop.chance}%</span>
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

export function PrimeCard({
  item,
  relics,
  state,
  showVaultedRelics,
  isHighlighted = false,
  onTogglePart,
  onSetPartCount,
  onCraftItem,
  onToggleOwned,
  onToggleMastered,
  onJumpToItem,
}: PrimeCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const progress = getItemProgress(item, state);
  const pct = Math.round(progress.completionRatio * 100);
  const totalDucats = item.parts.reduce((sum, p) => sum + p.ducats * p.required, 0);

  return (
    <article
      id={`prime-card-${encodeURIComponent(item.id)}`}
      className={[
        'prime-card',
        progress.isReadyToBuild ? 'prime-card--ready' : '',
        progress.isOwned ? 'prime-card--owned' : '',
        progress.isMastered ? 'prime-card--mastered' : '',
        isHighlighted ? 'highlight-flash' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="prime-card-header">
        <div className="prime-thumb">
          {item.imageName && !imgFailed ? (
            <img
              src={`https://cdn.warframestat.us/img/${item.imageName}`}
              alt={item.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span className="prime-thumb-fallback" aria-hidden="true">
              {getInitials(item.name)}
            </span>
          )}
        </div>

        <div className="prime-title-col">
          <div className="prime-name-row">
            <h2 className="prime-name" title={item.name}>
              {item.name}
            </h2>
            <span
              className={`prime-progress-num${progress.isReadyToBuild ? ' prime-progress-num--ready' : ''}`}
            >
              {progress.ownedRequired}/{progress.totalRequired}
            </span>
          </div>

          <div className="prime-meta-row">
            <span>{getDisplayCategoryLabel(item.category)}</span>
            {item.masteryReq > 0 && <span className="prime-mr">MR {item.masteryReq}</span>}
            <span className={`status-badge status-badge--${item.availability}`}>
              {AVAILABILITY_LABEL[item.availability]}
            </span>
            {progress.isReadyToBuild && (
              <span className="status-badge status-badge--ready">Ready</span>
            )}
            {progress.isOwned && (
              <span className="status-badge status-badge--owned">Owned</span>
            )}
          </div>
        </div>
      </div>

      <div className="prime-progress-track" aria-hidden="true">
        <div
          className={`prime-progress-fill${progress.isMastered ? ' prime-progress-fill--done' : ''}`}
          style={{ width: `${progress.isMastered || progress.isOwned ? 100 : pct}%` }}
        />
      </div>

      <ul className="part-list">
        {item.parts.map((part) => (
          <PartRow
            key={part.id}
            part={part}
            ownedCount={state.ownedParts[part.id] ?? 0}
            relics={relics}
            showVaultedRelics={showVaultedRelics}
            onTogglePart={onTogglePart}
            onSetPartCount={onSetPartCount}
            onJumpToItem={onJumpToItem}
          />
        ))}
      </ul>

      <div className="prime-card-footer">
        <span className="footer-left-hint">
          {progress.isMastered
            ? 'Mastered'
            : progress.isOwned
              ? 'Owned · To level'
              : progress.isReadyToBuild
                ? 'All parts collected'
                : totalDucats > 0
                  ? `${totalDucats}d set value`
                  : 'Mission drop'}
        </span>

        <div className="footer-actions">
          {!progress.isMastered &&
            (progress.isReadyToBuild ? (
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
                className={`btn btn-sm${progress.isOwned ? ' btn-owned-active' : ''}`}
                aria-pressed={progress.isOwned}
                onClick={() => onToggleOwned(item)}
              >
                {progress.isOwned ? 'Owned' : 'Own'}
              </button>
            ))}
          <button
            type="button"
            className={`btn btn-sm${progress.isOwned ? ' btn-primary' : ''}`}
            aria-pressed={progress.isMastered}
            onClick={() => onToggleMastered(item)}
          >
            {progress.isMastered ? 'Unmaster' : 'Master'}
          </button>
        </div>
      </div>
    </article>
  );
}
