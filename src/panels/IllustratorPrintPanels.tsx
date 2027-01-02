import React, { useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { analyzeDocumentInkSeparations, hexToCmyk, normalizeHex } from '../engine/colorEngine';
import { DocInfoCategory, analyzeDocumentFlattening, buildDocumentInfoReport } from '../engine/studioPanelsEngine';
import {
  Artboard,
  BlendModeType,
  VectorDocument,
  VectorObject,
} from '../engine/types';
import { IllustratorPanelProps } from './IllustratorPanelTypes';

/* -------------------------------------------------------------------------- */
/* 2. Attributes Panel                                                        */
/* -------------------------------------------------------------------------- */
export const AttributesPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onTransformPathTopology,
}) => {
  const obj = selectedObjects[0];
  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {!obj ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          Select an object to configure overprinting, center point, fill rule, or path direction.
        </div>
      ) : (
        <>
          <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Overprint (Print Prep)</div>
            <label className="flex items-center justify-between cursor-pointer text-[11px]">
              <span>Overprint Fill</span>
              <input
                type="checkbox"
                checked={Boolean(obj.overprintFill)}
                onChange={(e) => onUpdateSelected({ overprintFill: e.target.checked }, 'Overprint Fill')}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer text-[11px]">
              <span>Overprint Stroke</span>
              <input
                type="checkbox"
                checked={Boolean(obj.overprintStroke)}
                onChange={(e) => onUpdateSelected({ overprintStroke: e.target.checked }, 'Overprint Stroke')}
              />
            </label>
          </div>

          <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Center Point</div>
            <label className="flex items-center justify-between cursor-pointer text-[11px]">
              <span>Show Center Point</span>
              <input
                type="checkbox"
                checked={obj.showCenterPoint !== false}
                onChange={(e) => onUpdateSelected({ showCenterPoint: e.target.checked }, 'Toggle Center Point')}
              />
            </label>
          </div>

          <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Fill Rule</div>
            <div className="grid grid-cols-2 gap-1">
              {([
                ['nonzero', 'Non-Zero'],
                ['evenodd', 'Even-Odd'],
              ] as const).map(([rule, label]) => (
                <button
                  key={rule}
                  type="button"
                  onClick={() => onUpdateSelected({ fillRule: rule }, `Fill Rule: ${label}`)}
                  className={`py-1 rounded border text-[10px] font-medium ${
                    (obj.fillRule ?? 'nonzero') === rule
                      ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                      : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Path Direction</div>
            <button
              type="button"
              disabled={obj.type !== 'path' || !onTransformPathTopology}
              onClick={() => onTransformPathTopology?.('reverse')}
              className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 disabled:opacity-40 text-[11px] flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3 h-3" /> Reverse Path Direction
            </button>
          </div>
        </>
      )}
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 7. Document Info Panel (Upgraded: Selection Only + 8 Categories)           */
/* -------------------------------------------------------------------------- */
export const EnhancedDocumentInfoPanel: React.FC<{
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects?: VectorObject[];
}> = ({ doc, activeArtboard, selectedObjects = [] }) => {
  const [category, setCategory] = useState<DocInfoCategory>('document');
  const [selectionOnly, setSelectionOnly] = useState(false);

  const rows = useMemo(
    () => buildDocumentInfoReport(doc, activeArtboard, category, selectedObjects, selectionOnly),
    [doc, activeArtboard, category, selectedObjects, selectionOnly]
  );

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex items-center gap-1.5">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as DocInfoCategory)}
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          <option value="document">Document</option>
          <option value="objects">Objects</option>
          <option value="fonts">Fonts</option>
          <option value="graphic-styles">Graphic Styles</option>
          <option value="spot-colors">Spot Colors</option>
          <option value="patterns">Patterns</option>
          <option value="gradients">Gradients</option>
          <option value="images">Linked / Embedded Images</option>
        </select>
      </div>
      <label className="flex items-center justify-between text-[10px] text-[var(--vm-text-secondary)] cursor-pointer">
        <span>Selection Only</span>
        <input type="checkbox" checked={selectionOnly} onChange={(e) => setSelectionOnly(e.target.checked)} />
      </label>
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-2 py-1 border-b border-[var(--vm-border-subtle)]">
            <span className="text-[var(--vm-text-muted)] truncate">{r.label}</span>
            <span className="font-mono-tabular text-[var(--vm-text-primary)] shrink-0">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 8. Flattener Preview Panel                                                 */
/* -------------------------------------------------------------------------- */
export const FlattenerPreviewPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  view,
  setView,
  setSelectedIds,
}) => {
  const analysis = useMemo(() => analyzeDocumentFlattening(doc), [doc]);
  const fp = view?.flattenerPreview ?? { enabled: false, highlight: 'transparent' as const };

  const targetIds =
    fp.highlight === 'transparent'
      ? analysis.transparentIds
      : fp.highlight === 'raster-affected'
        ? analysis.rasterAffectedIds
        : fp.highlight === 'overprint'
          ? analysis.overprintIds
          : fp.highlight === 'all-affected'
            ? analysis.allAffectedIds
            : [];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <label className="flex items-center justify-between text-[11px] font-medium cursor-pointer p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
        <span>Highlight Overlay on Canvas</span>
        <input
          type="checkbox"
          checked={fp.enabled}
          onChange={(e) =>
            setView?.((v) => ({
              ...v,
              flattenerPreview: { ...fp, enabled: e.target.checked },
            }))
          }
        />
      </label>

      <select
        value={fp.highlight}
        onChange={(e) =>
          setView?.((v) => ({
            ...v,
            flattenerPreview: {
              ...fp,
              enabled: e.target.value !== 'none' ? fp.enabled : false,
              highlight: e.target.value as typeof fp.highlight,
            },
          }))
        }
        className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
      >
        <option value="none">None</option>
        <option value="transparent">Transparent Objects</option>
        <option value="raster-affected">Raster-Affected Areas</option>
        <option value="overprint">Overprinted Objects</option>
        <option value="all-affected">All Affected Objects</option>
      </select>

      <div className="grid grid-cols-3 gap-1 text-center font-mono-tabular">
        <div className="p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
          <div className="text-[12px] text-rose-400">{analysis.transparentIds.length}</div>
          <div className="text-[9px] text-[var(--vm-text-muted)]">Transp.</div>
        </div>
        <div className="p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
          <div className="text-[12px] text-amber-400">{analysis.rasterAffectedIds.length}</div>
          <div className="text-[9px] text-[var(--vm-text-muted)]">Raster FX</div>
        </div>
        <div className="p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
          <div className="text-[12px] text-sky-400">{analysis.overprintIds.length}</div>
          <div className="text-[9px] text-[var(--vm-text-muted)]">Overprint</div>
        </div>
      </div>

      <button
        type="button"
        disabled={targetIds.length === 0}
        onClick={() => setSelectedIds(targetIds)}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40 flex items-center justify-center gap-1"
      >
        <RefreshCw className="w-3 h-3" /> Select {targetIds.length} Highlighted Object(s)
      </button>
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 10. Info Panel (Live Cursor + Selected Object Readout)                     */
/* -------------------------------------------------------------------------- */
export const InfoPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  cursorWorld,
}) => {
  const obj = selectedObjects[0];
  const fillHex = obj?.fill.type === 'solid' ? normalizeHex(obj.fill.color) : obj?.fill.type ?? '—';
  const strokeHex = obj?.stroke.type === 'solid' ? normalizeHex(obj.stroke.color) : obj?.stroke.type ?? '—';
  const cmyk = obj?.fill.type === 'solid' ? hexToCmyk(obj.fill.color) : null;

  return (
    <div className="p-2.5 space-y-2 text-xs font-mono-tabular">
      <div className="grid grid-cols-2 gap-1.5 p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
        <div><span className="text-[var(--vm-text-muted)]">X: </span>{obj ? Math.round(obj.x) : Math.round(cursorWorld?.x ?? 0)} {doc.units}</div>
        <div><span className="text-[var(--vm-text-muted)]">Y: </span>{obj ? Math.round(obj.y) : Math.round(cursorWorld?.y ?? 0)} {doc.units}</div>
        <div><span className="text-[var(--vm-text-muted)]">W: </span>{obj ? Math.round(obj.width) : '—'} {obj ? doc.units : ''}</div>
        <div><span className="text-[var(--vm-text-muted)]">H: </span>{obj ? Math.round(obj.height) : '—'} {obj ? doc.units : ''}</div>
      </div>

      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">Angle</span>
          <span>{obj ? `${Math.round(obj.rotation)}°` : '0°'}</span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">Fill</span>
          <span>{fillHex}</span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">Stroke</span>
          <span>{strokeHex}{obj ? ` (${obj.stroke.width}px)` : ''}</span>
        </div>
        {cmyk && (
          <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
            <span className="text-[var(--vm-text-muted)]">CMYK</span>
            <span>{cmyk.c}/{cmyk.m}/{cmyk.y}/{cmyk.k}%</span>
          </div>
        )}
        <div className="flex justify-between py-0.5">
          <span className="text-[var(--vm-text-muted)]">Selection</span>
          <span>{selectedObjects.length} item(s)</span>
        </div>
      </div>
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 13. Navigator Panel                                                        */
/* -------------------------------------------------------------------------- */
export const NavigatorPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  activeArtboard,
  view,
  setView,
  onZoomFit,
}) => {
  const mapRef = useRef<SVGSVGElement>(null);
  const zoom = Math.max(0.05, Number.isFinite(view?.zoom) ? view!.zoom : 1);
  const pad = 40;
  const vw = activeArtboard.width + pad * 2;
  const vh = activeArtboard.height + pad * 2;

  const panToClient = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = mapRef.current;
    if (!svg || !setView) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const wx = activeArtboard.x - pad + ((e.clientX - rect.left) / rect.width) * vw;
    const wy = activeArtboard.y - pad + ((e.clientY - rect.top) / rect.height) * vh;
    setView((v) => ({
      ...v,
      panX: -(wx - activeArtboard.width / 2) * v.zoom,
      panY: -(wy - activeArtboard.height / 2) * v.zoom,
    }));
  };

  const objs = Object.values(doc.objects).filter((o) => o.visible);

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <svg
        ref={mapRef}
        viewBox={`${activeArtboard.x - pad} ${activeArtboard.y - pad} ${vw} ${vh}`}
        onClick={panToClient}
        className="w-full h-36 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] cursor-crosshair"
      >
        <rect
          x={activeArtboard.x}
          y={activeArtboard.y}
          width={activeArtboard.width}
          height={activeArtboard.height}
          fill={activeArtboard.background === 'transparent' ? '#1e293b' : '#ffffff'}
          stroke="#475569"
          strokeWidth={2}
        />
        {objs.map((o) => (
          <rect
            key={o.id}
            x={o.x}
            y={o.y}
            width={Math.max(2, o.width)}
            height={Math.max(2, o.height)}
            fill={o.fill.type === 'solid' ? o.fill.color : '#38bdf8'}
            opacity={Math.max(0.2, o.opacity)}
          />
        ))}
        <rect
          x={activeArtboard.x + activeArtboard.width / 2 - (activeArtboard.width / zoom) / 2 - (view?.panX ?? 0) / zoom}
          y={activeArtboard.y + activeArtboard.height / 2 - (activeArtboard.height / zoom) / 2 - (view?.panY ?? 0) / zoom}
          width={activeArtboard.width / zoom}
          height={activeArtboard.height / zoom}
          fill="none"
          stroke="#ef4444"
          strokeWidth={Math.max(3, vw / 90)}
        />
      </svg>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setView?.((v) => ({ ...v, zoom: Math.max(0.1, v.zoom / 1.25) }))}
          className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          <ZoomOut className="w-3 h-3" />
        </button>
        <input
          type="range"
          min={0.1}
          max={4}
          step={0.05}
          value={Math.min(4, Math.max(0.1, zoom))}
          onChange={(e) => setView?.((v) => ({ ...v, zoom: Number(e.target.value) }))}
          className="flex-1"
        />
        <button
          type="button"
          onClick={() => setView?.((v) => ({ ...v, zoom: Math.min(8, v.zoom * 1.25) }))}
          className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          <ZoomIn className="w-3 h-3" />
        </button>
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono-tabular">
        <span>{Math.round(zoom * 100)}%</span>
        {onZoomFit && (
          <button
            type="button"
            onClick={onZoomFit}
            className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            Fit Artboard
          </button>
        )}
      </div>
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 15. Separations Preview Panel                                              */
/* -------------------------------------------------------------------------- */
export const SeparationsPreviewPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  view,
  setView,
}) => {
  const sep = view?.separationsPreview ?? {
    enabled: false,
    overprintPreview: false,
    plates: { cyan: true, magenta: true, yellow: true, black: true },
  };
  const colorsWithSpot = useMemo(() => {
    const out: Array<{ hex: string; isSpot?: boolean; spotName?: string }> = [];
    for (const o of Object.values(doc.objects)) {
      if (o.fill.type === 'solid') {
        const sw = doc.swatches.find((s) => s.id === o.fill.globalSwatchId);
        out.push({ hex: o.fill.color, isSpot: sw?.isSpot, spotName: sw?.name });
      }
      if (o.stroke.type === 'solid' && o.stroke.width > 0) {
        out.push({ hex: o.stroke.color });
      }
    }
    return out;
  }, [doc]);

  const report = useMemo(() => analyzeDocumentInkSeparations(colorsWithSpot, doc.iccProfile ?? 'swop-v2'), [colorsWithSpot, doc.iccProfile]);

  const togglePlate = (key: keyof typeof sep.plates) => {
    setView?.((v) => ({
      ...v,
      separationsPreview: {
        ...sep,
        enabled: true,
        plates: { ...sep.plates, [key]: !sep.plates[key] },
      },
    }));
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <label className="flex items-center justify-between p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer">
        <span className="text-[11px] font-medium">Overprint Preview</span>
        <input
          type="checkbox"
          checked={sep.overprintPreview}
          onChange={(e) =>
            setView?.((v) => ({
              ...v,
              viewMode: e.target.checked ? 'overprint' : 'preview',
              separationsPreview: { ...sep, enabled: e.target.checked, overprintPreview: e.target.checked },
            }))
          }
        />
      </label>

      <div className="space-y-1">
        {([
          ['cyan', 'Process Cyan', '#06b6d4'],
          ['magenta', 'Process Magenta', '#ec4899'],
          ['yellow', 'Process Yellow', '#eab308'],
          ['black', 'Process Black', '#1e293b'],
        ] as const).map(([key, label, swatch]) => {
          const stat = report.plates.find((p) => p.plateName.toLowerCase().includes(key));
          const on = sep.plates[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => togglePlate(key)}
              className={`w-full px-2 py-1.5 rounded border flex items-center justify-between ${
                on ? 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border-subtle)] opacity-50'
              }`}
            >
              <span className="flex items-center gap-2 text-[11px]">
                {on ? <Eye className="w-3 h-3 text-sky-400" /> : <EyeOff className="w-3 h-3 text-[var(--vm-text-muted)]" />}
                <span className="w-2.5 h-2.5 rounded-full border border-white/20" style={{ backgroundColor: swatch }} />
                <span>{label}</span>
              </span>
              <span className="font-mono-tabular text-[10px]">{stat?.maxCoveragePct ?? 0}%</span>
            </button>
          );
        })}
      </div>

      <div className={`p-2 rounded border text-[10px] font-mono-tabular flex justify-between ${report.tacWarning ? 'bg-rose-500/10 border-rose-500/40 text-rose-300' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)]'}`}>
        <span>Max Total Ink (TAC)</span>
        <span>{report.maxTacPct}%</span>
      </div>
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 18. Transparency Panel                                                     */
/* -------------------------------------------------------------------------- */
export const TransparencyPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const obj = selectedObjects[0];
  if (!obj) {
    return (
      <div className="p-2.5 text-[11px] text-[var(--vm-text-muted)]">
        Select an object to adjust opacity, blend mode, or opacity mask.
      </div>
    );
  }
  const om = obj.opacityMask;

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <label className="block space-y-1">
        <div className="flex justify-between text-[11px]">
          <span>Opacity</span>
          <span className="font-mono-tabular">{Math.round(obj.opacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={obj.opacity}
          onChange={(e) => onUpdateSelected({ opacity: Number(e.target.value) }, 'Opacity')}
          className="w-full"
        />
      </label>

      <label className="block space-y-1">
        <span className="text-[10px] text-[var(--vm-text-secondary)]">Blend Mode</span>
        <select
          value={obj.blendMode}
          onChange={(e) => onUpdateSelected({ blendMode: e.target.value as BlendModeType }, 'Blend Mode')}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] capitalize"
        >
          {(['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'] as const).map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </label>

      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
        <button
          type="button"
          onClick={() =>
            onUpdateSelected(
              (item) => ({
                opacityMask: item.opacityMask?.enabled
                  ? undefined
                  : { enabled: true, mode: 'luminance', invert: false, clip: true, gradientAngle: 90, startOpacity: 1, endOpacity: 0 },
              }),
              'Toggle Opacity Mask'
            )
          }
          className="w-full py-1.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-medium"
        >
          {om?.enabled ? 'Release Opacity Mask' : 'Make Opacity Mask'}
        </button>

        {om?.enabled && (
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={om.clip}
                onChange={(e) => onUpdateSelected({ opacityMask: { ...om, clip: e.target.checked } }, 'Mask Clip')}
              />
              <span>Clip</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={om.invert}
                onChange={(e) => onUpdateSelected({ opacityMask: { ...om, invert: e.target.checked } }, 'Invert Mask')}
              />
              <span>Invert Mask</span>
            </label>
          </div>
        )}
      </div>

      <div className="space-y-1 pt-1 border-t border-[var(--vm-border-subtle)] text-[11px]">
        <label className="flex items-center justify-between cursor-pointer">
          <span>Isolate Blending</span>
          <input type="checkbox" checked={Boolean(obj.isolateBlending)} onChange={(e) => onUpdateSelected({ isolateBlending: e.target.checked }, 'Isolate Blending')} />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span>Knockout Group</span>
          <input type="checkbox" checked={Boolean(obj.knockoutGroup)} onChange={(e) => onUpdateSelected({ knockoutGroup: e.target.checked }, 'Knockout Group')} />
        </label>
      </div>
    </div>
  );
};

