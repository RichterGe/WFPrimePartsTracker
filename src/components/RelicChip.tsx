import { useEffect, useRef, useState } from 'react';
import type { PartRelicRef, Rarity, RelicInfo } from '../types/catalog';
import { FloatingPopover } from './FloatingPopover';
import './RelicChip.css';

export interface RelicPartDropInfo {
  partName: string;
  rarity: Rarity;
  intactChance: number;
  radiantChance: number;
}

interface RelicChipProps {
  relicRef: PartRelicRef;
  relic?: RelicInfo;
  partDrops?: RelicPartDropInfo[];
}

const STATUS_LABEL: Record<string, string> = {
  unvaulted: 'Farmable',
  resurgence: 'Varzia',
  vaulted: 'Vaulted',
};

export function RelicChip({ relicRef, relic, partDrops }: RelicChipProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const status = relic?.status ?? 'vaulted';
  const open = hovered || pinned;

  useEffect(() => {
    if (!pinned) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setPinned(false);
        setHovered(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [pinned]);

  const statusTag = status === 'resurgence' ? 'R' : status === 'vaulted' ? 'V' : null;
  const topFarms = relic?.farmLocations.slice(0, 3) ?? [];

  return (
    <span
      ref={wrapRef}
      className="relic-chip-wrap"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        className={`relic-chip relic-chip--${status}`}
        aria-expanded={open}
        aria-pressed={pinned}
        aria-label={`${relicRef.relicId}, ${relicRef.rarity}, ${STATUS_LABEL[status]}`}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => {
            if (prev) setHovered(false);
            return !prev;
          });
        }}
      >
        <span className={`relic-dot relic-dot--${relicRef.rarity}`} aria-hidden="true" />
        <span>{relicRef.relicId}</span>
        {statusTag && (
          <span className="relic-chip-tag" title={STATUS_LABEL[status]}>
            {statusTag}
          </span>
        )}
      </button>

      <FloatingPopover
        anchorRef={wrapRef}
        popoverRef={popoverRef}
        open={open}
        interactive
        className="relic-popover"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div className="relic-popover-head">
          <span className="relic-popover-title">{relicRef.relicId}</span>
          <span className={`status-badge status-badge--${status}`}>{STATUS_LABEL[status]}</span>
        </div>

        {partDrops && partDrops.length > 0 ? (
          <ul className="relic-popover-parts">
            {partDrops.map((drop) => (
              <li key={drop.partName} className="relic-popover-part-item">
                <span className="relic-popover-part-name">
                  <span className={`relic-dot relic-dot--${drop.rarity}`} aria-hidden="true" />
                  <span>{drop.partName}</span>
                </span>
                <span className="relic-popover-chances">
                  <span className={`relic-popover-rarity relic-popover-rarity--${drop.rarity}`}>
                    {drop.rarity}
                  </span>{' '}
                  · {drop.intactChance}% / {drop.radiantChance}%
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="relic-popover-row">
            <span className={`relic-popover-rarity relic-popover-rarity--${relicRef.rarity}`}>
              {relicRef.rarity}
            </span>
            <span className="relic-popover-chances">
              Intact {relicRef.intactChance}% · Rad {relicRef.radiantChance}%
            </span>
          </div>
        )}

        {status === 'unvaulted' && topFarms.length > 0 && (
          <div className="relic-popover-farms">
            <div className="relic-popover-farms-title">Top Relic Drop Nodes</div>
            <ul className="relic-popover-farm-list">
              {topFarms.map((farm) => (
                <li key={farm.location} className="relic-popover-farm-item">
                  <span title={farm.location}>{farm.location}</span>
                  <span>{farm.chance}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {status === 'resurgence' && (
          <p className="relic-popover-note">
            Currently sold by Varzia in Maroo&apos;s Bazaar for 1 Aya (Prime Resurgence).
          </p>
        )}

        {status === 'vaulted' && (
          <p className="relic-popover-note">
            Vaulted relic — does not drop in missions right now, but still openable if you own copies.
          </p>
        )}
      </FloatingPopover>
    </span>
  );
}
