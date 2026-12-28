import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Copy,
  GripHorizontal,
  Italic,
  List,
  ListOrdered,
  Minus,
  MoveVertical,
  Plus,
  SlidersHorizontal,
  Trash2,
  Underline,
} from 'lucide-react';
import { VectorObject } from '../engine/types';
import { AVAILABLE_FONTS } from '../presets/presetsData';
import {
  FONT_WEIGHT_OPTIONS,
  applyTextCase,
  computeAutoFitTextBoxHeight,
  convertTextObjectMode,
  cycleTextCase,
  getSampleText,
  measureTextFrameOverflow,
  rememberStickyTypeStyle,
} from '../engine/typeToolHelpers';

interface InlineTextEditorProps {
  obj: VectorObject;
  screenRect: { x: number; y: number; width: number; height: number };
  viewportSize: { width: number; height: number };
  zoom: number;
  selectAllOnMount?: boolean;
  onUpdate: (mutator: (obj: VectorObject) => void, label?: string) => void;
  onDone: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onConvertToOutlines?: () => void;
}

function isVeryLightHex(hex: string): boolean {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  return (r * 299 + g * 587 + b * 114) / 1000 > 205;
}

export const InlineTextEditor: React.FC<InlineTextEditorProps> = ({
  obj,
  screenRect,
  viewportSize,
  zoom,
  selectAllOnMount = false,
  onUpdate,
  onDone,
  onDuplicate,
  onDelete,
  onConvertToOutlines,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [resizingWidth, setResizingWidth] = useState<{ startX: number; origWidth: number } | null>(null);
  const [resizingHeight, setResizingHeight] = useState<{ startY: number; origHeight: number } | null>(null);
  const [movingPos, setMovingPos] = useState<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [toolbarPos, setToolbarPos] = useState<{ left: number; top: number }>({ left: 16, top: 16 });
  const [shortcutHint, setShortcutHint] = useState<string | null>(null);

  const isOnPath = Boolean(obj.textOnPathData);
  const isArea = obj.textBoxMode === 'area' && !isOnPath;
  const isVertical = Boolean(obj.verticalText) && !isOnPath;
  const fontSize = obj.fontSize ?? 24;
  const scaledFontSize = Math.max(10, Math.min(220, fontSize * zoom));
  const lineHeight = obj.lineHeight ?? 1.3;
  const letterSpacing = obj.letterSpacing ?? 0;
  const baselineShift = obj.baselineShift ?? 0;
  const weightNum = Number(obj.fontVariationAxes?.wght ?? obj.fontWeight ?? 400) || 400;
  const isBold = weightNum >= 700;
  const isItalic = obj.fontStyle === 'italic';
  const isUnderline = obj.textDecoration === 'underline';
  const isSmallCaps = Boolean(obj.openTypeFeatures?.smallCaps);
  const textColor = obj.fill.type === 'none' ? '#0F172A' : obj.fill.color || '#0F172A';
  const strokeEnabled = obj.stroke.width > 0 && obj.stroke.color && obj.stroke.color !== 'none';
  const lightText = isVeryLightHex(textColor);
  const textAlign = obj.textAlign ?? 'left';
  const textColumns = Math.max(1, Math.min(4, obj.textColumns ?? 1));
  const textColumnGap = obj.textColumnGap ?? 24;
  const overflowInfo = measureTextFrameOverflow(obj);

  const flashHint = (msg: string) => {
    setShortcutHint(msg);
    window.setTimeout(() => {
      setShortcutHint((prev) => (prev === msg ? null : prev));
    }, 1100);
  };

  const applyUpdate = (mutator: (draft: VectorObject) => void, label?: string, remember = false) => {
    onUpdate((draft) => {
      mutator(draft);
      if (remember) rememberStickyTypeStyle(draft);
    }, label);
  };

  // Auto-focus and select placeholder text immediately on mount
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (selectAllOnMount) {
      el.select();
    } else {
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [obj.id, selectAllOnMount]);

  // Remember initial style when opening an existing text object
  useEffect(() => {
    rememberStickyTypeStyle(obj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obj.id]);

  // Auto-grow textarea height for Point Type; keep explicit frame height for Area Type (showing red [+] overset if clipped)
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || isOnPath) return;
    if (isArea) {
      const explicitH = Math.max(scaledFontSize * lineHeight * 1.15, screenRect.height);
      el.style.height = `${explicitH}px`;
    } else {
      el.style.height = 'auto';
      const nextH = Math.max(scaledFontSize * lineHeight * 1.15, el.scrollHeight);
      el.style.height = `${nextH}px`;
    }
  }, [
    obj.text,
    scaledFontSize,
    lineHeight,
    obj.width,
    obj.height,
    obj.fontFamily,
    obj.fontWeight,
    isArea,
    isOnPath,
    screenRect.height,
    zoom,
  ]);

  // Keep floating control bar positioned right above (or below) the text box inside the viewport
  useLayoutEffect(() => {
    const tbW = Math.min(toolbarRef.current?.offsetWidth || 620, Math.max(260, viewportSize.width - 16));
    const tbH = toolbarRef.current?.offsetHeight || 44;
    const rawLeft = screenRect.x;
    const clampedLeft = Math.max(8, Math.min(rawLeft, viewportSize.width - tbW - 8));
    const aboveTop = screenRect.y - tbH - 22;
    const belowTop =
      screenRect.y + Math.max(screenRect.height, scaledFontSize * lineHeight + 12) + 22;
    const top = aboveTop >= 8 ? aboveTop : Math.max(8, Math.min(belowTop, viewportSize.height - tbH - 12));
    setToolbarPos((prev) => (prev.left === clampedLeft && prev.top === top ? prev : { left: clampedLeft, top }));
  }, [
    screenRect.x,
    screenRect.y,
    screenRect.width,
    screenRect.height,
    viewportSize.width,
    viewportSize.height,
    scaledFontSize,
    lineHeight,
    moreOpen,
  ]);

  // Live right-edge drag to resize text frame width (switches to Area mode smoothly like Illustrator)
  useEffect(() => {
    if (!resizingWidth) return;
    const onMove = (e: PointerEvent) => {
      const deltaWorld = (e.clientX - resizingWidth.startX) / Math.max(0.05, zoom);
      const nextW = Math.max(80, Math.round(resizingWidth.origWidth + deltaWorld));
      onUpdate((draft) => {
        draft.width = nextW;
        draft.textBoxMode = 'area';
      }, 'Resize Text Frame Width');
    };
    const onUp = () => setResizingWidth(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizingWidth, zoom, onUpdate]);

  // Live bottom-edge drag to resize Area Type frame height
  useEffect(() => {
    if (!resizingHeight) return;
    const onMove = (e: PointerEvent) => {
      const deltaWorld = (e.clientY - resizingHeight.startY) / Math.max(0.05, zoom);
      const nextH = Math.max(Math.round(fontSize * lineHeight + 8), Math.round(resizingHeight.origHeight + deltaWorld));
      onUpdate((draft) => {
        draft.height = nextH;
        draft.textBoxMode = 'area';
      }, 'Resize Text Frame Height');
    };
    const onUp = () => setResizingHeight(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizingHeight, zoom, fontSize, lineHeight, onUpdate]);

  // Live drag grip on top edge to reposition text object while editing
  useEffect(() => {
    if (!movingPos) return;
    const onMove = (e: PointerEvent) => {
      const dx = (e.clientX - movingPos.startX) / Math.max(0.05, zoom);
      const dy = (e.clientY - movingPos.startY) / Math.max(0.05, zoom);
      onUpdate((draft) => {
        draft.x = Math.round(movingPos.origX + dx);
        draft.y = Math.round(movingPos.origY + dy);
      }, 'Move Text Frame');
    };
    const onUp = () => setMovingPos(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [movingPos, zoom, onUpdate]);

  // Adobe Illustrator universal typography keyboard shortcuts while editing
  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Escape') {
      e.preventDefault();
      if (moreOpen) setMoreOpen(false);
      else onDone();
      return;
    }

    if (mod && e.key === 'Enter') {
      e.preventDefault();
      onDone();
      return;
    }

    // Ctrl/Cmd + B / I / U
    if (mod && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        applyUpdate(
          (draft) => {
            draft.fontWeight = Number(draft.fontWeight ?? 400) >= 700 ? 400 : 700;
            if (draft.fontVariationAxes) draft.fontVariationAxes.wght = Number(draft.fontWeight);
          },
          'Toggle Bold',
          true
        );
        flashHint(isBold ? 'Regular' : 'Bold');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        applyUpdate(
          (draft) => {
            draft.fontStyle = draft.fontStyle === 'italic' ? 'normal' : 'italic';
          },
          'Toggle Italic',
          true
        );
        flashHint(isItalic ? 'Normal' : 'Italic');
        return;
      }
      if (k === 'u') {
        e.preventDefault();
        applyUpdate(
          (draft) => {
            draft.textDecoration = draft.textDecoration === 'underline' ? 'none' : 'underline';
          },
          'Toggle Underline'
        );
        flashHint(isUnderline ? 'No Underline' : 'Underline');
        return;
      }
    }

    // Ctrl/Cmd + Shift + > / < (Size), L/C/R/J (Align), O (Outlines)
    if (mod && e.shiftKey) {
      const k = e.key.toLowerCase();
      const bigStep = e.altKey ? 10 : 2;
      if (e.key === '>' || e.key === '.') {
        e.preventDefault();
        const next = Math.min(400, Math.round(fontSize + bigStep));
        applyUpdate((draft) => {
          draft.fontSize = next;
        }, 'Increase Font Size', true);
        flashHint(`Size ${next}px`);
        return;
      }
      if (e.key === '<' || e.key === ',') {
        e.preventDefault();
        const next = Math.max(6, Math.round(fontSize - bigStep));
        applyUpdate((draft) => {
          draft.fontSize = next;
        }, 'Decrease Font Size', true);
        flashHint(`Size ${next}px`);
        return;
      }
      if (k === 'l' || k === 'c' || k === 'r' || k === 'j') {
        e.preventDefault();
        const alignMap: Record<string, VectorObject['textAlign']> = {
          l: 'left',
          c: 'center',
          r: 'right',
          j: 'justify',
        };
        const nextAlign = alignMap[k];
        applyUpdate((draft) => {
          draft.textAlign = nextAlign;
        }, `Align ${nextAlign}`, true);
        flashHint(`Align ${nextAlign}`);
        return;
      }
      if (k === 'o' && onConvertToOutlines) {
        e.preventDefault();
        onDone();
        onConvertToOutlines();
        return;
      }
    }

    // Alt + Arrow keys: Leading (Up/Down) & Tracking (Left/Right) — Adobe Illustrator classic!
    if (e.altKey && !mod) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.shiftKey ? 0.2 : 0.05;
        const delta = e.key === 'ArrowUp' ? -step : step;
        const next = Math.max(0.7, Math.min(3.5, Number((lineHeight + delta).toFixed(2))));
        applyUpdate((draft) => {
          draft.lineHeight = next;
        }, 'Adjust Leading', true);
        flashHint(`Leading ${next.toFixed(2)}`);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 4 : 1;
        const delta = e.key === 'ArrowLeft' ? -step : step;
        const next = Math.max(-8, Math.min(50, Number((letterSpacing + delta).toFixed(1))));
        applyUpdate((draft) => {
          draft.letterSpacing = next;
        }, 'Adjust Tracking', true);
        flashHint(`Tracking ${next}px`);
      }
    }
  };

  const handleTogglePointArea = () => {
    const nextMode: 'point' | 'area' = isArea ? 'point' : 'area';
    const patch = convertTextObjectMode(obj, nextMode);
    onUpdate((draft) => {
      Object.assign(draft, patch);
    }, nextMode === 'area' ? 'Convert to Area Type' : 'Convert to Point Type');
    flashHint(nextMode === 'area' ? 'Area Type (wraps)' : 'Point Type (scales)');
  };

  const handleAutoFit = () => {
    const nextH = computeAutoFitTextBoxHeight(obj);
    onUpdate((draft) => {
      draft.height = nextH;
      draft.textBoxMode = 'area';
    }, 'Auto-Fit Text Frame');
    flashHint('Frame auto-fitted');
  };

  const boxWidth = isOnPath
    ? Math.max(240, Math.min(360, viewportSize.width - 32))
    : Math.max(isArea ? 90 : 120, screenRect.width);

  const boxLeft = isOnPath
    ? Math.max(12, Math.min(screenRect.x, viewportSize.width - boxWidth - 12))
    : screenRect.x;

  const boxTop = isOnPath
    ? Math.max(64, Math.min(screenRect.y + Math.max(24, screenRect.height) + 10, viewportSize.height - 104))
    : screenRect.y;

  const insetPx = isArea ? Math.max(0, (obj.textInset ?? 0) * zoom) : 0;

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-40 pointer-events-none"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
    >
      {/* In-Place Editable Text Frame directly on canvas coordinates */}
      <div
        className={`pointer-events-auto absolute transition-shadow duration-150 ${
          isOnPath
            ? 'rounded-lg bg-[var(--vm-bg-panel)]/96 border border-sky-400 shadow-xl p-2'
            : `rounded-[2px] ring-1 ring-sky-400 shadow-[0_0_0_3px_rgba(56,189,248,0.16)] ${
                lightText ? 'bg-slate-950/38' : 'bg-white/5'
              }`
        }`}
        style={{
          left: boxLeft,
          top: boxTop,
          width: boxWidth,
          minHeight: isOnPath ? undefined : Math.max(28, scaledFontSize * lineHeight),
          transform: !isOnPath && obj.rotation ? `rotate(${obj.rotation}deg)` : undefined,
          transformOrigin: 'center center',
        }}
      >
        {/* Top drag-to-move grip so users can reposition text while typing */}
        {!isOnPath && (
          <button
            type="button"
            title="Drag to move text while editing"
            aria-label="Move text frame"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setMovingPos({
                startX: e.clientX,
                startY: e.clientY,
                origX: obj.x,
                origY: obj.y,
              });
            }}
            className="absolute -top-3 left-1/2 -translate-x-1/2 h-3.5 px-2 rounded-t bg-sky-500/90 hover:bg-sky-400 text-white flex items-center justify-center shadow cursor-grab active:cursor-grabbing"
          >
            <GripHorizontal className="w-3 h-3" />
          </button>
        )}

        {/* Type on Path banner */}
        {isOnPath && (
          <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--vm-text-muted)]">
            <span className="font-medium text-sky-400">Type on Path — live curve preview</span>
            <span className="font-mono-tabular">Offset {obj.textPathStartOffset ?? 5}%</span>
          </div>
        )}

        {/* Live Editable Textarea */}
        <textarea
          ref={textareaRef}
          aria-label="In-place text editor"
          rows={1}
          value={obj.text ?? ''}
          onChange={(e) => {
            const val = e.target.value;
            onUpdate((draft) => {
              draft.text = val;
              if (!isArea && !isOnPath) {
                const lines = val.split('\n');
                const maxLen = Math.max(4, ...lines.map((l) => l.length));
                const estW = Math.max(80, Math.round(maxLen * fontSize * 0.62 + 16));
                const estH = Math.max(
                  fontSize * lineHeight,
                  Math.round(lines.length * fontSize * lineHeight + 8)
                );
                draft.width = Math.max(draft.width, estW);
                draft.height = estH;
              }
            }, 'Edit Text');
          }}
          placeholder="Type English or বাংলা text..."
          spellCheck={false}
          className={`w-full block resize-none border-0 bg-transparent focus:outline-none ${
            isOnPath ? 'text-sm text-[var(--vm-text-primary)] px-1 py-0.5' : 'overflow-hidden p-0 m-0'
          }`}
          style={
            isOnPath
              ? { fontFamily: obj.fontFamily ?? 'Plus Jakarta Sans' }
              : {
                  fontFamily: obj.fontFamily ?? 'Plus Jakarta Sans',
                  fontSize: `${scaledFontSize}px`,
                  fontWeight: weightNum,
                  fontStyle: isItalic ? 'italic' : 'normal',
                  textDecoration: isUnderline ? 'underline' : 'none',
                  letterSpacing: `${letterSpacing * zoom}px`,
                  lineHeight: String(lineHeight),
                  textAlign: textAlign === 'justify' ? 'justify' : textAlign,
                  color: textColor,
                  padding: `${insetPx}px`,
                  writingMode: isVertical ? 'vertical-rl' : 'horizontal-tb',
                  fontVariantCaps: isSmallCaps ? 'small-caps' : undefined,
                  opacity: obj.opacity ?? 1,
                  transform: baselineShift ? `translateY(${-baselineShift * zoom}px)` : undefined,
                  columnCount: isArea && textColumns > 1 ? textColumns : undefined,
                  columnGap: isArea && textColumns > 1 ? `${textColumnGap * zoom}px` : undefined,
                  WebkitTextStroke: strokeEnabled
                    ? `${Math.max(0.5, obj.stroke.width * zoom)}px ${obj.stroke.color}`
                    : undefined,
                }
          }
        />

        {/* Adobe Illustrator Signature Point/Area Type Lollipop Annotator */}
        {!isOnPath && (
          <div className="pointer-events-auto absolute top-1/2 -right-7 -translate-y-1/2 flex items-center">
            <span className="w-3.5 h-[1.5px] bg-sky-500" />
            <button
              type="button"
              onClick={handleTogglePointArea}
              title={
                isArea
                  ? 'Area Type (wraps text). Click to convert to Point Type'
                  : 'Point Type (scales font). Click to convert to Area Type'
              }
              aria-label={isArea ? 'Convert Area Type to Point Type' : 'Convert Point Type to Area Type'}
              className={`w-3.5 h-3.5 rounded-full border-2 border-sky-500 shadow transition-transform duration-150 hover:scale-125 ${
                isArea ? 'bg-sky-500' : 'bg-white'
              }`}
            />
          </div>
        )}

        {/* Right-edge resize handle for converting/resizing text frame width */}
        {!isOnPath && (
          <button
            type="button"
            title="Drag to resize frame width (converts to Area Type)"
            aria-label="Resize text box width"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setResizingWidth({ startX: e.clientX, origWidth: Math.max(80, obj.width) });
            }}
            className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-6 rounded-sm bg-white border border-sky-500 shadow cursor-ew-resize hover:bg-sky-100 transition-colors"
          />
        )}

        {/* Bottom-edge resize handle (double-click to auto-fit Area Type height!) */}
        {!isOnPath && isArea && (
          <button
            type="button"
            title="Drag to resize height · Double-click to auto-fit text"
            aria-label="Resize text box height"
            onDoubleClick={(e) => {
              e.stopPropagation();
              handleAutoFit();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setResizingHeight({ startY: e.clientY, origHeight: Math.max(32, obj.height) });
            }}
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-2.5 w-7 rounded-sm bg-white border border-sky-500 shadow cursor-ns-resize hover:bg-sky-100 transition-colors"
          />
        )}

        {/* Red Overset Text Indicator [+] when Area Type overflows frame height */}
        {isArea && overflowInfo.isOverset && (
          <button
            type="button"
            onClick={handleAutoFit}
            title="Overset text! Click to auto-fit frame height"
            aria-label="Overset text — click to auto-fit"
            className="pointer-events-auto absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-sm bg-rose-600 hover:bg-rose-500 border border-white text-white text-[12px] font-bold leading-none flex items-center justify-center shadow-lg transition-transform hover:scale-110"
          >
            +
          </button>
        )}

        {/* Subtle shortcut feedback toast right next to frame */}
        {shortcutHint && (
          <div className="pointer-events-none absolute -bottom-7 left-0 px-2 py-0.5 rounded bg-slate-900/92 text-sky-200 text-[10px] font-mono-tabular shadow whitespace-nowrap">
            {shortcutHint}
          </div>
        )}

        {/* Corner anchor indicators */}
        {!isOnPath && (
          <>
            <span className="pointer-events-none absolute -top-1 -left-1 w-2 h-2 bg-white border border-sky-500 rounded-[1px]" />
            <span className="pointer-events-none absolute -top-1 -right-1 w-2 h-2 bg-white border border-sky-500 rounded-[1px]" />
            <span className="pointer-events-none absolute -bottom-1 -left-1 w-2 h-2 bg-white border border-sky-500 rounded-[1px]" />
            {!overflowInfo.isOverset && (
              <span className="pointer-events-none absolute -bottom-1 -right-1 w-2 h-2 bg-white border border-sky-500 rounded-[1px]" />
            )}
          </>
        )}
      </div>

      {/* Floating Contextual Typography Controls Toolbar */}
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Text formatting controls"
        className="pointer-events-auto absolute flex items-center gap-1 flex-nowrap overflow-x-auto max-w-[calc(100vw-16px)] px-2 py-1.5 rounded-lg bg-[var(--vm-bg-panel)]/98 border border-[var(--vm-border)] shadow-2xl backdrop-blur-md text-[var(--vm-text-primary)] transition-[transform,opacity] duration-150 ease-out"
        style={{
          left: toolbarPos.left,
          top: toolbarPos.top,
        }}
      >
        {/* Font Family */}
        <select
          aria-label="Font family"
          title="Font family"
          value={obj.fontFamily ?? 'Plus Jakarta Sans'}
          onChange={(e) => {
            const nextFont = e.target.value;
            applyUpdate((draft) => {
              draft.fontFamily = nextFont;
            }, 'Change Font', true);
          }}
          className="h-7 px-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] max-w-[128px] shrink-0 focus:outline-none focus:border-sky-500"
        >
          {AVAILABLE_FONTS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        {/* Font Weight */}
        <select
          aria-label="Font weight"
          title="Font weight"
          value={
            FONT_WEIGHT_OPTIONS.reduce((best, opt) =>
              Math.abs(opt.value - weightNum) < Math.abs(best.value - weightNum) ? opt : best
            ).value
          }
          onChange={(e) => {
            const w = Number(e.target.value) || 400;
            applyUpdate((draft) => {
              draft.fontWeight = w;
              if (draft.fontVariationAxes) draft.fontVariationAxes.wght = w;
            }, 'Font Weight', true);
          }}
          className="h-7 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] max-w-[82px] shrink-0 focus:outline-none focus:border-sky-500"
        >
          {FONT_WEIGHT_OPTIONS.map((w) => (
            <option key={w.value} value={w.value}>
              {w.label}
            </option>
          ))}
        </select>

        {/* Font Size Stepper */}
        <div className="flex items-center rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] shrink-0 h-7">
          <button
            type="button"
            title="Decrease font size (Ctrl+Shift+<)"
            aria-label="Decrease font size"
            onClick={() =>
              applyUpdate((draft) => {
                draft.fontSize = Math.max(6, Math.round((draft.fontSize ?? 24) - (fontSize > 36 ? 4 : 2)));
              }, 'Font Size', true)
            }
            className="px-1.5 h-full hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
          >
            <Minus className="w-3 h-3" />
          </button>
          <input
            type="number"
            aria-label="Font size"
            title="Font size (Shift+Arrow for 10px steps)"
            min={6}
            max={400}
            value={Math.round(fontSize)}
            onChange={(e) => {
              const v = Math.max(6, Math.min(400, Number(e.target.value) || 24));
              applyUpdate((draft) => {
                draft.fontSize = v;
              }, 'Font Size', true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.stopPropagation();
                e.preventDefault();
                const step = e.shiftKey ? 10 : 1;
                const v = Math.max(6, Math.min(400, Math.round(fontSize + (e.key === 'ArrowUp' ? step : -step))));
                applyUpdate((draft) => {
                  draft.fontSize = v;
                }, 'Font Size', true);
              }
            }}
            className="w-10 h-full bg-transparent text-center text-[11px] font-mono-tabular focus:outline-none"
          />
          <button
            type="button"
            title="Increase font size (Ctrl+Shift+>)"
            aria-label="Increase font size"
            onClick={() =>
              applyUpdate((draft) => {
                draft.fontSize = Math.min(400, Math.round((draft.fontSize ?? 24) + (fontSize >= 36 ? 4 : 2)));
              }, 'Font Size', true)
            }
            className="px-1.5 h-full hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* Text Fill Color */}
        <label
          title="Text fill color"
          className="relative w-7 h-7 rounded border border-[var(--vm-border)] overflow-hidden shrink-0 cursor-pointer"
          style={{ backgroundColor: textColor }}
        >
          <input
            type="color"
            aria-label="Text color"
            value={textColor.startsWith('#') && textColor.length === 7 ? textColor : '#0F172A'}
            onChange={(e) => {
              const col = e.target.value;
              applyUpdate((draft) => {
                draft.fill = { ...draft.fill, type: 'solid', color: col };
              }, 'Text Color', true);
            }}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
          />
        </label>

        <span className="h-4 w-px bg-[var(--vm-border-subtle)] mx-0.5 shrink-0" />

        {/* Bold / Italic / Underline / Case */}
        <button
          type="button"
          title="Bold (Ctrl+B)"
          aria-label="Toggle bold"
          aria-pressed={isBold}
          onClick={() =>
            applyUpdate((draft) => {
              draft.fontWeight = Number(draft.fontWeight ?? 400) >= 700 ? 400 : 700;
              if (draft.fontVariationAxes) draft.fontVariationAxes.wght = Number(draft.fontWeight);
            }, 'Toggle Bold', true)
          }
          className={`p-1.5 rounded shrink-0 transition-colors ${
            isBold ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
          }`}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Italic (Ctrl+I)"
          aria-label="Toggle italic"
          aria-pressed={isItalic}
          onClick={() =>
            applyUpdate((draft) => {
              draft.fontStyle = draft.fontStyle === 'italic' ? 'normal' : 'italic';
            }, 'Toggle Italic', true)
          }
          className={`p-1.5 rounded shrink-0 transition-colors ${
            isItalic ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
          }`}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Underline (Ctrl+U)"
          aria-label="Toggle underline"
          aria-pressed={isUnderline}
          onClick={() =>
            applyUpdate((draft) => {
              draft.textDecoration = draft.textDecoration === 'underline' ? 'none' : 'underline';
            }, 'Toggle Underline')
          }
          className={`p-1.5 rounded shrink-0 transition-colors ${
            isUnderline ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
          }`}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Cycle Case (UPPER / lower / Title)"
          aria-label="Cycle text case"
          onClick={() =>
            onUpdate((draft) => {
              draft.text = cycleTextCase(draft.text ?? '');
            }, 'Change Text Case')
          }
          className="px-1.5 h-7 rounded hover:bg-[var(--vm-bg-elevated)] text-[11px] font-semibold text-[var(--vm-text-secondary)] whitespace-nowrap shrink-0"
        >
          Aa
        </button>

        <span className="h-4 w-px bg-[var(--vm-border-subtle)] mx-0.5 shrink-0" />

        {/* Alignment */}
        {(
          [
            ['left', AlignLeft, 'Align Left (Ctrl+Shift+L)'],
            ['center', AlignCenter, 'Align Center (Ctrl+Shift+C)'],
            ['right', AlignRight, 'Align Right (Ctrl+Shift+R)'],
            ['justify', AlignJustify, 'Justify (Ctrl+Shift+J)'],
          ] as const
        ).map(([alignKey, Icon, label]) => (
          <button
            key={alignKey}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={textAlign === alignKey}
            onClick={() =>
              applyUpdate((draft) => {
                draft.textAlign = alignKey;
              }, label, true)
            }
            className={`p-1.5 rounded shrink-0 transition-colors ${
              textAlign === alignKey
                ? 'bg-sky-500/25 text-sky-300'
                : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}

        {/* Quick Mode Switch (Illustrator Point ↔ Area + Vertical) */}
        {!isOnPath && (
          <>
            <span className="h-4 w-px bg-[var(--vm-border-subtle)] mx-0.5 shrink-0" />
            <button
              type="button"
              title={
                isArea
                  ? 'Area Type (reflows text) — click to convert to Point Type'
                  : 'Point Type (scales font) — click to convert to Area Type'
              }
              aria-label={isArea ? 'Switch to Point Type' : 'Switch to Area Type Box'}
              onClick={handleTogglePointArea}
              className={`px-1.5 h-7 rounded text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isArea ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full border-2 border-current ${isArea ? 'bg-current' : 'bg-transparent'}`}
              />
              <span>{isArea ? 'Area' : 'Point'}</span>
            </button>
            <button
              type="button"
              title="Toggle Vertical Text"
              aria-label="Toggle Vertical Text"
              aria-pressed={isVertical}
              onClick={() =>
                onUpdate((draft) => {
                  draft.verticalText = !draft.verticalText;
                }, 'Toggle Vertical Text')
              }
              className={`p-1.5 rounded shrink-0 transition-colors ${
                isVertical ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
              }`}
            >
              <MoveVertical className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {/* Type on Path controls */}
        {isOnPath && (
          <>
            <label className="flex items-center gap-1 pl-1 text-[10px] text-[var(--vm-text-secondary)] shrink-0">
              <span>Offset</span>
              <input
                type="range"
                min={0}
                max={85}
                value={obj.textPathStartOffset ?? 5}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onUpdate((draft) => {
                    draft.textPathStartOffset = v;
                  }, 'Path Offset');
                }}
                className="w-16"
              />
            </label>
            <button
              type="button"
              title="Center text along path"
              onClick={() =>
                onUpdate((draft) => {
                  draft.textPathStartOffset = 35;
                }, 'Center on Path')
              }
              className="px-1.5 h-7 rounded text-[10px] border border-[var(--vm-border)] hover:border-sky-500 whitespace-nowrap shrink-0"
            >
              Center
            </button>
          </>
        )}

        {/* More Character & Paragraph Popover Trigger */}
        <button
          type="button"
          title="Character, Paragraph & Area Type options"
          aria-label="More text options"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
          className={`px-1.5 h-7 rounded inline-flex items-center gap-1 text-[11px] shrink-0 transition-colors ${
            moreOpen ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-[var(--vm-border-subtle)] mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={onDone}
          title="Finish editing (Esc or Ctrl+Enter)"
          className="px-2.5 h-7 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Done</span>
        </button>
      </div>

      {/* Expandable Adobe Illustrator Character / Paragraph / Area Type Popover */}
      {moreOpen && (
        <div
          className="pointer-events-auto absolute w-72 max-h-[min(440px,calc(100vh-80px))] overflow-y-auto p-3 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl space-y-3 text-xs text-[var(--vm-text-primary)]"
          style={{
            left: Math.max(8, Math.min(toolbarPos.left + 140, viewportSize.width - 296)),
            top:
              toolbarPos.top + 48 + 300 > viewportSize.height
                ? Math.max(8, toolbarPos.top - 320)
                : toolbarPos.top + 48,
          }}
        >
          {/* Spacing: Leading, Tracking, Baseline Shift, Opacity */}
          <div className="space-y-2">
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                <span>Leading (Line Height)</span>
                <span className="font-mono-tabular">{lineHeight.toFixed(2)}× · Alt+↑/↓</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={3}
                step={0.05}
                value={lineHeight}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  applyUpdate((draft) => {
                    draft.lineHeight = v;
                  }, 'Line Height', true);
                }}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                <span>Tracking (Letter Space)</span>
                <span className="font-mono-tabular">{letterSpacing}px · Alt+←/→</span>
              </div>
              <input
                type="range"
                min={-6}
                max={40}
                step={0.5}
                value={letterSpacing}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  applyUpdate((draft) => {
                    draft.letterSpacing = v;
                  }, 'Letter Spacing', true);
                }}
                className="w-full"
              />
            </label>

            {!isOnPath && (
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                  <span>Baseline Shift</span>
                  <span className="font-mono-tabular">{baselineShift}px</span>
                </div>
                <input
                  type="range"
                  min={-24}
                  max={24}
                  step={1}
                  value={baselineShift}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdate((draft) => {
                      draft.baselineShift = v;
                    }, 'Baseline Shift');
                  }}
                  className="w-full"
                />
              </label>
            )}

            <div className="pt-1 border-t border-[var(--vm-border)]/70 space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                <span>Variable Font Axes</span>
                <span className="font-mono-tabular normal-case">
                  wght {Math.round(Number(obj.fontVariationAxes?.wght ?? weightNum))}
                </span>
              </div>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                  <span>Weight (wght)</span>
                  <span className="font-mono-tabular">{Math.round(Number(obj.fontVariationAxes?.wght ?? weightNum))}</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={900}
                  step={10}
                  value={Math.round(Number(obj.fontVariationAxes?.wght ?? weightNum))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    applyUpdate((draft) => {
                      draft.fontWeight = v;
                      draft.fontVariationAxes = { ...(draft.fontVariationAxes ?? {}), wght: v };
                    }, 'Variable Weight', true);
                  }}
                  className="w-full"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                  <span>Width (wdth)</span>
                  <span className="font-mono-tabular">{Math.round(Number(obj.fontVariationAxes?.wdth ?? 100))}%</span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={125}
                  step={1}
                  value={Math.round(Number(obj.fontVariationAxes?.wdth ?? 100))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    applyUpdate((draft) => {
                      draft.fontVariationAxes = { ...(draft.fontVariationAxes ?? {}), wdth: v };
                    }, 'Variable Width', true);
                  }}
                  className="w-full"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                  <span>Optical Size (opsz)</span>
                  <span className="font-mono-tabular">{Math.round(Number(obj.fontVariationAxes?.opsz ?? 14))}</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={144}
                  step={1}
                  value={Math.round(Number(obj.fontVariationAxes?.opsz ?? 14))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    applyUpdate((draft) => {
                      draft.fontVariationAxes = { ...(draft.fontVariationAxes ?? {}), opsz: v };
                    }, 'Variable Optical Size', true);
                  }}
                  className="w-full"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--vm-text-muted)]">
                <span>Opacity</span>
                <span className="font-mono-tabular">{Math.round((obj.opacity ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={obj.opacity ?? 1}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onUpdate((draft) => {
                    draft.opacity = v;
                  }, 'Text Opacity');
                }}
                className="w-full"
              />
            </label>
          </div>

          {/* Text Outline Stroke (display typography) */}
          <div className="pt-2 border-t border-[var(--vm-border-subtle)] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--vm-text-muted)]">Outline Stroke</span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="Text outline stroke color"
                value={obj.stroke.color && obj.stroke.color.startsWith('#') ? obj.stroke.color : '#0EA5E9'}
                onChange={(e) => {
                  const col = e.target.value;
                  onUpdate((draft) => {
                    draft.stroke = {
                      ...draft.stroke,
                      color: col,
                      width: draft.stroke.width > 0 ? draft.stroke.width : 1.5,
                    };
                  }, 'Text Stroke Color');
                }}
                className="w-6 h-6 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
              />
              <input
                type="number"
                aria-label="Text outline stroke width"
                min={0}
                max={12}
                step={0.5}
                value={obj.stroke.width ?? 0}
                onChange={(e) => {
                  const w = Math.max(0, Math.min(12, Number(e.target.value) || 0));
                  onUpdate((draft) => {
                    draft.stroke = { ...draft.stroke, width: w };
                  }, 'Text Stroke Width');
                }}
                className="w-12 h-6 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-center text-[11px] font-mono-tabular"
              />
            </div>
          </div>

          {/* Case & Small Caps */}
          <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--vm-text-muted)]">Change Case</span>
              <button
                type="button"
                onClick={() =>
                  onUpdate((draft) => {
                    draft.openTypeFeatures = {
                      ...draft.openTypeFeatures,
                      smallCaps: !draft.openTypeFeatures?.smallCaps,
                    };
                  }, 'Toggle Small Caps')
                }
                className={`px-1.5 py-0.5 rounded border text-[10px] ${
                  isSmallCaps
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                Small Caps
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1 text-[10px]">
              {(
                [
                  ['upper', 'AA'],
                  ['lower', 'aa'],
                  ['title', 'Aa'],
                  ['sentence', 'A.'],
                ] as const
              ).map(([mode, lbl]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    onUpdate((draft) => {
                      draft.text = applyTextCase(draft.text ?? '', mode);
                    }, `Case: ${mode}`)
                  }
                  className="py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500 font-medium"
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* List Style */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--vm-border-subtle)]">
            <span className="text-[11px] text-[var(--vm-text-muted)]">List Style</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdate((draft) => {
                    draft.listStyle = draft.listStyle === 'bullet' ? 'none' : 'bullet';
                  }, 'Bullet List')
                }
                className={`p-1 rounded border ${
                  obj.listStyle === 'bullet'
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
                title="Bullet List"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdate((draft) => {
                    draft.listStyle = draft.listStyle === 'numbered' ? 'none' : 'numbered';
                  }, 'Numbered List')
                }
                className={`p-1 rounded border ${
                  obj.listStyle === 'numbered'
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
                title="Numbered List"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Area Type Frame Options: Columns, Inset, Vertical Align, Auto-Fit */}
          {isArea && (
            <div className="space-y-2 pt-2 border-t border-[var(--vm-border-subtle)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Columns</span>
                <div className="flex items-center gap-1 text-[10px]">
                  {[1, 2, 3, 4].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        onUpdate((draft) => {
                          draft.textColumns = c;
                        }, `${c} Columns`)
                      }
                      className={`w-6 h-6 rounded border font-mono-tabular ${
                        textColumns === c
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Padding Inset</span>
                <input
                  type="number"
                  aria-label="Text frame padding inset"
                  min={0}
                  max={80}
                  value={obj.textInset ?? 0}
                  onChange={(e) => {
                    const v = Math.max(0, Math.min(80, Number(e.target.value) || 0));
                    onUpdate((draft) => {
                      draft.textInset = v;
                    }, 'Text Inset');
                  }}
                  className="w-14 h-6 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-center text-[11px] font-mono-tabular"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Vertical Align</span>
                <div className="flex items-center gap-1 text-[10px]">
                  {(['top', 'middle', 'bottom'] as const).map((va) => (
                    <button
                      key={va}
                      type="button"
                      onClick={() =>
                        onUpdate((draft) => {
                          draft.textVerticalAlign = va;
                        }, 'Vertical Align')
                      }
                      className={`px-2 py-0.5 rounded border capitalize ${
                        (obj.textVerticalAlign ?? 'top') === va
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)]'
                      }`}
                    >
                      {va === 'middle' ? 'Mid' : va}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAutoFit}
                className="w-full py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500 text-[11px]"
              >
                Auto-Fit Box Height{overflowInfo.isOverset ? ' (Overset)' : ''}
              </button>
            </div>
          )}

          {/* Quick Placeholder Sample Text Insert */}
          <div className="pt-2 border-t border-[var(--vm-border-subtle)] flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdate((draft) => {
                  draft.text = getSampleText('lorem');
                }, 'Fill Lorem Ipsum')
              }
              className="flex-1 py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500 text-[10px]"
            >
              Fill Lorem
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate((draft) => {
                  draft.text = getSampleText('bangla');
                  draft.fontFamily = 'Noto Sans Bengali';
                }, 'Fill Bangla Sample')
              }
              className="flex-1 py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500 text-[10px]"
            >
              Fill বাংলা
            </button>
          </div>

          {/* Actions: Create Outlines, Duplicate, Delete */}
          <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
            {onConvertToOutlines && (
              <button
                type="button"
                onClick={() => {
                  onDone();
                  onConvertToOutlines();
                }}
                title="Convert text to vector paths (Ctrl+Shift+O)"
                className="flex-1 py-1.5 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500 text-[11px] font-medium whitespace-nowrap"
              >
                Create Outlines
              </button>
            )}
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate text"
              className="p-1.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="Delete text"
              className="p-1.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-rose-400 hover:bg-rose-500/20"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
