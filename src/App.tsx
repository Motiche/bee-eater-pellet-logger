import { needsBackup, getStorageStats } from './utils/storage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Feather, Globe, Table2 } from 'lucide-react';
import type {
  DatePresetOption,
  IdentificationEntry,
  InsectOrder, 
  Language,
  PelletLog,
  SpeciesPresetOption,
  TabKey,
  ToastMessage,
} from './types';
import { translations } from './i18n';
import {
  STORAGE_KEYS,
  clearAllStorageData,
  loadDateOptions,
  loadIdentifications,
  loadPelletLogs,
  loadSpeciesOptions,
  saveDateOptions,
  saveIdentifications,
  savePelletLogs,
  saveSpeciesOptions,
} from './utils/storage';
import { applyPelletUpdate, generateUUID } from './utils/helpers';
import { ToastContainer } from './components/Toast';
import { PelletLogTab } from './components/PelletLogTab';
import { IdentificationTab } from './components/IdentificationTab';
import { ExportViewTab } from './components/ExportViewTab';

const EMBLEM_URL = '/src/assets/images/bee_eater_emblem_1796738820660.jpg';

type EditSource = 'list' | 'id' | 'export';

export function App() {

  const [showBackupBanner, setShowBackupBanner] = useState(false);

useEffect(() => {
  const check = () => setShowBackupBanner(needsBackup(5));
  check();
  const id = setInterval(check, 5000);
  return () => clearInterval(id);
}, []);


  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.LANG);
    return saved === 'en' ? 'en' : 'fa';
  });

  const [activeTab, setActiveTab] = useState<TabKey>('pellets');
  const [pellets, setPellets] = useState<PelletLog[]>(() => loadPelletLogs());
  const [identifications, setIdentifications] = useState<IdentificationEntry[]>(
    () => loadIdentifications()
  );
  const [dateOptions, setDateOptions] = useState<DatePresetOption[]>(() =>
    loadDateOptions()
  );
  const [speciesOptions, setSpeciesOptions] = useState<SpeciesPresetOption[]>(
    () => loadSpeciesOptions()
  );
  const [activePelletId, setActivePelletId] = useState<string | null>(null);
  const [initialEditEntryId, setInitialEditEntryId] = useState<string | null>(null);
  const [editingPelletState, setEditingPelletState] = useState<{
    pellet: PelletLog;
    returnTo: EditSource;
  } | null>(null);
  const [openFormTrigger, setOpenFormTrigger] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [emblemError, setEmblemError] = useState(false);

  const t = translations[lang];
  const [storageStats, setStorageStats] = useState(() => getStorageStats());

  useEffect(() => {
    setStorageStats(getStorageStats());
  }, [pellets, identifications]);

  useEffect(() => {
    const dir = lang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    localStorage.setItem(STORAGE_KEYS.LANG, lang);
  }, [lang]);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', text: string) => {
      const id = generateUUID();
      setToasts((prev) => [...prev.slice(-1), { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleAddDateOption = (
    value: string
  ): { created: DatePresetOption | null; reason?: 'empty' | 'duplicate' } => {
    const clean = value.trim();
    if (!clean) return { created: null, reason: 'empty' };
    if (dateOptions.some((o) => o.value === clean)) {
      return { created: null, reason: 'duplicate' };
    }
    const created: DatePresetOption = {
      id: `custom_${clean}`,
      value: clean,
      isCustom: true,
    };
    const updated = [created, ...dateOptions];
    saveDateOptions(updated);
    setDateOptions(updated);
    return { created };
  };

  const handleRemoveDateOption = (id: string) => {
    const updated = dateOptions.filter((o) => o.id !== id || !o.isCustom);
    saveDateOptions(updated);
    setDateOptions(updated);
  };

  const handleAddSpeciesOption = (
    scientificName: string,
    commonLabel = '',
    family?: string,
    order?: InsectOrder
  ): {
    created: SpeciesPresetOption | null;
    reason?: 'empty' | 'duplicate';
    existing?: SpeciesPresetOption;
  } => {
    const cleanName = scientificName.trim();
    if (!cleanName) return { created: null, reason: 'empty' };
    const existing = speciesOptions.find(
      (s) => s.scientificName.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      return { created: null, reason: 'duplicate', existing };
    }
    const cleanLabel = commonLabel.trim();
    const created: SpeciesPresetOption = {
      id: `sp_custom_${generateUUID().slice(0, 8)}`,
      scientificName: cleanName,
      label_fa: cleanLabel || undefined,
      label_en: cleanLabel || undefined,
      family: family || undefined,
      order: order || undefined,
      isCustom: true,
    };
    const updated = [...speciesOptions, created];
    saveSpeciesOptions(updated);
    setSpeciesOptions(updated);
    return { created };
  };

  const handleRemoveSpeciesOption = (id: string) => {
    const updated = speciesOptions.filter((s) => s.id !== id || !s.isCustom);
    saveSpeciesOptions(updated);
    setSpeciesOptions(updated);
  };

  const handleSavePellet = (newPellet: PelletLog): boolean => {
    try {
      const updated = [newPellet, ...pellets];
      savePelletLogs(updated);
      setPellets(updated);
      setEditingPelletState(null);
      setInitialEditEntryId(null);
      setActiveTab('pellets');
      setActivePelletId(newPellet.pellet_id);
      window.scrollTo(0, 0);
      return true;
    } catch {
      notify(
        'error',
        lang === 'fa'
          ? 'حافظه localStorage پر شده است. ابتدا بکاپ بگیرید یا عکس را کوچک‌تر کنید.'
          : 'localStorage quota exceeded. Please export a backup or remove large photos.'
      );
      return false;
    }
  };

  const handleStartEditPellet = (pellet: PelletLog, returnTo: EditSource) => {
    setEditingPelletState({ pellet, returnTo });
    setActivePelletId(null);
    setInitialEditEntryId(null);
    setActiveTab('pellets');
    window.scrollTo(0, 0);
  };

  const handleUpdatePellet = (
    originalPelletId: string,
    updatedPellet: PelletLog
  ): boolean => {
    try {
      const result = applyPelletUpdate(
        pellets,
        identifications,
        originalPelletId,
        updatedPellet
      );
      savePelletLogs(result.pellets);
      saveIdentifications(result.identifications);
      setPellets(result.pellets);
      setIdentifications(result.identifications);

      const returnTo = editingPelletState?.returnTo || 'list';
      setEditingPelletState(null);
      if (returnTo === 'id') {
        setActiveTab('pellets');
        setActivePelletId(updatedPellet.pellet_id);
      } else if (returnTo === 'export') {
        setActivePelletId(null);
        setActiveTab('export');
      } else {
        setActivePelletId(null);
        setActiveTab('pellets');
      }
      window.scrollTo(0, 0);
      return true;
    } catch {
      notify(
        'error',
        lang === 'fa'
          ? 'حافظه localStorage پر شده است. ابتدا بکاپ بگیرید یا عکس را کوچک‌تر کنید.'
          : 'localStorage quota exceeded. Please export a backup or remove large photos.'
      );
      return false;
    }
  };

  const handleCancelEditPellet = () => {
    const prev = editingPelletState;
    setEditingPelletState(null);
    if (!prev) return;
    if (prev.returnTo === 'id') {
      setActiveTab('pellets');
      setActivePelletId(prev.pellet.pellet_id);
    } else if (prev.returnTo === 'export') {
      setActivePelletId(null);
      setActiveTab('export');
    }
    window.scrollTo(0, 0);
  };

  const handleOpenPelletForId = (pelletId: string) => {
    setEditingPelletState(null);
    setInitialEditEntryId(null);
    setActiveTab('pellets');
    setActivePelletId(pelletId);
    window.scrollTo(0, 0);
  };

  const handleEditIdentificationFromExport = (entry: IdentificationEntry) => {
    setEditingPelletState(null);
    setActiveTab('pellets');
    setActivePelletId(entry.pellet_id);
    setInitialEditEntryId(entry.id);
    window.scrollTo(0, 0);
  };

  const handleConsumeInitialEditEntry = useCallback(() => {
    setInitialEditEntryId(null);
  }, []);

  const handleLogAnotherFromId = () => {
    setEditingPelletState(null);
    setInitialEditEntryId(null);
    setActivePelletId(null);
    setActiveTab('pellets');
    setOpenFormTrigger((c) => c + 1);
    window.scrollTo(0, 0);
  };

  const handleAddIdentification = (entry: IdentificationEntry) => {
    try {
      const updated = [entry, ...identifications];
      saveIdentifications(updated);
      setIdentifications(updated);
    } catch {
      notify(
        'error',
        lang === 'fa'
          ? 'حافظه localStorage پر شده است. ابتدا بکاپ بگیرید.'
          : 'localStorage quota exceeded. Please export a backup.'
      );
    }
  };

  const handleUpdateIdentification = (updatedEntry: IdentificationEntry) => {
    try {
      const updated = identifications.map((item) =>
        item.id === updatedEntry.id ? updatedEntry : item
      );
      saveIdentifications(updated);
      setIdentifications(updated);
    } catch {
      notify(
        'error',
        lang === 'fa'
          ? 'حافظه localStorage پر شده است.'
          : 'localStorage quota exceeded.'
      );
    }
  };

  const handleDeleteIdentification = (id: string) => {
    const updated = identifications.filter((item) => item.id !== id);
    saveIdentifications(updated);
    setIdentifications(updated);
  };

  const handleDeletePellet = (pelletId: string) => {
    const updatedPellets = pellets.filter((p) => p.pellet_id !== pelletId);
    const updatedIds = identifications.filter((e) => e.pellet_id !== pelletId);
    savePelletLogs(updatedPellets);
    saveIdentifications(updatedIds);
    setPellets(updatedPellets);
    setIdentifications(updatedIds);
    if (activePelletId === pelletId) {
      setActivePelletId(null);
    }
    if (editingPelletState?.pellet.pellet_id === pelletId) {
      setEditingPelletState(null);
    }
  };

  const handleImportJson = (
    importedPellets: PelletLog[],
    importedIds: IdentificationEntry[],
    importedDateOptions?: DatePresetOption[],
    importedSpeciesOptions?: SpeciesPresetOption[]
  ) => {
    savePelletLogs(importedPellets);
    saveIdentifications(importedIds);
    setPellets(importedPellets);
    setIdentifications(importedIds);
    if (importedDateOptions && importedDateOptions.length > 0) {
      saveDateOptions(importedDateOptions);
      setDateOptions(importedDateOptions);
    }
    if (importedSpeciesOptions && importedSpeciesOptions.length > 0) {
      saveSpeciesOptions(importedSpeciesOptions);
      setSpeciesOptions(importedSpeciesOptions);
    }
    setActivePelletId(null);
    setEditingPelletState(null);
  };

  const handleClearAll = () => {
    clearAllStorageData();
    setPellets([]);
    setIdentifications([]);
    setActivePelletId(null);
    setEditingPelletState(null);
  };

  const activePellet = useMemo(
    () => pellets.find((p) => p.pellet_id === activePelletId) || null,
    [pellets, activePelletId]
  );

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count: number }[] = [
    {
      key: 'pellets',
      label: t.tabs.pellets,
      icon: <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />,
      count: pellets.length,
    },
    {
      key: 'export',
      label: t.tabs.export,
      icon: <Table2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
      count: identifications.length,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      {showBackupBanner && (
          <div className="bg-amber-100 border-b border-amber-300 text-amber-900 text-sm px-4 py-2 text-center">
            ⚠️ از آخرین بکاپ، رکوردهای جدیدی ثبت شده. لطفاً به تب «Export» برو و «دانلود بکاپ JSON» را بزن.
          </div>
        )}
      <header className="sticky top-0 z-40 bg-gradient-to-b from-olive-900 to-olive-800 text-white border-b border-olive-900">
        <div className="max-w-6xl mx-auto px-4 pt-2.5 pb-0">
          <div className="flex items-center justify-between gap-4 pb-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {!emblemError ? (
                <img
                  src={EMBLEM_URL}
                  alt="European Bee-eater illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemError(true)}
                  className="w-9 h-9 rounded-lg object-cover border border-olive-700/80 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-olive-700 flex items-center justify-center shrink-0">
                  <Feather className="w-5 h-5 text-olive-100" aria-hidden="true" />
                </div>
              )}
              <h1 className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap truncate">
                {t.appTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'fa' ? 'en' : 'fa'))}
              aria-label={lang === 'fa' ? 'Switch language to English' : 'تغییر زبان به فارسی'}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-earth-600 hover:bg-earth-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'fa' ? 'EN' : 'فا'}</span>
            </button>
          </div>

          <nav
            role="tablist"
            aria-label="Main sections"
            className="grid grid-cols-2 sm:flex items-center gap-1.5"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setEditingPelletState(null);
                    if (tab.key === 'pellets') {
                      setActivePelletId(null);
                      setInitialEditEntryId(null);
                    }
                  }}
                  className={`flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2 rounded-t-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#F7F6F2] text-olive-900'
                      : 'text-olive-100 hover:bg-olive-700/70'
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                  <span
                    className={`font-mono tabular-nums text-xs ${
                      isActive ? 'text-olive-700' : 'text-olive-200/90'
                    }`}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5 sm:py-7 space-y-5">
        {activeTab === 'pellets' && !activePellet && (
          <PelletLogTab
            t={t}
            lang={lang}
            pellets={pellets}
            identifications={identifications}
            dateOptions={dateOptions}
            openFormTrigger={openFormTrigger}
            editingPellet={editingPelletState?.pellet || null}
            onAddDateOption={handleAddDateOption}
            onRemoveDateOption={handleRemoveDateOption}
            onSavePellet={handleSavePellet}
            onUpdatePellet={handleUpdatePellet}
            onStartEditPellet={(pellet) => handleStartEditPellet(pellet, 'list')}
            onCancelEditPellet={handleCancelEditPellet}
            onOpenPellet={handleOpenPelletForId}
            onDeletePellet={handleDeletePellet}
            onNotify={notify}
          />
        )}

        {activeTab === 'pellets' && activePellet && (
          <IdentificationTab
            t={t}
            lang={lang}
            pellet={activePellet}
            identifications={identifications}
            speciesOptions={speciesOptions}
            initialEditEntryId={initialEditEntryId}
            onConsumeInitialEditEntry={handleConsumeInitialEditEntry}
            onAddSpeciesOption={handleAddSpeciesOption}
            onRemoveSpeciesOption={handleRemoveSpeciesOption}
            onEditPellet={(pellet) => handleStartEditPellet(pellet, 'id')}
            onBackToList={() => {
              setActivePelletId(null);
              setInitialEditEntryId(null);
            }}
            onLogAnotherPellet={handleLogAnotherFromId}
            onAddEntry={handleAddIdentification}
            onUpdateEntry={handleUpdateIdentification}
            onDeleteEntry={handleDeleteIdentification}
            onNotify={notify}
          />
        )}

        {activeTab === 'export' && (
          <ExportViewTab
            t={t}
            pellets={pellets}
            identifications={identifications}
            dateOptions={dateOptions}
            speciesOptions={speciesOptions}
            onImportJson={handleImportJson}
            onClearAll={handleClearAll}
            onDeletePellet={handleDeletePellet}
            onOpenPellet={handleOpenPelletForId}
            onEditPellet={(pellet) => handleStartEditPellet(pellet, 'export')}
            onEditIdentification={handleEditIdentificationFromExport}
            onGoToPelletTab={() => {
              setEditingPelletState(null);
              setActivePelletId(null);
              setActiveTab('pellets');
            }}
            onNotify={notify}
          />
        )}
      </main>
        <footer className="text-center text-xs text-stone-500 py-3 px-4 border-t border-earth-100">
          <span className="font-mono tabular-nums">
            {storageStats.pelletCount} pellets · {storageStats.identificationCount} IDs ·{' '}
            {(storageStats.approxBytes / 1024 / 1024).toFixed(2)} MB used
          </span>
        </footer>
      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        closeLabel={t.common.close}
      />
    </div>
  );
}

export default App;
