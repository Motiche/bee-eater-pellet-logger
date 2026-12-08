import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  ChevronDown,
  Edit3,
  Feather,
  MapPin,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  BODY_PARTS,
  COMMON_FAMILIES_BY_ORDER,
  INSECT_ORDERS,
  type BodyPart,
  type IdentificationEntry,
  type InsectOrder,
  type Language,
  type PelletLog,
  type SpeciesPresetOption,
} from '../types';
import type { TranslationSet } from '../i18n';
import { compressImageToBase64, generateUUID } from '../utils/helpers';
import {
  NOT_IDENTIFIED,
  OTHER_SENTINEL,
  resolveTaxonValue,
  validateIdentificationForm,
  type IdentificationFormErrors,
} from '../utils/validation';

interface IdentificationTabProps {
  t: TranslationSet;
  lang: Language;
  pellet: PelletLog;
  identifications: IdentificationEntry[];
  speciesOptions: SpeciesPresetOption[];
  initialEditEntryId?: string | null;
  onConsumeInitialEditEntry?: () => void;
  onAddSpeciesOption: (
    scientificName: string,
    commonLabel?: string,
    family?: string,
    order?: InsectOrder
  ) => {
    created: SpeciesPresetOption | null;
    reason?: 'empty' | 'duplicate';
    existing?: SpeciesPresetOption;
  };
  onRemoveSpeciesOption: (id: string) => void;
  onEditPellet: (pellet: PelletLog) => void;
  onBackToList: () => void;
  onLogAnotherPellet: () => void;
  onAddEntry: (entry: IdentificationEntry) => void;
  onUpdateEntry: (entry: IdentificationEntry) => void;
  onDeleteEntry: (id: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const IdentificationTab: React.FC<IdentificationTabProps> = ({
  t,
  lang,
  pellet,
  identifications,
  speciesOptions,
  initialEditEntryId,
  onConsumeInitialEditEntry,
  onAddSpeciesOption,
  onRemoveSpeciesOption,
  onEditPellet,
  onBackToList,
  onLogAnotherPellet,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [order, setOrder] = useState<InsectOrder | ''>('');
  const [familySelect, setFamilySelect] = useState<string>(NOT_IDENTIFIED);
  const [familyCustom, setFamilyCustom] = useState('');
  const [speciesSelect, setSpeciesSelect] = useState<string>(NOT_IDENTIFIED);
  const [speciesCustom, setSpeciesCustom] = useState('');
  const [showAddSpecies, setShowAddSpecies] = useState(false);
  const [newSpeciesName, setNewSpeciesName] = useState('');
  const [newSpeciesLabel, setNewSpeciesLabel] = useState('');
  const [newSpeciesError, setNewSpeciesError] = useState('');
  // ── New state for the "add species" panel ──
  const [newSpeciesOrder, setNewSpeciesOrder] = useState<InsectOrder | ''>('');
  const [newSpeciesFamilySelect, setNewSpeciesFamilySelect] = useState<string>(NOT_IDENTIFIED);
  const [newSpeciesFamilyCustom, setNewSpeciesFamilyCustom] = useState('');

  const [bodyParts, setBodyParts] = useState<BodyPart[]>([]);
  const [mni, setMni] = useState('');
  const [photoBase64, setPhotoBase64] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<IdentificationFormErrors>({});
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const familyOptions = useMemo(() => {
    if (!order) return [];
    return COMMON_FAMILIES_BY_ORDER[order] || [];
  }, [order]);

  // Family options for the "add species" panel (based on its own order)
  const newSpeciesFamilyOptions = useMemo(() => {
    if (!newSpeciesOrder) return [];
    return COMMON_FAMILIES_BY_ORDER[newSpeciesOrder] || [];
  }, [newSpeciesOrder]);

  const filteredSpeciesOptions = useMemo(() => {
    if (!order) return [];
    return speciesOptions.filter((sp) => {
      // همیشه گونه‌ای که الان انتخاب شده را نشان بده (تا موقع ویرایش گم نشود)
      if (sp.scientificName === speciesSelect) return true;
      // گونه‌های قدیمی بدون order → همیشه نمایش داده شوند
      if (!sp.order) return true;
      if (sp.order !== order) return false;
      // اگر خانواده = Not Identified یا Other، همه‌ی گونه‌های راسته را نشان بده
      if (familySelect === NOT_IDENTIFIED || familySelect === OTHER_SENTINEL) return true;
      // اگر گونه family ندارد (قدیمی) → نشان بده
      if (!sp.family) return true;
      // در غیر این صورت فقط تطابق دقیق
      return sp.family === familySelect;
    });
  }, [speciesOptions, order, familySelect, speciesSelect]);

  const entriesForPellet = useMemo(
    () => identifications.filter((item) => item.pellet_id === pellet.pellet_id),
    [identifications, pellet.pellet_id]
  );

  const resetTaxonFields = () => {
    setEditingId(null);
    setOrder('');
    setFamilySelect(NOT_IDENTIFIED);
    setFamilyCustom('');
    setSpeciesSelect(NOT_IDENTIFIED);
    setSpeciesCustom('');
    setBodyParts([]);
    setMni('');
    setPhotoBase64('');
    setNotes('');
    setErrors({});
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleBodyPart = (part: BodyPart) => {
    setBodyParts((prev) =>
      prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part]
    );
    if (errors.body_parts_used) {
      setErrors((prev) => ({ ...prev, body_parts_used: undefined }));
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      setPhotoBase64(compressed);
      setErrors((prev) => ({ ...prev, photo: undefined }));
    } catch {
      setErrors((prev) => ({ ...prev, photo: t.idForm.errPhotoSize }));
      onNotify('error', t.idForm.errPhotoSize);
    }
  };

  const removePhoto = () => {
    setPhotoBase64('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const activeCustomSpecies = useMemo(
    () =>
      speciesOptions.find(
        (sp) => sp.isCustom && sp.scientificName === speciesSelect
      ) || null,
    [speciesOptions, speciesSelect]
  );

  const formatSpeciesOptionLabel = (sp: SpeciesPresetOption): string => {
    const common = lang === 'fa' ? sp.label_fa : sp.label_en;
    if (common && common.trim() && common.trim() !== sp.scientificName) {
      return lang === 'fa'
        ? `${sp.scientificName} — ${common}`
        : `${sp.scientificName} (${common})`;
    }
    return sp.scientificName;
  };

  // Open/close the "add species" panel, pre-filling from current selection
  const toggleAddSpeciesPanel = () => {
    if (!showAddSpecies) {
      // opening → prefill
      setNewSpeciesOrder(order || '');
      if (familySelect === OTHER_SENTINEL) {
        setNewSpeciesFamilySelect(OTHER_SENTINEL);
        setNewSpeciesFamilyCustom(familyCustom);
      } else if (familySelect !== NOT_IDENTIFIED) {
        setNewSpeciesFamilySelect(familySelect);
        setNewSpeciesFamilyCustom('');
      } else {
        setNewSpeciesFamilySelect(NOT_IDENTIFIED);
        setNewSpeciesFamilyCustom('');
      }
      setNewSpeciesError('');
    }
    setShowAddSpecies((v) => !v);
  };

  const handleAddCustomSpecies = () => {
    const cleanName = newSpeciesName.trim();
    if (!cleanName) {
      setNewSpeciesError(t.idForm.errNewSpeciesEmpty);
      return;
    }
    if (!newSpeciesOrder) {
      setNewSpeciesError(
        lang === 'fa' ? 'ابتدا راسته را انتخاب کنید' : 'Please select an order first'
      );
      return;
    }

    const effectiveFamily =
      newSpeciesFamilySelect === OTHER_SENTINEL
        ? newSpeciesFamilyCustom.trim() || undefined
        : newSpeciesFamilySelect !== NOT_IDENTIFIED
          ? newSpeciesFamilySelect
          : undefined;

    const result = onAddSpeciesOption(
      cleanName,
      newSpeciesLabel.trim(),
      effectiveFamily,
      newSpeciesOrder as InsectOrder
    );

    if (result.reason === 'empty') {
      setNewSpeciesError(t.idForm.errNewSpeciesEmpty);
      return;
    }
    if (result.reason === 'duplicate') {
      if (result.existing) {
        setSpeciesSelect(result.existing.scientificName);
      }
      setShowAddSpecies(false);
      setNewSpeciesName('');
      setNewSpeciesLabel('');
      setNewSpeciesError('');
      onNotify('info', t.idForm.speciesOptionExists);
      return;
    }
    if (result.created) {
      // Sync main form's Order/Family so the new species is visible in the dropdown
      setOrder(result.created.order!);
      if (result.created.family) {
        const famOpts = COMMON_FAMILIES_BY_ORDER[result.created.order!] || [];
        if (famOpts.includes(result.created.family)) {
          setFamilySelect(result.created.family);
          setFamilyCustom('');
        } else {
          setFamilySelect(OTHER_SENTINEL);
          setFamilyCustom(result.created.family);
        }
      } else {
        setFamilySelect(NOT_IDENTIFIED);
        setFamilyCustom('');
      }
      setSpeciesSelect(result.created.scientificName);
      setSpeciesCustom('');
      setShowAddSpecies(false);
      setNewSpeciesName('');
      setNewSpeciesLabel('');
      setNewSpeciesError('');
      setErrors((prev) => ({ ...prev, species: undefined }));
      onNotify('success', t.idForm.speciesOptionAdded);
    }
  };

  const startEdit = useCallback(
    (entry: IdentificationEntry) => {
      setEditingId(entry.id);
      setOrder(entry.order);

      const fOpts = COMMON_FAMILIES_BY_ORDER[entry.order] || [];
      if (entry.family === NOT_IDENTIFIED) {
        setFamilySelect(NOT_IDENTIFIED);
        setFamilyCustom('');
      } else if (fOpts.includes(entry.family)) {
        setFamilySelect(entry.family);
        setFamilyCustom('');
      } else {
        setFamilySelect(OTHER_SENTINEL);
        setFamilyCustom(entry.family);
      }

      if (entry.species === NOT_IDENTIFIED) {
        setSpeciesSelect(NOT_IDENTIFIED);
        setSpeciesCustom('');
      } else if (
        speciesOptions.some((sp) => sp.scientificName === entry.species)
      ) {
        setSpeciesSelect(entry.species);
        setSpeciesCustom('');
      } else {
        setSpeciesSelect(OTHER_SENTINEL);
        setSpeciesCustom(entry.species);
      }

      setBodyParts(entry.body_parts_used);
      setMni(entry.mni !== null ? String(entry.mni) : '');
      setPhotoBase64(entry.photo_base64 || '');
      setNotes(entry.notes);
      setErrors({});
      window.scrollTo(0, 0);
    },
    [speciesOptions]
  );

  useEffect(() => {
    if (!initialEditEntryId) return;
    const match = entriesForPellet.find((e) => e.id === initialEditEntryId);
    if (match) {
      startEdit(match);
      onConsumeInitialEditEntry?.();
    }
  }, [initialEditEntryId, entriesForPellet, startEdit, onConsumeInitialEditEntry]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateIdentificationForm(
      {
        pelletId: pellet.pellet_id,
        order,
        familySelect,
        familyCustom,
        speciesSelect,
        speciesCustom,
        bodyParts,
        mni,
      },
      t
    );

    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const finalFamily = resolveTaxonValue(familySelect, familyCustom);
    const finalSpecies = resolveTaxonValue(speciesSelect, speciesCustom);

    if (editingId) {
      const existing = identifications.find((item) => item.id === editingId);
      const updated: IdentificationEntry = {
        id: editingId,
        pellet_id: pellet.pellet_id,
        order: order as InsectOrder,
        family: finalFamily,
        species: finalSpecies,
        body_parts_used: bodyParts,
        mni: mni !== '' ? Number(mni) : null,
        photo_base64: photoBase64,
        notes: notes.trim(),
        created_at: existing?.created_at || new Date().toISOString(),
      };
      onUpdateEntry(updated);
      onNotify('success', t.idForm.successUpdated);
      resetTaxonFields();
    } else {
      const newEntry: IdentificationEntry = {
        id: generateUUID(),
        pellet_id: pellet.pellet_id,
        order: order as InsectOrder,
        family: finalFamily,
        species: finalSpecies,
        body_parts_used: bodyParts,
        mni: mni !== '' ? Number(mni) : null,
        photo_base64: photoBase64,
        notes: notes.trim(),
        created_at: new Date().toISOString(),
      };
      onAddEntry(newEntry);
      onNotify('success', t.idForm.successAdded);
      resetTaxonFields();
    }
  };

  const inputBase =
    'w-full min-h-[42px] rounded-lg border border-earth-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-olive-600 focus:outline-none focus:ring-2 focus:ring-olive-500/20 transition';
  const selectBase = `${inputBase} appearance-none pe-9 cursor-pointer`;
  const BackArrow = lang === 'fa' ? ArrowRight : ArrowLeft;

  return (
    <div className="space-y-6">
      {/* Top Back Navigation + Locked Pellet Context Card */}
      <div className="bg-olive-50/90 border border-olive-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBackToList}
            className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-white border border-olive-200 text-olive-900 hover:bg-olive-100 text-xs sm:text-sm font-semibold transition whitespace-nowrap"
          >
            <BackArrow className="w-4 h-4" aria-hidden="true" />
            <span>{t.idForm.backToPellets}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onEditPellet(pellet)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-earth-200 text-earth-800 hover:bg-earth-100 text-xs sm:text-sm font-semibold transition whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.idForm.editPelletBtn}</span>
            </button>

            <button
              type="button"
              onClick={onLogAnotherPellet}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-olive-700 hover:bg-olive-800 text-white text-xs sm:text-sm font-semibold transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.idForm.logAnotherPellet}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 min-w-0 pt-3 border-t border-olive-200/70">
          {pellet.photo_base64 ? (
            <button
              type="button"
              onClick={() => setPreviewImg(pellet.photo_base64)}
              aria-label={`${t.exportView.photoCol} ${pellet.pellet_id}`}
              className="shrink-0 rounded-xl overflow-hidden border border-olive-200 bg-white"
            >
              <img
                src={pellet.photo_base64}
                alt={pellet.pellet_id}
                className="w-16 h-16 sm:w-20 sm:h-20 object-cover"
              />
            </button>
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-xl border border-olive-200 bg-white/80 flex items-center justify-center text-olive-500">
              <Feather className="w-6 h-6" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-xs sm:text-sm text-stone-600 font-medium">
                {t.idForm.activePelletLabel}
              </span>
              <span
                data-testid="active-pellet-id"
                className="font-mono tabular-nums font-bold text-base sm:text-lg text-olive-900"
              >
                {pellet.pellet_id}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-stone-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-olive-600" aria-hidden="true" />
                <span>{pellet.colony_site}</span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-earth-600" aria-hidden="true" />
                <span dir="ltr">{pellet.date_collected}</span>
              </span>
              <span dir="ltr" className="font-mono tabular-nums font-semibold text-stone-700">
                {pellet.weight_g_dry} g
              </span>
              {pellet.pellet_condition && <span>· {pellet.pellet_condition}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Identification Entry Form */}
      <section
        aria-labelledby="id-form-heading"
        className="bg-white rounded-xl border border-earth-200 p-5 sm:p-8 shadow-xs"
      >
        <div className="mb-6 pb-4 border-b border-earth-100 flex items-center justify-between gap-3">
          <div>
            <h2
              id="id-form-heading"
              className="text-xl font-bold text-olive-900 text-balance"
            >
              {t.idForm.title}
            </h2>
            <p className="text-sm text-stone-600 mt-1">{t.idForm.subtitle}</p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetTaxonFields}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-earth-100 text-earth-800 text-xs font-semibold hover:bg-earth-200 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.idForm.cancelEdit}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {/* Order */}
            <div>
              <label
                htmlFor="id-order-select"
                className="block text-sm font-semibold text-stone-800 mb-1.5"
              >
                {t.idForm.order}{' '}
                <span className="text-red-600" aria-hidden="true">
                  {t.common.required}
                </span>
              </label>
              <div className="relative">
                <select
                  id="id-order-select"
                  required
                  aria-invalid={Boolean(errors.order)}
                  value={order}
                  onChange={(e) => {
                    setOrder(e.target.value as InsectOrder);
                    setFamilySelect(NOT_IDENTIFIED);
                    setFamilyCustom('');
                    setSpeciesSelect(NOT_IDENTIFIED);
                    setSpeciesCustom('');
                    if (errors.order) setErrors((prev) => ({ ...prev, order: undefined }));
                  }}
                  className={`${selectBase} ${errors.order ? 'border-red-500' : ''}`}
                >
                  <option value="">{t.common.selectPlaceholder}</option>
                  {INSECT_ORDERS.map((ord) => (
                    <option key={ord} value={ord}>
                      {ord}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                  aria-hidden="true"
                />
              </div>
              {errors.order && (
                <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                  {errors.order}
                </p>
              )}
            </div>

            {/* Family */}
            <div>
              <label
                htmlFor="id-family-select"
                className="block text-sm font-semibold text-stone-800 mb-1.5"
              >
                {t.idForm.family}
              </label>
              <div className="relative">
                <select
                  id="id-family-select"
                  value={familySelect}
                  onChange={(e) => {
                    setFamilySelect(e.target.value);
                    setSpeciesSelect(NOT_IDENTIFIED);
                    setSpeciesCustom('');
                    if (errors.family) {
                      setErrors((prev) => ({ ...prev, family: undefined }));
                    }
                  }}
                  className={selectBase}
                >
                  <option value={NOT_IDENTIFIED}>{t.idForm.notIdentified}</option>
                  {familyOptions.map((fam) => (
                    <option key={fam} value={fam}>
                      {fam}
                    </option>
                  ))}
                  <option value={OTHER_SENTINEL}>{t.idForm.otherOption}</option>
                </select>
                <ChevronDown
                  className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                  aria-hidden="true"
                />
              </div>

              {familySelect === OTHER_SENTINEL && (
                <div className="mt-2">
                  <label htmlFor="id-family-custom" className="sr-only">
                    {t.idForm.familyOtherPlaceholder}
                  </label>
                  <input
                    id="id-family-custom"
                    type="text"
                    dir={familyCustom ? 'ltr' : 'auto'}
                    aria-invalid={Boolean(errors.family)}
                    value={familyCustom}
                    onChange={(e) => {
                      setFamilyCustom(e.target.value);
                      if (errors.family) {
                        setErrors((prev) => ({ ...prev, family: undefined }));
                      }
                    }}
                    placeholder={t.idForm.familyOtherPlaceholder}
                    className={`${inputBase} text-start ${
                      errors.family ? 'border-red-500' : ''
                    }`}
                  />
                </div>
              )}
              {errors.family && (
                <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                  {errors.family}
                </p>
              )}
            </div>

            {/* Species + Add Preset */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="id-species-select"
                  className="block text-sm font-semibold text-stone-800"
                >
                  {t.idForm.species}
                </label>
                <button
                  type="button"
                  onClick={toggleAddSpeciesPanel}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-olive-700 hover:text-olive-900 transition"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.idForm.addSpeciesOption}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <select
                    id="id-species-select"
                    value={speciesSelect}
                    onChange={(e) => {
                      const nextSpecies = e.target.value;
                      setSpeciesSelect(nextSpecies);
                      if (errors.species) setErrors((prev) => ({ ...prev, species: undefined }));

                      // اگر خانواده مشخص نیست، از روی گونه ست کن
                      if (
                        nextSpecies !== NOT_IDENTIFIED &&
                        nextSpecies !== OTHER_SENTINEL &&
                        (familySelect === NOT_IDENTIFIED || familySelect === OTHER_SENTINEL)
                      ) {
                        const sp = speciesOptions.find((s) => s.scientificName === nextSpecies);
                        if (sp?.family) {
                          const famOpts = COMMON_FAMILIES_BY_ORDER[order] || [];
                          if (famOpts.includes(sp.family)) {
                            setFamilySelect(sp.family);
                            setFamilyCustom('');
                          } else {
                            setFamilySelect(OTHER_SENTINEL);
                            setFamilyCustom(sp.family);
                          }
                        }
                      }
                    }}
                    className={selectBase}
                  >
                    <option value={NOT_IDENTIFIED}>{t.idForm.notIdentified}</option>
                    {filteredSpeciesOptions.map((sp) => (
                      <option key={sp.id} value={sp.scientificName}>
                        {formatSpeciesOptionLabel(sp)}
                      </option>
                    ))}
                    <option value={OTHER_SENTINEL}>{t.idForm.otherOption}</option>
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                    aria-hidden="true"
                  />
                </div>

                {activeCustomSpecies && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveSpeciesOption(activeCustomSpecies.id);
                      setSpeciesSelect(NOT_IDENTIFIED);
                    }}
                    aria-label={t.idForm.removeSpeciesOption}
                    className="min-h-[42px] px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {showAddSpecies && (
                <div className="mt-2 p-3 rounded-xl bg-earth-50 border border-earth-200 space-y-2.5">
                  {/* Order for the new species */}
                  <div>
                    <label
                      htmlFor="new-species-order"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      {t.idForm.order}{' '}
                      <span className="text-red-600" aria-hidden="true">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="new-species-order"
                        value={newSpeciesOrder}
                        onChange={(e) => {
                          setNewSpeciesOrder(e.target.value as InsectOrder);
                          setNewSpeciesFamilySelect(NOT_IDENTIFIED);
                          setNewSpeciesFamilyCustom('');
                        }}
                        className={selectBase}
                      >
                        <option value="">{t.common.selectPlaceholder}</option>
                        {INSECT_ORDERS.map((ord) => (
                          <option key={ord} value={ord}>
                            {ord}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  {/* Family for the new species */}
                  <div>
                    <label
                      htmlFor="new-species-family"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      {t.idForm.family}
                    </label>
                    <div className="relative">
                      <select
                        id="new-species-family"
                        value={newSpeciesFamilySelect}
                        onChange={(e) => {
                          setNewSpeciesFamilySelect(e.target.value);
                          if (e.target.value !== OTHER_SENTINEL) {
                            setNewSpeciesFamilyCustom('');
                          }
                        }}
                        className={selectBase}
                      >
                        <option value={NOT_IDENTIFIED}>{t.idForm.notIdentified}</option>
                        {newSpeciesFamilyOptions.map((fam) => (
                          <option key={fam} value={fam}>
                            {fam}
                          </option>
                        ))}
                        <option value={OTHER_SENTINEL}>{t.idForm.otherOption}</option>
                      </select>
                      <ChevronDown
                        className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                        aria-hidden="true"
                      />
                    </div>
                    {newSpeciesFamilySelect === OTHER_SENTINEL && (
                      <input
                        type="text"
                        dir={newSpeciesFamilyCustom ? 'ltr' : 'auto'}
                        value={newSpeciesFamilyCustom}
                        onChange={(e) => setNewSpeciesFamilyCustom(e.target.value)}
                        placeholder={t.idForm.familyOtherPlaceholder}
                        className={`${inputBase} text-start mt-2`}
                      />
                    )}
                  </div>

                  {/* Scientific name */}
                  <div>
                    <label htmlFor="new-species-name" className="sr-only">
                      {t.idForm.newSpeciesNamePlaceholder}
                    </label>
                    <input
                      id="new-species-name"
                      type="text"
                      dir={newSpeciesName ? 'ltr' : 'auto'}
                      value={newSpeciesName}
                      onChange={(e) => {
                        setNewSpeciesName(e.target.value);
                        if (newSpeciesError) setNewSpeciesError('');
                      }}
                      placeholder={t.idForm.newSpeciesNamePlaceholder}
                      className={`${inputBase} text-start`}
                    />
                  </div>

                  {/* Common label */}
                  <div>
                    <label htmlFor="new-species-label" className="sr-only">
                      {t.idForm.newSpeciesLabelPlaceholder}
                    </label>
                    <input
                      id="new-species-label"
                      type="text"
                      value={newSpeciesLabel}
                      onChange={(e) => setNewSpeciesLabel(e.target.value)}
                      placeholder={t.idForm.newSpeciesLabelPlaceholder}
                      className={inputBase}
                    />
                  </div>

                  {newSpeciesError && (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {newSpeciesError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddSpecies(false);
                        setNewSpeciesError('');
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium text-stone-700 hover:bg-earth-100"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomSpecies}
                      className="min-h-[34px] px-3.5 py-1 rounded-lg bg-olive-600 hover:bg-olive-700 text-white text-xs font-semibold"
                    >
                      {t.common.add}
                    </button>
                  </div>
                </div>
              )}

              {speciesSelect === OTHER_SENTINEL && (
                <div className="mt-2">
                  <label htmlFor="id-species-custom" className="sr-only">
                    {t.idForm.speciesOtherPlaceholder}
                  </label>
                  <input
                    id="id-species-custom"
                    type="text"
                    dir={speciesCustom ? 'ltr' : 'auto'}
                    aria-invalid={Boolean(errors.species)}
                    value={speciesCustom}
                    onChange={(e) => {
                      setSpeciesCustom(e.target.value);
                      if (errors.species) {
                        setErrors((prev) => ({ ...prev, species: undefined }));
                      }
                    }}
                    placeholder={t.idForm.speciesOtherPlaceholder}
                    className={`${inputBase} text-start ${
                      errors.species ? 'border-red-500' : ''
                    }`}
                  />
                </div>
              )}
              {errors.species && (
                <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                  {errors.species}
                </p>
              )}
            </div>
          </div>

          {/* Body_Parts_Used */}
          <fieldset>
            <legend className="block text-sm font-semibold text-stone-800 mb-2">
              {t.idForm.bodyParts}{' '}
              <span className="text-red-600" aria-hidden="true">
                {t.common.required}
              </span>
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {BODY_PARTS.map((part) => {
                const checked = bodyParts.includes(part);
                return (
                  <label
                    key={part}
                    className={`cursor-pointer min-h-[42px] flex items-center gap-2 px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium transition ${
                      checked
                        ? 'border-olive-600 bg-olive-50 text-olive-900'
                        : 'border-earth-200 bg-white text-stone-700 hover:bg-earth-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBodyPart(part)}
                      className="accent-olive-600 w-4 h-4 shrink-0"
                    />
                    <span className="truncate">{part}</span>
                  </label>
                );
              })}
            </div>
            {errors.body_parts_used && (
              <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                {errors.body_parts_used}
              </p>
            )}
          </fieldset>

          {/* Fragments Photo Upload */}
          <div>
            <span className="block text-sm font-semibold text-stone-800 mb-1.5">
              {t.idForm.photo}
            </span>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border border-dashed border-earth-200 bg-earth-50/70">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
                id="id-photo-input"
              />
              {!photoBase64 ? (
                <label
                  htmlFor="id-photo-input"
                  className="cursor-pointer min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-earth-200 text-stone-800 hover:bg-earth-100 text-sm font-medium transition whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 text-olive-600" aria-hidden="true" />
                  <span>{t.idForm.uploadPhoto}</span>
                </label>
              ) : (
                <div className="flex items-center gap-4">
                  <img
                    src={photoBase64}
                    alt="Fragments Preview"
                    className="w-20 h-20 object-cover rounded-lg border border-earth-200"
                  />
                  <button
                    type="button"
                    onClick={removePhoto}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 text-xs font-semibold transition whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t.idForm.removePhoto}</span>
                  </button>
                </div>
              )}
              <p className="text-xs text-stone-500">{t.idForm.photoHint}</p>
            </div>
            {errors.photo && (
              <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                {errors.photo}
              </p>
            )}
          </div>

          {/* MNI & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="id-mni-input"
                className="block text-sm font-semibold text-stone-800 mb-1.5"
              >
                {t.idForm.mni}
              </label>
              <input
                id="id-mni-input"
                type="number"
                min="0"
                step="1"
                dir="ltr"
                aria-invalid={Boolean(errors.mni)}
                value={mni}
                onChange={(e) => {
                  setMni(e.target.value);
                  if (errors.mni) {
                    setErrors((prev) => ({ ...prev, mni: undefined }));
                  }
                }}
                placeholder="1"
                className={`${inputBase} font-mono tabular-nums ${
                  errors.mni ? 'border-red-500' : ''
                }`}
              />
              <p className="text-xs text-stone-500 mt-1.5 leading-relaxed">
                {t.idForm.mniHint}
              </p>
              {errors.mni && (
                <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                  {errors.mni}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="id-notes-input"
                className="block text-sm font-semibold text-stone-800 mb-1.5"
              >
                {t.common.notes}
              </label>
              <textarea
                id="id-notes-input"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.common.notesPlaceholder}
                className={inputBase}
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-earth-100">
            <button
              type="button"
              onClick={resetTaxonFields}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-earth-200 text-stone-700 hover:bg-earth-50 text-sm font-medium transition whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-600"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{t.common.resetForm}</span>
            </button>

            <button
              type="submit"
              className="min-h-[42px] inline-flex items-center gap-2 px-6 py-2 rounded-lg bg-olive-600 hover:bg-olive-700 text-white text-sm font-semibold transition whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-600"
            >
              {editingId ? (
                <Save className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PlusCircle className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{editingId ? t.idForm.updateBtn : t.idForm.addBtn}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Identifications Table for This Pellet */}
      <section
        aria-labelledby="pellet-entries-heading"
        className="bg-white rounded-xl border border-earth-200 p-5 sm:p-6 shadow-xs"
      >
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h3
            id="pellet-entries-heading"
            className="text-base sm:text-lg font-bold text-stone-900"
          >
            {t.idForm.listTitle} ·{' '}
            <span className="font-mono tabular-nums text-olive-700">
              {pellet.pellet_id}
            </span>
          </h3>
          <span className="text-sm font-mono tabular-nums text-stone-500">
            {entriesForPellet.length}
          </span>
        </div>

        {entriesForPellet.length === 0 ? (
          <p className="text-sm text-stone-500 py-8 text-center">
            {t.idForm.noEntriesForPellet}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-earth-200 bg-earth-50 text-stone-600 text-xs font-semibold">
                  <th className="p-3 text-start">{t.idForm.order}</th>
                  <th className="p-3 text-start">{t.idForm.family}</th>
                  <th className="p-3 text-start">{t.idForm.species}</th>
                  <th className="p-3 text-start">{t.idForm.bodyParts}</th>
                  <th className="p-3 text-start">{t.idForm.mni}</th>
                  <th className="p-3 text-start">{t.exportView.photoCol}</th>
                  <th className="p-3 text-start">{t.common.notes}</th>
                  <th className="p-3 text-center">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-earth-100">
                {entriesForPellet.map((item) => (
                  <tr key={item.id} className="hover:bg-olive-50/40">
                    <td className="p-3 font-semibold text-olive-900">{item.order}</td>
                    <td className="p-3 text-stone-800">{item.family}</td>
                    <td className="p-3 italic text-stone-800">{item.species}</td>
                    <td className="p-3 text-stone-700 text-xs">
                      {item.body_parts_used.join(' · ')}
                    </td>
                    <td className="p-3 font-mono tabular-nums font-semibold text-stone-900">
                      {item.mni ?? '-'}
                    </td>
                    <td className="p-3">
                      {item.photo_base64 ? (
                        <button
                          type="button"
                          onClick={() => setPreviewImg(item.photo_base64)}
                          aria-label={`${t.exportView.photoCol} ${item.order} ${item.species}`}
                          className="block rounded-md focus-visible:outline-2 focus-visible:outline-olive-600"
                        >
                          <img
                            src={item.photo_base64}
                            alt={`${item.order} fragments`}
                            className="w-10 h-10 rounded-md object-cover border border-earth-200"
                          />
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">
                          {t.exportView.noPhoto}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-stone-600 max-w-xs truncate">
                      {item.notes || '-'}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="p-2 rounded-lg text-olive-700 hover:bg-olive-100 transition"
                          aria-label={`${t.common.edit} ${item.order} ${item.species}`}
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteEntry(item.id);
                            if (editingId === item.id) resetTaxonFields();
                            onNotify('info', t.idForm.successDeleted);
                          }}
                          className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition"
                          aria-label={`${t.common.delete} ${item.order} ${item.species}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.exportView.photoCol}
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full flex flex-col items-end gap-2"
          >
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              aria-label={t.common.close}
              className="p-2 rounded-lg bg-white text-stone-900 hover:bg-stone-100"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
            <img
              src={previewImg}
              alt="Specimen Preview"
              className="w-full max-h-[80vh] object-contain rounded-xl border border-white/20 bg-stone-900"
            />
          </div>
        </div>
      )}
    </div>
  );
};