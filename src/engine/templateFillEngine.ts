import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { nextId } from './pathEngine';
import { VectorDocument, VectorObject } from './types';

export type TemplateFieldRole =
  | 'company'
  | 'tagline'
  | 'name'
  | 'role'
  | 'phone'
  | 'email'
  | 'website'
  | 'address'
  | 'idNumber'
  | 'date'
  | 'heading'
  | 'body'
  | 'other';

export interface TemplateTextField {
  objectId: string;
  artboardId?: string;
  artboardName?: string;
  label: string;
  role: TemplateFieldRole;
  value: string;
  fontSize: number;
  x: number;
  y: number;
}

export interface TemplatePhotoSlot {
  objectId: string;
  artboardId?: string;
  artboardName?: string;
  label: string;
  kind: 'logo' | 'photo' | 'qr';
  x: number;
  y: number;
  width: number;
  height: number;
  hasImage: boolean;
  src?: string;
  isCircle: boolean;
}

export interface BrandKit {
  companyName: string;
  tagline: string;
  personName: string;
  roleTitle: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  qrValue: string;
  logoDataUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  updatedAt: string;
}

export type PhotoFitMode = 'cover' | 'contain';
export type PhotoMaskShape = 'rect' | 'rounded' | 'circle';

const BRAND_KIT_STORAGE_KEY = 'vm_brand_kit_v1';

export const DEFAULT_BRAND_KIT: BrandKit = {
  companyName: '',
  tagline: '',
  personName: '',
  roleTitle: '',
  phone: '',
  email: '',
  website: '',
  address: '',
  qrValue: '',
  logoDataUrl: '',
  primaryColor: '#0F172A',
  secondaryColor: '#0284C7',
  accentColor: '#38BDF8',
  updatedAt: '',
};

export function loadBrandKit(): BrandKit {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_BRAND_KIT;
    const raw = localStorage.getItem(BRAND_KIT_STORAGE_KEY);
    if (!raw) return DEFAULT_BRAND_KIT;
    const parsed = JSON.parse(raw) as Partial<BrandKit>;
    return { ...DEFAULT_BRAND_KIT, ...parsed };
  } catch {
    return DEFAULT_BRAND_KIT;
  }
}

