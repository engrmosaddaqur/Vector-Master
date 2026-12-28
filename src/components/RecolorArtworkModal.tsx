import React, { useMemo, useRef, useState } from 'react';
import { Palette, RotateCcw, X } from 'lucide-react';
import {
  applyColorMapToDoc,
  buildHueRotatedColorMap,
  extractColorsFromTargets,
} from '../engine/recolorEngine';
import { VectorDocument } from '../engine/types';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface RecolorArtworkModalProps {
  open: boolean;
  onClose: () => void;
  doc: VectorDocument;
  selectedIds: string[];
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onStatus?: (msg: string) => void;
}

export const RecolorArtworkModal: React.FC<RecolorArtworkModalProps> = ({
  open,
  onClose,
  doc,
  selectedIds,
  onCommitDoc,
  onStatus,
}) => {
  const [scope, setScope] = useState<'selection' | 'document'>(selectedIds.length > 0 ? 'selection' : 'document');
  const [hueShift, setHueShift] = useState(0);
  const [satDelta, setSatDelta] = useState(0);
  const [lightDelta, setLightDelta] = useState(0);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const wheelRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open, onClose);

  const effectiveTargetIds = useMemo(
    () => (scope === 'selection' && selectedIds.length > 0 ? selectedIds : undefined),
    [scope, selectedIds]
  );

  const extractedColors = useMemo(
    () => extractColorsFromTargets(doc, effectiveTargetIds),
    [doc, effectiveTargetIds]
  );

  const computedMap = useMemo(() => {
    const base = buildHueRotatedColorMap(
      extractedColors.map((c) => c.hex),
      hueShift,
      satDelta,
      lightDelta
    );
    return { ...base, ...overrides };
  }, [extractedColors, hueShift, satDelta, lightDelta, overrides]);

  if (!open) return null;

  const updateHueFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 4) return;
    const deg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);
    setHueShift(deg > 180 ? deg - 360 : deg);
  };

  const resetAll = () => {
    setHueShift(0);
    setSatDelta(0);
    setLightDelta(0);
    setOverrides({});
  };

  const handleApply = () => {
    onCommitDoc((draft) => {
      applyColorMapToDoc(draft, computedMap, effectiveTargetIds);
    }, 'Recolor Artwork');
    onStatus?.(`Recolored ${extractedColors.length} palette color(s)`);
    onClose();
  };

  const rad = ((hueShift - 90) * Math.PI) / 180;
  const knobX = 72 + Math.cos(rad) * 52;
  const knobY = 72 + Math.sin(rad) * 52;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recolor Artwork"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div ref={dialogRef} className="w-full max-w-xl rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm text-[var(--vm-text-primary)]">
            <Palette className="w-4 h-4 text-sky-400" />
            <span>Recolor Artwork</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Recolor Artwork"
            className="p-1 rounded hover:bg-[var(--vm-bg-app)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex rounded bg-[var(--vm-bg-elevated)] p-0.5 border border-[var(--vm-border)]">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setScope('selection')}
                className={`px-2.5 py-1 rounded text-[11px] disabled:opacity-40 ${
                  scope === 'selection' && selectedIds.length > 0
                    ? 'bg-sky-600 text-white'
                    : 'text-[var(--vm-text-secondary)]'
                }`}
              >
                Selected ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('document')}
                className={`px-2.5 py-1 rounded text-[11px] ${
                  scope === 'document' || selectedIds.length === 0
                    ? 'bg-sky-600 text-white'
                    : 'text-[var(--vm-text-secondary)]'
                }`}
              >
                Entire Document
              </button>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center gap-1 text-[11px]"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[164px_1fr] gap-4 items-center">
            {/* Interactive Hue Rotation Wheel */}
            <div className="flex flex-col items-center gap-2">
              <svg
                ref={wheelRef}
                width={144}
                height={144}
                viewBox="0 0 144 144"
                className="cursor-pointer select-none"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  draggingRef.current = true;
                  updateHueFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (draggingRef.current) updateHueFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  draggingRef.current = false;
                }}
              >
                <defs>
                  <linearGradient id="recolorWheelRing" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#F43F5E" />
                    <stop offset="33%" stopColor="#F59E0B" />
                    <stop offset="66%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                </defs>
                <circle cx={72} cy={72} r={52} fill="none" stroke="url(#recolorWheelRing)" strokeWidth={14} opacity={0.9} />
                <circle cx={72} cy={72} r={34} fill="var(--vm-bg-elevated)" stroke="var(--vm-border)" strokeWidth={1} />
                <line x1={72} y1={72} x2={knobX} y2={knobY} stroke="#38BDF8" strokeWidth={2} />
                <circle cx={knobX} cy={knobY} r={6} fill="#FFFFFF" stroke="#0284C7" strokeWidth={2} />
                <text x={72} y={76} textAnchor="middle" fill="var(--vm-text-primary)" fontSize={12} fontWeight={600}>
                  {hueShift > 0 ? `+${hueShift}°` : `${hueShift}°`}
                </text>
              </svg>
              <span className="text-[10px] text-[var(--vm-text-muted)]">Drag wheel to rotate harmony hue</span>
            </div>

            {/* Sliders */}
            <div className="space-y-3">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--vm-text-secondary)]">Hue Shift</span>
                  <span className="font-mono-tabular text-[var(--vm-text-primary)]">{hueShift}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={hueShift}
                  onChange={(e) => setHueShift(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--vm-text-secondary)]">Saturation</span>
                  <span className="font-mono-tabular text-[var(--vm-text-primary)]">{satDelta > 0 ? `+${satDelta}%` : `${satDelta}%`}</span>
                </div>
                <input
                  type="range"
                  min={-80}
                  max={80}
                  value={satDelta}
                  onChange={(e) => setSatDelta(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--vm-text-secondary)]">Luminance</span>
                  <span className="font-mono-tabular text-[var(--vm-text-primary)]">{lightDelta > 0 ? `+${lightDelta}%` : `${lightDelta}%`}</span>
                </div>
                <input
                  type="range"
                  min={-60}
                  max={60}
                  value={lightDelta}
                  onChange={(e) => setLightDelta(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>
            </div>
          </div>

          {/* Remapping Table */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--vm-text-secondary)]">
              <span>Active Color Mapping ({extractedColors.length})</span>
              <span className="text-[10px] font-normal text-[var(--vm-text-muted)]">Click target swatch to customize</span>
            </div>
            <div className="max-h-44 overflow-y-auto border border-[var(--vm-border)] rounded bg-[var(--vm-bg-app)] divide-y divide-[var(--vm-border-subtle)]">
              {extractedColors.length === 0 ? (
                <div className="p-3 text-center text-[var(--vm-text-muted)]">No editable colors in target scope.</div>
              ) : (
                extractedColors.map((item) => {
                  const mapped = computedMap[item.hex] ?? item.hex;
                  return (
                    <div key={item.hex} className="px-3 py-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded border border-white/20" style={{ backgroundColor: item.hex }} />
                        <span className="font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{item.hex}</span>
                        <span className="text-[10px] text-[var(--vm-text-muted)]">({item.count})</span>
                      </div>
                      <span className="text-[var(--vm-text-muted)]">→</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={mapped}
                          onChange={(e) =>
                            setOverrides((prev) => ({
                              ...prev,
                              [item.hex]: e.target.value.toUpperCase(),
                            }))
                          }
                          className="w-6 h-5 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
                        />
                        <span className="font-mono-tabular text-[11px] text-[var(--vm-text-primary)] w-16 text-right">{mapped}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={extractedColors.length === 0}
            onClick={handleApply}
            className="px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-medium"
          >
            Apply Recolor
          </button>
        </div>
      </div>
    </div>
  );
};
