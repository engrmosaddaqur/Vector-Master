import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Grid,
  HardDrive,
  ImagePlus,
  Palette,
  Printer,
  QrCode,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  computeImpositionLayout,
  extractCsvSampleFromFields,
  generateBatchImposedSheetDoc,
  generateBatchMultiArtboardDoc,
  generateImpositionSheetDoc,
  IMPOSITION_SHEETS,
  ImpositionConfig,
  parseCsvText,
  suggestCsvColumnMap,
} from '../engine/batchImpositionEngine';
import { generateVectorQrObjects } from '../engine/qrEngine';
import {
  applyBrandKitToDoc,
  applyFieldUpdatesToDoc,
  applyPhotoToSlot,
  BrandKit,
  extractTemplateFields,
  extractTemplatePhotoSlots,
  insertNewPhotoObject,
  loadBrandKit,
  PhotoFitMode,
  PhotoMaskShape,
  saveBrandKit,
} from '../engine/templateFillEngine';
import { saveUserTemplateFromDoc } from '../engine/templateMetaStore';
import { VectorDocument } from '../engine/types';
import { renderDocumentThumbnailSvg } from '../export/svgThumbnails';
import {
  exportStudioBackupJson,
  importStudioBackupJson,
  listCustomFonts,
} from '../storage/projectStorage';
import { saveLocalFileWithDialog } from '../storage/localFileSaver';

export type TemplateStudioTab = 'fill' | 'brand' | 'merge' | 'impose' | 'backup';

interface TemplateStudioModalProps {
  isOpen: boolean;
  initialTab?: TemplateStudioTab;
  doc: VectorDocument;
  onClose: () => void;
  onUpdateDoc: (nextDoc: VectorDocument, label?: string) => void;
  onOpenDocumentInTab: (newDoc: VectorDocument, label?: string) => void;
}

const BUNDLED_OFFLINE_FONTS = [
  { file: 'NotoSans-Regular.ttf', aliases: 'Plus Jakarta Sans, DM Sans, Inter, Montserrat, Poppins' },
  { file: 'NotoSans-Bold.ttf', aliases: 'Bold Headings, Space Grotesk' },
  { file: 'NotoSansBengali-Regular.ttf', aliases: 'Noto Sans Bengali (Regular)' },
  { file: 'NotoSansBengali-Bold.ttf', aliases: 'Noto Sans Bengali (Bold)' },
  { file: 'DejaVuSerif.ttf', aliases: 'Playfair Display, Merriweather, Lora' },
  { file: 'JetBrainsMono-Regular.ttf', aliases: 'JetBrains Mono (Numbers, IDs, Codes)' },
];

