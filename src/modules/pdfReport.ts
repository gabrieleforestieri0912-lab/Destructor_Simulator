import type { ModuleReport } from './report';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 50;
const TITLE_SIZE = 16;
const HEADING_SIZE = 12;
const BODY_SIZE = 10;
const SMALL_SIZE = 8;

const FIXED_DECIMALS = 3;

const fixed = (value: number, decimals = FIXED_DECIMALS): string => value.toFixed(decimals);

interface PdfBuilder {
  readonly pages: string[][];
  currentPage: string[];
  y: number;
}

function createBuilder(): PdfBuilder {
  const builder: PdfBuilder = { pages: [], currentPage: [], y: PAGE_HEIGHT - MARGIN };
  builder.pages.push(builder.currentPage);
  return builder;
}

function newPage(builder: PdfBuilder): void {
  builder.currentPage = [];
  builder.pages.push(builder.currentPage);
  builder.y = PAGE_HEIGHT - MARGIN;
}

function ensureSpace(builder: PdfBuilder, height: number): void {
  if (builder.y - height < MARGIN) newPage(builder);
}

function pdfEscape(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function pdfText(text: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    result += code <= 255 ? text[i] : '?';
  }
  return result;
}

function textOp(x: number, y: number, size: number, font: 'F1' | 'F2', text: string): string {
  return `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(pdfText(text))}) Tj ET`;
}

function drawText(builder: PdfBuilder, x: number, size: number, font: 'F1' | 'F2', text: string): void {
  ensureSpace(builder, size + 4);
  builder.currentPage.push(textOp(x, builder.y, size, font, text));
  builder.y -= size + 4;
}

function drawLine(builder: PdfBuilder, fromX: number, toX: number): void {
  ensureSpace(builder, 4);
  builder.currentPage.push(`${fromX} ${builder.y} m ${toX} ${builder.y} l S`);
  builder.y -= 4;
}

function drawSpacer(builder: PdfBuilder, height: number): void {
  ensureSpace(builder, height);
  builder.y -= height;
}

function drawKeyValue(builder: PdfBuilder, label: string, value: string): void {
  drawText(builder, MARGIN, BODY_SIZE, 'F1', `${label}: ${value}`);
}

function drawHeading(builder: PdfBuilder, text: string): void {
  drawSpacer(builder, 6);
  drawText(builder, MARGIN, HEADING_SIZE, 'F2', text);
  drawLine(builder, MARGIN, PAGE_WIDTH - MARGIN);
}

