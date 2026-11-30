import type { ToolAction } from '../core/actionLog';
import type { WasteAudit } from './wasteAudit';

export const TRAINING_DISCLAIMER =
  'Percorso dimostrativo sull’uso del software: non certifica competenze, non attesta conformità normativa e non sostituisce la formazione prevista per il cantiere.';

export type TrainingStepId = 'inspect' | 'record' | 'undo' | 'wasteCodes';

export const TRAINING_STEP_IDS: readonly TrainingStepId[] = [
  'inspect',
  'record',
  'undo',
  'wasteCodes',
];

export interface TrainingStepStatus {
  readonly id: TrainingStepId;
  readonly completed: boolean;
}

export interface TrainingProgress {
  readonly steps: readonly TrainingStepStatus[];
  readonly completed: number;
  readonly total: number;
  readonly disclaimer: string;
}

/**
 * Valuta solo le azioni registrate nel simulatore. Gli esiti sono progressi
 * nell'esercitazione, non giudizi sulla preparazione della persona.
 */
export function evaluateTraining(
  actions: readonly ToolAction[],
  audit: WasteAudit,
): TrainingProgress {
  const hasInspect = actions.some((action) => action.tool === 'inspect');
  const hasReversal = actions.some((action) => action.tool === 'undo' || action.tool === 'redo');
  const flags: Record<TrainingStepId, boolean> = {
    inspect: hasInspect,
    record: actions.length > 0,
    undo: hasReversal,
    wasteCodes: audit.missingWasteCodes === 0 && audit.rows.length > 0,
  };

  const steps = TRAINING_STEP_IDS.map((id) => ({ id, completed: flags[id] }));
  return {
    steps,
    completed: steps.filter((step) => step.completed).length,
    total: steps.length,
    disclaimer: TRAINING_DISCLAIMER,
  };
}
