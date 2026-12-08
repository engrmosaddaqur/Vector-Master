import React, { useState } from 'react';
import {
  AlignCenterHorizontal,
  Brush,
  ChevronRight,
  Combine,
  Download,
  FileText,
  History,
  Layers,
  LayoutGrid,
  Move,
  Palette,
  PenTool,
  Sliders,
  Sparkles,
  SwatchBook,
  Type,
  X,
} from 'lucide-react';
import { PathfinderOp } from '../engine/booleanOps';
import { AlignMode, DistributeMode } from '../engine/documentFactory';
import { Artboard, GradientDef, HistoryEntry, PanelId, ToolId, VectorDocument, VectorObject } from '../engine/types';
import {
  AlignPanel,
  ColorPanel,
  GradientPanel,
  LayersPanel,
  PathfinderPanel,
  PropertiesPanel,
  StrokePanel,
  SwatchesPanel,
} from './CoreDesignPanels';
import {
  AppearancePanel,
  ArtboardsPanel,
  AssetLibraryPanel,
  CharacterParagraphPanel,
  DocumentInfoPanel,
  ExportPanel,
  HistoryPanel,
  TransformPanel,
} from './AdvancedPanels';
import { AiAssistantPanel } from './AiAssistantPanel';

interface RightDockPanelsProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  activeTool: ToolId;
  history: HistoryEntry[];
  historyIndex: number;
  onJumpHistory: (idx: number) => void;
  openPanels: PanelId[];
  activeRightPanel: PanelId;
  setActiveRightPanel: (p: PanelId) => void;
  onTogglePanel: (p: PanelId) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onAlign: (mode: AlignMode, toArtboard: boolean) => void;
  onDistribute: (mode: DistributeMode) => void;
  onPathfinder: (op: PathfinderOp) => void;
  onApplyGradient: (g: GradientDef) => void;
  onApplyPalette: (colors: string[]) => void;
  onAddLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onAddArtboard: (w?: number, h?: number, name?: string) => void;
  onExpandToPaths: () => void;
  onStatus?: (msg: string) => void;
}

