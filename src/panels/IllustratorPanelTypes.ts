import type React from 'react';
import type { Artboard, VectorDocument, VectorObject, ViewSettings } from '../engine/types';

export interface IllustratorPanelProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onStatus?: (msg: string) => void;
  onReplaceDoc?: (doc: VectorDocument, label?: string) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onCreateSymbol?: (name?: string) => void;
  onInsertSymbol?: (symbolId: string) => void;
  onSyncSymbol?: (symbolId: string) => void;
  onUnlinkSymbol?: () => void;
  onCreatePattern?: () => void;
  view?: ViewSettings;
  setView?: React.Dispatch<React.SetStateAction<ViewSettings>>;
  cursorWorld?: { x: number; y: number };
  onZoomFit?: () => void;
}

export const FONT_FAMILIES = [
  'Inter',
  'Roboto',
  'Poppins',
  'Montserrat',
  'Playfair Display',
  'Merriweather',
  'Fira Code',
  'Noto Sans Bengali',
  'Hind Siliguri',
  'Georgia',
  'Arial',
  'Helvetica',
];

export const copyTextSafe = async (text: string, onStatus?: (m: string) => void, label = 'Copied to clipboard') => {
  try {
    await navigator.clipboard.writeText(text);
    onStatus?.(label);
  } catch {
    onStatus?.('Clipboard access unavailable');
  }
};
