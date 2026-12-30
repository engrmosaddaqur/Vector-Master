import React, { useState } from 'react';
import { BUILTIN_GRAPHIC_STYLES } from '../engine/appearanceStackEngine';
import type { Artboard, VectorDocument, VectorObject } from '../engine/types';

export const DocumentInfoPanel: React.FC<{ doc: VectorDocument; activeArtboard: Artboard }> = ({
  doc,
  activeArtboard,
}) => {
  const objs = Object.values(doc.objects);
  const anchorCount = objs.reduce((sum, o) => sum + (o.pathData?.points.length ?? 0), 0);
  return (
    <div className="p-3 space-y-2 text-xs">
      {[
        ['Document', doc.name],
        ['Format Version', `.vmp v${doc.version}`],
        ['Color Mode', doc.colorMode],
        ['ICC Profile', (doc.iccProfile ?? 'swop-v2').toUpperCase()],
        ['Resolution', `${doc.resolution} PPI`],
        ['Units', doc.units],
        ['Artboards', `${doc.artboards.length} (${activeArtboard.width}×${activeArtboard.height})`],
        ['Layers', String(doc.layers.length)],
        ['Vector Objects', String(objs.length)],
        ['Anchor Points', String(anchorCount)],
      ].map(([k, v]) => (
        <div key={k} className="flex items-center justify-between py-1 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">{k}</span>
          <span className="font-mono-tabular text-[var(--vm-text-primary)]">{v}</span>
        </div>
      ))}
    </div>
  );
};

export interface GraphicStylesPanelProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  onApplyGraphicStyle?: (styleId: string) => void;
  onSaveGraphicStyle?: (name?: string) => void;
  [extra: string]: unknown;
}

export const GraphicStylesPanel: React.FC<GraphicStylesPanelProps> = ({
  doc,
  selectedObjects,
  onApplyGraphicStyle,
  onSaveGraphicStyle,
}) => {
  const [styleName, setStyleName] = useState('');
  const styles =
    doc.graphicStyles && doc.graphicStyles.length > 0 ? doc.graphicStyles : BUILTIN_GRAPHIC_STYLES;

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={styleName}
          onChange={(e) => setStyleName(e.target.value)}
          placeholder="Style name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={selectedObjects.length === 0 || !onSaveGraphicStyle}
          onClick={() => {
            onSaveGraphicStyle?.(styleName.trim() || undefined);
            setStyleName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-[11px] shrink-0"
        >
          + Save
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 max-h-80 overflow-y-auto">
        {styles.map((gs) => (
          <button
            key={gs.id}
            type="button"
            disabled={selectedObjects.length === 0 || !onApplyGraphicStyle}
            onClick={() => onApplyGraphicStyle?.(gs.id)}
            className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 disabled:opacity-45 text-left space-y-1.5"
          >
            <div
              className="h-6 rounded-sm flex items-center justify-center text-[9px] font-mono-tabular"
              style={{
                backgroundColor: gs.fill.type === 'none' ? 'transparent' : gs.fill.color,
                border:
                  gs.stroke.type !== 'none' && gs.stroke.width > 0
                    ? `${Math.min(3, gs.stroke.width)}px solid ${gs.stroke.color}`
                    : '1px dashed var(--vm-border)',
                opacity: gs.opacity ?? 1,
              }}
            >
              {(gs.liveEffects?.length ?? 0) > 0 ? `${gs.liveEffects!.length} FX` : ''}
            </div>
            <div className="text-[10px] font-medium truncate">{gs.name}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
