import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { IdentificationEntry, PelletLog } from '../types';
import { getTodayDateString } from './helpers';

export type ExcelLinkMode = 'sheet' | 'files';

export interface ExcelExportOptions {
  embedPhotos: boolean;
  linkMode: ExcelLinkMode;
}

export interface PhotoManifestItem {
  recordType: 'Pellet' | 'Identification';
  pelletId: string;
  label: string;
  filename: string;
  base64DataUrl: string;
  sheetRow: number;
}

export function sanitizeFilename(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
}

function getBase64ImageMeta(dataUrl: string): {
  base64: string;
  extension: 'jpeg' | 'png' | 'gif';
} | null {
  const match = /^data:image\/(jpeg|jpg|png|gif);base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const extension = rawExt === 'jpg' ? 'jpeg' : (rawExt as 'jpeg' | 'png' | 'gif');
  return { base64: match[2], extension };
}

function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return Uint8Array.from(Buffer.from(base64, 'base64'));
}

export function buildPhotoManifest(
  pellets: PelletLog[],
  identifications: IdentificationEntry[]
): {
  items: PhotoManifestItem[];
  pelletFileMap: Map<string, PhotoManifestItem>;
  idFileMap: Map<string, PhotoManifestItem>;
} {
  const items: PhotoManifestItem[] = [];
  const pelletFileMap = new Map<string, PhotoManifestItem>();
  const idFileMap = new Map<string, PhotoManifestItem>();

  let rowCursor = 2; // Row 1 is header on Photos sheet

  pellets.forEach((p) => {
    if (!p.photo_base64) return;
    const item: PhotoManifestItem = {
      recordType: 'Pellet',
      pelletId: p.pellet_id,
      label: `${p.colony_site} (${p.date_collected})`,
      filename: `pellet_${sanitizeFilename(p.pellet_id)}.jpg`,
      base64DataUrl: p.photo_base64,
      sheetRow: rowCursor,
    };
    rowCursor += 1;
    items.push(item);
    pelletFileMap.set(p.id, item);
  });

  identifications.forEach((entry, idx) => {
    if (!entry.photo_base64) return;
    const item: PhotoManifestItem = {
      recordType: 'Identification',
      pelletId: entry.pellet_id,
      label: `${entry.order} / ${entry.species}`,
      filename: `id_${sanitizeFilename(entry.pellet_id)}_${idx + 1}_${sanitizeFilename(
        entry.order
      )}.jpg`,
      base64DataUrl: entry.photo_base64,
      sheetRow: rowCursor,
    };
    rowCursor += 1;
    items.push(item);
    idFileMap.set(entry.id, item);
  });

  return { items, pelletFileMap, idFileMap };
}

function styleHeaderRow(row: ExcelJS.Row): void {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4A5D23' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
}

function setHyperlinkCell(
  cell: ExcelJS.Cell,
  text: string,
  target: string
): void {
  cell.value = {
    text,
    hyperlink: target,
    tooltip: target,
  };
  cell.font = {
    color: { argb: 'FF1D4ED8' },
    underline: true,
  };
}

