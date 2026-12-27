import { useEffect, useRef, useState } from 'react';
import {
  ACCOUNT_ID_RE,
  buildProfileUrl,
  isProfileJson,
  parseProfileImport,
  PROFILE_PLATFORMS,
} from '../lib/profileImport';
import { exportTrackerJson, parseImportedState } from '../state/storage';
import type { Catalog } from '../types/catalog';
import type { EquipmentCatalog } from '../types/equipment';
import type { TrackerState, WarframePlatform } from '../types/tracker';
import './ImportExportModal.css';

interface ImportExportModalProps {
  catalog: Catalog;
  equipmentCatalog: EquipmentCatalog | null;
  equipmentLoading: boolean;
  state: TrackerState;
  onClose: () => void;
  onImportState: (nextState: TrackerState, label: string) => void;
  onSaveProfilePrefs: (prefs: { warframeAccountId?: string; warframePlatform?: WarframePlatform }) => void;
  onResetState: () => void;
}

type ModalTab = 'profile' | 'backup';

export function ImportExportModal({
  catalog,
  equipmentCatalog,
  equipmentLoading,
  state,
  onClose,
  onImportState,
  onSaveProfilePrefs,
  onResetState,
}: ImportExportModalProps) {
  const [modalTab, setModalTab] = useState<ModalTab>('profile');

  // Profile Sync state
  const [platform, setPlatform] = useState<WarframePlatform>(
    state.preferences.warframePlatform ?? 'pc',
  );
  const [accountId, setAccountId] = useState(state.preferences.warframeAccountId ?? '');
  const [profileText, setProfileText] = useState('');
  const [requireRank40, setRequireRank40] = useState(true);

  // Backup / Sheet JSON state
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const trimmedId = accountId.trim();
  const idValid = ACCOUNT_ID_RE.test(trimmedId);
  const profileUrl = idValid ? buildProfileUrl(platform, trimmedId) : null;

  const profilePreview = profileText.trim()
    ? parseProfileImport(profileText, catalog, equipmentCatalog, state, { requireRank40 })
    : null;

  const backupIsActuallyProfile = importText.trim() ? isProfileJson(importText) : false;
  const backupPreview =
    importText.trim() && !backupIsActuallyProfile ? parseImportedState(importText, catalog) : null;

  function handlePlatformChange(nextPlatform: WarframePlatform) {
    setPlatform(nextPlatform);
    onSaveProfilePrefs({
      warframePlatform: nextPlatform,
      warframeAccountId: trimmedId || undefined,
    });
  }

  function handleAccountIdChange(value: string) {
    setAccountId(value);
    const clean = value.trim();
    if (clean === '' || ACCOUNT_ID_RE.test(clean)) {
      onSaveProfilePrefs({
        warframePlatform: platform,
        warframeAccountId: clean || undefined,
      });
    }
  }

  function handleApplyProfileImport() {
    if (!profilePreview || !profilePreview.ok) return;
    const totalNew =
      profilePreview.summary.newlyMasteredPrimes + profilePreview.summary.newlyMasteredEquipment;
    onImportState(
      profilePreview.state,
      totalNew > 0
        ? `Merged ${totalNew} mastered item${totalNew === 1 ? '' : 's'} from profile`
        : 'Profile already up to date',
    );
    onClose();
  }

  function handleDownload() {
    const json = exportTrackerJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wf-parts-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(exportTrackerJson(state));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some contexts; download remains available.
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (isProfileJson(reader.result)) {
          setProfileText(reader.result);
          setModalTab('profile');
        } else {
          setImportText(reader.result);
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleApplyBackupImport() {
    if (!backupPreview || !backupPreview.ok) return;
    onImportState(
      backupPreview.state,
      backupPreview.format === 'backup' ? 'Imported backup' : 'Imported missing-parts list',
    );
    onClose();
  }

  function handleConfirmReset() {
    onResetState();
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-export-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="import-export-title">Import / Export</h2>
          <button
            type="button"
            className="modal-close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M18 6L6 18M6 6l12 12"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="Import and export options">
          <button
            type="button"
            id="modal-tab-profile"
            role="tab"
            className="modal-tab"
            aria-selected={modalTab === 'profile'}
            onClick={() => setModalTab('profile')}
          >
            Profile Sync
          </button>
          <button
            type="button"
            id="modal-tab-backup"
            role="tab"
            className="modal-tab"
            aria-selected={modalTab === 'backup'}
            onClick={() => setModalTab('backup')}
          >
            Backup / Sheet JSON
          </button>
        </div>

        {modalTab === 'profile' ? (
          <div className="modal-body">
            <section className="modal-section">
              <h3 className="modal-step-title">
                <span className="modal-step-num" aria-hidden="true">1</span>
                <span>Enter your Warframe Account ID</span>
              </h3>
              <div className="profile-id-row">
                <select
                  id="profile-platform-select"
                  className="profile-platform-select"
                  aria-label="Warframe platform"
                  value={platform}
                  onChange={(e) => handlePlatformChange(e.target.value as WarframePlatform)}
                >
                  {PROFILE_PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <input
                  id="profile-account-id"
                  type="text"
                  className="profile-id-input"
                  value={accountId}
                  onChange={(e) => handleAccountIdChange(e.target.value)}
                  placeholder="24-char hex ID (e.g. 505875fb1a4d80894a000000)"
                  aria-label="Warframe Account ID"
                  spellCheck={false}
                />
              </div>
              {trimmedId.length > 0 && !idValid && (
                <div className="import-feedback import-feedback--warn">
                  Account ID should be a 24-character hex string (0–9, a–f).
                </div>
              )}
              <details className="profile-help">
                <summary>How to find your Account ID</summary>
                <ol>
                  <li>
                    <strong>PC (EE.log — easiest):</strong> Open{' '}
                    <code>%LOCALAPPDATA%\Warframe\EE.log</code> (Windows) or{' '}
                    <code>
                      ~/.local/share/Steam/steamapps/compatdata/230410/pfx/drive_c/users/steamuser/AppData/Local/Warframe/EE.log
                    </code>{' '}
                    (Linux Steam; prefix with <code>~/.var/app/com.valvesoftware.Steam/</code> for
                    Flatpak). Search for <code>Logged in &lt;YourName&gt;</code> and copy the
                    24-char hex ID in parentheses right after.
                  </li>
                  <li>
                    <strong>Any platform (browser cookie):</strong> Sign in at{' '}
                    <a href="https://www.warframe.com/" target="_blank" rel="noreferrer">
                      warframe.com
                    </a>
                    , open DevTools (<code>F12</code>) → <strong>Application → Cookies</strong>{' '}
                    (Chrome/Edge) or <strong>Storage → Cookies</strong> (Firefox) →{' '}
                    <code>https://www.warframe.com</code>, and copy the <code>gid</code> value.
                    (Don&apos;t share your cookies publicly.)
                  </li>
                </ol>
              </details>
            </section>

            <section className="modal-section">
              <h3 className="modal-step-title">
                <span className="modal-step-num" aria-hidden="true">2</span>
                <span>Open your public profile JSON</span>
              </h3>
              <p className="modal-desc">
                Opens in your own browser tab (avoiding CORS and rate limits). Press{' '}
                <code>Ctrl+A</code> → <code>Ctrl+C</code> to copy the whole page.
              </p>
              <div className="modal-actions-row">
                {profileUrl ? (
                  <a
                    id="open-profile-url-btn"
                    className="btn btn-primary"
                    href={profileUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open Profile JSON ↗
                  </a>
                ) : (
                  <button type="button" className="btn btn-primary" disabled>
                    Open Profile JSON ↗
                  </button>
                )}
              </div>
            </section>

            <section className="modal-section">
              <h3 className="modal-step-title">
                <span className="modal-step-num" aria-hidden="true">3</span>
                <span>Paste JSON &amp; merge mastered items</span>
              </h3>

              <textarea
                id="profile-json-textarea"
                className="import-textarea"
                value={profileText}
                onChange={(e) => setProfileText(e.target.value)}
                placeholder='{"Results": [{"LoadOutInventory": {"XPInfo": [...]}}]}'
                aria-label="Warframe profile JSON to import"
                spellCheck={false}
              />

              <label className="profile-checkbox-row" htmlFor="profile-require-r40">
                <input
                  id="profile-require-r40"
                  type="checkbox"
                  checked={requireRank40}
                  onChange={(e) => setRequireRank40(e.target.checked)}
                />
                <span>Require Rank 40 for Kuva / Tenet / Coda / Paracesis / Necramechs</span>
              </label>

              {equipmentLoading && (
                <div className="import-feedback import-feedback--warn">
                  Loading non-Prime equipment catalog so both tabs can be matched…
                </div>
              )}

              {profilePreview && !profilePreview.ok && (
                <div className="import-feedback import-feedback--error" role="alert">
                  {profilePreview.error}
                </div>
              )}

              {profilePreview && profilePreview.ok && (
                <div className="import-feedback import-feedback--ok">
                  {profilePreview.summary.displayName && (
                    <>
                      <strong>{profilePreview.summary.displayName}</strong>
                      {profilePreview.summary.masteryRank != null
                        ? ` · MR ${profilePreview.summary.masteryRank}`
                        : ''}
                      <br />
                    </>
                  )}
                  Matched <strong>{profilePreview.summary.matchedPrimes}</strong> Primes (
                  <strong>+{profilePreview.summary.newlyMasteredPrimes}</strong> new) and{' '}
                  <strong>{profilePreview.summary.matchedEquipment}</strong> Equipment (
                  <strong>+{profilePreview.summary.newlyMasteredEquipment}</strong> new).
                  {profilePreview.summary.inProgressCount > 0 && (
                    <>
                      <br />
                      {profilePreview.summary.inProgressCount} item
                      {profilePreview.summary.inProgressCount === 1 ? '' : 's'} still below{' '}
                      {requireRank40 ? 'max rank (incl. Rank 40)' : 'Rank 30'}.
                    </>
                  )}
                </div>
              )}

              <div className="modal-actions-row">
                <button
                  type="button"
                  id="apply-profile-import-btn"
                  className="btn btn-primary"
                  disabled={!profilePreview || !profilePreview.ok || equipmentLoading}
                  onClick={handleApplyProfileImport}
                >
                  Merge Mastered Items
                </button>
              </div>
              <p className="profile-privacy-note">
                Keeps your owned part counts, manual overrides, and ★ tracked items. Parsed 100%
                locally in your browser — raw profile JSON is never saved or sent anywhere.
              </p>
            </section>
          </div>
        ) : (
          <div className="modal-body">
            <section className="modal-section">
              <h3>Export Local Backup</h3>
              <p className="modal-desc">
                Your checklist is stored locally in this browser. Download or copy a JSON backup to
                move progress to another browser or device.
              </p>
              <div className="modal-actions-row">
                <button type="button" className="btn btn-primary" onClick={handleDownload}>
                  Download JSON Backup
                </button>
                <button type="button" className="btn" onClick={handleCopy}>
                  {copied ? 'Copied!' : 'Copy to Clipboard'}
                </button>
              </div>
            </section>

            <section className="modal-section">
              <h3>Import Backup or Missing-Parts List</h3>
              <p className="modal-desc">
                Paste or upload a tracker backup JSON, or a simple sheet-migration object like{' '}
                <code>{'{"missingParts": {"Baruuk Prime": ["Blueprint", "Systems"]}}'}</code>.
              </p>
              <div className="modal-actions-row">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose JSON File…
                </button>
              </div>
              <textarea
                id="import-json-textarea"
                className="import-textarea"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"version": 1, "ownedParts": {}, "completedItems": {}}'
                aria-label="JSON backup content to import"
                spellCheck={false}
              />

              {backupIsActuallyProfile && (
                <div className="import-feedback import-feedback--warn">
                  This looks like a Warframe Profile JSON!{' '}
                  <button
                    type="button"
                    className="results-clear-btn"
                    onClick={() => {
                      setProfileText(importText);
                      setImportText('');
                      setModalTab('profile');
                    }}
                  >
                    Switch to Profile Sync →
                  </button>
                </div>
              )}

              {backupPreview && !backupPreview.ok && (
                <div className="import-feedback import-feedback--error" role="alert">
                  {backupPreview.error}
                </div>
              )}

              {backupPreview && backupPreview.ok && (
                <div className="import-feedback import-feedback--ok">
                  Ready to import ({backupPreview.format === 'backup' ? 'full backup' : 'missing-parts list'}):{' '}
                  <strong>{backupPreview.summary.ownedPartEntries}</strong> tracked part entries,{' '}
                  <strong>{backupPreview.summary.completedItems}</strong> completed sets.
                  {backupPreview.summary.unmatchedItems.length > 0 && (
                    <>
                      <br />
                      Unmatched names: {backupPreview.summary.unmatchedItems.join(', ')}
                    </>
                  )}
                </div>
              )}

              <div className="modal-actions-row">
                <button
                  type="button"
                  id="apply-import-btn"
                  className="btn btn-primary"
                  disabled={!backupPreview || !backupPreview.ok}
                  onClick={handleApplyBackupImport}
                >
                  Import &amp; Replace Progress
                </button>
              </div>
            </section>

            <section className="modal-section danger-zone">
              <h3>Reset Progress</h3>
              <p className="modal-desc">
                Clears all owned part counts, mastered marks, and ★ tracked items in this browser.
                You can undo right afterward using the toast notification.
              </p>
              <div className="modal-actions-row">
                {!confirmReset ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setConfirmReset(true)}
                  >
                    Reset All Progress…
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={handleConfirmReset}
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
