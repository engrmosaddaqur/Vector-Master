import { EditingMode, VectorObject } from './types';

export type SelectionCategory =
  | 'empty'
  | 'vector'
  | 'multi'
  | 'text'
  | 'raster'
  | 'artboard';

export type OverflowPriorityBucket = 'effects' | 'transform' | 'align' | 'utilities';

/**
 * Overflow order for compact windows:
 * items in Transform/Align move to `...` (More) first, then Effects.
 * Fill, Stroke, and Undo are protected and never hidden.
 */
export const OVERFLOW_PRIORITY: OverflowPriorityBucket[] = [
  'transform',
  'align',
  'effects',
  'utilities',
];

export const PROTECTED_PRIMARY_SLOTS = new Set<string>([
  'fill.picker',
  'stroke.color',
  'stroke.width',
  'edit.undo',
  'type.fontFamily',
  'trace.preset',
  'export.format',
]);

export interface ControlBarRule {
  when: {
    mode?: EditingMode | 'any';
    selection: SelectionCategory[];
  };
  label: string;
  slots: {
    left: string[];
    center: string[];
    right: string[];
  };
}

export interface ControlBarConfig {
  controlBar: {
    heightPx: number;
    density: 'compact' | 'touch';
    rules: ControlBarRule[];
  };
  contextRibbon: {
    enabled: boolean;
    autoShowOnModeChange: boolean;
    heightPx: number;
    groupsByMode: Record<EditingMode | 'empty', string[]>;
  };
}

export const CONTROL_BAR_CONFIG: ControlBarConfig = {
  controlBar: {
    heightPx: 40,
    density: 'compact',
    rules: [
      {
        when: { mode: 'text', selection: ['text'] },
        label: 'Text Frame',
        slots: {
          left: ['type.fontFamily', 'type.fontStyle', 'type.fontSize'],
          center: ['type.leading', 'type.tracking', 'type.align', 'fill.picker'],
          right: ['type.createOutlines', 'type.areaOptions', 'panels.character'],
        },
      },
      {
        when: { mode: 'any', selection: ['text'] },
        label: 'Text Frame',
        slots: {
          left: ['type.fontFamily', 'type.fontStyle', 'type.fontSize'],
          center: ['type.leading', 'type.tracking', 'type.align', 'fill.picker'],
          right: ['type.createOutlines', 'type.areaOptions', 'panels.character'],
        },
      },
      {
        when: { mode: 'pixel_trace', selection: ['raster'] },
        label: 'Image Trace',
        slots: {
          left: ['trace.preset', 'trace.threshold'],
          center: ['trace.paths', 'trace.corners', 'trace.noise'],
          right: ['trace.run', 'trace.expand', 'trace.crop'],
        },
      },
      {
        when: { mode: 'any', selection: ['raster'] },
        label: 'Raster Image',
        slots: {
          left: ['trace.preset', 'trace.threshold'],
          center: ['opacity.slider', 'blendMode.select', 'trace.paths'],
          right: ['trace.run', 'trace.expand', 'trace.crop'],
        },
      },
      {
        when: { mode: 'layout', selection: ['empty', 'artboard', 'vector', 'multi', 'text', 'raster'] },
        label: 'Layout & Artboards',
        slots: {
          left: ['layout.addArtboard', 'layout.deleteArtboard', 'layout.fitArtboard'],
          center: ['layout.margins', 'layout.columns', 'layout.snapGuides'],
          right: ['view.rulers', 'export.layout'],
        },
      },
      {
        when: { mode: 'export_prep', selection: ['empty', 'artboard', 'vector', 'multi', 'text', 'raster'] },
        label: 'Export Prep',
        slots: {
          left: ['export.format'],
          center: ['export.scale', 'export.trimBleed'],
          right: ['export.selected', 'export.batchQueue'],
        },
      },
      {
        when: { mode: 'vector', selection: ['multi'] },
        label: 'Multi-Select',
        slots: {
          left: ['align.quick6', 'align.distribute'],
          center: ['pathfinder.union', 'pathfinder.minusFront', 'pathfinder.intersect', 'object.group'],
          right: ['object.transformAgain', 'object.lock', 'ribbon.toggle'],
        },
      },
      {
        when: { mode: 'vector', selection: ['vector'] },
        label: 'Path / Shape',
        slots: {
          left: ['fill.picker', 'stroke.color', 'stroke.width', 'stroke.capJoin'],
          center: ['opacity.slider', 'blendMode.select', 'transform.cornerRadius', 'align.quick'],
          right: ['pathfinder.popover', 'object.expand', 'object.clipMask', 'ribbon.toggle'],
        },
      },
      {
        when: { mode: 'any', selection: ['multi'] },
        label: 'Multi-Select',
        slots: {
          left: ['align.quick6', 'align.distribute'],
          center: ['pathfinder.union', 'pathfinder.minusFront', 'pathfinder.intersect', 'object.group'],
          right: ['object.transformAgain', 'object.lock', 'ribbon.toggle'],
        },
      },
      {
        when: { mode: 'any', selection: ['vector'] },
        label: 'Vector Object',
        slots: {
          left: ['fill.picker', 'stroke.color', 'stroke.width', 'stroke.capJoin'],
          center: ['opacity.slider', 'blendMode.select', 'transform.cornerRadius', 'align.quick'],
          right: ['pathfinder.popover', 'object.expand', 'object.clipMask', 'ribbon.toggle'],
        },
      },
      {
        when: { mode: 'any', selection: ['empty', 'artboard'] },
        label: 'Document / Canvas',
        slots: {
          left: ['file.docSetup', 'doc.units', 'view.guides'],
          center: ['artboard.preset', 'doc.bleed', 'view.snapGrid'],
          right: ['view.zoomPct', 'workspace.switcher'],
        },
      },
    ],
  },
  contextRibbon: {
    enabled: true,
    autoShowOnModeChange: true,
    heightPx: 34,
    groupsByMode: {
      empty: [
        'file.docSetup',
        'file.templates',
        'doc.units',
        'view.rulers',
        'view.guides',
        'view.grid',
        'view.snapPixel',
        'view.fitArtboard',
      ],
      vector: [
        'pathfinder.union',
        'pathfinder.minusFront',
        'pathfinder.intersect',
        'pathfinder.exclude',
        'path.join',
        'path.offsetPath',
        'path.simplify',
        'path.outlineStroke',
        'tool.shapeBuilder',
        'object.clipMask',
        'object.expand',
      ],
      text: [
        'type.fontFamily',
        'type.fontSize',
        'type.bold',
        'type.italic',
        'type.underline',
        'type.alignLeft',
        'type.alignCenter',
        'type.alignRight',
        'type.cycleCase',
        'type.fitHeadline',
        'type.onPath',
        'type.createOutlines',
        'panels.character',
      ],
      pixel_trace: [
        'trace.preset',
        'trace.threshold',
        'trace.paths',
        'trace.corners',
        'trace.noise',
        'trace.ignoreWhite',
        'trace.run',
        'trace.expand',
        'trace.crop',
      ],
      layout: [
        'layout.addArtboard',
        'layout.deleteArtboard',
        'layout.fitArtboard',
        'layout.margins',
        'layout.columns',
        'view.rulers',
        'view.guides',
        'view.smartGuides',
        'export.layout',
      ],
      export_prep: [
        'export.format',
        'export.scale',
        'export.trimBleed',
        'export.preset1x',
        'export.preset2x',
        'export.svgClean',
        'export.selected',
        'export.batchQueue',
      ],
    },
  },
};

