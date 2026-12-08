import {
  DEFAULT_SPECIES_OPTIONS,
  type DatePresetOption,
  type IdentificationEntry,
  type PelletLog,
  type SpeciesPresetOption,
} from '../types';
import { getDefaultDateOptions } from './helpers';

export const STORAGE_KEYS = {
  PELLETS: 'pellet_logs',
  IDENTIFICATIONS: 'identification_entries',
  DATE_OPTIONS: 'pellet_date_options',
  SPECIES_OPTIONS: 'pellet_species_options',
  LANG: 'bee_eater_lang',
} as const;

// ===== Backup / metadata keys =====
const META = {
  PELLETS_COUNTER: 'pellets_save_counter',
  IDENTIFICATIONS_COUNTER: 'identifications_save_counter',
  LAST_BACKUP_AT: 'bee_eater_last_backup_at',
  COUNT_AT_BACKUP: 'bee_eater_pellet_count_at_last_backup',
} as const;

// ===== IndexedDB mirror (backup safety net) =====
const IDB_NAME = 'bee-eater-pellets-db';
const IDB_VERSION = 1;
const IDB_STORES = {
  PELLETS: 'pellets',
  IDENTIFICATIONS: 'identifications',
} as const;

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORES.PELLETS)) {
        db.createObjectStore(IDB_STORES.PELLETS);
      }
      if (!db.objectStoreNames.contains(IDB_STORES.IDENTIFICATIONS)) {
        db.createObjectStore(IDB_STORES.IDENTIFICATIONS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(store: string, value: unknown): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, 'latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) {
    console.warn(`[storage] IDB put failed for ${store}`, e);
  }
}

async function idbGet<T>(store: string): Promise<T | null> {
  try {
    const db = await openIDB();
    const result = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get('latest');
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch (e) {
    console.warn(`[storage] IDB get failed for ${store}`, e);
    return null;
  }
}

async function idbClearAll(): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([IDB_STORES.PELLETS, IDB_STORES.IDENTIFICATIONS], 'readwrite');
      tx.objectStore(IDB_STORES.PELLETS).delete('latest');
      tx.objectStore(IDB_STORES.IDENTIFICATIONS).delete('latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) {
    console.warn('[storage] IDB clear failed', e);
  }
}

/**
 * On app startup: if IDB has newer data than localStorage
 * (e.g. last save to localStorage failed due to quota,
 *  or user cleared browser data), restore from IDB.
 */
export async function ensureDataRestored(): Promise<void> {
  // Pellets
  const lsCounter = parseInt(localStorage.getItem(META.PELLETS_COUNTER) || '0', 10);
  const idbPellets = await idbGet<{ counter: number; data: PelletLog[] }>(IDB_STORES.PELLETS);
  if (idbPellets && idbPellets.counter > lsCounter) {
    try {
      localStorage.setItem(STORAGE_KEYS.PELLETS, JSON.stringify(idbPellets.data));
      localStorage.setItem(META.PELLETS_COUNTER, String(idbPellets.counter));
      console.info(`[storage] Restored ${idbPellets.data.length} pellets from IDB backup`);
    } catch (e) {
      console.error('[storage] Failed to restore pellets from IDB', e);
    }
  }
  // Identifications
  const lsIdCounter = parseInt(localStorage.getItem(META.IDENTIFICATIONS_COUNTER) || '0', 10);
  const idbIds = await idbGet<{ counter: number; data: IdentificationEntry[] }>(
    IDB_STORES.IDENTIFICATIONS,
  );
  if (idbIds && idbIds.counter > lsIdCounter) {
    try {
      localStorage.setItem(STORAGE_KEYS.IDENTIFICATIONS, JSON.stringify(idbIds.data));
      localStorage.setItem(META.IDENTIFICATIONS_COUNTER, String(idbIds.counter));
      console.info(`[storage] Restored ${idbIds.data.length} identifications from IDB backup`);
    } catch (e) {
      console.error('[storage] Failed to restore identifications from IDB', e);
    }
  }
}

// ===== Pellets =====
export function loadPelletLogs(): PelletLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PELLETS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p) => ({
      id: p.id,
      pellet_id: p.pellet_id,
      date_collected: typeof p.date_collected === 'string' ? p.date_collected : '',
      colony_site: p.colony_site,
      pellet_condition: p.pellet_condition || '',
      length_mm: p.length_mm ?? null,
      diameter_mm: p.diameter_mm ?? null,
      weight_g_dry: p.weight_g_dry,
      photo_base64: typeof p.photo_base64 === 'string' ? p.photo_base64 : '',
      notes: typeof p.notes === 'string' ? p.notes : '',
      created_at: p.created_at || '',
    }));
  } catch {
    return [];
  }
}

export function savePelletLogs(pellets: PelletLog[]): void {
  // 1) Mirror to IndexedDB first (fire-and-forget, always runs even if LS fails)
  const counter = parseInt(localStorage.getItem(META.PELLETS_COUNTER) || '0', 10) + 1;
  void idbPut(IDB_STORES.PELLETS, { counter, data: pellets });

  // 2) Primary write to localStorage
  localStorage.setItem(STORAGE_KEYS.PELLETS, JSON.stringify(pellets));
  localStorage.setItem(META.PELLETS_COUNTER, String(counter));
}

