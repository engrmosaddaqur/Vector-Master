import React, { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { normalizeHex } from '../engine/colorEngine';
import { nextId } from '../engine/pathEngine';
import { UNICODE_GLYPH_BLOCKS } from '../engine/studioPanelsEngine';
import { CharacterStylePreset, ParagraphStylePreset, VectorObject } from '../engine/types';
import { IllustratorPanelProps, FONT_FAMILIES, copyTextSafe } from './IllustratorPanelTypes';

/* -------------------------------------------------------------------------- */
/* 19. Type > Character Styles Panel                                          */
/* -------------------------------------------------------------------------- */
export const CharacterStylesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
}) => {
  const [name, setName] = useState('');
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const styles = doc.charStyles ?? [];

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Character style name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={!textObj}
          onClick={() => {
            if (!textObj) return;
            const preset: CharacterStylePreset = {
              id: nextId('cs'),
              name: name.trim() || `Char Style ${styles.length + 1}`,
              fontFamily: textObj.fontFamily ?? 'Inter',
              fontSize: textObj.fontSize ?? 24,
              fontWeight: textObj.fontWeight ?? 400,
              fontStyle: textObj.fontStyle ?? 'normal',
              letterSpacing: textObj.letterSpacing ?? 0,
              lineHeight: textObj.lineHeight ?? 1.3,
              color: textObj.fill.type === 'solid' ? normalizeHex(textObj.fill.color) : '#0F172A',
              textDecoration: textObj.textDecoration ?? 'none',
            };
            onCommitDoc((d) => {
              d.charStyles = [preset, ...(d.charStyles ?? [])];
            }, `Save Character Style: ${preset.name}`);
            setName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] disabled:opacity-40"
        >
          + New
        </button>
      </div>

      {styles.length === 0 ? (
        <div className="text-[11px] text-[var(--vm-text-muted)] py-2">Select text and click + New to save a reusable character style.</div>
      ) : (
        <div className="space-y-1">
          {styles.map((st) => (
            <div key={st.id} className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!textObj}
                onClick={() =>
                  onUpdateSelected(
                    (o) =>
                      o.type === 'text'
                        ? {
                            charStyleId: st.id,
                            fontFamily: st.fontFamily,
                            fontSize: st.fontSize,
                            fontWeight: st.fontWeight,
                            fontStyle: st.fontStyle,
                            letterSpacing: st.letterSpacing,
                            lineHeight: st.lineHeight,
                            textDecoration: st.textDecoration,
                            fill: { ...o.fill, type: 'solid', color: st.color },
                          }
                        : {},
                    `Apply Char Style: ${st.name}`
                  )
                }
                className="flex-1 text-left min-w-0 disabled:opacity-40"
              >
                <div className="font-medium truncate">{st.name}</div>
                <div className="text-[9px] text-[var(--vm-text-muted)] font-mono-tabular">{st.fontFamily} · {st.fontSize}px</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCommitDoc((d) => {
                    d.charStyles = (d.charStyles ?? []).filter((x) => x.id !== st.id);
                  }, 'Delete Character Style')
                }
                className="text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 20. Type > Paragraph Styles Panel                                          */
/* -------------------------------------------------------------------------- */
export const ParagraphStylesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
}) => {
  const [name, setName] = useState('');
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const styles = doc.paraStyles ?? [];

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Paragraph style name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={!textObj}
          onClick={() => {
            if (!textObj) return;
            const preset: ParagraphStylePreset = {
              id: nextId('ps'),
              name: name.trim() || `Para Style ${styles.length + 1}`,
              textAlign: textObj.textAlign ?? 'left',
              paragraphSpacing: textObj.paragraphSpacing ?? 0,
              lineHeight: textObj.lineHeight ?? 1.35,
              listStyle: textObj.listStyle ?? 'none',
              textInset: textObj.textInset ?? 0,
            };
            onCommitDoc((d) => {
              d.paraStyles = [preset, ...(d.paraStyles ?? [])];
            }, `Save Paragraph Style: ${preset.name}`);
            setName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] disabled:opacity-40"
        >
          + New
        </button>
      </div>

      {styles.length === 0 ? (
        <div className="text-[11px] text-[var(--vm-text-muted)] py-2">Select text and click + New to save a reusable paragraph style.</div>
      ) : (
        <div className="space-y-1">
          {styles.map((st) => (
            <div key={st.id} className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!textObj}
                onClick={() =>
                  onUpdateSelected(
                    (o) =>
                      o.type === 'text'
                        ? {
                            paraStyleId: st.id,
                            textAlign: st.textAlign,
                            paragraphSpacing: st.paragraphSpacing,
                            lineHeight: st.lineHeight,
                            listStyle: st.listStyle,
                            textInset: st.textInset,
                          }
                        : {},
                    `Apply Para Style: ${st.name}`
                  )
                }
                className="flex-1 text-left min-w-0 disabled:opacity-40"
              >
                <div className="font-medium truncate">{st.name}</div>
                <div className="text-[9px] text-[var(--vm-text-muted)] font-mono-tabular capitalize">{st.textAlign} · LH {st.lineHeight}</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCommitDoc((d) => {
                    d.paraStyles = (d.paraStyles ?? []).filter((x) => x.id !== st.id);
                  }, 'Delete Paragraph Style')
                }
                className="text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 21. Type > OpenType Panel                                                  */
/* -------------------------------------------------------------------------- */
export const OpenTypePanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const ot = textObj?.openTypeFeatures ?? {};

  const toggle = (key: keyof NonNullable<VectorObject['openTypeFeatures']>) => {
    if (!textObj) return;
    onUpdateSelected(
      (o) => ({
        openTypeFeatures: {
          ...o.openTypeFeatures,
          [key]: !(o.openTypeFeatures?.[key]),
        },
      }),
      `OpenType ${String(key)}`
    );
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      {!textObj ? (
        <div className="text-[11px] text-[var(--vm-text-muted)]">Select a text object to toggle OpenType typography features.</div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {([
            ['ligatures', 'fi Ligatures'],
            ['contextualAlternates', 'Contextual Alt'],
            ['smallCaps', 'Small Caps'],
            ['oldstyleNums', 'Oldstyle Figs'],
            ['tabularNums', 'Tabular Figs'],
            ['swash', 'Swash'],
            ['fractions', 'Fractions ½'],
            ['ordinals', 'Ordinals 1st'],
            ['titling', 'Titling Alt'],
          ] as const).map(([key, label]) => {
            const on = Boolean(ot[key]);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggle(key)}
                className={`py-1.5 px-2 rounded border text-[10px] font-medium flex items-center justify-between ${
                  on ? 'bg-sky-600/20 border-sky-500 text-sky-300' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
                }`}
              >
                <span className="truncate">{label}</span>
                {on && <Check className="w-2.5 h-2.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 22. Type > Glyphs Panel                                                    */
/* -------------------------------------------------------------------------- */
export const GlyphsPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [blockId, setBlockId] = useState(UNICODE_GLYPH_BLOCKS[0].id);
  const block = UNICODE_GLYPH_BLOCKS.find((b) => b.id === blockId) ?? UNICODE_GLYPH_BLOCKS[0];
  const textObj = selectedObjects.find((o) => o.type === 'text');

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex gap-1">
        <select
          value={blockId}
          onChange={(e) => setBlockId(e.target.value)}
          className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          {UNICODE_GLYPH_BLOCKS.map((b) => (
            <option key={b.id} value={b.id}>{b.label}</option>
          ))}
        </select>
        {textObj && (
          <select
            value={textObj.fontFamily ?? 'Inter'}
            onChange={(e) => onUpdateSelected({ fontFamily: e.target.value }, 'Change Font')}
            className="w-24 px-1 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1 max-h-56 overflow-y-auto">
        {block.glyphs.map((g) => (
          <button
            key={g}
            type="button"
            title={`Insert ${g}`}
            onClick={() => {
              if (textObj) {
                onUpdateSelected((o) => (o.type === 'text' ? { text: (o.text ?? '') + g } : {}), `Insert Glyph "${g}"`);
              } else {
                void copyTextSafe(g, onStatus, `Copied glyph "${g}"`);
              }
            }}
            className="h-8 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-sm flex items-center justify-center"
          >
            {g}
          </button>
        ))}
      </div>
    </div>
  );
};


/* -------------------------------------------------------------------------- */
/* 23. Type > Tabs Panel                                                      */
/* -------------------------------------------------------------------------- */
export const TabsPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const [align, setAlign] = useState<'left' | 'center' | 'right' | 'decimal'>('left');
  const [pos, setPos] = useState(80);
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const stops = textObj?.tabStops ?? [];

  const addStop = (p: number) => {
    if (!textObj) return;
    onUpdateSelected(
      (o) => ({
        tabStops: [...(o.tabStops ?? []), { id: nextId('tab'), positionPx: Math.max(0, Math.round(p)), align }].sort(
          (a, b) => a.positionPx - b.positionPx
        ),
      }),
      'Add Tab Stop'
    );
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="grid grid-cols-4 gap-1">
        {(['left', 'center', 'right', 'decimal'] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAlign(a)}
            className={`py-1 rounded border text-[10px] capitalize ${
              align === a ? 'bg-sky-600/20 border-sky-500 text-sky-300' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            {a}
          </button>
        ))}
      </div>

      {/* Interactive Ruler Bar */}
      <div
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * 320;
          addStop(x);
        }}
        title="Click ruler to add a tab stop"
        className="relative h-7 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] cursor-pointer select-none overflow-hidden"
      >
        {[0, 40, 80, 120, 160, 200, 240, 280].map((tick) => (
          <div key={tick} style={{ left: `${(tick / 320) * 100}%` }} className="absolute bottom-0 h-2.5 border-l border-[var(--vm-text-muted)]/50">
            <span className="absolute -top-3 left-0.5 text-[8px] font-mono-tabular text-[var(--vm-text-muted)]">{tick}</span>
          </div>
        ))}
        {stops.map((st) => (
          <div
            key={st.id}
            style={{ left: `${Math.min(98, (st.positionPx / 320) * 100)}%` }}
            className="absolute bottom-0 w-1.5 h-3.5 -ml-[3px] bg-sky-500 rounded-t-xs"
            title={`${st.align} tab @ ${st.positionPx}px`}
          />
        ))}
      </div>

      <div className="flex gap-1">
        <input
          type="number"
          min={0}
          max={1000}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value) || 0)}
          className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
        />
        <button
          type="button"
          disabled={!textObj}
          onClick={() => addStop(pos)}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] disabled:opacity-40"
        >
          + Add
        </button>
      </div>

      <div className="space-y-1 max-h-36 overflow-y-auto">
        {stops.map((st) => (
          <div key={st.id} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between text-[10px] font-mono-tabular">
            <span className="capitalize">{st.align} · {st.positionPx}px</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSelected((o) => ({ tabStops: (o.tabStops ?? []).filter((x) => x.id !== st.id) }), 'Remove Tab Stop')
              }
              className="text-rose-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

