import type { ModuleReport } from './report';

interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

const textEncoder = new TextEncoder();

function encodeXml(text: string): Uint8Array {
  return textEncoder.encode(text);
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(index: number): string {
  let result = '';
  let value = index + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function cell(row: number, col: number, value: string | number, inline = true): string {
  const ref = `${colLetter(col)}${row}`;
  if (typeof value === 'number') {
    return `<c r="${ref}"><v>${value}</v></c>`;
  }
  if (!inline) {
    return `<c r="${ref}" t="str"><v>${xmlEscape(String(value))}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
}

function rowXml(rowNumber: number, values: readonly (string | number)[]): string {
  return `<row r="${rowNumber}">${values.map((value, index) => cell(rowNumber, index, value)).join('')}</row>`;
}

function sheetXml(rows: readonly (readonly (string | number)[])[]): string {
  const body = rows.map((values, index) => rowXml(index + 1, values)).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function createZip(entries: readonly ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [];

  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 0, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, nameBytes.length, true);
    localView.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    offsets.push(offset);
    offset += localHeader.length + data.length;

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, offsets[offsets.length - 1] ?? 0, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
  }

  const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const centralDirOffset = offset;

  const endRecord = new Uint8Array(22);
  const endView = new DataView(endRecord.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralDirSize, true);
  endView.setUint32(16, centralDirOffset, true);
  endView.setUint16(20, 0, true);

  const totalSize = offset + centralDirSize + 22;
  const result = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  result.set(endRecord, cursor);
  return result;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] ?? 0;
    for (let k = 0; k < 8; k++) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1"><font><sz val="10"/><name val="Calibri"/></font></fonts>
  <fills count="1"><fill><patternFill patternType="none"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
</styleSheet>`;

export function reportToXlsx(report: ModuleReport): Uint8Array {
  const sheets: { name: string; rows: (string | number)[][] }[] = [];

  sheets.push({
    name: 'Metadati',
    rows: [
      ['Campo', 'Valore'],
      ['Progetto', report.metadata.projectName],
      ['Software', report.metadata.softwareName],
      ['Generato', report.metadata.generatedAt],
      ['Voxel (m)', report.metadata.voxelSizeM],
      ['Griglia sx', report.metadata.grid.sx],
      ['Griglia sy', report.metadata.grid.sy],
      ['Griglia sz', report.metadata.grid.sz],
      ['Area x0', report.metadata.area.x0],
      ['Area x1', report.metadata.area.x1],
      ['Area z0', report.metadata.area.z0],
      ['Area z1', report.metadata.area.z1],
      ['Area y0', report.metadata.area.y0],
    ],
  });

  sheets.push({
    name: 'Pianificazione',
    rows: [
      ['Fase', 'Da (m)', 'A (m)', 'Voxel', 'Volume (m3)', 'Massa (kg)', 'Materiale', 'Catalogo', 'Fonte'],
      ...report.planning.phases.flatMap((phase) =>
        phase.materials.length === 0
          ? [[phase.index, phase.fromM, phase.toM, phase.voxelCount, phase.volumeM3, phase.estimatedMassKg, '', '', '']]
          : phase.materials.map((material) => [
              phase.index,
              phase.fromM,
              phase.toM,
              material.voxelCount,
              material.volumeM3,
              material.estimatedMassKg,
              material.name,
              material.catalogId,
              material.source,
            ]),
      ),
      ['Totale', '', '', report.planning.totalVoxels, report.planning.totalVolumeM3, report.planning.totalEstimatedMassKg, '', '', ''],
    ],
  });

  sheets.push({
    name: 'Audit rifiuti',
    rows: [
      ['Catalogo', 'Materiale', 'Codice rifiuto', 'Voxel', 'Volume (m3)', 'Massa (t)', 'Recuperabile (%)', 'Recuperabile (t)', 'Smaltimento (EUR)', 'Recupero (EUR)', 'CO2 (kg)'],
      ...report.wasteAudit.rows.map((row) => [
        row.catalogId,
        row.name,
        row.wasteCode === '' ? '-' : row.wasteCode,
        row.voxelCount,
        row.volumeM3,
        row.estimatedMassTonnes,
        row.recyclablePct,
        row.recoverableMassTonnes,
        row.disposalCostEuros,
        row.recoveryRevenueEuros,
        row.co2Kg,
      ]),
      ['Totale', '', `codici mancanti: ${report.wasteAudit.missingWasteCodes}`, report.wasteAudit.totalVoxels, report.wasteAudit.totalVolumeM3, report.wasteAudit.totalMassTonnes, '', report.wasteAudit.recoverableMassTonnes, report.wasteAudit.disposalCostEuros, report.wasteAudit.recoveryRevenueEuros, report.wasteAudit.co2Kg],
    ],
  });

  sheets.push({
    name: 'Formazione',
    rows: [
      ['Passaggio', 'Completato'],
      ...report.training.steps.map((step) => [step.id, step.completed ? 'Si' : 'No']),
      ['Completati', report.training.completed],
      ['Totale', report.training.total],
    ],
  });

  sheets.push({
    name: 'Movimento terra',
    rows: [
      ['Voce', 'Valore', 'Unita'],
      ['Quota progetto', report.earthworks.designLevelM, 'm'],
      ['Taglio', report.earthworks.cutVolumeM3, 'm3'],
      ['Riempimento', report.earthworks.fillVolumeM3, 'm3'],
      ['Bilancio netto', report.earthworks.netVolumeM3, 'm3'],
      ['Massa netta', report.earthworks.estimatedNetMassTonnes, 't'],
      ['Densita', report.earthworks.densityKgM3, 'kg/m3'],
    ],
  });

  const workbookSheets = sheets
    .map((sheet, index) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join('');
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheets}</sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((_, index) => `  <Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('\n')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encodeXml(CONTENT_TYPES) },
    { name: '_rels/.rels', data: encodeXml(ROOT_RELS) },
    { name: 'xl/workbook.xml', data: encodeXml(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: encodeXml(workbookRels) },
    { name: 'xl/styles.xml', data: encodeXml(STYLES) },
  ];

  for (let i = 0; i < sheets.length; i++) {
    entries.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encodeXml(sheetXml(sheets[i]?.rows ?? [])),
    });
  }

  entries[0] = { name: '[Content_Types].xml', data: encodeXml(CONTENT_TYPES) };

  return createZip(entries);
}