const PANEL_META: Record<PanelId, { label: string; icon: React.ReactNode }> = {
  properties: { label: 'Properties', icon: <Sliders className="w-3.5 h-3.5" /> },
  layers: { label: 'Layers', icon: <Layers className="w-3.5 h-3.5" /> },
  color: { label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
  swatches: { label: 'Swatches', icon: <SwatchBook className="w-3.5 h-3.5" /> },
  stroke: { label: 'Stroke', icon: <PenTool className="w-3.5 h-3.5" /> },
  appearance: { label: 'Appearance', icon: <Brush className="w-3.5 h-3.5" /> },
  align: { label: 'Align', icon: <AlignCenterHorizontal className="w-3.5 h-3.5" /> },
  pathfinder: { label: 'Pathfinder', icon: <Combine className="w-3.5 h-3.5" /> },
  gradient: { label: 'Gradient', icon: <Palette className="w-3.5 h-3.5" /> },
  transform: { label: 'Transform', icon: <Move className="w-3.5 h-3.5" /> },
  character: { label: 'Character', icon: <Type className="w-3.5 h-3.5" /> },
  paragraph: { label: 'Paragraph', icon: <Type className="w-3.5 h-3.5" /> },
  artboards: { label: 'Artboards', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  history: { label: 'History', icon: <History className="w-3.5 h-3.5" /> },
  assets: { label: 'Assets & Shapes', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  export: { label: 'Export', icon: <Download className="w-3.5 h-3.5" /> },
  'doc-info': { label: 'Document Info', icon: <FileText className="w-3.5 h-3.5" /> },
  'ai-assistant': { label: 'AI Assistant', icon: <Sparkles className="w-3.5 h-3.5" /> },
};

export const RightDockPanels: React.FC<RightDockPanelsProps> = (props) => {
  const [width, setWidth] = useState(292);
  const [collapsed, setCollapsed] = useState(false);

  const startResize = (e: React.MouseEvent) => {
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      setWidth(Math.max(240, Math.min(460, startW + (startX - ev.clientX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (collapsed || props.openPanels.length === 0) {
    return (
      <div className="w-10 shrink-0 h-full bg-[var(--vm-bg-panel)] border-l border-[var(--vm-border)] flex flex-col items-center py-2 gap-1.5">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Panels"
          className="p-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
        >
          <ChevronRight className="w-4 h-4 rotate-180" />
        </button>
        {(Object.keys(PANEL_META) as PanelId[]).slice(0, 10).map((pid) => (
          <button
            key={pid}
            type="button"
            title={PANEL_META[pid].label}
            onClick={() => {
              if (!props.openPanels.includes(pid)) props.onTogglePanel(pid);
              props.setActiveRightPanel(pid);
              setCollapsed(false);
            }}
            className={`p-2 rounded ${
              props.activeRightPanel === pid ? 'bg-sky-500/20 text-sky-400' : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            {PANEL_META[pid].icon}
          </button>
        ))}
      </div>
    );
  }

  const renderPanelContent = (pid: PanelId) => {
    switch (pid) {
      case 'properties':
        return <PropertiesPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'layers':
        return <LayersPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'color':
        return <ColorPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'swatches':
        return <SwatchesPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'stroke':
        return <StrokePanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'align':
        return <AlignPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'pathfinder':
        return <PathfinderPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'gradient':
        return <GradientPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'transform':
        return <TransformPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'appearance':
        return <AppearancePanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'character':
      case 'paragraph':
        return <CharacterParagraphPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'artboards':
        return <ArtboardsPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'history':
        return <HistoryPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'assets':
        return <AssetLibraryPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'export':
        return <ExportPanel doc={props.doc} selectedIds={props.selectedIds} onStatus={props.onStatus} />;
      case 'doc-info':
        return <DocumentInfoPanel doc={props.doc} activeArtboard={props.activeArtboard} />;
      case 'ai-assistant':
        return (
          <AiAssistantPanel
            doc={props.doc}
            activeArtboard={props.activeArtboard}
            activeTool={props.activeTool}
            onApplyPalette={props.onApplyPalette}
            onAddObjects={props.onAddObjects}
          />
        );
    }
  };

  const activePid = props.openPanels.includes(props.activeRightPanel)
    ? props.activeRightPanel
    : props.openPanels[0];

  return (
    <aside
      className="relative shrink-0 h-full bg-[var(--vm-bg-panel)] border-l border-[var(--vm-border)] flex select-none"
      style={{ width }}
    >
      {/* Drag Resize Handle */}
      <div
        onMouseDown={startResize}
        className="w-1 h-full cursor-ew-resize hover:bg-sky-500/60 transition-colors shrink-0"
      />

      {/* Main Docked Panel Content */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        <div className="h-8 px-2.5 border-b border-[var(--vm-border)] flex items-center justify-between bg-[var(--vm-bg-elevated)]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--vm-text-primary)] truncate">
            {PANEL_META[activePid].icon}
            <span>{PANEL_META[activePid].label}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Collapse Dock"
              className="p-1 rounded hover:bg-black/15 text-[var(--vm-text-secondary)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => props.onTogglePanel(activePid)}
              title="Close Tab"
              className="p-1 rounded hover:bg-rose-500/20 text-[var(--vm-text-secondary)] hover:text-rose-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{renderPanelContent(activePid)}</div>
      </div>

      {/* Right Icon Strip for Docked Tabs */}
      <div className="w-9 shrink-0 h-full border-l border-[var(--vm-border-subtle)] bg-[var(--vm-bg-app)] flex flex-col items-center py-1.5 gap-1 overflow-y-auto">
        {props.openPanels.map((pid) => (
          <button
            key={pid}
            type="button"
            title={PANEL_META[pid].label}
            onClick={() => props.setActiveRightPanel(pid)}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              activePid === pid
                ? 'bg-sky-600 text-white'
                : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            {PANEL_META[pid].icon}
          </button>
        ))}
      </div>
    </aside>
  );
};
