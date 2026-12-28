import React, { useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { RotateCcw, Search, X } from 'lucide-react';
import {
  PREFERENCE_CATEGORIES,
  PreferenceCategoryId,
  StudioPreferences,
  createDefaultStudioPreferences,
  saveStudioPreferences,
} from '../engine/preferencesSchema';
import { DocumentUnits } from '../engine/vmpack.types';

export interface PreferencesDialogProps {
  open: boolean;
  value: StudioPreferences;
  onApply: (next: StudioPreferences) => void;
  onClose: () => void;
}

/**
 * Illustrator-style Preferences Dialog:
 * Left Category Navigation Rail + Right Searchable Settings Pane + Apply / Cancel / Restore Defaults.
 */
export const PreferencesDialog: React.FC<PreferencesDialogProps> = ({
  open,
  value,
  onApply,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);
  const [draft, setDraft] = useState<StudioPreferences>(value);
  const [activeCat, setActiveCat] = useState<PreferenceCategoryId>('general');
  const [search, setSearch] = useState('');

  React.useEffect(() => {
    if (open) {
      setDraft(structuredClone(value));
      setSearch('');
    }
  }, [open, value]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PREFERENCE_CATEGORIES;
    return PREFERENCE_CATEGORIES.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  }, [search]);

  if (!open) return null;

  const selectedCat = filteredCategories.some((c) => c.id === activeCat)
    ? activeCat
    : filteredCategories[0]?.id ?? 'general';

  const handleRestoreDefaults = () => {
    setDraft(createDefaultStudioPreferences());
  };

  const handleApply = () => {
    saveStudioPreferences(draft);
    onApply(draft);
    onClose();
  };

  const rowClass = 'flex items-center justify-between gap-4 py-2 border-b border-white/5 text-xs';
  const inputClass =
    'rounded border border-white/10 bg-neutral-800 px-2 py-1 text-xs text-neutral-100 focus:border-sky-500 focus:outline-none';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preferences"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div ref={dialogRef} className="flex h-[520px] w-full max-w-[740px] flex-col overflow-hidden rounded-xl border border-white/10 bg-neutral-900 text-neutral-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <h2 className="text-sm font-semibold tracking-tight">Preferences</h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search settings..."
                className="w-48 rounded-md border border-white/10 bg-neutral-800 py-1 pl-7 pr-2 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Rail + Right Settings Pane */}
        <div className="flex min-h-0 flex-1">
          <nav className="w-48 shrink-0 overflow-y-auto border-r border-white/10 bg-neutral-950/60 p-2">
            {filteredCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className={`mb-0.5 w-full rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  selectedCat === cat.id
                    ? 'bg-sky-600/25 text-sky-300'
                    : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto p-5">
            {selectedCat === 'general' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  General
                </h3>
                <div className={rowClass}>
                  <span>UI Brightness</span>
                  <select
                    value={draft.general.uiBrightness}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        general: { ...d.general, uiBrightness: e.target.value as 'dark' | 'light' | 'auto' },
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                    <option value="auto">Auto</option>
                  </select>
                </div>
                <label className={rowClass}>
                  <span>Show Tooltips</span>
                  <input
                    type="checkbox"
                    checked={draft.general.showTooltips}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, general: { ...d.general, showTooltips: e.target.checked } }))
                    }
                  />
                </label>
                <label className={rowClass}>
                  <span>Compact Touch HUD (Android)</span>
                  <input
                    type="checkbox"
                    checked={draft.general.compactTouchHud}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, general: { ...d.general, compactTouchHud: e.target.checked } }))
                    }
                  />
                </label>
                <div className={rowClass}>
                  <span>Warning Dialogs</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        general: { ...d.general, warningsResetAt: new Date().toISOString() },
                      }))
                    }
                    className="rounded border border-white/10 bg-neutral-800 px-2.5 py-1 text-[11px] hover:bg-neutral-700"
                  >
                    Reset Warnings
                  </button>
                </div>
              </div>
            )}

            {selectedCat === 'selection' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Selection &amp; Anchor
                </h3>
                <div className={rowClass}>
                  <span>Marquee Selection Mode</span>
                  <select
                    value={draft.selection.marqueeMode}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        selection: { ...d.selection, marqueeMode: e.target.value as 'intersect' | 'contain' },
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="intersect">Intersect</option>
                    <option value="contain">Contain</option>
                  </select>
                </div>
                <div className={rowClass}>
                  <span>Selection Tolerance (px)</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={draft.selection.tolerancePx}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        selection: { ...d.selection, tolerancePx: Number(e.target.value) || 6 },
                      }))
                    }
                    className={`${inputClass} w-20`}
                  />
                </div>
                <div className={rowClass}>
                  <span>Touch Hit Radius (px)</span>
                  <input
                    type="number"
                    min={6}
                    max={40}
                    value={draft.selection.touchHitRadiusPx}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        selection: { ...d.selection, touchHitRadiusPx: Number(e.target.value) || 14 },
                      }))
                    }
                    className={`${inputClass} w-20`}
                  />
                </div>
                <label className={rowClass}>
                  <span>Show Live Corner Widgets</span>
                  <input
                    type="checkbox"
                    checked={draft.selection.showLiveCorners}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, selection: { ...d.selection, showLiveCorners: e.target.checked } }))
                    }
                  />
                </label>
              </div>
            )}

            {selectedCat === 'type' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Type
                </h3>
                <div className={rowClass}>
                  <span>Default Font Family</span>
                  <input
                    type="text"
                    value={draft.type.defaultFontFamily}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, type: { ...d.type, defaultFontFamily: e.target.value } }))
                    }
                    className={`${inputClass} w-40`}
                  />
                </div>
                <label className={rowClass}>
                  <span>Missing Font Warning</span>
                  <input
                    type="checkbox"
                    checked={draft.type.missingFontWarning}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, type: { ...d.type, missingFontWarning: e.target.checked } }))
                    }
                  />
                </label>
                <label className={rowClass}>
                  <span>Use Smart Quotes</span>
                  <input
                    type="checkbox"
                    checked={draft.type.smartQuotes}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, type: { ...d.type, smartQuotes: e.target.checked } }))
                    }
                  />
                </label>
                <div className={rowClass}>
                  <span>Embedded Font Cache Limit (MB)</span>
                  <input
                    type="number"
                    min={8}
                    max={512}
                    value={draft.type.embeddedFontCacheMb}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        type: { ...d.type, embeddedFontCacheMb: Number(e.target.value) || 48 },
                      }))
                    }
                    className={`${inputClass} w-20`}
                  />
                </div>
              </div>
            )}

            {selectedCat === 'units' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Units &amp; Guides
                </h3>
                <div className={rowClass}>
                  <span>Ruler Units</span>
                  <select
                    value={draft.units.rulerUnits}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        units: { ...d.units, rulerUnits: e.target.value as DocumentUnits },
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="px">Pixels (px)</option>
                    <option value="mm">Millimeters (mm)</option>
                    <option value="cm">Centimeters (cm)</option>
                    <option value="pt">Points (pt)</option>
                  </select>
                </div>
                <div className={rowClass}>
                  <span>Grid Spacing</span>
                  <input
                    type="number"
                    min={2}
                    max={500}
                    value={draft.units.gridSpacing}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, units: { ...d.units, gridSpacing: Number(e.target.value) || 20 } }))
                    }
                    className={`${inputClass} w-20`}
                  />
                </div>
                <label className={rowClass}>
                  <span>Smart Guides</span>
                  <input
                    type="checkbox"
                    checked={draft.units.smartGuides}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, units: { ...d.units, smartGuides: e.target.checked } }))
                    }
                  />
                </label>
              </div>
            )}

            {selectedCat === 'performance' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Performance &amp; GPU
                </h3>
                <div className={rowClass}>
                  <span>Preview Engine</span>
                  <select
                    value={draft.performance.previewEngine}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        performance: { ...d.performance, previewEngine: e.target.value as 'gpu' | 'cpu' },
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="gpu">GPU Accelerated</option>
                    <option value="cpu">CPU Software</option>
                  </select>
                </div>
                <label className={rowClass}>
                  <span>Spatial Index Cache</span>
                  <input
                    type="checkbox"
                    checked={draft.performance.spatialIndexCache}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        performance: { ...d.performance, spatialIndexCache: e.target.checked },
                      }))
                    }
                  />
                </label>
                <div className={rowClass}>
                  <span>Max Undo Steps</span>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={draft.performance.maxUndoSteps}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        performance: { ...d.performance, maxUndoSteps: Number(e.target.value) || 120 },
                      }))
                    }
                    className={`${inputClass} w-20`}
                  />
                </div>
                <div className={rowClass}>
                  <span>Android Raster RAM Cap (MB)</span>
                  <input
                    type="number"
                    min={64}
                    max={4096}
                    value={draft.performance.androidRasterRamCapMb}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        performance: { ...d.performance, androidRasterRamCapMb: Number(e.target.value) || 256 },
                      }))
                    }
                    className={`${inputClass} w-24`}
                  />
                </div>
              </div>
            )}

            {selectedCat === 'fileRecovery' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  File Handling &amp; Recovery
                </h3>
                <div className={rowClass}>
                  <span>Auto-Save Interval (sec)</span>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    value={draft.fileRecovery.autoSaveIntervalSec}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        fileRecovery: { ...d.fileRecovery, autoSaveIntervalSec: Number(e.target.value) || 60 },
                      }))
                    }
                    className={`${inputClass} w-20`}
                  />
                </div>
                <div className={rowClass}>
                  <span>Command Debounce (ms)</span>
                  <input
                    type="number"
                    min={500}
                    max={15000}
                    value={draft.fileRecovery.autoSaveDebounceMs}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        fileRecovery: { ...d.fileRecovery, autoSaveDebounceMs: Number(e.target.value) || 2000 },
                      }))
                    }
                    className={`${inputClass} w-24`}
                  />
                </div>
                <label className={rowClass}>
                  <span>Atomic Save (.tmp + checksum + rename)</span>
                  <input
                    type="checkbox"
                    checked={draft.fileRecovery.atomicSave}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        fileRecovery: { ...d.fileRecovery, atomicSave: e.target.checked },
                      }))
                    }
                  />
                </label>
                <label className={rowClass}>
                  <span>Keep Backup Copies (.bak)</span>
                  <input
                    type="checkbox"
                    checked={draft.fileRecovery.keepBackupCopies}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        fileRecovery: { ...d.fileRecovery, keepBackupCopies: e.target.checked },
                      }))
                    }
                  />
                </label>
              </div>
            )}

            {selectedCat === 'touchStylus' && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Touch &amp; Stylus
                </h3>
                <label className={rowClass}>
                  <span>Stylus Palm Rejection</span>
                  <input
                    type="checkbox"
                    checked={draft.touchStylus.palmRejection}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        touchStylus: { ...d.touchStylus, palmRejection: e.target.checked },
                      }))
                    }
                  />
                </label>
                <label className={rowClass}>
                  <span>2-Finger Tap Undo</span>
                  <input
                    type="checkbox"
                    checked={draft.touchStylus.twoFingerTapUndo}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        touchStylus: { ...d.touchStylus, twoFingerTapUndo: e.target.checked },
                      }))
                    }
                  />
                </label>
                <label className={rowClass}>
                  <span>3-Finger Tap Redo</span>
                  <input
                    type="checkbox"
                    checked={draft.touchStylus.threeFingerTapRedo}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        touchStylus: { ...d.touchStylus, threeFingerTapRedo: e.target.checked },
                      }))
                    }
                  />
                </label>
                <div className={rowClass}>
                  <span>Barrel Button Action</span>
                  <select
                    value={draft.touchStylus.barrelButtonAction}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        touchStylus: {
                          ...d.touchStylus,
                          barrelButtonAction: e.target.value as 'eyedropper' | 'pan' | 'zoom',
                        },
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="eyedropper">Eyedropper</option>
                    <option value="pan">Temporary Pan</option>
                    <option value="zoom">Temporary Zoom</option>
                  </select>
                </div>
                <label className={rowClass}>
                  <span>Enable Pen Digitizer</span>
                  <input
                    type="checkbox"
                    checked={draft.touchStylus.penDigitizerEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        touchStylus: { ...d.touchStylus, penDigitizerEnabled: e.target.checked },
                      }))
                    }
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-neutral-950/60 px-4 py-2.5">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-1.5 text-xs text-neutral-300 hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-neutral-200 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="rounded-md bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
