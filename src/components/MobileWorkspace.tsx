import React, { useState } from 'react';
import {
  Download,
  Layers,
  LayoutTemplate,
  Palette,
  PenTool,
  Redo2,
  Save,
  Sliders,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { PanelId, ToolId, VectorDocument, VectorObject, ViewSettings } from '../engine/types';
import { ALL_TOOLS } from '../tools/toolDefinitions';

interface MobileWorkspaceProps {
  doc: VectorDocument;
  activeTool: ToolId;
  setActiveTool: (t: ToolId) => void;
  selectedObjects: VectorObject[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onOpenTemplates: () => void;
  onOpenExport: () => void;
  view: ViewSettings;
  onZoomFit: () => void;
  renderPanelContent: (pid: PanelId) => React.ReactNode;
  children: React.ReactNode; // The VectorCanvas
}

export const MobileWorkspace: React.FC<MobileWorkspaceProps> = ({
  doc,
  activeTool,
  setActiveTool,
  selectedObjects,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  onOpenTemplates,
  onOpenExport,
  view,
  onZoomFit,
  renderPanelContent,
  children,
}) => {
  const [sheet, setSheet] = useState<null | 'tools' | 'properties' | 'layers' | 'assets' | 'ai' | 'export'>(null);

  const mobileTools = ALL_TOOLS.filter((t) =>
    [
      'select',
      'direct-select',
      'pen',
      'rect',
      'rounded-rect',
      'ellipse',
      'star',
      'pencil',
      'paintbrush',
      'eraser',
      'text',
      'eyedropper',
      'gradient',
      'hand',
      'zoom',
    ].includes(t.id)
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] overflow-hidden">
      {/* Compact Touch Top Bar (52px) */}
      <header className="h-[52px] shrink-0 px-3 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <path d="M5 18L12 4L19 18" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M8 14H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-display font-bold text-sm truncate">{doc.name}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSave}
            aria-label="Save"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-sky-400"
          >
            <Save className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSheet('export')}
            aria-label="Export"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-emerald-400"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Touch Canvas Area */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        {children}

        {/* Floating Quick Zoom Badge */}
        <button
          type="button"
          onClick={onZoomFit}
          className="absolute top-3 right-3 z-20 px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-panel)]/90 backdrop-blur border border-[var(--vm-border)] text-[11px] font-mono-tabular shadow"
        >
          {Math.round(view.zoom * 100)}% · Fit
        </button>

        {/* Floating AI Quick Button */}
        <button
          type="button"
          onClick={() => setSheet(sheet === 'ai' ? null : 'ai')}
          aria-label="AI Design Assistant"
          className="absolute bottom-3 right-3 z-20 w-11 h-11 rounded-full bg-sky-600 text-white shadow-lg flex items-center justify-center"
        >
          <Sparkles className="w-5 h-5" />
        </button>
      </main>

      {/* Touch-Friendly Bottom Navigation Bar (56px, >=44px hitboxes) */}
      <nav className="h-[56px] shrink-0 bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] grid grid-cols-5 items-center z-30">
        {[
          { id: 'tools', label: 'Tools', icon: <PenTool className="w-4 h-4" />, action: () => setSheet(sheet === 'tools' ? null : 'tools') },
          { id: 'properties', label: selectedObjects.length ? 'Style' : 'Color', icon: <Sliders className="w-4 h-4" />, action: () => setSheet(sheet === 'properties' ? null : 'properties') },
          { id: 'layers', label: 'Layers', icon: <Layers className="w-4 h-4" />, action: () => setSheet(sheet === 'layers' ? null : 'layers') },
          { id: 'assets', label: 'Shapes', icon: <Palette className="w-4 h-4" />, action: () => setSheet(sheet === 'assets' ? null : 'assets') },
          { id: 'templates', label: 'Templates', icon: <LayoutTemplate className="w-4 h-4" />, action: onOpenTemplates },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.action}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              sheet === item.id ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Slide-Up Touch Bottom Sheet */}
      {sheet && (
        <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex flex-col justify-end" onClick={() => setSheet(null)}>
          <div
            className="w-full max-h-[68vh] rounded-t-3xl bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto my-2.5 shrink-0" />
            <div className="px-4 pb-2 border-b border-[var(--vm-border-subtle)] flex items-center justify-between">
              <span className="text-xs font-semibold capitalize">{sheet}</span>
              <button type="button" onClick={() => setSheet(null)} className="min-w-[40px] min-h-[40px] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {sheet === 'tools' && (
                <div className="grid grid-cols-3 gap-2 p-2">
                  {mobileTools.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveTool(t.id);
                        setSheet(null);
                      }}
                      className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-medium text-center ${
                        activeTool === t.id
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-primary)]'
                      }`}
                    >
                      {t.name.replace(' Tool', '')}
                    </button>
                  ))}
                </div>
              )}
              {sheet === 'properties' && (
                <div className="space-y-3">
                  {renderPanelContent('properties')}
                  {renderPanelContent('color')}
                </div>
              )}
              {sheet === 'layers' && renderPanelContent('layers')}
              {sheet === 'assets' && renderPanelContent('assets')}
              {sheet === 'ai' && renderPanelContent('ai-assistant')}
              {sheet === 'export' && renderPanelContent('export')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
