import { useEffect } from 'react';
import { isArrowAdjustableShapeTool } from '../tools/universalToolSystem';
import type { ToolId, VectorDocument } from '../engine/types';

export interface CanvasLiveKeysOptions {
  activeTool: ToolId;
  dragKind: string;
  dragTool?: ToolId;
  penPointsLength: number;
  hasContextMenu: boolean;
  hasEditingText: boolean;
  hasLastMeasure: boolean;
  hasShapeBuilderPreview: boolean;
  isolatedGroupId: string | null;
  selectedSliceId: string | null;
  liveGridRows: number;
  liveGridCols: number;
  livePolarRings: number;
  livePolarDividers: number;
  liveSpiralTurns: number;
  toolOptions: {
    polygonSides: number;
    starSpikes: number;
    cornerRadius: number;
    vectorGridRows: number;
  };
  setSpacePressed: (pressed: boolean) => void;
  setAltPressed: (pressed: boolean) => void;
  setLiveGridRows: (n: number) => void;
  setLiveGridCols: (n: number) => void;
  setLivePolarRings: (n: number) => void;
  setLivePolarDividers: (n: number) => void;
  setLiveSpiralTurns: (n: number) => void;
  setSelectedSliceId: (id: string | null) => void;
  setPenPointsEmpty: () => void;
  clearContextMenu: () => void;
  clearEditingText: () => void;
  clearLastMeasure: () => void;
  clearShapeBuilderPreview: () => void;
  cancelDrag: () => void;
  commitPenPath: (closed: boolean) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onSetIsolatedGroupId?: (id: string | null) => void;
  setSelectedIds: (ids: string[]) => void;
  setActiveTool: (tool: ToolId) => void;
  onSetStatus: (msg: string) => void;
  onUpdateToolOptions?: (updater: (prev: any) => any) => void;
}

/**
 * Handles Spacebar pan, Alt modifier tracking, live Arrow shape adjustments,
 * slice deletion, Enter pen commit, and Escape dismissal for VectorCanvas.
 */
