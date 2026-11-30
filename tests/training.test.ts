import { describe, expect, it } from 'vitest';

import type { ToolAction } from '../src/core/actionLog';
import {
  TRAINING_DISCLAIMER,
  TRAINING_STEP_IDS,
  evaluateTraining,
} from '../src/modules/training';
import { buildWasteAudit } from '../src/modules/wasteAudit';
import { createSurveyFixture } from './fixtures/voxelSurveyFixture';

const action = (tool: ToolAction['tool'], sequence: number): ToolAction => ({
  tool,
  materialId: 4,
  voxel: { x: 0, y: 0, z: 0 },
  sequence,
  timestamp: '2026-11-30T10:00:00.000Z',
});

describe('percorso di formazione dimostrativo', () => {
  it('parte senza passaggi completati', () => {
    const audit = buildWasteAudit(createSurveyFixture());
    const progress = evaluateTraining([], audit);
    expect(progress.steps.map((step) => step.id)).toEqual(TRAINING_STEP_IDS);
    expect(progress.completed).toBe(0);
    expect(progress.total).toBe(4);
    expect(progress.steps.every((step) => !step.completed)).toBe(true);
  });

  it('riconosce ispezione, registrazione e annullamento', () => {
    const audit = buildWasteAudit(createSurveyFixture());
    const progress = evaluateTraining(
      [action('inspect', 1), action('demolish', 2), action('undo', 3)],
      audit,
    );
    expect(progress.completed).toBe(3);
    expect(progress.steps.find((step) => step.id === 'wasteCodes')?.completed).toBe(false);
  });

  it('completa il controllo dei codici solo con audit compilato', () => {
    const audit = { ...buildWasteAudit(createSurveyFixture()), missingWasteCodes: 0 };
    const progress = evaluateTraining(
      [action('inspect', 1), action('redo', 2)],
      audit,
    );
    expect(progress.completed).toBe(4);
  });

  it('non presenta il percorso come certificazione', () => {
    const progress = evaluateTraining([], buildWasteAudit(createSurveyFixture()));
    expect(progress.disclaimer).toBe(TRAINING_DISCLAIMER);
    expect(progress.disclaimer).toContain('non certifica competenze');
  });
});
