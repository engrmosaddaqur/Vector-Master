import React, { useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import { BUILTIN_ACTIONS, executeActionMacroOnDoc } from '../engine/actionsEngine';
import { nextId } from '../engine/pathEngine';
import { BUILTIN_SCRIPTS } from '../engine/universalStudioEngine';
import type { VectorDocument } from '../engine/types';

export interface ActionsPanelProps {
  doc: VectorDocument;
  selectedIds: string[];
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onRunScript?: (code: string) => { logs: string[]; touchedCount: number; error?: string };
  onStatus?: (msg: string) => void;
  [extra: string]: unknown;
}

export const ActionsPanel: React.FC<ActionsPanelProps> = ({
  doc,
  selectedIds,
  onCommitDoc,
  onRunScript,
  onStatus,
}) => {
  const [newActionName, setNewActionName] = useState('');
  const [selectedCmd, setSelectedCmd] = useState('round-corners');
  const [scriptCode, setScriptCode] = useState(BUILTIN_SCRIPTS[0].code);
  const [scriptOutput, setScriptOutput] = useState<{ logs: string[]; touchedCount: number; error?: string } | null>(null);
  const actions = doc.actions && doc.actions.length > 0 ? doc.actions : BUILTIN_ACTIONS;

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={newActionName}
          onChange={(e) => setNewActionName(e.target.value)}
          placeholder="New macro name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        />
        <select
          value={selectedCmd}
          onChange={(e) => setSelectedCmd(e.target.value)}
          className="px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
        >
          <option value="round-corners">Round 12px</option>
          <option value="offset-path">Offset +10px</option>
          <option value="scale">Scale 125%</option>
          <option value="rotate">Rotate +45°</option>
          <option value="add-shadow">Add Shadow</option>
          <option value="center-artboard">Center</option>
        </select>
        <button
          type="button"
          onClick={() => {
            const name = newActionName.trim() || `Action ${actions.length + 1}`;
            onCommitDoc((d) => {
              if (!d.actions) d.actions = [...BUILTIN_ACTIONS];
              d.actions.unshift({
                id: nextId('act'),
                name,
                createdAt: new Date().toISOString(),
                steps: [{ id: nextId('step'), commandId: selectedCmd, label: selectedCmd, params: {} }],
              });
            }, `Create Action: ${name}`);
            setNewActionName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] shrink-0"
        >
          + Add
        </button>
      </div>

      <div className="space-y-1.5 max-h-48 overflow-y-auto">
        {actions.map((act) => (
          <div
            key={act.id}
            className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[11px] truncate">{act.name}</span>
              <button
                type="button"
                onClick={() => {
                  let count = 0;
                  onCommitDoc((d) => {
                    count = executeActionMacroOnDoc(d, act, selectedIds);
                  }, `Run Action: ${act.name}`);
                  onStatus?.(`Executed "${act.name}" on ${count} object(s)`);
                }}
                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] flex items-center gap-1 shrink-0"
              >
                <Play className="w-2.5 h-2.5" /> Play
              </button>
            </div>
            <div className="text-[10px] text-[var(--vm-text-muted)]">
              {act.steps.map((s) => s.label).join(' → ')}
            </div>
          </div>
        ))}
      </div>

      {/* JS Macro Scripting Sandbox */}
      {onRunScript && (
        <div className="pt-2.5 border-t border-[var(--vm-border)] space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 font-semibold text-[11px] text-sky-300">
              <Sparkles className="w-3 h-3" />
              <span>JS Script Sandbox</span>
            </span>
            <select
              value=""
              onChange={(e) => {
                const found = [...BUILTIN_SCRIPTS, ...(doc.scripts ?? [])].find((s) => s.id === e.target.value);
                if (found) setScriptCode(found.code);
              }}
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] max-w-[130px]"
            >
              <option value="" disabled>
                Load Preset...
              </option>
              {[...BUILTIN_SCRIPTS, ...(doc.scripts ?? [])].map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={5}
            value={scriptCode}
            onChange={(e) => setScriptCode(e.target.value)}
            placeholder="// selection, allObjects(), setFill(obj, hex), setStroke(obj, hex, w), translate, rotate, scale, log(...)"
            className="w-full p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px]"
          />
          <button
            type="button"
            onClick={() => {
              const res = onRunScript(scriptCode);
              setScriptOutput(res);
            }}
            className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium flex items-center justify-center gap-1"
          >
            <Play className="w-3 h-3" />
            <span>Run Script</span>
          </button>
          {scriptOutput && (
            <div className="p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] font-mono-tabular space-y-0.5">
              {scriptOutput.error ? (
                <div className="text-rose-400">Error: {scriptOutput.error}</div>
              ) : (
                <div className="text-emerald-400">Touched {scriptOutput.touchedCount} property change(s)</div>
              )}
              {scriptOutput.logs.map((line, i) => (
                <div key={i} className="text-[var(--vm-text-secondary)]">
                  › {line}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