function buildReportContent(report: ModuleReport): string[] {
  const builder = createBuilder();
  drawText(builder, MARGIN, TITLE_SIZE, 'F2', 'DemoPlan - Report professionale');
  drawText(builder, MARGIN, BODY_SIZE, 'F1', `Progetto: ${report.metadata.projectName}`);
  drawText(builder, MARGIN, BODY_SIZE, 'F1', `Software: ${report.metadata.softwareName}`);
  drawText(builder, MARGIN, BODY_SIZE, 'F1', `Generato: ${report.metadata.generatedAt}`);
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', `Voxel: ${report.metadata.voxelSizeM} m - Griglia: ${report.metadata.grid.sx} x ${report.metadata.grid.sy} x ${report.metadata.grid.sz}`);
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', `Area: x ${report.metadata.area.x0}-${report.metadata.area.x1}, z ${report.metadata.area.z0}-${report.metadata.area.z1}, y da ${report.metadata.area.y0}`);

  drawHeading(builder, 'Pianificazione demolizioni');
  drawKeyValue(builder, 'Voxel totali', String(report.planning.totalVoxels));
  drawKeyValue(builder, 'Volume totale (m3)', fixed(report.planning.totalVolumeM3));
  drawKeyValue(builder, 'Massa stimata (kg)', fixed(report.planning.totalEstimatedMassKg));
  for (const phase of report.planning.phases) {
    drawText(builder, MARGIN + 8, BODY_SIZE, 'F2', `Fase ${phase.index}: ${fixed(phase.fromM, 2)}-${fixed(phase.toM, 2)} m`);
    drawKeyValue(builder, '  Voxel', String(phase.voxelCount));
    drawKeyValue(builder, '  Volume (m3)', fixed(phase.volumeM3));
    drawKeyValue(builder, '  Massa (kg)', fixed(phase.estimatedMassKg));
    for (const material of phase.materials) {
      drawText(builder, MARGIN + 16, SMALL_SIZE, 'F1', `${material.name}: ${material.voxelCount} voxel, ${fixed(material.estimatedMassKg)} kg`);
    }
  }
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', report.planning.disclaimer);

  drawHeading(builder, 'Audit rifiuti');
  drawKeyValue(builder, 'Voxel totali', String(report.wasteAudit.totalVoxels));
  drawKeyValue(builder, 'Volume totale (m3)', fixed(report.wasteAudit.totalVolumeM3));
  drawKeyValue(builder, 'Massa totale (t)', fixed(report.wasteAudit.totalMassTonnes));
  drawKeyValue(builder, 'Recuperabile (t)', fixed(report.wasteAudit.recoverableMassTonnes));
  drawKeyValue(builder, 'Costo smaltimento (EUR)', fixed(report.wasteAudit.disposalCostEuros));
  drawKeyValue(builder, 'Ricavo recupero (EUR)', fixed(report.wasteAudit.recoveryRevenueEuros));
  drawKeyValue(builder, 'CO2 stimata (kg)', fixed(report.wasteAudit.co2Kg));
  drawKeyValue(builder, 'Codici da compilare', String(report.wasteAudit.missingWasteCodes));
  for (const row of report.wasteAudit.rows) {
    drawText(builder, MARGIN + 8, BODY_SIZE, 'F2', row.name);
    drawKeyValue(builder, '  Codice rifiuto', row.wasteCode === '' ? '-' : row.wasteCode);
    drawKeyValue(builder, '  Voxel', String(row.voxelCount));
    drawKeyValue(builder, '  Massa (t)', fixed(row.estimatedMassTonnes));
    drawKeyValue(builder, '  Recuperabile (t)', fixed(row.recoverableMassTonnes));
  }
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', report.wasteAudit.disclaimer);

  drawHeading(builder, 'Formazione dimostrativa');
  drawKeyValue(builder, 'Completati', `${report.training.completed}/${report.training.total}`);
  for (const step of report.training.steps) {
    drawText(builder, MARGIN + 8, BODY_SIZE, 'F1', `${step.completed ? '[x]' : '[ ]'} ${step.id}`);
  }
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', report.training.disclaimer);

  drawHeading(builder, 'Movimento terra');
  drawKeyValue(builder, 'Quota di progetto (m)', fixed(report.earthworks.designLevelM, 2));
  drawKeyValue(builder, 'Taglio (m3)', fixed(report.earthworks.cutVolumeM3));
  drawKeyValue(builder, 'Riempimento (m3)', fixed(report.earthworks.fillVolumeM3));
  drawKeyValue(builder, 'Bilancio netto (m3)', fixed(report.earthworks.netVolumeM3));
  drawKeyValue(builder, 'Massa netta (t)', fixed(report.earthworks.estimatedNetMassTonnes));
  drawKeyValue(builder, 'Densita (kg/m3)', String(report.earthworks.densityKgM3));
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', report.earthworks.source);
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', report.earthworks.disclaimer);

  drawHeading(builder, 'Limiti dichiarati');
  drawText(builder, MARGIN, SMALL_SIZE, 'F1', report.disclaimer);

  const pageStreams: string[] = builder.pages.map((page) => page.join('\n'));
  return pageStreams;
}

function assemblePdf(pageStreams: string[]): Uint8Array {
  const encoder = new TextEncoder();
  const byteLength = (text: string): number => encoder.encode(text).length;

  const catalogId = 1;
  const pagesId = 2;
  const firstPageId = 3;
  const font1Id = firstPageId + pageStreams.length;
  const font2Id = font1Id + 1;
  const firstContentId = font2Id + 1;

  const pageIds = pageStreams.map((_, index) => firstPageId + index);
  const contentIds = pageStreams.map((_, index) => firstContentId + index);
  const totalObjects = firstContentId + pageStreams.length - 1;

  const slots = new Array<string>(totalObjects);
  slots[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  slots[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageStreams.length} >>`;
  pageIds.forEach((id, index) => {
    slots[id - 1] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${font1Id} 0 R /F2 ${font2Id} 0 R >> >> /Contents ${contentIds[index]} 0 R >>`;
  });
  slots[font1Id - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  slots[font2Id - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  contentIds.forEach((id, index) => {
    const stream = pageStreams[index] ?? '';
    slots[id - 1] = `<< /Length ${byteLength(stream)} >>\nstream\n${stream}\nendstream`;
  });

  let output = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < slots.length; i++) {
    offsets.push(byteLength(output));
    output += `${i + 1} 0 obj\n${slots[i]}\nendobj\n`;
  }
  const xrefOffset = byteLength(output);
  output += `xref\n0 ${totalObjects + 1}\n`;
  output += '0000000000 65535 f \n';
  for (let i = 1; i <= totalObjects; i++) {
    output += `${String(offsets[i] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${totalObjects + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encoder.encode(output);
}

export function reportToPdf(report: ModuleReport): Uint8Array {
  const pageStreams = buildReportContent(report);
  return assemblePdf(pageStreams);
}
