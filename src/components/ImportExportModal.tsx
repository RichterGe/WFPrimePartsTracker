import { useEffect, useRef, useState } from 'react';
import { exportTrackerJson, parseImportedState } from '../state/storage';
import type { Catalog } from '../types/catalog';
import type { TrackerState } from '../types/tracker';
import './ImportExportModal.css';

interface ImportExportModalProps {
  catalog: Catalog;
  state: TrackerState;
  onClose: () => void;
  onImportState: (nextState: TrackerState, label: string) => void;
  onResetState: () => void;
}

export function ImportExportModal({
  catalog,
  state,
  onClose,
  onImportState,
  onResetState,
}: ImportExportModalProps) {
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

  const preview = importText.trim() ? parseImportedState(importText, catalog) : null;

  function handleDownload() {
    const json = exportTrackerJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wf-prime-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
        setImportText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleApplyImport() {
    if (!preview || !preview.ok) return;
    onImportState(
      preview.state,
      preview.format === 'backup' ? 'Imported backup' : 'Imported missing-parts list',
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
          <h2 id="import-export-title">Import / Export Progress</h2>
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

            {preview && !preview.ok && (
              <div className="import-feedback import-feedback--error" role="alert">
                {preview.error}
              </div>
            )}

            {preview && preview.ok && (
              <div className="import-feedback import-feedback--ok">
                Ready to import ({preview.format === 'backup' ? 'full backup' : 'missing-parts list'}):{' '}
                <strong>{preview.summary.ownedPartEntries}</strong> tracked part entries,{' '}
                <strong>{preview.summary.completedItems}</strong> completed sets.
                {preview.summary.unmatchedItems.length > 0 && (
                  <>
                    <br />
                    Unmatched names: {preview.summary.unmatchedItems.join(', ')}
                  </>
                )}
              </div>
            )}

            <div className="modal-actions-row">
              <button
                type="button"
                id="apply-import-btn"
                className="btn btn-primary"
                disabled={!preview || !preview.ok}
                onClick={handleApplyImport}
              >
                Import &amp; Replace Progress
              </button>
            </div>
          </section>

          <section className="modal-section danger-zone">
            <h3>Reset Progress</h3>
            <p className="modal-desc">
              Clears all owned part counts and mastered marks in this browser. You can undo right
              afterward using the toast notification.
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
      </div>
    </div>
  );
}
