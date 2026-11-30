import type { EarthworksEstimate } from './earthworks';
import type { DemolitionPlan } from './planning';
import type { TrainingProgress } from './training';
import type { VoxelSurvey } from './voxelSurvey';
import type { WasteAudit } from './wasteAudit';

export const REPORT_SCHEMA_VERSION = 1;
export const REPORT_DISCLAIMER =
  'Report generato dal software. I crolli sono simulati solo come connessione BFS al terreno: il report non è una verifica strutturale. Le stime usano valori predefiniti, da verificare.';

const CSV_SEPARATOR = ';';
const CSV_BOM = '\uFEFF';
const CSV_NEWLINE = '\r\n';
const CSV_NOTE_LABEL = 'NOTA';
const JSON_INDENT = 2;

export type ReportModuleId = 'planning' | 'waste' | 'training' | 'earthworks';
export type ReportFormat = 'csv' | 'json' | 'pdf';

export interface ReportMetadata {
  readonly projectName: string;
  readonly softwareName: string;
  readonly generatedAt: string;
  readonly voxelSizeM: number;
  readonly grid: {
    readonly sx: number;
    readonly sy: number;
    readonly sz: number;
  };
  readonly area: {
    readonly x0: number;
    readonly x1: number;
    readonly z0: number;
    readonly z1: number;
    readonly y0: number;
  };
}

export interface ModuleReport {
  readonly schemaVersion: number;
  readonly metadata: ReportMetadata;
  readonly planning: DemolitionPlan;
  readonly wasteAudit: WasteAudit;
  readonly training: TrainingProgress;
  readonly earthworks: EarthworksEstimate;
  readonly disclaimer: string;
}

export interface ModuleReportInput {
  readonly projectName: string;
  readonly softwareName: string;
  readonly survey: VoxelSurvey;
  readonly plan: DemolitionPlan;
  readonly audit: WasteAudit;
  readonly training: TrainingProgress;
  readonly earthworks: EarthworksEstimate;
}

export function buildModuleReport(input: ModuleReportInput, now: Date = new Date()): ModuleReport {
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    metadata: {
      projectName: input.projectName,
      softwareName: input.softwareName,
      generatedAt: now.toISOString(),
      voxelSizeM: input.survey.grid.voxelSizeM,
      grid: {
        sx: input.survey.grid.sx,
        sy: input.survey.grid.sy,
        sz: input.survey.grid.sz,
      },
      area: { ...input.survey.area },
    },
    planning: input.plan,
    wasteAudit: input.audit,
    training: input.training,
    earthworks: input.earthworks,
    disclaimer: REPORT_DISCLAIMER,
  };
}

type CsvValue = string | number | boolean;

