import { describe, expect, it } from 'vitest';

import { NO_SOLID_Y, scanVoxelSurvey } from '../src/modules/voxelSurvey';
import { FIXTURE_GRID, createSurveyFixture } from './fixtures/voxelSurveyFixture';

describe('indagine voxel condivisa', () => {
  it('conta materiali, strati e solidi nell’area', () => {
    const survey = createSurveyFixture();
    expect(survey.solidVoxels).toBe(5);
    expect(survey.countsByMaterial.get(1)).toBe(1);
    expect(survey.countsByMaterial.get(2)).toBe(1);
    expect(survey.countsByMaterial.get(4)).toBe(1);
    expect(survey.countsByMaterial.get(7)).toBe(1);
    expect(survey.countsByMaterial.get(9)).toBe(1);
    expect(survey.layers[0]?.total).toBe(2);
    expect(survey.layers[1]?.total).toBe(2);
    expect(survey.layers[2]?.total).toBe(1);
    expect(survey.minY).toBe(0);
    expect(survey.maxY).toBe(2);
  });

  it('registra la quota massima solida di ogni colonna', () => {
    const survey = createSurveyFixture();
    expect(Array.from(survey.columnTopY)).toEqual([1, 1, 2, -1]);
    expect(survey.widthX).toBe(2);
    expect(survey.widthZ).toBe(2);
    expect(survey.columnCount).toBe(4);
  });

  it('gestisce un’area vuota con il sentinella dedicato', () => {
    const data = new Uint8Array(FIXTURE_GRID.sx * FIXTURE_GRID.sy * FIXTURE_GRID.sz);
    const survey = scanVoxelSurvey({
      data,
      grid: FIXTURE_GRID,
      area: { x0: 0, x1: 1, z0: 0, z1: 1, y0: 0 },
    });
    expect(survey.solidVoxels).toBe(0);
    expect(survey.minY).toBe(NO_SOLID_Y);
    expect(survey.maxY).toBe(NO_SOLID_Y);
  });

  it('limita l’area ai bordi della griglia', () => {
    const data = new Uint8Array(FIXTURE_GRID.sx * FIXTURE_GRID.sy * FIXTURE_GRID.sz);
    const survey = scanVoxelSurvey({
      data,
      grid: FIXTURE_GRID,
      area: { x0: -4, x1: 99, z0: -2, z1: 99, y0: 0 },
    });
    expect(survey.area.x0).toBe(0);
    expect(survey.area.x1).toBe(FIXTURE_GRID.sx - 1);
    expect(survey.area.z0).toBe(0);
    expect(survey.area.z1).toBe(FIXTURE_GRID.sz - 1);
  });
});
