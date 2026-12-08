import React, { useState } from 'react';
import { Send, Sparkles, Wand2 } from 'lucide-react';
import { parseCssColorToHex } from '../engine/colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { Artboard, ToolId, VectorDocument, VectorObject } from '../engine/types';
import { getToolById } from '../tools/toolDefinitions';

interface AiAssistantPanelProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  activeTool: ToolId;
  onApplyPalette: (colors: string[]) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
}

interface AiResponseData {
  summary?: string;
  steps?: string[];
  palettes?: Array<{ name: string; colors: string[] }>;
  fonts?: Array<{ heading: string; body: string; reason: string }>;
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  doc,
  activeArtboard,
  activeTool,
  onApplyPalette,
  onAddObjects,
}) => {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'general' | 'palette' | 'fonts' | 'layout' | 'vector'>('general');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiResponseData | null>(null);

  const activeToolInfo = getToolById(activeTool);

  const runAssist = async (customPrompt?: string, customMode?: typeof mode) => {
    const activeMode = customMode ?? mode;
    const textPrompt = (customPrompt ?? prompt).trim();
    if (!textPrompt) return;

    setLoading(true);
    setError(null);

    const safeParseJson = async (res: Response) => {
      const rawText = await res.text();
      try {
        return JSON.parse(rawText);
      } catch {
        throw new Error(res.ok ? 'Invalid response format from AI server.' : `Server error (${res.status}).`);
      }
    };

    const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
    };

    try {
      if (activeMode === 'vector') {
        const res = await fetch('/api/ai/generate-vector', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: textPrompt,
            artboardWidth: activeArtboard.width,
            artboardHeight: activeArtboard.height,
          }),
        });
        const data = await safeParseJson(res);
        if (!res.ok) throw new Error(data.error || 'Vector generation failed.');

        const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
        const shapes = Array.isArray(data.shapes) ? data.shapes : [];
        const created: VectorObject[] = [];

        for (const s of shapes) {
          if (!s || typeof s !== 'object') continue;
          const opacity = clampNum(s.opacity, 0.05, 1, 1);
          const strokeWidth = clampNum(s.strokeWidth, 0, 64, 2);
          const fillHex = s.fill && s.fill !== 'none' ? parseCssColorToHex(String(s.fill)) : null;
          const strokeHex = s.stroke && s.stroke !== 'none' ? parseCssColorToHex(String(s.stroke)) : null;

          if (s.type === 'path' && s.d) {
            const pd = svgDToPathData(String(s.d));
            if (pd.points.length >= 2) {
              const norm = normalizePathToOrigin(pd);
              created.push(
                createVectorObject('path', layer.id, {
                  name: typeof s.name === 'string' && s.name ? s.name : 'AI Path',
                  x: Math.round(activeArtboard.x + clampNum(s.x, -2000, 10000, norm.offsetX)),
                  y: Math.round(activeArtboard.y + clampNum(s.y, -2000, 10000, norm.offsetY)),
                  width: norm.width,
                  height: norm.height,
                  pathData: norm.normalized,
                  fill: fillHex ? createDefaultFill({ color: fillHex }) : createDefaultFill({ type: 'none' }),
                  stroke: strokeHex ? createDefaultStroke({ color: strokeHex, width: strokeWidth }) : createDefaultStroke({ type: 'none', width: 0 }),
                  opacity,
                })
              );
            }
          } else if (s.type === 'text' && s.text) {
            created.push(
              createVectorObject('text', layer.id, {
                name: typeof s.name === 'string' && s.name ? s.name : 'AI Text',
                x: Math.round(activeArtboard.x + clampNum(s.x, -2000, 10000, 100)),
                y: Math.round(activeArtboard.y + clampNum(s.y, -2000, 10000, 100)),
                width: clampNum(s.width, 40, 4000, 280),
                height: clampNum(s.height, 24, 2000, 50),
                text: String(s.text),
                fontSize: clampNum(s.fontSize, 8, 240, 28),
                fill: createDefaultFill({ color: fillHex ?? '#0F172A' }),
                opacity,
              })
            );
          } else {
            const t = s.type === 'ellipse' ? 'ellipse' : s.type === 'polygon' ? 'polygon' : 'rect';
            created.push(
              createVectorObject(t, layer.id, {
                name: typeof s.name === 'string' && s.name ? s.name : 'AI Shape',
                x: Math.round(activeArtboard.x + clampNum(s.x, -2000, 10000, 100)),
                y: Math.round(activeArtboard.y + clampNum(s.y, -2000, 10000, 100)),
                width: clampNum(s.width, 8, 4000, 120),
                height: clampNum(s.height, 8, 4000, 120),
                rx: clampNum(s.rx, 0, 500, 0),
                ry: clampNum(s.rx, 0, 500, 0),
                fill: createDefaultFill({ color: fillHex ?? '#38BDF8' }),
                stroke: strokeHex ? createDefaultStroke({ color: strokeHex, width: clampNum(s.strokeWidth, 0, 64, 0) }) : createDefaultStroke({ type: 'none', width: 0 }),
                opacity,
              })
            );
          }
        }

        if (created.length > 0) {
          onAddObjects(created, true, `AI Vector: ${data.title || 'Illustration'}`);
          setResult({
            summary: `Inserted ${created.length} editable vector objects for "${data.title || textPrompt}".`,
            steps: ['Select any generated shape to tweak fill, stroke, or anchor points.'],
          });
        } else {
          setResult({ summary: 'No vector shapes were returned. Try a clearer geometric description.' });
        }
      } else {
        const res = await fetch('/api/ai/assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: activeMode,
            prompt: textPrompt,
            selectedTool: activeToolInfo.name,
            documentContext: {
              name: doc.name,
              width: activeArtboard.width,
              height: activeArtboard.height,
              objectCount: Object.keys(doc.objects).length,
            },
          }),
        });
        const data = await safeParseJson(res);
        if (!res.ok) throw new Error(data.error || 'AI Assistant request failed.');
        setResult(data);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="p-2.5 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1">
        <div className="font-semibold text-sky-400">Active Tool Guide: {activeToolInfo.name}</div>
        <p className="text-[11px] text-[var(--vm-text-secondary)]">{activeToolInfo.beginnerTip}</p>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {(
          [
            ['general', 'Guide'],
            ['palette', 'Palettes'],
            ['fonts', 'Fonts'],
            ['layout', 'Layout'],
            ['vector', 'Text->Vector'],
          ] as Array<[typeof mode, string]>
        ).map(([m, lbl]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`px-2 py-1 rounded text-[11px] font-medium border ${
              mode === m
                ? 'bg-sky-600 text-white border-sky-500'
                : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="flex gap-1.5">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runAssist();
          }}
          placeholder={mode === 'vector' ? 'e.g., Minimal mountain sunrise badge' : 'Ask for palettes, fonts, logo ideas...'}
          className="flex-1 px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] focus:outline-none focus:border-sky-500"
        />
        <button
          type="button"
          disabled={loading || !prompt.trim()}
          onClick={() => runAssist()}
          className="px-2.5 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40"
        >
          {mode === 'vector' ? <Wand2 className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Quick One-Click Prompts */}
      <div className="flex flex-wrap gap-1">
        {[
          { label: 'Logo Palette', mode: 'palette' as const, q: 'Suggest 2 modern tech brand color palettes' },
          { label: 'Font Pairing', mode: 'fonts' as const, q: 'Suggest clean heading and body font combinations' },
          { label: 'Explain Tool', mode: 'general' as const, q: `Give beginner tips for using ${activeToolInfo.name}` },
        ].map((qp) => (
          <button
            key={qp.label}
            type="button"
            onClick={() => {
              setMode(qp.mode);
              setPrompt(qp.q);
              runAssist(qp.q, qp.mode);
            }}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] flex items-center gap-1"
          >
            <Sparkles className="w-2.5 h-2.5 text-sky-400" />
            {qp.label}
          </button>
        ))}
      </div>

      {loading && <div className="text-[11px] text-sky-400">Thinking with Design Assistant...</div>}

      {error && (
        <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px]">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-2.5 pt-1">
          {result.summary && <p className="text-[var(--vm-text-primary)] leading-relaxed">{result.summary}</p>}
          {result.steps && result.steps.length > 0 && (
            <ul className="space-y-1 pl-4 list-disc text-[11px] text-[var(--vm-text-secondary)]">
              {result.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
          {Array.isArray(result.palettes) && result.palettes.length > 0 && (
            <div className="space-y-1.5">
              {result.palettes
                .filter((p) => p && Array.isArray(p.colors) && p.colors.length > 0)
                .map((p, idx) => {
                  const safeColors = p.colors.map((c) => parseCssColorToHex(String(c)));
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onApplyPalette(safeColors)}
                      className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{p.name || `Palette ${idx + 1}`}</span>
                        <span className="text-[10px] text-sky-400">Apply Palette</span>
                      </div>
                      <div className="grid grid-cols-5 h-3.5 rounded overflow-hidden">
                        {safeColors.map((c, ci) => (
                          <div key={`${c}_${ci}`} style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </button>
                  );
                })}
            </div>
          )}
          {result.fonts && result.fonts.length > 0 && (
            <div className="space-y-1.5">
              {result.fonts.map((f, idx) => (
                <div key={idx} className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-0.5">
                  <div className="font-semibold">{f.heading} + {f.body}</div>
                  <div className="text-[10px] text-[var(--vm-text-muted)]">{f.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
