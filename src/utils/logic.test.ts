import test from 'node:test';
import assert from 'node:assert/strict';
import { translations } from '../i18n';
import type { IdentificationEntry, PelletLog } from '../types';
import {
  applyPelletUpdate,
  filterIdentifications,
  getDefaultDateOptions,
  synthesizePelletId,
} from './helpers';
import {
  isValidPelletIdFormat,
  OTHER_SENTINEL,
  resolveTaxonValue,
  validateIdentificationForm,
  validatePelletForm,
} from './validation';
import {
  buildCsvStrings,
  buildExcelWorkbook,
  buildPhotoManifest,
  escapeCsvCell,
} from './export';
import { parseBackupJson } from './storage';

const SAMPLE_TINY_JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

test('synthesizePelletId generates unique IDs from site and date without time', () => {
  const first = synthesizePelletId('Ancient Hill', '2026-12-08', []);
  assert.equal(first, 'AH-261208-001');

  const second = synthesizePelletId('Ancient Hill', '2026-12-08', [
    { pellet_id: 'AH-261208-001' },
  ]);
  assert.equal(second, 'AH-261208-002');

  const airport = synthesizePelletId('Airport', '2026-12-15', []);
  assert.equal(airport, 'AP-261215-001');
});

test('getDefaultDateOptions provides 3 finite preset dates starting with today', () => {
  const opts = getDefaultDateOptions();
  assert.equal(opts.length, 3);
  assert.match(opts[0].value, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(opts.map((o) => o.value)).size, 3);
});

test('Pellet_ID format validation accepts synthesized IDs and rejects invalid ones', () => {
  assert.equal(isValidPelletIdFormat('AH-261208-001'), true);
  assert.equal(isValidPelletIdFormat('P001'), true);
  assert.equal(isValidPelletIdFormat('ab'), false);
  assert.equal(isValidPelletIdFormat('bad id!'), false);
});

test('validatePelletForm rejects duplicates, allows own ID when editing, and validates numbers', () => {
  const t = translations.fa;
  const existing = [
    { id: 'uuid-1', pellet_id: 'AH-261208-001' },
    { id: 'uuid-2', pellet_id: 'AP-261208-001' },
  ];

  const dupErrors = validatePelletForm(
    {
      pelletId: 'AH-261208-001',
      dateCollected: '2026-12-08',
      colonySite: 'Ancient Hill',
      lengthMm: '12.5',
      diameterMm: '8.0',
      weightGDry: '0.85',
    },
    existing,
    t
  );
  assert.equal(dupErrors.pellet_id, t.pelletForm.errIdDuplicate);

  const editSelfOk = validatePelletForm(
    {
      pelletId: 'AH-261208-001',
      dateCollected: '2026-12-08',
      colonySite: 'Ancient Hill',
      lengthMm: '12.5',
      diameterMm: '8.0',
      weightGDry: '0.85',
    },
    existing,
    t,
    'uuid-1'
  );
  assert.equal(editSelfOk.pellet_id, undefined);

  const editCollide = validatePelletForm(
    {
      pelletId: 'AP-261208-001',
      dateCollected: '2026-12-08',
      colonySite: 'Ancient Hill',
      lengthMm: '',
      diameterMm: '',
      weightGDry: '0.85',
    },
    existing,
    t,
    'uuid-1'
  );
  assert.equal(editCollide.pellet_id, t.pelletForm.errIdDuplicate);

  const missingErrors = validatePelletForm(
    {
      pelletId: 'AH-261208-002',
      dateCollected: '',
      colonySite: '',
      lengthMm: '-1',
      diameterMm: '0',
      weightGDry: '',
    },
    existing,
    t
  );
  assert.equal(missingErrors.date_collected, t.pelletForm.errDate);
  assert.equal(missingErrors.colony_site, t.pelletForm.errSite);
  assert.equal(missingErrors.weight_g_dry, t.pelletForm.errWeight);
});

test('applyPelletUpdate cascades pellet_id renames to linked identifications', () => {
  const pellets: PelletLog[] = [
    {
      id: 'p1',
      pellet_id: 'AH-261208-001',
      date_collected: '2026-12-08',
      colony_site: 'Ancient Hill',
      pellet_condition: 'Intact',
      length_mm: null,
      diameter_mm: null,
      weight_g_dry: 0.9,
      photo_base64: '',
      notes: '',
      created_at: '2026-12-08T10:00:00.000Z',
    },
  ];
  const ids: IdentificationEntry[] = [
    {
      id: 'i1',
      pellet_id: 'AH-261208-001',
      order: 'Hymenoptera',
      family: 'Apidae',
      species: 'Apis mellifera',
      body_parts_used: ['Head'],
      mni: 2,
      photo_base64: '',
      notes: '',
      created_at: '2026-12-08T10:05:00.000Z',
    },
    {
      id: 'i2',
      pellet_id: 'OTHER-001',
      order: 'Coleoptera',
      family: 'Scarabaeidae',
      species: 'Not Identified',
      body_parts_used: ['Elytra'],
      mni: 1,
      photo_base64: '',
      notes: '',
      created_at: '2026-12-08T10:06:00.000Z',
    },
  ];

  const updated = applyPelletUpdate(pellets, ids, 'AH-261208-001', {
    ...pellets[0],
    pellet_id: 'FP-261208-001',
    colony_site: 'Farming Pool',
    weight_g_dry: 1.4,
  });

  assert.equal(updated.pellets[0].pellet_id, 'FP-261208-001');
  assert.equal(updated.pellets[0].weight_g_dry, 1.4);
  assert.equal(updated.identifications[0].pellet_id, 'FP-261208-001');
  assert.equal(updated.identifications[1].pellet_id, 'OTHER-001');
});

