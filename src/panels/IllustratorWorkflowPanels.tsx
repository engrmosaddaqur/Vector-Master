import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  MessageSquare,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { saveLocalFileWithDialog } from '../storage/localFileSaver';
import { nextId } from '../engine/pathEngine';
import {
  ALLOWED_SVG_EVENTS,
  applyVariableDataSet,
  formatCommentsShareSummary,
  generateCssForSelection,
  parseVariablesCsv,
} from '../engine/studioPanelsEngine';
import { DocumentCheckpoint, ReviewCommentItem } from '../engine/types';
import { deleteDocumentCheckpoint, listDocumentCheckpoints, saveDocumentCheckpoint } from '../storage/projectStorage';
import { IllustratorPanelProps, copyTextSafe } from './IllustratorPanelTypes';

/* -------------------------------------------------------------------------- */
/* 5. Comments Panel                                                          */
/* -------------------------------------------------------------------------- */
export const CommentsPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  activeArtboard,
  selectedObjects,
  onCommitDoc,
  onStatus,
}) => {
  const [author, setAuthor] = useState('Reviewer');
  const [draft, setDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const comments = doc.comments ?? [];

  const addComment = () => {
    if (!draft.trim()) return;
    const item: ReviewCommentItem = {
      id: nextId('cmt'),
      author: author.trim() || 'Reviewer',
      text: draft.trim(),
      resolved: false,
      artboardId: activeArtboard.id,
      targetObjectId: selectedObjects[0]?.id,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    onCommitDoc((d) => {
      d.comments = [item, ...(d.comments ?? [])];
    }, 'Add Review Comment');
    setDraft('');
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold flex items-center gap-1">
          <MessageSquare className="w-3 h-3 text-sky-400" />
          Review ({comments.length})
        </span>
        <button
          type="button"
          onClick={() => copyTextSafe(formatCommentsShareSummary(comments, doc.name), onStatus, 'Copied review summary')}
          className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] flex items-center gap-1"
        >
          <Copy className="w-2.5 h-2.5" /> Share Summary
        </button>
      </div>

      <div className="space-y-1">
        <input
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Your name..."
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
        />
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={selectedObjects[0] ? `Comment on "${selectedObjects[0].name}"...` : 'Add a comment on this artboard...'}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          onClick={addComment}
          disabled={!draft.trim()}
          className="w-full py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
        >
          Post Comment
        </button>
      </div>

      <div className="space-y-1.5 max-h-60 overflow-y-auto">
        {comments.length === 0 ? (
          <div className="text-[11px] text-[var(--vm-text-muted)] text-center py-2">No review comments yet.</div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className={`p-2 rounded border space-y-1 ${c.resolved ? 'bg-[var(--vm-bg-app)] border-[var(--vm-border-subtle)] opacity-70' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-[10px]">{c.author}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onCommitDoc((d) => {
                        const target = d.comments?.find((x) => x.id === c.id);
                        if (target) target.resolved = !target.resolved;
                      }, 'Toggle Comment Resolved')
                    }
                    className={`px-1 py-0.5 rounded text-[9px] ${c.resolved ? 'bg-emerald-600/20 text-emerald-300' : 'bg-[var(--vm-bg-app)] text-[var(--vm-text-muted)]'}`}
                  >
                    {c.resolved ? 'Resolved' : 'Resolve'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCommitDoc((d) => {
                        d.comments = (d.comments ?? []).filter((x) => x.id !== c.id);
                      }, 'Delete Comment')
                    }
                    className="text-rose-400"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
              <div className="text-[11px]">{c.text}</div>
              {c.replies.map((r) => (
                <div key={r.id} className="pl-2 border-l border-sky-500/40 text-[10px] text-[var(--vm-text-secondary)]">
                  <span className="font-medium">{r.author}:</span> {r.text}
                </div>
              ))}
              <div className="flex gap-1 pt-0.5">
                <input
                  type="text"
                  value={replyDrafts[c.id] ?? ''}
                  onChange={(e) => setReplyDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                  placeholder="Reply..."
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const txt = (replyDrafts[c.id] ?? '').trim();
                    if (!txt) return;
                    onCommitDoc((d) => {
                      const target = d.comments?.find((x) => x.id === c.id);
                      if (target) {
                        target.replies.push({ id: nextId('rep'), author: author || 'Reviewer', text: txt, createdAt: new Date().toISOString() });
                      }
                    }, 'Reply to Comment');
                    setReplyDrafts((p) => ({ ...p, [c.id]: '' }));
                  }}
                  className="px-1.5 py-0.5 rounded bg-sky-600/20 text-sky-300 text-[9px]"
                >
                  Reply
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 6. CSS Properties Panel                                                    */
/* -------------------------------------------------------------------------- */
export const CssPropertiesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onStatus,
}) => {
  const [includeUnnamed, setIncludeUnnamed] = useState(true);
  const cssCode = useMemo(
    () => generateCssForSelection(selectedObjects, includeUnnamed, doc.gradients),
    [selectedObjects, includeUnnamed, doc.gradients]
  );

  const downloadCss = () => {
    const filename = `${doc.name.replace(/\s+/g, '-').toLowerCase()}.css`;
    void saveLocalFileWithDialog({
      suggestedName: filename,
      mimeType: 'text/css;charset=utf-8',
      extension: 'css',
      description: 'Cascading Style Sheet (*.css)',
      title: 'Save CSS File',
      content: cssCode,
      forceDialog: true,
      preserveLastPath: false,
      allowDirectDownloadFallback: true,
    }).then((res) => {
      if (res.canceled) onStatus?.('Save cancelled');
      else if (res.ok) onStatus?.(`Saved ${res.location || filename}`);
      else if (res.error) onStatus?.(res.error);
    });
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <label className="flex items-center justify-between text-[10px] text-[var(--vm-text-secondary)] cursor-pointer">
        <span>Generate CSS for Unnamed Objects</span>
        <input type="checkbox" checked={includeUnnamed} onChange={(e) => setIncludeUnnamed(e.target.checked)} />
      </label>

      <pre className="p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px] overflow-x-auto max-h-60 whitespace-pre">
        {cssCode}
      </pre>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => copyTextSafe(cssCode, onStatus, 'CSS copied to clipboard')}
          className="py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium flex items-center justify-center gap-1"
        >
          <Copy className="w-3 h-3" /> Copy CSS
        </button>
        <button
          type="button"
          onClick={downloadCss}
          className="py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] flex items-center justify-center gap-1"
        >
          <Download className="w-3 h-3" /> Export .css
        </button>
      </div>
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 16. SVG Interactivity Panel                                                */
/* -------------------------------------------------------------------------- */
export const SvgInteractivityPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [event, setEvent] = useState<(typeof ALLOWED_SVG_EVENTS)[number]>('onclick');
  const [handler, setHandler] = useState('');
  const obj = selectedObjects[0];
  const events = obj?.svgEvents ?? [];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {!obj ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          Select an object to attach interactive SVG DOM event handlers.
        </div>
      ) : (
        <>
          <select
            value={event}
            onChange={(e) => setEvent(e.target.value as typeof event)}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
          >
            {ALLOWED_SVG_EVENTS.map((ev) => (
              <option key={ev} value={ev}>{ev}</option>
            ))}
          </select>
          <input
            type="text"
            value={handler}
            onChange={(e) => setHandler(e.target.value)}
            placeholder="e.g. handleCardClick(evt)"
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
          />
          <button
            type="button"
            disabled={!handler.trim()}
            onClick={() => {
              onUpdateSelected(
                (item) => ({
                  svgEvents: [...(item.svgEvents ?? []), { id: nextId('ev'), event, handler: handler.trim() }],
                }),
                `Add SVG Event ${event}`
              );
              setHandler('');
              onStatus?.(`Attached ${event} handler`);
            }}
            className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
          >
            + Attach Event
          </button>

          <div className="space-y-1">
            {events.map((ev) => (
              <div key={ev.id} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2 text-[10px] font-mono-tabular">
                <span className="truncate">
                  <span className="text-sky-300">{ev.event}</span>=&quot;{ev.handler}&quot;
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSelected(
                      (item) => ({ svgEvents: (item.svgEvents ?? []).filter((x) => x.id !== ev.id) }),
                      'Remove SVG Event'
                    )
                  }
                  className="text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 24. Variables Panel (Dynamic Data-Driven Artwork + CSV Import)             */
/* -------------------------------------------------------------------------- */
export const VariablesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onStatus,
}) => {
  const [varName, setVarName] = useState('');
  const [varKind, setVarKind] = useState<'text' | 'visibility' | 'color'>('text');
  const [csvText, setCsvText] = useState('');
  const vars = doc.variables ?? [];
  const dataSets = doc.dataSets ?? [];
  const activeIdx = doc.activeDataSetIndex ?? 0;

  const stepDataSet = (delta: number) => {
    if (dataSets.length === 0) return;
    const nextIdx = (activeIdx + delta + dataSets.length) % dataSets.length;
    const ds = dataSets[nextIdx];
    onCommitDoc((d) => {
      d.activeDataSetIndex = nextIdx;
      applyVariableDataSet(d, ds);
    }, `Apply ${ds.name}`);
    onStatus?.(`Applied ${ds.name}`);
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="space-y-1">
        <div className="flex gap-1">
          <input
            type="text"
            value={varName}
            onChange={(e) => setVarName(e.target.value)}
            placeholder="Variable name (e.g. Title)"
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
          />
          <select
            value={varKind}
            onChange={(e) => setVarKind(e.target.value as typeof varKind)}
            className="px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
          >
            <option value="text">Text</option>
            <option value="visibility">Visible</option>
            <option value="color">Color</option>
          </select>
        </div>
        <button
          type="button"
          disabled={selectedObjects.length === 0 || !varName.trim()}
          onClick={() => {
            const obj = selectedObjects[0];
            if (!obj) return;
            onCommitDoc((d) => {
              d.variables = [...(d.variables ?? []), { id: nextId('var'), name: varName.trim(), kind: varKind, objectId: obj.id }];
            }, `Bind Variable ${varName.trim()}`);
            setVarName('');
          }}
          className="w-full py-1 rounded bg-sky-600 text-white text-[10px] font-medium disabled:opacity-40 flex items-center justify-center gap-1"
        >
          <Plus className="w-3 h-3" /> Bind to Selected Object
        </button>
      </div>

      {vars.length > 0 && (
        <div className="space-y-1 max-h-28 overflow-y-auto">
          {vars.map((v) => (
            <div key={v.id} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between text-[10px]">
              <span className="truncate font-mono-tabular">{v.name} <span className="text-[var(--vm-text-muted)]">({v.kind})</span></span>
              <button
                type="button"
                onClick={() =>
                  onCommitDoc((d) => {
                    d.variables = (d.variables ?? []).filter((x) => x.id !== v.id);
                  }, 'Remove Variable')
                }
                className="text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1 pt-2 border-t border-[var(--vm-border-subtle)]">
        <textarea
          rows={3}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={'Title,Color\n"Summer Sale","#EF4444"\n"New Drop","#0EA5E9"'}
          className="w-full p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px]"
        />
        <button
          type="button"
          disabled={!csvText.trim()}
          onClick={() => {
            const parsed = parseVariablesCsv(csvText, vars);
            if (parsed.dataSets.length === 0) {
              onStatus?.('CSV needs a header row and at least one data row');
              return;
            }
            onCommitDoc((d) => {
              d.dataSets = parsed.dataSets;
              d.activeDataSetIndex = 0;
              applyVariableDataSet(d, parsed.dataSets[0]);
            }, 'Import Variable Data Sets');
            onStatus?.(`Imported ${parsed.dataSets.length} data set(s)`);
          }}
          className="w-full py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] disabled:opacity-40"
        >
          Import CSV Data Sets
        </button>
      </div>

      {dataSets.length > 0 && (
        <div className="flex items-center justify-between gap-1 pt-1">
          <button type="button" onClick={() => stepDataSet(-1)} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]">
            ◀ Prev
          </button>
          <span className="text-[10px] font-mono-tabular">{dataSets[activeIdx]?.name ?? '—'} ({activeIdx + 1}/{dataSets.length})</span>
          <button type="button" onClick={() => stepDataSet(1)} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]">
            Next ▶
          </button>
        </div>
      )}
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 25. Version History Panel (Named Checkpoints + Restore + Pin)              */
/* -------------------------------------------------------------------------- */
export const VersionHistoryPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  onReplaceDoc,
  onStatus,
}) => {
  const [label, setLabel] = useState('');
  const [checkpoints, setCheckpoints] = useState<DocumentCheckpoint[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});

  const reload = async () => {
    try {
      const list = await listDocumentCheckpoints(doc.id);
      setCheckpoints(list);
    } catch {
      // IndexedDB unavailable in headless tests
    }
  };

  useEffect(() => {
    void reload();
  }, [doc.id]);

  const sorted = [...checkpoints].sort((a, b) => Number(Boolean(pinnedIds[b.id])) - Number(Boolean(pinnedIds[a.id])));

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Named version label..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          onClick={async () => {
            const nm = label.trim() || `Version ${checkpoints.length + 1}`;
            try {
              await saveDocumentCheckpoint(doc, nm);
              setLabel('');
              await reload();
              onStatus?.(`Saved version "${nm}"`);
            } catch {
              onStatus?.('Unable to save version checkpoint in this browser context.');
            }
          }}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
        >
          Save
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          No saved versions yet. Name a checkpoint above to snapshot your current artwork.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-72 overflow-y-auto">
          {sorted.map((cp) => {
            const pinned = Boolean(pinnedIds[cp.id]);
            return (
              <div key={cp.id} className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-medium text-[11px] truncate">{cp.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPinnedIds((p) => ({ ...p, [cp.id]: !pinned }))}
                      className={pinned ? 'text-amber-400' : 'text-[var(--vm-text-muted)]'}
                      title={pinned ? 'Unpin version' : 'Star / Pin version'}
                    >
                      <Star className="w-3 h-3" fill={pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteDocumentCheckpoint(cp.id);
                          await reload();
                        } catch {
                          onStatus?.('Unable to delete version checkpoint.');
                        }
                      }}
                      className="text-rose-400"
                      title="Delete Version"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono-tabular text-[var(--vm-text-muted)]">
                  <span>{cp.objectCount} obj · {new Date(cp.createdAt).toLocaleTimeString()}</span>
                  {onReplaceDoc && (
                    <button
                      type="button"
                      onClick={() => onReplaceDoc(structuredClone(cp.snapshot), `Restore "${cp.name}"`)}
                      className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300"
                    >
                      Restore
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

