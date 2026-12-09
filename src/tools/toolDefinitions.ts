import { ToolId } from '../engine/types';

export interface ToolDef {
  id: ToolId;
  name: string;
  shortcut?: string;
  description: string;
  beginnerTip: string;
  beginnerVisible?: boolean;
  standardVisible?: boolean;
}

export interface ToolGroup {
  id: string;
  label: string;
  tools: ToolDef[];
}

export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'selection',
    label: 'Selection',
    tools: [
      { id: 'select', name: 'Selection Tool', shortcut: 'V', description: 'Select, move, resize, and rotate objects or groups.', beginnerTip: 'Click any object to select and drag it, or drag corners to resize.', beginnerVisible: true, standardVisible: true },
      { id: 'direct-select', name: 'Direct Selection Tool', shortcut: 'A', description: 'Select and edit individual anchor points and Bezier handles.', beginnerTip: 'Click a shape or path to drag its corner points and curves.', beginnerVisible: true, standardVisible: true },
      { id: 'group-select', name: 'Group Selection Tool', shortcut: 'Shift+A', description: 'Select individual objects inside nested groups.', beginnerTip: 'Click an item inside a group without ungrouping it.' },
      { id: 'magic-wand', name: 'Magic Wand Tool', shortcut: 'Y', description: 'Select all objects sharing a similar fill color.', beginnerTip: 'Click one object to select every object with the same color.', standardVisible: true },
      { id: 'lasso', name: 'Lasso Tool', shortcut: 'Q', description: 'Freehand marquee selection around objects.', beginnerTip: 'Draw a loop around multiple objects to select them together.' },
    ],
  },
  {
    id: 'pen',
    label: 'Pen & Paths',
    tools: [
      { id: 'pen', name: 'Pen Tool', shortcut: 'P', description: 'Draw precision straight segments and cubic Bezier curves.', beginnerTip: 'Click to place points; double-click or press Enter to finish your path.', beginnerVisible: true, standardVisible: true },
      { id: 'add-anchor', name: 'Add Anchor Point Tool', shortcut: '+', description: 'Insert a new anchor point onto an existing path segment.', beginnerTip: 'Click any path edge to insert a new bendable point.' },
      { id: 'delete-anchor', name: 'Delete Anchor Point Tool', shortcut: '-', description: 'Remove an anchor point from a path.', beginnerTip: 'Click an anchor point on a selected path to remove it.' },
      { id: 'convert-anchor', name: 'Anchor Point Conversion Tool', shortcut: 'Shift+C', description: 'Convert anchor points between sharp corners and smooth Bezier curves.', beginnerTip: 'Click any anchor point to toggle between sharp and smooth.' },
      { id: 'curvature', name: 'Curvature Tool', shortcut: 'Shift+~', description: 'Intuitively draw smooth curved paths by clicking points.', beginnerTip: 'Click points and the curve bends smoothly automatically.', standardVisible: true },
      { id: 'corner-radius', name: 'Corner Radius & Smooth Tool', shortcut: 'K', description: 'Drag corner widgets to round anchor corners or drag anchors to pull smooth Bezier handles with live preview.', beginnerTip: 'Drag corner dots inward to round sharp corners, or drag an anchor to smooth it.', beginnerVisible: true, standardVisible: true },
    ],
  },
  {
    id: 'shapes',
    label: 'Shapes',
    tools: [
      { id: 'rect', name: 'Rectangle Tool', shortcut: 'M', description: 'Draw rectangles and squares (hold Shift for squares).', beginnerTip: 'Drag on the artboard to draw a rectangle.', beginnerVisible: true, standardVisible: true },
      { id: 'rounded-rect', name: 'Rounded Rectangle Tool', description: 'Draw rectangles with adjustable smooth corner radii.', beginnerTip: 'Drag to draw a card or button shape with rounded corners.', beginnerVisible: true, standardVisible: true },
      { id: 'ellipse', name: 'Ellipse Tool', shortcut: 'L', description: 'Draw ellipses and circles (hold Shift for circles).', beginnerTip: 'Drag on the artboard to create circles and ovals.', beginnerVisible: true, standardVisible: true },
      { id: 'polygon', name: 'Polygon Tool', description: 'Draw regular polygons with configurable sides.', beginnerTip: 'Drag to create hexagons, triangles, or octagons.', beginnerVisible: true, standardVisible: true },
      { id: 'star', name: 'Star Tool', description: 'Draw customizable multi-point stars and badges.', beginnerTip: 'Drag to draw stars, badges, and seal shapes.', beginnerVisible: true, standardVisible: true },
      { id: 'line', name: 'Line Segment Tool', shortcut: '\\', description: 'Draw straight vector line segments.', beginnerTip: 'Drag from start point to end point to draw a straight line.', beginnerVisible: true, standardVisible: true },
      { id: 'arc', name: 'Arc Tool', description: 'Draw curved quarter-arc vector paths.', beginnerTip: 'Drag to create a smooth curved arc segment.' },
      { id: 'spiral', name: 'Spiral Tool', description: 'Draw smooth logarithmic vector spirals.', beginnerTip: 'Drag outward to create a decorative spiral path.' },
      { id: 'preset-shape', name: 'Preset Shape Tool', shortcut: 'U', description: 'Pick from 45+ ready vector preset shapes (arrows, badges, shields, stars, UI frames) and drag to draw.', beginnerTip: 'Choose a preset shape in the top bar and drag on canvas to draw it instantly.', beginnerVisible: true, standardVisible: true },
      { id: 'callout', name: 'Arrow & Callout Line Tool', description: 'Drag to draw clean directional arrows and dimension callout lines.', beginnerTip: 'Drag from start to end to create an arrowed leader line.', standardVisible: true },
    ],
  },
  {
    id: 'draw',
    label: 'Drawing & Brush',
    tools: [
      { id: 'pencil', name: 'Pencil Tool', shortcut: 'N', description: 'Sketch freehand vector paths with automatic smoothing.', beginnerTip: 'Draw freely like a pencil; your stroke becomes an editable vector path.', beginnerVisible: true, standardVisible: true },
      { id: 'paintbrush', name: 'Paintbrush Tool', shortcut: 'B', description: 'Paint expressive stroked vector brush paths.', beginnerTip: 'Paint smooth strokes with customizable thickness and color.', beginnerVisible: true, standardVisible: true },
      { id: 'blob-brush', name: 'Blob Brush Tool', shortcut: 'Shift+B', description: 'Paint filled organic vector strokes.', beginnerTip: 'Draw thick filled brush shapes for illustrations.' },
      { id: 'smooth', name: 'Smooth Tool', description: 'Click or drag an anchor to smooth Bezier curves with live handle previews.', beginnerTip: 'Drag across an anchor point to see live smooth handles and curves.', standardVisible: true },
      { id: 'eraser', name: 'Eraser Tool', shortcut: 'Shift+E', description: 'Click objects to erase or remove them from the artboard.', beginnerTip: 'Click any object to quickly remove it from your design.', beginnerVisible: true, standardVisible: true },
      { id: 'shape-builder', name: 'Shape Builder Tool', shortcut: 'Shift+M', description: 'Click overlapping selected shapes to unite or merge regions.', beginnerTip: 'Select two overlapping shapes and click to merge them into one.', standardVisible: true },
      { id: 'width', name: 'Width Tool', shortcut: 'Shift+W', description: 'Adjust stroke width interactively on selected paths.', beginnerTip: 'Click a selected path to step up or refine its stroke weight.' },
    ],
  },
  {
    id: 'cut',
    label: 'Scissors & Knife',
    tools: [
      { id: 'scissors', name: 'Scissors Tool', shortcut: 'C', description: 'Split a path at an anchor or segment midpoint.', beginnerTip: 'Click on a path segment to split it open.' },
      { id: 'knife', name: 'Knife Tool', description: 'Slice across a selected path along a straight cut line.', beginnerTip: 'Drag across an object to cut along the slice line.' },
    ],
  },
  {
    id: 'transform',
    label: 'Transform',
    tools: [
      { id: 'rotate', name: 'Rotate Tool', shortcut: 'R', description: 'Rotate selected objects around their center.', beginnerTip: 'Drag horizontally or vertically to spin the selected object.', standardVisible: true },
      { id: 'reflect', name: 'Reflect Tool', shortcut: 'O', description: 'Flip selected objects horizontally or vertically.', beginnerTip: 'Click a selected object to mirror it horizontally.' },
      { id: 'scale', name: 'Scale Tool', shortcut: 'S', description: 'Scale selected objects proportionally from center.', beginnerTip: 'Drag outward or inward to resize from center.' },
      { id: 'shear', name: 'Shear Tool', description: 'Slant or skew selected objects along X/Y axes.', beginnerTip: 'Drag to create italic or perspective slant effects.' },
      { id: 'free-transform', name: 'Free Transform Tool', shortcut: 'E', description: 'Combined move, scale, and rotate transformation handles.', beginnerTip: 'Use bounding handles to move, scale, or rotate freely.' },
      { id: 'repeat-grid', name: 'Repeat Grid & Array Tool', description: 'Click or use presets to duplicate selected objects into a clean grid or radial pattern.', beginnerTip: 'Select any shape and click to stamp a clean tiled row/column grid.', standardVisible: true },
    ],
  },
  {
    id: 'color',
    label: 'Color & Effects',
    tools: [
      { id: 'eyedropper', name: 'Eyedropper Tool', shortcut: 'I', description: 'Sample fill and stroke appearance from any object on the canvas.', beginnerTip: 'Click any colored shape to copy its style onto your selected object.', beginnerVisible: true, standardVisible: true },
      { id: 'gradient', name: 'Gradient Tool', shortcut: 'G', description: 'Apply and adjust linear or radial gradients on selected objects.', beginnerTip: 'Click or drag across a selected shape to apply a gradient.', beginnerVisible: true, standardVisible: true },
      { id: 'mesh', name: 'Mesh Tool', shortcut: 'U', description: 'Create multi-stop radial gradient mesh blends.', beginnerTip: 'Click an object to enrich it with a smooth multi-color radial blend.' },
      { id: 'blend', name: 'Blend Tool', shortcut: 'W', description: 'Generate intermediate blended steps between two selected objects.', beginnerTip: 'Select two shapes and click to generate smooth transition steps.' },
      { id: 'symbol', name: 'Symbol Sprayer Tool', shortcut: 'Shift+S', description: 'Stamp reusable decorative star/badge symbols on click.', beginnerTip: 'Click anywhere on the canvas to stamp quick graphic symbols.' },
      { id: 'graph', name: 'Graph Tool', shortcut: 'J', description: 'Drag to insert an editable vector bar chart group.', beginnerTip: 'Drag on the canvas to drop a ready-made vector bar chart.' },
    ],
  },
  {
    id: 'type',
    label: 'Typography',
    tools: [
      { id: 'text', name: 'Type Tool', shortcut: 'T', description: 'Click or drag to create horizontal English & Bangla Unicode text.', beginnerTip: 'Click anywhere on the artboard to type custom text.', beginnerVisible: true, standardVisible: true },
      { id: 'vertical-text', name: 'Vertical Type Tool', description: 'Insert vertically oriented typography.', beginnerTip: 'Click to insert vertical display lettering.' },
      { id: 'area-type', name: 'Area Type Tool', description: 'Drag to create a bounded multi-line text box.', beginnerTip: 'Drag a rectangular frame for paragraph text.' },
      { id: 'type-on-path', name: 'Type on a Path Tool', description: 'Attach curved text along a selected path or circle.', beginnerTip: 'Click a selected path or circle to flow text along its curve.' },
    ],
  },
  {
    id: 'nav',
    label: 'Perspective, Measure & View',
    tools: [
      { id: 'perspective-grid', name: 'Perspective Grid Tool', shortcut: 'Shift+I', description: 'Toggle 1-point, 2-point, and 3-point perspective planes, drag vanishing points, and lock drawing to planes.', beginnerTip: 'Pick 1pt/2pt/3pt perspective and click Left, Right, or Floor plane to draw in 3D perspective.', beginnerVisible: true, standardVisible: true },
      { id: 'measure', name: 'Measure & Dimension Tool', shortcut: 'Shift+D', description: 'Measure exact distance, ΔX, ΔY, and angle with OSNAP precision.', beginnerTip: 'Drag between any two points to inspect exact dimensions and angles.', standardVisible: true },
      { id: 'artboard', name: 'Artboard Tool', shortcut: 'Shift+O', description: 'Create, move, or resize artboards directly on the canvas.', beginnerTip: 'Drag on empty workspace to add a new artboard page.', standardVisible: true },
      { id: 'hand', name: 'Hand Tool', shortcut: 'H', description: 'Pan smoothly across the infinite workspace.', beginnerTip: 'Drag anywhere to move around your workspace without moving objects.', beginnerVisible: true, standardVisible: true },
      { id: 'zoom', name: 'Zoom Tool', shortcut: 'Z', description: 'Click to zoom in, Alt+Click to zoom out (1%–6400%).', beginnerTip: 'Click to zoom closer; hold Alt and click to zoom out.', beginnerVisible: true, standardVisible: true },
    ],
  },
];

export const ALL_TOOLS: ToolDef[] = TOOL_GROUPS.flatMap((g) => g.tools);

export function getToolById(id: ToolId): ToolDef {
  return ALL_TOOLS.find((t) => t.id === id) ?? ALL_TOOLS[0];
}
