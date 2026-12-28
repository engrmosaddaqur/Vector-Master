import { loadFontBuffer } from '../engine/fontOutlineEngine';
import type { TextNode } from './pdfExporter';

const BENGALI_RANGE_RE = /[\u0980-\u09FF]/;

/**
 * Returns true when text contains Bengali Unicode code points (U+0980..U+09FF).
 */
export function containsBengaliScript(text: string): boolean {
  return BENGALI_RANGE_RE.test(text);
}

const disposeHbHandle = (handle: unknown): void => {
  const fn = (handle as { destroy?: () => void } | null)?.destroy;
  if (typeof fn === 'function') fn.call(handle);
};

/**
 * Shapes a line of text via HarfBuzz WASM into absolute PDF-space SVG path strings.
 * Produces print-identical outlines for complex Bengali conjuncts (juktakkhor) and vowel signs.
 */
export async function shapeTextNodeToPdfSvgPaths(
  node: TextNode,
  shift: { tx: number; ty: number },
  pageHeight: number
): Promise<string[]> {
  const content = node.text.content;
  if (!content.trim()) return [];

  const hasBengali = containsBengaliScript(content);
  const effectiveFamily =
    hasBengali && !/bengali|siliguri/i.test(node.text.fontFamily)
      ? 'Noto Sans Bengali'
      : node.text.fontFamily;
  const sty = String(node.text.fontStyle || 'normal').toLowerCase();
  const weight = sty.includes('bold') || sty.includes('700') || sty.includes('600') ? 700 : 400;
  const { buffer } = await loadFontBuffer(effectiveFamily, weight, node.text.fontStyle);

  const hb = await import('harfbuzzjs');
  const blob = new hb.Blob(new Uint8Array(buffer));
  const face = new hb.Face(blob, 0);
  const upem = face.upem || 1000;
  const font = new hb.Font(face);
  font.setScale(upem, upem);

  const fontSize = Math.max(1, node.text.fontSize * Math.abs(node.transform.sy || 1));
  const scale = fontSize / upem;
  const lineStep = node.text.lineHeight ?? fontSize * 1.25;
  const tracking = (node.text.letterSpacing ?? 0) * Math.abs(node.transform.sx || 1);
  const lines = content.split(/\r?\n/);

  const baseOriginX = node.transform.tx + shift.tx;
  const baseOriginY = pageHeight - (node.transform.ty + shift.ty + node.text.fontSize);

  const paths: string[] = [];

  try {
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
      const line = lines[lineIdx];
      if (!line.trim()) continue;
      const hbBuf = new hb.Buffer();
      try {
        hbBuf.addText(line);
        hbBuf.guessSegmentProperties();
        hb.shape(font, hbBuf);
        const shaped = hbBuf.getGlyphInfosAndPositions();
        if (!shaped || shaped.length === 0) continue;

        let cursorX = baseOriginX;
        let cursorY = baseOriginY - lineIdx * lineStep;

        for (const g of shaped) {
          const d = font.glyphToPath(g.codepoint);
          if (d) {
            const gx = cursorX + (g.xOffset ?? 0) * scale;
            const gy = cursorY + (g.yOffset ?? 0) * scale;
            // pdf-lib drawSvgPath applies scale(1, -1), so negate PDF Y-up coordinates
            // so glyphs render right-side-up at exact PDF Y-up positions (px, py).
            const transformed = d.replace(
              /([MLCQZmlcqz])([^MLCQZmlcqz]*)/g,
              (_match, cmd: string, argsStr: string) => {
                if (cmd === 'Z' || cmd === 'z') return 'Z';
                const nums = argsStr.trim().match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
                if (!nums) return '';
                const vals = nums.map(Number);
                const out: string[] = [];
                for (let i = 0; i < vals.length; i += 2) {
                  const px = gx + vals[i] * scale;
                  const py = gy + (vals[i + 1] ?? 0) * scale;
                  out.push(`${px.toFixed(2)} ${(-py).toFixed(2)}`);
                }
                return `${cmd.toUpperCase()} ${out.join(' ')} `;
              }
            );
            if (transformed.trim()) paths.push(transformed.trim());
          }
          cursorX += (g.xAdvance ?? 0) * scale + tracking;
          cursorY += (g.yAdvance ?? 0) * scale;
        }
      } finally {
        disposeHbHandle(hbBuf);
      }
    }
  } finally {
    disposeHbHandle(font);
    disposeHbHandle(face);
    disposeHbHandle(blob);
  }

  return paths;
}

/**
 * Pre-shapes Bengali (or all) TextNodes in a list of scene layers using HarfBuzz WASM
 * and returns a synchronous lookup hook compatible with PdfLibWriterAdapter.options.outlineTextToSvgPaths.
 */
export async function precomputeHarfBuzzPdfOutlines(
  nodes: readonly TextNode[],
  shift: { tx: number; ty: number },
  pageHeight: number,
  options?: { bengaliOnly?: boolean }
): Promise<(node: TextNode) => string[] | null> {
  const bengaliOnly = options?.bengaliOnly ?? true;
  const cache = new Map<string, string[]>();

  for (const node of nodes) {
    if (bengaliOnly && !containsBengaliScript(node.text.content)) continue;
    try {
      const shaped = await shapeTextNodeToPdfSvgPaths(node, shift, pageHeight);
      if (shaped.length > 0) {
        cache.set(node.id, shaped);
      }
    } catch {
      // Leave uncached so PdfLibWriterAdapter gracefully uses embedded Unicode TTF
    }
  }

  return (node: TextNode) => cache.get(node.id) ?? null;
}
