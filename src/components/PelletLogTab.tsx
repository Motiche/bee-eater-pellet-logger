import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  COLONY_SITES,
  PELLET_CONDITIONS,
  type ColonySite,
  type DatePresetOption,
  type IdentificationEntry,
  type Language,
  type PelletCondition,
  type PelletLog,
} from '../types';
import type { TranslationSet } from '../i18n';
import {
  compressImageToBase64,
  generateUUID,
  getTodayDateString,
  synthesizePelletId,
} from '../utils/helpers';
import { validatePelletForm, type PelletFormErrors } from '../utils/validation';
import { ConfirmModal } from './ConfirmModal';

interface PelletLogTabProps {
  t: TranslationSet;
  lang: Language;
  pellets: PelletLog[];
  identifications: IdentificationEntry[];
  dateOptions: DatePresetOption[];
  openFormTrigger: number;
  editingPellet: PelletLog | null;
  onAddDateOption: (value: string) => {
    created: DatePresetOption | null;
    reason?: 'empty' | 'duplicate';
  };
  onRemoveDateOption: (id: string) => void;
  onSavePellet: (pellet: PelletLog) => boolean;
  onUpdatePellet: (originalPelletId: string, updatedPellet: PelletLog) => boolean;
  onStartEditPellet: (pellet: PelletLog) => void;
  onCancelEditPellet: () => void;
  onOpenPellet: (pelletId: string) => void;
  onDeletePellet: (pelletId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const PelletLogTab: React.FC<PelletLogTabProps> = ({
  t,
  lang,
  pellets,
  identifications,
  dateOptions,
  openFormTrigger,
  editingPellet,
  onAddDateOption,
  onRemoveDateOption,
  onSavePellet,
  onUpdatePellet,
  onStartEditPellet,
  onCancelEditPellet,
  onOpenPellet,
  onDeletePellet,
  onNotify,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(
    () => Boolean(editingPellet) || pellets.length === 0
  );
  const [dateCollected, setDateCollected] = useState(
    () => editingPellet?.date_collected || dateOptions[0]?.value || getTodayDateString()
  );
  const [colonySite, setColonySite] = useState<ColonySite | ''>(
    () => editingPellet?.colony_site || ''
  );
  const [pelletId, setPelletId] = useState(() => editingPellet?.pellet_id || '');
  const [isManualId, setIsManualId] = useState(() => Boolean(editingPellet));

  const [pelletCondition, setPelletCondition] = useState<PelletCondition | ''>(
    () => editingPellet?.pellet_condition ?? 'Intact'
  );
  const [lengthMm, setLengthMm] = useState(() =>
    editingPellet?.length_mm != null ? String(editingPellet.length_mm) : ''
  );
  const [diameterMm, setDiameterMm] = useState(() =>
    editingPellet?.diameter_mm != null ? String(editingPellet.diameter_mm) : ''
  );
  const [weightGDry, setWeightGDry] = useState(() =>
    editingPellet ? String(editingPellet.weight_g_dry) : ''
  );
  const [photoBase64, setPhotoBase64] = useState(
    () => editingPellet?.photo_base64 || ''
  );
  const [notes, setNotes] = useState(() => editingPellet?.notes || '');
  const [errors, setErrors] = useState<PelletFormErrors>({});

  const [showAddDate, setShowAddDate] = useState(false);
  const [newDateValue, setNewDateValue] = useState(() => getTodayDateString());
  const [newDateError, setNewDateError] = useState('');

  const [pelletToDelete, setPelletToDelete] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveDateOptions = useMemo(() => {
    if (
      editingPellet?.date_collected &&
      !dateOptions.some((o) => o.value === editingPellet.date_collected)
    ) {
      return [
        {
          id: `existing_${editingPellet.date_collected}`,
          value: editingPellet.date_collected,
          isCustom: false,
        },
        ...dateOptions,
      ];
    }
    return dateOptions;
  }, [dateOptions, editingPellet]);

  useEffect(() => {
    if (editingPellet) {
      setIsFormOpen(true);
      setIsManualId(true);
      setPelletId(editingPellet.pellet_id);
      setDateCollected(
        editingPellet.date_collected || dateOptions[0]?.value || getTodayDateString()
      );
      setColonySite(editingPellet.colony_site);
      setPelletCondition(editingPellet.pellet_condition);
      setLengthMm(
        editingPellet.length_mm !== null ? String(editingPellet.length_mm) : ''
      );
      setDiameterMm(
        editingPellet.diameter_mm !== null ? String(editingPellet.diameter_mm) : ''
      );
      setWeightGDry(String(editingPellet.weight_g_dry));
      setPhotoBase64(editingPellet.photo_base64 || '');
      setNotes(editingPellet.notes || '');
      setErrors({});
    }
  }, [editingPellet, dateOptions]);

  useEffect(() => {
    if (openFormTrigger > 0 && !editingPellet) {
      setIsFormOpen(true);
    }
  }, [openFormTrigger, editingPellet]);

  useEffect(() => {
    if (pellets.length === 0) {
      setIsFormOpen(true);
    }
  }, [pellets.length]);

  useEffect(() => {
    if (
      effectiveDateOptions.length > 0 &&
      !effectiveDateOptions.some((o) => o.value === dateCollected)
    ) {
      setDateCollected(effectiveDateOptions[0].value);
    }
  }, [effectiveDateOptions, dateCollected]);

  const activeDateOption = useMemo(
    () => effectiveDateOptions.find((o) => o.value === dateCollected),
    [effectiveDateOptions, dateCollected]
  );

  const idCountByPellet = useMemo(() => {
    const map = new Map<string, number>();
    identifications.forEach((entry) => {
      map.set(entry.pellet_id, (map.get(entry.pellet_id) || 0) + 1);
    });
    return map;
  }, [identifications]);

  const otherPelletsForSynthesis = useMemo(
    () =>
      editingPellet
        ? pellets.filter((p) => p.id !== editingPellet.id)
        : pellets,
    [pellets, editingPellet]
  );

  // Auto-synthesize Pellet_ID from Colony_Site + Date_Collected unless manually edited
  useEffect(() => {
    if (isManualId) return;
    if (!colonySite) {
      setPelletId('');
      return;
    }
    const synthesized = synthesizePelletId(
      colonySite,
      dateCollected,
      otherPelletsForSynthesis
    );
    setPelletId(synthesized);
    setErrors((prev) => ({ ...prev, pellet_id: undefined }));
  }, [colonySite, dateCollected, otherPelletsForSynthesis, isManualId]);

  const handleRegenerateId = () => {
    setIsManualId(false);
    if (!colonySite) return;
    const synthesized = synthesizePelletId(
      colonySite,
      dateCollected,
      otherPelletsForSynthesis
    );
    setPelletId(synthesized);
    setErrors((prev) => ({ ...prev, pellet_id: undefined }));
  };

  const resetForm = () => {
    setIsManualId(false);
    setPelletId('');
    setDateCollected(dateOptions[0]?.value || getTodayDateString());
    setColonySite('');
    setPelletCondition('Intact');
    setLengthMm('');
    setDiameterMm('');
    setWeightGDry('');
    setPhotoBase64('');
    setNotes('');
    setErrors({});
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddCustomDate = () => {
    const trimmed = newDateValue.trim();
    if (!trimmed) {
      setNewDateError(t.pelletForm.errNewDateEmpty);
      return;
    }
    const result = onAddDateOption(trimmed);
    if (result.reason === 'empty') {
      setNewDateError(t.pelletForm.errNewDateEmpty);
      return;
    }
    if (result.reason === 'duplicate') {
      setDateCollected(trimmed);
      setShowAddDate(false);
      setNewDateError('');
      onNotify('info', t.pelletForm.dateOptionExists);
      return;
    }
    if (result.created) {
      setDateCollected(result.created.value);
      setNewDateError('');
      setShowAddDate(false);
      onNotify('success', t.pelletForm.dateOptionAdded);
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
      setErrors((prev) => ({ ...prev, photo: t.pelletForm.errPhotoSize }));
      onNotify('error', t.pelletForm.errPhotoSize);
    }
  };

  const removePhoto = () => {
    setPhotoBase64('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCancelEdit = () => {
    resetForm();
    setIsFormOpen(false);
    onCancelEditPellet();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validatePelletForm(
      {
        pelletId,
        dateCollected,
        colonySite,
        lengthMm,
        diameterMm,
        weightGDry,
      },
      pellets,
      t,
      editingPellet?.id
    );

    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      if (validationErrors.pellet_id === t.pelletForm.errIdDuplicate) {
        onNotify('error', t.pelletForm.errIdDuplicate);
      }
      return;
    }

    if (editingPellet) {
      const updatedPellet: PelletLog = {
        ...editingPellet,
        pellet_id: pelletId.trim(),
        date_collected: dateCollected,
        colony_site: colonySite as ColonySite,
        pellet_condition: pelletCondition,
        length_mm: lengthMm !== '' ? Number(lengthMm) : null,
        diameter_mm: diameterMm !== '' ? Number(diameterMm) : null,
        weight_g_dry: Number(weightGDry),
        photo_base64: photoBase64,
        notes: notes.trim(),
      };
      const ok = onUpdatePellet(editingPellet.pellet_id, updatedPellet);
      if (ok) {
        onNotify('success', t.pelletForm.successUpdated);
        resetForm();
        setIsFormOpen(false);
      }
      return;
    }

    const newPellet: PelletLog = {
      id: generateUUID(),
      pellet_id: pelletId.trim(),
      date_collected: dateCollected,
      colony_site: colonySite as ColonySite,
      pellet_condition: pelletCondition,
      length_mm: lengthMm !== '' ? Number(lengthMm) : null,
      diameter_mm: diameterMm !== '' ? Number(diameterMm) : null,
      weight_g_dry: Number(weightGDry),
      photo_base64: photoBase64,
      notes: notes.trim(),
      created_at: new Date().toISOString(),
    };

    const ok = onSavePellet(newPellet);
    if (ok) {
      onNotify('success', t.pelletForm.successSaved);
      resetForm();
      setIsFormOpen(false);
    }
  };

  const inputBase =
    'w-full min-h-[42px] rounded-lg border border-earth-200 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-olive-600 focus:outline-none focus:ring-2 focus:ring-olive-500/20 transition';
  const selectBase = `${inputBase} appearance-none pe-9 cursor-pointer`;

  const NextArrow = lang === 'fa' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-6">
      {/* Pellet List Header & Cards (Primary View when pellets exist and not editing) */}
      {pellets.length > 0 && !editingPellet && (
        <section aria-labelledby="pellet-cards-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="pellet-cards-heading"
                className="text-xl font-bold text-olive-900 flex items-center gap-2"
              >
                <span>{t.pelletForm.listSectionTitle}</span>
                <span className="text-sm font-mono tabular-nums font-semibold px-2.5 py-0.5 rounded-md bg-olive-100 text-olive-800">
                  {pellets.length}
                </span>
              </h2>
              <p className="text-sm text-stone-600 mt-0.5">
                {t.pelletForm.listSectionHint}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isFormOpen) {
                  setIsFormOpen(false);
                } else {
                  resetForm();
                  setIsFormOpen(true);
                }
              }}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                isFormOpen
                  ? 'border border-earth-200 bg-white text-stone-700 hover:bg-earth-50'
                  : 'bg-olive-600 hover:bg-olive-700 text-white shadow-xs'
              }`}
            >
              {isFormOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {isFormOpen
                  ? t.pelletForm.hideFormToggle
                  : t.pelletForm.newPelletToggle}
              </span>
            </button>
          </div>

          {!isFormOpen && (
            <div
              data-testid="pellet-card-list"
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {pellets.map((p) => {
                const idCount = idCountByPellet.get(p.pellet_id) || 0;
                return (
                  <div
                    key={p.id}
                    className="relative flex items-stretch rounded-xl border border-earth-200 bg-white hover:border-olive-500 hover:shadow-md transition-all overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPellet(p.pellet_id)}
                      aria-label={`${t.pelletForm.openIdAction} ${p.pellet_id}`}
                      className="flex-1 min-w-0 flex items-stretch gap-3.5 sm:gap-4 p-3.5 sm:p-4 text-start group focus-visible:outline-2 focus-visible:outline-olive-600"
                    >
                      {/* Side Thumbnail Photo */}
                      <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-xl overflow-hidden border border-earth-200 bg-earth-50 flex flex-col items-center justify-center text-stone-400">
                        {p.photo_base64 ? (
                          <img
                            src={p.photo_base64}
                            alt={p.pellet_id}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1 p-2 text-center">
                            <Feather
                              className="w-6 h-6 text-olive-400"
                              aria-hidden="true"
                            />
                            <span className="text-[11px] font-medium text-stone-400">
                              {t.exportView.noPhoto}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Pellet Info & Identification CTA */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pe-16">
                            <span className="font-mono tabular-nums font-bold text-base sm:text-lg text-olive-900 truncate">
                              {p.pellet_id}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${
                                idCount > 0
                                  ? 'bg-olive-100 text-olive-800'
                                  : 'bg-earth-100 text-earth-800'
                              }`}
                            >
                              {idCount > 0
                                ? `${idCount} ${t.pelletForm.identifiedBadge}`
                                : t.pelletForm.pendingIdBadge}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-stone-600">
                            <span className="inline-flex items-center gap-1">
                              <MapPin
                                className="w-3.5 h-3.5 text-olive-600 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{p.colony_site}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Calendar
                                className="w-3.5 h-3.5 text-earth-600 shrink-0"
                                aria-hidden="true"
                              />
                              <span dir="ltr">{p.date_collected}</span>
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-earth-100 flex items-center justify-between gap-2 text-xs">
                          <div className="text-stone-500 font-mono tabular-nums truncate flex items-center gap-1.5">
                            <span dir="ltr" className="font-semibold text-stone-700">
                              {p.weight_g_dry} g
                            </span>
                            {p.pellet_condition ? <span>· {p.pellet_condition}</span> : null}
                            {p.length_mm && p.diameter_mm ? (
                              <span dir="ltr">· {p.length_mm}×{p.diameter_mm} mm</span>
                            ) : null}
                          </div>

                          <span className="inline-flex items-center gap-1 font-sans font-semibold text-olive-700 group-hover:text-olive-900 whitespace-nowrap shrink-0">
                            <span>{t.pelletForm.openIdAction}</span>
                            <NextArrow
                              className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5"
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Card Edit & Delete Buttons (siblings, never nested) */}
                    <div className="absolute top-3 end-3 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartEditPellet(p)}
                        aria-label={`${t.common.edit} ${p.pellet_id}`}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-olive-700 hover:bg-olive-50 transition"
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPelletToDelete(p.pellet_id)}
                        aria-label={`${t.common.delete} ${p.pellet_id}`}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Registration / Edit Form */}
      {isFormOpen && (
        <section
          aria-labelledby="pellet-form-heading"
          className="bg-white rounded-xl border border-earth-200 p-5 sm:p-8 shadow-xs"
        >
          <div className="mb-6 pb-4 border-b border-earth-100 flex items-start justify-between gap-3">
            <div>
              <h2
                id="pellet-form-heading"
                className="text-xl font-bold text-olive-900 text-balance"
              >
                {editingPellet ? t.pelletForm.editTitle : t.pelletForm.title}
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                {editingPellet ? t.pelletForm.editSubtitle : t.pelletForm.subtitle}
              </p>
            </div>
            {(pellets.length > 0 || editingPellet) && (
              <button
                type="button"
                onClick={editingPellet ? handleCancelEdit : () => setIsFormOpen(false)}
                aria-label={
                  editingPellet
                    ? t.pelletForm.cancelEditBtn
                    : t.pelletForm.hideFormToggle
                }
                className="p-2 rounded-lg text-stone-500 hover:bg-earth-100 transition shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {/* Colony_Site & Limited Preset Date_Collected */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Colony_Site */}
              <div>
                <label
                  htmlFor="colony-site-select"
                  className="block text-sm font-semibold text-stone-800 mb-1.5"
                >
                  {t.pelletForm.colonySite}{' '}
                  <span className="text-red-600" aria-hidden="true">
                    {t.common.required}
                  </span>
                </label>
                <div className="relative">
                  <select
                    id="colony-site-select"
                    required
                    aria-invalid={Boolean(errors.colony_site)}
                    value={colonySite}
                    onChange={(e) => {
                      setColonySite(e.target.value as ColonySite);
                      if (errors.colony_site) {
                        setErrors((prev) => ({ ...prev, colony_site: undefined }));
                      }
                    }}
                    className={`${selectBase} ${errors.colony_site ? 'border-red-500' : ''}`}
                  >
                    <option value="">{t.common.selectPlaceholder}</option>
                    {COLONY_SITES.map((site) => (
                      <option key={site} value={site}>
                        {site}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                    aria-hidden="true"
                  />
                </div>
                {errors.colony_site && (
                  <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                    {errors.colony_site}
                  </p>
                )}
              </div>

              {/* Date_Collected from Limited Presets + Add Option */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="date-collected-select"
                    className="block text-sm font-semibold text-stone-800"
                  >
                    {t.pelletForm.dateCollected}{' '}
                    <span className="text-red-600" aria-hidden="true">
                      {t.common.required}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddDate((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-olive-700 hover:text-olive-900 transition"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.pelletForm.addDateOption}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <select
                      id="date-collected-select"
                      dir="ltr"
                      required
                      aria-invalid={Boolean(errors.date_collected)}
                      value={dateCollected}
                      onChange={(e) => {
                        setDateCollected(e.target.value);
                        if (errors.date_collected) {
                          setErrors((prev) => ({
                            ...prev,
                            date_collected: undefined,
                          }));
                        }
                      }}
                      className={`${selectBase} font-mono tabular-nums ${
                        errors.date_collected ? 'border-red-500' : ''
                      }`}
                    >
                      {effectiveDateOptions.map((opt) => (
                        <option key={opt.id} value={opt.value}>
                          {opt.value}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                      aria-hidden="true"
                    />
                  </div>

                  {activeDateOption?.isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveDateOption(activeDateOption.id);
                        const nextOpt = effectiveDateOptions.find(
                          (o) => o.id !== activeDateOption.id
                        );
                        setDateCollected(nextOpt?.value || '');
                      }}
                      aria-label={t.pelletForm.removeDateOption}
                      className="min-h-[42px] px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {errors.date_collected && (
                  <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                    {errors.date_collected}
                  </p>
                )}
              </div>
            </div>

            {/* Inline Add Date Option */}
            {showAddDate && (
              <div className="p-4 rounded-xl bg-earth-50 border border-earth-200 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="flex-1">
                    <label htmlFor="new-date-input" className="sr-only">
                      {t.pelletForm.newDatePlaceholder}
                    </label>
                    <input
                      id="new-date-input"
                      type="date"
                      dir="ltr"
                      value={newDateValue}
                      onChange={(e) => {
                        setNewDateValue(e.target.value);
                        if (newDateError) setNewDateError('');
                      }}
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddDate(false);
                        setNewDateError('');
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-stone-700 hover:bg-earth-100"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomDate}
                      className="min-h-[40px] px-4 py-1.5 rounded-lg bg-olive-600 hover:bg-olive-700 text-white text-xs font-semibold"
                    >
                      {t.common.add}
                    </button>
                  </div>
                </div>
                {newDateError && (
                  <p role="alert" className="text-xs text-red-700 font-medium">
                    {newDateError}
                  </p>
                )}
              </div>
            )}

            {/* Auto-Synthesized Pellet_ID Bar */}
            <div className="p-4 rounded-xl bg-olive-50/70 border border-olive-200">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="pellet-id-input"
                  className="text-sm font-semibold text-olive-900"
                >
                  {t.pelletForm.pelletId}{' '}
                  <span className="text-red-600" aria-hidden="true">
                    {t.common.required}
                  </span>
                </label>
                <span className="text-xs text-olive-700 font-medium">
                  {t.pelletForm.autoGeneratedBadge}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="pellet-id-input"
                  type="text"
                  dir={pelletId ? 'ltr' : 'auto'}
                  required
                  aria-invalid={Boolean(errors.pellet_id)}
                  value={pelletId}
                  onChange={(e) => {
                    setIsManualId(true);
                    setPelletId(e.target.value);
                    if (errors.pellet_id) {
                      setErrors((prev) => ({ ...prev, pellet_id: undefined }));
                    }
                  }}
                  placeholder={t.pelletForm.pelletIdPlaceholder}
                  className={`${inputBase} font-mono font-semibold tabular-nums text-start bg-white ${
                    errors.pellet_id ? 'border-red-500' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={handleRegenerateId}
                  title={t.pelletForm.regenerateId}
                  aria-label={t.pelletForm.regenerateId}
                  className="min-h-[42px] px-3 rounded-lg border border-olive-200 bg-white text-olive-800 hover:bg-olive-100 transition shrink-0"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {errors.pellet_id && (
                <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                  {errors.pellet_id}
                </p>
              )}
            </div>

            {/* Pellet_Condition */}
            <fieldset>
              <legend className="block text-sm font-semibold text-stone-800 mb-2">
                {t.pelletForm.condition}
              </legend>
              <div className="flex flex-wrap gap-3">
                {PELLET_CONDITIONS.map((cond) => {
                  const active = pelletCondition === cond;
                  return (
                    <label
                      key={cond}
                      className={`cursor-pointer min-h-[42px] flex items-center gap-2.5 px-4 py-2 rounded-lg border text-sm font-medium transition ${
                        active
                          ? 'border-olive-600 bg-olive-50 text-olive-900'
                          : 'border-earth-200 bg-white text-stone-700 hover:bg-earth-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="pellet_condition"
                        value={cond}
                        checked={active}
                        onChange={() => setPelletCondition(cond)}
                        className="accent-olive-600 w-4 h-4"
                      />
                      <span>{cond}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Dimensions & Weight */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div>
                <label
                  htmlFor="length-mm-input"
                  className="block text-sm font-semibold text-stone-800 mb-1.5"
                >
                  {t.pelletForm.lengthMm}
                </label>
                <input
                  id="length-mm-input"
                  type="number"
                  step="0.1"
                  min="0"
                  dir="ltr"
                  aria-invalid={Boolean(errors.length_mm)}
                  value={lengthMm}
                  onChange={(e) => {
                    setLengthMm(e.target.value);
                    if (errors.length_mm) {
                      setErrors((prev) => ({ ...prev, length_mm: undefined }));
                    }
                  }}
                  placeholder="0.0"
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.length_mm ? 'border-red-500' : ''
                  }`}
                />
                {errors.length_mm && (
                  <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                    {errors.length_mm}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="diameter-mm-input"
                  className="block text-sm font-semibold text-stone-800 mb-1.5"
                >
                  {t.pelletForm.diameterMm}
                </label>
                <input
                  id="diameter-mm-input"
                  type="number"
                  step="0.1"
                  min="0"
                  dir="ltr"
                  aria-invalid={Boolean(errors.diameter_mm)}
                  value={diameterMm}
                  onChange={(e) => {
                    setDiameterMm(e.target.value);
                    if (errors.diameter_mm) {
                      setErrors((prev) => ({ ...prev, diameter_mm: undefined }));
                    }
                  }}
                  placeholder="0.0"
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.diameter_mm ? 'border-red-500' : ''
                  }`}
                />
                {errors.diameter_mm && (
                  <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                    {errors.diameter_mm}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="weight-g-dry-input"
                  className="block text-sm font-semibold text-stone-800 mb-1.5"
                >
                  {t.pelletForm.weightGDry}{' '}
                  <span className="text-red-600" aria-hidden="true">
                    {t.common.required}
                  </span>
                </label>
                <input
                  id="weight-g-dry-input"
                  type="number"
                  step="0.001"
                  min="0"
                  dir="ltr"
                  required
                  aria-invalid={Boolean(errors.weight_g_dry)}
                  value={weightGDry}
                  onChange={(e) => {
                    setWeightGDry(e.target.value);
                    if (errors.weight_g_dry) {
                      setErrors((prev) => ({ ...prev, weight_g_dry: undefined }));
                    }
                  }}
                  placeholder="0.00"
                  className={`${inputBase} font-mono tabular-nums ${
                    errors.weight_g_dry ? 'border-red-500' : ''
                  }`}
                />
                {errors.weight_g_dry && (
                  <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                    {errors.weight_g_dry}
                  </p>
                )}
              </div>
            </div>

            {/* Photo Upload */}
            <div>
              <span className="block text-sm font-semibold text-stone-800 mb-1.5">
                {t.pelletForm.photo}
              </span>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border border-dashed border-earth-200 bg-earth-50/70">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoChange}
                  className="hidden"
                  id="pellet-photo-input"
                />
                {!photoBase64 ? (
                  <label
                    htmlFor="pellet-photo-input"
                    className="cursor-pointer min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-earth-200 text-stone-800 hover:bg-earth-100 text-sm font-medium transition whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4 text-olive-600" aria-hidden="true" />
                    <span>{t.pelletForm.uploadPhoto}</span>
                  </label>
                ) : (
                  <div className="flex items-center gap-4">
                    <img
                      src={photoBase64}
                      alt="Pellet Preview"
                      className="w-20 h-20 object-cover rounded-lg border border-earth-200"
                    />
                    <button
                      type="button"
                      onClick={removePhoto}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 text-xs font-semibold transition whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>{t.pelletForm.removePhoto}</span>
                    </button>
                  </div>
                )}
                <p className="text-xs text-stone-500">{t.pelletForm.photoHint}</p>
              </div>
              {errors.photo && (
                <p role="alert" className="text-xs text-red-700 mt-1.5 font-medium">
                  {errors.photo}
                </p>
              )}
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="pellet-notes-input"
                className="block text-sm font-semibold text-stone-800 mb-1.5"
              >
                {t.common.notes}
              </label>
              <textarea
                id="pellet-notes-input"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.common.notesPlaceholder}
                className={inputBase}
              />
            </div>

            {/* Form Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-earth-100">
              {editingPellet ? (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-earth-200 text-stone-700 hover:bg-earth-50 text-sm font-medium transition whitespace-nowrap"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>{t.pelletForm.cancelEditBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-earth-200 text-stone-700 hover:bg-earth-50 text-sm font-medium transition whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-600"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>{t.common.resetForm}</span>
                </button>
              )}

              <button
                type="submit"
                className="min-h-[42px] inline-flex items-center gap-2 px-6 py-2 rounded-lg bg-olive-600 hover:bg-olive-700 text-white text-sm font-semibold transition whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-600"
              >
                {editingPellet ? (
                  <>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>{t.pelletForm.updateBtn}</span>
                  </>
                ) : (
                  <>
                    <span>{t.pelletForm.saveBtn}</span>
                    <NextArrow className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {pellets.length === 0 && (
        <div className="rounded-xl border border-dashed border-earth-200 bg-white/70 p-6 text-center text-stone-500">
          <p className="text-sm font-semibold text-stone-700">
            {t.pelletForm.emptyListTitle}
          </p>
          <p className="text-xs mt-1">{t.pelletForm.emptyListHint}</p>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pelletToDelete)}
        title={t.exportView.confirmDeletePelletTitle}
        message={t.exportView.confirmDeletePelletText}
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        onCancel={() => setPelletToDelete(null)}
        onConfirm={() => {
          if (pelletToDelete) {
            onDeletePellet(pelletToDelete);
            onNotify('info', t.exportView.pelletDeleted);
          }
          setPelletToDelete(null);
        }}
      />
    </div>
  );
};
