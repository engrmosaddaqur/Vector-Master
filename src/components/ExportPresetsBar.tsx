import React, { useRef } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import {
  BUILTIN_EXPORT_PRESETS,
  type SavedExportPreset,
} from '../storage/exportPresetsStore';

export interface ExportPresetsBarProps {
  customPresets: SavedExportPreset[];
  activePresetId: string | null;
  presetNameInput: string;
  onPresetNameChange: (val: string) => void;
  onApplyPreset: (preset: SavedExportPreset) => void;
  onSavePreset: () => void;
  onDeletePreset: (preset: SavedExportPreset) => void;
  onExportPresetsJson: () => void;
  onImportPresetsJson: (rawJson: string) => void;
}

export const ExportPresetsBar: React.FC<ExportPresetsBarProps> = ({
  customPresets,
  activePresetId,
  presetNameInput,
  onPresetNameChange,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onExportPresetsJson,
  onImportPresetsJson,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      aria-label="Export Presets"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-neutral-950/30 px-3 py-2 text-[10.5px]"
    >
      <div className="flex flex-wrap items-center gap-1 min-w-0">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 mr-1">
          Presets
        </span>
        {[...BUILTIN_EXPORT_PRESETS, ...customPresets].map((preset) => (
          <div
            key={preset.id}
            className={`inline-flex items-center rounded border text-[10px] transition-colors ${
              activePresetId === preset.id
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-white/10 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            <button
              type="button"
              onClick={() => onApplyPreset(preset)}
              className="px-1.5 py-0.5 font-medium"
              title={`Apply ${preset.name} (${preset.format.toUpperCase()})`}
            >
              {preset.name}
            </button>
            {!preset.builtin && (
              <button
                type="button"
                aria-label={`Delete preset ${preset.name}`}
                onClick={() => onDeletePreset(preset)}
                className="pr-1 pl-0.5 py-0.5 text-neutral-400 hover:text-rose-300"
                title={`Delete ${preset.name}`}
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1 shrink-0">
        <input
          type="text"
          aria-label="Export preset name"
          value={presetNameInput}
          onChange={(e) => onPresetNameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSavePreset();
            }
          }}
          placeholder="Preset name…"
          className="h-6 w-28 rounded border border-white/10 bg-neutral-900 px-1.5 text-[10px] text-neutral-100 outline-none focus:border-sky-400"
        />
        <button
          type="button"
          disabled={!presetNameInput.trim()}
          onClick={onSavePreset}
          className="h-6 rounded border border-sky-500/40 bg-sky-500/15 px-2 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
        >
          Save Preset
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          aria-label="Import export presets JSON file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                onImportPresetsJson(reader.result);
              }
            };
            reader.readAsText(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          title="Import custom export presets from JSON"
          aria-label="Import Presets JSON"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 h-6 rounded border border-white/15 bg-neutral-900 px-1.5 text-[10px] font-medium text-neutral-200 hover:bg-neutral-800"
        >
          <Upload className="h-3 w-3" />
          <span>Import</span>
        </button>
        <button
          type="button"
          disabled={customPresets.length === 0}
          title="Export custom presets to a JSON backup file"
          aria-label="Export Presets JSON"
          onClick={onExportPresetsJson}
          className="inline-flex items-center gap-1 h-6 rounded border border-white/15 bg-neutral-900 px-1.5 text-[10px] font-medium text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
        >
          <Download className="h-3 w-3" />
          <span>Export</span>
        </button>
      </div>
    </div>
  );
};
