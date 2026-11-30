import { CATALOG_DISCLAIMER, materialById } from '../domain/materialCatalog';
import {
  countToVolume,
  cubicMeters,
  kilogramsToTonnes,
  meters,
  volumeToMass,
  type CubicMeters,
  type Meters,
  type Tonnes,
} from '../domain/units';
import { NO_SOLID_Y, type VoxelSurvey } from './voxelSurvey';

/** Categoria del catalogo usata come densità predefinita per il terreno. */
export const EARTHWORKS_MATERIAL_CATALOG_ID = 2;
export const EARTHWORKS_DISCLAIMER =
  'Stima geometrica di taglio e riempimento rispetto alla quota di progetto. Non è un computo esecutivo di scavo e non verifica stabilità o idoneità dei terreni.';

export interface EarthworksEstimate {
  readonly designLevelM: Meters;
  readonly designY: number;
  readonly cutVoxels: number;
  readonly fillVoxels: number;
  readonly cutVolumeM3: CubicMeters;
  readonly fillVolumeM3: CubicMeters;
  readonly netVolumeM3: CubicMeters;
  readonly estimatedNetMassTonnes: Tonnes;
  readonly densityKgM3: number;
  readonly source: string;
  readonly disclaimer: string;
}

/**
 * Confronta la superficie solida dell'area di lavoro con un piano orizzontale.
 * Il risultato è un volume geometrico, non una verifica geotecnica.
 */
export function estimateEarthworks(survey: VoxelSurvey, designLevelM: Meters): EarthworksEstimate {
  const grid = survey.grid;
  const area = survey.area;
  const voxelSizeM = survey.grid.voxelSizeM;
  const rawY = Math.round(designLevelM / voxelSizeM);
  const designY = Math.max(area.y0, Math.min(grid.sy - 1, rawY));

  let cutVoxels = 0;
  for (let y = designY; y < grid.sy; y++) {
    const layer = survey.layers[y];
    if (layer !== undefined) cutVoxels += layer.total;
  }

  let fillVoxels = 0;
  for (let column = 0; column < survey.columnCount; column++) {
    const top = survey.columnTopY[column] ?? NO_SOLID_Y;
    if (top >= designY) continue;
    const firstScannedY = top === NO_SOLID_Y ? area.y0 : top + 1;
    fillVoxels += Math.max(0, designY - firstScannedY);
  }

  const cutVolumeM3 = countToVolume(cutVoxels, voxelSizeM);
  const fillVolumeM3 = countToVolume(fillVoxels, voxelSizeM);
  const netVolumeM3 = cubicMeters(cutVolumeM3 - fillVolumeM3);
  const record = materialById(EARTHWORKS_MATERIAL_CATALOG_ID);
  const densityKgM3 = record?.densityKgM3 ?? 0;
  const estimatedNetMassTonnes = kilogramsToTonnes(
    volumeToMass(netVolumeM3, densityKgM3),
  );

  return {
    designLevelM: meters(designY * voxelSizeM),
    designY,
    cutVoxels,
    fillVoxels,
    cutVolumeM3,
    fillVolumeM3,
    netVolumeM3,
    estimatedNetMassTonnes,
    densityKgM3,
    source: record?.source ?? CATALOG_DISCLAIMER,
    disclaimer: EARTHWORKS_DISCLAIMER,
  };
}
