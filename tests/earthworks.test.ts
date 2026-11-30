import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { EARTHWORKS_DISCLAIMER, estimateEarthworks } from '../src/modules/earthworks';
import { scanVoxelSurvey } from '../src/modules/voxelSurvey';
import {
  FIXTURE_GRID,
  createFixtureData,
  createSurveyFixture,
} from './fixtures/voxelSurveyFixture';

describe('movimento terra indicativo', () => {
  it('calcola taglio rispetto a una quota di progetto', () => {
    const estimate = estimateEarthworks(createSurveyFixture(), meters(0.25));
    expect(estimate.designY).toBe(1);
    expect(estimate.cutVoxels).toBe(3);
    expect(estimate.fillVoxels).toBe(1);
    expect(estimate.cutVolumeM3).toBeCloseTo(0.046875);
    expect(estimate.fillVolumeM3).toBeCloseTo(0.015625);
    expect(estimate.netVolumeM3).toBeCloseTo(0.03125);
    expect(estimate.estimatedNetMassTonnes).toBeCloseTo(0.05625);
  });

  it('evidenzia un bilancio negativo quando prevale il riempimento', () => {
    const estimate = estimateEarthworks(createSurveyFixture(), meters(0.5));
    expect(estimate.designY).toBe(2);
    expect(estimate.cutVoxels).toBe(1);
    expect(estimate.fillVoxels).toBe(2);
    expect(estimate.netVolumeM3).toBeCloseTo(-0.015625);
    expect(estimate.estimatedNetMassTonnes).toBeCloseTo(-0.028125);
  });

  it('limita la quota all’intervallo disponibile', () => {
    const high = estimateEarthworks(createSurveyFixture(), meters(99));
    expect(high.designY).toBe(2);
    expect(high.designLevelM).toBe(0.5);

    const low = estimateEarthworks(createSurveyFixture(), meters(-99));
    expect(low.designY).toBe(0);
    expect(low.designLevelM).toBe(0);
    expect(low.cutVoxels).toBe(5);
  });

  it('non conta riempimento sotto la quota iniziale della scansione', () => {
    const survey = scanVoxelSurvey({
      data: createFixtureData(),
      grid: FIXTURE_GRID,
      area: { x0: 0, x1: 1, z0: 0, z1: 1, y0: 1 },
    });
    const estimate = estimateEarthworks(survey, meters(0.25));
    expect(estimate.designY).toBe(1);
    expect(estimate.fillVoxels).toBe(0);
  });

  it('dichiara che la stima non è un computo esecutivo', () => {
    const estimate = estimateEarthworks(createSurveyFixture(), meters(0.5));
    expect(estimate.disclaimer).toBe(EARTHWORKS_DISCLAIMER);
    expect(estimate.disclaimer).toContain('Non è un computo esecutivo');
  });
});
