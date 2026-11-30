import { CATALOG_DISCLAIMER, catalogIdForVoxel, materialById } from '../domain/materialCatalog';
import {
  countToVolume,
  cubicMeters,
  euros,
  kilograms,
  kilogramsToTonnes,
  tonnes,
  volumeToMass,
  type CubicMeters,
  type Euros,
  type Kilograms,
  type Tonnes,
} from '../domain/units';
import type { VoxelSurvey } from './voxelSurvey';

/** Scala delle percentuali espresse come 0–100 nel catalogo materiali. */
export const PERCENT_SCALE = 100;
export const WASTE_AUDIT_DISCLAIMER =
  'Computo indicativo basato su densità e percentuali predefinite, da verificare. I codici rifiuto vanno compilati dall’operatore: il risultato non sostituisce un audit normativo.';
const UNCATALOGED_NAME = 'Materiale non catalogato';

export interface WasteAuditRow {
  readonly catalogId: number;
  readonly name: string;
  readonly wasteCode: string;
  readonly voxelCount: number;
  readonly volumeM3: CubicMeters;
  readonly estimatedMassTonnes: Tonnes;
  readonly recyclablePct: number;
  readonly recoverableMassTonnes: Tonnes;
  readonly disposalCostEuros: Euros;
  readonly recoveryRevenueEuros: Euros;
  readonly co2Kg: Kilograms;
  readonly source: string;
}

export interface WasteAudit {
  readonly rows: readonly WasteAuditRow[];
  readonly totalVoxels: number;
  readonly unclassifiedVoxels: number;
  readonly missingWasteCodes: number;
  readonly totalVolumeM3: CubicMeters;
  readonly totalMassTonnes: Tonnes;
  readonly recoverableMassTonnes: Tonnes;
  readonly disposalCostEuros: Euros;
  readonly recoveryRevenueEuros: Euros;
  readonly co2Kg: Kilograms;
  readonly disclaimer: string;
}

interface Accumulator {
  readonly catalogId: number;
  readonly name: string;
  readonly wasteCode: string;
  readonly densityKgM3: number;
  readonly recyclablePct: number;
  readonly disposalCostPerTonne: number;
  readonly recoveryRevenuePerTonne: number;
  readonly co2FactorKgPerTonne: number;
  readonly source: string;
  voxelCount: number;
}

function accumulatorFor(catalogId: number): Accumulator {
  const record = materialById(catalogId);
  return {
    catalogId,
    name: record?.name ?? UNCATALOGED_NAME,
    wasteCode: record?.wasteCode ?? '',
    densityKgM3: record?.densityKgM3 ?? 0,
    recyclablePct: record?.recyclablePct ?? 0,
    disposalCostPerTonne: record?.disposalCostPerTonne ?? 0,
    recoveryRevenuePerTonne: record?.recoveryRevenuePerTonne ?? 0,
    co2FactorKgPerTonne: record?.co2FactorKgPerTonne ?? 0,
    source: record?.source ?? CATALOG_DISCLAIMER,
    voxelCount: 0,
  };
}

/** Raggruppa i voxel per categoria di catalogo e stima masse, recupero e costi. */
export function buildWasteAudit(survey: VoxelSurvey): WasteAudit {
  const groups = new Map<number, Accumulator>();
  for (const [voxelMaterialId, count] of survey.countsByMaterial) {
    const catalogId = catalogIdForVoxel(voxelMaterialId);
    const group = groups.get(catalogId) ?? accumulatorFor(catalogId);
    group.voxelCount += count;
    groups.set(catalogId, group);
  }

  const rows: WasteAuditRow[] = [];
  for (const group of Array.from(groups.values()).sort((a, b) => a.catalogId - b.catalogId)) {
    const volumeM3 = countToVolume(group.voxelCount, survey.grid.voxelSizeM);
    const massKg = volumeToMass(volumeM3, group.densityKgM3);
    const massTonnes = kilogramsToTonnes(massKg);
    const recoverableMassTonnes = tonnes((massTonnes * group.recyclablePct) / PERCENT_SCALE);
    rows.push({
      catalogId: group.catalogId,
      name: group.name,
      wasteCode: group.wasteCode,
      voxelCount: group.voxelCount,
      volumeM3,
      estimatedMassTonnes: massTonnes,
      recyclablePct: group.recyclablePct,
      recoverableMassTonnes,
      disposalCostEuros: euros(massTonnes * group.disposalCostPerTonne),
      recoveryRevenueEuros: euros(massTonnes * group.recoveryRevenuePerTonne),
      co2Kg: kilograms(massTonnes * group.co2FactorKgPerTonne),
      source: group.source,
    });
  }

  const sum = <T extends number>(values: readonly T[]): number =>
    values.reduce((total, value) => total + value, 0);
  const unclassified = groups.get(0)?.voxelCount ?? 0;

  return {
    rows,
    totalVoxels: survey.solidVoxels,
    unclassifiedVoxels: unclassified,
    missingWasteCodes: rows.filter((row) => row.wasteCode === '').length,
    totalVolumeM3: cubicMeters(sum(rows.map((row) => row.volumeM3))),
    totalMassTonnes: tonnes(sum(rows.map((row) => row.estimatedMassTonnes))),
    recoverableMassTonnes: tonnes(sum(rows.map((row) => row.recoverableMassTonnes))),
    disposalCostEuros: euros(sum(rows.map((row) => row.disposalCostEuros))),
    recoveryRevenueEuros: euros(sum(rows.map((row) => row.recoveryRevenueEuros))),
    co2Kg: kilograms(sum(rows.map((row) => row.co2Kg))),
    disclaimer: WASTE_AUDIT_DISCLAIMER,
  };
}