export function useCanvasLiveKeys(opts: CanvasLiveKeysOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'Alt') {
        opts.setAltPressed(true);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        opts.setSpacePressed(true);
      }
      if (
        opts.dragKind === 'draw-shape' &&
        opts.dragTool &&
        isArrowAdjustableShapeTool(opts.dragTool) &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        if (opts.dragTool === 'rectangular-grid') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const next = Math.max(1, Math.min(24, opts.liveGridRows + (e.key === 'ArrowUp' ? 1 : -1)));
            opts.setLiveGridRows(next);
            opts.onSetStatus(`Rectangular Grid rows: ${next}`);
          } else {
            const next = Math.max(1, Math.min(24, opts.liveGridCols + (e.key === 'ArrowRight' ? 1 : -1)));
            opts.setLiveGridCols(next);
            opts.onSetStatus(`Rectangular Grid columns: ${next}`);
          }
          return;
        }
        if (opts.dragTool === 'polar-grid') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const next = Math.max(1, Math.min(20, opts.livePolarRings + (e.key === 'ArrowUp' ? 1 : -1)));
            opts.setLivePolarRings(next);
            opts.onSetStatus(`Polar Grid rings: ${next}`);
          } else {
            const next = Math.max(1, Math.min(36, opts.livePolarDividers + (e.key === 'ArrowRight' ? 1 : -1)));
            opts.setLivePolarDividers(next);
            opts.onSetStatus(`Polar Grid spokes: ${next}`);
          }
          return;
        }
        if (opts.dragTool === 'spiral' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          e.stopPropagation();
          const next = Math.max(1, Math.min(12, opts.liveSpiralTurns + (e.key === 'ArrowUp' ? 1 : -1)));
          opts.setLiveSpiralTurns(next);
          opts.onSetStatus(`Spiral turns: ${next}`);
          return;
        }
        if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && opts.onUpdateToolOptions) {
          e.preventDefault();
          e.stopPropagation();
          const delta = e.key === 'ArrowUp' ? 1 : -1;
          if (opts.dragTool === 'polygon') {
            const next = Math.max(3, Math.min(24, opts.toolOptions.polygonSides + delta));
            opts.onUpdateToolOptions((prev) => ({ ...prev, polygonSides: next }));
            opts.onSetStatus(`Polygon sides: ${next}`);
          } else if (opts.dragTool === 'star') {
            const next = Math.max(3, Math.min(30, opts.toolOptions.starSpikes + delta));
            opts.onUpdateToolOptions((prev) => ({ ...prev, starSpikes: next }));
            opts.onSetStatus(`Star points: ${next}`);
          } else if (opts.dragTool === 'rounded-rect') {
            const next = Math.max(0, Math.min(180, opts.toolOptions.cornerRadius + delta * 4));
            opts.onUpdateToolOptions((prev) => ({ ...prev, cornerRadius: next }));
            opts.onSetStatus(`Corner radius: ${next}px`);
          } else if (opts.dragTool === 'vector-grid') {
            const next = Math.max(1, Math.min(24, opts.toolOptions.vectorGridRows + delta));
            opts.onUpdateToolOptions((prev) => ({ ...prev, vectorGridRows: next }));
            opts.onSetStatus(`Grid rows: ${next}`);
          }
          return;
        }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && opts.activeTool === 'slice-select' && opts.selectedSliceId) {
        e.preventDefault();
        e.stopPropagation();
        const sliceId = opts.selectedSliceId;
        opts.onCommitDoc((draft) => {
          draft.slices = (draft.slices ?? []).filter((s) => s.id !== sliceId);
        }, 'Delete Slice');
        opts.setSelectedSliceId(null);
        opts.onSetStatus('Deleted export slice');
        return;
      }
      if (e.key === 'Enter' && opts.penPointsLength >= 2) {
        opts.commitPenPath(false);
      }
      if (e.key === 'Escape') {
        const hadActiveState =
          opts.penPointsLength > 0 ||
          opts.hasContextMenu ||
          opts.hasEditingText ||
          opts.hasLastMeasure ||
          opts.hasShapeBuilderPreview ||
          Boolean(opts.isolatedGroupId) ||
          opts.dragKind !== 'none';
        opts.setPenPointsEmpty();
        opts.clearContextMenu();
        opts.clearEditingText();
        opts.clearLastMeasure();
        opts.clearShapeBuilderPreview();
        if (opts.dragKind !== 'none') opts.cancelDrag();
        if (opts.isolatedGroupId) {
          opts.onSetIsolatedGroupId?.(null);
          opts.setSelectedIds([]);
        } else if (!hadActiveState && opts.activeTool !== 'select') {
          opts.setActiveTool('select');
          opts.onSetStatus('Selection Tool (V)');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') opts.setSpacePressed(false);
      if (e.key === 'Alt') opts.setAltPressed(false);
    };
    const onBlur = () => {
      opts.setSpacePressed(false);
      opts.setAltPressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    opts.activeTool,
    opts.commitPenPath,
    opts.dragKind,
    opts.dragTool,
    opts.hasContextMenu,
    opts.hasEditingText,
    opts.hasLastMeasure,
    opts.hasShapeBuilderPreview,
    opts.isolatedGroupId,
    opts.liveGridCols,
    opts.liveGridRows,
    opts.livePolarDividers,
    opts.livePolarRings,
    opts.liveSpiralTurns,
    opts.onCommitDoc,
    opts.onSetIsolatedGroupId,
    opts.onSetStatus,
    opts.onUpdateToolOptions,
    opts.penPointsLength,
    opts.selectedSliceId,
    opts.setActiveTool,
    opts.setSelectedIds,
    opts.toolOptions.cornerRadius,
    opts.toolOptions.polygonSides,
    opts.toolOptions.starSpikes,
    opts.toolOptions.vectorGridRows,
  ]);
}
