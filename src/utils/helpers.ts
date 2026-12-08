import {
  SITE_CODES,
  type ColonySite,
  type DatePresetOption,
  type IdentificationEntry,
  type PelletLog,
} from '../types';

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(): string {
  return formatDateISO(new Date());
}

export function getDefaultDateOptions(): DatePresetOption[] {
  const base = new Date();
  const list: DatePresetOption[] = [];
  for (let offset = 0; offset < 3; offset += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - offset);
    const val = formatDateISO(d);
    list.push({ id: `preset_${val}`, value: val, isCustom: false });
  }
  return list;
}

export function synthesizePelletId(
  colonySite: ColonySite | '',
  dateCollected: string,
  existingPellets: Pick<PelletLog, 'pellet_id'>[]
): string {
  const siteCode = colonySite ? SITE_CODES[colonySite] || 'SITE' : 'SITE';
  const digits = dateCollected.replace(/\D/g, '');
  const datePart =
    digits.length === 8
      ? digits.slice(2)
      : digits.length > 0
      ? digits.slice(0, 8)
      : '000000';
  const prefix = `${siteCode}-${datePart}`;

  const usedIds = new Set(existingPellets.map((p) => p.pellet_id.toUpperCase()));
  let seq = 1;
  while (seq < 10000) {
    const candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
    if (!usedIds.has(candidate.toUpperCase())) {
      return candidate;
    }
    seq += 1;
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

export function applyPelletUpdate(
  pellets: PelletLog[],
  identifications: IdentificationEntry[],
  originalPelletId: string,
  updatedPellet: PelletLog
): {
  pellets: PelletLog[];
  identifications: IdentificationEntry[];
} {
  const nextPellets = pellets.map((p) =>
    p.id === updatedPellet.id ? updatedPellet : p
  );
  const nextIdentifications =
    originalPelletId !== updatedPellet.pellet_id
      ? identifications.map((entry) =>
          entry.pellet_id === originalPelletId
            ? { ...entry, pellet_id: updatedPellet.pellet_id }
            : entry
        )
      : identifications;

  return {
    pellets: nextPellets,
    identifications: nextIdentifications,
  };
}

export function filterIdentifications(
  entries: IdentificationEntry[],
  options: {
    searchQuery?: string;
    orderFilter?: string;
    speciesFilter?: string;
  }
): IdentificationEntry[] {
  const q = (options.searchQuery || '').trim().toLowerCase();
  const orderFilter = options.orderFilter || '';
  const speciesFilter = options.speciesFilter || '';

  return entries.filter((e) => {
    if (orderFilter && e.order !== orderFilter) return false;
    if (speciesFilter && e.species !== speciesFilter) return false;
    if (!q) return true;
    return (
      e.pellet_id.toLowerCase().includes(q) ||
      e.order.toLowerCase().includes(q) ||
      e.family.toLowerCase().includes(q) ||
      e.species.toLowerCase().includes(q) ||
      e.notes.toLowerCase().includes(q)
    );
  });
}

export function compressImageToBase64(
  file: File,
  maxDimension = 800,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Invalid image type'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read error'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image load error'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