// ===== Identifications =====
export function loadIdentifications(): IdentificationEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.IDENTIFICATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((e) => ({
      ...e,
      photo_base64: typeof e.photo_base64 === 'string' ? e.photo_base64 : '',
      notes: typeof e.notes === 'string' ? e.notes : '',
    }));
  } catch {
    return [];
  }
}

export function saveIdentifications(entries: IdentificationEntry[]): void {
  const counter = parseInt(localStorage.getItem(META.IDENTIFICATIONS_COUNTER) || '0', 10) + 1;
  void idbPut(IDB_STORES.IDENTIFICATIONS, { counter, data: entries });

  localStorage.setItem(STORAGE_KEYS.IDENTIFICATIONS, JSON.stringify(entries));
  localStorage.setItem(META.IDENTIFICATIONS_COUNTER, String(counter));
}

// ===== Options (small, no IDB mirror needed) =====
export function loadDateOptions(): DatePresetOption[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DATE_OPTIONS);
    if (!raw) return getDefaultDateOptions();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return getDefaultDateOptions();
    return parsed;
  } catch {
    return getDefaultDateOptions();
  }
}

export function saveDateOptions(options: DatePresetOption[]): void {
  localStorage.setItem(STORAGE_KEYS.DATE_OPTIONS, JSON.stringify(options));
}

export function loadSpeciesOptions(): SpeciesPresetOption[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SPECIES_OPTIONS);
    if (!raw) return DEFAULT_SPECIES_OPTIONS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_SPECIES_OPTIONS;
    }
    const existingNames = new Set(
      parsed.map((item: SpeciesPresetOption) => item.scientificName.toLowerCase())
    );
    const missingDefaults = DEFAULT_SPECIES_OPTIONS.filter(
      (def) => !existingNames.has(def.scientificName.toLowerCase())
    );
    return [...parsed, ...missingDefaults];
  } catch {
    return DEFAULT_SPECIES_OPTIONS;
  }
}

export function saveSpeciesOptions(options: SpeciesPresetOption[]): void {
  localStorage.setItem(STORAGE_KEYS.SPECIES_OPTIONS, JSON.stringify(options));
}

// ===== Clear all (also clears IDB backup) =====
export function clearAllStorageData(): void {
  localStorage.removeItem(STORAGE_KEYS.PELLETS);
  localStorage.removeItem(STORAGE_KEYS.IDENTIFICATIONS);
  localStorage.removeItem(META.PELLETS_COUNTER);
  localStorage.removeItem(META.IDENTIFICATIONS_COUNTER);
  void idbClearAll();
}

// ===== Backup reminder helpers =====
export function markBackupDone(): void {
  localStorage.setItem(META.LAST_BACKUP_AT, new Date().toISOString());
  localStorage.setItem(META.COUNT_AT_BACKUP, String(loadPelletLogs().length));
}

export function needsBackup(threshold = 5): boolean {
  const lastBackup = localStorage.getItem(META.LAST_BACKUP_AT);
  const current = loadPelletLogs().length;
  if (!lastBackup) return current > 0;
  const countAtBackup = parseInt(localStorage.getItem(META.COUNT_AT_BACKUP) || '0', 10);
  return current - countAtBackup >= threshold;
}

// ===== Storage stats =====
export function getStorageStats(): {
  pelletCount: number;
  identificationCount: number;
  approxBytes: number;
} {
  let bytes = 0;
  for (const key of Object.values(STORAGE_KEYS)) {
    const v = localStorage.getItem(key);
    if (v) bytes += v.length * 2; // UTF-16
  }
  return {
    pelletCount: loadPelletLogs().length,
    identificationCount: loadIdentifications().length,
    approxBytes: bytes,
  };
}

// ===== Backup JSON parsing (unchanged) =====
export function parseBackupJson(rawText: string): {
  pellet_logs: PelletLog[];
  identification_entries: IdentificationEntry[];
  date_options?: DatePresetOption[];
  species_options?: SpeciesPresetOption[];
} {
  const data = JSON.parse(rawText);
  if (
    !data ||
    typeof data !== 'object' ||
    !Array.isArray(data.pellet_logs) ||
    !Array.isArray(data.identification_entries)
  ) {
    throw new Error('Invalid backup JSON structure');
  }
  return {
    pellet_logs: data.pellet_logs.map((p: PelletLog) => ({
      id: p.id,
      pellet_id: p.pellet_id,
      date_collected: typeof p.date_collected === 'string' ? p.date_collected : '',
      colony_site: p.colony_site,
      pellet_condition: p.pellet_condition || '',
      length_mm: p.length_mm ?? null,
      diameter_mm: p.diameter_mm ?? null,
      weight_g_dry: p.weight_g_dry,
      photo_base64: typeof p.photo_base64 === 'string' ? p.photo_base64 : '',
      notes: typeof p.notes === 'string' ? p.notes : '',
      created_at: p.created_at || '',
    })),
    identification_entries: data.identification_entries.map((e: IdentificationEntry) => ({
      ...e,
      photo_base64: typeof e.photo_base64 === 'string' ? e.photo_base64 : '',
      notes: typeof e.notes === 'string' ? e.notes : '',
    })),
    date_options: Array.isArray(data.date_options) ? data.date_options : undefined,
    species_options: Array.isArray(data.species_options) ? data.species_options : undefined,
  };
}