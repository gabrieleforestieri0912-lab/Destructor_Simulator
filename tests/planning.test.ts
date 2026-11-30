import { describe, expect, it } from 'vitest';

import {
  PLANNING_DISCLAIMER,
  buildDemolitionPlan,
} from '../src/modules/planning';
import { scanVoxelSurvey } from '../src/modules/voxelSurvey';
import { FIXTURE_GRID, createSurveyFixture } from './fixtures/voxelSurveyFixture';

describe('piano di demolizione indicativo', () => {
  it('suddivide il volume in bande di quota e somma le quantità', () => {
    const plan = buildDemolitionPlan(createSurveyFixture());
    expect(plan.phases.map((phase) => phase.index)).toEqual([1, 2, 3]);
    expect(plan.totalVoxels).toBe(5);
    expect(plan.totalVolumeM3).toBeCloseTo(0.078125);
    expect(plan.totalEstimatedMassKg).toBeCloseTo(222.65625);

    const first = plan.phases[0];
    expect(first?.fromY).toBe(0);
    expect(first?.toY).toBe(0);
    expect(first?.fromM).toBe(0);
    expect(first?.toM).toBe(0.25);
    expect(first?.voxelCount).toBe(2);
    expect(first?.estimatedMassKg).toBeCloseTo(53.125);
    expect(first?.materials.map((material) => material.materialId)).toEqual([1, 2]);
  });

  it('accetta un numero diverso di fasi', () => {
    const plan = buildDemolitionPlan(createSurveyFixture(), 2);
    expect(plan.phases).toHaveLength(2);
    expect(plan.phases[0]?.voxelCount).toBe(4);
    expect(plan.phases[1]?.voxelCount).toBe(1);
    expect(plan.totalVoxels).toBe(5);
  });

  it('rifiuta un numero non positivo di fasi', () => {
    expect(() => buildDemolitionPlan(createSurveyFixture(), 0)).toThrow('almeno una fase');
  });

  it('restituisce un piano vuoto per un’area senza solidi', () => {
    const empty = scanVoxelSurvey({
      data: new Uint8Array(FIXTURE_GRID.sx * FIXTURE_GRID.sy * FIXTURE_GRID.sz),
      grid: FIXTURE_GRID,
      area: { x0: 0, x1: 1, z0: 0, z1: 1, y0: 0 },
    });
    const plan = buildDemolitionPlan(empty);
    expect(plan.phases).toEqual([]);
    expect(plan.totalVoxels).toBe(0);
    expect(plan.disclaimer).toBe(PLANNING_DISCLAIMER);
  });

  it('dichiara che il piano non è una verifica strutturale', () => {
    const plan = buildDemolitionPlan(createSurveyFixture());
    expect(plan.disclaimer).toContain('non verifica strutturale');
    expect(plan.disclaimer).not.toContain('verificata');
  });
});
