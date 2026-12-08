import type { TranslationSet } from '../i18n';
import type { BodyPart, PelletLog } from '../types';

export const NOT_IDENTIFIED = 'Not Identified';
export const OTHER_SENTINEL = '__OTHER__';

export interface PelletFormInput {
  pelletId: string;
  dateCollected: string;
  colonySite: string;
  lengthMm: string;
  diameterMm: string;
  weightGDry: string;
}

export interface PelletFormErrors {
  pellet_id?: string;
  date_collected?: string;
  colony_site?: string;
  length_mm?: string;
  diameter_mm?: string;
  weight_g_dry?: string;
  photo?: string;
}

export interface IdentificationFormInput {
  pelletId: string;
  order: string;
  familySelect: string;
  familyCustom: string;
  speciesSelect: string;
  speciesCustom: string;
  bodyParts: BodyPart[];
  mni: string;
}

export interface IdentificationFormErrors {
  pellet_id?: string;
  order?: string;
  family?: string;
  species?: string;
  body_parts_used?: string;
  mni?: string;
  photo?: string;
}

export function isValidPelletIdFormat(pelletId: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{2,39}$/.test(pelletId.trim());
}

export function validatePelletForm(
  input: PelletFormInput,
  existingPellets: Pick<PelletLog, 'id' | 'pellet_id'>[],
  t: TranslationSet,
  excludePelletInternalId?: string
): PelletFormErrors {
  const errors: PelletFormErrors = {};
  const trimmedId = input.pelletId.trim();

  if (!isValidPelletIdFormat(trimmedId)) {
    errors.pellet_id = t.pelletForm.errIdFormat;
  } else if (
    existingPellets.some(
      (p) =>
        p.id !== excludePelletInternalId &&
        p.pellet_id.toUpperCase() === trimmedId.toUpperCase()
    )
  ) {
    errors.pellet_id = t.pelletForm.errIdDuplicate;
  }

  if (!input.dateCollected) {
    errors.date_collected = t.pelletForm.errDate;
  }

  if (!input.colonySite) {
    errors.colony_site = t.pelletForm.errSite;
  }

  if (
    input.lengthMm !== '' &&
    (Number.isNaN(Number(input.lengthMm)) || Number(input.lengthMm) <= 0)
  ) {
    errors.length_mm = t.pelletForm.errNumberPositive;
  }

  if (
    input.diameterMm !== '' &&
    (Number.isNaN(Number(input.diameterMm)) || Number(input.diameterMm) <= 0)
  ) {
    errors.diameter_mm = t.pelletForm.errNumberPositive;
  }

  if (
    input.weightGDry === '' ||
    Number.isNaN(Number(input.weightGDry)) ||
    Number(input.weightGDry) <= 0
  ) {
    errors.weight_g_dry = t.pelletForm.errWeight;
  }

  return errors;
}

export function validateIdentificationForm(
  input: IdentificationFormInput,
  t: TranslationSet
): IdentificationFormErrors {
  const errors: IdentificationFormErrors = {};

  if (!input.pelletId) {
    errors.pellet_id = t.idForm.errPellet;
  }
  if (!input.order) {
    errors.order = t.idForm.errOrder;
  }
  if (input.familySelect === OTHER_SENTINEL && !input.familyCustom.trim()) {
    errors.family = t.idForm.errFamilyOther;
  }
  if (input.speciesSelect === OTHER_SENTINEL && !input.speciesCustom.trim()) {
    errors.species = t.idForm.errSpeciesOther;
  }
  if (input.bodyParts.length === 0) {
    errors.body_parts_used = t.idForm.errBodyParts;
  }
  if (input.mni !== '') {
    const num = Number(input.mni);
    if (!Number.isInteger(num) || num < 0) {
      errors.mni = t.idForm.errMni;
    }
  }

  return errors;
}

export function resolveTaxonValue(selectValue: string, customValue: string): string {
  if (selectValue === OTHER_SENTINEL) {
    return customValue.trim() || NOT_IDENTIFIED;
  }
  return selectValue || NOT_IDENTIFIED;
}
