import { getDisplayCategoryLabel, getItemProgress } from '../lib/filters';
import type { PrimeItem, RelicInfo } from '../types/catalog';
import type { TrackerState } from '../types/tracker';
import { RelicChip } from './RelicChip';
import './PrimeTable.css';

interface PrimeTableProps {
  items: PrimeItem[];
  relics: Record<string, RelicInfo>;
  state: TrackerState;
  showVaultedRelics: boolean;
  onTogglePart: (partId: string, required: number) => void;
  onCraftItem: (item: PrimeItem) => void;
  onToggleMastered: (item: PrimeItem) => void;
}

const AVAILABILITY_LABEL = {
  unvaulted: 'Farmable',
  resurgence: 'Resurgence',
  vaulted: 'Vaulted',
} as const;

export function PrimeTable({
  items,
  relics,
  state,
  showVaultedRelics,
  onTogglePart,
  onCraftItem,
  onToggleMastered,
}: PrimeTableProps) {
  return (
    <div className="prime-table-wrap">
      <table className="prime-table">
        <thead>
          <tr>
            <th>Prime Item</th>
            <th>Status</th>
            <th>Parts</th>
            <th>Active Relics (Missing)</th>
            <th>Progress</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const prog = getItemProgress(item, state);

            // Collect deduplicated relic refs for missing parts
            const seenRelics = new Set<string>();
            const missingRelics = [];
            for (const part of item.parts) {
              const owned = state.ownedParts[part.id] ?? 0;
              if (owned >= part.required) continue;
              for (const ref of part.relics) {
                if (seenRelics.has(ref.relicId)) continue;
                const status = relics[ref.relicId]?.status ?? 'vaulted';
                if (!showVaultedRelics && status === 'vaulted') continue;
                seenRelics.add(ref.relicId);
                missingRelics.push(ref);
              }
            }

            return (
              <tr
                key={item.id}
                className={[
                  prog.isReadyToBuild ? 'table-row--ready' : '',
                  prog.isMastered ? 'table-row--mastered' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <td>
                  <div className="table-item-name">{item.name}</div>
                  <div className="table-item-sub">
                    {getDisplayCategoryLabel(item.category)}
                    {item.masteryReq > 0 ? ` · MR ${item.masteryReq}` : ''}
                  </div>
                </td>
                <td>
                  <span className={`status-badge status-badge--${item.availability}`}>
                    {AVAILABILITY_LABEL[item.availability]}
                  </span>
                </td>
                <td>
                  <div className="table-parts-cell">
                    {item.parts.map((part) => {
                      const owned = state.ownedParts[part.id] ?? 0;
                      const isOwned = owned >= part.required;
                      const isPartial = owned > 0 && owned < part.required;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          className={[
                            'table-part-btn',
                            isOwned ? 'table-part-btn--owned' : '',
                            isPartial ? 'table-part-btn--partial' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          title={`${part.name}${part.rarity ? ` (${part.rarity})` : ''}`}
                          onClick={() => onTogglePart(part.id, part.required)}
                        >
                          {part.rarity && (
                            <span
                              className={`relic-dot relic-dot--${part.rarity}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{part.name}</span>
                          {part.required > 1 && (
                            <span className="table-part-count">
                              {Math.min(owned, part.required)}/{part.required}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td>
                  <div className="table-relics-cell">
                    {missingRelics.slice(0, 4).map((ref) => (
                      <RelicChip key={ref.relicId} relicRef={ref} relic={relics[ref.relicId]} />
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
                  </div>
                </td>
                <td className="table-progress-cell">
                  {prog.ownedRequired}/{prog.totalRequired}
                </td>
                <td>
                  <div className="table-actions-cell">
                    {prog.isReadyToBuild && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onCraftItem(item)}
                      >
                        Craft
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onToggleMastered(item)}
                    >
                      {prog.isMastered ? 'Unmaster' : 'Master'}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
