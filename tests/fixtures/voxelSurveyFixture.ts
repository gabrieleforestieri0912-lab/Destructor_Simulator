import {
  scanVoxelSurvey,
  type VoxelSurvey,
  type VoxelSurveyGrid,
} from '../../src/modules/voxelSurvey';

export const FIXTURE_GRID: VoxelSurveyGrid = {
  sx: 2,
  sy: 3,
  sz: 2,
  voxelSizeM: 0.25,
};

/**
 * Piccola griglia 2×3×2 con cinque voxel solidi:
 * - y=0: erba (1) e terra (2)
 * - y=1: calcestruzzo (4) e legno (7)
 * - y=2: metallo (9)
 */
export function createFixtureData(): Uint8Array {
  const data = new Uint8Array(FIXTURE_GRID.sx * FIXTURE_GRID.sy * FIXTURE_GRID.sz);
  data[0] = 1;
  data[2] = 2;
  data[4] = 4;
  data[5] = 7;
  data[10] = 9;
  return data;
}

export function createSurveyFixture(): VoxelSurvey {
  return scanVoxelSurvey({
    data: createFixtureData(),
    grid: FIXTURE_GRID,
    area: { x0: 0, x1: 1, z0: 0, z1: 1, y0: 0 },
  });
}
