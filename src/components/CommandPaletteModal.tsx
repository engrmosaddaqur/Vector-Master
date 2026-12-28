import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Command,
  CornerDownLeft,
  FolderOpen,
  LayoutPanelLeft,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { FLATTENED_MENU_COMMANDS_LIST, MenuCommandEntry } from './commandPaletteSource';
import { ALL_TOOLS } from '../tools/toolDefinitions';
import { PanelId, ProjectSummary, ToolId } from '../engine/types';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { buildShortcutBadgeMap } from '../app/shortcutLabels';

export interface CommandPaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  kind: 'command' | 'tool' | 'panel' | 'workspace' | 'recent';
  run: () => void;
}

const PANEL_CHOICES: Array<{ id: PanelId; label: string }> = [
  { id: 'layers', label: 'Layers Panel' },
  { id: 'properties', label: 'Properties Panel' },
  { id: 'appearance', label: 'Appearance Panel' },
  { id: 'color', label: 'Color Panel' },
  { id: 'swatches', label: 'Swatches Panel' },
  { id: 'gradient', label: 'Gradient Panel' },
  { id: 'stroke', label: 'Stroke Panel' },
  { id: 'align', label: 'Align Panel' },
  { id: 'pathfinder', label: 'Pathfinder Panel' },
  { id: 'transform', label: 'Transform Panel' },
  { id: 'artboards', label: 'Artboards Panel' },
  { id: 'character', label: 'Character & Typography Panel' },
  { id: 'brushes', label: 'Brushes Panel' },
  { id: 'symbols', label: 'Symbols Panel' },
  { id: 'graphic-styles', label: 'Graphic Styles Panel' },
  { id: 'transparency', label: 'Transparency Panel' },
  { id: 'history', label: 'History Panel' },
  { id: 'version-history', label: 'Version History Panel' },
  { id: 'navigator', label: 'Navigator Panel' },
  { id: 'assets', label: 'Assets Library Panel' },
  { id: 'export', label: 'Export Panel' },
  { id: 'actions', label: 'Actions Panel' },
  { id: 'doc-info', label: 'Document Info Panel' },
];

export interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onRunMenuAction: (actionId: string) => void;
  onSelectTool: (toolId: ToolId) => void;
  onFocusPanel: (panelId: PanelId) => void;
  onApplyPresetWorkspace: (preset: 'essentials' | 'illustration' | 'typography' | 'printing') => void;
  onOpenWindowManager: () => void;
  onOpenFileDialog: () => void;
  onToggleTheme: () => void;
  onOpenShortcutManager?: () => void;
  onOpenSoftProof?: () => void;
  onOpenDocumentHealth?: () => void;
  onOpenVersionHistory?: () => void;
  onOpenLiveRoom?: () => void;
  onOpenTemplateStudio?: () => void;
  onOpenTemplates?: () => void;
  onToggleHighContrast?: () => void;
  recentProjects: ProjectSummary[];
  onOpenRecentProject: (projectId: string, name: string) => void;
  onRecordHistory?: (label: string, category: string) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  onRunMenuAction,
  onSelectTool,
  onFocusPanel,
  onApplyPresetWorkspace,
  onOpenWindowManager,
  onOpenFileDialog,
  onToggleTheme,
  onOpenShortcutManager,
  onOpenSoftProof,
  onOpenDocumentHealth,
  onOpenVersionHistory,
  onOpenLiveRoom,
  onOpenTemplateStudio,
  onOpenTemplates,
  onToggleHighContrast,
  recentProjects,
  onOpenRecentProject,
  onRecordHistory,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [filterKind, setFilterKind] = useState<'all' | CommandPaletteAction['kind']>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    setFilterKind('all');
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const allItems = useMemo<CommandPaletteAction[]>(() => {
    const shortcutMap = open ? buildShortcutBadgeMap() : {};
    const quick: CommandPaletteAction[] = [
      {
        id: 'quick:open-dialog',
        label: 'Open File Browser',
        category: 'File',
        shortcut: shortcutMap['file.open'] ?? 'Ctrl+O',
        kind: 'command',
        run: onOpenFileDialog,
      },
      {
        id: 'quick:window-manager',
        label: 'Window, Monitor & Layout Manager',
        category: 'Workspace',
        kind: 'workspace',
        run: onOpenWindowManager,
      },
      {
        id: 'quick:theme-toggle',
        label: 'Toggle Dark / Light Theme',
        category: 'View',
        kind: 'command',
        run: onToggleTheme,
      },
      ...(onOpenShortcutManager
        ? [
            {
              id: 'quick:shortcut-manager',
              label: 'Keyboard Shortcut Manager (Rebind & Presets)',
              category: 'Edit',
              kind: 'command' as const,
              run: onOpenShortcutManager,
            },
          ]
        : []),
      ...(onOpenSoftProof
        ? [
            {
              id: 'quick:soft-proof',
              label: 'CMYK Soft-Proofing & Gamut Check',
              category: 'View',
              kind: 'command' as const,
              run: onOpenSoftProof,
            },
          ]
        : []),
      ...(onOpenDocumentHealth
        ? [
            {
              id: 'quick:document-health',
              label: 'Document Health Inspector & One-Click Fixes',
              category: 'File',
              kind: 'command' as const,
              run: onOpenDocumentHealth,
            },
          ]
        : []),
      ...(onOpenVersionHistory
        ? [
            {
              id: 'quick:version-history',
              label: 'Local Version History Snapshots',
              category: 'File',
              kind: 'command' as const,
              run: onOpenVersionHistory,
            },
          ]
        : []),
      ...(onOpenLiveRoom
        ? [
            {
              id: 'quick:live-collab',
              label: 'Live Collaboration Room',
              category: 'Workspace',
              kind: 'workspace' as const,
              run: onOpenLiveRoom,
            },
          ]
        : []),
      ...(onOpenTemplateStudio
        ? [
            {
              id: 'quick:template-studio',
              label: 'Template Studio — Fill & Merge',
              category: 'File',
              kind: 'command' as const,
              run: onOpenTemplateStudio,
            },
          ]
        : []),
      ...(onOpenTemplates
        ? [
            {
              id: 'quick:templates-gallery',
              label: 'New from Templates Gallery',
              category: 'File',
              kind: 'command' as const,
              run: onOpenTemplates,
            },
          ]
        : []),
      ...(onToggleHighContrast
        ? [
            {
              id: 'quick:high-contrast',
              label: 'Toggle High-Contrast Accessibility Mode',
              category: 'View',
              kind: 'command' as const,
              run: onToggleHighContrast,
            },
          ]
        : []),
      ...(['essentials', 'illustration', 'typography', 'printing'] as const).map((preset) => ({
        id: `ws:${preset}`,
        label: `Workspace Preset: ${preset[0].toUpperCase()}${preset.slice(1)}`,
        category: 'Workspace',
        kind: 'workspace' as const,
        run: () => onApplyPresetWorkspace(preset),
      })),
    ];

    const menuItems: CommandPaletteAction[] = FLATTENED_MENU_COMMANDS_LIST.map((cmd: MenuCommandEntry) => ({
      id: `menu:${cmd.id}`,
      label: cmd.pathLabel,
      category: cmd.menu,
      shortcut: shortcutMap[cmd.id] ?? cmd.shortcut,
      kind: 'command',
      run: () => onRunMenuAction(cmd.id),
    }));

    const toolItems: CommandPaletteAction[] = ALL_TOOLS.map((tool) => ({
      id: `tool:${tool.id}`,
      label: tool.name,
      category: `Tool · ${tool.description}`,
      shortcut: shortcutMap[`tool.${tool.id}`] ?? tool.shortcut,
      kind: 'tool',
      run: () => onSelectTool(tool.id),
    }));

    const panelItems: CommandPaletteAction[] = PANEL_CHOICES.map((p) => ({
      id: `panel:${p.id}`,
      label: p.label,
      category: 'Panel',
      kind: 'panel',
      run: () => onFocusPanel(p.id),
    }));

    const recentItems: CommandPaletteAction[] = recentProjects.slice(0, 8).map((p) => ({
      id: `recent:${p.id}`,
      label: p.name,
      category: 'Recent Project',
      kind: 'recent',
      run: () => onOpenRecentProject(p.id, p.name),
    }));

    return [...quick, ...recentItems, ...panelItems, ...toolItems, ...menuItems];
  }, [
    open,
    onApplyPresetWorkspace,
    onFocusPanel,
    onOpenFileDialog,
    onOpenRecentProject,
    onOpenWindowManager,
    onRunMenuAction,
    onSelectTool,
    onToggleTheme,
    onOpenShortcutManager,
    onOpenSoftProof,
    onOpenDocumentHealth,
    onOpenVersionHistory,
    onOpenLiveRoom,
    onOpenTemplateStudio,
    onOpenTemplates,
    onToggleHighContrast,
    recentProjects,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = filterKind === 'all' ? allItems : allItems.filter((i) => i.kind === filterKind);
    if (!q) return pool.slice(0, 28);
    return pool
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          i.id.toLowerCase().includes(q)
      )
      .slice(0, 32);
  }, [allItems, filterKind, query]);

  if (!open) return null;

  const runItem = (item: CommandPaletteAction) => {
    onClose();
    item.run();
    onRecordHistory?.(item.label, item.category);
  };

  const renderIcon = (kind: CommandPaletteAction['kind']) => {
    if (kind === 'tool') return <Wrench className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    if (kind === 'panel') return <LayoutPanelLeft className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    if (kind === 'workspace') return <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    if (kind === 'recent') return <FolderOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    return <Command className="w-3.5 h-3.5 text-[var(--vm-text-muted)] shrink-0" />;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-[150] flex items-start justify-center pt-[12vh] bg-black/55 backdrop-blur-[2px] p-3"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-[600px] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-2.5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (filtered.length > 0) setActiveIdx((i) => (i + 1) % filtered.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (filtered.length > 0) setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                e.preventDefault();
                runItem(filtered[activeIdx]);
              }
            }}
            placeholder="Type a command, tool, panel, or file name..."
            className="flex-1 bg-transparent text-sm outline-none text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)]"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="p-1 rounded text-[var(--vm-text-muted)] hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 py-1.5 border-b border-[var(--vm-border)]/70 flex items-center gap-1 overflow-x-auto no-scrollbar bg-[var(--vm-bg-app)]/60">
          {([
            ['all', 'All'],
            ['command', 'Commands'],
            ['tool', 'Tools'],
            ['panel', 'Panels'],
            ['workspace', 'Layouts'],
            ['recent', 'Recent'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFilterKind(id);
                setActiveIdx(0);
              }}
              className={`h-6 px-2.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                filterKind === id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="max-h-[52vh] overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[var(--vm-text-muted)]">
              No matching commands, tools, or panels.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => runItem(item)}
                className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-3 transition-colors ${
                  idx === activeIdx
                    ? 'bg-sky-500/20 text-[var(--vm-text-primary)]'
                    : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderIcon(item.kind)}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{item.label}</div>
                    <div className="text-[10px] text-[var(--vm-text-muted)] truncate">{item.category}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.shortcut && (
                    <span className="px-1.5 py-0.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-[10px] font-mono text-[var(--vm-text-muted)]">
                      {item.shortcut}
                    </span>
                  )}
                  {idx === activeIdx && <CornerDownLeft className="w-3.5 h-3.5 text-sky-400" />}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between text-[10.5px] text-[var(--vm-text-muted)]">
          <span>Use ↑ ↓ to navigate, Enter to run, Esc to close</span>
          <span className="font-mono">{filtered.length} shown</span>
        </div>
      </div>
    </div>
  );
};