test('filterIdentifications filters accurately by Order, Species, and search query', () => {
  const entries: IdentificationEntry[] = [
    {
      id: '1',
      pellet_id: 'AH-261208-001',
      order: 'Hymenoptera',
      family: 'Apidae',
      species: 'Apis mellifera',
      body_parts_used: ['Head'],
      mni: 2,
      photo_base64: '',
      notes: 'bee head',
      created_at: '',
    },
    {
      id: '2',
      pellet_id: 'AP-261208-001',
      order: 'Coleoptera',
      family: 'Carabidae',
      species: 'Not Identified',
      body_parts_used: ['Elytra'],
      mni: 1,
      photo_base64: '',
      notes: 'beetle wing',
      created_at: '',
    },
  ];

  assert.equal(filterIdentifications(entries, { orderFilter: 'Hymenoptera' }).length, 1);
  assert.equal(filterIdentifications(entries, { orderFilter: 'Coleoptera' })[0].id, '2');
  assert.equal(filterIdentifications(entries, { speciesFilter: 'Apis mellifera' }).length, 1);
  assert.equal(filterIdentifications(entries, { searchQuery: 'beetle' }).length, 1);
  assert.equal(
    filterIdentifications(entries, { orderFilter: 'Hymenoptera', searchQuery: 'beetle' }).length,
    0
  );
});

test('validateIdentificationForm enforces Order, Body_Parts_Used, Other inputs, and integer MNI', () => {
  const t = translations.en;

  const invalid = validateIdentificationForm(
    {
      pelletId: 'AH-261208-001',
      order: '',
      familySelect: OTHER_SENTINEL,
      familyCustom: '   ',
      speciesSelect: OTHER_SENTINEL,
      speciesCustom: '',
      bodyParts: [],
      mni: '2.5',
    },
    t
  );
  assert.equal(invalid.order, t.idForm.errOrder);
  assert.equal(invalid.family, t.idForm.errFamilyOther);
  assert.equal(invalid.species, t.idForm.errSpeciesOther);
  assert.equal(invalid.body_parts_used, t.idForm.errBodyParts);
  assert.equal(invalid.mni, t.idForm.errMni);

  assert.equal(resolveTaxonValue(OTHER_SENTINEL, 'Vespidae'), 'Vespidae');
});

test('ExcelJS workbook omits Collection_Time, aligns embedded Photo column, and creates 3 sheets', async () => {
  const pellets: PelletLog[] = [
    {
      id: '1',
      pellet_id: 'AH-261208-001',
      date_collected: '2026-12-08',
      colony_site: 'Ancient Hill',
      pellet_condition: 'Intact',
      length_mm: 12.5,
      diameter_mm: 8.0,
      weight_g_dry: 0.85,
      photo_base64: SAMPLE_TINY_JPEG,
      notes: 'Note with "quotes", comma',
      created_at: '2026-12-08T10:00:00.000Z',
    },
  ];
  const ids: IdentificationEntry[] = [
    {
      id: '2',
      pellet_id: 'AH-261208-001',
      order: 'Hymenoptera',
      family: 'Apidae',
      species: 'Apis mellifera',
      body_parts_used: ['Head', 'Wing'],
      mni: 3,
      photo_base64: SAMPLE_TINY_JPEG,
      notes: 'یادداشت فارسی',
      created_at: '2026-12-08T10:05:00.000Z',
    },
  ];

  const manifest = buildPhotoManifest(pellets, ids);
  assert.equal(manifest.items.length, 2);
  assert.equal(manifest.items[0].filename, 'pellet_AH-261208-001.jpg');
  assert.equal(manifest.items[1].filename, 'id_AH-261208-001_1_Hymenoptera.jpg');

  const { workbook } = await buildExcelWorkbook(pellets, ids, {
    embedPhotos: true,
    linkMode: 'sheet',
  });
  assert.deepEqual(
    workbook.worksheets.map((s) => s.name),
    ['Pellet_Log', 'Identifications', 'Photos']
  );

  const wsPellets = workbook.getWorksheet('Pellet_Log')!;
  const linkVal = wsPellets.getRow(2).getCell('photo_link').value as {
    text: string;
    hyperlink: string;
  };
  assert.equal(linkVal.hyperlink, "#'Photos'!E2");
  const images = wsPellets.getImages();
  assert.equal(images.length, 1);
  assert.equal(images[0].range.tl.nativeCol, 8);

  const wsIds = workbook.getWorksheet('Identifications')!;
  assert.equal(wsIds.getImages().length, 1);

  const buffer = await workbook.xlsx.writeBuffer();
  assert.ok(buffer.byteLength > 1000);

  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  const { pelletsCsv, identificationsCsv } = buildCsvStrings(pellets, ids);
  assert.ok(pelletsCsv.startsWith('\uFEFFPellet_ID,Date_Collected,Colony_Site'));
  assert.ok(identificationsCsv.includes('photos/id_AH-261208-001_1_Hymenoptera.jpg'));
});

test('parseBackupJson normalizes fields cleanly including species_options', () => {
  const valid = parseBackupJson(
    JSON.stringify({
      pellet_logs: [{ id: '1', pellet_id: 'P001' }],
      identification_entries: [{ id: '2', pellet_id: 'P001' }],
      species_options: [
        {
          id: 'custom-1',
          scientificName: 'Philanthus triangulum',
          label_fa: 'زنبور گرگ',
          label_en: 'Beewolf',
          isCustom: true,
        },
      ],
    })
  );
  assert.equal(valid.pellet_logs[0].date_collected, '');
  assert.equal(valid.identification_entries[0].photo_base64, '');
  assert.equal(valid.species_options?.[0].scientificName, 'Philanthus triangulum');
  assert.throws(() => parseBackupJson(JSON.stringify({ foo: [] })));
});