export function saveBrandKit(kit: BrandKit): BrandKit {
  const next: BrandKit = { ...kit, updatedAt: new Date().toISOString() };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BRAND_KIT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

function findArtboardForObject(doc: VectorDocument, obj: VectorObject) {
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  return (
    doc.artboards.find((ab) => cx >= ab.x && cx <= ab.x + ab.width && cy >= ab.y && cy <= ab.y + ab.height) ??
    doc.artboards[0]
  );
}

function cleanFieldLabel(rawName: string, fallback: string): string {
  const cleaned = rawName.replace(/^edit\s+/i, '').replace(/[_-]+/g, ' ').trim();
  return cleaned || fallback;
}

export function classifyFieldRole(obj: VectorObject): TemplateFieldRole {
  const name = (obj.name || '').toLowerCase();
  const txt = (obj.text || '').trim();
  const txtLow = txt.toLowerCase();

  if (/\b(e-?mail|mail)\b/.test(name) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt) || txt.includes('@')) {
    return 'email';
  }
  if (/\b(web|website|url|site|domain)\b/.test(name) || /^(https?:\/\/|www\.)/i.test(txt) || /\.(com|org|net|io|co|bd|dev)\b/i.test(txtLow)) {
    return 'website';
  }
  if (/\b(phone|tel|mobile|cell|hotline|contact|call)\b/.test(name) || /(\+\d[\d\s()-]{6,}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/.test(txt)) {
    return 'phone';
  }
  if (/\b(address|location|street|city|office|venue)\b/.test(name)) {
    return 'address';
  }
  if (/\b(id\s*(no|num|number|code)?|emp|employee|badge|roll|serial|invoice\s*#|ref)\b/.test(name) || /\b(id|emp|inv)[#:\s-]*\d{2,}/i.test(txt)) {
    return 'idNumber';
  }
  if (/\b(date|issued|valid|expires|expiry|deadline)\b/.test(name)) {
    return 'date';
  }
  if (/\b(tagline|slogan|motto|sub\s*title|subtitle|subhead)\b/.test(name)) {
    return 'tagline';
  }
  if (/\b(company|brand|org|organization|agency|studio|school|clinic|business|firm)\b/.test(name)) {
    return 'company';
  }
  if (/\b(role|title|position|designation|job|department|dept)\b/.test(name)) {
    return 'role';
  }
  if (/\b(name|holder|member|recipient|author|person|speaker)\b/.test(name)) {
    return 'name';
  }
  if (/\b(head|headline|banner\s*title|cover\s*title)\b/.test(name) || (obj.fontSize ?? 14) >= 28) {
    return 'heading';
  }
  if (/\b(body|desc|description|copy|para|paragraph|note|terms)\b/.test(name) || txt.length > 48) {
    return 'body';
  }
  return 'other';
}

export function extractTemplateFields(doc: VectorDocument): TemplateTextField[] {
  const fields: TemplateTextField[] = [];
  for (const obj of Object.values(doc.objects)) {
    if (obj.type !== 'text' || obj.locked) continue;
    const ab = findArtboardForObject(doc, obj);
    fields.push({
      objectId: obj.id,
      artboardId: ab?.id,
      artboardName: ab?.name,
      label: cleanFieldLabel(obj.name, 'Text Field'),
      role: classifyFieldRole(obj),
      value: obj.text ?? '',
      fontSize: obj.fontSize ?? 16,
      x: obj.x,
      y: obj.y,
    });
  }
  // Sort by artboard order, then top-to-bottom, left-to-right
  const abOrder = new Map(doc.artboards.map((a, i) => [a.id, i]));
  fields.sort((a, b) => {
    const abDiff = (abOrder.get(a.artboardId ?? '') ?? 0) - (abOrder.get(b.artboardId ?? '') ?? 0);
    if (abDiff !== 0) return abDiff;
    if (Math.abs(a.y - b.y) > 10) return a.y - b.y;
    return a.x - b.x;
  });
  return fields;
}

export function extractTemplatePhotoSlots(doc: VectorDocument): TemplatePhotoSlot[] {
  const slots: TemplatePhotoSlot[] = [];
  for (const obj of Object.values(doc.objects)) {
    if (obj.locked) continue;
    const n = (obj.name || '').toLowerCase();
    const isImageObj = obj.type === 'image';
    const isQrSlot = /\bqr\b/.test(n) || Boolean(obj.name?.toLowerCase().includes('qr code'));
    const isPhotoPlaceholder =
      (obj.type === 'rect' || obj.type === 'ellipse') &&
      obj.width >= 32 &&
      obj.height >= 32 &&
      /\b(photo|portrait|avatar|headshot|logo|emblem|brand\s*mark|hero\s*image|image\s*slot|picture|profile)\b/.test(n);

    if (!isImageObj && !isPhotoPlaceholder && !isQrSlot) continue;
    const ab = findArtboardForObject(doc, obj);
    const kind: 'logo' | 'photo' | 'qr' = isQrSlot
      ? 'qr'
      : /\b(logo|emblem|brand\s*mark)\b/.test(n)
        ? 'logo'
        : 'photo';

    slots.push({
      objectId: obj.id,
      artboardId: ab?.id,
      artboardName: ab?.name,
      label: cleanFieldLabel(obj.name, kind === 'logo' ? 'Logo Slot' : kind === 'qr' ? 'QR Slot' : 'Photo Slot'),
      kind,
      x: obj.x,
      y: obj.y,
      width: obj.width,
      height: obj.height,
      hasImage: isImageObj && Boolean(obj.src),
      src: isImageObj ? obj.src : undefined,
      isCircle: obj.type === 'ellipse',
    });
  }
  return slots;
}

export function applyFieldUpdatesToDoc(
  doc: VectorDocument,
  updates: Record<string, string>
): VectorDocument {
  const ids = Object.keys(updates);
  if (ids.length === 0) return doc;
  let changed = false;
  const nextObjects = { ...doc.objects };
  for (const id of ids) {
    const existing = nextObjects[id];
    if (!existing || existing.type !== 'text') continue;
    const nextVal = updates[id];
    if ((existing.text ?? '') === nextVal) continue;
    nextObjects[id] = { ...existing, text: nextVal };
    changed = true;
  }
  if (!changed) return doc;
  return { ...doc, objects: nextObjects, updatedAt: new Date().toISOString() };
}

export function applyBrandKitToDoc(
  doc: VectorDocument,
  kit: BrandKit,
  options: { applyColors?: boolean; applyLogo?: boolean } = {}
): { doc: VectorDocument; updatedFields: number; updatedColors: number; updatedLogo: boolean } {
  const fields = extractTemplateFields(doc);
  const roleMap: Partial<Record<TemplateFieldRole, string>> = {
    company: kit.companyName.trim(),
    tagline: kit.tagline.trim(),
    name: kit.personName.trim(),
    role: kit.roleTitle.trim(),
    phone: kit.phone.trim(),
    email: kit.email.trim(),
    website: kit.website.trim(),
    address: kit.address.trim(),
  };

  const textUpdates: Record<string, string> = {};
  for (const field of fields) {
    const val = roleMap[field.role];
    if (val) {
      textUpdates[field.objectId] = val;
    }
  }

  let workingDoc = applyFieldUpdatesToDoc(doc, textUpdates);
  const updatedFields = Object.keys(textUpdates).filter(
    (id) => (doc.objects[id]?.text ?? '') !== textUpdates[id]
  ).length;

  let updatedColors = 0;
  if (options.applyColors && kit.primaryColor && kit.secondaryColor) {
    const nextObjects = { ...workingDoc.objects };
    for (const [id, obj] of Object.entries(nextObjects)) {
      if (obj.locked || obj.type === 'image') continue;
      const nm = (obj.name || '').toLowerCase();
      if (obj.type !== 'text' && /\b(accent|badge|cta|button|bar|stripe|highlight|ribbon)\b/.test(nm)) {
        nextObjects[id] = { ...obj, fill: { ...obj.fill, type: 'solid', color: kit.secondaryColor } };
        updatedColors += 1;
      } else if (obj.type !== 'text' && /\b(header|sidebar|banner\s*bg|dark\s*panel|footer|cover\s*bg)\b/.test(nm)) {
        nextObjects[id] = { ...obj, fill: { ...obj.fill, type: 'solid', color: kit.primaryColor } };
        updatedColors += 1;
      }
    }
    if (updatedColors > 0) {
      workingDoc = { ...workingDoc, objects: nextObjects, updatedAt: new Date().toISOString() };
    }
  }

  let updatedLogo = false;
  if (options.applyLogo && kit.logoDataUrl) {
    const logoSlot = extractTemplatePhotoSlots(workingDoc).find((s) => s.kind === 'logo');
    if (logoSlot) {
      workingDoc = applyPhotoToSlot(workingDoc, logoSlot.objectId, kit.logoDataUrl, {
        fit: 'contain',
        mask: logoSlot.isCircle ? 'circle' : 'rect',
      });
      updatedLogo = true;
    }
  }

  return { doc: workingDoc, updatedFields, updatedColors, updatedLogo };
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Generates a self-contained SVG data URI wrapping a raster/vector photo with
 * aspect-ratio fit (cover/contain), zoom, focal offset, and shape clip mask so
 * canvas rendering, SVG export, PNG export, and PDF export match identically.
 */
export function buildMaskedPhotoSvgDataUrl(
  src: string,
  width: number,
  height: number,
  options: {
    fit?: PhotoFitMode;
    mask?: PhotoMaskShape;
    zoom?: number;
    panX?: number;
    panY?: number;
    cornerRadius?: number;
  } = {}
): string {
  const w = Math.max(16, Math.round(width));
  const h = Math.max(16, Math.round(height));
  const fit = options.fit ?? 'cover';
  const mask = options.mask ?? 'rect';
  const zoom = Math.max(1, Math.min(3, options.zoom ?? 1));
  const panX = Math.max(-50, Math.min(50, options.panX ?? 0));
  const panY = Math.max(-50, Math.min(50, options.panY ?? 0));
  const rad = options.cornerRadius ?? Math.round(Math.min(w, h) * 0.14);

  const imgW = w * zoom;
  const imgH = h * zoom;
  const imgX = (w - imgW) / 2 + (panX / 100) * w * 0.5;
  const imgY = (h - imgH) / 2 + (panY / 100) * h * 0.5;

  const preserve = fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
  let clipShape = `<rect x="0" y="0" width="${w}" height="${h}" />`;
  if (mask === 'circle') {
    clipShape = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" />`;
  } else if (mask === 'rounded') {
    clipShape = `<rect x="0" y="0" width="${w}" height="${h}" rx="${rad}" ry="${rad}" />`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs><clipPath id="vm_slot_clip">${clipShape}</clipPath></defs><g clip-path="url(#vm_slot_clip)"><image href="${escapeXmlAttr(src)}" x="${imgX.toFixed(1)}" y="${imgY.toFixed(1)}" width="${imgW.toFixed(1)}" height="${imgH.toFixed(1)}" preserveAspectRatio="${preserve}" /></g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function applyPhotoToSlot(
  doc: VectorDocument,
  slotId: string,
  src: string,
  options: {
    fit?: PhotoFitMode;
    mask?: PhotoMaskShape;
    zoom?: number;
    panX?: number;
    panY?: number;
  } = {}
): VectorDocument {
  const existing = doc.objects[slotId];
  if (!existing) return doc;
  const fit = options.fit ?? 'cover';
  const mask = options.mask ?? (existing.type === 'ellipse' ? 'circle' : existing.rx && existing.rx > 4 ? 'rounded' : 'rect');
  const wrappedSrc = buildMaskedPhotoSvgDataUrl(src, existing.width, existing.height, {
    fit,
    mask,
    zoom: options.zoom ?? 1,
    panX: options.panX ?? 0,
    panY: options.panY ?? 0,
    cornerRadius: existing.rx,
  });

  const replacement: VectorObject = {
    ...existing,
    type: 'image',
    src: wrappedSrc,
    mimeType: 'image/svg+xml',
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ color: 'transparent', width: 0 }),
  };

  return {
    ...doc,
    objects: { ...doc.objects, [slotId]: replacement },
    updatedAt: new Date().toISOString(),
  };
}

export function insertNewPhotoObject(
  doc: VectorDocument,
  src: string,
  name = 'Placed Photo',
  options: { fit?: PhotoFitMode; mask?: PhotoMaskShape; width?: number; height?: number } = {}
): VectorDocument {
  const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  const layerId = doc.activeLayerId || doc.layers[0]?.id;
  if (!ab || !layerId) return doc;

  const w = options.width ?? Math.round(Math.min(ab.width * 0.45, 360));
  const h = options.height ?? Math.round(Math.min(ab.height * 0.45, 360));
  const wrappedSrc = buildMaskedPhotoSvgDataUrl(src, w, h, {
    fit: options.fit ?? 'cover',
    mask: options.mask ?? 'rect',
  });

  const id = nextId('img');
  const obj = createVectorObject('image', layerId, {
    id,
    name,
    x: Math.round(ab.x + (ab.width - w) / 2),
    y: Math.round(ab.y + (ab.height - h) / 2),
    width: w,
    height: h,
    src: wrappedSrc,
    mimeType: 'image/svg+xml',
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ color: 'transparent', width: 0 }),
  });

  const nextLayers = doc.layers.map((l) =>
    l.id === layerId ? { ...l, objectIds: [...l.objectIds, id] } : l
  );

  return {
    ...doc,
    objects: { ...doc.objects, [id]: obj },
    layers: nextLayers,
    updatedAt: new Date().toISOString(),
  };
}
