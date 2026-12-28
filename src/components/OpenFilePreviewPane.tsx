import React from 'react';
import { File, FileCode, FileImage, FileText, Folder, FolderOpen } from 'lucide-react';
import { ProjectFileMeta, classifyFileType } from '../storage/openFilePreview';

export interface PreviewState {
  loading: boolean;
  mode: 'none' | 'folder' | 'project-thumb' | 'svg' | 'raster' | 'pdf' | 'text' | 'metadata';
  title: string;
  subtitle: string;
  imageUrl?: string;
  pdfUrl?: string;
  textSnippet?: string;
  projectMeta?: ProjectFileMeta | null;
  dimensions?: { width: number; height: number } | null;
  sizeLabel?: string;
  modifiedLabel?: string;
  badge?: string;
  extraCount?: string;
}

export function renderFileGlyph(ext: string, isFolder: boolean, sizeClass = 'w-4 h-4') {
  if (isFolder) return <Folder className={`${sizeClass} text-amber-400 shrink-0`} />;
  const cat = classifyFileType(ext);
  if (cat === 'project') {
    return <img src="./icons/icon-64.png" alt="" className={`${sizeClass} object-contain shrink-0`} draggable={false} />;
  }
  if (cat === 'svg') return <FileCode className={`${sizeClass} text-sky-400 shrink-0`} />;
  if (cat === 'raster') return <FileImage className={`${sizeClass} text-emerald-400 shrink-0`} />;
  if (cat === 'pdf') return <FileText className={`${sizeClass} text-rose-400 shrink-0`} />;
  if (cat === 'vector') return <FileCode className={`${sizeClass} text-violet-400 shrink-0`} />;
  if (cat === 'text') return <FileText className={`${sizeClass} text-amber-300 shrink-0`} />;
  return <File className={`${sizeClass} text-[var(--vm-text-muted)] shrink-0`} />;
}

interface OpenFilePreviewPaneProps {
  preview: PreviewState;
  fallbackExt: string;
  onImageDimensions: (title: string, width: number, height: number) => void;
}

export const OpenFilePreviewPane: React.FC<OpenFilePreviewPaneProps> = ({
  preview,
  fallbackExt,
  onImageDimensions,
}) => {
  return (
    <aside
      aria-label="File preview pane"
      className="w-64 shrink-0 border-l border-[var(--vm-border)] bg-[var(--vm-bg-app)]/45 p-3 hidden sm:flex flex-col gap-3 overflow-y-auto"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
          Preview
        </span>
        {preview.badge && (
          <span className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[9.5px] font-mono text-[var(--vm-text-secondary)]">
            {preview.badge}
          </span>
        )}
      </div>

      <div className="rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] overflow-hidden min-h-[156px] flex items-center justify-center">
        {preview.loading ? (
          <div className="text-[11px] text-[var(--vm-text-muted)]">Loading preview...</div>
        ) : (preview.mode === 'project-thumb' || preview.mode === 'svg' || preview.mode === 'raster') &&
          preview.imageUrl ? (
          <div className="w-full h-44 bg-[repeating-conic-gradient(rgba(148,163,184,0.16)_0%_25%,transparent_0%_50%)] bg-[length:14px_14px] flex items-center justify-center p-2">
            <img
              src={preview.imageUrl}
              alt={preview.title}
              onLoad={(e) => {
                if (preview.mode === 'raster' || preview.mode === 'svg') {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    onImageDimensions(preview.title, img.naturalWidth, img.naturalHeight);
                  }
                }
              }}
              className="max-w-full max-h-full object-contain rounded-sm"
            />
          </div>
        ) : preview.mode === 'pdf' && preview.pdfUrl ? (
          <object data={preview.pdfUrl} type="application/pdf" className="w-full h-44">
            <div className="h-44 flex flex-col items-center justify-center gap-1.5 text-[var(--vm-text-muted)] text-[11px]">
              <FileText className="w-8 h-8 text-rose-400" />
              <span>PDF ready to open</span>
            </div>
          </object>
        ) : preview.mode === 'text' && preview.textSnippet ? (
          <pre className="w-full max-h-44 overflow-auto p-2 text-[9.5px] leading-relaxed font-mono text-[var(--vm-text-secondary)] whitespace-pre-wrap break-all">
            {preview.textSnippet}
          </pre>
        ) : preview.mode === 'folder' ? (
          <div className="py-8 flex flex-col items-center gap-1.5 text-[var(--vm-text-muted)]">
            <FolderOpen className="w-10 h-10 text-amber-400" />
            {preview.extraCount && <span className="text-[11px]">{preview.extraCount}</span>}
          </div>
        ) : preview.mode === 'none' ? (
          <div className="py-8 px-3 text-center text-[11px] text-[var(--vm-text-muted)]">
            Select any file or drag files here to preview.
          </div>
        ) : (
          <div className="py-8 flex flex-col items-center gap-2 text-[var(--vm-text-muted)]">
            {renderFileGlyph(fallbackExt, false, 'w-10 h-10')}
            <span className="text-[10.5px]">No visual preview available</span>
          </div>
        )}
      </div>

      <div className="space-y-2 text-[11px]">
        <div>
          <div className="font-semibold text-[var(--vm-text-primary)] break-words">{preview.title}</div>
          <div className="text-[10.5px] text-[var(--vm-text-muted)]">{preview.subtitle}</div>
        </div>
        {preview.mode !== 'none' && (
          <dl className="space-y-1 pt-2 border-t border-[var(--vm-border)]/70">
            {preview.dimensions && preview.dimensions.width > 0 && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)]">Dimensions</dt>
                <dd className="font-mono text-[var(--vm-text-secondary)]">
                  {preview.dimensions.width} × {preview.dimensions.height} px
                </dd>
              </div>
            )}
            {preview.projectMeta && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)]">Contents</dt>
                <dd className="font-mono text-[var(--vm-text-secondary)]">
                  {preview.projectMeta.artboardCount} ab · {preview.projectMeta.objectCount} obj
                </dd>
              </div>
            )}
            {preview.sizeLabel && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)]">Size</dt>
                <dd className="font-mono text-[var(--vm-text-secondary)]">{preview.sizeLabel}</dd>
              </div>
            )}
            {preview.modifiedLabel && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)]">Modified</dt>
                <dd className="font-mono text-[var(--vm-text-secondary)] text-right">
                  {preview.modifiedLabel}
                </dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </aside>
  );
};
