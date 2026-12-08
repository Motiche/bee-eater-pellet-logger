import { markBackupDone } from '../utils/storage';
import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronDown,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  INSECT_ORDERS,
  type DatePresetOption,
  type IdentificationEntry,
  type PelletLog,
  type SpeciesPresetOption,
} from '../types';
import type { TranslationSet } from '../i18n';
import { filterIdentifications } from '../utils/helpers';
import {
  exportExcelWithPhotosZip,
  exportToCsvBackup,
  exportToExcel,
  exportToJsonBackup,
  type ExcelLinkMode,
} from '../utils/export';
import { parseBackupJson } from '../utils/storage';
import { ConfirmModal } from './ConfirmModal';

interface ExportViewTabProps {
  t: TranslationSet;
  pellets: PelletLog[];
  identifications: IdentificationEntry[];
  dateOptions: DatePresetOption[];
  speciesOptions: SpeciesPresetOption[];
  onImportJson: (
    pellets: PelletLog[],
    ids: IdentificationEntry[],
    dateOptions?: DatePresetOption[],
    speciesOptions?: SpeciesPresetOption[]
  ) => void;
  onClearAll: () => void;
  onDeletePellet: (pelletId: string) => void;
  onOpenPellet: (pelletId: string) => void;
  onEditPellet: (pellet: PelletLog) => void;
  onEditIdentification: (entry: IdentificationEntry) => void;
  onGoToPelletTab: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ExportViewTab: React.FC<ExportViewTabProps> = ({
  t,
  pellets,
  identifications,
  dateOptions,
  speciesOptions,
  onImportJson,
  onClearAll,
  onDeletePellet,
  onOpenPellet,
  onEditPellet,
  onEditIdentification,
  onGoToPelletTab,
  onNotify,
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [embedPhotos, setEmbedPhotos] = useState(true);
  const [linkMode, setLinkMode] = useState<ExcelLinkMode>('sheet');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pelletToDelete, setPelletToDelete] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const totalPhotosCount = useMemo(() => {
    const pCount = pellets.filter((p) => Boolean(p.photo_base64)).length;
    const iCount = identifications.filter((e) => Boolean(e.photo_base64)).length;
    return pCount + iCount;
  }, [pellets, identifications]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPellets = useMemo(() => {
    if (!normalizedQuery) return pellets;
    return pellets.filter(
      (p) =>
        p.pellet_id.toLowerCase().includes(normalizedQuery) ||
        p.colony_site.toLowerCase().includes(normalizedQuery) ||
        p.date_collected.toLowerCase().includes(normalizedQuery) ||
        p.notes.toLowerCase().includes(normalizedQuery)
    );
  }, [pellets, normalizedQuery]);

  const availableSpecies = useMemo(() => {
    const base = orderFilter
      ? identifications.filter((e) => e.order === orderFilter)
      : identifications;
    return Array.from(new Set(base.map((e) => e.species))).sort();
  }, [identifications, orderFilter]);

  const filteredIdentifications = useMemo(
    () =>
      filterIdentifications(identifications, {
        searchQuery,
        orderFilter,
        speciesFilter,
      }),
    [identifications, searchQuery, orderFilter, speciesFilter]
  );

  const handleExcelExport = async () => {
    if (pellets.length === 0 && identifications.length === 0) {
      onNotify('info', t.exportView.errNoDataExport);
      return;
    }
    setIsExporting(true);
    try {
      await exportToExcel(pellets, identifications, {
        embedPhotos,
        linkMode,
      });
      onNotify('success', t.exportView.successExcel);
    } finally {
      setIsExporting(false);
    }
  };

  const handleZipExport = async () => {
    if (pellets.length === 0 && identifications.length === 0) {
      onNotify('info', t.exportView.errNoDataExport);
      return;
    }
    setIsExporting(true);
    try {
      await exportExcelWithPhotosZip(pellets, identifications, embedPhotos);
      onNotify('success', t.exportView.successZip);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCsvExport = () => {
    if (pellets.length === 0 && identifications.length === 0) {
      onNotify('info', t.exportView.errNoDataExport);
      return;
    }
    exportToCsvBackup(pellets, identifications);
    onNotify('success', t.exportView.successCsv);
  };

  const handleJsonExport = () => {
    if (pellets.length === 0 && identifications.length === 0) {
      onNotify('info', t.exportView.errNoDataExport);
      return;
    }
    exportToJsonBackup(pellets, identifications, dateOptions, speciesOptions);
    markBackupDone();  // ← این خط را اضافه کن
    onNotify('success', t.exportView.successJsonExport);
  };

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJson(reader.result as string);
        onImportJson(
          parsed.pellet_logs,
          parsed.identification_entries,
          parsed.date_options,
          parsed.species_options
        );
        onNotify('success', t.exportView.successImport);
      } catch {
        onNotify('error', t.exportView.errImport);
      } finally {
        if (jsonInputRef.current) jsonInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const selectFilterBase =
    'w-full min-h-[38px] appearance-none rounded-lg border border-earth-200 bg-white px-3 pe-8 py-1.5 text-xs sm:text-sm text-stone-800 focus:border-olive-600 focus:outline-none cursor-pointer';

  return (
    <div className="space-y-6">
      {/* Summary Totals, Excel Photo Options & Toolbar */}
      <div className="bg-white rounded-xl border border-earth-200 p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="grid grid-cols-3 gap-4 pb-5 border-b border-earth-100">
          <div className="flex flex-col justify-between">
            <p className="text-xs sm:text-sm text-stone-500 font-medium">
              {t.exportView.totalPellets}
            </p>
            <p
              data-testid="total-pellets-count"
              className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-olive-800 mt-1"
            >
              {pellets.length}
            </p>
          </div>
          <div className="flex flex-col justify-between">
            <p className="text-xs sm:text-sm text-stone-500 font-medium">
              {t.exportView.totalIds}
            </p>
            <p
              data-testid="total-identifications-count"
              className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-earth-700 mt-1"
            >
              {identifications.length}
            </p>
          </div>
          <div className="flex flex-col justify-between">
            <p className="text-xs sm:text-sm text-stone-500 font-medium">
              {t.exportView.totalPhotos}
            </p>
            <p
              data-testid="total-photos-count"
              className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-700 mt-1"
            >
              {totalPhotosCount}
            </p>
          </div>
        </div>

        {/* Excel Photo Options */}
        <div className="p-4 rounded-xl bg-earth-50/70 border border-earth-200 space-y-3">
          <h3 className="text-sm font-bold text-stone-800">
            {t.exportView.excelOptionsTitle}
          </h3>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={embedPhotos}
              onChange={(e) => setEmbedPhotos(e.target.checked)}
              className="accent-olive-600 w-4 h-4 mt-0.5 shrink-0"
            />
            <div>
              <span className="block text-sm font-semibold text-stone-800">
                {t.exportView.embedPhotosLabel}
              </span>
              <span className="block text-xs text-stone-500 mt-0.5">
                {t.exportView.embedPhotosHint}
              </span>
            </div>
          </label>

          <div className="pt-2 border-t border-earth-200/70 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5">
            <span className="text-xs font-semibold text-stone-700">
              {t.exportView.linkModeLabel}
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
              <input
                type="radio"
                name="excel-link-mode"
                checked={linkMode === 'sheet'}
                onChange={() => setLinkMode('sheet')}
                className="accent-olive-600 w-3.5 h-3.5"
              />
              <span>{t.exportView.linkModeSheet}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
              <input
                type="radio"
                name="excel-link-mode"
                checked={linkMode === 'files'}
                onChange={() => setLinkMode('files')}
                className="accent-olive-600 w-3.5 h-3.5"
              />
              <span>{t.exportView.linkModeFiles}</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleExcelExport}
            disabled={isExporting}
            className="col-span-2 sm:col-span-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-olive-600 hover:bg-olive-700 disabled:opacity-60 text-white text-sm font-semibold transition whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-600"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isExporting ? t.exportView.exportingExcel : t.exportView.exportExcel}
            </span>
          </button>

          <button
            type="button"
            onClick={handleZipExport}
            disabled={isExporting}
            className="col-span-2 sm:col-span-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-olive-800 hover:bg-olive-900 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition whitespace-nowrap"
          >
            <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.exportView.exportZip}</span>
          </button>

          <button
            type="button"
            onClick={handleCsvExport}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-earth-600 hover:bg-earth-700 text-white text-xs sm:text-sm font-medium transition whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.exportView.exportCsv}</span>
          </button>

          <button
            type="button"
            onClick={handleJsonExport}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg border border-earth-200 bg-earth-50 hover:bg-earth-100 text-stone-800 text-xs sm:text-sm font-medium transition whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.exportView.exportJson}</span>
          </button>

          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleJsonImport}
            className="hidden"
            id="import-json-input"
          />
          <label
            htmlFor="import-json-input"
            className="cursor-pointer min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg border border-olive-200 bg-olive-50 hover:bg-olive-100 text-olive-900 text-xs sm:text-sm font-medium transition whitespace-nowrap"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.exportView.importJson}</span>
          </label>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="sm:ms-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs sm:text-sm font-semibold transition whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.exportView.clearAll}</span>
          </button>
        </div>

        {(pellets.length > 0 || identifications.length > 0) && (
          <div className="relative">
            <label htmlFor="export-search-input" className="sr-only">
              {t.common.searchPlaceholder}
            </label>
            <Search
              className="w-4 h-4 text-stone-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="export-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="w-full min-h-[40px] rounded-lg border border-earth-200 bg-earth-50/50 ps-10 pe-4 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-olive-600 focus:bg-white focus:outline-none transition"
            />
          </div>
        )}
      </div>

      {/* Table 1: Pellet Logs */}
      <section
        aria-labelledby="all-pellets-heading"
        className="bg-white rounded-xl border border-earth-200 p-5 sm:p-6 shadow-xs"
      >
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h3 id="all-pellets-heading" className="text-lg font-bold text-olive-900">
            {t.exportView.pelletTableTitle}
          </h3>
          <span className="text-xs font-mono tabular-nums text-stone-500">
            {filteredPellets.length} / {pellets.length}
          </span>
        </div>

        {filteredPellets.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-stone-500">{t.common.noData}</p>
            {pellets.length === 0 && (
              <button
                type="button"
                onClick={onGoToPelletTab}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-olive-600 hover:bg-olive-700 text-white text-sm font-semibold transition"
              >
                {t.exportView.goToPelletLog}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-earth-200 bg-earth-50 text-stone-600 text-xs font-semibold">
                  <th className="p-3 text-start">Pellet_ID</th>
                  <th className="p-3 text-start">Date_Collected</th>
                  <th className="p-3 text-start">Colony_Site</th>
                  <th className="p-3 text-start">Pellet_Condition</th>
                  <th className="p-3 text-start">Length (mm)</th>
                  <th className="p-3 text-start">Diameter (mm)</th>
                  <th className="p-3 text-start">Weight (g)</th>
                  <th className="p-3 text-start">{t.exportView.photoCol}</th>
                  <th className="p-3 text-start">{t.common.notes}</th>
                  <th className="p-3 text-center">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-earth-100">
                {filteredPellets.map((p) => (
                  <tr key={p.id} className="hover:bg-olive-50/40">
                    <td className="p-3 font-mono tabular-nums font-bold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenPellet(p.pellet_id)}
                        className="text-olive-800 hover:text-olive-600 hover:underline"
                      >
                        {p.pellet_id}
                      </button>
                    </td>
                    <td className="p-3 font-mono tabular-nums whitespace-nowrap" dir="ltr">
                      {p.date_collected}
                    </td>
                    <td className="p-3 whitespace-nowrap">{p.colony_site}</td>
                    <td className="p-3 whitespace-nowrap">
                      {p.pellet_condition || '-'}
                    </td>
                    <td className="p-3 font-mono tabular-nums">
                      {p.length_mm ?? '-'}
                    </td>
                    <td className="p-3 font-mono tabular-nums">
                      {p.diameter_mm ?? '-'}
                    </td>
                    <td className="p-3 font-mono tabular-nums font-semibold">
                      {p.weight_g_dry}
                    </td>
                    <td className="p-3">
                      {p.photo_base64 ? (
                        <button
                          type="button"
                          onClick={() => setPreviewImg(p.photo_base64)}
                          aria-label={`${t.exportView.photoCol} ${p.pellet_id}`}
                          className="block rounded-md focus-visible:outline-2 focus-visible:outline-olive-600"
                        >
                          <img
                            src={p.photo_base64}
                            alt={p.pellet_id}
                            className="w-10 h-10 rounded-md object-cover border border-earth-200"
                          />
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">
                          {t.exportView.noPhoto}
                        </span>
                      )}
                    </td>
                    <td className="p-3 max-w-xs truncate text-stone-600">
                      {p.notes || '-'}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditPellet(p)}
                          className="p-2 rounded-lg text-olive-700 hover:bg-olive-100 transition"
                          aria-label={`${t.exportView.editPelletAction} ${p.pellet_id}`}
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPelletToDelete(p.pellet_id)}
                          className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition"
                          aria-label={`${t.common.delete} ${p.pellet_id}`}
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

      {/* Table 2: Identification Entries (with Order & Species Filters + Direct Edit Navigation) */}
      <section
        aria-labelledby="all-ids-heading"
        className="bg-white rounded-xl border border-earth-200 p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h3 id="all-ids-heading" className="text-lg font-bold text-earth-800">
              {t.exportView.idTableTitle}
            </h3>
            <span
              data-testid="filtered-ids-count"
              className="text-xs font-mono tabular-nums text-stone-500"
            >
              {filteredIdentifications.length} / {identifications.length}
            </span>
          </div>

          {identifications.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500">
                <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              </div>

              {/* Order Filter */}
              <div className="relative min-w-[160px] flex-1 sm:flex-initial">
                <label htmlFor="export-order-filter" className="sr-only">
                  {t.exportView.filterByOrder}
                </label>
                <select
                  id="export-order-filter"
                  value={orderFilter}
                  onChange={(e) => {
                    setOrderFilter(e.target.value);
                    setSpeciesFilter('');
                  }}
                  className={selectFilterBase}
                >
                  <option value="">{t.exportView.allOrders}</option>
                  {INSECT_ORDERS.map((ord) => (
                    <option key={ord} value={ord}>
                      {ord}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5"
                  aria-hidden="true"
                />
              </div>

              {/* Species Filter */}
              <div className="relative min-w-[160px] flex-1 sm:flex-initial">
                <label htmlFor="export-species-filter" className="sr-only">
                  {t.exportView.filterBySpecies}
                </label>
                <select
                  id="export-species-filter"
                  value={speciesFilter}
                  onChange={(e) => setSpeciesFilter(e.target.value)}
                  className={selectFilterBase}
                >
                  <option value="">{t.exportView.allSpecies}</option>
                  {availableSpecies.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-stone-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5"
                  aria-hidden="true"
                />
              </div>

              {(orderFilter || speciesFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderFilter('');
                    setSpeciesFilter('');
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-earth-200 bg-earth-50 hover:bg-earth-100 text-xs font-medium text-stone-700 whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.exportView.clearFilters}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {filteredIdentifications.length === 0 ? (
          <p className="text-sm text-stone-500 py-8 text-center">{t.common.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-earth-200 bg-earth-50 text-stone-600 text-xs font-semibold">
                  <th className="p-3 text-start">Pellet_ID</th>
                  <th className="p-3 text-start">Order</th>
                  <th className="p-3 text-start">Family</th>
                  <th className="p-3 text-start">Species</th>
                  <th className="p-3 text-start">Body_Parts_Used</th>
                  <th className="p-3 text-start">MNI</th>
                  <th className="p-3 text-start">{t.exportView.photoCol}</th>
                  <th className="p-3 text-start">{t.common.notes}</th>
                  <th className="p-3 text-center">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-earth-100">
                {filteredIdentifications.map((entry) => (
                  <tr key={entry.id} className="hover:bg-earth-50/70">
                    <td className="p-3 font-mono tabular-nums font-bold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditIdentification(entry)}
                        className="text-olive-800 hover:text-olive-600 hover:underline"
                      >
                        {entry.pellet_id}
                      </button>
                    </td>
                    <td className="p-3 font-medium">
                      <button
                        type="button"
                        onClick={() => onEditIdentification(entry)}
                        className="text-start font-semibold text-stone-900 hover:text-olive-700 hover:underline"
                      >
                        {entry.order}
                      </button>
                    </td>
                    <td className="p-3">{entry.family}</td>
                    <td className="p-3 italic">
                      <button
                        type="button"
                        onClick={() => onEditIdentification(entry)}
                        className="text-start italic text-stone-800 hover:text-olive-700 hover:underline"
                      >
                        {entry.species}
                      </button>
                    </td>
                    <td className="p-3 text-xs text-stone-700">
                      {entry.body_parts_used.join(' · ')}
                    </td>
                    <td className="p-3 font-mono tabular-nums font-semibold">
                      {entry.mni ?? '-'}
                    </td>
                    <td className="p-3">
                      {entry.photo_base64 ? (
                        <button
                          type="button"
                          onClick={() => setPreviewImg(entry.photo_base64)}
                          aria-label={`${t.exportView.photoCol} ${entry.pellet_id} ${entry.order}`}
                          className="block rounded-md focus-visible:outline-2 focus-visible:outline-olive-600"
                        >
                          <img
                            src={entry.photo_base64}
                            alt={`${entry.order} fragments`}
                            className="w-10 h-10 rounded-md object-cover border border-earth-200"
                          />
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">
                          {t.exportView.noPhoto}
                        </span>
                      )}
                    </td>
                    <td className="p-3 max-w-xs truncate text-stone-600">
                      {entry.notes || '-'}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => onEditIdentification(entry)}
                        aria-label={`${t.exportView.editEntryAction} ${entry.pellet_id} ${entry.order} ${entry.species}`}
                        className="p-2 rounded-lg text-olive-700 hover:bg-olive-100 transition"
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={confirmClearOpen}
        title={t.exportView.confirmClearTitle}
        message={t.exportView.confirmClearText}
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          onClearAll();
          setConfirmClearOpen(false);
          onNotify('info', t.exportView.clearedSuccess);
        }}
      />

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
              alt="Full Specimen"
              className="w-full max-h-[80vh] object-contain rounded-xl border border-white/20 bg-stone-900"
            />
          </div>
        </div>
      )}
    </div>
  );
};
