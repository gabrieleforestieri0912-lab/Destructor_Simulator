import type { VoxelSizeM } from '../domain/units';

/** Sentinel usato quando una colonna o l'intera area non contiene materiale. */
export const NO_SOLID_Y = -1;

export interface VoxelSurveyGrid {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly voxelSizeM: VoxelSizeM;
}

export interface VoxelSurveyArea {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  /** Primo indice Y incluso nell'indagine. */
  readonly y0: number;
}

export interface VoxelSurveySource {
  readonly data: Uint8Array;
  readonly grid: VoxelSurveyGrid;
  readonly area: VoxelSurveyArea;
}

export interface VoxelLayerSurvey {
  readonly y: number;
  readonly total: number;
  readonly countsByMaterial: ReadonlyMap<number, number>;
}

/** Risultato di una scansione readonly dei voxel nell'area di lavoro. */
export interface VoxelSurvey {
  readonly grid: VoxelSurveyGrid;
  readonly area: VoxelSurveyArea;
  readonly widthX: number;
  readonly widthZ: number;
  readonly columnCount: number;
  /** Topità massima solida per colonna, indicizzata come x + widthX * z. */
  readonly columnTopY: Int32Array;
  readonly layers: readonly VoxelLayerSurvey[];
  readonly countsByMaterial: ReadonlyMap<number, number>;
  readonly solidVoxels: number;
  readonly minY: number;
  readonly maxY: number;
}

const clampIndex = (value: number, max: number): number =>
  Math.max(0, Math.min(max, Math.floor(value)));

/**
 * Scansione pura e singola dell'area di lavoro. I moduli professionali
 * condividono questo risultato invece di attraversare più volte la griglia.
 */
export function scanVoxelSurvey(source: VoxelSurveySource): VoxelSurvey {
  const { data, grid, area } = source;
  const x0 = clampIndex(area.x0, grid.sx - 1);
  const x1 = clampIndex(area.x1, grid.sx - 1);
  const z0 = clampIndex(area.z0, grid.sz - 1);
  const z1 = clampIndex(area.z1, grid.sz - 1);
  const y0 = clampIndex(area.y0, grid.sy - 1);
  const widthX = Math.max(0, x1 - x0 + 1);
  const widthZ = Math.max(0, z1 - z0 + 1);
  const columnCount = widthX * widthZ;
  const columnTopY = new Int32Array(columnCount);
  columnTopY.fill(NO_SOLID_Y);

  const layers: VoxelLayerSurvey[] = [];
  for (let y = 0; y < grid.sy; y++) {
    layers.push({ y, total: 0, countsByMaterial: new Map<number, number>() });
  }
  const layerCountsByY: Map<number, number>[] = layers.map((layer) => new Map(layer.countsByMaterial));

  const countsByMaterial = new Map<number, number>();
  let solidVoxels = 0;
  let minY = grid.sy;
  let maxY = NO_SOLID_Y;

  if (widthX > 0 && widthZ > 0 && y0 < grid.sy) {
    for (let y = y0; y < grid.sy; y++) {
      const layerCounts = layerCountsByY[y];
      if (layerCounts === undefined) continue;
      let layerTotal = 0;

      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const index = x + grid.sx * (z + grid.sz * y);
          const material = data[index] ?? 0;
          if (material === 0) continue;

          layerTotal += 1;
          solidVoxels += 1;
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);

          const total = countsByMaterial.get(material) ?? 0;
          countsByMaterial.set(material, total + 1);
          const layerCount = layerCounts.get(material) ?? 0;
          layerCounts.set(material, layerCount + 1);

          const column = (z - z0) * widthX + (x - x0);
          const currentTop = columnTopY[column] ?? NO_SOLID_Y;
          if (y > currentTop) columnTopY[column] = y;
        }
      }

      layers[y] = { y, total: layerTotal, countsByMaterial: layerCounts };
    }
  }

  const normalizedArea: VoxelSurveyArea = { x0, x1, z0, z1, y0 };
  return {
    grid,
    area: normalizedArea,
    widthX,
    widthZ,
    columnCount,
    columnTopY,
    layers,
    countsByMaterial,
    solidVoxels,
    minY: solidVoxels === 0 ? NO_SOLID_Y : minY,
    maxY,
  };
}
