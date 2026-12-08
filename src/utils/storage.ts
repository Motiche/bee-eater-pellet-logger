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
  localStorage.setItem(STORAGE_KEYS.PELLETS, JSON.stringify(pellets));
}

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
  localStorage.setItem(STORAGE_KEYS.IDENTIFICATIONS, JSON.stringify(entries));
}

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
    // Merge any newly shipped defaults that weren't in an older saved list while keeping user order/custom items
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

export function clearAllStorageData(): void {
  localStorage.removeItem(STORAGE_KEYS.PELLETS);
  localStorage.removeItem(STORAGE_KEYS.IDENTIFICATIONS);
}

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
    species_options: Array.isArray(data.species_options)
      ? data.species_options
      : undefined,
  };
}
