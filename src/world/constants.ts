import type { VoxelSizeM } from '../domain/units';

export interface GridConfig {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly chunk: number;
  readonly voxelSizeM: VoxelSizeM;
}

export const GRID: GridConfig = {
  sx: 128,
  sy: 320,
  sz: 128,
  chunk: 16,
  voxelSizeM: 0.25,
};

/** Dimensione di un voxel in metri: tutte le posizioni del player/camera sono in metri. */
export const VS = GRID.voxelSizeM;
export const SX = GRID.sx;
export const SY = GRID.sy;
export const SZ = GRID.sz;
export const CHUNK = GRID.chunk;

/** Livello del terreno in coordinate voxel; superficie = GROUND_LEVEL * VS metri. */
export const GROUND_LEVEL = 10;
export const GY = GROUND_LEVEL;

export const MAX_DEBRIS = 2600;
export const MAX_PARTICLES = 2200;

export interface SpawnPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export const SPAWN: SpawnPoint = {
  x: (GRID.sx * VS) / 2,
  y: GROUND_LEVEL * VS,
  z: (GRID.sz * VS) / 2,
  yaw: 0,
};

export interface WorkArea {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export const TARGET: WorkArea = { x0: 28, x1: 100, z0: 36, z1: 116 };
