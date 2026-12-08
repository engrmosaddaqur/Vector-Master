import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useVectorEditor } from './app/useVectorEditor';
import { VectorCanvas } from './canvas/VectorCanvas';
import { MobileWorkspace } from './components/MobileWorkspace';
import { PresetTemplateModal } from './components/PresetTemplateModal';
import { StudioModalType, StudioModals } from './components/StudioModals';
import { TitleMenuBar } from './components/TitleMenuBar';
import { ToolsSidebar } from './components/ToolsSidebar';
import { createDefaultFill, createNewDocument, createVectorObject } from './engine/documentFactory';
import { nextId } from './engine/pathEngine';
import { PanelId, ToolId } from './engine/types';
import { exportDocument } from './export/exportEngine';
import {
  importDxfToObjects,
  importPdfToObjects,
  importSvgPackage,
  readImageFileAsVectorObject,
  validateVmpProject,
} from './import/fileImporter';
import { AiAssistantPanel } from './panels/AiAssistantPanel';
import { AssetLibraryPanel, ExportPanel } from './panels/AdvancedPanels';
import { ColorPanel, LayersPanel, PropertiesPanel } from './panels/CoreDesignPanels';
import { RightDockPanels } from './panels/RightDockPanels';

declare global {
  interface Window {
    electronAPI?: {
      minimize?: () => void;
      maximize?: () => void;
      close?: () => void;
      saveVmpFile?: (defaultName: string, content: string) => Promise<boolean>;
      onOpenFile?: (cb: (content: string, fileName: string) => void) => (() => void) | void;
    };
  }
}

