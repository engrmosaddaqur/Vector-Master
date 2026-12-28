export interface OpenFileFilterDef {
  id: string;
  label: string;
  exts: string[] | null;
}

export const OPEN_FILE_FILTERS: OpenFileFilterDef[] = [
  { id: 'all', label: 'All Supported Files', exts: ['vmp', 'vm', 'vmpack', 'svg', 'pdf', 'ai', 'eps', 'dxf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'json'] },
  { id: 'project', label: 'Vector Master Projects (.vmp, .vm, .vmpack)', exts: ['vmp', 'vm', 'vmpack'] },
  { id: 'svg', label: 'SVG Graphics (.svg)', exts: ['svg'] },
  { id: 'vector', label: 'Vector & CAD (.svg, .pdf, .ai, .eps, .dxf)', exts: ['svg', 'pdf', 'ai', 'eps', 'dxf'] },
  { id: 'raster', label: 'Images (.png, .jpg, .webp, .gif, .bmp)', exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] },
  { id: 'json', label: 'Data & Presets (.json)', exts: ['json'] },
  { id: 'any', label: 'All Files (*.*)', exts: null },
];

export type FileCategory = 'project' | 'svg' | 'raster' | 'vector' | 'pdf' | 'text' | 'unknown';
export type PreviewSupport = 'project-thumb' | 'svg' | 'raster' | 'pdf' | 'text' | 'metadata';
export type BrowserSortField = 'name' | 'type' | 'modified' | 'size';
export type BrowserSortDirection = 'asc' | 'desc';

export interface SortableBrowserItem {
  id: string;
  name: string;
  isFolder: boolean;
  ext: string;
  modifiedMs: number;
  sizeValue: number;
}

export function getFileExtension(filename: string): string {
  const clean = filename.trim();
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) return '';
  return clean.slice(dot + 1).toLowerCase();
}

export function classifyFileType(extOrName: string): FileCategory {
  const ext = extOrName.includes('.') ? getFileExtension(extOrName) : extOrName.replace(/^\./, '').toLowerCase();
  if (['vmp', 'vm', 'vmpack'].includes(ext)) return 'project';
  if (ext === 'svg') return 'svg';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'].includes(ext)) return 'raster';
  if (ext === 'pdf') return 'pdf';
  if (['ai', 'eps', 'dxf'].includes(ext)) return 'vector';
  if (['json', 'txt', 'md', 'csv', 'xml'].includes(ext)) return 'text';
  return 'unknown';
}

export function getPreviewSupport(extOrName: string): PreviewSupport {
  const cat = classifyFileType(extOrName);
  switch (cat) {
    case 'project':
      return 'project-thumb';
    case 'svg':
      return 'svg';
    case 'raster':
      return 'raster';
    case 'pdf':
      return 'pdf';
    case 'text':
      return 'text';
    case 'vector': {
      const ext = extOrName.includes('.') ? getFileExtension(extOrName) : extOrName.replace(/^\./, '').toLowerCase();
      return ext === 'dxf' || ext === 'eps' ? 'text' : 'metadata';
    }
    default:
      return 'metadata';
  }
}

export function matchesFileFilter(filenameOrExt: string, filterId: string): boolean {
  const filter = OPEN_FILE_FILTERS.find((f) => f.id === filterId) ?? OPEN_FILE_FILTERS[0];
  if (!filter.exts) return true;
  const ext = filenameOrExt.includes('.')
    ? getFileExtension(filenameOrExt)
    : filenameOrExt.replace(/^\./, '').toLowerCase();
  return filter.exts.includes(ext);
}

export function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function sortBrowserEntries<T extends SortableBrowserItem>(
  items: readonly T[],
  field: BrowserSortField,
  direction: BrowserSortDirection
): T[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    let cmp = 0;
    if (field === 'name') {
      cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    } else if (field === 'type') {
      cmp = (a.ext || '').localeCompare(b.ext || '');
      if (cmp === 0) cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    } else if (field === 'modified') {
      cmp = a.modifiedMs - b.modifiedMs;
    } else if (field === 'size') {
      cmp = a.sizeValue - b.sizeValue;
    }
    return cmp * mult;
  });
}

/**
 * Strips scriptable content from SVG text before generating a preview data URI.
 * Always render preview SVGs via <img>, never raw HTML injection.
 */
export function sanitizePreviewSvg(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '$1=""');
}

export function svgTextToDataUrl(rawSvg: string): string {
  const safe = sanitizePreviewSvg(rawSvg);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
}

export function truncateTextPreview(rawText: string, maxChars = 1800): string {
  if (rawText.length <= maxChars) return rawText;
  return `${rawText.slice(0, maxChars)}\n… (truncated, ${rawText.length.toLocaleString()} chars total)`;
}

export interface ProjectFileMeta {
  name: string;
  width: number;
  height: number;
  artboardCount: number;
  objectCount: number;
}

export function extractProjectFileMeta(rawJson: string): ProjectFileMeta | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      name?: unknown;
      artboards?: Array<{ width?: unknown; height?: unknown }>;
      objects?: Record<string, unknown>;
    };
    if (!parsed || typeof parsed !== 'object') return null;
    const artboards = Array.isArray(parsed.artboards) ? parsed.artboards : [];
    const first = artboards[0];
    const width = typeof first?.width === 'number' && Number.isFinite(first.width) ? first.width : 0;
    const height = typeof first?.height === 'number' && Number.isFinite(first.height) ? first.height : 0;
    const objectCount = parsed.objects && typeof parsed.objects === 'object' ? Object.keys(parsed.objects).length : 0;
    if (artboards.length === 0 && objectCount === 0 && typeof parsed.name !== 'string') {
      return null;
    }
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Untitled Project',
      width,
      height,
      artboardCount: artboards.length,
      objectCount,
    };
  } catch {
    return null;
  }
}
