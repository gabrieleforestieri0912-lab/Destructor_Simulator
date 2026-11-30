import { describe, expect, it } from 'vitest';

import { WASTE_AUDIT_DISCLAIMER, buildWasteAudit } from '../src/modules/wasteAudit';
import { scanVoxelSurvey } from '../src/modules/voxelSurvey';
import { FIXTURE_GRID, createSurveyFixture } from './fixtures/voxelSurveyFixture';

describe('audit rifiuti', () => {
  it('raggruppa per categoria di catalogo e stima masse e recupero', () => {
    const audit = buildWasteAudit(createSurveyFixture());
    expect(audit.rows.map((row) => row.catalogId)).toEqual([1, 2, 4, 7, 9]);
    expect(audit.totalVoxels).toBe(5);
    expect(audit.unclassifiedVoxels).toBe(0);
    expect(audit.missingWasteCodes).toBe(5);
    expect(audit.totalVolumeM3).toBeCloseTo(0.078125);
    expect(audit.totalMassTonnes).toBeCloseTo(0.22265625);
    expect(audit.recoverableMassTonnes).toBeCloseTo(0.2099609375);
    expect(audit.disposalCostEuros).toBe(0);
    expect(audit.recoveryRevenueEuros).toBe(0);
    expect(audit.co2Kg).toBe(0);

    const concrete = audit.rows.find((row) => row.catalogId === 4);
    expect(concrete?.estimatedMassTonnes).toBeCloseTo(0.0375);
    expect(concrete?.recoverableMassTonnes).toBeCloseTo(0.031875);
    expect(concrete?.recyclablePct).toBe(85);
    expect(concrete?.wasteCode).toBe('');
  });

  it('separa i materiali non catalogati', () => {
    const data = new Uint8Array(FIXTURE_GRID.sx * FIXTURE_GRID.sy * FIXTURE_GRID.sz);
    data[0] = 99;
    const audit = buildWasteAudit(
      scanVoxelSurvey({
        data,
        grid: FIXTURE_GRID,
        area: { x0: 0, x1: 1, z0: 0, z1: 1, y0: 0 },
      }),
    );
    expect(audit.unclassifiedVoxels).toBe(1);
    expect(audit.rows[0]?.catalogId).toBe(0);
    expect(audit.rows[0]?.name).toBe('Materiale non catalogato');
    expect(audit.rows[0]?.estimatedMassTonnes).toBe(0);
  });

  it('dichiara i limiti del computo', () => {
    const audit = buildWasteAudit(createSurveyFixture());
    expect(audit.disclaimer).toBe(WASTE_AUDIT_DISCLAIMER);
    expect(audit.disclaimer).toContain('non sostituisce un audit normativo');
  });
});
