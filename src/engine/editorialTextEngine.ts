import { wrapTextLines } from './fontOutlineEngine';
import { VectorDocument, VectorObject } from './types';

export interface ThreadedFrameLayout {
  frameId: string;
  lines: string[];
  overflow: boolean;
}

/**
 * Formats bulleted or numbered paragraphs before layout.
 */
export function formatTextWithListStyle(
  text: string,
  listStyle: 'none' | 'bullet' | 'numbered' | undefined
): string {
  if (!listStyle || listStyle === 'none') return text;
  const paras = text.split('\n');
  return paras
    .map((p, idx) => {
      if (!p.trim()) return p;
      return listStyle === 'bullet' ? `• ${p}` : `${idx + 1}. ${p}`;
    })
    .join('\n');
}

/**
 * Flows text across linked/threaded area text boxes (`threadedNextId`),
 * returning the exact lines allocated to each frame and overflow status.
 */
export function computeThreadedTextLayout(
  doc: VectorDocument,
  headId: string
): Record<string, ThreadedFrameLayout> {
  const out: Record<string, ThreadedFrameLayout> = {};
  const chain: VectorObject[] = [];
  const visited = new Set<string>();
  let currId: string | undefined = headId;

  // Walk backwards to head if started mid-chain
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const candidate: VectorObject | undefined = doc.objects[currId];
    if (candidate?.threadedPrevId && doc.objects[candidate.threadedPrevId]) {
      currId = candidate.threadedPrevId;
    } else {
      break;
    }
  }

  visited.clear();
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const obj: VectorObject | undefined = doc.objects[currId];
    if (!obj || obj.type !== 'text') break;
    chain.push(obj);
    currId = obj.threadedNextId;
  }

  if (chain.length === 0) return out;
  const head = chain[0];
  const fullText = formatTextWithListStyle(head.text ?? '', head.listStyle);
  const allWords = fullText.split(/\n/).flatMap((para, pIdx, arr) => {
    const tokens = para.split(/\s+/).filter(Boolean);
    if (pIdx < arr.length - 1) tokens.push('\n');
    return tokens;
  });

  let wordIdx = 0;
  for (let fIdx = 0; fIdx < chain.length; fIdx++) {
    const frame = chain[fIdx];
    const fs = frame.fontSize ?? 24;
    const lh = fs * (frame.lineHeight ?? 1.3);
    const maxLines = Math.max(1, Math.floor(Math.max(lh, frame.height) / lh));
    const remainingTextParts: string[] = [];
    for (let w = wordIdx; w < allWords.length; w++) {
      const tok = allWords[w];
      if (tok === '\n') remainingTextParts.push('\n');
      else remainingTextParts.push((remainingTextParts.length > 0 && !remainingTextParts[remainingTextParts.length - 1].endsWith('\n') ? ' ' : '') + tok);
    }
    const wrapped = wrapTextLines(remainingTextParts.join(''), Math.max(24, frame.width), fs, frame.letterSpacing ?? 0);
    const isLast = fIdx === chain.length - 1;
    const takenLines = wrapped.slice(0, maxLines);
    const overflow = wrapped.length > maxLines;

    // Advance wordIdx by total non-newline words consumed in takenLines
    let wordsConsumed = 0;
    for (const line of takenLines) {
      const lineWords = line.trim().split(/\s+/).filter(Boolean);
      wordsConsumed += lineWords.length;
    }
    let count = 0;
    while (wordIdx < allWords.length && count < wordsConsumed) {
      if (allWords[wordIdx] !== '\n') count++;
      wordIdx++;
    }
    while (wordIdx < allWords.length && allWords[wordIdx] === '\n') wordIdx++;

    out[frame.id] = {
      frameId: frame.id,
      lines: takenLines,
      overflow: isLast && overflow,
    };
  }

  return out;
}

export interface WrappedLinePlacement {
  text: string;
  xOffset: number;
  y: number;
  maxWidth: number;
}

/**
 * Wraps area text lines around overlapping objects that have `textWrap.enabled = true`.
 */
export function layoutTextWithWrapObstructions(
  textObj: VectorObject,
  allObjects: VectorObject[]
): WrappedLinePlacement[] {
  const formatted = formatTextWithListStyle(textObj.text ?? '', textObj.listStyle);
  const fs = textObj.fontSize ?? 24;
  const lh = fs * (textObj.lineHeight ?? 1.3);
  const frameW = Math.max(30, textObj.width);

  const blockers = allObjects.filter(
    (o) =>
      o.id !== textObj.id &&
      o.visible &&
      o.textWrap?.enabled &&
      o.x < textObj.x + frameW &&
      o.x + o.width > textObj.x &&
      o.y < textObj.y + textObj.height &&
      o.y + o.height > textObj.y
  );

  if (blockers.length === 0) {
    const lines = wrapTextLines(formatted, frameW, fs, textObj.letterSpacing ?? 0);
    return lines.map((line, i) => ({
      text: line,
      xOffset: 0,
      y: fs + i * lh,
      maxWidth: frameW,
    }));
  }

  const words = formatted.replace(/\n/g, ' \n ').split(/\s+/).filter(Boolean);
  const avgCharW = Math.max(4, fs * 0.54 + (textObj.letterSpacing ?? 0));
  const out: WrappedLinePlacement[] = [];
  let idx = 0;
  let lineNum = 0;

  while (idx < words.length && lineNum < 120) {
    const yBaseline = fs + lineNum * lh;
    const worldLineTop = textObj.y + yBaseline - fs * 0.85;
    const worldLineBot = worldLineTop + fs;

    let leftClip = 0;
    let rightClip = frameW;

    for (const b of blockers) {
      const pad = b.textWrap?.offset ?? 8;
      if (worldLineBot >= b.y - pad && worldLineTop <= b.y + b.height + pad) {
        const bLeft = b.x - pad - textObj.x;
        const bRight = b.x + b.width + pad - textObj.x;
        // Prefer whichever side gives wider text flow
        const spaceLeft = Math.max(0, bLeft);
        const spaceRight = Math.max(0, frameW - bRight);
        if (spaceRight >= spaceLeft) {
          leftClip = Math.max(leftClip, Math.min(frameW - 24, Math.max(0, bRight)));
        } else {
          rightClip = Math.min(rightClip, Math.max(24, bLeft));
        }
      }
    }

    const availW = Math.max(24, rightClip - leftClip);
    const maxChars = Math.max(3, Math.floor(availW / avgCharW));
    let line = '';
    while (idx < words.length) {
      const w = words[idx];
      if (w === '\n') {
        idx++;
        break;
      }
      const cand = line ? `${line} ${w}` : w;
      if (cand.length > maxChars && line.length > 0) break;
      line = cand;
      idx++;
    }
    out.push({
      text: line,
      xOffset: leftClip,
      y: yBaseline,
      maxWidth: availW,
    });
    lineNum++;
  }

  return out;
}