export async function buildExcelWorkbook(
  pellets: PelletLog[],
  identifications: IdentificationEntry[],
  options: ExcelExportOptions = { embedPhotos: true, linkMode: 'sheet' }
): Promise<{
  workbook: ExcelJS.Workbook;
  photoItems: PhotoManifestItem[];
}> {
  const WorkbookCtor =
    ExcelJS.Workbook ||
    (ExcelJS as unknown as { default?: { Workbook: typeof ExcelJS.Workbook } }).default
      ?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('ExcelJS Workbook constructor unavailable');
  }

  const workbook = new WorkbookCtor();
  workbook.creator = 'Bee-Eater Pellet Logger';
  workbook.created = new Date();

  const { items: photoItems, pelletFileMap, idFileMap } = buildPhotoManifest(
    pellets,
    identifications
  );

  // Sheet 1: Pellet_Log (Col 8 is 'Photo')
  const wsPellets = workbook.addWorksheet('Pellet_Log');
  wsPellets.columns = [
    { header: 'Pellet_ID', key: 'pellet_id', width: 20 },
    { header: 'Date_Collected', key: 'date_collected', width: 15 },
    { header: 'Colony_Site', key: 'colony_site', width: 16 },
    { header: 'Pellet_Condition', key: 'pellet_condition', width: 18 },
    { header: 'Pellet_Length_mm', key: 'length_mm', width: 17 },
    { header: 'Pellet_Diameter_mm', key: 'diameter_mm', width: 19 },
    { header: 'Weight_g_dry', key: 'weight_g_dry', width: 14 },
    { header: 'Photo_Link', key: 'photo_link', width: 30 },
    { header: 'Photo', key: 'photo', width: options.embedPhotos ? 15 : 18 },
    { header: 'Notes', key: 'notes', width: 28 },
    { header: 'Created_At', key: 'created_at', width: 24 },
  ];
  styleHeaderRow(wsPellets.getRow(1));

  const pelletPhotoColIndex = wsPellets.getColumn('photo').number - 1;

  pellets.forEach((p, idx) => {
    const rowNumber = idx + 2;
    const photoItem = pelletFileMap.get(p.id);

    const row = wsPellets.addRow({
      pellet_id: p.pellet_id,
      date_collected: p.date_collected,
      colony_site: p.colony_site,
      pellet_condition: p.pellet_condition || '',
      length_mm: p.length_mm ?? '',
      diameter_mm: p.diameter_mm ?? '',
      weight_g_dry: p.weight_g_dry,
      photo_link: '',
      photo: photoItem ? (options.embedPhotos ? '' : photoItem.filename) : '',
      notes: p.notes,
      created_at: p.created_at,
    });
    row.alignment = { vertical: 'middle' };

    if (photoItem) {
      const linkCell = row.getCell('photo_link');
      if (options.linkMode === 'files') {
        setHyperlinkCell(
          linkCell,
          `photos/${photoItem.filename}`,
          `photos/${photoItem.filename}`
        );
      } else {
        setHyperlinkCell(
          linkCell,
          `Open Photo (${photoItem.filename})`,
          `#'Photos'!E${photoItem.sheetRow}`
        );
      }

      if (options.embedPhotos) {
        const meta = getBase64ImageMeta(photoItem.base64DataUrl);
        if (meta) {
          const imgId = workbook.addImage({
            base64: meta.base64,
            extension: meta.extension,
          });
          row.height = 68;
          wsPellets.addImage(imgId, {
            tl: { col: pelletPhotoColIndex, row: rowNumber - 1 },
            ext: { width: 84, height: 84 },
            editAs: 'oneCell',
          });
        }
      }
    }
  });

  // Sheet 2: Identifications
  const wsIds = workbook.addWorksheet('Identifications');
  wsIds.columns = [
    { header: 'Pellet_ID', key: 'pellet_id', width: 20 },
    { header: 'Order', key: 'order', width: 24 },
    { header: 'Family', key: 'family', width: 18 },
    { header: 'Species', key: 'species', width: 22 },
    { header: 'Body_Parts_Used', key: 'body_parts_used', width: 28 },
    { header: 'MNI', key: 'mni', width: 10 },
    { header: 'Photo_Link', key: 'photo_link', width: 30 },
    { header: 'Photo', key: 'photo', width: options.embedPhotos ? 15 : 18 },
    { header: 'Notes', key: 'notes', width: 28 },
    { header: 'Created_At', key: 'created_at', width: 24 },
  ];
  styleHeaderRow(wsIds.getRow(1));

  const idPhotoColIndex = wsIds.getColumn('photo').number - 1;

  identifications.forEach((entry, idx) => {
    const rowNumber = idx + 2;
    const photoItem = idFileMap.get(entry.id);

    const row = wsIds.addRow({
      pellet_id: entry.pellet_id,
      order: entry.order,
      family: entry.family,
      species: entry.species,
      body_parts_used: entry.body_parts_used.join(', '),
      mni: entry.mni ?? '',
      photo_link: '',
      photo: photoItem ? (options.embedPhotos ? '' : photoItem.filename) : '',
      notes: entry.notes,
      created_at: entry.created_at,
    });
    row.alignment = { vertical: 'middle' };

    if (photoItem) {
      const linkCell = row.getCell('photo_link');
      if (options.linkMode === 'files') {
        setHyperlinkCell(
          linkCell,
          `photos/${photoItem.filename}`,
          `photos/${photoItem.filename}`
        );
      } else {
        setHyperlinkCell(
          linkCell,
          `Open Photo (${photoItem.filename})`,
          `#'Photos'!E${photoItem.sheetRow}`
        );
      }

      if (options.embedPhotos) {
        const meta = getBase64ImageMeta(photoItem.base64DataUrl);
        if (meta) {
          const imgId = workbook.addImage({
            base64: meta.base64,
            extension: meta.extension,
          });
          row.height = 68;
          wsIds.addImage(imgId, {
            tl: { col: idPhotoColIndex, row: rowNumber - 1 },
            ext: { width: 84, height: 84 },
            editAs: 'oneCell',
          });
        }
      }
    }
  });

  // Sheet 3: Photos Gallery & Reference Index
  const wsPhotos = workbook.addWorksheet('Photos');
  wsPhotos.columns = [
    { header: 'Record_Type', key: 'record_type', width: 16 },
    { header: 'Pellet_ID', key: 'pellet_id', width: 20 },
    { header: 'Context', key: 'label', width: 28 },
    { header: 'Photo_File', key: 'filename', width: 32 },
    { header: 'Preview', key: 'preview', width: 18 },
  ];
  styleHeaderRow(wsPhotos.getRow(1));

  photoItems.forEach((item) => {
    const row = wsPhotos.addRow({
      record_type: item.recordType,
      pellet_id: item.pelletId,
      label: item.label,
      filename: item.filename,
      preview: '',
    });
    row.alignment = { vertical: 'middle' };

    if (options.linkMode === 'files') {
      setHyperlinkCell(
        row.getCell('filename'),
        `photos/${item.filename}`,
        `photos/${item.filename}`
      );
    }

    const meta = getBase64ImageMeta(item.base64DataUrl);
    if (meta) {
      const imgId = workbook.addImage({
        base64: meta.base64,
        extension: meta.extension,
      });
      row.height = 76;
      wsPhotos.addImage(imgId, {
        tl: { col: 4, row: item.sheetRow - 1 },
        ext: { width: 96, height: 96 },
        editAs: 'oneCell',
      });
    }
  });

  return { workbook, photoItems };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportToExcel(
  pellets: PelletLog[],
  identifications: IdentificationEntry[],
  options: ExcelExportOptions
): Promise<string> {
  const { workbook } = await buildExcelWorkbook(pellets, identifications, options);
  const buffer = await workbook.xlsx.writeBuffer();
  const filename = `bee_eater_pellets_${getTodayDateString()}.xlsx`;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, filename);
  return filename;
}