export function classifySelection(
  selectedObjects: VectorObject[],
  activeMode: EditingMode
): SelectionCategory {
  if (selectedObjects.length === 0) {
    return activeMode === 'layout' ? 'artboard' : 'empty';
  }
  if (selectedObjects.length >= 2) {
    if (selectedObjects.every((o) => o.type === 'text')) return 'text';
    return 'multi';
  }
  const obj = selectedObjects[0];
  if (obj.type === 'text') return 'text';
  if (obj.type === 'image') return 'raster';
  return 'vector';
}

export function resolveControlBarRule(
  mode: EditingMode,
  selection: SelectionCategory
): ControlBarRule {
  // Exact mode + selection match first
  const exact = CONTROL_BAR_CONFIG.controlBar.rules.find(
    (r) => r.when.mode === mode && r.when.selection.includes(selection)
  );
  if (exact) return exact;

  // Fallback to 'any' mode rule for this selection category
  const fallback = CONTROL_BAR_CONFIG.controlBar.rules.find(
    (r) => r.when.mode === 'any' && r.when.selection.includes(selection)
  );
  if (fallback) return fallback;

  return CONTROL_BAR_CONFIG.controlBar.rules[CONTROL_BAR_CONFIG.controlBar.rules.length - 1];
}

export type MixedValue<T> =
  | { mixed: false; value: T; empty: false }
  | { mixed: true; value: undefined; empty: false }
  | { mixed: false; value: undefined; empty: true };

export function computeMixedValue<T>(
  items: VectorObject[],
  getter: (obj: VectorObject) => T,
  equals: (a: T, b: T) => boolean = (a, b) => a === b
): MixedValue<T> {
  if (items.length === 0) return { mixed: false, value: undefined, empty: true };
  const first = getter(items[0]);
  for (let i = 1; i < items.length; i += 1) {
    if (!equals(first, getter(items[i]))) {
      return { mixed: true, value: undefined, empty: false };
    }
  }
  return { mixed: false, value: first, empty: false };
}

export function getMixedNumber(
  items: VectorObject[],
  getter: (obj: VectorObject) => number,
  tolerance = 0.01
): MixedValue<number> {
  return computeMixedValue(items, getter, (a, b) => Math.abs(a - b) <= tolerance);
}

export function getMixedColor(
  items: VectorObject[],
  getter: (obj: VectorObject) => string
): MixedValue<string> {
  return computeMixedValue(items, getter, (a, b) => a.toLowerCase() === b.toLowerCase());
}

export function getMixedString(
  items: VectorObject[],
  getter: (obj: VectorObject) => string
): MixedValue<string> {
  return computeMixedValue(items, getter, (a, b) => a === b);
}

export interface TraceRibbonState {
  preset: 'bw-logo' | 'color-6' | 'line-art';
  threshold: number;
  paths: number;
  corners: number;
  noise: number;
  ignoreWhite: boolean;
}

export const DEFAULT_TRACE_RIBBON_STATE: TraceRibbonState = {
  preset: 'bw-logo',
  threshold: 145,
  paths: 65,
  corners: 60,
  noise: 25,
  ignoreWhite: true,
};

export interface ExportRibbonState {
  format: 'svg' | 'png' | 'webp' | 'pdf';
  scale: 1 | 2 | 3;
  trimBleed: boolean;
}

export const DEFAULT_EXPORT_RIBBON_STATE: ExportRibbonState = {
  format: 'svg',
  scale: 2,
  trimBleed: false,
};

export interface LayoutRibbonState {
  margins: number;
  columns: number;
  snapToGuides: boolean;
}

export const DEFAULT_LAYOUT_RIBBON_STATE: LayoutRibbonState = {
  margins: 24,
  columns: 12,
  snapToGuides: true,
};