function svgMarkupToDataUrl(svg: string): string {
  if (!svg) return '';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildBrandVCard(kit: BrandKit): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${(kit.personName || kit.companyName || 'Contact').trim()}`,
  ];
  if (kit.companyName?.trim()) lines.push(`ORG:${kit.companyName.trim()}`);
  if (kit.roleTitle?.trim()) lines.push(`TITLE:${kit.roleTitle.trim()}`);
  if (kit.phone?.trim()) lines.push(`TEL:${kit.phone.trim()}`);
  if (kit.email?.trim()) lines.push(`EMAIL:${kit.email.trim()}`);
  if (kit.website?.trim()) lines.push(`URL:${kit.website.trim()}`);
  if (kit.address?.trim()) lines.push(`ADR:;;${kit.address.trim()};;;;`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export const TemplateStudioModal: React.FC<TemplateStudioModalProps> = ({
  isOpen,
  initialTab = 'fill',
  doc,
  onClose,
  onUpdateDoc,
  onOpenDocumentInTab,
}) => {
  const [tab, setTab] = useState<TemplateStudioTab>(initialTab);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, isOpen, onClose);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fill & Replace state
  const [draftFields, setDraftFields] = useState<Record<string, string>>({});
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [photoSrcCache, setPhotoSrcCache] = useState<Record<string, string>>({});
  const [photoFit, setPhotoFit] = useState<PhotoFitMode>('cover');
  const [photoMask, setPhotoMask] = useState<PhotoMaskShape>('rect');
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoPanX, setPhotoPanX] = useState(0);
  const [photoPanY, setPhotoPanY] = useState(0);

  // Brand Kit state
  const [brandKit, setBrandKit] = useState<BrandKit>(() => loadBrandKit());
  const [applyBrandColors, setApplyBrandColors] = useState(true);
  const [applyBrandLogo, setApplyBrandLogo] = useState(true);

  // CSV Mail Merge state
  const [csvText, setCsvText] = useState('');
  const [fieldToColMap, setFieldToColMap] = useState<Record<string, string>>({});
  const [maxMergeRows, setMaxMergeRows] = useState(50);
  const [mergePreviewRowIdx, setMergePreviewRowIdx] = useState(0);

  // Print Sheet Imposition state
  const [impConfig, setImpConfig] = useState<ImpositionConfig>({
    sheetId: 'a4',
    orientation: 'portrait',
    margin: 24,
    gap: 10,
    cropMarks: true,
    duplexMirrorBack: true,
  });

  const backupInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const placePhotoInputRef = useRef<HTMLInputElement>(null);
  const slotPhotoInputRef = useRef<HTMLInputElement>(null);

  const textFields = useMemo(() => extractTemplateFields(doc), [doc]);
  const photoSlots = useMemo(() => extractTemplatePhotoSlots(doc), [doc]);
  const customFontsCount = useMemo(() => (isOpen ? listCustomFonts().length : 0), [isOpen]);

  const parsedCsv = useMemo(() => parseCsvText(csvText), [csvText]);

  const impLayout = useMemo(() => {
    const ab = doc.artboards[0];
    return computeImpositionLayout(ab?.width ?? 336, ab?.height ?? 192, impConfig);
  }, [doc.artboards, impConfig]);

  const liveFillPreviewUrl = useMemo(() => {
    if (!isOpen || tab !== 'fill') return '';
    try {
      const previewDoc = applyFieldUpdatesToDoc(doc, draftFields);
      return svgMarkupToDataUrl(renderDocumentThumbnailSvg(previewDoc));
    } catch {
      return '';
    }
  }, [isOpen, tab, doc, draftFields]);

  const safeMergePreviewIdx =
    parsedCsv.rows.length > 0 ? Math.max(0, Math.min(mergePreviewRowIdx, parsedCsv.rows.length - 1)) : 0;

  const liveMergePreviewUrl = useMemo(() => {
    if (!isOpen || tab !== 'merge' || parsedCsv.rows.length === 0) return '';
    try {
      const row = parsedCsv.rows[safeMergePreviewIdx];
      const updates: Record<string, string> = {};
      for (const [objId, col] of Object.entries(fieldToColMap)) {
        if (col && col in row) updates[objId] = row[col];
      }
      const previewDoc = applyFieldUpdatesToDoc(doc, updates);
      return svgMarkupToDataUrl(renderDocumentThumbnailSvg(previewDoc));
    } catch {
      return '';
    }
  }, [isOpen, tab, doc, parsedCsv.rows, safeMergePreviewIdx, fieldToColMap]);

  const prepressChecks = useMemo(() => {
    const warnings: string[] = [];
    const ab = doc.artboards[0];
    const bleed = doc.bleed ?? 0;
    if (bleed <= 0) {
      warnings.push('No bleed set (0 px). Commercial print shops usually expect 9–36 px bleed.');
    }
    if (ab) {
      const nearEdgeCount = Object.values(doc.objects).filter((o) => {
        if (o.type !== 'text' || !(o.text ?? '').trim()) return false;
        const left = o.x - ab.x;
        const top = o.y - ab.y;
        const right = ab.x + ab.width - (o.x + o.width);
        const bottom = ab.y + ab.height - (o.y + o.height);
        return left >= -2 && right >= -2 && top >= -2 && bottom >= -2 && Math.min(left, right, top, bottom) < 10;
      }).length;
      if (nearEdgeCount > 0) {
        warnings.push(`${nearEdgeCount} text element${nearEdgeCount === 1 ? ' is' : 's are'} within 10 px of the trim edge.`);
      }
    }
    const lowResImages = Object.values(doc.objects).filter(
      (o) => o.type === 'image' && Math.max(o.width, o.height) > 0 && Math.max(o.width, o.height) < 120
    ).length;
    if (lowResImages > 0) {
      warnings.push(`${lowResImages} small raster image${lowResImages === 1 ? '' : 's'} detected (<120 px). Verify print sharpness.`);
    }
    if (doc.colorMode !== 'CMYK') {
      warnings.push('Document color mode is RGB. Switch to CMYK before offset press export if required.');
    }
    return warnings;
  }, [doc]);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setStatusMsg(null);
      setErrorMsg(null);
      const nextDraft: Record<string, string> = {};
      for (const f of textFields) nextDraft[f.objectId] = f.value;
      setDraftFields(nextDraft);
      setBrandKit(loadBrandKit());
      if (!csvText.trim()) {
        const sample = extractCsvSampleFromFields(doc);
        setCsvText(sample);
      }
    }
  }, [isOpen, initialTab, doc.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const autoMappedCsvKeyRef = useRef<string>('');

  useEffect(() => {
    if (!isOpen) {
      autoMappedCsvKeyRef.current = '';
      return;
    }
    if (parsedCsv.headers.length === 0) return;
    const key = `${doc.id}:${parsedCsv.headers.join('\0')}`;
    if (autoMappedCsvKeyRef.current === key) return;
    if (Object.keys(fieldToColMap).length === 0) {
      autoMappedCsvKeyRef.current = key;
      const suggested = suggestCsvColumnMap(parsedCsv.headers, textFields);
      if (Object.keys(suggested).length > 0) {
        setFieldToColMap(suggested);
      }
    }
  }, [isOpen, doc.id, parsedCsv.headers, textFields, fieldToColMap]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const flash = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setStatusMsg(null);
    } else {
      setStatusMsg(msg);
      setErrorMsg(null);
    }
  };

  const readFileAsDataUrl = (file: File, onLoad: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoad(reader.result);
    };
    reader.onerror = () => flash('Failed to read selected file.', true);
    reader.readAsDataURL(file);
  };

  const handleApplyFields = () => {
    const updated = applyFieldUpdatesToDoc(doc, draftFields);
    if (updated === doc) {
      flash('No text changes to apply.');
      return;
    }
    onUpdateDoc(updated, 'Fill & Replace Template Fields');
    flash('Template text updated on canvas.');
  };

  const handleSlotUpload = (slotId: string, file: File) => {
    readFileAsDataUrl(file, (dataUrl) => {
      setPhotoSrcCache((prev) => ({ ...prev, [slotId]: dataUrl }));
      setSelectedSlotId(slotId);
      const slot = photoSlots.find((s) => s.objectId === slotId);
      const nextMask: PhotoMaskShape = slot?.isCircle ? 'circle' : photoMask;
      setPhotoMask(nextMask);
      const updated = applyPhotoToSlot(doc, slotId, dataUrl, {
        fit: photoFit,
        mask: nextMask,
        zoom: photoZoom,
        panX: photoPanX,
        panY: photoPanY,
      });
      onUpdateDoc(updated, 'Replace Photo / Logo Slot');
      flash(`Updated "${slot?.label ?? 'Slot'}" on canvas.`);
    });
  };

  const handleReapplyPhotoCrop = (slotId: string) => {
    const cached = photoSrcCache[slotId];
    if (!cached) {
      flash('Upload a photo into this slot first to adjust crop and mask.', true);
      return;
    }
    const updated = applyPhotoToSlot(doc, slotId, cached, {
      fit: photoFit,
      mask: photoMask,
      zoom: photoZoom,
      panX: photoPanX,
      panY: photoPanY,
    });
    onUpdateDoc(updated, 'Adjust Photo Crop & Mask');
    flash('Crop and mask updated.');
  };

  const handleSaveBrandKit = () => {
    const saved = saveBrandKit(brandKit);
    setBrandKit(saved);
    flash('Brand Kit saved offline.');
  };

  const handleApplyBrandKit = () => {
    const saved = saveBrandKit(brandKit);
    setBrandKit(saved);
    const res = applyBrandKitToDoc(doc, saved, {
      applyColors: applyBrandColors,
      applyLogo: applyBrandLogo,
    });
    if (res.updatedFields === 0 && res.updatedColors === 0 && !res.updatedLogo) {
      flash('Fill in Brand Kit details first or check template field labels.');
      return;
    }
    onUpdateDoc(res.doc, 'Apply Brand Kit');
    // Sync draft inputs to updated text
    const refreshed: Record<string, string> = {};
    for (const f of extractTemplateFields(res.doc)) refreshed[f.objectId] = f.value;
    setDraftFields(refreshed);
    flash(
      `Applied Brand Kit (${res.updatedFields} text field${res.updatedFields === 1 ? '' : 's'}, ${res.updatedColors} color block${res.updatedColors === 1 ? '' : 's'}${res.updatedLogo ? ', logo' : ''}).`
    );
  };

  const handleGenerateMailMerge = () => {
    if (parsedCsv.rows.length === 0) {
      flash('Add at least one CSV data row before generating.', true);
      return;
    }
    const mappedCount = Object.values(fieldToColMap).filter(Boolean).length;
    if (mappedCount === 0) {
      flash('Map at least one template field to a CSV column.', true);
      return;
    }
    const mergedDoc = generateBatchMultiArtboardDoc(doc, parsedCsv.rows, fieldToColMap, {
      maxRows: maxMergeRows,
      nameColumn: parsedCsv.headers[0],
    });
    onOpenDocumentInTab(mergedDoc, `Mail Merge (${mergedDoc.artboards.length} pages)`);
    onClose();
  };

  const handleGenerateMergeAndImpose = () => {
    if (parsedCsv.rows.length === 0) {
      flash('Add at least one CSV data row before generating.', true);
      return;
    }
    const mappedCount = Object.values(fieldToColMap).filter(Boolean).length;
    if (mappedCount === 0) {
      flash('Map at least one template field to a CSV column.', true);
      return;
    }
    const mergedDoc = generateBatchMultiArtboardDoc(doc, parsedCsv.rows, fieldToColMap, {
      maxRows: maxMergeRows,
      nameColumn: parsedCsv.headers[0],
    });
    const imposed = generateBatchImposedSheetDoc(mergedDoc, impConfig);
    onOpenDocumentInTab(
      imposed.doc,
      `Merged ${imposed.totalItems} items · ${imposed.sheets} sheet${imposed.sheets === 1 ? '' : 's'}`
    );
    onClose();
  };

  const handleSaveAsMyTemplate = () => {
    saveUserTemplateFromDoc(doc, {
      name: doc.name,
      category: 'My Templates',
      description: `Saved custom template (${doc.artboards[0]?.width ?? 0}×${doc.artboards[0]?.height ?? 0} px)`,
    });
    flash(`Saved "${doc.name}" to My Templates.`);
  };

  const handleInsertBrandVCardQr = () => {
    try {
      const saved = saveBrandKit(brandKit);
      setBrandKit(saved);
      const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
      const layerId = doc.activeLayerId || doc.layers[0]?.id;
      if (!ab || !layerId) {
        flash('No active artboard found to place QR code.', true);
        return;
      }
      const size = Math.max(64, Math.min(220, Math.round(Math.min(ab.width, ab.height) * 0.28)));
      const res = generateVectorQrObjects({
        text: buildBrandVCard(saved),
        x: Math.round(ab.x + ab.width - size - 24),
        y: Math.round(ab.y + ab.height - size - 24),
        size,
        layerId,
        name: 'Brand vCard QR',
        fgColor: saved.primaryColor || '#0F172A',
        bgColor: '#FFFFFF',
        errorCorrectionLevel: 'M',
      });
      const nextObjects = { ...doc.objects };
      const addedIds: string[] = [];
      for (const obj of res.objects) {
        nextObjects[obj.id] = obj;
        addedIds.push(obj.id);
      }
      const nextLayers = doc.layers.map((l) =>
        l.id === layerId ? { ...l, objectIds: [...l.objectIds, ...addedIds] } : l
      );
      onUpdateDoc({ ...doc, objects: nextObjects, layers: nextLayers }, 'Insert Brand vCard QR');
      flash('Inserted vCard QR code onto active artboard.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Unable to generate vCard QR code.', true);
    }
  };

  const handleGenerateImposition = () => {
    const res = generateImpositionSheetDoc(doc, impConfig);
    onOpenDocumentInTab(res.doc, `Print Sheet (${res.layout.perSheet}-up)`);
    onClose();
  };

  const handleExportBackup = async () => {
    try {
      const { json, projectCount } = await exportStudioBackupJson();
      const suggested = `vector-master-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const res = await saveLocalFileWithDialog({
        suggestedName: suggested,
        mimeType: 'application/json',
        extension: 'json',
        description: 'JSON Backup (*.json)',
        title: 'Save Studio Backup',
        content: json,
        forceDialog: true,
        preserveLastPath: false,
        allowDirectDownloadFallback: true,
      });
      if (res.canceled) {
        flash('Backup export cancelled.');
      } else if (res.ok) {
        flash(`Saved backup (${res.location || suggested}) with ${projectCount} project${projectCount === 1 ? '' : 's'} and Brand Kit.`);
      } else if (res.error) {
        flash(res.error, true);
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Backup export failed.', true);
    }
  };

  const handleRestoreBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await importStudioBackupJson(String(reader.result ?? ''));
        setBrandKit(loadBrandKit());
        flash(
          `Restored ${res.projectsRestored} project${res.projectsRestored === 1 ? '' : 's'}${res.brandKitRestored ? ', Brand Kit' : ''}${res.fontsRestored ? `, ${res.fontsRestored} font(s)` : ''}.`
        );
      } catch (err) {
        flash(err instanceof Error ? err.message : 'Invalid backup file.', true);
      }
    };
    reader.readAsText(file);
  };

  const navTabs: Array<{ id: TemplateStudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'fill', label: 'Fill & Replace', icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'brand', label: 'Brand Kit', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'merge', label: 'CSV Mail Merge', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { id: 'impose', label: 'Print Sheet', icon: <Printer className="w-3.5 h-3.5" /> },
    { id: 'backup', label: 'Backup & Fonts', icon: <HardDrive className="w-3.5 h-3.5" /> },
  ];

  const activeSheet = IMPOSITION_SHEETS.find((s) => s.id === impConfig.sheetId) ?? IMPOSITION_SHEETS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Template Studio Tools"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-5xl max-h-[88vh] rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl flex flex-col overflow-hidden text-[var(--vm-text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display text-sm font-bold whitespace-nowrap">Template Studio</span>
            <span className="text-[11px] text-[var(--vm-text-muted)] truncate">
              · {doc.name} · {textFields.length} text fields · {photoSlots.length} media slots
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSaveAsMyTemplate}
              className="px-2.5 py-1 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/70 text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Save as My Template</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Template Studio"
              className="p-1.5 rounded-md hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div
          className="px-4 border-b border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center gap-1 overflow-x-auto shrink-0"
          role="tablist"
        >
          {navTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                setTab(t.id);
                setStatusMsg(null);
                setErrorMsg(null);
              }}
              className={`px-3 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-sky-400 text-[var(--vm-text-primary)]'
                  : 'border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Feedback Banner */}
        {(statusMsg || errorMsg) && (
          <div
            className={`px-5 py-2 text-xs border-b shrink-0 flex items-center justify-between gap-2 ${
              errorMsg
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <span>{errorMsg ?? statusMsg}</span>
            <button
              type="button"
              onClick={() => {
                setStatusMsg(null);
                setErrorMsg(null);
              }}
              className="opacity-75 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 bg-[var(--vm-bg-app)]/50">
          {/* TAB 1: FILL & REPLACE */}
          {tab === 'fill' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Left 2 cols: Text Fields */}
              <div className="lg:col-span-2 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold">Editable Text Fields ({textFields.length})</h3>
                    <p className="text-[11px] text-[var(--vm-text-muted)]">
                      Replace names, contact info, IDs, or headings all at once and apply to canvas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyFields}
                    className="px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Changes</span>
                  </button>
                </div>

                {textFields.length === 0 ? (
                  <div className="p-8 text-center rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs text-[var(--vm-text-muted)]">
                    No unlocked text layers found in this document.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {textFields.map((f) => (
                      <label
                        key={f.objectId}
                        className="block p-2.5 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-medium text-[var(--vm-text-primary)] truncate">{f.label}</span>
                          <span className="text-[var(--vm-text-muted)] font-mono-tabular shrink-0">
                            {f.role}
                            {doc.artboards.length > 1 && f.artboardName ? ` · ${f.artboardName}` : ''}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={draftFields[f.objectId] ?? f.value}
                          onChange={(e) =>
                            setDraftFields((prev) => ({ ...prev, [f.objectId]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs focus:outline-none focus:border-sky-500"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Right col: Live Mini-Preview + Photo & Logo Slot Replacement */}
              <div className="space-y-3">
                {liveFillPreviewUrl && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Live Preview</div>
                    <div className="aspect-[16/10] rounded-lg border border-[var(--vm-border)] bg-white p-2 flex items-center justify-center overflow-hidden">
                      <img
                        src={liveFillPreviewUrl}
                        alt="Live template preview"
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold">Photos &amp; Logo Slots</h3>
                  <button
                    type="button"
                    onClick={() => placePhotoInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Place Photo</span>
                  </button>
                  <input
                    ref={placePhotoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        readFileAsDataUrl(file, (dataUrl) => {
                          const next = insertNewPhotoObject(doc, dataUrl, file.name, {
                            fit: photoFit,
                            mask: photoMask,
                          });
                          onUpdateDoc(next, 'Place Photo on Canvas');
                          flash(`Placed "${file.name}" on canvas.`);
                        });
                      }
                      e.target.value = '';
                    }}
                  />
                </div>

                {/* Crop & Mask Controls */}
                <div className="p-3 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] space-y-2.5 text-xs">
                  <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">
                    Crop &amp; Frame Mask
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[var(--vm-text-muted)]">Fit Mode</span>
                      <select
                        value={photoFit}
                        onChange={(e) => setPhotoFit(e.target.value as PhotoFitMode)}
                        className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs"
                      >
                        <option value="cover">Cover (Crop)</option>
                        <option value="contain">Contain (Fit)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[var(--vm-text-muted)]">Mask Shape</span>
                      <select
                        value={photoMask}
                        onChange={(e) => setPhotoMask(e.target.value as PhotoMaskShape)}
                        className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs"
                      >
                        <option value="rect">Rectangle</option>
                        <option value="rounded">Rounded</option>
                        <option value="circle">Circle / Oval</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px] text-[var(--vm-text-muted)]">
                      <span>Zoom</span>
                      <span className="font-mono-tabular">{Math.round(photoZoom * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.05}
                      value={photoZoom}
                      onChange={(e) => setPhotoZoom(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--vm-text-muted)]">
                        <span>Pan X</span>
                        <span className="font-mono-tabular">{photoPanX}</span>
                      </div>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={photoPanX}
                        onChange={(e) => setPhotoPanX(Number(e.target.value))}
                        className="w-full"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--vm-text-muted)]">
                        <span>Pan Y</span>
                        <span className="font-mono-tabular">{photoPanY}</span>
                      </div>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={photoPanY}
                        onChange={(e) => setPhotoPanY(Number(e.target.value))}
                        className="w-full"
                      />
                    </label>
                  </div>
                </div>

                <input
                  ref={slotPhotoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file && selectedSlotId) handleSlotUpload(selectedSlotId, file);
                    e.target.value = '';
                  }}
                />

                {photoSlots.length === 0 ? (
                  <div className="p-4 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[11px] text-[var(--vm-text-muted)]">
                    No named photo or logo placeholders detected on this template. Use <strong>Place Photo</strong> above to insert one anywhere.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {photoSlots.map((slot) => (
                      <div
                        key={slot.objectId}
                        className={`p-2.5 rounded-lg border bg-[var(--vm-bg-panel)] space-y-2 ${
                          selectedSlotId === slot.objectId ? 'border-sky-500' : 'border-[var(--vm-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium truncate">{slot.label}</span>
                          <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] shrink-0">
                            {Math.round(slot.width)}×{Math.round(slot.height)} · {slot.kind}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSlotId(slot.objectId);
                              slotPhotoInputRef.current?.click();
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium whitespace-nowrap shrink-0"
                          >
                            {slot.hasImage ? 'Replace Image' : 'Upload Image'}
                          </button>
                          {photoSrcCache[slot.objectId] && (
                            <button
                              type="button"
                              onClick={() => handleReapplyPhotoCrop(slot.objectId)}
                              className="py-1.5 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-[11px] whitespace-nowrap shrink-0"
                            >
                              Apply Crop
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BRAND KIT */}
          {tab === 'brand' && (
            <div className="max-w-3xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold">Saved Brand Kit (Offline)</h3>
                  <p className="text-[11px] text-[var(--vm-text-muted)]">
                    Save your details once and auto-fill any Visiting Card, ID Card, Invoice, Brochure, or Banner.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveBrandKit}
                    className="px-3 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Save Kit
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertBrandVCardQr}
                    className="px-3 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-3.5 h-3.5 text-sky-400" />
                    <span>Insert vCard QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyBrandKit}
                    className="px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Apply to Template</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(
                  [
                    ['companyName', 'Company / Organization', 'Acme Design Studio'],
                    ['tagline', 'Tagline / Slogan', 'Precision Vector Craft'],
                    ['personName', 'Full Name', 'Aarav Rahman'],
                    ['roleTitle', 'Role / Designation', 'Creative Director'],
                    ['phone', 'Phone', '+1 (555) 234-5678'],
                    ['email', 'Email', 'hello@acmedesign.co'],
                    ['website', 'Website', 'www.acmedesign.co'],
                    ['address', 'Address', '42 Studio Ave, Suite 4B'],
                  ] as Array<[keyof BrandKit, string, string]>
                ).map(([key, label, placeholder]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">{label}</span>
                    <input
                      type="text"
                      value={String(brandKit[key] ?? '')}
                      placeholder={placeholder}
                      onChange={(e) => setBrandKit((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] focus:outline-none focus:border-sky-500"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--vm-border)]">
                <div className="space-y-2 text-xs">
                  <div className="text-[11px] text-[var(--vm-text-muted)]">Brand Logo</div>
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-md border border-[var(--vm-border)] bg-white flex items-center justify-center overflow-hidden shrink-0">
                      {brandKit.logoDataUrl ? (
                        <img
                          src={brandKit.logoDataUrl}
                          alt="Brand Logo"
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400">No Logo</span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Logo</span>
                      </button>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            readFileAsDataUrl(file, (url) =>
                              setBrandKit((prev) => ({ ...prev, logoDataUrl: url }))
                            );
                          }
                          e.target.value = '';
                        }}
                      />
                      {brandKit.logoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setBrandKit((prev) => ({ ...prev, logoDataUrl: '' }))}
                          className="block text-[11px] text-rose-400 hover:underline"
                        >
                          Remove logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="text-[11px] text-[var(--vm-text-muted)]">Brand Colors</div>
                  <div className="flex items-center gap-3">
                    {(
                      [
                        ['primaryColor', 'Primary'],
                        ['secondaryColor', 'Secondary'],
                        ['accentColor', 'Accent'],
                      ] as Array<[keyof BrandKit, string]>
                    ).map(([k, lbl]) => (
                      <label key={k} className="space-y-1">
                        <input
                          type="color"
                          value={String(brandKit[k] || '#0284C7')}
                          onChange={(e) => setBrandKit((prev) => ({ ...prev, [k]: e.target.value }))}
                          className="w-10 h-8 rounded cursor-pointer border border-[var(--vm-border)] bg-transparent"
                        />
                        <div className="text-[10px] text-[var(--vm-text-muted)] text-center">{lbl}</div>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyBrandColors}
                        onChange={(e) => setApplyBrandColors(e.target.checked)}
                      />
                      <span>Apply colors</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyBrandLogo}
                        onChange={(e) => setApplyBrandLogo(e.target.checked)}
                      />
                      <span>Apply logo to slot</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CSV MAIL MERGE */}
          {tab === 'merge' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold">Batch CSV Mail Merge</h3>
                  <p className="text-[11px] text-[var(--vm-text-muted)]">
                    Import a CSV of employees, students, or recipients to generate a multi-page print-ready document in one click.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload CSV</span>
                  </button>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const r = new FileReader();
                        r.onload = () => {
                          const txt = String(r.result ?? '');
                          setCsvText(txt);
                          const parsed = parseCsvText(txt);
                          setFieldToColMap(suggestCsvColumnMap(parsed.headers, textFields));
                        };
                        r.readAsText(file);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleGenerateMergeAndImpose}
                    className="px-3 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/70 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Grid className="w-3.5 h-3.5 text-sky-400" />
                    <span>Merge &amp; Tile {impLayout.perSheet}-Up</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateMailMerge}
                    className="px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Generate {Math.min(parsedCsv.rows.length, maxMergeRows)} Pages
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-muted)]">
                    <span>CSV Data ({parsedCsv.rows.length} rows detected)</span>
                    <label className="inline-flex items-center gap-1.5">
                      <span>Max rows</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={maxMergeRows}
                        onChange={(e) => setMaxMergeRows(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                        className="w-16 px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                      />
                    </label>
                  </div>
                  <textarea
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    rows={8}
                    className="w-full p-2.5 rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs font-mono-tabular focus:outline-none focus:border-sky-500"
                    placeholder="Name,Role,Email,Phone"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] text-[var(--vm-text-muted)]">Map Template Fields to CSV Columns</div>
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {textFields.map((f) => (
                      <div
                        key={f.objectId}
                        className="flex items-center justify-between gap-2 p-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs"
                      >
                        <span className="truncate flex-1">{f.label}</span>
                        <select
                          value={fieldToColMap[f.objectId] ?? ''}
                          onChange={(e) =>
                            setFieldToColMap((prev) => ({ ...prev, [f.objectId]: e.target.value }))
                          }
                          className="w-40 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs"
                        >
                          <option value="">(Keep original)</option>
                          {parsedCsv.headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {liveMergePreviewUrl && (
                <div className="p-3 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">Live Record Preview</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMergePreviewRowIdx((i) => Math.max(0, i - 1))}
                        disabled={safeMergePreviewIdx <= 0}
                        aria-label="Previous CSV record"
                        className="p-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] disabled:opacity-35"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-tabular text-[11px] text-[var(--vm-text-muted)]">
                        {safeMergePreviewIdx + 1} / {parsedCsv.rows.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setMergePreviewRowIdx((i) => Math.min(parsedCsv.rows.length - 1, i + 1))
                        }
                        disabled={safeMergePreviewIdx >= parsedCsv.rows.length - 1}
                        aria-label="Next CSV record"
                        className="p-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] disabled:opacity-35"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-52 rounded border border-[var(--vm-border-subtle)] bg-white p-2 flex items-center justify-center overflow-hidden">
                    <img
                      src={liveMergePreviewUrl}
                      alt={`Merged preview record ${safeMergePreviewIdx + 1}`}
                      referrerPolicy="no-referrer"
                      className="max-h-48 max-w-full object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PRINT SHEET IMPOSITION */}
          {tab === 'impose' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3.5 text-xs">
                <div>
                  <h3 className="text-xs font-semibold">Print Sheet Imposition (N-Up)</h3>
                  <p className="text-[11px] text-[var(--vm-text-muted)]">
                    Tile visiting cards, ID cards, badges, or flyers onto a press sheet with crop marks and duplex back mirroring.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Sheet Size</span>
                    <select
                      value={impConfig.sheetId}
                      onChange={(e) => setImpConfig((p) => ({ ...p, sheetId: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                    >
                      {IMPOSITION_SHEETS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Orientation</span>
                    <select
                      value={impConfig.orientation}
                      onChange={(e) =>
                        setImpConfig((p) => ({ ...p, orientation: e.target.value as 'portrait' | 'landscape' }))
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Margin (px)</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={impConfig.margin}
                      onChange={(e) => setImpConfig((p) => ({ ...p, margin: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Gap / Gutter (px)</span>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={impConfig.gap}
                      onChange={(e) => setImpConfig((p) => ({ ...p, gap: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={impConfig.cropMarks}
                      onChange={(e) => setImpConfig((p) => ({ ...p, cropMarks: e.target.checked }))}
                    />
                    <span>Include crop marks</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={impConfig.duplexMirrorBack}
                      onChange={(e) => setImpConfig((p) => ({ ...p, duplexMirrorBack: e.target.checked }))}
                    />
                    <span>Mirror back page for duplex</span>
                  </label>
                </div>

                <div className="p-3 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold font-mono-tabular">
                      {impLayout.perSheet} cards / sheet ({impLayout.cols} × {impLayout.rows})
                    </div>
                    <div className="text-[11px] text-[var(--vm-text-muted)] font-mono-tabular">
                      {activeSheet.label} · {doc.artboards.length > 1 ? 'Front + Back (2 sheets)' : 'Single sheet'}
                    </div>
                  </div>
                  <Grid className="w-4 h-4 text-sky-400" />
                </div>

                {/* Prepress Safety Check */}
                <div className="p-3 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                    {prepressChecks.length === 0 ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Prepress Safety Check Passed</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-amber-300">
                          Prepress Safety Check ({prepressChecks.length} note{prepressChecks.length === 1 ? '' : 's'})
                        </span>
                      </>
                    )}
                  </div>
                  {prepressChecks.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-[var(--vm-text-secondary)] list-disc pl-4">
                      {prepressChecks.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleGenerateImposition}
                  className="w-full py-2.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  Generate Print Sheet ({impLayout.perSheet}-up)
                </button>
              </div>

              {/* Live SVG Sheet Preview */}
              <div className="rounded-lg border border-[var(--vm-border)] bg-slate-900/40 p-4 flex items-center justify-center min-h-[260px]">
                <svg
                  viewBox={`0 0 ${impLayout.sheetWidth} ${impLayout.sheetHeight}`}
                  className="max-h-72 max-w-full bg-white shadow-lg border border-black/10"
                >
                  {impLayout.slots.map((s, idx) => (
                    <g key={idx}>
                      <rect
                        x={s.x}
                        y={s.y}
                        width={impLayout.cardWidth}
                        height={impLayout.cardHeight}
                        fill="#E0F2FE"
                        stroke="#0284C7"
                        strokeWidth={2}
                      />
                      <text
                        x={s.x + impLayout.cardWidth / 2}
                        y={s.y + impLayout.cardHeight / 2 + 6}
                        textAnchor="middle"
                        fontSize={Math.max(12, Math.min(28, impLayout.cardHeight * 0.22))}
                        fill="#0369A1"
                        fontFamily="monospace"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            </div>
          )}

          {/* TAB 5: BACKUP & OFFLINE FONTS */}
          {tab === 'backup' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-semibold">Portable Studio Backup</h3>
                  <p className="text-[11px] text-[var(--vm-text-muted)]">
                    Move all saved projects, preferences, custom fonts, and your Brand Kit between Windows and Android in a single file.
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] space-y-3">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="w-full py-2 px-3 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Backup (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore Backup (.json)</span>
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleRestoreBackup(file);
                      e.target.value = '';
                    }}
                  />
                  <div className="text-[11px] text-[var(--vm-text-muted)]">
                    Automatic session recovery is enabled via IndexedDB + local storage fallback. Custom fonts saved: <span className="font-mono-tabular">{customFontsCount}</span>.
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-semibold">Bundled Offline Fonts ({BUNDLED_OFFLINE_FONTS.length})</h3>
                  <p className="text-[11px] text-[var(--vm-text-muted)]">
                    All template typefaces resolve locally with zero internet access on Windows EXE and Android APK.
                  </p>
                </div>
                <div className="divide-y divide-[var(--vm-border-subtle)] rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
                  {BUNDLED_OFFLINE_FONTS.map((f) => (
                    <div key={f.file} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono-tabular font-medium truncate">{f.file}</div>
                        <div className="text-[11px] text-[var(--vm-text-muted)] truncate">{f.aliases}</div>
                      </div>
                      <span className="text-[10px] text-emerald-400 shrink-0 font-medium">Bundled</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
