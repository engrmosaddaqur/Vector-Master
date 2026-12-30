import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Home,
  Minus,
  Pin,
  Plus,
  X,
} from 'lucide-react';
import { DrawMode, useVectorEditor } from './app/useVectorEditor';
import { VectorCanvas } from './canvas/VectorCanvas';
import { computeCenteredArtboardView, estimateCanvasViewportSize } from './engine/viewportCulling';
const MobileWorkspace = lazy(() => import('./components/MobileWorkspace').then((m) => ({ default: m.MobileWorkspace })));
const PresetTemplateModal = lazy(() =>
  import('./components/PresetTemplateModal').then((m) => ({ default: m.PresetTemplateModal }))
);
const PrintStudioModal = lazy(() =>
  import('./components/PrintStudioModal').then((m) => ({ default: m.PrintStudioModal }))
);
const QrGeneratorModal = lazy(() =>
  import('./components/QrGeneratorModal').then((m) => ({ default: m.QrGeneratorModal }))
);
const RecolorArtworkModal = lazy(() =>
  import('./components/RecolorArtworkModal').then((m) => ({ default: m.RecolorArtworkModal }))
);
import type { StudioModalType } from './components/StudioModals';
const StartWorkspace = lazy(() =>
  import('./components/StartWorkspace').then((m) => ({ default: m.StartWorkspace }))
);
const StudioModals = lazy(() =>
  import('./components/StudioModals').then((m) => ({ default: m.StudioModals }))
);
const CrashRecoveryDialog = lazy(() =>
  import('./components/CrashRecoveryDialog').then((m) => ({ default: m.CrashRecoveryDialog }))
);
const PreferencesDialog = lazy(() =>
  import('./components/PreferencesDialog').then((m) => ({ default: m.PreferencesDialog }))
);
import type { SaveDialogExtraOptions } from './components/SaveFileDialog';
import {
  type LocalFsDirectoryHandle,
  writeFileToDirectoryHandle,
} from './hooks/useDirectoryBrowser';
const SaveFileDialog = lazy(() =>
  import('./components/SaveFileDialog').then((m) => ({ default: m.SaveFileDialog }))
);
const OpenFileDialog = lazy(() =>
  import('./components/OpenFileDialog').then((m) => ({ default: m.OpenFileDialog }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
import { ConfirmDialog, ToastHost, ToastItem } from './components/ShellFeedback';
const WorkspaceWindowManagerModal = lazy(() =>
  import('./components/WorkspaceWindowManagerModal').then((m) => ({ default: m.WorkspaceWindowManagerModal }))
);
const KeyboardShortcutManagerModal = lazy(() =>
  import('./components/KeyboardShortcutManagerModal').then((m) => ({ default: m.KeyboardShortcutManagerModal }))
);
const SoftProofPanelModal = lazy(() =>
  import('./components/SoftProofPanelModal').then((m) => ({ default: m.SoftProofPanelModal }))
);
import { StudioStatusIndicators } from './components/StudioStatusIndicators';
import { OfflineIndicator } from './components/PWAInstallButton';
import { useStudioEngines } from './app/useStudioEngines';
import { openPopoutChannel, PopoutMessage, PopoutStateSnapshot } from './platform/popoutSync';
import { SOFT_PROOF_PROFILES, SoftProofProfile, analyzeDocumentSoftProof, clampHexToSafeCmyk } from './engine/softProofEngine';
const UnifiedExportDialog = lazy(() =>
  import('./components/UnifiedExportDialog').then((m) => ({ default: m.UnifiedExportDialog }))
);
import type { TemplateStudioTab } from './components/TemplateStudioModal';
const TemplateStudioModal = lazy(() =>
  import('./components/TemplateStudioModal').then((m) => ({ default: m.TemplateStudioModal }))
);
const DocumentHealthModal = lazy(() =>
  import('./components/DocumentHealthModal').then((m) => ({ default: m.DocumentHealthModal }))
);
import { analyzeDocumentHealth } from './engine/documentHealthEngine';
import {
  assignFallbackFontOnDraft,
  removeObjectFromDraft,
  simplifyObjectPathOnDraft,
} from './app/documentHealthActions';
import { getArtboardScopedObjectIds, resolvePrefsTabFromMenuAction } from './app/menuActionHelpers';
import { ContextRibbon } from './components/ContextRibbon';
import {
  DEFAULT_MODULAR_TOOLBARS,
  ModularToolbarConfig,
  ModularToolbarId,
  ModularToolbarsDock,
  ModularToolbarsState,
  loadModularToolbarsState,
  saveModularToolbarsState,
} from './components/ModularToolbars';
import { CommandAndLayoutBar, CommandSuggestion } from './components/CommandAndLayoutBar';
import { renderDocumentThumbnailSvg } from './export/svgThumbnails';
import { TitleMenuBar } from './components/TitleMenuBar';
import { ToolsLayoutMode, ToolsSidebar } from './components/ToolsSidebar';
import type { ExactShapeCreateParams } from './components/UniversalToolDialog';
const UniversalToolDialog = lazy(() =>
  import('./components/UniversalToolDialog').then((m) => ({ default: m.UniversalToolDialog }))
);
import { ExportRibbonState, TraceRibbonState } from './engine/controlBarSchema';
import { ScreenMode, nextScreenMode } from './engine/toolStateSchema';
import {
  createDefaultFill,
  createDefaultStroke,
  createNewDocument,
  createVectorObject,
  getSelectionBounds,
} from './engine/documentFactory';
import {
  NumericTransformParams,
  TransformDialogMode,
  applyNumericTransformToObject,
  getToolDoubleClickAction,
  rememberLastTransform,
} from './tools/universalToolSystem';
import { nextId, shapeToPathData, simplifyPathData } from './engine/pathEngine';
import type { FreeDistortPresetId } from './engine/dynamicWidgetsEngine';
import { CollabPeer, CollabRoomClient, applyIdempotentObjectDelete, applyIdempotentObjectUpsert, createUndoOwnerGuard } from './engine/collabClient';
const StudioCloudToolsModal = lazy(() => import('./components/StudioCloudToolsModal').then((m) => ({ default: m.StudioCloudToolsModal })));
import { DEFAULT_PERSPECTIVE_SETTINGS } from './engine/perspectiveEngine';
import { resolveShortcutMatch } from './engine/shortcutRegistry';
import { PathfinderOp } from './engine/booleanOps';
import {
  getLineMetrics,
  lineEndpointsToObjectPatch,
  lineLengthAngleToObjectPatch,
} from './engine/shapeBuilderEngine';
import { convertTextObjectMode, cycleTextCase } from './engine/typeToolHelpers';
import {
  ArrowHeadType,
  BlendModeType,
  CustomWorkspacePreset,
  EditingMode,
  GraphChartType,
  HistoryEntry,
  PanelId,
  PerspectiveMode,
  PolarPreset,
  ProjectSummary,
  ToolId,
  UnitType,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from './engine/types';
import {
  base64ToArrayBuffer,
  clearAutosaveRecovery,
  listCustomFonts,
  listProjectsFromStore,
  loadAutosaveRecoveryAsync,
  loadProjectFromStore,
} from './storage/projectStorage';
import {
  ProjectSaveFormat,
  ProjectSaveMode,
  getProjectFormatMeta,
  sanitizeSaveFilename,
  saveLocalFileWithDialog,
  saveWithUniversalNativeDialog,
  triggerBrowserDownload,
} from './storage/localFileSaver';
import {
  importFileToDocumentPatch,
  isImportableAssetFilename,
  parseProjectFileToDoc,
} from './app/importFileHelpers';
import { loadStudioPreferences, StudioPreferences } from './engine/preferencesSchema';
import {
  DEFAULT_KEYMAP_CONFIG,
  applyKeymapOverrides,
  loadUserKeymapOverrides,
  routeKeyShortcut,
} from './engine/keymapEngine';
import { createPlatformRecoveryStorageAdapter, type ElectronRecoveryBridge } from './recovery/storageAdapters';
import { CrashRecoverySessionManager } from './recovery/recoverySessionManager';
import { replayRecoverySession } from './recovery/journalReplay';
import type { RecoverySessionMeta, RecoveryStorageAdapter } from './recovery/recovery.types';
const AiAssistantPanel = lazy(() =>
  import('./panels/AiAssistantPanel').then((m) => ({ default: m.AiAssistantPanel }))
);
import {
  AttributesPanel,
  BrushesPanel,
  CharacterStylesPanel,
  ColorGuidePanel,
  CommentsPanel,
  CssPropertiesPanel,
  EnhancedDocumentInfoPanel,
  FlattenerPreviewPanel,
  GlyphsPanel,
  ImageTracePanel,
  InfoPanel,
  LibrariesPanel,
  MagicWandPanel,
  NavigatorPanel,
  OpenTypePanel,
  ParagraphStylesPanel,
  PatternOptionsPanel,
  SeparationsPreviewPanel,
  SvgInteractivityPanel,
  SymbolsPanel,
  TabsPanel,
  ThreeDMaterialsPanel,
  TransparencyPanel,
  VariablesPanel,
  VersionHistoryPanel,
} from './panels/IllustratorPanels';
import {
  ActionsPanel,
  AppearancePanel,
  ArtboardsPanel,
  AssetLibraryPanel,
  CharacterParagraphPanel,
  ExportPanel,
  GraphicStylesPanel,
  HistoryPanel,
  LinksPanel,
  TransformPanel,
} from './panels/AdvancedPanels';
import {
  AlignPanel,
  ColorPanel,
  GradientPanel,
  LayersPanel,
  PathfinderPanel,
  PropertiesPanel,
  StrokePanel,
  SwatchesPanel,
} from './panels/CoreDesignPanels';
import { RightDockPanels } from './panels/RightDockPanels';
import { PanelErrorBoundary } from './components/PanelErrorBoundary';
import { DockDropOverlay } from './components/DockDropOverlay';
import {
  DEFAULT_FLOATING_PANEL_HEIGHT,
  DEFAULT_FLOATING_PANEL_WIDTH,
  DockDropZone,
  DockSide,
  FourSideDockState,
  ToolsDockSide,
  ToolsDockState,
  bringFloatingPanelToFront,
  computeMagneticEdgeSnap,
  createDefaultFourSideDockState,
  createDefaultToolsDockState,
  detectDockDropZone,
  loadFourSideDockState,
  loadToolsDockState,
  movePanelToDockZone,
  saveFourSideDockState,
  saveToolsDockState,
  updateFloatingPanelBounds,
} from './engine/dockLayoutSchema';
import { GRADIENT_PRESETS, OBJECT_STYLE_PRESETS } from './presets/presetsData';
import { getToolById } from './tools/toolDefinitions';
import { buildProjectSavePayload } from './app/savePayloadHelpers';
import { isEditableKeyboardTarget } from './app/workspaceHelpers';

export interface ElectronFileSaveResult {
  ok: boolean;
  canceled?: boolean;
  filePath?: string;
  fileName?: string;
  error?: string;
}

export interface ElectronOpenFileResult {
  canceled: boolean;
  fileName?: string;
  filePath?: string;
  base64Data?: string;
  textData?: string;
  error?: string;
}

declare global {
  interface Window {
    electronAPI?: {
      minimize?: () => void;
      maximize?: () => void;
      close?: () => void;
      resetVmpPath?: () => void;
      saveVmpFile?: (
        defaultName: string,
        content: string,
        options?: {
          silentIfKnown?: boolean;
          forceDialog?: boolean;
          title?: string;
          filters?: Array<{ name: string; extensions: string[] }>;
          preserveLastPath?: boolean;
        }
      ) => Promise<ElectronFileSaveResult | boolean>;
      saveExportFile?: (
        defaultName: string,
        base64Data: string,
        mimeType?: string
      ) => Promise<ElectronFileSaveResult | boolean>;
      pickSavePath?: (options: {
        defaultName: string;
        title?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
        preserveLastPath?: boolean;
      }) => Promise<{ canceled: boolean; filePath?: string; fileName?: string; error?: string }>;
      writeSavedFile?: (
        filePath: string,
        base64Data: string,
        preserveLastPath?: boolean
      ) => Promise<{ ok: boolean; filePath?: string; fileName?: string; error?: string }>;
      openFileDialog?: () => Promise<ElectronOpenFileResult>;
      getPrinters?: () => Promise<Array<{ name: string; displayName?: string; isDefault?: boolean; status?: number }>>;
      printHtml?: (payload: {
        html: string;
        deviceName?: string;
        copies?: number;
        color?: boolean;
        landscape?: boolean;
        widthMicrons?: number;
        heightMicrons?: number;
      }) => Promise<{ ok: boolean; error?: string }>;
      onOpenFile?: (
        cb: (content: string, fileName: string, filePath?: string, isVmpack?: boolean) => void
      ) => (() => void) | void;
      recovery?: ElectronRecoveryBridge;
    };
    VectorMasterAndroid?: {
      saveFile?: (fileName: string, base64Data: string, mimeType: string, shareAfterSave: boolean) => string;
      closeApp?: () => void;
    };
  }
}

interface DocumentTab {
  tabId: string;
  doc: VectorDocument;
  history: HistoryEntry[];
  historyIndex: number;
  selectedIds: string[];
  view: ViewSettings;
  isolatedGroupId: string | null;
  pinned?: boolean;
}

export default function App() {
  const editor = useVectorEditor();
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 768);
  const [isHomeView, setIsHomeView] = useState<boolean>(false);
  const [isolatedGroupId, setIsolatedGroupId] = useState<string | null>(null);
  const [virtualShift, setVirtualShift] = useState<boolean>(false);
  const [virtualAlt, setVirtualAlt] = useState<boolean>(false);
  const [activeSwatchTarget, setActiveSwatchTarget] = useState<'fill' | 'stroke'>('fill');
  const [tabs, setTabs] = useState<DocumentTab[]>(() => [
    {
      tabId: editor.doc.id,
      doc: editor.doc,
      history: editor.history,
      historyIndex: editor.historyIndex,
      selectedIds: editor.selectedIds,
      view: editor.view,
      isolatedGroupId: null,
    },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(editor.doc.id);

  const [presetModal, setPresetModal] = useState<{ open: boolean; tab: 'templates' | 'documents' | 'projects' }>({
    open: false,
    tab: 'documents',
  });
  const [studioModal, setStudioModal] = useState<StudioModalType>(null);
  const [qrModalState, setQrModalState] = useState<{ open: boolean; targetPosition: { x: number; y: number } | null }>({
    open: false,
    targetPosition: null,
  });
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false);
  const [recolorModalOpen, setRecolorModalOpen] = useState<boolean>(false);
  const [cloudModal, setCloudModal] = useState<{ open: boolean; tab: 'history' | 'collab' }>({
    open: false,
    tab: 'history',
  });
  const [collabStatus, setCollabStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [collabRoomId, setCollabRoomId] = useState<string | null>(null);
  const [collabPeers, setCollabPeers] = useState<CollabPeer[]>([]);
  const collabClientRef = useRef<CollabRoomClient | null>(null);
  const undoOwnerGuardRef = useRef(createUndoOwnerGuard('local'));
  const lastSyncedObjectsRef = useRef<Record<string, VectorObject>>({});
  const isRemoteCollabUpdateRef = useRef(false);
  const [universalDialog, setUniversalDialog] = useState<
    | { kind: 'transform'; initialTab: TransformDialogMode }
    | { kind: 'create-shape'; tool: ToolId }
    | null
  >(null);
  const [templateStudio, setTemplateStudio] = useState<{ open: boolean; tab: TemplateStudioTab }>({
    open: false,
    tab: 'fill',
  });
  const [recoverableDoc, setRecoverableDoc] = useState<VectorDocument | null>(null);
  const recoveryCheckedRef = useRef(false);
  const [unifiedExportOpen, setUnifiedExportOpen] = useState<boolean>(false);
  const [studioPrefsOpen, setStudioPrefsOpen] = useState<boolean>(false);
  const [studioPrefs, setStudioPrefs] = useState<StudioPreferences>(() => loadStudioPreferences());
  const [crashSessions, setCrashSessions] = useState<RecoverySessionMeta[]>([]);
  const [crashDialogOpen, setCrashDialogOpen] = useState<boolean>(false);
  const [exitDialogOpen, setExitDialogOpen] = useState<boolean>(false);
  const [saveDialogState, setSaveDialogState] = useState<{
    open: boolean;
    mode: ProjectSaveMode;
    initialName: string;
    initialFormat: ProjectSaveFormat;
    reason?: 'unsupported' | 'iframe-blocked' | 'error';
  }>({
    open: false,
    mode: 'save-as',
    initialName: 'Untitled',
    initialFormat: 'vmp',
  });
  const [crashBusyId, setCrashBusyId] = useState<string | null>(null);
  const [crashError, setCrashError] = useState<string | null>(null);
  const recoveryManagerRef = useRef<CrashRecoverySessionManager | null>(null);
  const recoveryStorageRef = useRef<RecoveryStorageAdapter | null>(null);
  const recoveryRootRef = useRef<string>('recovery/sessions');
  const latestDocRef = useRef<VectorDocument>(editor.doc);
  latestDocRef.current = editor.doc;
  const lastJournaledDocRef = useRef<VectorDocument>(editor.doc);
  const [toolsCollapsed, setToolsCollapsed] = useState<boolean>(false);
  const [toolsLayout, setToolsLayout] = useState<ToolsLayoutMode>(() => {
    try {
      const saved = window.localStorage.getItem('vm_tools_layout_v1');
      if (saved === 'horizontal-rows' || saved === 'vertical') return saved;
    } catch {
      // ignore storage errors
    }
    return 'vertical';
  });
  const handleChangeToolsLayout = useCallback((mode: ToolsLayoutMode) => {
    setToolsLayout(mode);
    try {
      window.localStorage.setItem('vm_tools_layout_v1', mode);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [panelsCollapsed, setPanelsCollapsed] = useState<boolean>(false);
  const [panelDockSide, setPanelDockSide] = useState<'left' | 'right'>('right');
  const [panelFloating, setPanelFloating] = useState<boolean>(false);
  const [fourSideDock, setFourSideDock] = useState<FourSideDockState>(() => loadFourSideDockState());
  const [toolsDock, setToolsDock] = useState<ToolsDockState>(() => loadToolsDockState());
  const [restorePanelsNonce, setRestorePanelsNonce] = useState<number>(0);
  const workspaceContainerRef = useRef<HTMLDivElement | null>(null);
  const [activePanelDrag, setActivePanelDrag] = useState<{
    panelId: PanelId;
    label: string;
    kind: 'docked' | 'floating';
    cursorX: number;
    cursorY: number;
    hoveredZone: DockDropZone | null;
    originPos?: { x: number; y: number };
    grabOffsetX: number;
    grabOffsetY: number;
  } | null>(null);
  const [toolbarSnapZone, setToolbarSnapZone] = useState<DockSide | null>(null);
  const activePanelDragRef = useRef(activePanelDrag);
  activePanelDragRef.current = activePanelDrag;
  const fourSideDockRef = useRef(fourSideDock);
  fourSideDockRef.current = fourSideDock;

  useEffect(() => {
    saveFourSideDockState(fourSideDock);
  }, [fourSideDock]);

  useEffect(() => {
    saveToolsDockState(toolsDock);
  }, [toolsDock]);

  const isDraggingPanel = Boolean(activePanelDrag);
  useEffect(() => {
    if (!isDraggingPanel) return;
    let rafId: number | null = null;
    let latestX = 0;
    let latestY = 0;
    let snappedZone: DockSide | null = null;
    let didMove = false;
    const startDragState = activePanelDragRef.current;
    const startX = startDragState?.cursorX ?? 0;
    const startY = startDragState?.cursorY ?? 0;

    const getViewportRect = () => ({
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    });

    const flushMove = () => {
      rafId = null;
      const drag = activePanelDragRef.current;
      if (!drag) return;
      const win = fourSideDockRef.current.floating.find((f) => f.panelId === drag.panelId);
      const boxW = win?.width ?? DEFAULT_FLOATING_PANEL_WIDTH;
      const boxH = win?.shaded ? 36 : win?.height ?? DEFAULT_FLOATING_PANEL_HEIGHT;
      const rawX = latestX - drag.grabOffsetX;
      const rawY = latestY - drag.grabOffsetY;
      const vpRect = getViewportRect();
      const canSnap = drag.kind === 'floating' || Math.hypot(latestX - startX, latestY - startY) >= 24;
      const nextPos = canSnap
        ? computeMagneticEdgeSnap(rawX, rawY, boxW, boxH, vpRect, latestX, latestY, snappedZone)
        : {
            x: Math.max(0, Math.min(window.innerWidth - 64, rawX)),
            y: Math.max(0, Math.min(window.innerHeight - 36, rawY)),
            snappedZone: null as DockSide | null,
          };
      if (nextPos.snappedZone !== snappedZone) {
        snappedZone = nextPos.snappedZone;
        setActivePanelDrag((prev) =>
          prev ? { ...prev, hoveredZone: nextPos.snappedZone } : null
        );
      }
      setFourSideDock((prev) =>
        updateFloatingPanelBounds(prev, drag.panelId, { x: nextPos.x, y: nextPos.y })
      );
    };

    const onMove = (ev: PointerEvent) => {
      const drag = activePanelDragRef.current;
      if (!drag) return;
      if (!didMove && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 2) {
        didMove = true;
      }
      latestX = ev.clientX;
      latestY = ev.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushMove);
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      const drag = activePanelDragRef.current;
      if (!drag) {
        setActivePanelDrag(null);
        return;
      }
      const vpRect = getViewportRect();
      const detected: DockDropZone =
        snappedZone ??
        detectDockDropZone(ev.clientX, ev.clientY, vpRect) ??
        'float';
      const dropZone: DockDropZone = didMove ? detected : 'float';

      if (dropZone !== 'float') {
        setFourSideDock((prev) => movePanelToDockZone(prev, drag.panelId, dropZone));
        if (dropZone === 'left' || dropZone === 'right') {
          setPanelDockSide(dropZone);
        }
        editor.setActiveRightPanel(drag.panelId);
      } else if (didMove) {
        const rawX = Math.max(0, Math.min(window.innerWidth - 64, ev.clientX - drag.grabOffsetX));
        const rawY = Math.max(0, Math.min(window.innerHeight - 36, ev.clientY - drag.grabOffsetY));
        setFourSideDock((prev) =>
          updateFloatingPanelBounds(prev, drag.panelId, { x: rawX, y: rawY })
        );
      }
      setActivePanelDrag(null);
    };

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        const drag = activePanelDragRef.current;
        if (drag?.kind === 'floating' && drag.originPos) {
          const ox = drag.originPos.x;
          const oy = drag.originPos.y;
          setFourSideDock((prev) =>
            updateFloatingPanelBounds(prev, drag.panelId, { x: ox, y: oy })
          );
        }
        setActivePanelDrag(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [isDraggingPanel, editor]);

  const handleMovePanelToZone = useCallback(
    (panelId: PanelId, zone: DockDropZone, floatPos?: { x: number; y: number }) => {
      setFourSideDock((prev) => movePanelToDockZone(prev, panelId, zone, floatPos));
      if (zone === 'left' || zone === 'right') {
        setPanelDockSide(zone);
      }
      editor.setActiveRightPanel(panelId);
    },
    [editor]
  );

  const handleStartPanelDrag = useCallback(
    (
      panelId: PanelId,
      label: string,
      clientX: number,
      clientY: number,
      kind: 'docked' | 'floating' = 'docked',
      originPos?: { x: number; y: number }
    ) => {
      const grabOffsetX = kind === 'floating' && originPos ? clientX - originPos.x : 140;
      const grabOffsetY = kind === 'floating' && originPos ? clientY - originPos.y : 20;
      const startX = Math.max(8, Math.min(window.innerWidth - 120, clientX - grabOffsetX));
      const startY = Math.max(40, Math.min(window.innerHeight - 60, clientY - grabOffsetY));

      if (kind === 'docked') {
        setFourSideDock((prev) =>
          bringFloatingPanelToFront(
            movePanelToDockZone(prev, panelId, 'float', { x: startX, y: startY }),
            panelId
          )
        );
      } else {
        setFourSideDock((prev) => bringFloatingPanelToFront(prev, panelId));
      }

      setActivePanelDrag({
        panelId,
        label,
        kind,
        cursorX: clientX,
        cursorY: clientY,
        hoveredZone: null,
        originPos,
        grabOffsetX,
        grabOffsetY,
      });
    },
    []
  );

  const handleResetAllDocks = useCallback(() => {
    setFourSideDock(createDefaultFourSideDockState('right'));
    setPanelDockSide('right');
    setPanelsCollapsed(false);
    setPanelFloating(false);
  }, []);

  const handleRestoreAllPanels = useCallback(() => {
    setFourSideDock(createDefaultFourSideDockState('right'));
    setToolsDock(createDefaultToolsDockState());
    setToolsLayout('vertical');
    setToolsCollapsed(false);
    setPanelDockSide('right');
    setPanelsCollapsed(false);
    setPanelFloating(false);
    setRibbonCollapsed(false);
    setModularToolbars(DEFAULT_MODULAR_TOOLBARS);
    saveModularToolbarsState(DEFAULT_MODULAR_TOOLBARS);
    try {
      window.localStorage.setItem('vm_tools_layout_v1', 'vertical');
      window.localStorage.removeItem('vm_dock_layout_v1');
      window.localStorage.setItem('vm_dock_pinned_v1', 'true');
      window.localStorage.setItem('vm_dock_rail_twocol_v1', 'false');
    } catch {
      // ignore storage errors
    }
    setRestorePanelsNonce((n) => n + 1);
    editor.setActiveRightPanel('layers');
    editor.setStatusMessage('All panels restored to default arrangement');
  }, [editor]);

  const handleChangeToolsDockPosition = useCallback(
    (dock: ToolsDockSide, pos?: { x: number; y: number }) => {
      setToolsDock((prev) => ({
        ...prev,
        dock,
        ...(pos ? { x: Math.max(0, Math.round(pos.x)), y: Math.max(0, Math.round(pos.y)) } : {}),
      }));
      if (dock === 'top' || dock === 'bottom') {
        setToolsLayout('horizontal-rows');
        try {
          window.localStorage.setItem('vm_tools_layout_v1', 'horizontal-rows');
        } catch {
          // ignore storage errors
        }
      } else if (dock === 'left' || dock === 'right') {
        setToolsLayout('vertical');
        try {
          window.localStorage.setItem('vm_tools_layout_v1', 'vertical');
        } catch {
          // ignore storage errors
        }
      } else if (dock === 'float') {
        setToolsCollapsed(false);
      }
      editor.setStatusMessage(
        dock === 'float'
          ? 'Tools panel floating (drag edge to resize or snap back to dock)'
          : `Tools panel docked to ${dock.charAt(0).toUpperCase() + dock.slice(1)}`
      );
    },
    [editor]
  );

  const handleChangeToolsFloatingBounds = useCallback(
    (patch: { x?: number; y?: number; width?: number; height?: number }) => {
      setToolsDock((prev) => ({
        ...prev,
        ...(patch.x !== undefined ? { x: Math.max(0, Math.round(patch.x)) } : {}),
        ...(patch.y !== undefined ? { y: Math.max(0, Math.round(patch.y)) } : {}),
        ...(patch.width !== undefined ? { width: Math.max(48, Math.min(280, Math.round(patch.width))) } : {}),
        ...(patch.height !== undefined ? { height: Math.max(220, Math.min(920, Math.round(patch.height))) } : {}),
      }));
    },
    []
  );

  const handleUpdateFloatingBounds = useCallback(
    (panelId: PanelId, patch: { x?: number; y?: number; width?: number; height?: number }) => {
      setFourSideDock((prev) => updateFloatingPanelBounds(prev, panelId, patch));
    },
    []
  );

  const handleBringFloatingToFront = useCallback((panelId: PanelId) => {
    setFourSideDock((prev) => bringFloatingPanelToFront(prev, panelId));
  }, []);

  const handleToggleFloatingShade = useCallback((panelId: PanelId) => {
    setFourSideDock((prev) => ({
      ...prev,
      floating: prev.floating.map((f) =>
        f.panelId === panelId ? { ...f, shaded: !f.shaded } : f
      ),
    }));
  }, []);

  const handleSetDockSize = useCallback((side: DockSide, size: number) => {
    setFourSideDock((prev) => ({
      ...prev,
      sizes: { ...prev.sizes, [side]: size },
    }));
  }, []);

  const handleSetDockCollapsed = useCallback((side: DockSide, collapsed: boolean) => {
    setFourSideDock((prev) => ({
      ...prev,
      collapsed: { ...prev.collapsed, [side]: collapsed },
    }));
    if (side === panelDockSide) setPanelsCollapsed(collapsed);
  }, [panelDockSide]);

  const handleSetDockPinned = useCallback((side: DockSide, pinned: boolean) => {
    setFourSideDock((prev) => ({
      ...prev,
      pinned: { ...prev.pinned, [side]: pinned },
    }));
  }, []);

  const handleSetDockActiveTab = useCallback((side: DockSide, panelId: PanelId) => {
    setFourSideDock((prev) => ({
      ...prev,
      activeTab: { ...prev.activeTab, [side]: panelId },
    }));
  }, []);

  const [ribbonCollapsed, setRibbonCollapsed] = useState<boolean>(false);
  const [transparencyGrid, setTransparencyGrid] = useState<boolean>(false);
  const [layoutViewMode, setLayoutViewMode] = useState<'model' | 'layout'>('model');
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
  const [notifications, setNotifications] = useState<Array<{ id: string; text: string; time: string }>>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [openFileDialog, setOpenFileDialog] = useState<{ open: boolean; mode: 'open' | 'import' }>({
    open: false,
    mode: 'open',
  });
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [windowManagerOpen, setWindowManagerOpen] = useState(false);
  const [shortcutManagerOpen, setShortcutManagerOpen] = useState(false);
  const [softProofOpen, setSoftProofOpen] = useState(false);
  const [documentHealthOpen, setDocumentHealthOpen] = useState(false);
  const [pendingHealthZoomId, setPendingHealthZoomId] = useState<string | null>(null);
  const [softProofEnabled, setSoftProofEnabled] = useState(false);
  const [softProofProfile, setSoftProofProfile] = useState<SoftProofProfile>('swop-v2');
  const [gamutOverlayEnabled, setGamutOverlayEnabled] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);
  const studioEngines = useStudioEngines(
    editor.doc,
    editor.historyIndex,
    editor.history[editor.historyIndex]?.label
  );
  const documentHealthReport = useMemo(() => analyzeDocumentHealth(editor.doc), [editor.doc]);
  const softProofReport = useMemo(
    () => (softProofEnabled || gamutOverlayEnabled ? analyzeDocumentSoftProof(editor.doc, softProofProfile) : null),
    [editor.doc, softProofEnabled, gamutOverlayEnabled, softProofProfile]
  );
  const gamutWarningIds = useMemo(
    () => (gamutOverlayEnabled && softProofReport ? Array.from(new Set(softProofReport.issues.map((i) => i.objectId))) : []),
    [gamutOverlayEnabled, softProofReport]
  );
  useEffect(() => {
    if (!pendingHealthZoomId) return;
    if (editor.selectedIds.includes(pendingHealthZoomId)) {
      editor.zoomToSelection();
      setPendingHealthZoomId(null);
    }
  }, [pendingHealthZoomId, editor.selectedIds, editor.zoomToSelection]);
  useEffect(() => {
    document.documentElement.classList.toggle('vm-high-contrast', highContrast);
  }, [highContrast]);

  // Multi-monitor pop-out panel BroadcastChannel live sync
  const popoutChannelRef = useRef<BroadcastChannel | null>(null);
  const popoutSnapshotRef = useRef<PopoutStateSnapshot | null>(null);
  popoutSnapshotRef.current = {
    docName: editor.doc.name || 'Untitled',
    objectCount: Object.keys(editor.doc.objects).length,
    selectedCount: editor.selectedIds.length,
    layerNames: editor.doc.layers.map((l) => ({
      id: l.id,
      name: l.name,
      visible: l.visible,
      locked: l.locked,
    })),
    artboardNames: editor.doc.artboards.map((a) => ({
      id: a.id,
      name: a.name,
      width: a.width,
      height: a.height,
    })),
    activeArtboardId: editor.doc.activeArtboardId,
    swatches: editor.doc.swatches.slice(0, 24).map((s) => ({ id: s.id, name: s.name, color: s.color })),
    zoom: editor.view.zoom,
    historyIndex: editor.historyIndex,
    historyLength: editor.history.length,
    updatedAt: Date.now(),
  };
  useEffect(() => {
    const ch = openPopoutChannel();
    if (!ch) return;
    popoutChannelRef.current = ch;
    const onMsg = (ev: MessageEvent<PopoutMessage>) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === 'request-snapshot' && popoutSnapshotRef.current) {
        ch.postMessage({ type: 'snapshot', snapshot: popoutSnapshotRef.current } satisfies PopoutMessage);
      } else if (msg.type === 'command') {
        if (msg.action === 'undo') editor.undo();
        else if (msg.action === 'redo') editor.redo();
        else if (msg.action === 'zoom-fit') editor.zoomToFit();
        else if (msg.action === 'toggle-layer-visible' && msg.targetId) {
          editor.commitDoc((d) => {
            const l = d.layers.find((x) => x.id === msg.targetId);
            if (l) l.visible = !l.visible;
          }, 'Toggle Layer Visibility');
        } else if (msg.action === 'toggle-layer-lock' && msg.targetId) {
          editor.commitDoc((d) => {
            const l = d.layers.find((x) => x.id === msg.targetId);
            if (l) l.locked = !l.locked;
          }, 'Toggle Layer Lock');
        } else if (msg.action === 'select-artboard' && msg.targetId) {
          editor.commitDoc((d) => {
            d.activeArtboardId = msg.targetId!;
          }, 'Select Artboard');
        }
      }
    };
    ch.addEventListener('message', onMsg);
    return () => {
      ch.removeEventListener('message', onMsg);
      ch.close();
      popoutChannelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (popoutChannelRef.current && popoutSnapshotRef.current) {
      popoutChannelRef.current.postMessage({
        type: 'snapshot',
        snapshot: popoutSnapshotRef.current,
      } satisfies PopoutMessage);
    }
  }, [editor.doc, editor.selectedIds.length, editor.view.zoom, editor.historyIndex, editor.history.length]);
  // Automatically broadcast local object deltas to connected live collaboration room
  useEffect(() => {
    const client = collabClientRef.current;
    if (!client || collabStatus !== 'connected') {
      lastSyncedObjectsRef.current = editor.doc.objects;
      return;
    }
    if (isRemoteCollabUpdateRef.current) {
      isRemoteCollabUpdateRef.current = false;
      lastSyncedObjectsRef.current = editor.doc.objects;
      return;
    }
    const prevObjs = lastSyncedObjectsRef.current;
    const currObjs = editor.doc.objects;
    if (prevObjs === currObjs) return;

    const timer = window.setTimeout(() => {
      const liveClient = collabClientRef.current;
      if (!liveClient) return;
      for (const [id, obj] of Object.entries(currObjs)) {
        if (prevObjs[id] !== obj) {
          liveClient.upsertObject(obj);
        }
      }
      for (const id of Object.keys(prevObjs)) {
        if (!(id in currObjs)) {
          liveClient.deleteObject(id);
        }
      }
      lastSyncedObjectsRef.current = currObjs;
    }, 120);
    return () => window.clearTimeout(timer);
  }, [editor.doc.objects, collabStatus]);
  const pushToast = useCallback(
    (message: string, variant: ToastItem['variant'] = 'info', title?: string) => {
      const id = `toast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, message, variant, title }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, variant === 'error' ? 5500 : 3200);
    },
    []
  );
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [hoveredTabPreview, setHoveredTabPreview] = useState<{
    tabId: string;
    name: string;
    svgUrl: string;
    width: number;
    height: number;
    objCount: number;
    colorMode: string;
    left: number;
    top: number;
  } | null>(null);
  const [modularToolbars, setModularToolbars] = useState<ModularToolbarsState>(() =>
    typeof window !== 'undefined'
      ? loadModularToolbarsState()
      : {
          drawing: { visible: false, dock: 'left', x: 96, y: 170, hiddenItems: [] },
          modify: { visible: false, dock: 'left', x: 150, y: 170, hiddenItems: [] },
          annotation: { visible: false, dock: 'left', x: 204, y: 170, hiddenItems: [] },
        }
  );
  const handleChangeModularToolbar = useCallback(
    (id: ModularToolbarId, next: Partial<ModularToolbarConfig>) => {
      setModularToolbars((prev) => {
        const updated: ModularToolbarsState = {
          ...prev,
          [id]: { ...prev[id], ...next },
        };
        saveModularToolbarsState(updated);
        return updated;
      });
    },
    []
  );
  const handleToggleModularToolbar = useCallback((id: ModularToolbarId) => {
    setModularToolbars((prev) => {
      const updated: ModularToolbarsState = {
        ...prev,
        [id]: { ...prev[id], visible: !prev[id].visible },
      };
      saveModularToolbarsState(updated);
      return updated;
    });
  }, []);
  const togglePinTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const next = prev.map((t) => (t.tabId === tabId ? { ...t, pinned: !t.pinned } : t));
      return [...next.filter((t) => t.pinned), ...next.filter((t) => !t.pinned)];
    });
  }, []);
  const reorderTabs = useCallback((sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setTabs((prev) => {
      const srcIdx = prev.findIndex((t) => t.tabId === sourceId);
      const tgtIdx = prev.findIndex((t) => t.tabId === targetId);
      if (srcIdx === -1 || tgtIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(srcIdx, 1);
      copy.splice(tgtIdx, 0, moved);
      return [...copy.filter((t) => t.pinned), ...copy.filter((t) => !t.pinned)];
    });
  }, []);
  const lastNotifRef = useRef<string>('');
  useEffect(() => {
    const msg = editor.statusMessage?.trim();
    if (!msg || msg === lastNotifRef.current) return;
    lastNotifRef.current = msg;
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setNotifications((prev) => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: msg, time }, ...prev].slice(0, 25));
    const lower = msg.toLowerCase();
    if (lower.includes('saved') || lower.includes('exported') || lower.includes('restored') || lower.includes('applied')) {
      pushToast(msg, 'success');
    } else if (lower.includes('error') || lower.includes('failed') || lower.includes('invalid') || lower.includes('unable')) {
      pushToast(msg, 'error');
    } else if (lower.includes('warning') || lower.includes('conflict') || lower.includes('discarded')) {
      pushToast(msg, 'warning');
    }
  }, [editor.statusMessage, pushToast]);

  // Persist window bounds cleanly on resize
  useEffect(() => {
    let timer: number | null = null;
    const onResize = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void import('./components/WorkspaceWindowManagerModal').then((m) => m.saveWindowBoundsSnapshot());
      }, 450);
    };
    window.addEventListener('resize', onResize);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  const [customFontFamilies, setCustomFontFamilies] = useState<string[]>([]);
  const [activeEditingMode, setActiveEditingMode] = useState<EditingMode>(() => {
    try {
      const saved = window.localStorage.getItem('vm_editing_mode_v1');
      if (
        saved === 'vector' ||
        saved === 'text' ||
        saved === 'pixel_trace' ||
        saved === 'layout' ||
        saved === 'export_prep'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'vector';
  });
  const handleChangeEditingMode = useCallback((mode: EditingMode) => {
    setActiveEditingMode(mode);
    // Auto-show Context-Aware Ribbon when switching Editing Mode (guarded, no loop)
    setRibbonCollapsed(false);
    try {
      window.localStorage.setItem('vm_editing_mode_v1', mode);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [screenMode, setScreenMode] = useState<ScreenMode>('normal');
  const cycleScreenMode = useCallback(() => {
    const next = nextScreenMode(screenMode);
    setScreenMode(next);
    if (next === 'normal') {
      editor.setView((v) => ({ ...v, presentationMode: false }));
      setPanelsCollapsed(false);
      setToolsCollapsed(false);
      editor.setStatusMessage('Screen Mode: Normal');
    } else if (next === 'fullscreen-menus') {
      editor.setView((v) => ({ ...v, presentationMode: false }));
      setPanelsCollapsed(true);
      setToolsCollapsed(true);
      editor.setStatusMessage('Screen Mode: Full Screen with Menus (F)');
    } else {
      editor.setView((v) => ({ ...v, presentationMode: true }));
      editor.setStatusMessage('Screen Mode: Full Screen — Press F or Esc to exit');
    }
  }, [editor, screenMode]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing) return;
      if (e.key === 'f' || e.key === 'F') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
          e.preventDefault();
          cycleScreenMode();
        }
      } else if (e.key === 'Escape' && screenMode === 'fullscreen') {
        setScreenMode('normal');
        editor.setView((v) => ({ ...v, presentationMode: false }));
        setPanelsCollapsed(false);
        setToolsCollapsed(false);
        editor.setStatusMessage('Screen Mode: Normal');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cycleScreenMode, editor, screenMode]);
  const [recentProjects, setRecentProjects] = useState<ProjectSummary[]>([]);
  const lastSelectionRef = useRef<string[]>([]);

  const refreshRecentProjects = useCallback(async () => {
    try {
      const list = await listProjectsFromStore();
      setRecentProjects(list.slice(0, 8));
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  useEffect(() => {
    void refreshRecentProjects();
  }, [refreshRecentProjects]);

  useEffect(() => {
    if (editor.selectedIds.length > 0) {
      lastSelectionRef.current = editor.selectedIds;
    }
  }, [editor.selectedIds]);

  const openVmpInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const importFileObjectRef = useRef<(file: File) => Promise<void>>(async () => {});

  const refreshCustomFonts = useCallback(async () => {
    try {
      const stored = await listCustomFonts();
      const families: string[] = [];
      if (stored.length > 0) {
        const { registerCustomFontBuffer } = await import('./engine/fontOutlineEngine');
        for (const asset of stored) {
          const buf = base64ToArrayBuffer(asset.dataBase64);
          registerCustomFontBuffer(asset.family, buf, asset.weight);
          if (!families.includes(asset.family)) families.push(asset.family);
          if (typeof FontFace !== 'undefined' && document.fonts) {
            try {
              const face = new FontFace(asset.family, buf, { weight: String(asset.weight) });
              await face.load();
              document.fonts.add(face);
            } catch {
              // Keep registered outline buffer even if DOM FontFace fails
            }
          }
        }
      }
      setCustomFontFamilies(families);
    } catch {
      // IndexedDB unavailable in non-browser environment
    }
  }, []);

  useEffect(() => {
    void refreshCustomFonts();
  }, [refreshCustomFonts]);

  useEffect(() => {
    if (recoveryCheckedRef.current) return;
    recoveryCheckedRef.current = true;
    void loadAutosaveRecoveryAsync().then((saved) => {
      if (saved && saved.id !== editor.doc.id && Object.keys(saved.objects).length > 0) {
        setRecoverableDoc(saved);
      }
    });

    // Initialize platform CrashRecoverySessionManager (Electron FS / Android filesDir / Web localStorage)
    const { adapter, platform } = createPlatformRecoveryStorageAdapter(recoveryRootRef.current);
    recoveryStorageRef.current = adapter;
    const manager = new CrashRecoverySessionManager(
      adapter,
      {
        sessionsRootDir: recoveryRootRef.current,
        debounceMs: studioPrefs.fileRecovery.autoSaveDebounceMs || 2000,
        snapshotIntervalMs: Math.max(15_000, (studioPrefs.fileRecovery.autoSaveIntervalSec || 60) * 1000),
        maxJournalLinesBeforeSnapshot: 200,
        keepBackupOnCleanClose: studioPrefs.fileRecovery.keepBackupCopies,
      },
      platform,
      async () => ({
        snapshotJson: JSON.stringify(latestDocRef.current),
        docId: latestDocRef.current.id,
        title: latestDocRef.current.name || 'Untitled',
      })
    );
    recoveryManagerRef.current = manager;

    void (async () => {
      try {
        const unclosed = await manager.detectUnclosedSessions();
        if (unclosed.length > 0) {
          setCrashSessions(unclosed);
          setCrashDialogOpen(true);
        }
        await manager.dispatch({
          type: 'SESSION_OPEN',
          docId: latestDocRef.current.id,
          title: latestDocRef.current.name || 'Untitled',
          appVersion: '1.0.0',
          schemaVersion: '1.0.0',
        });
      } catch {
        // Non-fatal in restricted storage environments
      }
    })();

    const onBeforeUnload = () => {
      void manager.dispatch({ type: 'CLEAN_CLOSE' });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      manager.dispose();
      recoveryManagerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Append lightweight journal entries as document edits occur
  useEffect(() => {
    const manager = recoveryManagerRef.current;
    if (!manager || !manager.ctx.sessionId) return;
    if (lastJournaledDocRef.current === editor.doc) return;
    lastJournaledDocRef.current = editor.doc;
    void manager.dispatch({
      type: 'COMMAND_COMMITTED',
      commandId: `cmd_${Date.now()}`,
      commandType: 'DOC_SNAPSHOT_UPDATE',
      summary: {
        name: editor.doc.name,
        objectCount: Object.keys(editor.doc.objects).length,
      },
      timestamp: Date.now(),
    });
  }, [editor.doc]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Keep active tab snapshot synchronized with editor state (doc, history, selection, view, isolation)
  useEffect(() => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.tabId === activeTabId);
      if (idx === -1) return prev;
      const current = prev[idx];
      if (
        current.doc === editor.doc &&
        current.history === editor.history &&
        current.historyIndex === editor.historyIndex &&
        current.selectedIds === editor.selectedIds &&
        current.view === editor.view &&
        current.isolatedGroupId === isolatedGroupId
      ) {
        return prev;
      }
      const updated = [...prev];
      updated[idx] = {
        ...current,
        doc: editor.doc,
        history: editor.history,
        historyIndex: editor.historyIndex,
        selectedIds: editor.selectedIds,
        view: editor.view,
        isolatedGroupId,
      };
      return updated;
    });
  }, [activeTabId, editor.doc, editor.history, editor.historyIndex, editor.selectedIds, editor.view, isolatedGroupId]);

  // Clear isolation mode automatically if the isolated group was deleted or undone
  useEffect(() => {
    if (isolatedGroupId && !editor.doc.objects[isolatedGroupId]) {
      setIsolatedGroupId(null);
    }
  }, [editor.doc.objects, isolatedGroupId]);

  const { hydrateTabState, setStatusMessage } = editor;

  const openDocumentInTab = useCallback(
    (newDoc: VectorDocument, label?: string) => {
      const existing = tabs.find((t) => t.doc.id === newDoc.id);
      if (existing) {
        setTabs((prev) =>
          prev.map((t) =>
            t.tabId === activeTabId
              ? {
                  ...t,
                  doc: editor.doc,
                  history: editor.history,
                  historyIndex: editor.historyIndex,
                  selectedIds: editor.selectedIds,
                  view: editor.view,
                  isolatedGroupId,
                }
              : t
          )
        );
        setActiveTabId(existing.tabId);
        const docToLoad = existing.tabId === activeTabId ? newDoc : existing.doc;
        hydrateTabState({
          doc: docToLoad,
          history: existing.history,
          historyIndex: existing.historyIndex,
          selectedIds: existing.selectedIds,
          view: existing.view,
        });
        setIsolatedGroupId(existing.isolatedGroupId ?? null);
        setStatusMessage(label ?? `Opened "${docToLoad.name}"`);
      } else {
        const newTabId = nextId('tab');
        const initHist: HistoryEntry[] = [
          {
            id: nextId('hist'),
            label: label ?? newDoc.name,
            timestamp: Date.now(),
            snapshot: structuredClone(newDoc),
          },
        ];
        const targetAb = newDoc.artboards.find((a) => a.id === newDoc.activeArtboardId) ?? newDoc.artboards[0];
        const canvasEl = document.querySelector('[data-vm-canvas-viewport="true"]');
        const canvasRect = canvasEl?.getBoundingClientRect();
        const rulerOffset = editor.view.showRulers ? 24 : 0;
        const vp =
          canvasRect && canvasRect.width >= 120 && canvasRect.height >= 120
            ? { width: Math.max(120, canvasRect.width - rulerOffset), height: Math.max(120, canvasRect.height - rulerOffset) }
            : estimateCanvasViewportSize(window.innerWidth, window.innerHeight, editor.preferences.workspaceMode, editor.view.showRulers);
        const centered = targetAb
          ? computeCenteredArtboardView(targetAb, vp.width, vp.height)
          : { zoom: 0.62, panX: 0, panY: 0 };
        const freshView: ViewSettings = { ...editor.view, zoom: centered.zoom, panX: 0, panY: 0 };
        setTabs((prev) => [
          ...prev.map((t) =>
            t.tabId === activeTabId
              ? {
                  ...t,
                  doc: editor.doc,
                  history: editor.history,
                  historyIndex: editor.historyIndex,
                  selectedIds: editor.selectedIds,
                  view: editor.view,
                  isolatedGroupId,
                }
              : t
          ),
          {
            tabId: newTabId,
            doc: newDoc,
            history: initHist,
            historyIndex: 0,
            selectedIds: [],
            view: freshView,
            isolatedGroupId: null,
          },
        ]);
        setActiveTabId(newTabId);
        hydrateTabState({
          doc: newDoc,
          history: initHist,
          historyIndex: 0,
          selectedIds: [],
          view: freshView,
        });
        setIsolatedGroupId(null);
        setStatusMessage(label ?? `Opened "${newDoc.name}"`);
      }
      setIsHomeView(false);
    },
    [
      activeTabId,
      editor.doc,
      editor.history,
      editor.historyIndex,
      editor.preferences.workspaceMode,
      editor.selectedIds,
      editor.view,
      hydrateTabState,
      isolatedGroupId,
      setStatusMessage,
      tabs,
    ]
  );

  const switchToTab = useCallback(
    (targetTabId: string) => {
      if (targetTabId === activeTabId) {
        setIsHomeView(false);
        return;
      }
      const target = tabs.find((t) => t.tabId === targetTabId);
      if (!target) return;
      setTabs((prev) =>
        prev.map((t) =>
          t.tabId === activeTabId
            ? {
                ...t,
                doc: editor.doc,
                history: editor.history,
                historyIndex: editor.historyIndex,
                selectedIds: editor.selectedIds,
                view: editor.view,
                isolatedGroupId,
              }
            : t
        )
      );
      setActiveTabId(targetTabId);
      hydrateTabState({
        doc: target.doc,
        history: target.history,
        historyIndex: target.historyIndex,
        selectedIds: target.selectedIds,
        view: target.view,
      });
      setIsolatedGroupId(target.isolatedGroupId ?? null);
      setIsHomeView(false);
    },
    [
      activeTabId,
      editor.doc,
      editor.history,
      editor.historyIndex,
      editor.selectedIds,
      editor.view,
      hydrateTabState,
      isolatedGroupId,
      tabs,
    ]
  );

  const finalizeCloseTab = useCallback(
    (targetTabId: string) => {
      const remaining = tabs.filter((t) => t.tabId !== targetTabId);
      if (remaining.length === 0) {
        setTabs([]);
        setIsolatedGroupId(null);
        setIsHomeView(true);
        return;
      }
      setTabs(remaining);
      if (targetTabId === activeTabId) {
        const nextTab = remaining[remaining.length - 1];
        setActiveTabId(nextTab.tabId);
        hydrateTabState({
          doc: nextTab.doc,
          history: nextTab.history,
          historyIndex: nextTab.historyIndex,
          selectedIds: nextTab.selectedIds,
          view: nextTab.view,
        });
        setIsolatedGroupId(nextTab.isolatedGroupId ?? null);
      }
    },
    [activeTabId, hydrateTabState, tabs]
  );

  const closeTab = useCallback(
    (targetTabId: string) => {
      const targetTab = tabs.find((t) => t.tabId === targetTabId);
      const isDirty = targetTab
        ? targetTabId === activeTabId
          ? editor.historyIndex > 0
          : targetTab.historyIndex > 0
        : false;
      if (isDirty) {
        setPendingCloseTabId(targetTabId);
        return;
      }
      finalizeCloseTab(targetTabId);
    },
    [activeTabId, editor.historyIndex, finalizeCloseTab, tabs]
  );

  const openDocumentInTabRef = useRef(openDocumentInTab);
  openDocumentInTabRef.current = openDocumentInTab;

  // Listen for Windows Explorer .vmp / .vmpack file open via Electron IPC if present
  useEffect(() => {
    const unsubscribe = window.electronAPI?.onOpenFile?.((content, fileName, _filePath, isVmpack) => {
      try {
        if (isVmpack || fileName.toLowerCase().endsWith('.vmpack')) {
          const buf = base64ToArrayBuffer(content);
          const bytes = new Uint8Array(buf);
          const isZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
          if (isZip) {
            void import('./engine/vmpackZipBridge')
              .then(({ unpackVmPackZipToVectorDoc }) => {
                const unpacked = unpackVmPackZipToVectorDoc(bytes);
                openDocumentInTabRef.current(unpacked.doc, `Open ${fileName}`);
                setStatusMessage(
                  unpacked.warnings.length > 0
                    ? `Opened ${fileName} (${unpacked.warnings.length} warning(s))`
                    : `Opened ${fileName} (.vmpack archive)`
                );
              })
              .catch((err) => {
                setStatusMessage(err instanceof Error ? err.message : 'Failed to open .vmpack archive.');
              });
            return;
          }
          const text = new TextDecoder().decode(bytes);
          void import('./engine/vmPackage')
            .then(({ parseVmPackage }) => {
              const res = parseVmPackage(text);
              openDocumentInTabRef.current(res.doc, `Open ${fileName}`);
            })
            .catch((err) => {
              setStatusMessage(err instanceof Error ? err.message : 'Failed to open .vmpack package.');
            });
          return;
        }
        void import('./import/fileImporter')
          .then(({ validateVmpProject }) => {
            const parsed = validateVmpProject(content);
            openDocumentInTabRef.current(parsed, `Open ${fileName}`);
          })
          .catch((err) => {
            setStatusMessage(err instanceof Error ? err.message : 'Failed to open project file.');
          });
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Failed to open project file.');
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [setStatusMessage]);

  const triggerNativeOpenOrInput = useCallback(
    async (inputRef: React.RefObject<HTMLInputElement | null>, vmpOnly = false) => {
      if (window.electronAPI?.openFileDialog) {
        try {
          const res = await window.electronAPI.openFileDialog();
          if (res.canceled || !res.fileName) return;
          if (vmpOnly && res.textData && res.fileName.toLowerCase().endsWith('.vmp')) {
            try {
              const { validateVmpProject } = await import('./import/fileImporter');
              const parsed = validateVmpProject(res.textData);
              openDocumentInTab(parsed, `Open ${res.fileName}`);
            } catch (err) {
              setStatusMessage(err instanceof Error ? err.message : 'Invalid .vmp file');
            }
            return;
          }
          if (res.base64Data) {
            const binStr = atob(res.base64Data);
            const bytes = new Uint8Array(binStr.length);
            for (let i = 0; i < binStr.length; i++) {
              bytes[i] = binStr.charCodeAt(i);
            }
            const file = new File([bytes], res.fileName);
            await importFileObjectRef.current(file);
            return;
          }
        } catch (err) {
          setStatusMessage(err instanceof Error ? err.message : 'Unable to open file dialog.');
          return;
        }
      }
      inputRef.current?.click();
    },
    [openDocumentInTab, setStatusMessage]
  );

  const swapDefaultOrSelectionColors = useCallback(() => {
    if (editor.selectedObjects.length > 0) {
      editor.updateSelectedObjects(
        (o) => ({
          fill: { type: o.stroke.type, color: o.stroke.color, gradientId: o.stroke.gradientId },
          stroke: {
            ...o.stroke,
            type: o.fill.type === 'mesh' || o.fill.type === 'pattern' ? 'solid' : o.fill.type,
            color: o.fill.color,
            gradientId: o.fill.type === 'gradient' ? o.fill.gradientId : undefined,
            width: Math.max(1, o.stroke.width),
          },
        }),
        'Swap Fill & Stroke'
      );
    } else {
      editor.setToolOptions((p) => ({
        ...p,
        defaultFill: p.defaultStroke,
        defaultStroke: p.defaultFill,
        defaultFillNone: Boolean(p.defaultStrokeNone),
        defaultStrokeNone: Boolean(p.defaultFillNone),
      }));
    }
  }, [editor]);

  const resetDefaultColors = useCallback(() => {
    editor.setToolOptions((p) => ({
      ...p,
      defaultFill: '#FFFFFF',
      defaultStroke: '#0F172A',
      defaultFillNone: false,
      defaultStrokeNone: false,
    }));
    if (editor.selectedIds.length > 0) {
      editor.updateSelectedObjects(
        (o) => ({
          fill: { type: 'solid', color: '#FFFFFF' },
          stroke: { ...o.stroke, type: 'solid', color: '#0F172A', width: Math.max(1, o.stroke.width) },
        }),
        'Default Fill & Stroke'
      );
    }
  }, [editor]);

  const setNoneColor = useCallback(
    (target: 'fill' | 'stroke') => {
      if (target === 'fill') {
        editor.setToolOptions((p) => ({ ...p, defaultFillNone: true }));
        if (editor.selectedIds.length > 0) {
          editor.updateSelectedObjects((o) => ({ fill: { type: 'none', color: o.fill.color } }), 'No Fill');
        }
      } else {
        editor.setToolOptions((p) => ({ ...p, defaultStrokeNone: true }));
        if (editor.selectedIds.length > 0) {
          editor.updateSelectedObjects((o) => ({ stroke: { ...o.stroke, type: 'none', width: 0 } }), 'No Stroke');
        }
      }
    },
    [editor]
  );

  const handleChangeFill = useCallback(
    (color: string) => {
      editor.setToolOptions((p) => ({ ...p, defaultFill: color, defaultFillNone: false }));
      if (editor.selectedIds.length > 0) {
        editor.updateSelectedObjects({ fill: { type: 'solid', color } }, 'Fill Color');
      }
    },
    [editor]
  );

  const handleChangeStroke = useCallback(
    (color: string) => {
      editor.setToolOptions((p) => ({ ...p, defaultStroke: color, defaultStrokeNone: false }));
      if (editor.selectedIds.length > 0) {
        editor.updateSelectedObjects(
          (o) => ({ stroke: { ...o.stroke, type: 'solid', color, width: Math.max(1, o.stroke.width) } }),
          'Stroke Color'
        );
      }
    },
    [editor]
  );

  const handleOpenColorPanel = useCallback(() => {
    editor.focusPanel('color');
  }, [editor]);

  const handleApplyQuickGradient = useCallback(() => {
    if (GRADIENT_PRESETS[0]) editor.applyGradientPreset(GRADIENT_PRESETS[0]);
    editor.focusPanel('gradient');
  }, [editor]);

  const handleChangeDrawMode = useCallback(
    (mode: DrawMode) => {
      editor.setToolOptions((p) => ({ ...p, drawMode: mode }));
      const label =
        mode === 'normal' ? 'Draw Normal' : mode === 'behind' ? 'Draw Behind' : 'Draw Inside (Clipping Group)';
      editor.setStatusMessage(`Drawing Mode: ${label}`);
    },
    [editor]
  );

  const handleChangeDefaultFill = useCallback(
    (hex: string | null) =>
      editor.setToolOptions((p) =>
        hex === null ? { ...p, defaultFillNone: true } : { ...p, defaultFill: hex, defaultFillNone: false }
      ),
    [editor]
  );

  const handleChangeDefaultStroke = useCallback(
    (hex: string | null) =>
      editor.setToolOptions((p) =>
        hex === null ? { ...p, defaultStrokeNone: true } : { ...p, defaultStroke: hex, defaultStrokeNone: false }
      ),
    [editor]
  );

  const handleChangeDefaultStrokeWidth = useCallback(
    (w: number) => editor.setToolOptions((p) => ({ ...p, strokeWidth: w, defaultStrokeNone: w === 0 })),
    [editor]
  );

  const handleChangeDockSide = useCallback((side: 'left' | 'right') => {
    setPanelDockSide(side);
    setPanelsCollapsed(false);
    setPanelFloating(false);
    setFourSideDock(createDefaultFourSideDockState(side));
  }, []);

  const handleTogglePanelsCollapse = useCallback(() => {
    const next = !panelsCollapsed;
    setPanelsCollapsed(next);
    setFourSideDock((prev) => ({
      ...prev,
      collapsed: { ...prev.collapsed, [panelDockSide]: next },
    }));
  }, [panelDockSide, panelsCollapsed]);

  const handleTogglePanelFloating = useCallback(() => {
    const activeId = editor.activeRightPanel;
    const isCurrentlyFloating = fourSideDock.floating.some((f) => f.panelId === activeId);
    setFourSideDock((prev) =>
      movePanelToDockZone(prev, activeId, isCurrentlyFloating ? panelDockSide : 'float')
    );
    setPanelFloating(false);
    setPanelsCollapsed(false);
  }, [editor.activeRightPanel, fourSideDock.floating, panelDockSide]);

  const handleRefreshCustomFontsCallback = useCallback(() => {
    void refreshCustomFonts();
  }, [refreshCustomFonts]);

  const handleOpenPrintModal = useCallback(() => setPrintModalOpen(true), []);
  const handleToggleLiveSync = useCallback(() => editor.setLiveSyncEnabled((v) => !v), [editor]);
  const handleOpenRecolorModal = useCallback(() => setRecolorModalOpen(true), []);

  const buildProjectPayload = useCallback(
    (
      doc: VectorDocument,
      format: ProjectSaveFormat,
      baseName: string,
      extra?: SaveDialogExtraOptions
    ) => buildProjectSavePayload(doc, format, baseName, editor.selectedIds, extra),
    [editor.selectedIds]
  );

  const performLocalSave = useCallback(
    async (mode: ProjectSaveMode) => {
      const doc = latestDocRef.current;
      const defaultFormat: ProjectSaveFormat =
        mode === 'export-vmpack' ? 'vmpack' : mode === 'save-vm' ? 'vm' : 'vmp';
      const defaultBaseName = mode === 'save-copy' ? `${doc.name}-copy` : doc.name;
      const titleMap: Record<ProjectSaveMode, string> = {
        save: 'Save',
        'save-as': 'Save As',
        'save-copy': 'Save a Copy',
        'save-vm': 'Save .vm Package',
        'export-vmpack': 'Export .vmpack Archive',
      };

      // Open the native OS dialog FIRST with all 12 universal formats in "Save as type"
      const res = await saveWithUniversalNativeDialog({
        docId: doc.id,
        baseName: defaultBaseName,
        defaultFormat,
        title: titleMap[mode],
        forceDialog: mode !== 'save',
        preserveLastPath: mode === 'save' || mode === 'save-as',
        allowDirectDownloadFallback: false,
        encodeForFormat: async (chosenFormat) => {
          const payload = await buildProjectPayload(doc, chosenFormat, defaultBaseName);
          return { content: payload.content, mimeType: payload.mimeType };
        },
      });

      if (mode === 'save' || mode === 'save-as') {
        void editor.saveCurrentProject();
      }

      if (res.canceled) {
        editor.setStatusMessage('Save cancelled');
        return;
      }
      if (res.ok) {
        editor.setStatusMessage(`Saved ${res.location || sanitizeSaveFilename(defaultBaseName, res.format || defaultFormat)}`);
        return;
      }
      if (res.needsFallbackDialog) {
        setSaveDialogState({
          open: true,
          mode,
          initialName: defaultBaseName,
          initialFormat: defaultFormat,
          reason: res.fallbackReason,
        });
        return;
      }
      if (res.error) {
        editor.setStatusMessage(res.error);
      }
    },
    [buildProjectPayload, editor]
  );

  const handleConfirmSaveDialog = useCallback(
    async (
      filename: string,
      format: ProjectSaveFormat,
      useNativePickerIfAvailable: boolean,
      extraOptions: SaveDialogExtraOptions,
      targetDirHandle?: LocalFsDirectoryHandle | null
    ) => {
      const doc = latestDocRef.current;
      const mode = saveDialogState.mode;
      setSaveDialogState((prev) => ({ ...prev, open: false }));

      if (targetDirHandle) {
        try {
          const payload = await buildProjectPayload(doc, format, filename, extraOptions);
          const written = await writeFileToDirectoryHandle(
            targetDirHandle,
            payload.filename,
            payload.content,
            payload.mimeType
          );
          if (written.ok) {
            if (mode === 'save' || mode === 'save-as') {
              void editor.saveCurrentProject();
            }
            editor.setStatusMessage(`Saved ${written.filename} directly to "${targetDirHandle.name}"`);
            return;
          }
          editor.setStatusMessage(written.error);
        } catch (err) {
          editor.setStatusMessage(err instanceof Error ? err.message : 'Failed to save to selected folder.');
        }
        return;
      }

      if (useNativePickerIfAvailable) {
        const res = await saveWithUniversalNativeDialog({
          docId: doc.id,
          baseName: filename,
          defaultFormat: format,
          title: 'Save As',
          forceDialog: true,
          preserveLastPath: mode === 'save' || mode === 'save-as',
          allowDirectDownloadFallback: true,
          encodeForFormat: async (chosenFormat) => {
            const payload = await buildProjectPayload(doc, chosenFormat, filename, extraOptions);
            return { content: payload.content, mimeType: payload.mimeType };
          },
        });
        if (mode === 'save' || mode === 'save-as') {
          void editor.saveCurrentProject();
        }
        if (res.canceled) {
          editor.setStatusMessage('Save cancelled');
        } else if (res.ok) {
          editor.setStatusMessage(
            res.method === 'download'
              ? `Downloaded ${res.location || filename} to your Downloads folder`
              : `Saved ${res.location || filename}`
          );
        } else if (res.error) {
          editor.setStatusMessage(res.error);
        }
        return;
      }

      try {
        const payload = await buildProjectPayload(doc, format, filename, extraOptions);
        const dl = await triggerBrowserDownload(payload.content, payload.filename, payload.mimeType);
        if (mode === 'save' || mode === 'save-as') {
          void editor.saveCurrentProject();
        }
        if (dl.ok) {
          editor.setStatusMessage(`Saved ${payload.filename} (${format.toUpperCase()})`);
        }
      } catch (err) {
        editor.setStatusMessage(err instanceof Error ? err.message : 'Failed to save file.');
      }
    },
    [buildProjectPayload, editor, saveDialogState.mode]
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Route configurable shortcuts through keymapEngine first (Electron/WebView safe)
      const kmConfig = applyKeymapOverrides(DEFAULT_KEYMAP_CONFIG, loadUserKeymapOverrides());
      const kmMatch = routeKeyShortcut(
        {
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
        },
        {
          activeMode: 'vector',
          isTextInputFocused: false,
          isModalOpen: Boolean(studioModal || unifiedExportOpen || studioPrefsOpen || crashDialogOpen),
        },
        kmConfig
      );
      if (kmMatch && kmMatch.actionId === 'edit.preferences') {
        if (kmMatch.preventDefault) e.preventDefault();
        setStudioPrefsOpen(true);
        return;
      }

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (collabStatus === 'connected' && editor.selectedIds.length > 0) {
          const safeIds = undoOwnerGuardRef.current.filterSafeUndoIds(editor.selectedIds);
          if (safeIds.length < editor.selectedIds.length) {
            editor.setStatusMessage('Undo skipped: selected object was just edited by a collaborator');
            return;
          }
        }
        editor.undo();
        return;
      }
      if (mod && e.shiftKey && key === 'z') {
        e.preventDefault();
        editor.redo();
        return;
      }
      if (mod && !e.shiftKey && key === 'y') {
        e.preventDefault();
        const next = editor.view.viewMode === 'outline' ? 'preview' : 'outline';
        editor.setView((v) => ({ ...v, viewMode: next }));
        editor.setStatusMessage(next === 'outline' ? 'Outline Mode (Ctrl+Y)' : 'GPU Preview Mode');
        return;
      }
      if (mod && !e.shiftKey && key === 'j') {
        e.preventDefault();
        if (e.altKey) editor.averageSelectedAnchors();
        else editor.joinSelectedPaths();
        return;
      }
      if (mod && key === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          void performLocalSave('save-as');
        } else {
          void performLocalSave('save');
        }
        return;
      }
      if (mod && key === 'n') {
        e.preventDefault();
        setPresetModal({ open: true, tab: 'documents' });
        return;
      }
      if (mod && (key === 'k' || (e.shiftKey && key === 'p'))) {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (mod && key === 'o') {
        e.preventDefault();
        setOpenFileDialog({ open: true, mode: 'open' });
        return;
      }
      if (mod && key === 'e') {
        e.preventDefault();
        setUnifiedExportOpen(true);
        return;
      }
      if (mod && key === 'c') {
        e.preventDefault();
        editor.copySelected();
        return;
      }
      if (mod && key === 'x') {
        e.preventDefault();
        editor.cutSelected();
        return;
      }
      if (mod && key === 'v') {
        e.preventDefault();
        editor.pasteClipboard(e.shiftKey);
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        editor.duplicateSelected();
        return;
      }
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) editor.ungroupSelected();
        else editor.groupSelected();
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        if (e.shiftKey) editor.deselectAll();
        else editor.selectAll();
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        editor.zoomToFit();
        return;
      }
      if (mod && key === '1') {
        e.preventDefault();
        editor.setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 }));
        return;
      }
      if (mod && (key === '=' || key === '+')) {
        e.preventDefault();
        editor.setView((v) => ({ ...v, zoom: Math.min(64, Number((v.zoom * 1.25).toFixed(2))) }));
        return;
      }
      if (mod && key === '-') {
        e.preventDefault();
        editor.setView((v) => ({ ...v, zoom: Math.max(0.01, Number((v.zoom * 0.8).toFixed(2))) }));
        return;
      }
      if (mod && key === 'p') {
        e.preventDefault();
        setPrintModalOpen(true);
        return;
      }
      if (mod && e.shiftKey && e.key === ']') {
        e.preventDefault();
        editor.arrangeSelected('front');
        return;
      }
      if (mod && e.shiftKey && e.key === '[') {
        e.preventDefault();
        editor.arrangeSelected('back');
        return;
      }
      // Adobe Illustrator universal shortcuts: Ctrl+Shift+M (Move Dialog), Ctrl+Shift+O (Create Outlines)
      if (mod && e.shiftKey && key === 'm') {
        e.preventDefault();
        setUniversalDialog({ kind: 'transform', initialTab: 'move' });
        return;
      }
      if (mod && e.shiftKey && key === 'o' && editor.selectedObjects.some((o) => o.type === 'text')) {
        e.preventDefault();
        editor.expandSelectedToPaths();
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === 'w') {
        e.preventDefault();
        closeTab(activeTabId);
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === 'b') {
        e.preventDefault();
        editor.pasteClipboard(true);
        editor.arrangeSelected('back');
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === 'r') {
        e.preventDefault();
        editor.setView((v) => ({ ...v, showRulers: !v.showRulers }));
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === 'u') {
        e.preventDefault();
        editor.setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides }));
        return;
      }
      if (mod && e.altKey && !e.shiftKey && key === 'p') {
        e.preventDefault();
        setStudioModal('doc-setup');
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === 'k') {
        e.preventDefault();
        setStudioModal('color-settings');
        return;
      }
      if (mod && e.shiftKey && e.altKey && key === 'k') {
        e.preventDefault();
        setStudioModal('shortcuts');
        return;
      }
      if (mod && e.altKey && key === 'y') {
        e.preventDefault();
        editor.setView((v) => ({ ...v, viewMode: v.viewMode === 'pixel' ? 'preview' : 'pixel' }));
        return;
      }
      if (mod && e.altKey && key === 'a') {
        e.preventDefault();
        const ab = editor.activeArtboard;
        const onAb = Object.values(editor.doc.objects)
          .filter(
            (o) =>
              o.visible !== false &&
              !o.locked &&
              o.x + o.width >= ab.x &&
              o.x <= ab.x + ab.width &&
              o.y + o.height >= ab.y &&
              o.y <= ab.y + ab.height
          )
          .map((o) => o.id);
        editor.setSelectedIds(onAb);
        editor.setStatusMessage(`Selected ${onAb.length} object(s) on active artboard`);
        return;
      }
      if (mod && key === '6') {
        e.preventDefault();
        const prev = lastSelectionRef.current.filter((id) => Boolean(editor.doc.objects[id]));
        if (prev.length > 0) {
          editor.setSelectedIds(prev);
          editor.setStatusMessage(`Reselected ${prev.length} object(s)`);
        }
        return;
      }
      if (mod && e.shiftKey && (e.key === '"' || e.key === "'")) {
        e.preventDefault();
        editor.setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }));
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editor.activeTool === 'direct-select' && (editor.selectedAnchor || editor.selectedAnchors.length > 0)) {
          e.preventDefault();
          editor.deleteSelectedAnchors();
          return;
        }
        if (editor.selectedIds.length > 0) {
          e.preventDefault();
          editor.deleteSelected();
          return;
        }
      }

      // Arrow key nudging (nudges selected vertices in Direct Selection mode, or objects otherwise)
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const hasVertexSel =
          editor.activeTool === 'direct-select' &&
          (Boolean(editor.selectedAnchor) || editor.selectedAnchors.length > 0);
        if (hasVertexSel || editor.selectedIds.length > 0) {
          e.preventDefault();
          const step = (e.shiftKey ? 10 : 1) * editor.preferences.nudgeStep;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          if (hasVertexSel) {
            editor.nudgeSelectedAnchors(dx, dy);
          } else {
            editor.updateSelectedObjects((o) => ({ x: o.x + dx, y: o.y + dy }), 'Nudge');
          }
          return;
        }
      }

      // Customizable Color & Tool shortcuts (single-letter, Shift+Key, or Alt+Key)
      if (!mod) {
        if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
          const act = getToolDoubleClickAction(editor.activeTool);
          if (act) {
            e.preventDefault();
            if (act.kind === 'fit-artboard') {
              editor.zoomToFit();
              editor.setStatusMessage('Fit Artboard to Window (Ctrl+0)');
            } else if (act.kind === 'actual-size') {
              editor.setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 }));
              editor.setStatusMessage('Actual Size 100% (Ctrl+1)');
            } else if (act.kind === 'transform') {
              setUniversalDialog({ kind: 'transform', initialTab: act.mode });
            } else if (act.kind === 'create-shape') {
              setUniversalDialog({ kind: 'create-shape', tool: act.tool });
            } else if (act.kind === 'artboard-setup') {
              setStudioModal('doc-setup');
            } else if (act.kind === 'qr-modal') {
              setQrModalState({ open: true, targetPosition: null });
            } else if (act.kind === 'tool-info') {
              editor.setStatusMessage(act.label);
            }
            return;
          }
        }
        if ((e.key === '[' || e.key === ']') && !e.shiftKey && !e.altKey) {
          const step = e.key === ']' ? 6 : -6;
          e.preventDefault();
          const tool = editor.activeTool;
          if (tool === 'eraser' || tool === 'path-eraser') {
            const next = Math.max(4, Math.min(200, editor.toolOptions.eraserSize + step));
            editor.setToolOptions((prev) => ({ ...prev, eraserSize: next }));
            editor.setStatusMessage(`Eraser Size: ${next}px`);
          } else if (
            tool === 'liquify' ||
            tool === 'twirl' ||
            tool === 'pucker' ||
            tool === 'bloat' ||
            tool === 'scallop' ||
            tool === 'crystallize' ||
            tool === 'wrinkle' ||
            tool.startsWith('symbol-')
          ) {
            const next = Math.max(12, Math.min(260, editor.toolOptions.liquifyRadius + step * 2));
            editor.setToolOptions((prev) => ({ ...prev, liquifyRadius: next }));
            editor.setStatusMessage(`Brush Radius: ${next}px`);
          } else {
            const next = Math.max(2, Math.min(160, editor.toolOptions.brushSize + (step > 0 ? 4 : -4)));
            editor.setToolOptions((prev) => ({ ...prev, brushSize: next }));
            editor.setStatusMessage(`Brush Size: ${next}px`);
          }
          return;
        }
        const match = resolveShortcutMatch(e.key, e.shiftKey, editor.preferences.customShortcuts, e.altKey);
        if (match) {
          if (match.actionId === 'swap-target') {
            e.preventDefault();
            const next = activeSwatchTarget === 'fill' ? 'stroke' : 'fill';
            setActiveSwatchTarget(next);
            editor.setStatusMessage(`Active Swatch: ${next === 'fill' ? 'Fill' : 'Stroke'}`);
            return;
          }
          if (match.actionId === 'swap-colors') {
            e.preventDefault();
            swapDefaultOrSelectionColors();
            return;
          }
          if (match.actionId === 'default-colors') {
            e.preventDefault();
            resetDefaultColors();
            return;
          }
          if (match.actionId === 'none-color') {
            e.preventDefault();
            setNoneColor(activeSwatchTarget);
            return;
          }
          if (match.actionId === 'cycle-draw-mode') {
            e.preventDefault();
            const order: DrawMode[] = ['normal', 'behind', 'inside'];
            const nextMode = order[(order.indexOf(editor.toolOptions.drawMode) + 1) % order.length];
            handleChangeDrawMode(nextMode);
            return;
          }
          if (match.toolId) {
            editor.setActiveTool(match.toolId);
            return;
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSwatchTarget, editor, handleChangeDrawMode, performLocalSave, resetDefaultColors, setNoneColor, swapDefaultOrSelectionColors]);

  const applyPresetWorkspace = useCallback(
    (preset: 'essentials' | 'illustration' | 'typography' | 'printing') => {
      if (preset === 'essentials') {
        editor.setOpenPanels(['properties', 'layers', 'color', 'swatches']);
        editor.setActiveRightPanel('properties');
        editor.setPreferences((p) => ({ ...p, workspaceMode: 'standard' }));
        editor.setStatusMessage('Applied Essentials Workspace');
      } else if (preset === 'illustration') {
        editor.setOpenPanels(['layers', 'swatches', 'appearance', 'stroke', 'color', 'gradient', 'pathfinder']);
        editor.setActiveRightPanel('color');
        editor.setPreferences((p) => ({ ...p, workspaceMode: 'professional' }));
        editor.setStatusMessage('Applied Illustration Workspace');
      } else if (preset === 'typography') {
        editor.setOpenPanels(['layers', 'character', 'paragraph', 'color', 'swatches', 'properties']);
        editor.setActiveRightPanel('character');
        editor.setPreferences((p) => ({ ...p, workspaceMode: 'professional' }));
        editor.setStatusMessage('Applied Typography Workspace');
      } else if (preset === 'printing') {
        editor.setOpenPanels(['layers', 'artboards', 'appearance', 'swatches', 'color', 'doc-info', 'export']);
        editor.setActiveRightPanel('appearance');
        editor.setPreferences((p) => ({ ...p, workspaceMode: 'professional' }));
        editor.setStatusMessage('Applied Printing & Proofing Workspace');
      }
    },
    [editor]
  );

  const saveCustomWorkspace = useCallback(
    (name: string) => {
      const preset: CustomWorkspacePreset = {
        id: nextId('ws'),
        name: name.trim(),
        openPanels: [...editor.openPanels],
        activeRightPanel: editor.activeRightPanel,
        workspaceMode: editor.preferences.workspaceMode,
        panelDockSide,
        toolsCollapsed,
        panelsCollapsed,
        ribbonCollapsed,
      };
      editor.setPreferences((p) => ({
        ...p,
        customWorkspaces: [...(p.customWorkspaces ?? []), preset],
      }));
      editor.setStatusMessage(`Saved workspace "${preset.name}"`);
    },
    [editor, panelDockSide, panelsCollapsed, ribbonCollapsed, toolsCollapsed]
  );

  const applyCustomWorkspace = useCallback(
    (id: string) => {
      const cw = editor.preferences.customWorkspaces?.find((w) => w.id === id);
      if (!cw) return;
      editor.setOpenPanels(cw.openPanels);
      editor.setActiveRightPanel(cw.activeRightPanel);
      editor.setPreferences((p) => ({ ...p, workspaceMode: cw.workspaceMode }));
      setPanelDockSide(cw.panelDockSide);
      setToolsCollapsed(cw.toolsCollapsed);
      setPanelsCollapsed(cw.panelsCollapsed);
      setRibbonCollapsed(cw.ribbonCollapsed);
      editor.setStatusMessage(`Applied custom workspace "${cw.name}"`);
    },
    [editor]
  );

  const deleteCustomWorkspace = useCallback(
    (id: string) => {
      editor.setPreferences((p) => ({
        ...p,
        customWorkspaces: (p.customWorkspaces ?? []).filter((w) => w.id !== id),
      }));
    },
    [editor]
  );

  const handleExitApplication = useCallback(() => {
    if (window.electronAPI?.close) {
      window.electronAPI.close();
      return;
    }
    if (window.VectorMasterAndroid?.closeApp) {
      window.VectorMasterAndroid.closeApp();
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    try {
      window.close();
    } catch {
      // Browser prevented programmatic tab close
    }
    window.setTimeout(() => {
      if (!window.closed) {
        setExitDialogOpen(true);
        editor.setStatusMessage('Browser prevented closing this tab automatically.');
      }
    }, 120);
  }, [editor]);

  const handleMenuAction = useCallback(
    async (actionId: string) => {
      if (actionId.startsWith('prop:fill:')) {
        const val = actionId.slice('prop:fill:'.length);
        if (val === 'none') {
          editor.updateSelectedObjects((o) => ({ fill: { type: 'none', color: o.fill.color } }), 'No Fill');
        } else {
          editor.updateSelectedObjects({ fill: { type: 'solid', color: val } }, 'Fill Color');
        }
        return;
      }

      if (actionId.startsWith('prop:stroke:')) {
        const val = actionId.slice('prop:stroke:'.length);
        if (val === 'none') {
          editor.updateSelectedObjects((o) => ({ stroke: { ...o.stroke, type: 'none', width: 0 } }), 'No Stroke');
        } else {
          editor.updateSelectedObjects(
            (o) => ({ stroke: { ...o.stroke, type: 'solid', color: val, width: Math.max(1, o.stroke.width) } }),
            'Stroke Color'
          );
        }
        return;
      }

      if (actionId.startsWith('prop:strokeWidth:')) {
        const w = Number(actionId.split(':')[2]) || 0;
        editor.updateSelectedObjects(
          (o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }),
          'Stroke Width'
        );
        return;
      }

      if (actionId.startsWith('prop:dash:')) {
        const kind = actionId.split(':')[2];
        const dashArray =
          kind === 'dashed'
            ? [10, 6]
            : kind === 'dotted'
              ? [2, 6]
              : kind === 'centerline'
                ? [12, 4, 2, 4]
                : [];
        editor.setToolOptions((p) => ({ ...p, defaultDashArray: dashArray }));
        if (editor.selectedIds.length > 0) {
          editor.updateSelectedObjects(
            (o) => ({ stroke: { ...o.stroke, dashArray, type: o.stroke.type === 'none' ? 'solid' : o.stroke.type } }),
            `Stroke ${kind}`
          );
        }
        return;
      }

      if (actionId.startsWith('prop:cap:')) {
        const cap = actionId.split(':')[2] as 'butt' | 'round' | 'square';
        editor.setToolOptions((p) => ({ ...p, defaultLineCap: cap }));
        if (editor.selectedIds.length > 0) {
          editor.updateSelectedObjects(
            (o) => ({ stroke: { ...o.stroke, lineCap: cap, type: o.stroke.type === 'none' ? 'solid' : o.stroke.type } }),
            `Stroke Cap ${cap}`
          );
        }
        return;
      }

      if (actionId.startsWith('prop:stylePreset:')) {
        const presetId = actionId.slice('prop:stylePreset:'.length);
        const preset = OBJECT_STYLE_PRESETS.find((s) => s.id === presetId);
        if (!preset) return;
        editor.setToolOptions((p) => ({
          ...p,
          defaultFill: preset.fillColor,
          defaultFillNone: preset.fillType === 'none',
          defaultStroke: preset.strokeColor,
          defaultStrokeNone: preset.strokeType === 'none',
          strokeWidth: preset.strokeWidth,
        }));
        if (editor.selectedObjects.length > 0) {
          editor.updateSelectedObjects(
            (o) => ({
              fill: {
                type: preset.fillType,
                color: preset.fillColor,
              },
              stroke: {
                ...o.stroke,
                type: preset.strokeType,
                color: preset.strokeColor,
                width: preset.strokeWidth,
              },
              ...(o.type === 'rect' && preset.cornerRadius !== undefined
                ? { rx: preset.cornerRadius, ry: preset.cornerRadius }
                : {}),
              effects: {
                ...o.effects,
                dropShadow: preset.shadow
                  ? {
                      enabled: true,
                      dx: preset.shadow.dx,
                      dy: preset.shadow.dy,
                      blur: preset.shadow.blur,
                      color: preset.shadow.color,
                      opacity: preset.shadow.opacity,
                    }
                  : {
                      ...(o.effects?.dropShadow ?? { dx: 0, dy: 4, blur: 10, color: '#000000', opacity: 0.2 }),
                      enabled: false,
                    },
              },
            }),
            `Style: ${preset.name}`
          );
        } else {
          editor.setStatusMessage(`Default Style set to ${preset.name}`);
        }
        return;
      }

      if (actionId.startsWith('prop:opacity:')) {
        const pct = Math.max(0, Math.min(100, Number(actionId.split(':')[2]) || 100));
        const normalized = Number((pct / 100).toFixed(2));
        editor.setToolOptions((p) => ({ ...p, defaultOpacity: normalized }));
        if (editor.selectedIds.length > 0) {
          editor.updateSelectedObjects({ opacity: normalized }, `Opacity ${pct}%`);
        }
        return;
      }

      if (actionId.startsWith('prop:fontFamily:')) {
        const ff = actionId.slice('prop:fontFamily:'.length);
        editor.updateSelectedObjects({ fontFamily: ff }, 'Font Family');
        return;
      }

      if (actionId.startsWith('prop:fontSize:')) {
        const fs = Math.max(6, Number(actionId.slice('prop:fontSize:'.length)) || 24);
        editor.updateSelectedObjects({ fontSize: fs }, 'Font Size');
        return;
      }

      if (actionId.startsWith('prop:x:')) {
        const val = Number(actionId.slice('prop:x:'.length));
        if (Number.isFinite(val)) editor.updateSelectedObjects({ x: val }, 'Move X');
        return;
      }

      if (actionId.startsWith('prop:y:')) {
        const val = Number(actionId.slice('prop:y:'.length));
        if (Number.isFinite(val)) editor.updateSelectedObjects({ y: val }, 'Move Y');
        return;
      }

      if (actionId.startsWith('prop:w:')) {
        const val = Math.max(1, Number(actionId.slice('prop:w:'.length)) || 1);
        editor.updateSelectedObjects({ width: val }, 'Resize Width');
        return;
      }

      if (actionId.startsWith('prop:h:')) {
        const val = Math.max(1, Number(actionId.slice('prop:h:'.length)) || 1);
        editor.updateSelectedObjects({ height: val }, 'Resize Height');
        return;
      }

      if (actionId.startsWith('prop:wh:')) {
        const parts = actionId.split(':');
        const nextW = Math.max(1, Number(parts[2]) || 1);
        const nextH = Math.max(1, Number(parts[3]) || 1);
        editor.updateSelectedObjects({ width: nextW, height: nextH }, 'Resize Proportional');
        return;
      }

      if (actionId.startsWith('prop:rotation:')) {
        const rot = Number(actionId.slice('prop:rotation:'.length)) || 0;
        editor.updateSelectedObjects({ rotation: rot }, 'Rotate');
        return;
      }

      if (actionId.startsWith('prop:blendMode:')) {
        const bm = actionId.slice('prop:blendMode:'.length) as BlendModeType;
        editor.updateSelectedObjects({ blendMode: bm }, `Blend Mode (${bm})`);
        return;
      }

      if (actionId.startsWith('prop:gradient:')) {
        const parts = actionId.split(':');
        const cmd = parts[2];
        if (cmd === 'apply') {
          const presetId = parts.slice(3).join(':');
          const preset = GRADIENT_PRESETS.find((g) => g.id === presetId) ?? GRADIENT_PRESETS[0];
          if (preset && editor.selectedIds.length > 0) {
            editor.commitDoc((draft) => {
              for (const sid of editor.selectedIds) {
                const obj = draft.objects[sid];
                if (!obj || obj.locked) continue;
                const gid = nextId('grad');
                const cloned = structuredClone(preset);
                cloned.id = gid;
                draft.gradients[gid] = cloned;
                obj.fill = {
                  type: 'gradient',
                  color: cloned.stops[0]?.color ?? '#38BDF8',
                  gradientId: gid,
                };
              }
            }, `Apply Gradient: ${preset?.name ?? 'Gradient'}`);
          }
        } else if (cmd === 'toggle-type') {
          editor.commitDoc((draft) => {
            const seen = new Set<string>();
            for (const sid of editor.selectedIds) {
              const obj = draft.objects[sid];
              if (!obj || obj.locked || obj.fill.type !== 'gradient' || !obj.fill.gradientId) continue;
              if (seen.has(obj.fill.gradientId)) continue;
              seen.add(obj.fill.gradientId);
              const g = draft.gradients[obj.fill.gradientId];
              if (g) g.type = g.type === 'linear' ? 'radial' : 'linear';
            }
          }, 'Toggle Gradient Type');
        } else if (cmd === 'reverse') {
          editor.commitDoc((draft) => {
            const seen = new Set<string>();
            for (const sid of editor.selectedIds) {
              const obj = draft.objects[sid];
              if (!obj || obj.locked || obj.fill.type !== 'gradient' || !obj.fill.gradientId) continue;
              if (seen.has(obj.fill.gradientId)) continue;
              seen.add(obj.fill.gradientId);
              const g = draft.gradients[obj.fill.gradientId];
              if (g && g.stops.length > 0) {
                g.stops = g.stops
                  .map((s) => ({ ...s, offset: Number((1 - s.offset).toFixed(3)) }))
                  .sort((a, b) => a.offset - b.offset);
              }
            }
          }, 'Reverse Gradient');
        }
        return;
      }

      if (actionId.startsWith('prop:widthProfile:')) {
        const mode = actionId.split(':')[2];
        const nextProfile =
          mode === 'taper'
            ? [
                { t: 0, scale: 0.25 },
                { t: 0.25, scale: 0.9 },
                { t: 0.5, scale: 1.2 },
                { t: 0.75, scale: 0.9 },
                { t: 1, scale: 0.25 },
              ]
            : mode === 'calligraphic'
              ? [
                  { t: 0, scale: 0.45 },
                  { t: 0.25, scale: 1.3 },
                  { t: 0.5, scale: 0.65 },
                  { t: 0.75, scale: 1.3 },
                  { t: 1, scale: 0.45 },
                ]
              : undefined;
        editor.updateSelectedObjects(
          (o) => ({
            stroke: {
              ...o.stroke,
              type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
              width: Math.max(2, o.stroke.width || 4),
              widthProfile: nextProfile,
            },
          }),
          `Width Profile (${mode})`
        );
        return;
      }

      if (actionId.startsWith('prop:textPathStartOffset:')) {
        const pct = Math.max(0, Math.min(85, Number(actionId.split(':')[2]) || 0));
        editor.updateSelectedObjects({ textPathStartOffset: pct }, `Path Text Offset (${pct}%)`);
        return;
      }

      if (actionId.startsWith('prop:lineLen:')) {
        const len = Math.max(1, Number(actionId.slice('prop:lineLen:'.length)) || 1);
        editor.updateSelectedObjects(
          (o) => (o.type === 'line' ? lineLengthAngleToObjectPatch(o, len, getLineMetrics(o).angleDeg) : {}),
          'Line Length'
        );
        return;
      }

      if (actionId.startsWith('prop:lineAngle:')) {
        const ang = Number(actionId.slice('prop:lineAngle:'.length)) || 0;
        editor.updateSelectedObjects(
          (o) => (o.type === 'line' ? lineLengthAngleToObjectPatch(o, getLineMetrics(o).length, ang) : {}),
          'Line Angle'
        );
        return;
      }

      if (actionId === 'prop:lineSwap') {
        editor.updateSelectedObjects(
          (o) => {
            if (o.type !== 'line') return {};
            const m = getLineMetrics(o);
            return lineEndpointsToObjectPatch(o, m.x2, m.y2, m.x1, m.y1);
          },
          'Swap Line Ends'
        );
        return;
      }

      if (actionId.startsWith('prop:startArrow:')) {
        const arrow = actionId.slice('prop:startArrow:'.length) as ArrowHeadType;
        editor.updateSelectedObjects(
          (o) => ({ stroke: { ...o.stroke, startArrow: arrow } }),
          `Start Arrow (${arrow})`
        );
        return;
      }

      if (actionId.startsWith('prop:endArrow:')) {
        const arrow = actionId.slice('prop:endArrow:'.length) as ArrowHeadType;
        editor.updateSelectedObjects(
          (o) => ({ stroke: { ...o.stroke, endArrow: arrow } }),
          `End Arrow (${arrow})`
        );
        return;
      }

      if (actionId.startsWith('prop:rectRadius:')) {
        const r = Math.max(0, Number(actionId.slice('prop:rectRadius:'.length)) || 0);
        editor.updateSelectedObjects({ rx: r, ry: r }, `Corner Radius (${r}px)`);
        return;
      }

      if (actionId.startsWith('prop:polySides:')) {
        const sides = Math.max(3, Math.min(24, Number(actionId.slice('prop:polySides:'.length)) || 6));
        editor.updateSelectedObjects({ sides, pathData: undefined }, `Polygon Sides (${sides})`);
        return;
      }

      if (actionId.startsWith('prop:starSpikes:')) {
        const spikes = Math.max(3, Math.min(24, Number(actionId.slice('prop:starSpikes:'.length)) || 5));
        editor.updateSelectedObjects({ spikes, pathData: undefined }, `Star Points (${spikes})`);
        return;
      }

      if (actionId.startsWith('prop:starInner:')) {
        const pct = Math.max(15, Math.min(90, Number(actionId.slice('prop:starInner:'.length)) || 45));
        editor.updateSelectedObjects({ innerRadiusRatio: pct / 100, pathData: undefined }, `Star Inner (${pct}%)`);
        return;
      }

      if (actionId === 'prop:italic') {
        editor.updateSelectedObjects(
          (o) => ({ fontStyle: o.fontStyle === 'italic' ? 'normal' : 'italic' }),
          'Toggle Italic'
        );
        return;
      }

      if (actionId === 'prop:underline') {
        editor.updateSelectedObjects(
          (o) => ({ textDecoration: o.textDecoration === 'underline' ? 'none' : 'underline' }),
          'Toggle Underline'
        );
        return;
      }

      if (actionId === 'prop:textCase') {
        editor.updateSelectedObjects(
          (o) => (o.type === 'text' ? { text: cycleTextCase(o.text ?? '') } : {}),
          'Cycle Text Case'
        );
        return;
      }

      if (actionId === 'prop:toggleTextMode') {
        editor.updateSelectedObjects(
          (o) => {
            if (o.type !== 'text' || o.textOnPathData) return {};
            const nextMode: 'point' | 'area' = o.textBoxMode === 'area' ? 'point' : 'area';
            return convertTextObjectMode(o, nextMode);
          },
          'Toggle Point/Area Type'
        );
        return;
      }

      if (actionId.startsWith('obj:scale:')) {
        const factor = Math.max(0.1, Math.min(8, Number(actionId.split(':')[2]) || 1));
        editor.commitDoc((draft) => {
          for (const sid of editor.selectedIds) {
            const obj = draft.objects[sid];
            if (!obj || obj.locked) continue;
            const nextW = Math.max(4, Math.round(obj.width * factor));
            const nextH = Math.max(4, Math.round(obj.height * factor));
            obj.x = Math.round(obj.x + (obj.width - nextW) / 2);
            obj.y = Math.round(obj.y + (obj.height - nextH) / 2);
            obj.width = nextW;
            obj.height = nextH;
            if (obj.pathData) {
              obj.pathData = {
                ...obj.pathData,
                points: obj.pathData.points.map((p) => ({
                  ...p,
                  x: p.x * factor,
                  y: p.y * factor,
                  inHandle: p.inHandle ? { dx: p.inHandle.dx * factor, dy: p.inHandle.dy * factor } : undefined,
                  outHandle: p.outHandle ? { dx: p.outHandle.dx * factor, dy: p.outHandle.dy * factor } : undefined,
                })),
              };
            }
            if (obj.type === 'text' && obj.fontSize) {
              obj.fontSize = Math.max(6, Math.round(obj.fontSize * factor));
            }
          }
        }, `Scale ${Math.round(factor * 100)}%`);
        return;
      }

      if (actionId.startsWith('artboard:add:')) {
        const parts = actionId.split(':');
        const w = Math.max(100, Number(parts[2]) || 1080);
        const h = Math.max(100, Number(parts[3]) || 1080);
        const label = parts.slice(4).join(':') || undefined;
        editor.addArtboard(w, h, label);
        return;
      }

      if (actionId.startsWith('pathfinder:')) {
        const op = actionId.slice('pathfinder:'.length) as PathfinderOp;
        editor.applyPathfinder(op);
        return;
      }

      switch (actionId) {
        case 'file:home':
          setIsHomeView(true);
          break;
        case 'file:new':
          window.electronAPI?.resetVmpPath?.();
          setPresetModal({ open: true, tab: 'documents' });
          break;
        case 'file:templates':
          setPresetModal({ open: true, tab: 'templates' });
          break;
        case 'file:recent':
          setPresetModal({ open: true, tab: 'projects' });
          break;
        case 'file:open':
          setOpenFileDialog({ open: true, mode: 'open' });
          break;
        case 'file:save':
          await performLocalSave('save');
          break;
        case 'file:save-as':
          await performLocalSave('save-as');
          break;
        case 'file:save-copy':
          await performLocalSave('save-copy');
          break;
        case 'file:save-vm':
          await performLocalSave('save-vm');
          break;
        case 'file:export-vmpack':
          await performLocalSave('export-vmpack');
          break;
        case 'file:import':
          void triggerNativeOpenOrInput(importFileInputRef, false);
          break;
        case 'file:export':
          setUnifiedExportOpen(true);
          setIsHomeView(false);
          break;
        case 'file:doc-setup':
          setStudioModal('doc-setup');
          break;
        case 'file:toggle-color-mode':
          editor.commitDoc(
            (d) => {
              d.colorMode = d.colorMode === 'RGB' ? 'CMYK' : 'RGB';
            },
            'Toggle Color Mode'
          );
          break;
        case 'file:print':
          setPrintModalOpen(true);
          break;
        case 'file:close':
          closeTab(activeTabId);
          break;
        case 'file:close-all':
          setTabs((prev) => prev.slice(0, 1));
          setIsHomeView(true);
          editor.setStatusMessage('Closed all documents');
          break;
        case 'file:place':
          void triggerNativeOpenOrInput(importFileInputRef, false);
          break;
        case 'file:export-screens':
          editor.focusPanel('export');
          setIsHomeView(false);
          break;
        case 'file:exit':
          handleExitApplication();
          break;
        case 'window:minimize':
          window.electronAPI?.minimize?.();
          break;
        case 'window:maximize':
          if (window.electronAPI?.maximize) window.electronAPI.maximize();
          else if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
          else document.exitFullscreen?.().catch(() => {});
          break;
        case 'edit:cut':
          editor.cutSelected();
          break;
        case 'edit:copy':
          editor.copySelected();
          break;
        case 'edit:paste':
          editor.pasteClipboard(false);
          break;
        case 'edit:paste-in-place':
          editor.pasteClipboard(true);
          break;
        case 'edit:duplicate':
          editor.duplicateSelected();
          break;
        case 'edit:duplicate-in-place':
          if (editor.selectedObjects.length > 0) {
            editor.copySelected();
            editor.pasteClipboard(true);
            editor.setStatusMessage('Duplicated selection in place');
          }
          break;
        case 'edit:clear-layer':
          editor.commitDoc((d) => {
            const activeLyr = d.layers.find((l) => l.id === d.activeLayerId) ?? d.layers[0];
            if (!activeLyr || activeLyr.locked) return;
            const kept: string[] = [];
            for (const oid of activeLyr.objectIds) {
              const obj = d.objects[oid];
              if (obj && obj.locked) {
                kept.push(oid);
              } else if (obj) {
                if (obj.childrenIds) {
                  for (const cid of obj.childrenIds) delete d.objects[cid];
                }
                delete d.objects[oid];
              }
            }
            activeLyr.objectIds = kept;
          }, 'Clear Active Layer');
          editor.setSelectedIds([]);
          editor.setStatusMessage('Cleared unlocked objects on active layer');
          break;
        case 'edit:delete':
          editor.deleteSelected();
          break;
        case 'edit:recolor':
          setRecolorModalOpen(true);
          break;
        case 'edit:preferences':
          setStudioPrefsOpen(true);
          break;
        case 'edit:paste-in-back':
          editor.pasteClipboard(true);
          editor.arrangeSelected('back');
          break;
        case 'edit:find-replace':
          setStudioModal('find-replace');
          break;
        case 'edit:color-settings':
          setStudioModal('color-settings');
          break;
        case 'edit:prefs:general':
        case 'edit:prefs:selection':
        case 'edit:prefs:type':
        case 'edit:prefs:units':
        case 'edit:prefs:guides':
        case 'edit:prefs:plugins': {
          const sec = resolvePrefsTabFromMenuAction(actionId) ?? 'general';
          editor.setPreferences((p) => ({ ...p, prefsSection: sec }));
          setStudioModal('preferences');
          break;
        }
        case 'select:all':
          editor.selectAll();
          break;
        case 'select:artboard': {
          const ids = getArtboardScopedObjectIds(editor.doc, editor.activeArtboard.id);
          editor.setSelectedIds(ids);
          editor.setStatusMessage(`Selected ${ids.length} object(s) on active artboard`);
          break;
        }
        case 'select:none':
          editor.deselectAll();
          break;
        case 'select:reselect': {
          const prev = lastSelectionRef.current.filter((id) => Boolean(editor.doc.objects[id]));
          if (prev.length > 0) {
            editor.setSelectedIds(prev);
            editor.setStatusMessage(`Reselected ${prev.length} object(s)`);
          }
          break;
        }
        case 'select:inverse':
          editor.selectInverse();
          break;
        case 'select:same-fill':
          editor.selectByCriteria('fill');
          break;
        case 'select:same-stroke':
          editor.selectByCriteria('stroke');
          break;
        case 'select:same-weight':
          editor.selectByCriteria('stroke-weight');
          break;
        case 'select:same-opacity':
          editor.selectByCriteria('opacity');
          break;
        case 'select:same-blend':
          editor.selectByCriteria('blend-mode');
          break;
        case 'select:same-appearance':
          editor.selectByCriteria('appearance');
          break;
        case 'select:type-text':
          editor.selectByCriteria('type', 'text');
          break;
        case 'select:type-path':
          editor.selectByCriteria('type', 'path');
          break;
        case 'select:clipping-masks': {
          const masks = Object.values(editor.doc.objects)
            .filter((o) => o.type === 'group' && o.isClippingMask)
            .map((o) => o.id);
          editor.setSelectedIds(masks);
          editor.setStatusMessage(`Selected ${masks.length} clipping mask(s)`);
          break;
        }
        case 'obj:flip-h':
          editor.flipSelected('horizontal');
          break;
        case 'obj:flip-v':
          editor.flipSelected('vertical');
          break;
        case 'obj:rotate-cw':
          editor.rotateSelected90(90);
          break;
        case 'obj:rotate-ccw':
          editor.rotateSelected90(-90);
          break;
        case 'obj:rotate-45':
          editor.updateSelectedObjects(
            (o) => ({ rotation: Number((((o.rotation || 0) + 45) % 360).toFixed(1)) }),
            'Rotate +45°'
          );
          break;
        case 'obj:reset-skew':
          editor.updateSelectedObjects({ skewX: 0, skewY: 0 }, 'Reset Shear');
          break;
        case 'artboard:delete':
          if (editor.doc.artboards.length > 1) {
            const targetId = editor.activeArtboard.id;
            editor.commitDoc((draft) => {
              draft.artboards = draft.artboards.filter((a) => a.id !== targetId);
              if (draft.activeArtboardId === targetId && draft.artboards[0]) {
                draft.activeArtboardId = draft.artboards[0].id;
              }
            }, 'Delete Artboard');
            editor.setStatusMessage('Removed active artboard');
          }
          break;
        case 'obj:front':
          editor.arrangeSelected('front');
          break;
        case 'obj:forward':
          editor.arrangeSelected('forward');
          break;
        case 'obj:backward':
          editor.arrangeSelected('backward');
          break;
        case 'obj:back':
          editor.arrangeSelected('back');
          break;
        case 'obj:group':
          editor.groupSelected();
          break;
        case 'obj:ungroup':
          editor.ungroupSelected();
          break;
        case 'obj:lock':
          editor.lockSelected();
          break;
        case 'obj:toggle-lock':
          if (editor.selectedObjects[0]?.locked) {
            editor.updateSelectedObjects({ locked: false }, 'Unlock Selection');
          } else {
            editor.lockSelected();
          }
          break;
        case 'obj:lock-above': {
          const firstId = editor.selectedIds[0];
          if (firstId) {
            const firstObj = editor.doc.objects[firstId];
            const layer = editor.doc.layers.find((l) => l.id === firstObj?.layerId);
            if (layer) {
              const idx = layer.objectIds.indexOf(firstId);
              if (idx >= 0) {
                const aboveIds = layer.objectIds.slice(idx + 1);
                editor.commitDoc((d) => {
                  for (const id of aboveIds) {
                    if (d.objects[id]) d.objects[id].locked = true;
                  }
                }, 'Lock All Above');
                editor.setStatusMessage(`Locked ${aboveIds.length} object(s) above selection`);
              }
            }
          }
          break;
        }
        case 'obj:unlock-all':
          editor.unlockAll();
          break;
        case 'obj:hide':
          editor.hideSelected();
          break;
        case 'obj:show-all':
          editor.showAll();
          break;
        case 'obj:expand':
          editor.expandSelectedToPaths();
          break;
        case 'obj:expand-appearance':
          editor.expandSelectedAppearance();
          break;
        case 'obj:live-paint':
          editor.convertSelectionToLivePaint();
          break;
        case 'obj:join':
          editor.joinSelectedPaths();
          break;
        case 'obj:average':
          editor.averageSelectedAnchors();
          break;
        case 'obj:add-anchors':
          editor.addAnchorPointsSelected();
          break;
        case 'obj:split-grid':
          editor.splitSelectedIntoGrid(2, 2);
          break;
        case 'obj:cleanup':
          editor.cleanUpDocument();
          break;
        case 'obj:offset-pos':
          editor.offsetSelectedPath(8);
          break;
        case 'obj:offset-neg':
          editor.offsetSelectedPath(-8);
          break;
        case 'obj:outline-stroke':
          editor.outlineSelectedStroke();
          break;
        case 'obj:simplify':
          editor.simplifySelectedPath(2.5);
          break;
        case 'sym:create':
          editor.createSymbolFromSelection();
          break;
        case 'sym:sync': {
          const symId = editor.selectedObjects.find((o) => Boolean(o.symbolId))?.symbolId;
          if (symId) editor.syncSymbolInstances(symId);
          break;
        }
        case 'sym:unlink':
          editor.unlinkSymbolInstance();
          break;
        case 'workspace:save':
          setStudioModal('save-workspace');
          break;
        case 'obj:round-12':
          editor.selectedObjects.forEach((o) => {
            const pts = (o.pathData ?? shapeToPathData(o)).points.map((_, idx) => idx);
            editor.roundAnchorCorners(o.id, pts, 12);
          });
          break;
        case 'obj:smooth':
          editor.selectedObjects.forEach((o) => {
            const pts = (o.pathData ?? shapeToPathData(o)).points.map((_, idx) => idx);
            editor.smoothAnchorPoint(o.id, pts, 0.35);
          });
          break;
        case 'vertex:corner':
          editor.setSelectedAnchorsPointType('corner', false);
          break;
        case 'vertex:smooth':
          editor.setSelectedAnchorsPointType('smooth', false);
          break;
        case 'vertex:symmetric':
          editor.setSelectedAnchorsPointType('symmetric', false);
          break;
        case 'vertex:retract':
          editor.setSelectedAnchorsPointType('corner', true);
          break;
        case 'vertex:avg':
          editor.alignSelectedAnchors('average-both');
          break;
        case 'vertex:reverse':
          editor.transformSelectedPathTopology('reverse');
          break;
        case 'vertex:toggle-closed':
          editor.transformSelectedPathTopology('toggle-closed');
          break;
        case 'vertex:set-start':
          editor.transformSelectedPathTopology('set-start');
          break;
        case 'vertex:split':
          editor.transformSelectedPathTopology('split-at-vertex');
          break;
        case 'vertex:delete':
          editor.deleteSelectedAnchors();
          break;
        case 'obj:clip':
          editor.createClippingMask();
          break;
        case 'obj:repeat-radial':
          editor.setRepeatModeOnSelection('radial');
          break;
        case 'obj:repeat-mirror':
          editor.setRepeatModeOnSelection('mirror');
          break;
        case 'obj:repeat-grid':
          editor.setRepeatModeOnSelection('grid');
          break;
        case 'obj:repeat-expand':
          editor.expandSelectedRepeatGroup();
          break;
        case 'obj:intertwine':
          editor.detectIntertwineOnSelection();
          break;
        case 'obj:blend-replace-spine':
          editor.replaceBlendSpineWithSelection();
          break;
        case 'obj:blend-reverse':
          editor.reverseBlendOrder();
          break;
        case 'obj:envelope-arc':
          editor.updateSelectedObjects(
            { envelopeDistort: { enabled: true, mode: 'warp', preset: 'arc', bend: 0.35, horizontalDistort: 0, verticalDistort: 0 } },
            'Envelope Distort: Arc'
          );
          break;
        case 'obj:envelope-flag':
          editor.updateSelectedObjects(
            { envelopeDistort: { enabled: true, mode: 'warp', preset: 'flag', bend: 0.35, horizontalDistort: 0, verticalDistort: 0 } },
            'Envelope Distort: Flag'
          );
          break;
        case 'obj:knockout-group':
          editor.updateSelectedObjects(
            (o) => ({ knockoutGroup: !o.knockoutGroup }),
            'Toggle Knockout Group'
          );
          break;
        case 'obj:isolate-blending':
          editor.updateSelectedObjects(
            (o) => ({ isolateBlending: !o.isolateBlending }),
            'Toggle Isolate Blending'
          );
          break;
        case 'obj:compound':
          editor.makeCompoundPath();
          break;
        case 'obj:release-compound':
          editor.releaseCompoundOrMask();
          break;
        case 'obj:create-guides':
          if (editor.selectedObjects[0]) {
            const o = editor.selectedObjects[0];
            editor.commitDoc((d) => {
              d.guides.push(
                { id: nextId('gd'), orientation: 'vertical', position: Math.round(o.x) },
                { id: nextId('gd'), orientation: 'horizontal', position: Math.round(o.y) }
              );
            }, 'Create Guides');
          }
          break;
        case 'obj:align-left':
          editor.alignSelected('left', editor.selectedIds.length === 1);
          break;
        case 'obj:align-center':
          editor.alignSelected('center', true);
          editor.alignSelected('middle', true);
          break;
        case 'obj:align-right':
          editor.alignSelected('right', editor.selectedIds.length === 1);
          break;
        case 'obj:align-top':
          editor.alignSelected('top', editor.selectedIds.length === 1);
          break;
        case 'obj:align-middle':
          editor.alignSelected('middle', editor.selectedIds.length === 1);
          break;
        case 'obj:align-bottom':
          editor.alignSelected('bottom', editor.selectedIds.length === 1);
          break;
        case 'obj:dist-h':
          editor.distributeSelected('horizontal');
          break;
        case 'obj:dist-v':
          editor.distributeSelected('vertical');
          break;
        case 'type:create':
          editor.setActiveTool('text');
          setIsHomeView(false);
          break;
        case 'type:thread':
          editor.linkThreadedTextFrames();
          break;
        case 'type:on-path':
          editor.setActiveTool('type-on-path');
          setIsHomeView(false);
          break;
        default:
          if (actionId.startsWith('file:open-recent:')) {
            const pid = actionId.replace('file:open-recent:', '');
            void loadProjectFromStore(pid).then((loaded) => {
              if (loaded) {
                openDocumentInTab(loaded, `Open ${loaded.name}`);
                setIsHomeView(false);
              } else {
                editor.setStatusMessage('Recent project not found.');
              }
            });
          } else if (actionId.startsWith('tool:dialog:transform:')) {
            const m = actionId.replace('tool:dialog:transform:', '') as TransformDialogMode;
            setUniversalDialog({ kind: 'transform', initialTab: m });
          } else if (actionId.startsWith('tool:dialog:shape:')) {
            const t = actionId.replace('tool:dialog:shape:', '') as ToolId;
            setUniversalDialog({ kind: 'create-shape', tool: t });
          }
          break;
        case 'type:bold':
          editor.updateSelectedObjects(
            (o) => ({ fontWeight: Number(o.fontWeight ?? 400) >= 700 ? 400 : 700 }),
            'Toggle Bold'
          );
          break;
        case 'type:size-up':
          editor.updateSelectedObjects(
            (o) => ({ fontSize: Math.min(400, (o.fontSize ?? 24) + 4) }),
            'Increase Font Size'
          );
          break;
        case 'type:size-down':
          editor.updateSelectedObjects(
            (o) => ({ fontSize: Math.max(6, (o.fontSize ?? 24) - 4) }),
            'Decrease Font Size'
          );
          break;
        case 'type:align-left':
          editor.updateSelectedObjects({ textAlign: 'left' }, 'Align Text Left');
          break;
        case 'type:align-center':
          editor.updateSelectedObjects({ textAlign: 'center' }, 'Align Text Center');
          break;
        case 'type:align-right':
          editor.updateSelectedObjects({ textAlign: 'right' }, 'Align Text Right');
          break;
        case 'type:leading-up':
          editor.updateSelectedObjects(
            (o) => ({ lineHeight: Number(Math.min(3, (o.lineHeight ?? 1.25) + 0.1).toFixed(2)) }),
            'Increase Leading'
          );
          break;
        case 'type:leading-down':
          editor.updateSelectedObjects(
            (o) => ({ lineHeight: Number(Math.max(0.7, (o.lineHeight ?? 1.25) - 0.1).toFixed(2)) }),
            'Decrease Leading'
          );
          break;
        case 'type:tracking-up':
          editor.updateSelectedObjects(
            (o) => ({ letterSpacing: Math.min(200, (o.letterSpacing ?? 0) + 1) }),
            'Loosen Tracking'
          );
          break;
        case 'type:tracking-down':
          editor.updateSelectedObjects(
            (o) => ({ letterSpacing: Math.max(-20, (o.letterSpacing ?? 0) - 1) }),
            'Tighten Tracking'
          );
          break;
        case 'type:fit-headline':
          editor.updateSelectedObjects((o) => {
            if (o.type !== 'text' || !o.text) return {};
            const targetW = Math.max(40, o.width);
            const approxChars = Math.max(1, o.text.length);
            const nextSize = Math.max(8, Math.min(240, Math.round((targetW / approxChars) * 1.65)));
            return { fontSize: nextSize };
          }, 'Fit Headline');
          break;
        case 'type:area-options':
          editor.updateSelectedObjects(
            (o) => (o.type === 'text' ? convertTextObjectMode(o, 'area') : {}),
            'Area Type Options'
          );
          editor.focusPanel('paragraph');
          break;
        case 'type:create-outlines':
          editor.expandSelectedToPaths();
          break;
        case 'type:bangla': {
          const layer = editor.doc.layers.find((l) => l.id === editor.doc.activeLayerId) ?? editor.doc.layers[0];
          const bn = createVectorObject('text', layer.id, {
            name: 'Bangla Text',
            x: Math.round(editor.activeArtboard.x + 120),
            y: Math.round(editor.activeArtboard.y + 180),
            width: 520,
            height: 64,
            text: 'ভেক্টর মাস্টার — সৃজনশীল ডিজাইন',
            fontFamily: 'Noto Sans Bengali',
            fontSize: 36,
            fontWeight: 700,
            fill: createDefaultFill({ color: '#0F172A' }),
          });
          editor.addObjects([bn], true, 'Insert Bangla Text');
          setIsHomeView(false);
          break;
        }
        case 'fx:shadow':
          editor.updateSelectedObjects(
            (o) => ({
              effects: {
                ...o.effects,
                dropShadow: {
                  enabled: !o.effects.dropShadow?.enabled,
                  dx: 4,
                  dy: 8,
                  blur: 10,
                  color: '#000000',
                  opacity: 0.35,
                },
              },
            }),
            'Toggle Drop Shadow'
          );
          break;
        case 'fx:blur':
          editor.updateSelectedObjects(
            (o) => ({
              effects: {
                ...o.effects,
                blur: { enabled: !o.effects.blur?.enabled, radius: 4 },
              },
            }),
            'Toggle Blur'
          );
          break;
        case 'fx:radial-blur':
          editor.updateSelectedObjects(
            (o) => ({
              effects: {
                ...o.effects,
                blur: { enabled: true, radius: Math.max(8, (o.effects.blur?.radius ?? 0) + 4) },
              },
            }),
            'Radial Blur'
          );
          break;
        case 'fx:inner-glow':
        case 'fx:feather':
          editor.updateSelectedObjects(
            (o) => ({
              effects: {
                ...o.effects,
                blur: { enabled: true, radius: actionId === 'fx:feather' ? 6 : 3 },
              },
            }),
            actionId === 'fx:feather' ? 'Feather' : 'Inner Glow'
          );
          break;
        case 'fx:raster-settings':
          setStudioModal('raster-effects');
          break;
        case 'fx:3d-extrude':
        case 'fx:3d-revolve':
        case 'fx:3d-inflate':
          editor.focusPanel('appearance');
          editor.setStatusMessage(
            `Opened Appearance panel for ${actionId.replace('fx:3d-', '3D ').toUpperCase()}`
          );
          break;
        case 'fx:opacity-50':
          editor.updateSelectedObjects({ opacity: 0.5 }, '50% Opacity');
          break;
        case 'fx:opacity-100':
          editor.updateSelectedObjects({ opacity: 1 }, '100% Opacity');
          break;
        case 'fx:blend-multiply':
          editor.updateSelectedObjects({ blendMode: 'multiply' }, 'Multiply Blend');
          break;
        case 'fx:zigzag':
          editor.applyPathDistortEffect('zigzag', { amount: 10, detail: 4, smooth: false });
          break;
        case 'fx:zigzag-smooth':
          editor.applyPathDistortEffect('zigzag', { amount: 10, detail: 4, smooth: true });
          break;
        case 'fx:roughen':
          editor.applyPathDistortEffect('roughen', { amount: 8, detail: 4, seed: Date.now() % 9999 });
          break;
        case 'fx:pucker':
          editor.applyPathDistortEffect('pucker', { amount: 0.38 });
          break;
        case 'fx:bloat':
          editor.applyPathDistortEffect('bloat', { amount: 0.38 });
          break;
        case 'fx:twist':
          editor.applyPathDistortEffect('twist', { amount: 65, detail: 4 });
          break;
        case 'view:zoom-in':
          editor.setView((v) => ({ ...v, zoom: Math.min(64, Number((v.zoom * 1.25).toFixed(2))) }));
          break;
        case 'view:zoom-out':
          editor.setView((v) => ({ ...v, zoom: Math.max(0.01, Number((v.zoom * 0.8).toFixed(2))) }));
          break;
        case 'view:fit':
          editor.zoomToFit();
          break;
        case 'view:fit-selection':
          editor.zoomToSelection();
          break;
        case 'view:actual':
          editor.setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 }));
          break;
        case 'view:clear-guides':
          editor.commitDoc((d) => {
            d.guides = [];
          }, 'Clear All Guides');
          break;
        case 'view:add-center-guides':
          editor.commitDoc((d) => {
            const ab = d.artboards.find((a) => a.id === d.activeArtboardId) ?? d.artboards[0];
            d.guides.push(
              { id: nextId('gd'), orientation: 'vertical', position: ab.x + ab.width / 2 },
              { id: nextId('gd'), orientation: 'horizontal', position: ab.y + ab.height / 2 }
            );
          }, 'Add Center Guides');
          editor.setView((v) => ({ ...v, showGuides: true }));
          editor.setStatusMessage('Added horizontal & vertical center guides');
          break;
        case 'view:units-px':
        case 'view:units-pt':
        case 'view:units-mm':
        case 'view:units-in': {
          const unit = actionId.replace('view:units-', '') as UnitType;
          editor.commitDoc((d) => {
            d.units = unit;
          }, `Switch Ruler Units (${unit})`);
          editor.setStatusMessage(`Ruler units: ${unit}`);
          break;
        }
        case 'help:shortcuts':
          setShortcutManagerOpen(true);
          break;
        case 'edit:keyboard-shortcuts':
          setShortcutManagerOpen(true);
          break;
        case 'view:soft-proof':
          setSoftProofOpen(true);
          break;
        case 'view:high-contrast':
          setHighContrast((v) => !v);
          break;
        case 'help:docs':
          setStudioModal('docs');
          break;
        case 'help:tutorial':
          setStudioModal('tutorial');
          break;
        case 'help:about':
          setStudioModal('about');
          break;
        case 'help:updates':
          editor.setStatusMessage('VECTOR MASTER v1.0 is up to date.');
          break;
        case 'help:modes':
          setStudioModal('editing-modes');
          break;
        case 'help:diagnostics':
          setStudioModal('diagnostics');
          break;
        case 'window:ws:web-ui':
          handleChangeEditingMode('layout');
          editor.setView((v) => ({ ...v, snapToPixel: true, showGrid: true }));
          editor.setStatusMessage('Workspace: Web & UI (Snap to Pixel enabled)');
          break;
        case 'window:ws:tracing':
          handleChangeEditingMode('pixel_trace');
          editor.setView((v) => ({ ...v, viewMode: 'pixel', snapToPixel: true }));
          editor.setStatusMessage('Workspace: Tracing / Pixel Edit');
          break;
        case 'dock:toggle-tools':
          setToolsCollapsed((v) => !v);
          break;
        case 'dock:float-tools':
          handleChangeToolsDockPosition(toolsDock.dock === 'float' ? 'left' : 'float', { x: 96, y: 120 });
          break;
        case 'dock:toggle-panels':
          setPanelsCollapsed((v) => !v);
          break;
        case 'dock:toggle-ribbon':
          setRibbonCollapsed((v) => !v);
          break;
        case 'dock:side-left':
          handleChangeDockSide('left');
          break;
        case 'dock:side-right':
          handleChangeDockSide('right');
          break;
        case 'dock:toggle-float':
          handleTogglePanelFloating();
          break;
        case 'dock:reset':
        case 'panel:restore-all':
          handleRestoreAllPanels();
          break;
        case 'pf:unite':
        case 'pf:subtract':
        case 'pf:intersect':
        case 'pf:exclude':
          editor.applyPathfinder(actionId.slice(3) as PathfinderOp);
          break;
        case 'pathfinder:unite':
        case 'pathfinder:subtract':
        case 'pathfinder:intersect':
        case 'pathfinder:divide':
          editor.applyPathfinder(actionId.split(':')[1] as PathfinderOp);
          break;
        case 'file:export-unified':
          setUnifiedExportOpen(true);
          setIsHomeView(false);
          break;
        case 'object:bring-front':
          editor.arrangeSelected('front');
          break;
        case 'object:send-back':
          editor.arrangeSelected('back');
          break;
        case 'object:group':
          editor.groupSelected();
          break;
        case 'object:ungroup':
          editor.ungroupSelected();
          break;
        case 'object:lock':
          editor.commitDoc((d) => {
            for (const id of editor.selectedIds) {
              if (d.objects[id]) d.objects[id].locked = true;
            }
          }, 'Lock Selection');
          break;
        case 'object:unlock-all':
          editor.commitDoc((d) => {
            Object.values(d.objects).forEach((o) => {
              o.locked = false;
            });
          }, 'Unlock All');
          break;
        case 'object:flip-h':
          editor.flipSelected('horizontal');
          break;
        case 'object:flip-v':
          editor.flipSelected('vertical');
          break;
        case 'object:offset-path':
          editor.offsetSelectedPath(8);
          break;
        case 'object:simplify-path':
          editor.simplifySelectedPath(2.5);
          break;
        case 'object:join-paths':
          editor.joinSelectedPaths();
          break;
        case 'object:expand-appearance':
          editor.expandSelectedAppearance();
          break;
        case 'object:release-compound':
          editor.ungroupSelected();
          break;
        case 'view:fullscreen':
          cycleScreenMode();
          break;
        case 'panel:comments':
          editor.focusPanel('comments');
          setIsHomeView(false);
          break;
        case 'type:italic':
          editor.updateSelectedObjects(
            (o) => ({ fontStyle: o.fontStyle === 'italic' ? 'normal' : 'italic' }),
            'Toggle Italic'
          );
          break;
        case 'type:underline':
          editor.updateSelectedObjects(
            (o) => ({ textDecoration: o.textDecoration === 'underline' ? 'none' : 'underline' }),
            'Toggle Underline'
          );
          break;
        case 'view:snap-grid':
          editor.setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }));
          break;
        case 'view:fit':
          editor.zoomToFit();
          break;
        case 'obj:transform-again':
          editor.duplicateSelected();
          break;
        case 'tool:crop':
          editor.setActiveTool('knife');
          editor.setStatusMessage('Use Knife / Crop tool or Clipping Mask to crop selection.');
          break;
      }
    },
    [
      activeTabId,
      closeTab,
      editor,
      handleChangeDockSide,
      handleChangeToolsDockPosition,
      handleExitApplication,
      handleRestoreAllPanels,
      handleTogglePanelFloating,
      performLocalSave,
      toolsDock.dock,
    ]
  );

  const handleOpenVmpFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (isImportableAssetFilename(file.name)) {
        await importFileObjectRef.current(file);
        return;
      }
      const res = await parseProjectFileToDoc(file);
      if (res.kind === 'open-doc') {
        openDocumentInTab(res.doc, res.label);
        editor.setStatusMessage(res.status);
      } else if (res.kind === 'error') {
        editor.setStatusMessage(res.message);
      }
    } catch (err) {
      editor.setStatusMessage(err instanceof Error ? err.message : 'Invalid .vmp / .vm / .vmpack file');
    }
  };

  const importFileObject = useCallback(
    async (file: File) => {
      const layer = editor.doc.layers.find((l) => l.id === editor.doc.activeLayerId) ?? editor.doc.layers[0];
      try {
        const res = await importFileToDocumentPatch(file, layer.id, (msg) => editor.setStatusMessage(msg));
        if (res.kind === 'error') {
          editor.setStatusMessage(res.message);
          return;
        }
        if (res.kind === 'open-doc') {
          openDocumentInTab(res.doc, res.label);
          setIsHomeView(false);
          editor.setStatusMessage(res.status);
          return;
        }
        if (res.gradients && Object.keys(res.gradients).length > 0) {
          editor.commitDoc((draft) => {
            Object.assign(draft.gradients, res.gradients);
          }, 'Import SVG Gradients');
        }
        editor.addObjects(res.objects, true, res.label);
        if (res.rootIds && res.rootIds.length > 0) {
          editor.setSelectedIds(res.rootIds);
        }
        setIsHomeView(false);
        editor.setStatusMessage(res.status);
      } catch (err) {
        editor.setStatusMessage(err instanceof Error ? err.message : 'Import failed.');
      }
    },
    [editor, openDocumentInTab]
  );

  importFileObjectRef.current = importFileObject;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await importFileObject(file);
  };

  const canvasElement = (
    <VectorCanvas
      doc={editor.doc}
      activeArtboard={editor.activeArtboard}
      selectedIds={editor.selectedIds}
      setSelectedIds={editor.setSelectedIds}
      selectedAnchor={editor.selectedAnchor}
      setSelectedAnchor={editor.setSelectedAnchor}
      selectedAnchors={editor.selectedAnchors}
      setSelectedAnchors={editor.setSelectedAnchors}
      activeTool={editor.activeTool}
      setActiveTool={editor.setActiveTool}
      toolOptions={editor.toolOptions}
      onUpdateToolOptions={editor.setToolOptions}
      view={editor.view}
      setView={editor.setView}
      onCommitDoc={editor.commitDoc}
      onMutateSilent={editor.mutateDocSilent}
      onPushSnapshot={editor.pushCurrentSnapshotToHistory}
      onAddObjects={editor.addObjects}
      onModifyAnchor={editor.modifyAnchor}
      onApplyPathfinderUnite={(ids) => editor.applyPathfinder('unite', ids)}
      onApplyPathfinderOp={editor.applyPathfinder}
      onApplyShapeBuilderPieces={editor.applyShapeBuilderPieces}
      isolatedGroupId={isolatedGroupId}
      onSetIsolatedGroupId={setIsolatedGroupId}
      virtualShift={virtualShift}
      virtualAlt={virtualAlt}
      onDeleteSelected={editor.deleteSelected}
      onCopy={editor.copySelected}
      onCut={editor.cutSelected}
      onPaste={() => editor.pasteClipboard(false)}
      onDuplicate={editor.duplicateSelected}
      onGroup={editor.groupSelected}
      onUngroup={editor.ungroupSelected}
      onArrange={editor.arrangeSelected}
      onExpandToPaths={editor.expandSelectedToPaths}
      onRoundAnchorCorners={editor.roundAnchorCorners}
      onSmoothAnchorPoint={editor.smoothAnchorPoint}
      onUpdateSelectedVertex={editor.updateSelectedVertex}
      onSetAnchorsPointType={editor.setSelectedAnchorsPointType}
      onDeleteSelectedAnchors={editor.deleteSelectedAnchors}
      onAlignSelectedAnchors={editor.alignSelectedAnchors}
      onTransformPathTopology={editor.transformSelectedPathTopology}
      onSelectAdjacentVertex={editor.selectAdjacentVertex}
      onApplyRepeatGrid={editor.applyRepeatGrid}
      onRequestOpenQrModal={(x, y) =>
        setQrModalState({
          open: true,
          targetPosition: typeof x === 'number' && typeof y === 'number' ? { x, y } : null,
        })
      }
      onSetStatus={editor.setStatusMessage}
      isTouchLayout={isMobile}
      collabPeers={collabPeers}
      onCollabCursor={(x, y) => collabClientRef.current?.broadcastCursor(x, y)}
      gamutWarningIds={gamutWarningIds}
      spatialQueryPoint={studioEngines.querySpatialPoint}
    />
  );

  // Render panel helper for Mobile Bottom Sheets (full 21-panel parity with Desktop dock)
  const renderMobilePanel = (pid: PanelId) => {
    const sharedProps = {
      doc: editor.doc,
      activeArtboard: editor.activeArtboard,
      selectedObjects: editor.selectedObjects,
      selectedIds: editor.selectedIds,
      setSelectedIds: editor.setSelectedIds,
      onCommitDoc: editor.commitDoc,
      onUpdateSelected: editor.updateSelectedObjects,
      onAlign: editor.alignSelected,
      onDistribute: editor.distributeSelected,
      onPathfinder: editor.applyPathfinder,
      onApplyGradient: editor.applyGradientPreset,
      onAddLayer: editor.addLayer,
      onDeleteLayer: editor.deleteLayer,
      onDuplicateLayer: editor.duplicateLayer,
      onAddObjects: editor.addObjects,
      onStatus: editor.setStatusMessage,
      defaultFillColor: editor.toolOptions.defaultFill,
      defaultStrokeColor: editor.toolOptions.defaultStroke,
      defaultStrokeWidth: editor.toolOptions.strokeWidth,
      defaultFillNone: editor.toolOptions.defaultFillNone,
      defaultStrokeNone: editor.toolOptions.defaultStrokeNone,
      activeSwatchTarget,
      onChangeSwatchTarget: setActiveSwatchTarget,
      onSwapDefaultColors: swapDefaultOrSelectionColors,
      onChangeDefaultFill: (hex: string | null) =>
        editor.setToolOptions((p) =>
          hex === null ? { ...p, defaultFillNone: true } : { ...p, defaultFill: hex, defaultFillNone: false }
        ),
      onChangeDefaultStroke: (hex: string | null) =>
        editor.setToolOptions((p) =>
          hex === null ? { ...p, defaultStrokeNone: true } : { ...p, defaultStroke: hex, defaultStrokeNone: false }
        ),
      onChangeDefaultStrokeWidth: (w: number) =>
        editor.setToolOptions((p) => ({ ...p, strokeWidth: w, defaultStrokeNone: w === 0 })),
      onOpenPrint: () => setPrintModalOpen(true),
      onApplyLiveCompound: editor.applyLiveCompoundBoolean,
      onOffsetPath: editor.offsetSelectedPath,
      onOutlineStroke: editor.outlineSelectedStroke,
      onSimplifyPath: editor.simplifySelectedPath,
      onOpenRecolor: () => setRecolorModalOpen(true),
      onCreatePattern: editor.createPatternFromSelected,
      onUpdateGlobalSwatch: editor.updateGlobalSwatchColor,
      onJoinPaths: editor.joinSelectedPaths,
      onAverageAnchors: editor.averageSelectedAnchors,
      onAddAnchorPoints: editor.addAnchorPointsSelected,
      onSplitIntoGrid: editor.splitSelectedIntoGrid,
      onExpandAppearance: editor.expandSelectedAppearance,
      onConvertLivePaint: editor.convertSelectionToLivePaint,
      activeTool: editor.activeTool,
      selectedAnchor: editor.selectedAnchor,
      setSelectedAnchor: editor.setSelectedAnchor,
      selectedAnchors: editor.selectedAnchors,
      setSelectedAnchors: editor.setSelectedAnchors,
      onUpdateSelectedVertex: editor.updateSelectedVertex,
      onSetAnchorsPointType: editor.setSelectedAnchorsPointType,
      onDeleteSelectedAnchors: editor.deleteSelectedAnchors,
      onAlignSelectedAnchors: editor.alignSelectedAnchors,
      onTransformPathTopology: editor.transformSelectedPathTopology,
      onSelectAdjacentVertex: editor.selectAdjacentVertex,
      onRoundAnchorCorners: editor.roundAnchorCorners,
      onSmoothAnchorPoint: editor.smoothAnchorPoint,
    };
    const advProps = {
      doc: editor.doc,
      activeArtboard: editor.activeArtboard,
      selectedObjects: editor.selectedObjects,
      selectedIds: editor.selectedIds,
      history: editor.history,
      historyIndex: editor.historyIndex,
      onJumpHistory: editor.jumpToHistory,
      onCommitDoc: editor.commitDoc,
      onUpdateSelected: editor.updateSelectedObjects,
      onAddObjects: editor.addObjects,
      onAddArtboard: editor.addArtboard,
      onApplyPalette: editor.applyColorPaletteToSelection,
      onExpandToPaths: editor.expandSelectedToPaths,
      onMutateDocSilent: editor.mutateDocSilent,
      onStatus: editor.setStatusMessage,
      onOffsetPath: editor.offsetSelectedPath,
      onOutlineStroke: editor.outlineSelectedStroke,
      onSimplifyPath: editor.simplifySelectedPath,
      onUpdateBlendSteps: editor.updateBlendSteps,
      onCreateSymbol: editor.createSymbolFromSelection,
      onInsertSymbol: editor.insertSymbolInstance,
      onSyncSymbol: editor.syncSymbolInstances,
      onUnlinkSymbol: editor.unlinkSymbolInstance,
      onApplyWarpPreset: editor.applyWarpPreset,
      onApplyPathDistortEffect: editor.applyPathDistortEffect,
      onReplaceDoc: editor.replaceDocument,
      liveSyncEnabled: editor.liveSyncEnabled,
      onToggleLiveSync: () => editor.setLiveSyncEnabled((v) => !v),
      onApplyGraphicStyle: editor.applyGraphicStyle,
      onSaveGraphicStyle: editor.saveGraphicStyleFromSelection,
      onLinkTextFrames: editor.linkThreadedTextFrames,
      onExpandRepeatGroup: editor.expandSelectedRepeatGroup,
      onFlipIntertwineCrossing: editor.flipIntertwineCrossing,
      onUpdateGraphObjectData: editor.updateGraphObjectData,
      onRunScript: editor.runScriptOnDocument,
      customFontFamilies,
      onRefreshCustomFonts: () => {
        void refreshCustomFonts();
      },
    };
    switch (pid) {
      case 'properties':
        return <PropertiesPanel {...sharedProps} />;
      case 'layers':
        return <LayersPanel {...sharedProps} />;
      case 'color':
        return <ColorPanel {...sharedProps} />;
      case 'swatches':
        return <SwatchesPanel {...sharedProps} />;
      case 'stroke':
        return <StrokePanel {...sharedProps} />;
      case 'appearance':
        return <AppearancePanel {...advProps} />;
      case 'graphic-styles':
        return <GraphicStylesPanel {...advProps} />;
      case 'align':
        return <AlignPanel {...sharedProps} />;
      case 'pathfinder':
        return <PathfinderPanel {...sharedProps} />;
      case 'gradient':
        return <GradientPanel {...sharedProps} />;
      case 'transform':
        return <TransformPanel {...advProps} />;
      case 'character':
      case 'paragraph':
        return <CharacterParagraphPanel {...advProps} />;
      case 'artboards':
        return <ArtboardsPanel {...advProps} />;
      case 'history':
        return <HistoryPanel {...advProps} />;
      case 'assets':
        return <AssetLibraryPanel {...advProps} />;
      case 'actions':
        return <ActionsPanel {...advProps} />;
      case 'links':
        return <LinksPanel {...advProps} />;
      case 'export':
        return (
          <ExportPanel
            doc={editor.doc}
            selectedIds={editor.selectedIds}
            onCommitDoc={editor.commitDoc}
            onStatus={editor.setStatusMessage}
            onOpenPrint={() => setPrintModalOpen(true)}
          />
        );
      case 'doc-info':
        return (
          <EnhancedDocumentInfoPanel
            doc={editor.doc}
            activeArtboard={editor.activeArtboard}
            selectedObjects={editor.selectedObjects}
          />
        );
      case '3d-materials':
        return <ThreeDMaterialsPanel {...sharedProps} view={editor.view} setView={editor.setView} />;
      case 'attributes':
        return <AttributesPanel {...sharedProps} />;
      case 'brushes':
        return <BrushesPanel {...sharedProps} />;
      case 'color-guide':
        return <ColorGuidePanel {...sharedProps} />;
      case 'comments':
        return <CommentsPanel {...sharedProps} />;
      case 'css-properties':
        return <CssPropertiesPanel {...sharedProps} />;
      case 'flattener-preview':
        return <FlattenerPreviewPanel {...sharedProps} view={editor.view} setView={editor.setView} />;
      case 'image-trace':
        return <ImageTracePanel {...sharedProps} />;
      case 'info':
        return <InfoPanel {...sharedProps} />;
      case 'libraries':
        return <LibrariesPanel {...sharedProps} />;
      case 'magic-wand':
        return <MagicWandPanel {...sharedProps} view={editor.view} setView={editor.setView} />;
      case 'navigator':
        return <NavigatorPanel {...sharedProps} view={editor.view} setView={editor.setView} onZoomFit={editor.zoomToFit} />;
      case 'pattern-options':
        return <PatternOptionsPanel {...sharedProps} />;
      case 'separations-preview':
        return <SeparationsPreviewPanel {...sharedProps} view={editor.view} setView={editor.setView} />;
      case 'svg-interactivity':
        return <SvgInteractivityPanel {...sharedProps} />;
      case 'symbols':
        return (
          <SymbolsPanel
            {...sharedProps}
            onCreateSymbol={editor.createSymbolFromSelection}
            onInsertSymbol={editor.insertSymbolInstance}
            onSyncSymbol={editor.syncSymbolInstances}
            onUnlinkSymbol={editor.unlinkSymbolInstance}
          />
        );
      case 'transparency':
        return <TransparencyPanel {...sharedProps} />;
      case 'character-styles':
        return <CharacterStylesPanel {...sharedProps} />;
      case 'paragraph-styles':
        return <ParagraphStylesPanel {...sharedProps} />;
      case 'opentype':
        return <OpenTypePanel {...sharedProps} />;
      case 'glyphs':
        return <GlyphsPanel {...sharedProps} />;
      case 'tabs':
        return <TabsPanel {...sharedProps} />;
      case 'variables':
        return <VariablesPanel {...sharedProps} />;
      case 'version-history':
        return <VersionHistoryPanel {...sharedProps} onReplaceDoc={editor.replaceDocument} />;
      case 'ai-assistant':
        return (
          <Suspense fallback={<div className="p-3 text-[11px] text-[var(--vm-text-muted)]">Loading assistant…</div>}>
            <AiAssistantPanel
              doc={editor.doc}
              activeArtboard={editor.activeArtboard}
              activeTool={editor.activeTool}
              onApplyPalette={editor.applyColorPaletteToSelection}
              onAddObjects={editor.addObjects}
            />
          </Suspense>
        );
    }
  };

  const activeAbIndex = Math.max(
    0,
    editor.doc.artboards.findIndex((ab) => ab.id === editor.doc.activeArtboardId)
  );
  const switchArtboardByIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(editor.doc.artboards.length - 1, idx));
    const ab = editor.doc.artboards[clamped];
    if (!ab) return;
    editor.mutateDocSilent((d) => {
      d.activeArtboardId = ab.id;
    });
    editor.setStatusMessage(`Active Artboard: ${ab.name}`);
  };

  const insertQuickQrToCanvas = () => {
    void (async () => {
      try {
        const { generateVectorQrObjects } = await import('./engine/qrEngine');
        const ab = editor.activeArtboard;
        const size = Math.max(80, Math.round(editor.toolOptions.qrSize || 220));
        const res = generateVectorQrObjects({
          text: editor.toolOptions.qrText,
          errorCorrectionLevel: editor.toolOptions.qrEcc,
          moduleStyle: editor.toolOptions.qrStyle,
          marginModules: editor.toolOptions.qrMargin,
          fgColor: editor.toolOptions.qrFgColor,
          bgColor: editor.toolOptions.qrBgColor,
          transparentBg: editor.toolOptions.qrTransparentBg,
          x: Math.round(ab.x + (ab.width - size) / 2),
          y: Math.round(ab.y + (ab.height - size) / 2),
          size,
          layerId: editor.doc.activeLayerId || editor.doc.layers[0].id,
        });
        editor.addObjects(res.objects, true, `Insert Vector QR (${res.moduleCount}×${res.moduleCount})`);
        editor.setStatusMessage(`Inserted ${res.moduleCount}×${res.moduleCount} vector QR code onto artboard`);
      } catch (err) {
        editor.setStatusMessage(err instanceof Error ? err.message : 'Unable to generate QR code');
      }
    })();
  };

  const insertQuickVectorGridToCanvas = () => {
    void import('./engine/vectorGridEngine').then(({ generateVectorGridObjects }) => {
      const ab = editor.activeArtboard;
      const w = Math.min(480, Math.max(180, Math.round(ab.width * 0.5)));
      const h = Math.min(480, Math.max(180, Math.round(ab.height * 0.5)));
      const res = generateVectorGridObjects({
        x: Math.round(ab.x + (ab.width - w) / 2),
        y: Math.round(ab.y + (ab.height - h) / 2),
        width: w,
        height: h,
        pattern: editor.toolOptions.vectorGridPattern,
        cols: editor.toolOptions.vectorGridCols,
        rows: editor.toolOptions.vectorGridRows,
        strokeColor: editor.toolOptions.defaultStroke,
        strokeWidth: Math.max(1, editor.toolOptions.strokeWidth || 1.5),
        dotRadius: editor.toolOptions.vectorGridDotRadius,
        fillColor: editor.toolOptions.defaultFillNone ? editor.toolOptions.defaultStroke : editor.toolOptions.defaultFill,
        includeBorder: editor.toolOptions.vectorGridIncludeBorder,
        opacity: editor.toolOptions.defaultOpacity ?? 1,
        layerId: editor.doc.activeLayerId || editor.doc.layers[0].id,
      });
      editor.addObjects(res.objects, true, `Generate Vector ${editor.toolOptions.vectorGridPattern} Grid`);
      editor.setStatusMessage(`Generated ${res.rootGroup.name} (${res.elementCount} vector objects)`);
    });
  };

  return (
    <>
      <input
        ref={openVmpInputRef}
        type="file"
        accept=".vmp,.vm,.vmpack,.pdf,.ai,.svg,.eps,.dxf,.png,.jpg,.jpeg,.webp,.json,application/json,application/zip,application/pdf,image/*"
        className="hidden"
        onChange={handleOpenVmpFile}
      />
      <input
        ref={importFileInputRef}
        type="file"
        accept=".svg,.png,.jpg,.jpeg,.webp,.bmp,.gif,.dxf,.pdf,.eps,.ai,.vmp,.vm,.vmpack,.json"
        className="hidden"
        onChange={handleImportFile}
      />

      {isMobile ? (
        <Suspense fallback={<div className="h-screen w-screen bg-[var(--vm-bg-app)]" />}>
        <MobileWorkspace
          doc={editor.doc}
          activeTool={editor.activeTool}
          setActiveTool={editor.setActiveTool}
          toolOptions={editor.toolOptions}
          setToolOptions={editor.setToolOptions}
          selectedObjects={editor.selectedObjects}
          canUndo={editor.historyIndex > 0}
          canRedo={editor.historyIndex < editor.history.length - 1}
          onUndo={editor.undo}
          onRedo={editor.redo}
          onSave={() => {
            void performLocalSave('save');
          }}
          onSaveAsFile={() => {
            void performLocalSave('save-as');
          }}
          onOpenProjectFile={() => {
            void triggerNativeOpenOrInput(openVmpInputRef, true);
          }}
          onImportFile={() => {
            void triggerNativeOpenOrInput(importFileInputRef, false);
          }}
          onOpenPrint={() => setPrintModalOpen(true)}
          onDuplicate={editor.duplicateSelected}
          onDeleteSelected={editor.deleteSelected}
          onGroup={editor.groupSelected}
          onUngroup={editor.ungroupSelected}
          onOpenTemplates={() => setPresetModal({ open: true, tab: 'templates' })}
          onOpenTemplateStudio={() => setTemplateStudio({ open: true, tab: 'fill' })}
          view={editor.view}
          setView={editor.setView}
          virtualShift={virtualShift}
          onToggleVirtualShift={() => setVirtualShift((v) => !v)}
          virtualAlt={virtualAlt}
          onToggleVirtualAlt={() => setVirtualAlt((v) => !v)}
          isolatedGroupId={isolatedGroupId}
          onExitIsolation={() => setIsolatedGroupId(null)}
          onZoomFit={editor.zoomToFit}
          renderPanelContent={renderMobilePanel}
          fillColor={editor.selectedObjects[0]?.fill.color || editor.toolOptions.defaultFill}
          strokeColor={editor.selectedObjects[0]?.stroke.color || editor.toolOptions.defaultStroke}
          fillNone={
            editor.selectedObjects[0]
              ? editor.selectedObjects[0].fill.type === 'none'
              : editor.toolOptions.defaultFillNone
          }
          strokeNone={
            editor.selectedObjects[0]
              ? editor.selectedObjects[0].stroke.type === 'none'
              : editor.toolOptions.defaultStrokeNone
          }
          activeSwatchTarget={activeSwatchTarget}
          onChangeSwatchTarget={setActiveSwatchTarget}
          onSwapColors={swapDefaultOrSelectionColors}
          onResetDefaultColors={resetDefaultColors}
          onSetNoneColor={setNoneColor}
          onChangeFill={handleChangeFill}
          onChangeStroke={handleChangeStroke}
          onChangeUnits={(unit) => {
            editor.commitDoc((d) => {
              d.units = unit;
            }, `Ruler Units (${unit})`);
            editor.setStatusMessage(`Ruler units: ${unit}`);
          }}
          onOpenColorPanel={handleOpenColorPanel}
          onApplyQuickGradient={handleApplyQuickGradient}
          drawMode={editor.toolOptions.drawMode}
          onChangeDrawMode={handleChangeDrawMode}
          onOpenQrModal={() => setQrModalState({ open: true, targetPosition: null })}
          onInsertQuickQr={insertQuickQrToCanvas}
          onInsertVectorGrid={insertQuickVectorGridToCanvas}
          onApplyRepeatGrid={editor.applyRepeatGrid}
          onUpdateSelectedObjects={editor.updateSelectedObjects}
          onApplyFreeDistortPreset={(preset: FreeDistortPresetId) => {
            const bounds = getSelectionBounds(editor.selectedObjects);
            if (!bounds) {
              editor.setStatusMessage('Select a vector shape or path first to apply Free Distort.');
              return;
            }
            void (async () => {
              const [{ buildFreeDistortPresetQuad }, { applyNonDestructiveFreeDistort }] = await Promise.all([
                import('./engine/dynamicWidgetsEngine'),
                import('./engine/liveDistortEngine'),
              ]);
              const quad = buildFreeDistortPresetQuad(bounds, preset);
              editor.commitDoc((draft) => {
                editor.selectedIds.forEach((id) => {
                  const obj = draft.objects[id];
                  if (!obj) return;
                  if (obj.type === 'group' && obj.childrenIds) {
                    obj.childrenIds.forEach((cid) => {
                      const c = draft.objects[cid];
                      if (c) applyNonDestructiveFreeDistort(c, bounds, quad);
                    });
                  } else {
                    applyNonDestructiveFreeDistort(obj, bounds, quad);
                  }
                });
              }, `Free Distort (${preset})`);
            })();
          }}
          onResetFreeDistort={() => {
            void import('./engine/liveDistortEngine').then(({ resetFreeDistortObject }) => {
              editor.commitDoc((draft) => {
                editor.selectedIds.forEach((id) => {
                  const obj = draft.objects[id];
                  if (obj) resetFreeDistortObject(obj);
                });
              }, 'Reset Free Distort');
            });
          }}
        >
          {canvasElement}
        </MobileWorkspace>
        </Suspense>
      ) : (
        <div
          className="h-screen w-screen flex flex-col bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] overflow-hidden"
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            const file = e.dataTransfer?.files?.[0];
            if (file) {
              e.preventDefault();
              void importFileObject(file);
            }
          }}
        >
          {!editor.view.presentationMode && (
            <TitleMenuBar
              doc={editor.doc}
              selectedObjects={editor.selectedObjects}
              activeTool={editor.activeTool}
              onSelectTool={(t) => {
                editor.setActiveTool(t);
                setIsHomeView(false);
              }}
              toolOptions={editor.toolOptions}
              setToolOptions={editor.setToolOptions}
              workspaceMode={editor.preferences.workspaceMode}
              setWorkspaceMode={(m) => editor.setPreferences((p) => ({ ...p, workspaceMode: m }))}
              theme={editor.preferences.theme}
              onToggleTheme={() =>
                editor.setPreferences((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))
              }
              view={editor.view}
              setView={editor.setView}
              openPanels={editor.openPanels}
              onTogglePanel={editor.togglePanel}
              onFocusPanel={editor.focusPanel}
              onResetWorkspace={editor.resetWorkspace}
              canUndo={editor.historyIndex > 0}
              canRedo={editor.historyIndex < editor.history.length - 1}
              onUndo={editor.undo}
              onRedo={editor.redo}
              onAction={handleMenuAction}
              onOpenTemplates={() => setPresetModal({ open: true, tab: 'templates' })}
              onOpenTemplateStudio={() => setTemplateStudio({ open: true, tab: 'fill' })}
              onOpenAi={() => {
                editor.focusPanel('ai-assistant');
                setIsHomeView(false);
              }}
              isHomeView={isHomeView}
              onToggleHomeView={() => setIsHomeView((v) => !v)}
              onApplyPresetWorkspace={applyPresetWorkspace}
              onRoundSelectionCorners={(radius) => {
                if (editor.selectedObjects.length === 0) {
                  editor.setStatusMessage('Select a shape or path first to round corners.');
                  return;
                }
                editor.selectedObjects.forEach((o) => {
                  const pts = (o.pathData ?? shapeToPathData(o)).points.map((_, idx) => idx);
                  editor.roundAnchorCorners(o.id, pts, radius);
                });
              }}
              onSmoothSelection={(tension) => {
                if (editor.selectedObjects.length === 0) {
                  editor.setStatusMessage('Select a shape or path first to smooth anchors.');
                  return;
                }
                editor.selectedObjects.forEach((o) => {
                  const pts = (o.pathData ?? shapeToPathData(o)).points.map((_, idx) => idx);
                  editor.smoothAnchorPoint(o.id, pts, tension);
                });
              }}
              onApplyRepeatGrid={editor.applyRepeatGrid}
              ribbonCollapsed={ribbonCollapsed}
              onToggleRibbon={() => setRibbonCollapsed((v) => !v)}
              panelsCollapsed={panelsCollapsed}
              toolsCollapsed={toolsCollapsed}
              panelDockSide={panelDockSide}
              panelFloating={panelFloating}
              customWorkspaces={editor.preferences.customWorkspaces ?? []}
              onSaveCustomWorkspace={() => setStudioModal('save-workspace')}
              onApplyCustomWorkspace={applyCustomWorkspace}
              onDeleteCustomWorkspace={deleteCustomWorkspace}
              activeEditingMode={activeEditingMode}
              onChangeEditingMode={handleChangeEditingMode}
              hasLastSelection={lastSelectionRef.current.length > 0}
              openTabsCount={tabs.length}
              recentProjects={recentProjects}
              onOpenQrModal={() => setQrModalState({ open: true, targetPosition: null })}
              onInsertQuickQr={() => {
                void (async () => {
                  try {
                    const { generateVectorQrObjects } = await import('./engine/qrEngine');
                    const ab = editor.activeArtboard;
                    const size = Math.max(80, Math.round(editor.toolOptions.qrSize || 220));
                    const res = generateVectorQrObjects({
                      text: editor.toolOptions.qrText,
                      errorCorrectionLevel: editor.toolOptions.qrEcc,
                      moduleStyle: editor.toolOptions.qrStyle,
                      marginModules: editor.toolOptions.qrMargin,
                      fgColor: editor.toolOptions.qrFgColor,
                      bgColor: editor.toolOptions.qrBgColor,
                      transparentBg: editor.toolOptions.qrTransparentBg,
                      x: Math.round(ab.x + (ab.width - size) / 2),
                      y: Math.round(ab.y + (ab.height - size) / 2),
                      size,
                      layerId: editor.doc.activeLayerId || editor.doc.layers[0].id,
                    });
                    editor.addObjects(res.objects, true, `Insert Vector QR (${res.moduleCount}×${res.moduleCount})`);
                    editor.setStatusMessage(`Inserted ${res.moduleCount}×${res.moduleCount} vector QR code onto artboard`);
                  } catch (err) {
                    editor.setStatusMessage(err instanceof Error ? err.message : 'Unable to generate QR code');
                  }
                })();
              }}
              onInsertVectorGrid={() => {
                insertQuickVectorGridToCanvas();
              }}
              liveSyncEnabled={editor.liveSyncEnabled}
              onToggleLiveSync={() => editor.setLiveSyncEnabled((v) => !v)}
              selectedAnchorsCount={editor.selectedAnchors.length || (editor.selectedAnchor ? 1 : 0)}
              onAlignKeyObject={editor.alignSelected}
              onDistributeSpacing={editor.distributeSelected}
              onUpdateSelectedObjects={editor.updateSelectedObjects}
              onApplyFreeDistortPreset={(preset: FreeDistortPresetId) => {
                const bounds = getSelectionBounds(editor.selectedObjects);
                if (!bounds) {
                  editor.setStatusMessage('Select a vector shape or path first to apply Free Distort.');
                  return;
                }
                void (async () => {
                  const [{ buildFreeDistortPresetQuad }, { applyNonDestructiveFreeDistort }] = await Promise.all([
                    import('./engine/dynamicWidgetsEngine'),
                    import('./engine/liveDistortEngine'),
                  ]);
                  const quad = buildFreeDistortPresetQuad(bounds, preset);
                  let count = 0;
                  editor.commitDoc((draft) => {
                    editor.selectedIds.forEach((id) => {
                      const obj = draft.objects[id];
                      if (!obj) return;
                      if (obj.type === 'group' && obj.childrenIds) {
                        obj.childrenIds.forEach((cid) => {
                          const c = draft.objects[cid];
                          if (c && applyNonDestructiveFreeDistort(c, bounds, quad)) count += 1;
                        });
                      } else if (applyNonDestructiveFreeDistort(obj, bounds, quad)) {
                        count += 1;
                      }
                    });
                  }, `Free Distort (${preset})`);
                  editor.setStatusMessage(
                    count > 0
                      ? `Applied non-destructive Free Distort (${preset.replace('-', ' ')}) to ${count} object${count === 1 ? '' : 's'}.`
                      : 'Select a vector shape or path to apply Free Distort.'
                  );
                })();
              }}
              onResetFreeDistort={() => {
                void import('./engine/liveDistortEngine').then(({ resetFreeDistortObject }) => {
                  let resetCount = 0;
                  editor.commitDoc((draft) => {
                    editor.selectedIds.forEach((id) => {
                      const obj = draft.objects[id];
                      if (!obj) return;
                      if (obj.type === 'group' && obj.childrenIds) {
                        obj.childrenIds.forEach((cid) => {
                          const c = draft.objects[cid];
                          if (c && resetFreeDistortObject(c)) resetCount += 1;
                        });
                      } else if (resetFreeDistortObject(obj)) {
                        resetCount += 1;
                      }
                    });
                  }, 'Reset Free Distort');
                  if (resetCount > 0) editor.setStatusMessage(`Restored ${resetCount} distorted object(s) to original shape.`);
                });
              }}
              onUpdateGraphData={(groupId: string, chartType: GraphChartType, valuesCsv: string) => {
                const existing = editor.doc.objects[groupId];
                if (!existing || existing.type !== 'group' || !existing.graphData) return;
                void import('./engine/universalStudioEngine').then(({ createRichDataGraphObjects, parseDelimitedGraphData }) => {
                  const parsed = parseDelimitedGraphData(valuesCsv || existing.graphData!.values.join(', '));
                  const regenerated = createRichDataGraphObjects(
                    {
                      chartType,
                      labels: parsed.labels,
                      values: parsed.values,
                      multiSeries: parsed.multiSeries,
                      seriesNames: parsed.seriesNames,
                    },
                    existing.layerId,
                    { x: existing.x, y: existing.y, width: existing.width, height: existing.height },
                    existing.opacity ?? 1,
                    existing.id
                  );
                  editor.commitDoc((draft) => {
                    const prev = draft.objects[groupId];
                    if (prev?.childrenIds) {
                      for (const cid of prev.childrenIds) delete draft.objects[cid];
                    }
                    for (const item of regenerated) {
                      draft.objects[item.id] = item;
                    }
                  }, 'Update Live Chart Data');
                  editor.setStatusMessage(`Updated chart (${chartType}) with ${parsed.values.length} data points.`);
                });
              }}
              onOpenVersionHistory={() => setCloudModal({ open: true, tab: 'history' })}
              onOpenLiveRoom={() => setCloudModal({ open: true, tab: 'collab' })}
              collabPeerCount={collabStatus === 'connected' ? collabPeers.length : 0}
              isDirty={editor.historyIndex > 0}
              notifications={notifications}
              onClearNotifications={() => setNotifications([])}
            />
          )}

          {/* Phase 4: Context-Aware Ribbon (Mode & Selection Dynamic Sub-bar) */}
          {!editor.view.presentationMode && !isHomeView && (
            <ContextRibbon
              doc={editor.doc}
              activeArtboard={editor.activeArtboard}
              selectedObjects={editor.selectedObjects}
              activeEditingMode={activeEditingMode}
              onChangeEditingMode={handleChangeEditingMode}
              view={editor.view}
              setView={editor.setView}
              collapsed={ribbonCollapsed}
              onToggleCollapse={() => setRibbonCollapsed((v) => !v)}
              onAction={handleMenuAction}
              onCommitDoc={editor.commitDoc}
              onMutateDocSilent={editor.mutateDocSilent}
              onAlign={editor.alignSelected}
              onDistribute={editor.distributeSelected}
              onTraceRaster={async (opts: TraceRibbonState) => {
                const imgObj = editor.selectedObjects.find((o) => o.type === 'image');
                if (!imgObj) {
                  editor.setStatusMessage('Select a raster image first to trace.');
                  return;
                }
                try {
                  editor.setStatusMessage(`Tracing (${opts.preset})...`);
                  const { traceImageObjectToVectors } = await import('./engine/imageTraceEngine');
                  const traced = await traceImageObjectToVectors(imgObj, editor.doc.activeLayerId || editor.doc.layers[0].id, {
                    mode: opts.preset,
                    threshold: opts.threshold,
                    simplifyEpsilon: Math.max(0.4, (100 - opts.paths) / 20),
                    smoothCurves: opts.corners < 75,
                  });
                  if (traced.length > 0) {
                    editor.addObjects(traced, true, `Image Trace (${opts.preset})`);
                    editor.setStatusMessage(`Traced ${traced.length} vector path(s)`);
                  } else {
                    editor.setStatusMessage('No vector contours detected. Try adjusting Threshold.');
                  }
                } catch (err) {
                  editor.setStatusMessage(err instanceof Error ? err.message : 'Image trace failed');
                }
              }}
              onQuickExport={async (opts: ExportRibbonState & { scope: 'selection' | 'artboard'; cleanSvg?: boolean }) => {
                const { exportDocument } = await import('./export/exportEngine');
                const res = await exportDocument(editor.doc, editor.selectedIds, {
                  format: opts.format,
                  scope: opts.scope,
                  scale: opts.scale,
                  transparentBg: opts.format !== 'pdf',
                  backgroundColor: '#FFFFFF',
                  quality: 0.92,
                  filename: `${editor.doc.name}-${opts.scale}x`,
                  printMarks: opts.trimBleed ? { cropMarks: true, bleedBox: true, registrationMarks: false, colorBars: false } : undefined,
                });
                if (!res.canceled) {
                  editor.setStatusMessage(`Exported ${opts.format.toUpperCase()} @ ${opts.scale}x`);
                }
              }}
              onAddArtboard={() => editor.addArtboard()}
              onDeleteArtboard={() => {
                if (editor.doc.artboards.length <= 1) return;
                const activeId = editor.doc.activeArtboardId;
                editor.commitDoc((d) => {
                  d.artboards = d.artboards.filter((a) => a.id !== activeId);
                  if (d.artboards.length > 0) d.activeArtboardId = d.artboards[0].id;
                }, 'Delete Artboard');
              }}
              onFitArtboard={editor.zoomToFit}
              onOpenPanel={(pid) => editor.focusPanel(pid as PanelId)}
              onStatus={editor.setStatusMessage}
            />
          )}

          {/* Main View: Home Start Screen (Ref 1/2) OR Full Studio Workspace (Ref 4) */}
          {isHomeView ? (
            <Suspense fallback={null}>
              <StartWorkspace
                currentDoc={editor.doc}
                onOpenNewDialog={() => setPresetModal({ open: true, tab: 'documents' })}
                onOpenFileDialog={() => setOpenFileDialog({ open: true, mode: 'open' })}
                onImportFileDialog={() => setOpenFileDialog({ open: true, mode: 'import' })}
                onOpenDocument={(newDoc, label) => openDocumentInTab(newDoc, label)}
                onReturnToCanvas={() => {
                  if (tabs.length === 0) {
                    const fallback = createNewDocument({ name: 'Untitled-1', width: 1080, height: 1080 });
                    openDocumentInTab(fallback, 'New Document');
                  } else {
                    setIsHomeView(false);
                  }
                }}
                onOpenAi={() => {
                  editor.focusPanel('ai-assistant');
                  setIsHomeView(false);
                }}
              />
            </Suspense>
          ) : (
            <>
              {/* Middle Creative Workspace */}
              {(() => {
                const dockSharedProps = {
                  doc: editor.doc,
                  activeArtboard: editor.activeArtboard,
                  selectedObjects: editor.selectedObjects,
                  selectedIds: editor.selectedIds,
                  setSelectedIds: editor.setSelectedIds,
                  activeTool: editor.activeTool,
                  history: editor.history,
                  historyIndex: editor.historyIndex,
                  onJumpHistory: editor.jumpToHistory,
                  openPanels: editor.openPanels,
                  activeRightPanel: editor.activeRightPanel,
                  setActiveRightPanel: editor.setActiveRightPanel,
                  panelFocusNonce: editor.panelFocusNonce,
                  onTogglePanel: editor.togglePanel,
                  onCommitDoc: editor.commitDoc,
                  onMutateDocSilent: editor.mutateDocSilent,
                  onUpdateSelected: editor.updateSelectedObjects,
                  onAddObjects: editor.addObjects,
                  onAlign: editor.alignSelected,
                  onDistribute: editor.distributeSelected,
                  onPathfinder: editor.applyPathfinder,
                  onUngroup: editor.ungroupSelected,
                  onSelectShapeBuilder: () => editor.setActiveTool('shape-builder'),
                  onMakeClippingMask: editor.createClippingMask,
                  activeEditingMode,
                  view: editor.view,
                  setView: editor.setView,
                  onZoomFit: editor.zoomToFit,
                  onApplyGradient: editor.applyGradientPreset,
                  onApplyPalette: editor.applyColorPaletteToSelection,
                  onAddLayer: editor.addLayer,
                  onDeleteLayer: editor.deleteLayer,
                  onDuplicateLayer: editor.duplicateLayer,
                  onAddArtboard: editor.addArtboard,
                  onExpandToPaths: editor.expandSelectedToPaths,
                  onStatus: editor.setStatusMessage,
                  defaultFillColor: editor.toolOptions.defaultFill,
                  defaultStrokeColor: editor.toolOptions.defaultStroke,
                  defaultStrokeWidth: editor.toolOptions.strokeWidth,
                  defaultFillNone: editor.toolOptions.defaultFillNone,
                  defaultStrokeNone: editor.toolOptions.defaultStrokeNone,
                  activeSwatchTarget,
                  onChangeSwatchTarget: setActiveSwatchTarget,
                  onSwapDefaultColors: swapDefaultOrSelectionColors,
                  onChangeDefaultFill: handleChangeDefaultFill,
                  onChangeDefaultStroke: handleChangeDefaultStroke,
                  onChangeDefaultStrokeWidth: handleChangeDefaultStrokeWidth,
                  dockSide: panelDockSide,
                  onChangeDockSide: handleChangeDockSide,
                  collapsed: panelsCollapsed,
                  onToggleCollapse: handleTogglePanelsCollapse,
                  floating: panelFloating,
                  onToggleFloating: handleTogglePanelFloating,
                  onOffsetPath: editor.offsetSelectedPath,
                  onOutlineStroke: editor.outlineSelectedStroke,
                  onSimplifyPath: editor.simplifySelectedPath,
                  onUpdateBlendSteps: editor.updateBlendSteps,
                  onCreateSymbol: editor.createSymbolFromSelection,
                  onInsertSymbol: editor.insertSymbolInstance,
                  onSyncSymbol: editor.syncSymbolInstances,
                  onUnlinkSymbol: editor.unlinkSymbolInstance,
                  customFontFamilies,
                  onRefreshCustomFonts: handleRefreshCustomFontsCallback,
                  onOpenPrint: handleOpenPrintModal,
                  onApplyLiveCompound: editor.applyLiveCompoundBoolean,
                  onApplyWarpPreset: editor.applyWarpPreset,
                  onApplyPathDistortEffect: editor.applyPathDistortEffect,
                  onReplaceDoc: editor.replaceDocument,
                  liveSyncEnabled: editor.liveSyncEnabled,
                  onToggleLiveSync: handleToggleLiveSync,
                  onOpenRecolor: handleOpenRecolorModal,
                  onCreatePattern: editor.createPatternFromSelected,
                  onUpdateGlobalSwatch: editor.updateGlobalSwatchColor,
                  onJoinPaths: editor.joinSelectedPaths,
                  onAverageAnchors: editor.averageSelectedAnchors,
                  onAddAnchorPoints: editor.addAnchorPointsSelected,
                  onSplitIntoGrid: editor.splitSelectedIntoGrid,
                  onExpandAppearance: editor.expandSelectedAppearance,
                  onConvertLivePaint: editor.convertSelectionToLivePaint,
                  onApplyGraphicStyle: editor.applyGraphicStyle,
                  onSaveGraphicStyle: editor.saveGraphicStyleFromSelection,
                  onLinkTextFrames: editor.linkThreadedTextFrames,
                  onExpandRepeatGroup: editor.expandSelectedRepeatGroup,
                  onFlipIntertwineCrossing: editor.flipIntertwineCrossing,
                  onUpdateGraphObjectData: editor.updateGraphObjectData,
                  onRunScript: editor.runScriptOnDocument,
                  selectedAnchor: editor.selectedAnchor,
                  setSelectedAnchor: editor.setSelectedAnchor,
                  selectedAnchors: editor.selectedAnchors,
                  setSelectedAnchors: editor.setSelectedAnchors,
                  onUpdateSelectedVertex: editor.updateSelectedVertex,
                  onSetAnchorsPointType: editor.setSelectedAnchorsPointType,
                  onDeleteSelectedAnchors: editor.deleteSelectedAnchors,
                  onAlignSelectedAnchors: editor.alignSelectedAnchors,
                  onTransformPathTopology: editor.transformSelectedPathTopology,
                  onSelectAdjacentVertex: editor.selectAdjacentVertex,
                  onRoundAnchorCorners: editor.roundAnchorCorners,
                  onSmoothAnchorPoint: editor.smoothAnchorPoint,
                  dockManager: fourSideDock,
                  onMovePanelToZone: handleMovePanelToZone,
                  onStartPanelDrag: handleStartPanelDrag,
                  onResetAllDocks: handleResetAllDocks,
                  onRestoreAllPanels: handleRestoreAllPanels,
                  restoreNonce: restorePanelsNonce,
                  onToggleFloatingShade: handleToggleFloatingShade,
                  onUpdateFloatingBounds: handleUpdateFloatingBounds,
                  onBringFloatingToFront: handleBringFloatingToFront,
                  onSetDockSize: handleSetDockSize,
                  onSetDockCollapsed: handleSetDockCollapsed,
                  onSetDockPinned: handleSetDockPinned,
                  onSetDockActiveTab: handleSetDockActiveTab,
                };
                const totalDocked =
                  fourSideDock.order.left.length +
                  fourSideDock.order.right.length +
                  fourSideDock.order.top.length +
                  fourSideDock.order.bottom.length;
                const leftDockPanels = fourSideDock.order.left;
                const rightDockPanels =
                  totalDocked === 0 ? undefined : fourSideDock.order.right;
                const topDockPanels = fourSideDock.order.top;
                const bottomDockPanels = fourSideDock.order.bottom;

                const toolsSidebarNode = !editor.view.presentationMode ? (
                  <ToolsSidebar
                    activeTool={editor.activeTool}
                    onSelectTool={editor.setActiveTool}
                    onDoubleClickTool={(tool) => {
                      const act = getToolDoubleClickAction(tool);
                      if (!act) return;
                      if (act.kind === 'fit-artboard') {
                        editor.zoomToFit();
                        editor.setStatusMessage('Fit Artboard to Window (Ctrl+0)');
                      } else if (act.kind === 'actual-size') {
                        editor.setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 }));
                        editor.setStatusMessage('Actual Size 100% (Ctrl+1)');
                      } else if (act.kind === 'transform') {
                        setUniversalDialog({ kind: 'transform', initialTab: act.mode });
                      } else if (act.kind === 'create-shape') {
                        setUniversalDialog({ kind: 'create-shape', tool: act.tool });
                      } else if (act.kind === 'artboard-setup') {
                        setStudioModal('doc-setup');
                      } else if (act.kind === 'qr-modal') {
                        setQrModalState({ open: true, targetPosition: null });
                      } else if (act.kind === 'tool-info') {
                        editor.setStatusMessage(act.label);
                      }
                    }}
                    workspaceMode={editor.preferences.workspaceMode}
                    fillColor={editor.selectedObjects[0]?.fill.color || editor.toolOptions.defaultFill}
                    strokeColor={editor.selectedObjects[0]?.stroke.color || editor.toolOptions.defaultStroke}
                    fillNone={
                      editor.selectedObjects[0]
                        ? editor.selectedObjects[0].fill.type === 'none'
                        : editor.toolOptions.defaultFillNone
                    }
                    strokeNone={
                      editor.selectedObjects[0]
                        ? editor.selectedObjects[0].stroke.type === 'none'
                        : editor.toolOptions.defaultStrokeNone
                    }
                    activeSwatchTarget={activeSwatchTarget}
                    onChangeSwatchTarget={setActiveSwatchTarget}
                    onSwapColors={swapDefaultOrSelectionColors}
                    onResetDefaultColors={resetDefaultColors}
                    onSetNoneColor={setNoneColor}
                    onOpenColorPanel={handleOpenColorPanel}
                    onApplyQuickGradient={handleApplyQuickGradient}
                    onChangeFill={handleChangeFill}
                    onChangeStroke={handleChangeStroke}
                    drawMode={editor.toolOptions.drawMode}
                    onChangeDrawMode={handleChangeDrawMode}
                    collapsed={toolsCollapsed}
                    onToggleCollapse={() => setToolsCollapsed((v) => !v)}
                    layoutMode={toolsLayout}
                    onChangeLayoutMode={handleChangeToolsLayout}
                    screenMode={screenMode}
                    onCycleScreenMode={cycleScreenMode}
                    dockPosition={toolsDock.dock}
                    floatingBounds={{
                      x: toolsDock.x,
                      y: toolsDock.y,
                      width: toolsDock.width,
                      height: toolsDock.height,
                    }}
                    onChangeDockPosition={handleChangeToolsDockPosition}
                    onChangeFloatingBounds={handleChangeToolsFloatingBounds}
                    onSnapZoneChange={setToolbarSnapZone}
                    onRestoreAllPanels={handleRestoreAllPanels}
                  />
                ) : null;

                return (
                  <div ref={workspaceContainerRef} className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
                    {(toolsLayout === 'horizontal-rows' || toolsDock.dock === 'top') &&
                      toolsDock.dock !== 'bottom' &&
                      toolsDock.dock !== 'float' &&
                      toolsSidebarNode}
                    {!editor.view.presentationMode && topDockPanels.length > 0 && (
                      <PanelErrorBoundary label="Top Dock">
                        <RightDockPanels {...dockSharedProps} dockSlot="top" dockPanels={topDockPanels} />
                      </PanelErrorBoundary>
                    )}
                    <div className="flex-1 min-h-0 flex overflow-hidden">
                      {toolsLayout === 'vertical' && toolsDock.dock === 'left' && toolsSidebarNode}
                      {!editor.view.presentationMode && (
                        <ModularToolbarsDock
                          dock="left"
                          state={modularToolbars}
                          activeTool={editor.activeTool}
                          onSelectTool={editor.setActiveTool}
                          onAction={handleMenuAction}
                          onChangeConfig={handleChangeModularToolbar}
                        />
                      )}

                    {!editor.view.presentationMode && leftDockPanels.length > 0 && (
                      <PanelErrorBoundary label="Left Dock">
                        <RightDockPanels {...dockSharedProps} dockSlot="left" dockPanels={leftDockPanels} />
                      </PanelErrorBoundary>
                    )}

                    {/* Central Document Viewport: Tabs above Infinite Pasteboard Canvas */}
                    <div
                      className="flex-1 min-w-0 h-full relative flex flex-col"
                      onPointerMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const wx = Math.round((e.clientX - rect.left - editor.view.panX) / Math.max(0.05, editor.view.zoom));
                        const wy = Math.round((e.clientY - rect.top - editor.view.panY) / Math.max(0.05, editor.view.zoom));
                        setCursorCoords({ x: wx, y: wy });
                      }}
                    >
                      {!editor.view.presentationMode && (
                        <div className="h-[26px] px-1 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-end gap-0.5 overflow-x-auto shrink-0 select-none">
                          <button
                            type="button"
                            onClick={() => setIsHomeView(true)}
                            title="Home / Start Screen"
                            className="p-1 mb-0.5 rounded-xs hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] shrink-0"
                          >
                            <Home className="w-3 h-3" />
                          </button>

                          {tabs.map((tab) => {
                            const isActive = tab.tabId === activeTabId;
                            const d = isActive ? editor.doc : tab.doc;
                            const dirty = (isActive ? editor.historyIndex : tab.historyIndex) > 0;
                            return (
                              <div
                                key={tab.tabId}
                                draggable
                                onDragStart={() => setDraggedTabId(tab.tabId)}
                                onDragOver={(e) => {
                                  if (draggedTabId && draggedTabId !== tab.tabId) e.preventDefault();
                                }}
                                onDrop={() => {
                                  if (draggedTabId && draggedTabId !== tab.tabId) {
                                    reorderTabs(draggedTabId, tab.tabId);
                                  }
                                  setDraggedTabId(null);
                                }}
                                onDragEnd={() => setDraggedTabId(null)}
                                onMouseEnter={(e) => {
                                  try {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const rawSvg = renderDocumentThumbnailSvg(d);
                                    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawSvg)}`;
                                    setHoveredTabPreview({
                                      tabId: tab.tabId,
                                      name: d.name,
                                      svgUrl,
                                      width: d.artboards[0]?.width ?? 0,
                                      height: d.artboards[0]?.height ?? 0,
                                      objCount: Object.keys(d.objects).length,
                                      colorMode: d.colorMode,
                                      left: Math.max(8, Math.min(window.innerWidth - 220, rect.left)),
                                      top: rect.bottom + 4,
                                    });
                                  } catch {
                                    setHoveredTabPreview(null);
                                  }
                                }}
                                onMouseLeave={() => setHoveredTabPreview(null)}
                                onClick={() => switchToTab(tab.tabId)}
                                className={`group flex items-center gap-1.5 px-2 h-[23px] rounded-t-xs text-[11px] cursor-pointer border-t border-x shrink-0 transition-colors ${
                                  isActive
                                    ? 'bg-[var(--vm-bg-canvas-void)] border-[var(--vm-border)] text-[var(--vm-text-primary)] font-medium'
                                    : 'bg-[var(--vm-bg-panel)] border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                                }`}
                              >
                                <button
                                  type="button"
                                  title={tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    togglePinTab(tab.tabId);
                                  }}
                                  className={`p-0.5 rounded-xs transition-colors ${
                                    tab.pinned
                                      ? 'text-sky-400'
                                      : 'opacity-0 group-hover:opacity-60 hover:!opacity-100 text-[var(--vm-text-muted)]'
                                  }`}
                                >
                                  <Pin className="w-2.5 h-2.5" />
                                </button>
                                <span className="truncate max-w-[230px]">
                                  {d.name}{dirty ? '*' : ''} @ {Math.round((isActive ? editor.view.zoom : tab.view.zoom) * 100)}% ({d.colorMode})
                                </span>
                                {!tab.pinned && (
                                  <button
                                    type="button"
                                    title="Close Tab"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredTabPreview(null);
                                      closeTab(tab.tabId);
                                    }}
                                    className="p-0.5 rounded-xs opacity-60 group-hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-400"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => setPresetModal({ open: true, tab: 'documents' })}
                            title="New Document Tab (Ctrl+N)"
                            className="p-1 mb-0.5 rounded-xs hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] shrink-0"
                          >
                            <Plus className="w-3 h-3" />
                          </button>

                          {hoveredTabPreview && (
                            <div
                              style={{ left: hoveredTabPreview.left, top: hoveredTabPreview.top }}
                              className="fixed z-[95] w-52 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl overflow-hidden pointer-events-none"
                            >
                              <div className="h-28 bg-white/95 p-2 flex items-center justify-center">
                                <img
                                  src={hoveredTabPreview.svgUrl}
                                  alt={hoveredTabPreview.name}
                                  className="max-w-full max-h-full object-contain"
                                />
                              </div>
                              <div className="px-2.5 py-1.5 border-t border-[var(--vm-border)] text-[10px]">
                                <div className="font-semibold text-[var(--vm-text-primary)] truncate">{hoveredTabPreview.name}</div>
                                <div className="text-[var(--vm-text-muted)] font-mono-tabular">
                                  {hoveredTabPreview.width}×{hoveredTabPreview.height} · {hoveredTabPreview.objCount} obj · {hoveredTabPreview.colorMode}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {editor.preferences.workspaceMode === 'beginner' && !editor.preferences.onboardingDismissed && (
                        <div className="px-4 py-1.5 bg-sky-500/10 border-b border-sky-500/25 flex items-center justify-between text-xs shrink-0">
                          <span>
                            <strong className="text-sky-400">Beginner Mode:</strong> Pick a ready-made design in{' '}
                            <button
                              type="button"
                              onClick={() => setPresetModal({ open: true, tab: 'templates' })}
                              className="underline font-semibold text-sky-400"
                            >
                              Templates &amp; Presets
                            </button>{' '}
                            or insert shapes from the Assets panel.
                          </span>
                          <button
                            type="button"
                            onClick={() => editor.setPreferences((p) => ({ ...p, onboardingDismissed: true }))}
                            className="text-[11px] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}

                      <div
                        className={`flex-1 min-h-0 relative flex flex-col ${transparencyGrid ? 'bg-[repeating-conic-gradient(#d1d5db_0%_25%,#f3f4f6_0%_50%)] bg-[length:16px_16px]' : ''}`}
                        style={softProofEnabled ? { filter: SOFT_PROOF_PROFILES[softProofProfile].cssFilter } : undefined}
                      >
                        <div className="pointer-events-none absolute top-2 right-2 z-20">
                          <StudioStatusIndicators
                            softProofEnabled={softProofEnabled}
                            softProofProfile={softProofProfile}
                            gamutWarningCount={softProofReport?.outOfGamutCount ?? 0}
                            gamutOverlayEnabled={gamutOverlayEnabled}
                            onToggleGamutOverlay={() => setGamutOverlayEnabled((v) => !v)}
                            onOpenSoftProof={() => setSoftProofOpen(true)}
                            collabStatus={collabStatus}
                            collabPeerCount={collabPeers.length}
                            onOpenCollab={() => setCloudModal({ open: true, tab: 'collab' })}
                            healthScore={documentHealthReport.score}
                            onOpenHealth={() => setDocumentHealthOpen(true)}
                          />
                        </div>
                        {canvasElement}
                      </div>

                      {!editor.view.presentationMode && (
                        <CommandAndLayoutBar
                          artboards={editor.doc.artboards}
                          activeArtboardId={editor.doc.activeArtboardId}
                          layoutViewMode={layoutViewMode}
                          onSelectModel={() => {
                            setLayoutViewMode('model');
                            editor.setStatusMessage('Model Workspace View');
                          }}
                          onSelectLayout={(artboardId) => {
                            setLayoutViewMode('layout');
                            editor.mutateDocSilent((d) => {
                              d.activeArtboardId = artboardId;
                            });
                            editor.zoomToFit();
                            const idx = editor.doc.artboards.findIndex((a) => a.id === artboardId);
                            editor.setStatusMessage(`Layout ${idx >= 0 ? idx + 1 : 1} View`);
                          }}
                          onAddLayout={() => {
                            editor.addArtboard();
                            setLayoutViewMode('layout');
                          }}
                          commands={[
                            { id: 'align:center', label: 'Align Center', category: 'Arrange' },
                            { id: 'align:left', label: 'Align Left', category: 'Arrange' },
                            { id: 'align:right', label: 'Align Right', category: 'Arrange' },
                            { id: 'align:middle', label: 'Align Middle', category: 'Arrange' },
                            { id: 'type:create-outlines', label: 'Convert to Path', category: 'Text' },
                            { id: 'artboard:add', label: 'Create Artboard', category: 'Layout' },
                            { id: 'object:group', label: 'Group Selection', category: 'Object', shortcut: 'Ctrl+G' },
                            { id: 'object:ungroup', label: 'Ungroup Selection', category: 'Object', shortcut: 'Ctrl+Shift+G' },
                            { id: 'object:bring-front', label: 'Bring to Front', category: 'Arrange' },
                            { id: 'object:send-back', label: 'Send to Back', category: 'Arrange' },
                            { id: 'object:flip-h', label: 'Flip Horizontal', category: 'Transform' },
                            { id: 'object:flip-v', label: 'Flip Vertical', category: 'Transform' },
                            { id: 'pf:unite', label: 'Weld / Unite Paths', category: 'Path' },
                            { id: 'pf:subtract', label: 'Subtract / Trim Front', category: 'Path' },
                            { id: 'pf:intersect', label: 'Intersect Paths', category: 'Path' },
                            { id: 'object:offset-path', label: 'Offset Path', category: 'Path' },
                            { id: 'object:simplify-path', label: 'Simplify Path', category: 'Path' },
                            { id: 'view:toggle-grid', label: 'Toggle Grid', category: 'View' },
                            { id: 'view:toggle-snap', label: 'Toggle Snap', category: 'View' },
                            { id: 'view:toggle-rulers', label: 'Toggle Rulers', category: 'View' },
                            { id: 'view:fit', label: 'Fit Artboard', category: 'View', shortcut: 'Ctrl+0' },
                            { id: 'file:new', label: 'New Document', category: 'File', shortcut: 'Ctrl+N' },
                            { id: 'file:open', label: 'Open File', category: 'File', shortcut: 'Ctrl+O' },
                            { id: 'file:save', label: 'Save Document', category: 'File', shortcut: 'Ctrl+S' },
                            { id: 'file:export-unified', label: 'Export Document', category: 'File' },
                            { id: 'file:print', label: 'Print Document', category: 'File', shortcut: 'Ctrl+P' },
                            { id: 'toolbar:drawing', label: 'Toggle Drawing Toolbar', category: 'Toolbar' },
                            { id: 'toolbar:modify', label: 'Toggle Modify Toolbar', category: 'Toolbar' },
                            { id: 'toolbar:annotation', label: 'Toggle Annotation Toolbar', category: 'Toolbar' },
                            { id: 'dock:float-tools', label: 'Float / Dock Tools Panel', category: 'Workspace' },
                            { id: 'dock:reset', label: 'Restore All Panels', category: 'Workspace' },
                          ] as CommandSuggestion[]}
                          onRunCommand={(cmdId, label) => {
                            if (cmdId === 'align:center') editor.alignSelected('center', true);
                            else if (cmdId === 'align:left') editor.alignSelected('left', true);
                            else if (cmdId === 'align:right') editor.alignSelected('right', true);
                            else if (cmdId === 'align:middle') editor.alignSelected('middle', true);
                            else if (cmdId === 'artboard:add') {
                              editor.addArtboard();
                              setLayoutViewMode('layout');
                            } else if (cmdId === 'view:toggle-grid') editor.setView((v) => ({ ...v, showGrid: !v.showGrid }));
                            else if (cmdId === 'view:toggle-snap') editor.setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }));
                            else if (cmdId === 'view:toggle-rulers') editor.setView((v) => ({ ...v, showRulers: !v.showRulers }));
                            else if (cmdId === 'view:fit') editor.zoomToFit();
                            else if (cmdId === 'toolbar:drawing') handleToggleModularToolbar('drawing');
                            else if (cmdId === 'toolbar:modify') handleToggleModularToolbar('modify');
                            else if (cmdId === 'toolbar:annotation') handleToggleModularToolbar('annotation');
                            else handleMenuAction(cmdId);
                            editor.setStatusMessage(`Ran command: ${label}`);
                            return true;
                          }}
                          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
                        />
                      )}
                    </div>

                      {!editor.view.presentationMode && (
                        <ModularToolbarsDock
                          dock="right"
                          state={modularToolbars}
                          activeTool={editor.activeTool}
                          onSelectTool={editor.setActiveTool}
                          onAction={handleMenuAction}
                          onChangeConfig={handleChangeModularToolbar}
                        />
                      )}
                      {!editor.view.presentationMode && (totalDocked === 0 || (rightDockPanels && rightDockPanels.length > 0)) && (
                        <PanelErrorBoundary label="Right Dock">
                          <RightDockPanels {...dockSharedProps} dockSlot="right" dockPanels={rightDockPanels} />
                        </PanelErrorBoundary>
                      )}
                      {toolsLayout === 'vertical' && toolsDock.dock === 'right' && toolsSidebarNode}
                      {!editor.view.presentationMode && (
                        <ModularToolbarsDock
                          dock="float"
                          state={modularToolbars}
                          activeTool={editor.activeTool}
                          onSelectTool={editor.setActiveTool}
                          onAction={handleMenuAction}
                          onChangeConfig={handleChangeModularToolbar}
                          onSnapZoneChange={setToolbarSnapZone}
                        />
                      )}
                    </div>
                    {!editor.view.presentationMode && bottomDockPanels.length > 0 && (
                      <PanelErrorBoundary label="Bottom Dock">
                        <RightDockPanels {...dockSharedProps} dockSlot="bottom" dockPanels={bottomDockPanels} />
                      </PanelErrorBoundary>
                    )}
                    {toolsDock.dock === 'bottom' && toolsSidebarNode}
                    {toolsDock.dock === 'float' && toolsSidebarNode}
                    {!editor.view.presentationMode && fourSideDock.floating.length > 0 && (
                      <PanelErrorBoundary label="Floating Panels">
                        <RightDockPanels {...dockSharedProps} dockSlot="floating" />
                      </PanelErrorBoundary>
                    )}
                    <DockDropOverlay
                      active={Boolean(activePanelDrag) || Boolean(toolbarSnapZone)}
                      hoveredZone={activePanelDrag?.hoveredZone ?? toolbarSnapZone}
                      dragLabel={activePanelDrag?.label ?? ''}
                      cursorX={activePanelDrag?.cursorX ?? 0}
                      cursorY={activePanelDrag?.cursorY ?? 0}
                    />
                  </div>
                );
              })()}

              {/* Bottom Status Bar with Active Tool & Precision CAD Controls */}
              {!editor.view.presentationMode && (
                <footer className="h-6 px-2 bg-[var(--vm-bg-app)] border-t border-[var(--vm-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--vm-text-secondary)] select-none shrink-0 overflow-x-auto">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {/* Zoom Preset Selector + +/- */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMenuAction('view:zoom-out')}
                        className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)]"
                        title="Zoom Out"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <select
                        value="custom"
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'fit') editor.zoomToFit();
                          else if (val === '1') editor.setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 }));
                          else editor.setView((v) => ({ ...v, zoom: Number(val) }));
                        }}
                        className="bg-[var(--vm-bg-app)] border border-[var(--vm-border)] rounded px-1 py-0 text-[11px] font-mono-tabular focus:outline-none"
                        title="Zoom Level"
                      >
                        <option value="custom">{Math.round(editor.view.zoom * 100)}%</option>
                        <option value="0.25">25%</option>
                        <option value="0.5">50%</option>
                        <option value="0.667">66.7%</option>
                        <option value="1">100%</option>
                        <option value="1.5">150%</option>
                        <option value="2">200%</option>
                        <option value="4">400%</option>
                        <option value="fit">Fit Artboard</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleMenuAction('view:zoom-in')}
                        className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)]"
                        title="Zoom In"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="text-[var(--vm-border)]">|</span>

                    {/* Artboard Pager Controls */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={activeAbIndex === 0}
                        onClick={() => switchArtboardByIndex(0)}
                        title="First Artboard"
                        className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
                      >
                        <ChevronsLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={activeAbIndex === 0}
                        onClick={() => switchArtboardByIndex(activeAbIndex - 1)}
                        title="Previous Artboard"
                        className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <select
                        value={editor.doc.activeArtboardId}
                        onChange={(e) => {
                          const nextAbId = e.target.value;
                          editor.mutateDocSilent((d) => {
                            d.activeArtboardId = nextAbId;
                          });
                          editor.zoomToFit();
                        }}
                        className="bg-transparent px-1 text-[11px] font-mono-tabular focus:outline-none max-w-[140px]"
                      >
                        {editor.doc.artboards.map((ab, idx) => (
                          <option key={ab.id} value={ab.id} className="bg-[var(--vm-bg-panel)]">
                            {idx + 1} · {ab.name} ({ab.width}×{ab.height})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={activeAbIndex >= editor.doc.artboards.length - 1}
                        onClick={() => switchArtboardByIndex(activeAbIndex + 1)}
                        title="Next Artboard"
                        className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={activeAbIndex >= editor.doc.artboards.length - 1}
                        onClick={() => switchArtboardByIndex(editor.doc.artboards.length - 1)}
                        title="Last Artboard"
                        className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
                      >
                        <ChevronsRight className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="text-[var(--vm-border)]">|</span>
                    <span className="font-medium text-[var(--vm-text-primary)] whitespace-nowrap">
                      {getToolById(editor.activeTool).name}
                    </span>
                    <span className="text-[var(--vm-border)] hidden md:inline">·</span>
                    <span className="truncate max-w-[180px] text-[var(--vm-text-muted)] hidden md:inline">
                      {editor.statusMessage}
                    </span>
                  </div>

                  {/* CAD Precision Controls: Rulers (px/mm/in), Interactive Guides, Smart Guides, Grid, Magnetic Snap, OSNAP, Polar Tracking */}
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => editor.setView((v) => ({ ...v, showRulers: !v.showRulers }))}
                        title="Toggle Top & Left Rulers (Drag onto canvas or double-click ruler to create guide lines)"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                          editor.view.showRulers
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                            : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                        }`}
                      >
                        RULERS
                      </button>
                      <select
                        value={editor.doc.units}
                        onChange={(e) => {
                          const unit = e.target.value as UnitType;
                          editor.commitDoc((d) => {
                            d.units = unit;
                          }, `Ruler Units (${unit})`);
                          editor.setStatusMessage(`Ruler units: ${unit}`);
                        }}
                        title="Ruler Units: Pixel (px), Point (pt), Millimeter (mm), Inch (in)"
                        className="bg-[var(--vm-bg-app)] border border-[var(--vm-border)] rounded px-1 py-0.5 text-[10px] font-mono-tabular text-sky-300 focus:outline-none uppercase"
                      >
                        <option value="px">PX</option>
                        <option value="pt">PT</option>
                        <option value="mm">MM</option>
                        <option value="in">IN</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => editor.setView((v) => ({ ...v, showGuides: !v.showGuides }))}
                      title="Toggle Interactive Guide Lines & Guide Snapping"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                        editor.view.showGuides
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                      }`}
                    >
                      GUIDES
                    </button>
                    <button
                      type="button"
                      onClick={() => editor.setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides }))}
                      title="Toggle Dynamic Smart Guides & Equal-Spacing Snapping"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                        editor.view.showSmartGuides
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                      }`}
                    >
                      SMART
                    </button>
                    <button
                      type="button"
                      onClick={() => editor.setView((v) => ({ ...v, showGrid: !v.showGrid }))}
                      title="Toggle Grid Visibility"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                        editor.view.showGrid
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                      }`}
                    >
                      GRID
                    </button>
                    <button
                      type="button"
                      onClick={() => editor.setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }))}
                      title="Toggle Magnetic Grid Intersection Snapping"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                        editor.view.snapToGrid
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                      }`}
                    >
                      SNAP
                    </button>

                    <span className="text-[var(--vm-border)] mx-0.5">|</span>

                    {/* OSNAP Master + Individual Point Modes */}
                    <button
                      type="button"
                      onClick={() =>
                        editor.setView((v) => ({
                          ...v,
                          snapToPoint: !v.snapToPoint,
                          snapToObject: !v.snapToPoint,
                        }))
                      }
                      title="Toggle Object Snapping (OSNAP)"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                        editor.view.snapToPoint
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                      }`}
                    >
                      OSNAP
                    </button>
                    {editor.view.snapToPoint && (
                      <div className="hidden lg:flex items-center gap-0.5">
                        {(
                          [
                            { key: 'snapEndpoints', short: 'END', title: 'Snap End Point', defaultOn: true },
                            { key: 'snapMidpoints', short: 'MID', title: 'Snap Mid Point', defaultOn: true },
                            { key: 'snapCenters', short: 'CTR', title: 'Snap Center Point', defaultOn: true },
                            { key: 'snapIntersections', short: 'INT', title: 'Snap Intersection Point', defaultOn: true },
                            { key: 'snapPerpendicular', short: 'PERP', title: 'Snap Perpendicular Point', defaultOn: true },
                            { key: 'snapVertices', short: 'VTX', title: 'Snap Vertex Point', defaultOn: true },
                            { key: 'snapNearest', short: 'EDGE', title: 'Snap Nearest On-Edge Point', defaultOn: false },
                          ] as const
                        ).map((item) => {
                          const active = editor.view[item.key] ?? item.defaultOn;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              title={item.title}
                              onClick={() =>
                                editor.setView((v) => ({
                                  ...v,
                                  [item.key]: !(v[item.key] ?? item.defaultOn),
                                }))
                              }
                              className={`px-1 py-0.5 rounded text-[9px] font-mono-tabular border transition-colors ${
                                active
                                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 dark:bg-[#0d2b51] dark:border-[#2c5286] dark:text-[#38bdf8]'
                                  : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120] opacity-60'
                              }`}
                            >
                              {item.short}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <span className="text-[var(--vm-border)] mx-0.5">|</span>

                    {/* Polar Tracking Toggle + Angle Selector */}
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => editor.setView((v) => ({ ...v, polarEnabled: !(v.polarEnabled ?? true) }))}
                        title="Toggle Polar Tracking (30°, 45°, 60°, 75°, 90°)"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                          editor.view.polarEnabled ?? true
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                            : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                        }`}
                      >
                        POLAR
                      </button>
                      <select
                        value={editor.view.polarPreset ?? '30-45-60-75-90'}
                        onChange={(e) =>
                          editor.setView((v) => ({
                            ...v,
                            polarEnabled: true,
                            polarPreset: e.target.value as PolarPreset,
                          }))
                        }
                        title="Polar Tracking Angles"
                        className="bg-[var(--vm-bg-app)] border border-[var(--vm-border)] rounded px-1 py-0.5 text-[10px] font-mono-tabular text-[var(--vm-text-secondary)] focus:outline-none"
                      >
                        <option value="30-45-60-75-90">30°,45°,60°,75°,90°</option>
                        <option value="15">15° Inc</option>
                        <option value="30">30° Inc</option>
                        <option value="45">45° Inc</option>
                        <option value="90">90° Ortho</option>
                      </select>
                    </div>

                    <span className="text-[var(--vm-border)] mx-0.5">|</span>

                    {/* Perspective Grid Quick Toggle + Mode Selector */}
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          editor.setView((v) => {
                            const curr = v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS;
                            const nextMode: PerspectiveMode = curr.mode === 'off' ? '2-point' : 'off';
                            return { ...v, perspective: { ...curr, mode: nextMode } };
                          })
                        }
                        title="Toggle 1-Point / 2-Point / 3-Point Perspective Grid (Shift+I)"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                          (editor.view.perspective?.mode ?? 'off') !== 'off'
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                            : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)] dark:bg-[#071120]'
                        }`}
                      >
                        PERSP
                      </button>
                      <select
                        value={editor.view.perspective?.mode ?? 'off'}
                        onChange={(e) =>
                          editor.setView((v) => {
                            const curr = v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS;
                            return {
                              ...v,
                              perspective: { ...curr, mode: e.target.value as PerspectiveMode },
                            };
                          })
                        }
                        title="Perspective Grid Mode"
                        className="bg-[var(--vm-bg-app)] border border-[var(--vm-border)] rounded px-1 py-0.5 text-[10px] font-mono-tabular text-[var(--vm-text-secondary)] focus:outline-none"
                      >
                        <option value="off">Off</option>
                        <option value="1-point">1-Pt</option>
                        <option value="2-point">2-Pt</option>
                        <option value="3-point">3-Pt</option>
                      </select>
                    </div>

                    <span className="hidden xl:inline text-[var(--vm-border)] mx-0.5">|</span>

                    <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono-tabular text-[var(--vm-text-muted)] whitespace-nowrap">
                      <span>
                        X:{cursorCoords ? cursorCoords.x : 0} Y:{cursorCoords ? cursorCoords.y : 0}
                      </span>
                      <span>·</span>
                      <span>
                        {editor.selectedObjects.length > 0
                          ? `${editor.selectedObjects.length} sel (${Math.round(editor.selectedObjects[0].width)}×${Math.round(editor.selectedObjects[0].height)})`
                          : `${editor.activeArtboard.width}×${editor.activeArtboard.height} ${editor.doc.units}`}
                      </span>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => handleMenuAction('file:toggle-color-mode')}
                        title="Click to toggle RGB / CMYK"
                        className="px-1.5 py-0 rounded hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)] font-mono-tabular"
                      >
                        {editor.doc.colorMode}
                      </button>
                      <span>·</span>
                      <span>SVG</span>
                      {typeof performance !== 'undefined' &&
                        'memory' in performance &&
                        typeof (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize === 'number' && (
                          <>
                            <span>·</span>
                            <span>
                              {Math.round(
                                ((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize /
                                  (1024 * 1024))
                              )}{' '}
                              MB
                            </span>
                          </>
                        )}
                    </div>
                  </div>
                </footer>
              )}
            </>
          )}
        </div>
      )}

      {presetModal.open && (
        <Suspense fallback={null}>
          <PresetTemplateModal
            isOpen={presetModal.open}
            initialTab={presetModal.tab}
            onClose={() => setPresetModal((p) => ({ ...p, open: false }))}
            onCreateDocument={(newDoc, label) => openDocumentInTab(newDoc, label)}
            onUseTemplateForFill={(newDoc, label) => {
              openDocumentInTab(newDoc, label);
              setTemplateStudio({ open: true, tab: 'fill' });
            }}
            onApplyPalette={editor.applyColorPaletteToSelection}
          />
        </Suspense>
      )}

      {templateStudio.open && (
        <Suspense fallback={null}>
          <TemplateStudioModal
            isOpen={templateStudio.open}
            initialTab={templateStudio.tab}
            doc={editor.doc}
            onClose={() => setTemplateStudio((p) => ({ ...p, open: false }))}
            onUpdateDoc={(nextDoc, label) => {
              editor.commitDoc((d) => {
                Object.assign(d, nextDoc);
              }, label ?? 'Template Update');
            }}
            onOpenDocumentInTab={(newDoc, label) => openDocumentInTab(newDoc, label)}
          />
        </Suspense>
      )}

      {recoverableDoc && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-lg bg-[var(--vm-bg-panel)] border border-sky-500/60 shadow-xl flex items-center gap-3 text-xs text-[var(--vm-text-primary)] max-w-[92vw]"
          role="status"
        >
          <span className="truncate">
            Unsaved session found: <strong>{recoverableDoc.name}</strong> ({Object.keys(recoverableDoc.objects).length} objects)
          </span>
          <button
            type="button"
            onClick={() => {
              openDocumentInTab(recoverableDoc, `Recovered ${recoverableDoc.name}`);
              setRecoverableDoc(null);
            }}
            className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold whitespace-nowrap shrink-0"
          >
            Restore Session
          </button>
          <button
            type="button"
            onClick={() => {
              clearAutosaveRecovery();
              setRecoverableDoc(null);
            }}
            className="px-2 py-1 rounded border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {studioModal && (
        <Suspense fallback={null}>
          <StudioModals
            modal={studioModal}
            onClose={() => setStudioModal(null)}
            doc={editor.doc}
            onCommitDoc={editor.commitDoc}
            preferences={editor.preferences}
            setPreferences={editor.setPreferences}
            onSaveCustomWorkspace={saveCustomWorkspace}
            onDeleteCustomWorkspace={deleteCustomWorkspace}
            activeEditingMode={activeEditingMode}
            onChangeEditingMode={handleChangeEditingMode}
            onStatusMessage={editor.setStatusMessage}
          />
        </Suspense>
      )}

      {qrModalState.open && (
        <Suspense fallback={null}>
          <QrGeneratorModal
            isOpen={qrModalState.open}
            onClose={() => setQrModalState({ open: false, targetPosition: null })}
            activeArtboard={editor.activeArtboard}
            activeLayerId={editor.doc.activeLayerId || editor.doc.layers[0].id}
            targetPosition={qrModalState.targetPosition}
            toolOptions={editor.toolOptions}
            onUpdateToolOptions={editor.setToolOptions}
            onInsertQrObjects={(objs, label) => {
              editor.addObjects(objs, true, label);
              editor.setStatusMessage(label);
            }}
          />
        </Suspense>
      )}

      {printModalOpen && (
        <Suspense fallback={null}>
          <PrintStudioModal
            isOpen={printModalOpen}
            onClose={() => setPrintModalOpen(false)}
            doc={editor.doc}
            selectedIds={editor.selectedIds}
            onStatus={editor.setStatusMessage}
          />
        </Suspense>
      )}

      {recolorModalOpen && (
        <Suspense fallback={null}>
          <RecolorArtworkModal
            open={recolorModalOpen}
            onClose={() => setRecolorModalOpen(false)}
            doc={editor.doc}
            selectedIds={editor.selectedIds}
            onCommitDoc={editor.commitDoc}
            onStatus={editor.setStatusMessage}
          />
        </Suspense>
      )}

      {universalDialog && (
        <Suspense fallback={null}>
          <UniversalToolDialog
            mode={universalDialog}
        hasSelection={editor.selectedIds.length > 0}
        defaultPolygonSides={editor.toolOptions.polygonSides}
        defaultStarSpikes={editor.toolOptions.starSpikes}
        defaultCornerRadius={editor.toolOptions.cornerRadius}
        onClose={() => setUniversalDialog(null)}
        onApplyTransform={(params: NumericTransformParams) => {
          if (editor.selectedIds.length === 0) return;
          const bounds = getSelectionBounds(editor.selectedObjects);
          const center = bounds
            ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
            : {
                x: editor.activeArtboard.x + editor.activeArtboard.width / 2,
                y: editor.activeArtboard.y + editor.activeArtboard.height / 2,
              };
          rememberLastTransform(params);
          const createdIds: string[] = [];
          editor.commitDoc((draft) => {
            const cloneRec = (src: typeof draft.objects[string], parentId?: string | null): string => {
              const cid = nextId('obj');
              const copy = structuredClone(src);
              copy.id = cid;
              copy.parentId = parentId;
              if (copy.type === 'group' && copy.childrenIds?.length) {
                copy.childrenIds = copy.childrenIds
                  .map((childId) => (draft.objects[childId] ? cloneRec(draft.objects[childId], cid) : null))
                  .filter((x): x is string => Boolean(x));
              }
              draft.objects[cid] = copy;
              if (!parentId) {
                const layer = draft.layers.find((l) => l.id === copy.layerId) ?? draft.layers[0];
                layer.objectIds.push(cid);
              }
              return cid;
            };
            const targets = params.copy
              ? editor.selectedIds
                  .map((id) => (draft.objects[id] ? cloneRec(draft.objects[id], draft.objects[id].parentId) : null))
                  .filter((x): x is string => Boolean(x))
              : editor.selectedIds;
            if (params.copy) createdIds.push(...targets);
            for (const id of targets) {
              const obj = draft.objects[id];
              if (obj) applyNumericTransformToObject(obj, params, center);
            }
          }, `${params.copy ? 'Copy & ' : ''}${params.mode.charAt(0).toUpperCase() + params.mode.slice(1)}`);
          if (params.copy && createdIds.length > 0) {
            editor.setSelectedIds(createdIds);
          }
          editor.setStatusMessage(
            `${params.copy ? 'Copied & ' : 'Applied '}${params.mode} transform`
          );
        }}
        onCreateShape={(params: ExactShapeCreateParams) => {
          const layer = editor.doc.layers.find((l) => l.id === editor.doc.activeLayerId) ?? editor.doc.layers[0];
          const cx = editor.activeArtboard.x + editor.activeArtboard.width / 2;
          const cy = editor.activeArtboard.y + editor.activeArtboard.height / 2;
          const x = Math.round(cx - params.width / 2);
          const y = Math.round(cy - params.height / 2);
          const typeMap: Partial<Record<ToolId, 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'path'>> = {
            rect: 'rect',
            'rounded-rect': 'rect',
            ellipse: 'ellipse',
            polygon: 'polygon',
            star: 'star',
            line: 'line',
            arc: 'path',
            spiral: 'path',
          };
          const objType = typeMap[params.tool] ?? 'rect';
          const shape = createVectorObject(objType, layer.id, {
            x,
            y,
            width: params.width,
            height: params.height,
            rx: params.tool === 'rounded-rect' ? params.cornerRadius ?? 16 : 0,
            ry: params.tool === 'rounded-rect' ? params.cornerRadius ?? 16 : 0,
            sides: params.tool === 'polygon' ? params.sides ?? 6 : undefined,
            spikes: params.tool === 'star' ? params.spikes ?? 5 : undefined,
            innerRadiusRatio: params.tool === 'star' ? params.innerRadiusRatio ?? 0.48 : undefined,
            fill:
              params.tool === 'line' || params.tool === 'arc' || params.tool === 'spiral' || editor.toolOptions.defaultFillNone
                ? createDefaultFill({ type: 'none', color: editor.toolOptions.defaultFill })
                : createDefaultFill({ color: editor.toolOptions.defaultFill }),
            stroke: editor.toolOptions.defaultStrokeNone
              ? createDefaultStroke({ type: 'none', width: 0 })
              : createDefaultStroke({
                  color: editor.toolOptions.defaultStroke,
                  width: editor.toolOptions.strokeWidth,
                }),
          });
          if (params.tool === 'arc') {
            shape.pathData = {
              closed: false,
              points: [
                { id: nextId(), x: 0, y: params.height, outHandle: { dx: 0, dy: -params.height * 0.55 }, pointType: 'smooth' },
                { id: nextId(), x: params.width, y: 0, inHandle: { dx: -params.width * 0.55, dy: 0 }, pointType: 'smooth' },
              ],
            };
          } else if (params.tool === 'spiral') {
            const pts = [];
            const steps = 36;
            for (let i = 0; i <= steps; i++) {
              const t = i / steps;
              const ang = t * Math.PI * 5;
              const r = t * (Math.min(params.width, params.height) / 2);
              pts.push({
                id: nextId(),
                x: params.width / 2 + Math.cos(ang) * r,
                y: params.height / 2 + Math.sin(ang) * r,
                pointType: 'smooth' as const,
              });
            }
            shape.pathData = { closed: false, points: pts };
          }
          editor.addObjects([shape], true, `Create ${params.tool}`);
          editor.setActiveTool('select');
          editor.setStatusMessage(`Created ${params.width}×${params.height}px ${params.tool}`);
          }}
        />
        </Suspense>
      )}

      {studioPrefsOpen && (
        <Suspense fallback={null}>
          <PreferencesDialog
            open={studioPrefsOpen}
            value={studioPrefs}
            onApply={(next) => {
              setStudioPrefs(next);
              editor.setPreferences((p) => ({
                ...p,
                theme: next.general.uiBrightness === 'light' ? 'light' : 'dark',
                defaultUnits: next.units.rulerUnits === 'cm' ? 'mm' : next.units.rulerUnits,
                autoSaveIntervalSec: next.fileRecovery.autoSaveIntervalSec,
              }));
              editor.setStatusMessage('Preferences saved');
            }}
            onClose={() => setStudioPrefsOpen(false)}
          />
        </Suspense>
      )}

      {unifiedExportOpen && (
        <Suspense fallback={null}>
          <UnifiedExportDialog
            open={unifiedExportOpen}
            doc={editor.doc}
            activeArtboardId={editor.activeArtboard.id}
            onClose={() => setUnifiedExportOpen(false)}
            onNotify={(msg) => editor.setStatusMessage(msg)}
            onFixBanglaFontsToNoto={() => {
              const bengaliRe = /[\u0980-\u09FF]/;
              let fixed = 0;
              editor.commitDoc((draft) => {
                for (const obj of Object.values(draft.objects)) {
                  if (obj.type !== 'text' || !obj.text || !bengaliRe.test(obj.text)) continue;
                  const fam = (obj.fontFamily || '').trim();
                  if (!fam || /bengali|siliguri/i.test(fam)) continue;
                  obj.fontFamily = 'Noto Sans Bengali';
                  fixed += 1;
                }
              }, 'Fix Bengali Fonts to Noto Sans Bengali');
              return fixed;
            }}
            onFixMissingFonts={(objectIds, fallbackFont = 'Inter') => {
              if (objectIds.length === 0) return 0;
              const idSet = new Set(objectIds);
              const bengaliRe = /[\u0980-\u09FF]/;
              let fixed = 0;
              editor.commitDoc((draft) => {
                for (const obj of Object.values(draft.objects)) {
                  if (obj.type !== 'text' || !idSet.has(obj.id)) continue;
                  const nextFont = obj.text && bengaliRe.test(obj.text) ? 'Noto Sans Bengali' : fallbackFont;
                  if (obj.fontFamily !== nextFont) {
                    obj.fontFamily = nextFont;
                    fixed += 1;
                  }
                }
              }, 'Replace Missing Fonts');
              return fixed;
            }}
            onSelectFlaggedObjects={(ids) => {
              if (ids.length === 0) return;
              editor.setSelectedIds(ids);
              setUnifiedExportOpen(false);
              editor.setStatusMessage(
                `Selected ${ids.length} flagged object${ids.length === 1 ? '' : 's'} for inspection`
              );
            }}
            onClampOutOfGamut={(profile) => {
              const report = analyzeDocumentSoftProof(editor.doc, profile);
              if (report.issues.length === 0) return 0;
              const inkLimit = SOFT_PROOF_PROFILES[profile].inkLimit;
              let clampedCount = 0;
              editor.commitDoc((draft) => {
                for (const issue of report.issues) {
                  const obj = draft.objects[issue.objectId];
                  if (!obj) continue;
                  if (issue.channel === 'fill' && obj.fill?.type === 'solid' && obj.fill.color) {
                    const nextHex = clampHexToSafeCmyk(obj.fill.color, inkLimit).safeHex;
                    if (nextHex.toUpperCase() !== obj.fill.color.toUpperCase()) {
                      obj.fill.color = nextHex;
                      clampedCount += 1;
                    }
                  } else if (issue.channel === 'stroke' && obj.stroke?.type === 'solid' && obj.stroke.color) {
                    const nextHex = clampHexToSafeCmyk(obj.stroke.color, inkLimit).safeHex;
                    if (nextHex.toUpperCase() !== obj.stroke.color.toUpperCase()) {
                      obj.stroke.color = nextHex;
                      clampedCount += 1;
                    }
                  }
                }
              }, `Clamp Colors to Safe ${profile.toUpperCase()}`);
              return clampedCount;
            }}
            onSaveExportBytes={async (fileName, bytes, mimeType) => {
              const extMatch = fileName.match(/\.([a-z0-9]+)$/i);
              const ext = extMatch ? extMatch[1].toLowerCase() : 'bin';
              const res = await saveLocalFileWithDialog({
                suggestedName: fileName,
                mimeType,
                extension: ext,
                description: `${ext.toUpperCase()} File (*.${ext})`,
                title: 'Export File',
                content: bytes,
                forceDialog: true,
                preserveLastPath: false,
                allowDirectDownloadFallback: true,
              });
              if (res.canceled) {
                editor.setStatusMessage('Export cancelled');
              } else if (res.ok) {
                editor.setStatusMessage(
                  res.method === 'download'
                    ? `Downloaded ${res.location || fileName}`
                    : `Saved ${res.location || fileName}`
                );
              } else if (res.error) {
                editor.setStatusMessage(res.error);
              }
            }}
          />
        </Suspense>
      )}

      {saveDialogState.open && (
        <Suspense fallback={null}>
          <SaveFileDialog
            open={saveDialogState.open}
            mode={saveDialogState.mode}
            initialName={saveDialogState.initialName}
            initialFormat={saveDialogState.initialFormat}
            reason={saveDialogState.reason}
            currentPreviewSvg={saveDialogState.open ? renderDocumentThumbnailSvg(editor.doc) : undefined}
            currentDimensions={
              saveDialogState.open
                ? { width: editor.activeArtboard.width, height: editor.activeArtboard.height }
                : undefined
            }
            currentObjectCount={saveDialogState.open ? Object.keys(editor.doc.objects).length : undefined}
            onCancel={() => setSaveDialogState((prev) => ({ ...prev, open: false }))}
            onSaveToBrowserOnly={() => {
              setSaveDialogState((prev) => ({ ...prev, open: false }));
              void editor.saveCurrentProject();
            }}
            onConfirmSave={(filename, format, useNativePicker, extraOptions, targetDirHandle) => {
              void handleConfirmSaveDialog(filename, format, useNativePicker, extraOptions, targetDirHandle);
            }}
          />
        </Suspense>
      )}

      {crashDialogOpen && (
        <Suspense fallback={null}>
          <CrashRecoveryDialog
            open={crashDialogOpen}
            sessions={crashSessions}
            busySessionId={crashBusyId}
            error={crashError}
            onDismiss={() => setCrashDialogOpen(false)}
            onDiscard={async (sessionId) => {
              const manager = recoveryManagerRef.current;
              if (manager) {
                await manager.dispatch({ type: 'RECOVERY_DISCARDED', sessionId });
              }
              const remaining = crashSessions.filter((s) => s.sessionId !== sessionId);
              setCrashSessions(remaining);
              if (remaining.length === 0) setCrashDialogOpen(false);
              editor.setStatusMessage('Discarded recovery session');
            }}
            onRecover={async (sessionId) => {
              const storage = recoveryStorageRef.current;
              if (!storage) return;
              setCrashBusyId(sessionId);
              setCrashError(null);
              try {
                const report = await replayRecoverySession<VectorDocument>({
                  sessionDir: `${recoveryRootRef.current}/${sessionId}`,
                  storage,
                  parseSnapshot: (raw) => JSON.parse(raw) as VectorDocument,
                  applyEntry: (d) => d,
                });
                if (!report.recoveredDoc) {
                  throw new Error(report.warnings[0] || 'Unable to replay snapshot.');
                }
                openDocumentInTab(report.recoveredDoc, 'Recovered Session');
                setIsHomeView(false);
                const remaining = crashSessions.filter((s) => s.sessionId !== sessionId);
                setCrashSessions(remaining);
                if (remaining.length === 0) setCrashDialogOpen(false);
                editor.setStatusMessage(
                  report.warnings.length > 0
                    ? `Recovered session (${report.warnings.length} warning(s))`
                    : 'Recovered unsaved session cleanly'
                );
              } catch (err) {
                setCrashError(err instanceof Error ? err.message : 'Recovery failed.');
              } finally {
                setCrashBusyId(null);
              }
            }}
          />
        </Suspense>
      )}

      {exitDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vm-exit-dialog-title"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setExitDialogOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2 id="vm-exit-dialog-title" className="text-sm font-semibold">
                  Close Vector Master
                </h2>
                <p className="text-xs text-[var(--vm-text-secondary)] mt-1 leading-relaxed">
                  Your browser blocks closing this tab automatically. Press{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] font-mono">
                    Ctrl+W
                  </kbd>{' '}
                  (or{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] font-mono">
                    Cmd+W
                  </kbd>
                  ) or close the browser tab to exit.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cancel close"
                onClick={() => setExitDialogOpen(false)}
                className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setExitDialogOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:opacity-90"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitDialogOpen(false);
                  setIsHomeView(true);
                  editor.setStatusMessage('Returned to Start Screen');
                }}
                className="px-3 py-1.5 rounded-lg text-xs border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)]"
              >
                Start Screen
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitDialogOpen(false);
                  void handleMenuAction('file:save');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500 text-white hover:bg-sky-600"
              >
                Save Project
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.close();
                  } catch {
                    // still blocked by browser
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500 text-white hover:bg-rose-600"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
      {cloudModal.open && (
        <Suspense fallback={null}>
      <StudioCloudToolsModal
        open={cloudModal.open}
        initialTab={cloudModal.tab}
        doc={editor.doc}
        onClose={() => setCloudModal((p) => ({ ...p, open: false }))}
        onRestoreSnapshot={(snapDoc, label) => {
          editor.commitDoc((draft) => {
            const cloned = JSON.parse(JSON.stringify(snapDoc));
            for (const k of Object.keys(draft)) delete (draft as unknown as Record<string, unknown>)[k];
            Object.assign(draft, cloned);
          }, `Restore Snapshot: ${label}`);
          editor.setStatusMessage(`Restored local snapshot "${label}"`);
        }}
        collabStatus={collabStatus}
        collabRoomId={collabRoomId}
        collabPeers={collabPeers}
        onJoinRoom={(roomId, name) => {
          collabClientRef.current?.disconnect();
          setCollabRoomId(roomId);
          const client = new CollabRoomClient(roomId, name, {
            onStatus: (st, detail) => {
              setCollabStatus(st);
              if (detail) editor.setStatusMessage(detail);
            },
            onPeersChange: setCollabPeers,
            onRemoteDoc: (remoteDoc) => {
              isRemoteCollabUpdateRef.current = true;
              editor.mutateDocSilent((draft) => {
                const cloned = JSON.parse(JSON.stringify(remoteDoc));
                for (const k of Object.keys(draft)) delete (draft as unknown as Record<string, unknown>)[k];
                Object.assign(draft, cloned);
              });
              editor.setStatusMessage(`Synced document from room #${roomId}`);
            },
            onRemoteUpsert: (obj) => {
              isRemoteCollabUpdateRef.current = true;
              undoOwnerGuardRef.current.markRemoteEdit(obj.id, 'remote');
              editor.mutateDocSilent((draft) => {
                const next = applyIdempotentObjectUpsert(draft, obj);
                draft.objects = next.objects;
              });
            },
            onRemoteDelete: (objId) => {
              isRemoteCollabUpdateRef.current = true;
              undoOwnerGuardRef.current.markRemoteEdit(objId, 'remote');
              editor.mutateDocSilent((draft) => {
                const next = applyIdempotentObjectDelete(draft, objId);
                draft.objects = next.objects;
              });
            },
          });
          collabClientRef.current = client;
          client.connect();
        }}
        onLeaveRoom={() => {
          collabClientRef.current?.disconnect();
          collabClientRef.current = null;
          setCollabRoomId(null);
        }}
        onPushRoomDoc={() => {
          collabClientRef.current?.syncDocument(editor.doc);
          editor.setStatusMessage(`Broadcasted document to room #${collabRoomId}`);
        }}
        onStatus={editor.setStatusMessage}
      />
        </Suspense>
      )}

      {openFileDialog.open && (
        <Suspense fallback={null}>
          <OpenFileDialog
            open={openFileDialog.open}
            mode={openFileDialog.mode}
            hasRecovery={crashSessions.length > 0}
            onOpenRecovery={() => {
              setOpenFileDialog((p) => ({ ...p, open: false }));
              setCrashDialogOpen(true);
            }}
            onCancel={() => setOpenFileDialog((p) => ({ ...p, open: false }))}
            onOpenProjectId={(projectId, name) => {
              setOpenFileDialog((p) => ({ ...p, open: false }));
              void loadProjectFromStore(projectId).then((loaded) => {
                if (loaded) {
                  openDocumentInTab(loaded, `Open ${name}`);
                  pushToast(`Opened "${name}"`, 'success');
                } else {
                  pushToast(`Could not load "${name}"`, 'error');
                }
              });
            }}
            onOpenLocalFile={(file) => {
              setOpenFileDialog((p) => ({ ...p, open: false }));
              void importFileObject(file);
            }}
            onBrowseNativePicker={(mode) => {
              setOpenFileDialog((p) => ({ ...p, open: false }));
              if (mode === 'project') void triggerNativeOpenOrInput(openVmpInputRef, true);
              else void triggerNativeOpenOrInput(importFileInputRef, false);
            }}
          />
        </Suspense>
      )}

      {commandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            onRunMenuAction={(actionId) => void handleMenuAction(actionId)}
            onSelectTool={(toolId) => editor.setActiveTool(toolId)}
            onFocusPanel={(panelId) => editor.focusPanel(panelId)}
            onApplyPresetWorkspace={applyPresetWorkspace}
            onOpenWindowManager={() => setWindowManagerOpen(true)}
            onOpenFileDialog={() => setOpenFileDialog({ open: true, mode: 'open' })}
            onToggleTheme={() => editor.setPreferences((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))}
            onOpenShortcutManager={() => setShortcutManagerOpen(true)}
            onOpenSoftProof={() => setSoftProofOpen(true)}
            onOpenDocumentHealth={() => setDocumentHealthOpen(true)}
            onOpenVersionHistory={() => setCloudModal({ open: true, tab: 'history' })}
            onOpenLiveRoom={() => setCloudModal({ open: true, tab: 'collab' })}
            onOpenTemplateStudio={() => setTemplateStudio({ open: true, tab: 'fill' })}
            onOpenTemplates={() => setPresetModal({ open: true, tab: 'documents' })}
            onToggleHighContrast={() => {
              setHighContrast((v) => {
                const next = !v;
                pushToast(next ? 'High-contrast accessibility mode enabled.' : 'High-contrast mode disabled.', 'info');
                return next;
              });
            }}
            recentProjects={recentProjects}
            onOpenRecentProject={(projectId, name) => {
              void loadProjectFromStore(projectId).then((loaded) => {
                if (loaded) openDocumentInTab(loaded, `Open ${name}`);
              });
            }}
            onRecordHistory={(label) => editor.setStatusMessage(`Executed: ${label}`)}
          />
        </Suspense>
      )}

      {windowManagerOpen && (
        <Suspense fallback={null}>
          <WorkspaceWindowManagerModal
            open={windowManagerOpen}
            onClose={() => setWindowManagerOpen(false)}
            activePanelId={editor.activeRightPanel}
            customWorkspaces={editor.preferences.customWorkspaces ?? []}
            onSaveCustomWorkspace={saveCustomWorkspace}
            onApplyCustomWorkspace={applyCustomWorkspace}
            onDeleteCustomWorkspace={deleteCustomWorkspace}
            onApplyPresetWorkspace={applyPresetWorkspace}
            onResetWorkspace={() => {
              handleRestoreAllPanels();
              editor.resetWorkspace();
              pushToast('Workspace reset to default layout.', 'info');
            }}
            onMoveActivePanelToZone={(zone) => {
              handleMovePanelToZone(editor.activeRightPanel, zone);
              pushToast(`Moved ${editor.activeRightPanel} panel to ${zone}.`, 'info');
            }}
            onSetAllDocksPinned={(pinned) => {
              setFourSideDock((prev) => ({
                ...prev,
                pinned: { left: pinned, right: pinned, top: pinned, bottom: pinned },
              }));
              pushToast(pinned ? 'Pinned all docked panels.' : 'Set all docks to auto-hide.', 'info');
            }}
            onSetAllDocksCollapsed={(collapsed) => {
              setFourSideDock((prev) => ({
                ...prev,
                collapsed: { left: collapsed, right: collapsed, top: collapsed, bottom: collapsed },
              }));
              setPanelsCollapsed(collapsed);
            }}
            onExportLayoutsJson={() => {
              const payload = JSON.stringify(
                {
                  version: 1,
                  exportedAt: new Date().toISOString(),
                  customWorkspaces: editor.preferences.customWorkspaces ?? [],
                  dockState: fourSideDock,
                },
                null,
                2
              );
              const blob = new Blob([payload], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'vector-master-layouts.json';
              a.click();
              URL.revokeObjectURL(url);
              pushToast('Exported custom workspace layouts JSON.', 'success');
            }}
            onImportLayoutsJson={(raw) => {
              const parsed = JSON.parse(raw) as { customWorkspaces?: CustomWorkspacePreset[] };
              if (!parsed || !Array.isArray(parsed.customWorkspaces)) {
                throw new Error('Invalid workspace layout file format.');
              }
              editor.setPreferences((p) => ({
                ...p,
                customWorkspaces: [...(p.customWorkspaces ?? []), ...(parsed.customWorkspaces ?? [])],
              }));
              pushToast(`Imported ${parsed.customWorkspaces.length} workspace layout(s).`, 'success');
            }}
            onOpenShortcutManager={() => setShortcutManagerOpen(true)}
            onNotify={(msg, variant) => pushToast(msg, variant ?? 'info')}
          />
        </Suspense>
      )}

      {shortcutManagerOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutManagerModal
            open={shortcutManagerOpen}
            onClose={() => setShortcutManagerOpen(false)}
            onNotify={(msg, variant) => pushToast(msg, variant ?? 'info')}
          />
        </Suspense>
      )}

      {softProofOpen && (
        <Suspense fallback={null}>
          <SoftProofPanelModal
            open={softProofOpen}
            onClose={() => setSoftProofOpen(false)}
            doc={editor.doc}
            enabled={softProofEnabled}
            onToggleEnabled={(en) => {
              setSoftProofEnabled(en);
              pushToast(en ? `Soft-proofing enabled (${SOFT_PROOF_PROFILES[softProofProfile].label}).` : 'Soft-proofing disabled.', 'info');
            }}
            profile={softProofProfile}
            onChangeProfile={(p) => setSoftProofProfile(p)}
            onClampSafeCmyk={(fixes) => {
              editor.commitDoc((draft) => {
                for (const fix of fixes) {
                  const obj = draft.objects[fix.objectId];
                  if (!obj) continue;
                  if (fix.channel === 'fill') obj.fill.color = fix.safeHex;
                  else obj.stroke.color = fix.safeHex;
                }
              }, 'Auto-Clamp Safe CMYK Colors');
              pushToast(`Clamped ${fixes.length} color channel(s) to safe ${SOFT_PROOF_PROFILES[softProofProfile].inkLimit}% CMYK gamut.`, 'success');
            }}
          />
        </Suspense>
      )}

      {documentHealthOpen && (
        <Suspense fallback={null}>
          <DocumentHealthModal
            open={documentHealthOpen}
            onClose={() => setDocumentHealthOpen(false)}
            doc={editor.doc}
            onSelectAndZoomObject={(objectId) => {
              if (!editor.doc.objects[objectId]) return;
              editor.setSelectedIds([objectId]);
              setPendingHealthZoomId(objectId);
            }}
            onRemoveObject={(objectId) => {
              editor.commitDoc((draft) => {
                removeObjectFromDraft(draft, objectId);
              }, 'Remove Broken Image');
              editor.setSelectedIds((prev) => prev.filter((id) => id !== objectId));
              pushToast('Removed broken image object.', 'success');
            }}
            onAssignFallbackFont={(objectId) => {
              editor.commitDoc((draft) => {
                assignFallbackFontOnDraft(draft, objectId, 'Noto Sans');
              }, 'Assign Fallback Font (Noto Sans)');
              pushToast('Assigned fallback font Noto Sans.', 'success');
            }}
            onSimplifyPath={(objectId) => {
              let stats = { before: 0, after: 0 };
              editor.commitDoc((draft) => {
                stats = simplifyObjectPathOnDraft(draft, objectId, 4.0);
              }, 'Simplify Heavy Path');
              pushToast(`Simplified path from ${stats.before} to ${stats.after} anchor points.`, 'success');
            }}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(pendingCloseTabId)}
        title="Unsaved Changes"
        message={`Save changes to "${tabs.find((t) => t.tabId === pendingCloseTabId)?.doc.name ?? editor.doc.name}" before closing this tab?`}
        variant="warning"
        confirmLabel="Save & Close"
        secondaryLabel="Discard Changes"
        cancelLabel="Cancel"
        onCancel={() => setPendingCloseTabId(null)}
        onSecondary={() => {
          if (pendingCloseTabId) finalizeCloseTab(pendingCloseTabId);
          setPendingCloseTabId(null);
        }}
        onConfirm={() => {
          const targetId = pendingCloseTabId;
          setPendingCloseTabId(null);
          void editor.saveCurrentProject().then(() => {
            if (targetId) finalizeCloseTab(targetId);
            pushToast('Saved project and closed tab.', 'success');
          });
        }}
      />

      <ToastHost
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <OfflineIndicator />

      {studioEngines.pendingCrashCandidates.length > 0 && !crashDialogOpen && (
        <div
          role="alert"
          className="fixed bottom-9 right-3 z-[105] max-w-sm rounded-lg border border-amber-500/40 bg-neutral-900/95 px-3 py-2 text-xs text-neutral-100 shadow-xl flex items-center gap-3"
        >
          <span className="truncate">
            Recover interrupted session &ldquo;{studioEngines.pendingCrashCandidates[0].meta.title}&rdquo;?
          </span>
          <button
            type="button"
            onClick={() => {
              const top = studioEngines.pendingCrashCandidates[0];
              const restored = studioEngines.restoreEngineRecovery(top.meta.sessionId);
              if (restored) {
                openDocumentInTab(restored, 'Recovered Session');
                pushToast('Restored unsaved session from crash journal.', 'success');
              }
            }}
            className="px-2 py-1 rounded bg-amber-500 text-black font-semibold shrink-0 hover:bg-amber-400"
          >
            Restore
          </button>
          <button
            type="button"
            onClick={() => studioEngines.discardEngineRecovery(studioEngines.pendingCrashCandidates[0].meta.sessionId)}
            className="text-neutral-400 hover:text-white shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
