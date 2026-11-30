import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { analyseSite } from '../src/modules/analysis';
import type { ToolAction } from '../src/core/actionLog';
import { createSurveyFixture } from './fixtures/voxelSurveyFixture';

const action = (tool: ToolAction['tool'], sequence: number): ToolAction => ({
  tool,
  materialId: 4,
  voxel: { x: 0, y: 0, z: 0 },
  sequence,
  timestamp: '2026-11-30T10:00:00.000Z',
});

describe('servizio di analisi integrato', () => {
  it('calcola tutti i moduli da una scansione condivisa', () => {
    const survey = createSurveyFixture();
    const result = analyseSite({
      survey,
      actions: [action('inspect', 1), action('demolish', 2)],
      designLevelM: meters(0.25),
    });
    expect(result.plan.totalVoxels).toBe(5);
    expect(result.audit.totalVoxels).toBe(5);
    expect(result.training.completed).toBe(2);
    expect(result.earthworks.cutVoxels).toBe(3);
  });

  it('mantiene i disclaimer di tutti i moduli', () => {
    const result = analyseSite({
      survey: createSurveyFixture(),
      actions: [],
      designLevelM: meters(0.5),
    });
    expect(result.plan.disclaimer).toContain('non verifica strutturale');
    expect(result.audit.disclaimer).toContain('non sostituisce un audit normativo');
    expect(result.training.disclaimer).toContain('non certifica competenze');
    expect(result.earthworks.disclaimer).toContain('Non è un computo esecutivo');
  });
});