const csvCell = (value: CsvValue): string => {
  const text = String(value);
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const csvRow = (values: readonly CsvValue[]): string =>
  values.map(csvCell).join(CSV_SEPARATOR);

const csvDocument = (rows: readonly (readonly CsvValue[])[]): string =>
  `${rows.map(csvRow).join(CSV_NEWLINE)}${CSV_NEWLINE}`;

const withNote = (document: string, note: string): string =>
  `${document}${CSV_NEWLINE}${csvRow([CSV_NOTE_LABEL, note])}${CSV_NEWLINE}`;

function planningCsv(plan: DemolitionPlan): string {
  const rows: CsvValue[][] = [
    [
      'fase',
      'da_m',
      'a_m',
      'materiale_id',
      'catalogo_id',
      'materiale',
      'voxel',
      'volume_m3',
      'massa_kg',
      'fonte',
    ],
  ];
  for (const phase of plan.phases) {
    if (phase.materials.length === 0) {
      rows.push([
        phase.index,
        phase.fromM,
        phase.toM,
        '',
        '',
        '',
        phase.voxelCount,
        phase.volumeM3,
        phase.estimatedMassKg,
        '',
      ]);
      continue;
    }
    for (const material of phase.materials) {
      rows.push([
        phase.index,
        phase.fromM,
        phase.toM,
        material.materialId,
        material.catalogId,
        material.name,
        material.voxelCount,
        material.volumeM3,
        material.estimatedMassKg,
        material.source,
      ]);
    }
  }
  rows.push([], ['TOTALE', '', '', '', '', '', plan.totalVoxels, plan.totalVolumeM3, plan.totalEstimatedMassKg, '']);
  return withNote(csvDocument(rows), plan.disclaimer);
}

function wasteCsv(audit: WasteAudit): string {
  const rows: CsvValue[][] = [
    [
      'catalogo_id',
      'materiale',
      'codice_rifiuto',
      'voxel',
      'volume_m3',
      'massa_t',
      'recuperabile_pct',
      'recuperabile_t',
      'smaltimento_eur',
      'recupero_eur',
      'co2_kg',
      'fonte',
    ],
    ...audit.rows.map((row): CsvValue[] => [
      row.catalogId,
      row.name,
      row.wasteCode,
      row.voxelCount,
      row.volumeM3,
      row.estimatedMassTonnes,
      row.recyclablePct,
      row.recoverableMassTonnes,
      row.disposalCostEuros,
      row.recoveryRevenueEuros,
      row.co2Kg,
      row.source,
    ]),
  ];
  rows.push(
    [],
    [
      'TOTALE',
      '',
      `codici mancanti: ${audit.missingWasteCodes}`,
      audit.totalVoxels,
      audit.totalVolumeM3,
      audit.totalMassTonnes,
      '',
      audit.recoverableMassTonnes,
      audit.disposalCostEuros,
      audit.recoveryRevenueEuros,
      audit.co2Kg,
      '',
    ],
  );
  return withNote(csvDocument(rows), audit.disclaimer);
}

function trainingCsv(training: TrainingProgress): string {
  const rows: CsvValue[][] = [
    ['passaggio', 'completato'],
    ...training.steps.map((step): CsvValue[] => [step.id, step.completed]),
    [],
    ['completati', training.completed],
    ['totale', training.total],
  ];
  return withNote(csvDocument(rows), training.disclaimer);
}

function earthworksCsv(estimate: EarthworksEstimate): string {
  const rows: CsvValue[][] = [
    ['voce', 'valore', 'unita'],
    ['quota_progetto', estimate.designLevelM, 'm'],
    ['taglio', estimate.cutVolumeM3, 'm3'],
    ['riempimento', estimate.fillVolumeM3, 'm3'],
    ['bilancio_netto', estimate.netVolumeM3, 'm3'],
    ['massa_netta', estimate.estimatedNetMassTonnes, 't'],
    ['densita', estimate.densityKgM3, 'kg/m3'],
    ['fonte', estimate.source, ''],
  ];
  return withNote(csvDocument(rows), estimate.disclaimer);
}

export function reportToCsv(report: ModuleReport, module: ReportModuleId): string {
  let document: string;
  switch (module) {
    case 'planning':
      document = planningCsv(report.planning);
      break;
    case 'waste':
      document = wasteCsv(report.wasteAudit);
      break;
    case 'training':
      document = trainingCsv(report.training);
      break;
    case 'earthworks':
      document = earthworksCsv(report.earthworks);
      break;
  }
  return `${CSV_BOM}${document}${csvRow([CSV_NOTE_LABEL, REPORT_DISCLAIMER])}${CSV_NEWLINE}`;
}

export function reportToJson(report: ModuleReport): string {
  return JSON.stringify(report, null, JSON_INDENT);
}

export function sanitizeFileName(value: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : 'demoplan';
}

export function reportFileName(
  report: ModuleReport,
  module: ReportModuleId,
  format: ReportFormat,
): string {
  const stamp = report.metadata.generatedAt.replace(/[:.]/g, '-');
  return `${sanitizeFileName(report.metadata.projectName)}-${module}-${stamp}.${format}`;
}
