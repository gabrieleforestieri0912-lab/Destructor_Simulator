import type { ToolAction } from '../core/actionLog';
import { buildDemolitionPlan } from './planning';
import { evaluateTraining } from './training';
import { buildWasteAudit } from './wasteAudit';
import { estimateEarthworks } from './earthworks';
import type { VoxelSurvey } from './voxelSurvey';
import type { Meters } from '../domain/units';

export interface SiteAnalysis {
  readonly plan: ReturnType<typeof buildDemolitionPlan>;
  readonly audit: ReturnType<typeof buildWasteAudit>;
  readonly training: ReturnType<typeof evaluateTraining>;
  readonly earthworks: ReturnType<typeof estimateEarthworks>;
}

export interface SiteAnalysisInput {
  readonly survey: VoxelSurvey;
  readonly actions: readonly ToolAction[];
  readonly designLevelM: Meters;
}

/** Calcolo completo dei moduli professionali da una scansione condivisa. */
export function analyseSite(input: SiteAnalysisInput): SiteAnalysis {
  const audit = buildWasteAudit(input.survey);
  return {
    plan: buildDemolitionPlan(input.survey),
    audit,
    training: evaluateTraining(input.actions, audit),
    earthworks: estimateEarthworks(input.survey, input.designLevelM),
  };
}
