import React, { useMemo, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { resolveMixedValue } from '../app/multiSelectValues';
import { nextId } from '../engine/pathEngine';
import {
  FontGlyphEntry,
  FontVariableAxis,
  getRegisteredCustomFonts,
  inspectOpenTypeFontMetadata,
  registerCustomFontBuffer,
} from '../engine/fontOutlineEngine';
import { TextListStyle, VectorDocument, VectorObject } from '../engine/types';
import { arrayBufferToBase64, deleteCustomFont, saveCustomFont } from '../storage/projectStorage';
import { AVAILABLE_FONTS, TYPOGRAPHY_PRESETS } from '../presets/presetsData';

export interface CharacterParagraphPanelProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onExpandToPaths: () => void;
  onLinkTextFrames?: () => void;
  customFontFamilies?: string[];
  onRefreshCustomFonts?: (selectedFamily?: string) => void;
  [extra: string]: unknown;
}

export const CharacterParagraphPanel: React.FC<CharacterParagraphPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onExpandToPaths,
  onLinkTextFrames,
  customFontFamilies = [],
  onRefreshCustomFonts,
}) => {
  const [fontMsg, setFontMsg] = useState<string | null>(null);
  const [glyphOpen, setGlyphOpen] = useState(false);
  const [loadingGlyphs, setLoadingGlyphs] = useState(false);
  const [fontMeta, setFontMeta] = useState<{
    fontName: string;
    totalGlyphs: number;
    glyphs: FontGlyphEntry[];
    axes: FontVariableAxis[];
  } | null>(null);
  const obj = selectedObjects.find((o) => o.type === 'text');
  const selectedTextFrames = selectedObjects.filter((o) => o.type === 'text');
  const textFamilyMixed =
    selectedTextFrames.length > 1 &&
    resolveMixedValue(selectedTextFrames, (o) => o.fontFamily ?? 'Plus Jakarta Sans').mixed;
  const textSizeMixed =
    selectedTextFrames.length > 1 &&
    resolveMixedValue(selectedTextFrames, (o) => o.fontSize ?? 24).mixed;
  const textWeightMixed =
    selectedTextFrames.length > 1 &&
    resolveMixedValue(selectedTextFrames, (o) => o.fontWeight ?? 600).mixed;
  const allFontFamilies = useMemo(
    () => Array.from(new Set([...AVAILABLE_FONTS, ...customFontFamilies])),
    [customFontFamilies]
  );
  const customFonts = getRegisteredCustomFonts();

  const loadGlyphInspector = async () => {
    if (!obj) return;
    if (glyphOpen) {
      setGlyphOpen(false);
      return;
    }
    setLoadingGlyphs(true);
    try {
      const meta = await inspectOpenTypeFontMetadata(obj.fontFamily, obj.fontWeight, 96);
      setFontMeta(meta);
      setGlyphOpen(true);
    } catch {
      setFontMsg('Could not inspect OpenType glyphs for this font.');
    } finally {
      setLoadingGlyphs(false);
    }
  };

  const handleUploadFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const baseName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Custom Font';
      const weight = /bold/i.test(file.name) ? 700 : 400;
      registerCustomFontBuffer(baseName, buf, weight);
      if (typeof FontFace !== 'undefined' && document.fonts) {
        try {
          const face = new FontFace(baseName, buf, { weight: String(weight) });
          await face.load();
          document.fonts.add(face);
        } catch {
          // Canvas preview fallback uses registered font-family if supported
        }
      }
      const ext = file.name.split('.').pop()?.toLowerCase();
      const format = ext === 'otf' || ext === 'woff' || ext === 'woff2' ? ext : 'ttf';
      await saveCustomFont({
        id: `${baseName.toLowerCase()}::${weight}`,
        family: baseName,
        weight,
        format,
        dataBase64: arrayBufferToBase64(buf),
        addedAt: new Date().toISOString(),
      });
      onRefreshCustomFonts?.(baseName);
      if (obj) {
        onUpdateSelected({ fontFamily: baseName, fontWeight: weight }, `Font: ${baseName}`);
      }
      setFontMsg(`Loaded "${baseName}" (${weight})`);
    } catch {
      setFontMsg('Could not parse font file.');
    }
  };

  if (!obj) {
    return (
      <div className="p-3 text-xs text-[var(--vm-text-muted)] space-y-2.5">
        <p>Select a Text object (or use the Type Tool) to edit English &amp; বাংলা typography.</p>
        <label className="block w-full text-center py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 cursor-pointer text-[var(--vm-text-primary)] font-medium">
          Upload Custom Font (.ttf/.otf/.woff)
          <input type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={handleUploadFont} />
        </label>
        {fontMsg && <div className="text-[11px] text-sky-400">{fontMsg}</div>}
      </div>
    );
  }

  return (
    <div className="p-3 space-y-3 text-xs">
      <textarea
        rows={3}
        value={obj.text ?? ''}
        onChange={(e) => onUpdateSelected({ text: e.target.value }, 'Update Text')}
        style={{ fontFamily: obj.fontFamily }}
        className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-primary)]"
        placeholder="Type English or বাংলা text..."
      />

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Font Family (English &amp; বাংলা)</span>
          <label className="text-[10px] text-sky-400 hover:underline cursor-pointer">
            + Upload Font
            <input type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={handleUploadFont} />
          </label>
        </div>
        <select
          value={textFamilyMixed ? '__mixed__' : obj.fontFamily ?? 'Plus Jakarta Sans'}
          onChange={(e) => {
            if (e.target.value === '__mixed__') return;
            onUpdateSelected({ fontFamily: e.target.value }, 'Font Family');
          }}
          className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          {textFamilyMixed && <option value="__mixed__">Mixed</option>}
          {allFontFamilies.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        {fontMsg && <div className="text-[10px] text-sky-400">{fontMsg}</div>}
      </div>

      {customFonts.length > 0 && (
        <div className="space-y-1">
          <span className="text-[10px] text-[var(--vm-text-muted)]">Custom Uploaded Fonts</span>
          <div className="space-y-1 max-h-24 overflow-y-auto">
            {customFonts.map((cf) => (
              <div key={`${cf.family}-${cf.weight}`} className="flex items-center justify-between px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]">
                <button
                  type="button"
                  onClick={() => onUpdateSelected({ fontFamily: cf.family, fontWeight: cf.weight }, `Font: ${cf.family}`)}
                  className="truncate text-left hover:text-sky-400"
                >
                  {cf.family} ({cf.weight})
                </button>
                <button
                  type="button"
                  title="Remove Custom Font"
                  onClick={async () => {
                    await deleteCustomFont(`${cf.family.toLowerCase()}::${cf.weight}`);
                    onRefreshCustomFonts?.();
                  }}
                  className="text-rose-400 hover:text-rose-300 ml-2"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Size (px)</span>
          <input
            type="number"
            min={6}
            max={400}
            value={textSizeMixed ? '' : obj.fontSize ?? 24}
            placeholder={textSizeMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              if (!e.target.value) return;
              onUpdateSelected({ fontSize: Math.max(6, Number(e.target.value) || 24) }, 'Font Size');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Weight</span>
          <select
            value={textWeightMixed ? '__mixed__' : String(obj.fontWeight ?? 600)}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              onUpdateSelected({ fontWeight: Number(e.target.value) }, 'Font Weight');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            {textWeightMixed && <option value="__mixed__">Mixed</option>}
            <option value="400">Regular (400)</option>
            <option value="500">Medium (500)</option>
            <option value="600">SemiBold (600)</option>
            <option value="700">Bold (700)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Tracking (px)</span>
          <input
            type="number"
            value={obj.letterSpacing ?? 0}
            onChange={(e) => onUpdateSelected({ letterSpacing: Number(e.target.value) || 0 }, 'Letter Spacing')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Line Height</span>
          <input
            type="number"
            step={0.1}
            min={0.8}
            max={3}
            value={obj.lineHeight ?? 1.3}
            onChange={(e) => onUpdateSelected({ lineHeight: Math.max(0.8, Number(e.target.value) || 1.3) }, 'Line Height')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
      </div>

      {/* Text Box Mode + Multi-Column Area Layout + Quick Rich Spans */}
      {!obj.textOnPathData && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--vm-text-muted)]">Text Box</span>
            <div className="flex rounded bg-[var(--vm-bg-elevated)] p-0.5 border border-[var(--vm-border)]">
              <button
                type="button"
                onClick={() => onUpdateSelected({ textBoxMode: 'point' }, 'Point Text')}
                className={`px-2 py-0.5 rounded text-[10px] ${(obj.textBoxMode ?? 'point') === 'point' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
              >
                Point
              </button>
              <button
                type="button"
                onClick={() => onUpdateSelected({ textBoxMode: 'area' }, 'Area Text Wrap')}
                className={`px-2 py-0.5 rounded text-[10px] ${obj.textBoxMode === 'area' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
              >
                Area Wrap
              </button>
            </div>
          </div>

          {obj.textBoxMode === 'area' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Columns</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={obj.textColumns ?? 1}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textColumns: Math.max(1, Math.min(4, Number(e.target.value) || 1)) },
                        'Area Text Columns'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Column Gap (px)</span>
                  <input
                    type="number"
                    min={4}
                    max={80}
                    value={obj.textColumnGap ?? 18}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textColumnGap: Math.max(4, Math.min(80, Number(e.target.value) || 18)) },
                        'Column Gap'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Box Inset (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={48}
                    value={obj.textInset ?? 0}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textInset: Math.max(0, Math.min(48, Number(e.target.value) || 0)) },
                        'Area Text Inset'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Vertical Align</span>
                  <select
                    value={obj.textVerticalAlign ?? 'top'}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textVerticalAlign: e.target.value as 'top' | 'middle' | 'bottom' },
                        'Area Vertical Align'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                  >
                    <option value="top">Top</option>
                    <option value="middle">Middle</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const firstWordEnd = Math.max(1, (obj.text ?? '').search(/\s/));
                const end = firstWordEnd > 0 ? firstWordEnd : (obj.text ?? '').length;
                onUpdateSelected(
                  { textSpans: [{ start: 0, end, color: '#0EA5E9', fontWeight: 700 }] },
                  'Accent First Word'
                );
              }}
              className="flex-1 py-1 px-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
            >
              Highlight 1st Word
            </button>
            {obj.textSpans && obj.textSpans.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateSelected({ textSpans: undefined }, 'Clear Inline Spans')}
                className="py-1 px-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-400 text-[10px]"
              >
                Clear Spans
              </button>
            )}
          </div>
        </div>
      )}

      {obj.textOnPathData && (
        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--vm-text-muted)]">Path Start Offset</span>
            <span className="font-mono-tabular text-sky-400">{Math.round(obj.textPathStartOffset ?? 5)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={95}
            value={Math.round(obj.textPathStartOffset ?? 5)}
            onChange={(e) => onUpdateSelected({ textPathStartOffset: Number(e.target.value) }, 'Text Path Offset')}
            className="w-full accent-sky-500"
          />
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] text-[var(--vm-text-muted)]">Baseline Shift (px)</span>
          <input
            type="number"
            min={-40}
            max={40}
            value={obj.baselineShift ?? 0}
            onChange={(e) => onUpdateSelected({ baselineShift: Number(e.target.value) || 0 }, 'Baseline Shift')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-[var(--vm-text-muted)]">List Style</span>
          <select
            value={obj.listStyle ?? 'none'}
            onChange={(e) =>
              onUpdateSelected({ listStyle: e.target.value as TextListStyle }, 'Text List Style')
            }
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="none">None</option>
            <option value="bullet">Bulleted (•)</option>
            <option value="numbered">Numbered (1.)</option>
          </select>
        </label>
      </div>

      <label className="flex items-center justify-between px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer">
        <span className="text-[11px] text-[var(--vm-text-secondary)]">Optical Kerning</span>
        <input
          type="checkbox"
          checked={obj.opticalKerning !== false}
          onChange={(e) => onUpdateSelected({ opticalKerning: e.target.checked }, 'Optical Kerning')}
        />
      </label>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onUpdateSelected({ fontStyle: obj.fontStyle === 'italic' ? 'normal' : 'italic' }, 'Italic')}
          className={`flex-1 py-1 rounded border border-[var(--vm-border)] italic ${obj.fontStyle === 'italic' ? 'bg-sky-600 text-white' : 'bg-[var(--vm-bg-elevated)]'}`}
        >
          I
        </button>
        <button
          type="button"
          onClick={() => onUpdateSelected({ textDecoration: obj.textDecoration === 'underline' ? 'none' : 'underline' }, 'Underline')}
          className={`flex-1 py-1 rounded border border-[var(--vm-border)] underline ${obj.textDecoration === 'underline' ? 'bg-sky-600 text-white' : 'bg-[var(--vm-bg-elevated)]'}`}
        >
          U
        </button>
        {(['left', 'center', 'right', 'justify'] as const).map((al) => (
          <button
            key={al}
            type="button"
            onClick={() => onUpdateSelected({ textAlign: al }, 'Text Align')}
            className={`flex-1 py-1 rounded border border-[var(--vm-border)] capitalize ${obj.textAlign === al ? 'bg-sky-600 text-white' : 'bg-[var(--vm-bg-elevated)]'}`}
          >
            {al[0].toUpperCase()}
          </button>
        ))}
      </div>

      {/* Editorial Threading & Character/Paragraph Text Styles */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Text Styles &amp; Threading</span>
          <button
            type="button"
            onClick={() => {
              const name = `Style ${(doc.textStyles?.length ?? 0) + 1}`;
              onCommitDoc((d) => {
                if (!d.textStyles) d.textStyles = [];
                d.textStyles.push({
                  id: nextId('ts'),
                  name,
                  fontFamily: obj.fontFamily ?? 'Plus Jakarta Sans',
                  fontSize: obj.fontSize ?? 24,
                  fontWeight: obj.fontWeight ?? 600,
                  fontStyle: obj.fontStyle ?? 'normal',
                  lineHeight: obj.lineHeight ?? 1.3,
                  letterSpacing: obj.letterSpacing ?? 0,
                  color: obj.fill.color ?? '#0F172A',
                  fillColor: obj.fill.color ?? '#0F172A',
                  textAlign: obj.textAlign ?? 'left',
                  listStyle: obj.listStyle ?? 'none',
                });
              }, 'Save Text Style');
            }}
            className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
          >
            + Save Style
          </button>
        </div>

        {(doc.textStyles?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1">
            {doc.textStyles!.map((ts) => (
              <button
                key={ts.id}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    {
                      fontFamily: ts.fontFamily,
                      fontSize: ts.fontSize,
                      fontWeight: ts.fontWeight,
                      lineHeight: ts.lineHeight,
                      letterSpacing: ts.letterSpacing,
                      textAlign: ts.textAlign ?? 'left',
                      listStyle: ts.listStyle ?? 'none',
                      fill: { ...obj.fill, type: 'solid', color: ts.fillColor ?? ts.color },
                    },
                    `Apply Text Style: ${ts.name}`
                  )
                }
                className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
              >
                {ts.name} ({ts.fontSize}px)
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1">
          {onLinkTextFrames && (
            <button
              type="button"
              disabled={selectedTextFrames.length < 2}
              onClick={onLinkTextFrames}
              className="flex-1 py-1 px-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 disabled:opacity-40 text-[10px]"
            >
              Thread Text Frames ({selectedTextFrames.length})
            </button>
          )}
          {obj.threadedNextId && (
            <button
              type="button"
              onClick={() =>
                onCommitDoc((d) => {
                  const cur = d.objects[obj.id];
                  if (cur?.threadedNextId && d.objects[cur.threadedNextId]) {
                    d.objects[cur.threadedNextId].threadedPrevId = undefined;
                  }
                  if (cur) cur.threadedNextId = undefined;
                }, 'Unlink Text Thread')
              }
              className="py-1 px-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-400 text-[10px]"
            >
              Unthread
            </button>
          )}
        </div>
      </div>

      {/* OpenType Features, Variable Axes & Glyph Browser */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">OpenType &amp; Variable Axes</span>
          <button
            type="button"
            onClick={() => void loadGlyphInspector()}
            className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
          >
            {loadingGlyphs ? 'Loading...' : glyphOpen ? 'Hide Glyphs' : 'Glyph Browser'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 text-[10px]">
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({
                  openTypeFeatures: {
                    ...o.openTypeFeatures,
                    smallCaps: !o.openTypeFeatures?.smallCaps,
                  },
                }),
                'Toggle Small Caps'
              )
            }
            className={`py-1 px-1.5 rounded border ${
              obj.openTypeFeatures?.smallCaps
                ? 'bg-sky-600 border-sky-500 text-white'
                : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            Small Caps (smcp)
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({
                  openTypeFeatures: {
                    ...o.openTypeFeatures,
                    oldstyleNums: !o.openTypeFeatures?.oldstyleNums,
                  },
                }),
                'Toggle Oldstyle Figures'
              )
            }
            className={`py-1 px-1.5 rounded border ${
              obj.openTypeFeatures?.oldstyleNums
                ? 'bg-sky-600 border-sky-500 text-white'
                : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            Oldstyle Figs (onum)
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({
                  openTypeFeatures: {
                    ...o.openTypeFeatures,
                    ligatures: o.openTypeFeatures?.ligatures === false,
                  },
                }),
                'Toggle Ligatures'
              )
            }
            className={`py-1 px-1.5 rounded border ${
              obj.openTypeFeatures?.ligatures !== false
                ? 'bg-sky-600 border-sky-500 text-white'
                : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            Ligatures (liga)
          </button>
          <label className="flex items-center justify-between px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
            <span>Stylistic</span>
            <select
              value={obj.openTypeFeatures?.stylisticSet ?? 0}
              onChange={(e) =>
                onUpdateSelected(
                  (o) => ({
                    openTypeFeatures: {
                      ...o.openTypeFeatures,
                      stylisticSet: Number(e.target.value) || 0,
                    },
                  }),
                  'Stylistic Set'
                )
              }
              className="bg-transparent text-[10px] font-mono-tabular focus:outline-none"
            >
              <option value={0}>Off</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>ss0{n}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--vm-text-muted)]">Variable Weight (wght)</span>
            <span className="font-mono-tabular text-sky-400">
              {obj.fontVariationAxes?.wght ?? Number(obj.fontWeight || 600)}
            </span>
          </div>
          <input
            type="range"
            min={100}
            max={900}
            step={25}
            value={obj.fontVariationAxes?.wght ?? Number(obj.fontWeight || 600)}
            onChange={(e) => {
              const w = Number(e.target.value);
              onUpdateSelected(
                (o) => ({
                  fontWeight: w,
                  fontVariationAxes: { ...o.fontVariationAxes, wght: w },
                }),
                'Variable Weight Axis'
              );
            }}
            className="w-full accent-sky-500"
          />
        </label>

        {fontMeta?.axes
          .filter((ax) => ax.tag === 'wdth' || ax.tag === 'slnt' || ax.tag === 'opsz')
          .map((ax) => {
            const key = ax.tag as 'wdth' | 'slnt' | 'opsz';
            const curVal = obj.fontVariationAxes?.[key] ?? ax.defaultVal;
            return (
              <label key={ax.tag} className="block space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--vm-text-muted)]">{ax.name} ({ax.tag})</span>
                  <span className="font-mono-tabular text-sky-400">{curVal}</span>
                </div>
                <input
                  type="range"
                  min={ax.min}
                  max={ax.max}
                  step={1}
                  value={curVal}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        fontVariationAxes: { ...o.fontVariationAxes, [key]: Number(e.target.value) },
                      }),
                      `Variable Axis ${ax.tag}`
                    )
                  }
                  className="w-full accent-sky-500"
                />
              </label>
            );
          })}

        {glyphOpen && fontMeta && (
          <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-muted)]">
              <span className="truncate">{fontMeta.fontName}</span>
              <span className="font-mono-tabular shrink-0">{fontMeta.totalGlyphs} glyphs</span>
            </div>
            <div className="grid grid-cols-8 gap-1 max-h-36 overflow-y-auto">
              {fontMeta.glyphs.map((g) => (
                <button
                  key={`${g.glyphIndex}-${g.unicode}`}
                  type="button"
                  title={`${g.name} (U+${g.unicode.toString(16).toUpperCase()})`}
                  onClick={() =>
                    onUpdateSelected(
                      (o) => ({ text: `${o.text ?? ''}${g.char}` }),
                      `Insert Glyph ${g.char}`
                    )
                  }
                  style={{ fontFamily: obj.fontFamily }}
                  className="h-7 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-sm flex items-center justify-center"
                >
                  {g.char}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onExpandToPaths}
        className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 font-medium"
      >
        Convert Text to Vector Outlines
      </button>
    </div>
  );
};
