import React, { useEffect, useState } from 'react';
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
  Rows3,
  Sliders,
  Sparkles,
  Square,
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
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  defaultStrokeWidth?: number;
  defaultFillNone?: boolean;
  defaultStrokeNone?: boolean;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (t: 'fill' | 'stroke') => void;
  onSwapDefaultColors?: () => void;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  onChangeDefaultStrokeWidth?: (w: number) => void;
  panelFocusNonce?: number;
  onMutateDocSilent?: (updater: (draft: VectorDocument) => void) => void;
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
  'doc-info': { label: 'Doc Info', icon: <FileText className="w-3.5 h-3.5" /> },
  'ai-assistant': { label: 'AI Studio', icon: <Sparkles className="w-3.5 h-3.5" /> },
};

const STACK_TOP_TABS: PanelId[] = ['layers', 'artboards'];
const STACK_MID_TABS: PanelId[] = ['swatches', 'appearance', 'stroke', 'pathfinder', 'align', 'gradient', 'transform'];
const STACK_BOT_TABS: PanelId[] = ['color', 'properties', 'character', 'export'];
const STACK_FOOTER_TABS: PanelId[] = ['doc-info', 'assets', 'history', 'ai-assistant'];
const ALL_RAIL_PANELS: PanelId[] = [
  'layers',
  'properties',
  'color',
  'swatches',
  'stroke',
  'appearance',
  'pathfinder',
  'align',
  'gradient',
  'transform',
  'character',
  'artboards',
  'assets',
  'history',
  'export',
  'doc-info',
  'ai-assistant',
];

