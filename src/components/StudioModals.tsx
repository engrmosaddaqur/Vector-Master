import React from 'react';
import { X } from 'lucide-react';
import { EditorPreferences, UnitType, VectorDocument, WorkspaceMode } from '../engine/types';
import { GRID_SPACING_PRESETS } from '../presets/presetsData';

export type StudioModalType = null | 'doc-setup' | 'preferences' | 'shortcuts' | 'docs' | 'tutorial' | 'about';

interface StudioModalsProps {
  modal: StudioModalType;
  onClose: () => void;
  doc: VectorDocument;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  preferences: EditorPreferences;
  setPreferences: React.Dispatch<React.SetStateAction<EditorPreferences>>;
}

export const StudioModals: React.FC<StudioModalsProps> = ({
  modal,
  onClose,
  doc,
  onCommitDoc,
  preferences,
  setPreferences,
}) => {
  if (!modal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl p-5 space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--vm-border)] pb-3">
          <h3 className="font-display text-sm font-bold text-[var(--vm-text-primary)]">
            {modal === 'doc-setup' && 'Document Setup'}
            {modal === 'preferences' && 'VECTOR MASTER Preferences'}
            {modal === 'shortcuts' && 'Keyboard Shortcuts'}
            {modal === 'docs' && 'Documentation & Feature Guide'}
            {modal === 'tutorial' && 'Beginner Quick-Start Tutorial'}
            {modal === 'about' && 'About VECTOR MASTER'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[var(--vm-bg-elevated)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {modal === 'doc-setup' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[var(--vm-text-muted)]">Document Title</span>
              <input
                type="text"
                value={doc.name}
                onChange={(e) => onCommitDoc((d) => { d.name = e.target.value; }, 'Rename Document')}
                className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Units</span>
                <select
                  value={doc.units}
                  onChange={(e) => onCommitDoc((d) => { d.units = e.target.value as UnitType; }, 'Change Units')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  <option value="px">Pixels (px)</option>
                  <option value="mm">Millimeters (mm)</option>
                  <option value="in">Inches (in)</option>
                  <option value="pt">Points (pt)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Color Mode</span>
                <select
                  value={doc.colorMode}
                  onChange={(e) => onCommitDoc((d) => { d.colorMode = e.target.value as 'RGB' | 'CMYK'; }, 'Change Color Mode')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  <option value="RGB">RGB</option>
                  <option value="CMYK">CMYK</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Raster Export PPI</span>
                <input
                  type="number"
                  value={doc.resolution}
                  onChange={(e) => onCommitDoc((d) => { d.resolution = Math.max(72, Number(e.target.value) || 300); }, 'Set Resolution')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Bleed (px)</span>
                <input
                  type="number"
                  min={0}
                  value={doc.bleed}
                  onChange={(e) => onCommitDoc((d) => { d.bleed = Math.max(0, Number(e.target.value) || 0); }, 'Set Bleed')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Grid Spacing (px)</span>
                <input
                  type="number"
                  min={4}
                  max={200}
                  value={doc.gridSize}
                  onChange={(e) =>
                    onCommitDoc((d) => {
                      d.gridSize = Math.max(4, Math.min(200, Number(e.target.value) || 20));
                    }, 'Set Grid Spacing')
                  }
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Grid Subdivisions</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={doc.gridSubdivisions}
                  onChange={(e) =>
                    onCommitDoc((d) => {
                      d.gridSubdivisions = Math.max(1, Math.min(10, Number(e.target.value) || 4));
                    }, 'Set Grid Subdivisions')
                  }
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[var(--vm-text-muted)]">Grid Presets:</span>
              {GRID_SPACING_PRESETS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    onCommitDoc((d) => {
                      d.gridSize = sz;
                    }, `Grid ${sz}px`)
                  }
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono-tabular ${
                    doc.gridSize === sz
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                  }`}
                >
                  {sz}px
                </button>
              ))}
            </div>
          </div>
        )}

        {modal === 'preferences' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span>Theme</span>
              <select
                value={preferences.theme}
                onChange={(e) => setPreferences((p) => ({ ...p, theme: e.target.value as 'dark' | 'light' }))}
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="dark">Dark Studio</option>
                <option value="light">Light Paper</option>
              </select>
            </label>
            <label className="flex items-center justify-between">
              <span>Workspace Mode</span>
              <select
                value={preferences.workspaceMode}
                onChange={(e) => setPreferences((p) => ({ ...p, workspaceMode: e.target.value as WorkspaceMode }))}
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="beginner">Beginner</option>
                <option value="standard">Standard</option>
                <option value="professional">Professional</option>
              </select>
            </label>
            <label className="flex items-center justify-between">
              <span>Auto-Save Interval (seconds)</span>
              <input
                type="number"
                min={5}
                max={300}
                value={preferences.autoSaveIntervalSec}
                onChange={(e) => setPreferences((p) => ({ ...p, autoSaveIntervalSec: Math.max(5, Number(e.target.value) || 15) }))}
                className="w-20 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Arrow Key Nudge Step (px)</span>
              <input
                type="number"
                min={1}
                max={50}
                value={preferences.nudgeStep}
                onChange={(e) => setPreferences((p) => ({ ...p, nudgeStep: Math.max(1, Number(e.target.value) || 1) }))}
                className="w-20 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
              />
            </label>
          </div>
        )}

        {modal === 'shortcuts' && (
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            {[
              ['V / A', 'Selection / Direct Selection'],
              ['Shift+A', 'Group Selection Tool'],
              ['P / Shift+~', 'Pen / Curvature Tool'],
              ['M / L / \\', 'Rectangle / Ellipse / Line'],
              ['T', 'Type Tool'],
              ['N / B', 'Pencil / Paintbrush Tool'],
              ['I / G', 'Eyedropper / Gradient Tool'],
              ['K', 'Corner Radius Tool'],
              ['U / Shift+U', 'Mesh / Preset Shape Tool'],
              ['Shift+M', 'Shape Builder Tool'],
              ['Shift+E / Shift+K', 'Eraser / Slice & Knife'],
              ['Shift+P / Shift+I', 'Perspective Grid Tool'],
              ['Shift+D', 'Cycle Draw Mode'],
              ['X / Shift+X', 'Switch Target / Swap Colors'],
              ['D / /', 'Default Colors / Set None'],
              ['H / Space / Z', 'Hand Pan / Zoom Tool'],
              ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'],
              ['Ctrl+C / Ctrl+V', 'Copy / Paste'],
              ['Ctrl+D / Ctrl+G', 'Duplicate / Group'],
              ['Ctrl+0 / Ctrl+1', 'Fit Artboard / 100%'],
              ['Ctrl+E', 'Open Export Panel'],
              ['Delete', 'Delete Selected'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between py-1 border-b border-[var(--vm-border-subtle)]">
                <span className="text-[var(--vm-text-secondary)]">{v}</span>
                <span className="font-mono-tabular font-semibold text-sky-400">{k}</span>
              </div>
            ))}
          </div>
        )}

        {modal === 'tutorial' && (
          <ol className="space-y-2.5 list-decimal pl-4 text-[var(--vm-text-secondary)] leading-relaxed">
            <li><strong className="text-[var(--vm-text-primary)]">Pick a Template or Shape:</strong> Open <em>Templates &amp; Presets</em> to load a ready-made Logo, Business Card, Poster, or Social graphic.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Customize Colors in One Click:</strong> Open the <em>Assets &amp; Shapes</em> or <em>Swatches</em> panel and click any Color Palette or Gradient Preset.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Edit Text (English &amp; বাংলা):</strong> Double-click any text on the canvas to type in English or Bengali Unicode.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Refine Vector Paths:</strong> Switch to the <em>Direct Selection (A)</em> tool to drag anchor points and Bezier curve handles, or use <em>Pathfinder</em> to Unite and Subtract shapes.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Export Anywhere:</strong> Use <em>File → Export</em> to save SVG, Print PDF, PNG, JPG, DXF, or editable <code>.vmp</code> project files.</li>
          </ol>
        )}

        {modal === 'docs' && (
          <div className="space-y-2 text-[var(--vm-text-secondary)] leading-relaxed">
            <p><strong className="text-[var(--vm-text-primary)]">Core Engine:</strong> Non-destructive SVG vector object model supporting rectangles, ellipses, polygons, stars, cubic Bezier paths, compound paths, groups, clipping masks, raster images, and bilingual typography.</p>
            <p><strong className="text-[var(--vm-text-primary)]">Native Project Format (.vmp):</strong> Versioned JSON document archive preserving all artboards, layers, gradients, guides, and vector anchor coordinates locally via IndexedDB.</p>
            <p><strong className="text-[var(--vm-text-primary)]">Cross-Platform:</strong> Shared core runs natively in Windows Desktop (Electron EXE) and Android Phone/Tablet (Capacitor APK) with adaptive touch layouts.</p>
          </div>
        )}

        {modal === 'about' && (
          <div className="space-y-3 text-center py-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none">
                <path d="M5 18L12 4L19 18" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M8 14H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <div className="font-display text-lg font-bold text-[var(--vm-text-primary)]">VECTOR MASTER</div>
              <div className="text-xs text-sky-400">Create. Design. Illustrate.</div>
            </div>
            <div className="text-xs text-[var(--vm-text-secondary)] space-y-1">
              <div>Version 1.0 · Developed by Mosaddaq</div>
              <div>Original Professional Vector Graphics &amp; Illustration Software</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