export async function exportExcelWithPhotosZip(
  pellets: PelletLog[],
  identifications: IdentificationEntry[],
  embedPhotos: boolean
): Promise<string> {
  const dateStr = getTodayDateString();
  const { workbook, photoItems } = await buildExcelWorkbook(
    pellets,
    identifications,
    { embedPhotos, linkMode: 'files' }
  );
  const xlsxBuffer = await workbook.xlsx.writeBuffer();

  const zip = new JSZip();
  zip.file(`bee_eater_pellets_${dateStr}.xlsx`, xlsxBuffer);

  const photosFolder = zip.folder('photos');
  if (photosFolder) {
    photoItems.forEach((item) => {
      const meta = getBase64ImageMeta(item.base64DataUrl);
      if (meta) {
        photosFolder.file(item.filename, base64ToUint8Array(meta.base64));
      }
    });
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipFilename = `bee_eater_package_${dateStr}.zip`;
  downloadBlob(zipBlob, zipFilename);
  return zipFilename;
}

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvStrings(
  pellets: PelletLog[],
  identifications: IdentificationEntry[]
): { pelletsCsv: string; identificationsCsv: string } {
  const BOM = '\uFEFF';

  const pelletHeaders = [
    'Pellet_ID',
    'Date_Collected',
    'Colony_Site',
    'Pellet_Condition',
    'Pellet_Length_mm',
    'Pellet_Diameter_mm',
    'Weight_g_dry',
    'Photo_File',
    'Notes',
    'Created_At',
  ];
  const pelletLines = [
    pelletHeaders.join(','),
    ...pellets.map((p) =>
      [
        p.pellet_id,
        p.date_collected,
        p.colony_site,
        p.pellet_condition,
        p.length_mm ?? '',
        p.diameter_mm ?? '',
        p.weight_g_dry,
        p.photo_base64 ? `photos/pellet_${sanitizeFilename(p.pellet_id)}.jpg` : '',
        p.notes,
        p.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const idHeaders = [
    'Pellet_ID',
    'Order',
    'Family',
    'Species',
    'Body_Parts_Used',
    'MNI',
    'Photo_File',
    'Notes',
    'Created_At',
  ];
  const idLines = [
    idHeaders.join(','),
    ...identifications.map((e, idx) =>
      [
        e.pellet_id,
        e.order,
        e.family,
        e.species,
        e.body_parts_used.join('; '),
        e.mni ?? '',
        e.photo_base64
          ? `photos/id_${sanitizeFilename(e.pellet_id)}_${idx + 1}_${sanitizeFilename(
              e.order
            )}.jpg`
          : '',
        e.notes,
        e.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  return {
    pelletsCsv: BOM + pelletLines.join('\r\n'),
    identificationsCsv: BOM + idLines.join('\r\n'),
  };
}

export function exportToCsvBackup(
  pellets: PelletLog[],
  identifications: IdentificationEntry[]
): void {
  const dateStr = getTodayDateString();
  const { pelletsCsv, identificationsCsv } = buildCsvStrings(
    pellets,
    identifications
  );

  downloadBlob(
    new Blob([pelletsCsv], { type: 'text/csv;charset=utf-8;' }),
    `pellet_logs_${dateStr}.csv`
  );

  setTimeout(() => {
    downloadBlob(
      new Blob([identificationsCsv], { type: 'text/csv;charset=utf-8;' }),
      `identifications_${dateStr}.csv`
    );
  }, 200);
}

export function exportToJsonBackup(
  pellets: PelletLog[],
  identifications: IdentificationEntry[],
  dateOptions?: unknown,
  speciesOptions?: unknown
): void {
  const payload = {
    exported_at: new Date().toISOString(),
    pellet_logs: pellets,
    identification_entries: identifications,
    date_options: dateOptions,
    species_options: speciesOptions,
  };
  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    }),
    `bee_eater_backup_${getTodayDateString()}.json`
  );
}