export const RightDockPanels: React.FC<RightDockPanelsProps> = (props) => {
  const [width, setWidth] = useState(292);
  const [collapsed, setCollapsed] = useState(false);
  const [stackedMode, setStackedMode] = useState(true);
  const [topTab, setTopTab] = useState<PanelId>('layers');
  const [midTab, setMidTab] = useState<PanelId>('appearance');
  const [botTab, setBotTab] = useState<PanelId>('color');
  const [footerTab, setFooterTab] = useState<PanelId>('doc-info');
  const [footerExpanded, setFooterExpanded] = useState(false);

  const startResize = (e: React.MouseEvent) => {
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      setWidth(Math.max(248, Math.min(460, startW + (startX - ev.clientX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  useEffect(() => {
    if (!props.panelFocusNonce) return;
    const pid = props.activeRightPanel;
    const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
    setCollapsed(false);
    if (STACK_TOP_TABS.includes(resolved)) {
      setStackedMode(true);
      setTopTab(resolved);
    } else if (STACK_MID_TABS.includes(resolved)) {
      setStackedMode(true);
      setMidTab(resolved);
    } else if (STACK_BOT_TABS.includes(resolved)) {
      setStackedMode(true);
      setBotTab(resolved);
    } else if (STACK_FOOTER_TABS.includes(resolved)) {
      setStackedMode(true);
      setFooterTab(resolved);
      setFooterExpanded(true);
    } else {
      setStackedMode(false);
    }
  }, [props.panelFocusNonce, props.activeRightPanel]);

  const selectRailPanel = (pid: PanelId) => {
    const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
    if (!props.openPanels.includes(resolved)) props.onTogglePanel(resolved);
    props.setActiveRightPanel(resolved);
    setCollapsed(false);

    if (STACK_TOP_TABS.includes(resolved)) {
      setStackedMode(true);
      setTopTab(resolved);
    } else if (STACK_MID_TABS.includes(resolved)) {
      setStackedMode(true);
      setMidTab(resolved);
    } else if (STACK_BOT_TABS.includes(resolved)) {
      setStackedMode(true);
      setBotTab(resolved);
    } else if (STACK_FOOTER_TABS.includes(resolved)) {
      setStackedMode(true);
      setFooterTab(resolved);
      setFooterExpanded(true);
    } else {
      setStackedMode(false);
    }
  };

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

  if (collapsed) {
    return (
      <div className="w-9 shrink-0 h-full bg-[var(--vm-bg-panel)] border-l border-[var(--vm-border)] flex flex-col items-center py-1.5 gap-1 overflow-y-auto select-none">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Studio Dock"
          className="p-1 rounded-xs hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
        >
          <ChevronRight className="w-3.5 h-3.5 rotate-180" />
        </button>
        {ALL_RAIL_PANELS.map((pid) => (
          <button
            key={pid}
            type="button"
            title={PANEL_META[pid].label}
            onClick={() => selectRailPanel(pid)}
            className={`w-7 h-7 rounded-xs flex items-center justify-center ${
              props.activeRightPanel === pid
                ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)]'
                : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            {PANEL_META[pid].icon}
          </button>
        ))}
      </div>
    );
  }

  const activePid = props.openPanels.includes(props.activeRightPanel)
    ? props.activeRightPanel
    : props.openPanels[0] ?? 'properties';

  const renderStackSection = (tabs: PanelId[], activeTab: PanelId, setTab: (p: PanelId) => void, flexClass: string) => (
    <section className={`${flexClass} min-h-0 flex flex-col border-b border-[var(--vm-border)]`}>
      <div className="h-6 px-1 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center gap-0.5 overflow-x-auto shrink-0">
        {tabs.map((pid) => (
          <button
            key={pid}
            type="button"
            onClick={() => {
              setTab(pid);
              props.setActiveRightPanel(pid);
            }}
            className={`px-2 py-0.5 text-[11px] font-medium whitespace-nowrap rounded-t-xs transition-colors ${
              activeTab === pid
                ? 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] border-t border-x border-[var(--vm-border-subtle)]'
                : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
            }`}
          >
            {PANEL_META[pid].label}
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--vm-bg-panel)]">{renderPanelContent(activeTab)}</div>
    </section>
  );

  return (
    <aside
      className="relative shrink-0 h-full bg-[var(--vm-bg-panel)] border-l border-[var(--vm-border)] flex select-none"
      style={{ width }}
    >
      {/* Inner-Left Quick-Icon Rail Strip (Matching classic workspace boundary strip) */}
      <div className="w-8 shrink-0 h-full border-r border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center py-1 gap-0.5 overflow-y-auto">
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Collapse Dock"
          className="w-6 h-5 rounded-xs flex items-center justify-center text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] mb-0.5"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
        {ALL_RAIL_PANELS.map((pid) => {
          const isCurrent = stackedMode
            ? topTab === pid || midTab === pid || botTab === pid || (footerExpanded && footerTab === pid)
            : activePid === pid;
          return (
            <button
              key={pid}
              type="button"
              title={PANEL_META[pid].label}
              onClick={() => selectRailPanel(pid)}
              className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors shrink-0 ${
                isCurrent
                  ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)]'
                  : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              {PANEL_META[pid].icon}
            </button>
          );
        })}
      </div>

      {/* Drag Resize Handle */}
      <div
        onMouseDown={startResize}
        className="w-1 h-full cursor-ew-resize hover:bg-sky-500/60 transition-colors shrink-0"
      />

      {/* Main Docked Panel Column */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Top Mode Bar */}
        <div className="h-5 px-2 border-b border-[var(--vm-border)] flex items-center justify-between bg-[var(--vm-bg-app)] shrink-0">
          <div className="flex items-center gap-1 text-[10px] font-medium text-[var(--vm-text-muted)] truncate">
            {!stackedMode ? (
              <>
                {PANEL_META[activePid].icon}
                <span className="text-[var(--vm-text-secondary)]">{PANEL_META[activePid].label}</span>
              </>
            ) : (
              <span>Panels</span>
            )}
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setStackedMode((s) => !s)}
              title={stackedMode ? 'Switch to Single Focused Panel' : 'Switch to Stacked Studio Dock'}
              className={`p-0.5 rounded-xs hover:bg-[var(--vm-bg-elevated)] ${
                stackedMode ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'
              }`}
            >
              {stackedMode ? <Rows3 className="w-3 h-3" /> : <Square className="w-2.5 h-2.5" />}
            </button>
            {!stackedMode && (
              <button
                type="button"
                onClick={() => props.onTogglePanel(activePid)}
                title="Close Tab"
                className="p-0.5 rounded-xs hover:bg-rose-500/20 text-[var(--vm-text-secondary)] hover:text-rose-400"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {stackedMode ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {renderStackSection(STACK_TOP_TABS, topTab, setTopTab, 'flex-[0.9]')}
            {renderStackSection(STACK_MID_TABS, midTab, setMidTab, 'flex-[1.05]')}
            {renderStackSection(STACK_BOT_TABS, botTab, setBotTab, 'flex-[1.25]')}

            {/* Collapsible 4th Bottom Drawer: Doc Info | Assets | History | AI Studio */}
            <section className={`${footerExpanded ? 'flex-[0.95] min-h-0' : 'shrink-0'} flex flex-col bg-[var(--vm-bg-panel)]`}>
              <div className="h-6 px-1 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-0.5 shrink-0">
                <div className="flex items-center gap-0.5 overflow-x-auto">
                  {STACK_FOOTER_TABS.map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        if (footerExpanded && footerTab === pid) {
                          setFooterExpanded(false);
                        } else {
                          setFooterTab(pid);
                          setFooterExpanded(true);
                          props.setActiveRightPanel(pid);
                        }
                      }}
                      className={`px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap rounded-t-xs transition-colors ${
                        footerExpanded && footerTab === pid
                          ? 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] border-t border-x border-[var(--vm-border-subtle)]'
                          : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
                      }`}
                    >
                      {PANEL_META[pid].label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setFooterExpanded((e) => !e)}
                  title={footerExpanded ? 'Collapse Bottom Drawer' : 'Expand Bottom Drawer'}
                  className="p-0.5 text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] shrink-0"
                >
                  <ChevronRight className={`w-3 h-3 transition-transform ${footerExpanded ? 'rotate-90' : '-rotate-90'}`} />
                </button>
              </div>
              {footerExpanded && (
                <div className="flex-1 min-h-0 overflow-y-auto">{renderPanelContent(footerTab)}</div>
              )}
            </section>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto">{renderPanelContent(activePid)}</div>
        )}
      </div>
    </aside>
  );
};
