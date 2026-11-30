import type { EarthworksEstimate } from './earthworks';
import type { DemolitionPlan } from './planning';
import type { WasteAudit } from './wasteAudit';

export const SCENARIO_DISCLAIMER =
  'Confronto indicativo tra scenari calcolati dal software. Non è una verifica strutturale e non sostituisce un progetto o un audit normativo.';

export interface ScenarioSnapshot {
  readonly id: string;
  readonly label: string;
  readonly capturedAt: string;
  readonly designLevelM: number;
  readonly planning: {
    readonly totalVoxels: number;
    readonly totalVolumeM3: number;
    readonly totalEstimatedMassKg: number;
  };
  readonly waste: {
    readonly totalVoxels: number;
    readonly totalVolumeM3: number;
    readonly totalMassTonnes: number;
    readonly recoverableMassTonnes: number;
    readonly disposalCostEuros: number;
    readonly recoveryRevenueEuros: number;
    readonly co2Kg: number;
    readonly missingWasteCodes: number;
  };
  readonly earthworks: {
    readonly designLevelM: number;
    readonly cutVolumeM3: number;
    readonly fillVolumeM3: number;
    readonly netVolumeM3: number;
    readonly estimatedNetMassTonnes: number;
  };
}

export interface ScenarioComparison {
  readonly base: ScenarioSnapshot;
  readonly current: ScenarioSnapshot;
  readonly planningVolumeM3: number;
  readonly planningMassKg: number;
  readonly wasteMassTonnes: number;
  readonly recoverableMassTonnes: number;
  readonly disposalCostEuros: number;
  readonly recoveryRevenueEuros: number;
  readonly co2Kg: number;
  readonly cutVolumeM3: number;
  readonly fillVolumeM3: number;
  readonly netVolumeM3: number;
  readonly netMassTonnes: number;
}

export const MAX_SCENARIOS = 5;

let scenarioCounter = 0;

export function captureScenario(
  label: string,
  plan: DemolitionPlan,
  audit: WasteAudit,
  earthworks: EarthworksEstimate,
  now: Date = new Date(),
): ScenarioSnapshot {
  const trimmed = label.trim();
  const resolvedLabel = trimmed.length > 0 ? trimmed : `Scenario ${scenarioCounter + 1}`;
  scenarioCounter += 1;
  return {
    id: `scenario-${now.getTime()}-${scenarioCounter}`,
    label: resolvedLabel,
    capturedAt: now.toISOString(),
    designLevelM: earthworks.designLevelM,
    planning: {
      totalVoxels: plan.totalVoxels,
      totalVolumeM3: plan.totalVolumeM3,
      totalEstimatedMassKg: plan.totalEstimatedMassKg,
    },
    waste: {
      totalVoxels: audit.totalVoxels,
      totalVolumeM3: audit.totalVolumeM3,
      totalMassTonnes: audit.totalMassTonnes,
      recoverableMassTonnes: audit.recoverableMassTonnes,
      disposalCostEuros: audit.disposalCostEuros,
      recoveryRevenueEuros: audit.recoveryRevenueEuros,
      co2Kg: audit.co2Kg,
      missingWasteCodes: audit.missingWasteCodes,
    },
    earthworks: {
      designLevelM: earthworks.designLevelM,
      cutVolumeM3: earthworks.cutVolumeM3,
      fillVolumeM3: earthworks.fillVolumeM3,
      netVolumeM3: earthworks.netVolumeM3,
      estimatedNetMassTonnes: earthworks.estimatedNetMassTonnes,
    },
  };
}

export function compareScenarios(base: ScenarioSnapshot, current: ScenarioSnapshot): ScenarioComparison {
  return {
    base,
    current,
    planningVolumeM3: current.planning.totalVolumeM3 - base.planning.totalVolumeM3,
    planningMassKg: current.planning.totalEstimatedMassKg - base.planning.totalEstimatedMassKg,
    wasteMassTonnes: current.waste.totalMassTonnes - base.waste.totalMassTonnes,
    recoverableMassTonnes: current.waste.recoverableMassTonnes - base.waste.recoverableMassTonnes,
    disposalCostEuros: current.waste.disposalCostEuros - base.waste.disposalCostEuros,
    recoveryRevenueEuros: current.waste.recoveryRevenueEuros - base.waste.recoveryRevenueEuros,
    co2Kg: current.waste.co2Kg - base.waste.co2Kg,
    cutVolumeM3: current.earthworks.cutVolumeM3 - base.earthworks.cutVolumeM3,
    fillVolumeM3: current.earthworks.fillVolumeM3 - base.earthworks.fillVolumeM3,
    netVolumeM3: current.earthworks.netVolumeM3 - base.earthworks.netVolumeM3,
    netMassTonnes: current.earthworks.estimatedNetMassTonnes - base.earthworks.estimatedNetMassTonnes,
  };
}

const CSV_SEPARATOR = ';';
const CSV_NEWLINE = '\r\n';

const csvRow = (values: readonly (string | number)[]): string =>
  values.map((value) => {
    const text = String(value);
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(CSV_SEPARATOR);

export function scenarioComparisonToCsv(comparison: ScenarioComparison): string {
  const rows: (string | number)[][] = [
    ['voce', 'base', 'attuale', 'delta'],
    ['volume_pianificazione_m3', comparison.base.planning.totalVolumeM3, comparison.current.planning.totalVolumeM3, comparison.planningVolumeM3],
    ['massa_pianificazione_kg', comparison.base.planning.totalEstimatedMassKg, comparison.current.planning.totalEstimatedMassKg, comparison.planningMassKg],
    ['massa_rifiuti_t', comparison.base.waste.totalMassTonnes, comparison.current.waste.totalMassTonnes, comparison.wasteMassTonnes],
    ['recuperabile_t', comparison.base.waste.recoverableMassTonnes, comparison.current.waste.recoverableMassTonnes, comparison.recoverableMassTonnes],
    ['smaltimento_eur', comparison.base.waste.disposalCostEuros, comparison.current.waste.disposalCostEuros, comparison.disposalCostEuros],
    ['recupero_eur', comparison.base.waste.recoveryRevenueEuros, comparison.current.waste.recoveryRevenueEuros, comparison.recoveryRevenueEuros],
    ['co2_kg', comparison.base.waste.co2Kg, comparison.current.waste.co2Kg, comparison.co2Kg],
    ['taglio_m3', comparison.base.earthworks.cutVolumeM3, comparison.current.earthworks.cutVolumeM3, comparison.cutVolumeM3],
    ['riempimento_m3', comparison.base.earthworks.fillVolumeM3, comparison.current.earthworks.fillVolumeM3, comparison.fillVolumeM3],
    ['bilancio_netto_m3', comparison.base.earthworks.netVolumeM3, comparison.current.earthworks.netVolumeM3, comparison.netVolumeM3],
    ['massa_netta_t', comparison.base.earthworks.estimatedNetMassTonnes, comparison.current.earthworks.estimatedNetMassTonnes, comparison.netMassTonnes],
  ];
  return `\uFEFF${rows.map(csvRow).join(CSV_NEWLINE)}${CSV_NEWLINE}NOTA;${SCENARIO_DISCLAIMER}${CSV_NEWLINE}`;
}
