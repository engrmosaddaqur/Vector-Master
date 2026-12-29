import React from 'react';
import {
  computeAutoFitTextBoxHeight,
  convertTextObjectMode,
  cycleTextCase,
  getSampleText,
} from '../engine/typeToolHelpers';
import type { AnchorPoint, ToolId, VectorDocument, VectorObject } from '../engine/types';

export interface CanvasContextMenuProps {
  menuRef: React.RefObject<HTMLDivElement | null>;
  x: number;
  y: number;
  doc: VectorDocument;
  activeTool: ToolId;
  selectedIds: string[];
  selectedObjects: VectorObject[];
  selectedAnchor: { objId: string; pointIndex: number } | null;
  selectedAnchors: Array<{ objId: string; pointIndex: number }>;
  onClose: () => void;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  openTextForEditing: (objId: string, isNew?: boolean) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onSetAnchorsPointType?: (pointType: AnchorPoint['pointType'], retractHandles?: boolean) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onDeleteSelectedAnchors?: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onArrange: (dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onExpandToPaths: () => void | Promise<void>;
  onDeleteSelected: () => void;
}

/**
 * Right-click / long-press canvas context menu supporting vertex editing,
 * Point ↔ Area text actions, clipboard, grouping, arrangement, and delete.
 */
export const CanvasContextMenu: React.FC<CanvasContextMenuProps> = ({
  menuRef,
  x,
  y,
  doc,
  activeTool,
  selectedIds,
  selectedObjects,
  selectedAnchor,
  selectedAnchors,
  onClose,
  setSelectedIds,
  openTextForEditing,
  onCommitDoc,
  onSetAnchorsPointType,
  onTransformPathTopology,
  onDeleteSelectedAnchors,
  onCut,
  onCopy,
  onPaste,
  onDuplicate,
  onGroup,
  onUngroup,
  onArrange,
  onExpandToPaths,
  onDeleteSelected,
}) => {
  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-52 py-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl text-xs text-[var(--vm-text-primary)]"
      style={{
        left: Math.max(8, Math.min(x, window.innerWidth - 216)),
        top: Math.max(8, Math.min(y, window.innerHeight - 360)),
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {(selectedAnchor || selectedAnchors.length > 0) &&
        (activeTool === 'direct-select' ||
          activeTool === 'convert-anchor' ||
          activeTool === 'add-anchor' ||
          activeTool === 'delete-anchor' ||
          activeTool === 'smooth') && (
          <div className="pb-1 mb-1 border-b border-[var(--vm-border-subtle)]">
            {[
              { label: 'Convert to Corner', action: () => onSetAnchorsPointType?.('corner') },
              { label: 'Convert to Smooth', action: () => onSetAnchorsPointType?.('smooth') },
              { label: 'Convert to Symmetric', action: () => onSetAnchorsPointType?.('symmetric') },
              { label: 'Retract Bezier Handles', action: () => onSetAnchorsPointType?.('corner', true) },
              { label: 'Set as Start Vertex', action: () => onTransformPathTopology?.('set-start') },
              { label: 'Split Path at Vertex', action: () => onTransformPathTopology?.('split-at-vertex') },
              { label: 'Delete Vertex', shortcut: 'Del', action: () => onDeleteSelectedAnchors?.(), danger: true },
            ].map((vItem) => (
              <button
                key={vItem.label}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  vItem.action();
                  onClose();
                }}
                className={`w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] ${
                  vItem.danger ? 'text-rose-400' : 'text-sky-300'
                }`}
              >
                <span>{vItem.label}</span>
                {vItem.shortcut && (
                  <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{vItem.shortcut}</span>
                )}
              </button>
            ))}
          </div>
        )}
      {selectedObjects.length === 1 && selectedObjects[0].type === 'text' && (() => {
        const tObj = selectedObjects[0];
        const isArea = tObj.textBoxMode === 'area';
        const isPath = Boolean(tObj.textOnPathData);
        return (
          <div className="pb-1 mb-1 border-b border-[var(--vm-border-subtle)]">
            {[
              {
                label: 'Edit Text',
                shortcut: 'Dbl-Click',
                action: () => openTextForEditing(tObj.id, false),
              },
              ...(!isPath
                ? [
                    {
                      label: isArea ? 'Convert to Point Type' : 'Convert to Area Type',
                      action: () => {
                        const nextMode: 'point' | 'area' = isArea ? 'point' : 'area';
                        const patch = convertTextObjectMode(tObj, nextMode);
                        onCommitDoc((draft) => {
                          const target = draft.objects[tObj.id];
                          if (target) Object.assign(target, patch);
                        }, nextMode === 'area' ? 'Convert to Area Type' : 'Convert to Point Type');
                      },
                    },
                  ]
                : []),
              ...(isArea && !isPath
                ? [
                    {
                      label: 'Auto-Fit Text Frame',
                      action: () => {
                        const nextH = computeAutoFitTextBoxHeight(tObj);
                        onCommitDoc((draft) => {
                          const target = draft.objects[tObj.id];
                          if (target) target.height = nextH;
                        }, 'Auto-Fit Text Frame');
                      },
                    },
                  ]
                : []),
              {
                label: 'Change Case',
                action: () => {
                  onCommitDoc((draft) => {
                    const target = draft.objects[tObj.id];
                    if (target) target.text = cycleTextCase(target.text ?? '');
                  }, 'Change Text Case');
                },
              },
              {
                label: 'Fill Lorem Ipsum',
                action: () => {
                  onCommitDoc((draft) => {
                    const target = draft.objects[tObj.id];
                    if (target) target.text = getSampleText('lorem');
                  }, 'Fill Lorem Ipsum');
                },
              },
              {
                label: 'Create Outlines',
                shortcut: 'Ctrl+Shift+O',
                action: onExpandToPaths,
              },
            ].map((tItem) => (
              <button
                key={tItem.label}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  tItem.action();
                  onClose();
                }}
                className="w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] text-sky-300"
              >
                <span>{tItem.label}</span>
                {tItem.shortcut && (
                  <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{tItem.shortcut}</span>
                )}
              </button>
            ))}
          </div>
        );
      })()}
      {[
        { label: 'Cut', shortcut: 'Ctrl+X', action: onCut, disabled: selectedIds.length === 0 },
        { label: 'Copy', shortcut: 'Ctrl+C', action: onCopy, disabled: selectedIds.length === 0 },
        { label: 'Paste', shortcut: 'Ctrl+V', action: onPaste, disabled: false },
        { label: 'Duplicate', shortcut: 'Ctrl+D', action: onDuplicate, disabled: selectedIds.length === 0 },
        {
          label: 'Select All',
          shortcut: 'Ctrl+A',
          action: () => {
            const allTopIds: string[] = [];
            for (const l of doc.layers) {
              if (!l.visible || l.locked) continue;
              for (const oid of l.objectIds) {
                const o = doc.objects[oid];
                if (o && o.visible && !o.locked && !o.parentId) allTopIds.push(oid);
              }
            }
            setSelectedIds(allTopIds);
          },
          disabled: Object.keys(doc.objects).length === 0,
        },
        { label: 'Group', shortcut: 'Ctrl+G', action: onGroup, disabled: selectedIds.length < 2 },
        {
          label: 'Ungroup',
          shortcut: 'Ctrl+Shift+G',
          action: onUngroup,
          disabled: !selectedObjects.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length)),
        },
        { label: 'Bring to Front', action: () => onArrange('front'), disabled: selectedIds.length === 0 },
        { label: 'Send to Back', action: () => onArrange('back'), disabled: selectedIds.length === 0 },
        { label: 'Expand to Paths', action: onExpandToPaths, disabled: selectedIds.length === 0 },
        { label: 'Delete', shortcut: 'Del', action: onDeleteSelected, disabled: selectedIds.length === 0, danger: true },
      ].map((item) => (
        <button
          key={item.label}
          type="button"
          disabled={item.disabled}
          onClick={(e) => {
            e.stopPropagation();
            if (item.disabled) return;
            item.action();
            onClose();
          }}
          className={`w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35 disabled:pointer-events-none ${
            item.danger ? 'text-rose-400' : ''
          }`}
        >
          <span>{item.label}</span>
          {item.shortcut && (
            <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{item.shortcut}</span>
          )}
        </button>
      ))}
    </div>
  );
};
