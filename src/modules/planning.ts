import { CATALOG_DISCLAIMER, catalogIdForVoxel, materialById } from '../domain/materialCatalog';
import {
  cubicMeters,
  kilograms,
  meters,
  volumeToMass,
  type CubicMeters,
  type Kilograms,
  type Meters,
  type VoxelSizeM,
} from '../domain/units';
import { NO_SOLID_Y, type VoxelLayerSurvey, type VoxelSurvey } from './voxelSurvey';

/** Numero predefinito di bande di quota per il piano indicativo. */
export const PLANNING_PHASE_COUNT = 3;
export const PLANNING_DISCLAIMER =
  'Sequenza indicativa per la pianificazione, non verifica strutturale. Le quantità sono stime basate su valori predefiniti, da verificare.';
const UNCATALOGED_NAME = 'Materiale non catalogato';

export interface MaterialEstimate {
  readonly materialId: number;
  readonly catalogId: number;
  readonly name: string;
  readonly voxelCount: number;
  readonly volumeM3: CubicMeters;
  readonly estimatedMassKg: Kilograms;
  readonly source: string;
}

export interface DemolitionPhase {
  readonly index: number;
  readonly fromY: number;
  readonly toY: number;
  readonly fromM: Meters;
  readonly toM: Meters;
  readonly voxelCount: number;
  readonly volumeM3: CubicMeters;
  readonly estimatedMassKg: Kilograms;
  readonly materials: readonly MaterialEstimate[];
}

export interface DemolitionPlan {
  readonly phases: readonly DemolitionPhase[];
  readonly totalVoxels: number;
  readonly totalVolumeM3: CubicMeters;
  readonly totalEstimatedMassKg: Kilograms;
  readonly disclaimer: string;
}

function estimateMaterial(
  materialId: number,
  voxelCount: number,
  voxelSizeM: VoxelSizeM,
): MaterialEstimate {
  const catalogId = catalogIdForVoxel(materialId);
  const record = materialById(catalogId);
  const volumeM3 = cubicMeters(voxelCount * voxelSizeM * voxelSizeM * voxelSizeM);
  const estimatedMassKg =
    record === undefined ? kilograms(0) : volumeToMass(volumeM3, record.densityKgM3);
  return {
    materialId,
    catalogId,
    name: record?.name ?? UNCATALOGED_NAME,
    voxelCount,
    volumeM3,
    estimatedMassKg,
    source: record?.source ?? CATALOG_DISCLAIMER,
  };
}

function collectMaterials(layers: readonly VoxelLayerSurvey[], fromY: number, toY: number): Map<number, number> {
  const totals = new Map<number, number>();
  for (let y = fromY; y <= toY; y++) {
    const layer = layers[y];
    if (layer === undefined) continue;
    for (const [materialId, count] of layer.countsByMaterial) {
      totals.set(materialId, (totals.get(materialId) ?? 0) + count);
    }
  }
  return totals;
}

/**
 * Piano indicativo suddiviso in bande di quota dall'alto verso il basso.
 * Non stabilisce una sequenza strutturale né giudizi di idoneità.
 */
export function buildDemolitionPlan(
  survey: VoxelSurvey,
  phaseCount: number = PLANNING_PHASE_COUNT,
): DemolitionPlan {
  if (phaseCount <= 0) throw new Error('Il piano richiede almeno una fase');

  const empty: DemolitionPlan = {
    phases: [],
    totalVoxels: 0,
    totalVolumeM3: cubicMeters(0),
    totalEstimatedMassKg: kilograms(0),
    disclaimer: PLANNING_DISCLAIMER,
  };
  if (survey.solidVoxels === 0 || survey.minY === NO_SOLID_Y) return empty;

  const voxelSizeM = survey.grid.voxelSizeM;
  const height = survey.maxY - survey.minY + 1;
  const bandSize = Math.ceil(height / phaseCount);
  const phases: DemolitionPhase[] = [];

  for (let index = 0; index < phaseCount; index++) {
    const fromY = survey.minY + index * bandSize;
    const toY = Math.min(survey.maxY, fromY + bandSize - 1);
    if (fromY > survey.maxY || toY < fromY) continue;

    const totals = collectMaterials(survey.layers, fromY, toY);
    const materials = Array.from(totals.entries())
      .map(([materialId, count]) => estimateMaterial(materialId, count, voxelSizeM))
      .sort((a, b) => b.voxelCount - a.voxelCount);

    let voxelCount = 0;
    let volume = 0;
    let mass = 0;
    for (const material of materials) {
      voxelCount += material.voxelCount;
      volume += material.volumeM3;
      mass += material.estimatedMassKg;
    }

    phases.push({
      index: index + 1,
      fromY,
      toY,
      fromM: meters(fromY * voxelSizeM),
      toM: meters((toY + 1) * voxelSizeM),
      voxelCount,
      volumeM3: cubicMeters(volume),
      estimatedMassKg: kilograms(mass),
      materials,
    });
  }

  const totalVolume = phases.reduce((sum, phase) => sum + phase.volumeM3, 0);
  const totalMass = phases.reduce((sum, phase) => sum + phase.estimatedMassKg, 0);
  return {
    phases,
    totalVoxels: phases.reduce((sum, phase) => sum + phase.voxelCount, 0),
    totalVolumeM3: cubicMeters(totalVolume),
    totalEstimatedMassKg: kilograms(totalMass),
    disclaimer: PLANNING_DISCLAIMER,
  };
}