export default function App() {
  const editor = useVectorEditor();
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 768);
  const [presetModal, setPresetModal] = useState<{ open: boolean; tab: 'templates' | 'documents' | 'projects' }>({
    open: false,
    tab: 'templates',
  });
  const [studioModal, setStudioModal] = useState<StudioModalType>(null);

  const openVmpInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Listen for Windows Explorer .vmp file open via Electron IPC if present
  const { replaceDocument, setStatusMessage } = editor;
  useEffect(() => {
    const unsubscribe = window.electronAPI?.onOpenFile?.((content, fileName) => {
      try {
        const parsed = validateVmpProject(content);
        replaceDocument(parsed, `Open ${fileName}`);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Failed to open .vmp file.');
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [replaceDocument, setStatusMessage]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        editor.undo();
        return;
      }
      if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        editor.redo();
        return;
      }
      if (mod && key === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          exportDocument(editor.doc, editor.selectedIds, {
            format: 'vmp',
            scope: 'artboard',
            scale: 1,
            transparentBg: false,
            backgroundColor: '#FFFFFF',
            quality: 1,
            filename: editor.doc.name,
          });
        } else {
          editor.saveCurrentProject();
        }
        return;
      }
      if (mod && key === 'n') {
        e.preventDefault();
        setPresetModal({ open: true, tab: 'documents' });
        return;
      }
      if (mod && key === 'o') {
        e.preventDefault();
        openVmpInputRef.current?.click();
        return;
      }
      if (mod && key === 'e') {
        e.preventDefault();
        editor.togglePanel('export');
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
        editor.setView((v) => ({ ...v, zoom: 1 }));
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
        window.print();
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
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editor.activeTool === 'direct-select' && editor.selectedAnchor) {
          e.preventDefault();
          editor.modifyAnchor('delete', editor.selectedAnchor.objId, editor.selectedAnchor.pointIndex);
          return;
        }
        if (editor.selectedIds.length > 0) {
          e.preventDefault();
          editor.deleteSelected();
          return;
        }
      }

      // Arrow key nudging
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && editor.selectedIds.length > 0) {
        e.preventDefault();
        const step = (e.shiftKey ? 10 : 1) * editor.preferences.nudgeStep;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        editor.updateSelectedObjects((o) => ({ x: o.x + dx, y: o.y + dy }), 'Nudge');
        return;
      }

      // Shift+Letter & Single-letter tool shortcuts
      if (!mod && !e.altKey) {
        if (e.shiftKey) {
          const shiftMap: Record<string, ToolId> = {
            a: 'group-select',
            c: 'convert-anchor',
            b: 'blob-brush',
            e: 'eraser',
            m: 'shape-builder',
            w: 'width',
            s: 'symbol',
            o: 'artboard',
          };
          if (shiftMap[key]) {
            editor.setActiveTool(shiftMap[key]);
            return;
          }
        } else {
          const map: Record<string, ToolId> = {
            v: 'select',
            a: 'direct-select',
            y: 'magic-wand',
            q: 'lasso',
            p: 'pen',
            m: 'rect',
            l: 'ellipse',
            t: 'text',
            n: 'pencil',
            b: 'paintbrush',
            i: 'eyedropper',
            g: 'gradient',
            u: 'mesh',
            w: 'blend',
            r: 'rotate',
            o: 'reflect',
            s: 'scale',
            e: 'free-transform',
            c: 'scissors',
            j: 'graph',
            '\\': 'line',
            h: 'hand',
            z: 'zoom',
          };
          if (map[key]) {
            editor.setActiveTool(map[key]);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  const handleMenuAction = useCallback(
    async (actionId: string) => {
      if (actionId.startsWith('prop:strokeWidth:')) {
        const w = Number(actionId.split(':')[2]) || 0;
        editor.updateSelectedObjects(
          (o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }),
          'Stroke Width'
        );
        return;
      }

      switch (actionId) {
        case 'file:new':
          setPresetModal({ open: true, tab: 'documents' });
          break;
        case 'file:templates':
          setPresetModal({ open: true, tab: 'templates' });
          break;
        case 'file:recent':
          setPresetModal({ open: true, tab: 'projects' });
          break;
        case 'file:open':
          openVmpInputRef.current?.click();
          break;
        case 'file:save':
          await editor.saveCurrentProject();
          break;
        case 'file:save-as':
        case 'file:save-copy':
          if (window.electronAPI?.saveVmpFile) {
            await window.electronAPI.saveVmpFile(
              `${editor.doc.name}.vmp`,
              JSON.stringify(editor.doc, null, 2)
            );
          } else {
            await exportDocument(editor.doc, editor.selectedIds, {
              format: 'vmp',
              scope: 'artboard',
              scale: 1,
              transparentBg: false,
              backgroundColor: '#FFFFFF',
              quality: 1,
              filename: actionId === 'file:save-copy' ? `${editor.doc.name}-copy` : editor.doc.name,
            });
          }
          break;
        case 'file:import':
          importFileInputRef.current?.click();
          break;
        case 'file:export':
          if (!editor.openPanels.includes('export')) editor.togglePanel('export');
          editor.setActiveRightPanel('export');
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
          window.print();
          break;
        case 'file:close':
          editor.replaceDocument(
            createNewDocument({ name: 'Untitled Illustration', width: 1080, height: 1080 }),
            'New Empty Document'
          );
          break;
        case 'file:exit':
          if (window.electronAPI?.close) window.electronAPI.close();
          else editor.setStatusMessage('Use browser tab or Save before closing.');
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
        case 'edit:delete':
          editor.deleteSelected();
          break;
        case 'edit:preferences':
          setStudioModal('preferences');
          break;
        case 'select:all':
          editor.selectAll();
          break;
        case 'select:none':
          editor.deselectAll();
          break;
        case 'select:inverse':
          editor.selectInverse();
          break;
        case 'select:same-fill':
          editor.selectByCriteria('fill');
          break;
        case 'select:same-stroke':
          editor.selectByCriteria('stroke');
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
        case 'obj:clip':
          editor.createClippingMask();
          break;
        case 'obj:compound':
          editor.makeCompoundPath();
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
        case 'obj:align-center':
          editor.alignSelected('center', true);
          editor.alignSelected('middle', true);
          break;
        case 'obj:dist-h':
          editor.distributeSelected('horizontal');
          break;
        case 'type:create':
          editor.setActiveTool('text');
          break;
        case 'type:on-path':
          editor.setActiveTool('type-on-path');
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
        case 'fx:opacity-50':
          editor.updateSelectedObjects({ opacity: 0.5 }, '50% Opacity');
          break;
        case 'fx:opacity-100':
          editor.updateSelectedObjects({ opacity: 1 }, '100% Opacity');
          break;
        case 'fx:blend-multiply':
          editor.updateSelectedObjects({ blendMode: 'multiply' }, 'Multiply Blend');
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
        case 'help:shortcuts':
          setStudioModal('shortcuts');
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
      }
    },
    [editor]
  );

  const handleOpenVmpFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateVmpProject(text);
      editor.replaceDocument(parsed, `Open ${file.name}`);
    } catch (err) {
      editor.setStatusMessage(err instanceof Error ? err.message : 'Invalid .vmp file');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const layer = editor.doc.layers.find((l) => l.id === editor.doc.activeLayerId) ?? editor.doc.layers[0];

    try {
      if (ext === 'vmp') {
        const parsed = validateVmpProject(await file.text());
        editor.replaceDocument(parsed, `Import ${file.name}`);
      } else if (ext === 'svg') {
        const pkg = importSvgPackage(await file.text(), layer.id);
        if (pkg.objects.length === 0) {
          editor.setStatusMessage('No vector elements found in SVG.');
          return;
        }
        if (Object.keys(pkg.gradients).length > 0) {
          editor.commitDoc((draft) => {
            Object.assign(draft.gradients, pkg.gradients);
          }, 'Import SVG Gradients');
        }
        editor.addObjects(pkg.objects, true, `Import SVG (${pkg.rootIds.length} root item(s))`);
        if (pkg.rootIds.length > 0) {
          editor.setSelectedIds(pkg.rootIds);
        }
        editor.setStatusMessage(`Imported ${pkg.objects.length} editable SVG element(s)`);
      } else if (ext === 'dxf') {
        const objs = importDxfToObjects(await file.text(), layer.id);
        editor.addObjects(objs, true, `Import DXF (${objs.length} items)`);
      } else if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(ext)) {
        const imgObj = await readImageFileAsVectorObject(file, layer.id);
        editor.addObjects([imgObj], true, `Import Image: ${file.name}`);
      } else if (ext === 'pdf') {
        editor.setStatusMessage('Extracting editable vector paths from PDF...');
        const pdfObjs = await importPdfToObjects(await file.arrayBuffer(), layer.id);
        if (pdfObjs.length === 0) {
          editor.setStatusMessage('No vector paths detected in this PDF.');
          return;
        }
        editor.addObjects(pdfObjs, true, `Import PDF (${pdfObjs.length} paths)`);
        editor.setStatusMessage(`Imported ${pdfObjs.length} editable vector path(s) from PDF`);
      } else {
        editor.setStatusMessage(`Unsupported file format: .${ext}`);
      }
    } catch (err) {
      editor.setStatusMessage(err instanceof Error ? err.message : 'Import failed.');
    }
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
      view={editor.view}
      setView={editor.setView}
      onCommitDoc={editor.commitDoc}
      onMutateSilent={editor.mutateDocSilent}
      onPushSnapshot={editor.pushCurrentSnapshotToHistory}
      onAddObjects={editor.addObjects}
      onModifyAnchor={editor.modifyAnchor}
      onApplyPathfinderUnite={() => editor.applyPathfinder('unite')}
      onDeleteSelected={editor.deleteSelected}
      onCopy={editor.copySelected}
      onCut={editor.cutSelected}
      onPaste={() => editor.pasteClipboard(false)}
      onDuplicate={editor.duplicateSelected}
      onGroup={editor.groupSelected}
      onUngroup={editor.ungroupSelected}
      onArrange={editor.arrangeSelected}
      onExpandToPaths={editor.expandSelectedToPaths}
      onSetStatus={editor.setStatusMessage}
      isTouchLayout={isMobile}
    />
  );

  // Render panel helper for Mobile Bottom Sheets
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
    };
    if (pid === 'properties') return <PropertiesPanel {...sharedProps} />;
    if (pid === 'color') return <ColorPanel {...sharedProps} />;
    if (pid === 'layers') return <LayersPanel {...sharedProps} />;
    if (pid === 'assets') {
      return (
        <AssetLibraryPanel
          doc={editor.doc}
          activeArtboard={editor.activeArtboard}
          selectedObjects={editor.selectedObjects}
          selectedIds={editor.selectedIds}
          history={editor.history}
          historyIndex={editor.historyIndex}
          onJumpHistory={editor.jumpToHistory}
          onCommitDoc={editor.commitDoc}
          onUpdateSelected={editor.updateSelectedObjects}
          onAddObjects={editor.addObjects}
          onAddArtboard={editor.addArtboard}
          onApplyPalette={editor.applyColorPaletteToSelection}
          onExpandToPaths={editor.expandSelectedToPaths}
        />
      );
    }
    if (pid === 'export') return <ExportPanel doc={editor.doc} selectedIds={editor.selectedIds} onStatus={editor.setStatusMessage} />;
    if (pid === 'ai-assistant') {
      return (
        <AiAssistantPanel
          doc={editor.doc}
          activeArtboard={editor.activeArtboard}
          activeTool={editor.activeTool}
          onApplyPalette={editor.applyColorPaletteToSelection}
          onAddObjects={editor.addObjects}
        />
      );
    }
    return null;
  };

  return (
    <>
      <input ref={openVmpInputRef} type="file" accept=".vmp,application/json" className="hidden" onChange={handleOpenVmpFile} />
      <input
        ref={importFileInputRef}
        type="file"
        accept=".svg,.png,.jpg,.jpeg,.webp,.bmp,.gif,.dxf,.pdf,.vmp"
        className="hidden"
        onChange={handleImportFile}
      />

      {isMobile ? (
        <MobileWorkspace
          doc={editor.doc}
          activeTool={editor.activeTool}
          setActiveTool={editor.setActiveTool}
          selectedObjects={editor.selectedObjects}
          canUndo={editor.historyIndex > 0}
          canRedo={editor.historyIndex < editor.history.length - 1}
          onUndo={editor.undo}
          onRedo={editor.redo}
          onSave={editor.saveCurrentProject}
          onImportFile={() => importFileInputRef.current?.click()}
          onDuplicate={editor.duplicateSelected}
          onDeleteSelected={editor.deleteSelected}
          onGroup={editor.groupSelected}
          onUngroup={editor.ungroupSelected}
          onOpenTemplates={() => setPresetModal({ open: true, tab: 'templates' })}
          view={editor.view}
          onZoomFit={editor.zoomToFit}
          renderPanelContent={renderMobilePanel}
        >
          {canvasElement}
        </MobileWorkspace>
      ) : (
        <div className="h-screen w-screen flex flex-col bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] overflow-hidden">
          {!editor.view.presentationMode && (
            <TitleMenuBar
              doc={editor.doc}
              selectedObjects={editor.selectedObjects}
              activeTool={editor.activeTool}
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
              onResetWorkspace={editor.resetWorkspace}
              canUndo={editor.historyIndex > 0}
              canRedo={editor.historyIndex < editor.history.length - 1}
              onUndo={editor.undo}
              onRedo={editor.redo}
              onAction={handleMenuAction}
              onOpenTemplates={() => setPresetModal({ open: true, tab: 'templates' })}
              onOpenAi={() => {
                if (!editor.openPanels.includes('ai-assistant')) editor.togglePanel('ai-assistant');
                editor.setActiveRightPanel('ai-assistant');
              }}
            />
          )}

          {/* Middle Creative Workspace */}
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {!editor.view.presentationMode && (
              <ToolsSidebar
                activeTool={editor.activeTool}
                onSelectTool={editor.setActiveTool}
                workspaceMode={editor.preferences.workspaceMode}
                fillColor={editor.selectedObjects[0]?.fill.color || editor.toolOptions.defaultFill}
                strokeColor={editor.selectedObjects[0]?.stroke.color || editor.toolOptions.defaultStroke}
                onSwapColors={() => {
                  if (editor.selectedObjects.length > 0) {
                    editor.updateSelectedObjects(
                      (o) => ({
                        fill: { type: o.stroke.type, color: o.stroke.color },
                        stroke: { ...o.stroke, type: o.fill.type, color: o.fill.color, width: Math.max(1, o.stroke.width) },
                      }),
                      'Swap Fill & Stroke'
                    );
                  } else {
                    editor.setToolOptions((p) => ({
                      ...p,
                      defaultFill: p.defaultStroke,
                      defaultStroke: p.defaultFill,
                    }));
                  }
                }}
                onChangeFill={(color) => {
                  editor.setToolOptions((p) => ({ ...p, defaultFill: color }));
                  if (editor.selectedIds.length > 0) {
                    editor.updateSelectedObjects({ fill: { type: 'solid', color } }, 'Fill Color');
                  }
                }}
                onChangeStroke={(color) => {
                  editor.setToolOptions((p) => ({ ...p, defaultStroke: color }));
                  if (editor.selectedIds.length > 0) {
                    editor.updateSelectedObjects(
                      (o) => ({ stroke: { ...o.stroke, type: 'solid', color, width: Math.max(1, o.stroke.width) } }),
                      'Stroke Color'
                    );
                  }
                }}
              />
            )}

            {/* Central Infinite Canvas */}
            <div className="flex-1 min-w-0 h-full relative flex flex-col">
              {editor.preferences.workspaceMode === 'beginner' && !editor.preferences.onboardingDismissed && (
                <div className="px-4 py-2 bg-sky-500/10 border-b border-sky-500/25 flex items-center justify-between text-xs">
                  <span>
                    <strong className="text-sky-400">Beginner Mode:</strong> Pick a ready-made design in{' '}
                    <button
                      type="button"
                      onClick={() => setPresetModal({ open: true, tab: 'templates' })}
                      className="underline font-semibold text-sky-400"
                    >
                      Templates &amp; Presets
                    </button>{' '}
                    or insert shapes from the right-hand Assets panel.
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
              {canvasElement}
            </div>

            {!editor.view.presentationMode && (
              <RightDockPanels
                doc={editor.doc}
                activeArtboard={editor.activeArtboard}
                selectedObjects={editor.selectedObjects}
                selectedIds={editor.selectedIds}
                setSelectedIds={editor.setSelectedIds}
                activeTool={editor.activeTool}
                history={editor.history}
                historyIndex={editor.historyIndex}
                onJumpHistory={editor.jumpToHistory}
                openPanels={editor.openPanels}
                activeRightPanel={editor.activeRightPanel}
                setActiveRightPanel={editor.setActiveRightPanel}
                onTogglePanel={editor.togglePanel}
                onCommitDoc={editor.commitDoc}
                onUpdateSelected={editor.updateSelectedObjects}
                onAddObjects={editor.addObjects}
                onAlign={editor.alignSelected}
                onDistribute={editor.distributeSelected}
                onPathfinder={editor.applyPathfinder}
                onApplyGradient={editor.applyGradientPreset}
                onApplyPalette={editor.applyColorPaletteToSelection}
                onAddLayer={editor.addLayer}
                onDeleteLayer={editor.deleteLayer}
                onDuplicateLayer={editor.duplicateLayer}
                onAddArtboard={editor.addArtboard}
                onExpandToPaths={editor.expandSelectedToPaths}
                onStatus={editor.setStatusMessage}
              />
            )}
          </div>

          {/* Bottom Status Bar */}
          {!editor.view.presentationMode && (
            <footer className="h-6 px-3 bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] flex items-center justify-between text-[11px] text-[var(--vm-text-secondary)] select-none shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMenuAction('view:zoom-out')}
                    className="p-0.5 rounded hover:bg-[var(--vm-bg-elevated)]"
                    title="Zoom Out"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={editor.zoomToFit}
                    className="px-1.5 font-mono-tabular hover:text-[var(--vm-text-primary)]"
                    title="Click to Fit Artboard"
                  >
                    {Math.round(editor.view.zoom * 100)}%
                  </button>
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
                <select
                  value={editor.doc.activeArtboardId}
                  onChange={(e) =>
                    editor.commitDoc((d) => {
                      d.activeArtboardId = e.target.value;
                    }, 'Switch Artboard')
                  }
                  className="bg-transparent text-[11px] focus:outline-none"
                >
                  {editor.doc.artboards.map((ab) => (
                    <option key={ab.id} value={ab.id} className="bg-[var(--vm-bg-panel)]">
                      {ab.name} ({ab.width}×{ab.height})
                    </option>
                  ))}
                </select>
                <span className="text-[var(--vm-border)]">|</span>
                <span className="truncate">{editor.statusMessage}</span>
              </div>
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-[var(--vm-text-muted)] shrink-0">
                <span>{editor.doc.colorMode}</span>
                <span>·</span>
                <span>VECTOR MASTER v1.0</span>
              </div>
            </footer>
          )}
        </div>
      )}

      <PresetTemplateModal
        isOpen={presetModal.open}
        initialTab={presetModal.tab}
        onClose={() => setPresetModal((p) => ({ ...p, open: false }))}
        onCreateDocument={(newDoc, label) => editor.replaceDocument(newDoc, label)}
        onApplyPalette={editor.applyColorPaletteToSelection}
      />

      <StudioModals
        modal={studioModal}
        onClose={() => setStudioModal(null)}
        doc={editor.doc}
        onCommitDoc={editor.commitDoc}
        preferences={editor.preferences}
        setPreferences={editor.setPreferences}
      />
    </>
  );
}
