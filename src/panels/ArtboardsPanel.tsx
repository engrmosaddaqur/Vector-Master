import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { VectorDocument } from '../engine/types';

export interface ArtboardsPanelProps {
  doc: VectorDocument;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onMutateDocSilent?: (updater: (draft: VectorDocument) => void) => void;
  onAddArtboard: (w?: number, h?: number, name?: string) => void;
  [extra: string]: unknown;
}

export const ArtboardsPanel: React.FC<ArtboardsPanelProps> = ({
  doc,
  onCommitDoc,
  onMutateDocSilent,
  onAddArtboard,
}) => {
  return (
    <div className="p-3 space-y-3 text-xs">
      <button
        type="button"
        onClick={() => onAddArtboard(1080, 1080)}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center gap-1 font-medium"
      >
        <Plus className="w-3.5 h-3.5" /> Add Artboard
      </button>

      <div className="space-y-2 max-h-80 overflow-y-auto">
        {doc.artboards.map((ab) => {
          const isActive = ab.id === doc.activeArtboardId;
          return (
            <div
              key={ab.id}
              onClick={() => {
                if (ab.id === doc.activeArtboardId) return;
                if (onMutateDocSilent) {
                  onMutateDocSilent((d) => {
                    d.activeArtboardId = ab.id;
                  });
                } else {
                  onCommitDoc((d) => {
                    d.activeArtboardId = ab.id;
                  }, 'Select Artboard');
                }
              }}
              className={`p-2 rounded border cursor-pointer space-y-2 ${
                isActive ? 'border-sky-500 bg-sky-500/10' : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={ab.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.name = val;
                    }, 'Rename Artboard');
                  }}
                  className="bg-transparent font-medium w-full focus:outline-none"
                />
                {doc.artboards.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCommitDoc((d) => {
                        d.artboards = d.artboards.filter((x) => x.id !== ab.id);
                        if (d.activeArtboardId === ab.id) d.activeArtboardId = d.artboards[0].id;
                      }, 'Delete Artboard');
                    }}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="number"
                  value={ab.width}
                  onChange={(e) => {
                    const w = Math.max(50, Number(e.target.value) || 100);
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.width = w;
                    }, 'Artboard Width');
                  }}
                  className="px-1.5 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                  title="Width"
                />
                <input
                  type="number"
                  value={ab.height}
                  onChange={(e) => {
                    const h = Math.max(50, Number(e.target.value) || 100);
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.height = h;
                    }, 'Artboard Height');
                  }}
                  className="px-1.5 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                  title="Height"
                />
                <select
                  value={
                    ab.background === 'transparent'
                      ? 'transparent'
                      : ab.background === 'white' || ab.background === '#FFFFFF'
                        ? '#FFFFFF'
                        : 'custom'
                  }
                  onChange={(e) => {
                    const val = e.target.value === 'custom' ? '#0F172A' : e.target.value;
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.background = val;
                    }, 'Artboard Background');
                  }}
                  className="px-1 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="#FFFFFF">White</option>
                  <option value="transparent">Transparent</option>
                  <option value="custom">Dark</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
