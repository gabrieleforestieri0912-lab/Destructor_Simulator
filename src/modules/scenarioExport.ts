import type { ScenarioSnapshot } from '../modules/scenario';

export const SCENARIO_EXPORT_VERSION = 1;

export interface ScenarioExport {
  readonly version: number;
  readonly projectName: string;
  readonly exportedAt: string;
  readonly scenarios: readonly ScenarioSnapshot[];
}

export function exportScenarios(
  scenarios: readonly ScenarioSnapshot[],
  projectName: string,
  now: Date = new Date(),
): ScenarioExport {
  return {
    version: SCENARIO_EXPORT_VERSION,
    projectName,
    exportedAt: now.toISOString(),
    scenarios,
  };
}

export function scenarioExportToJson(exportData: ScenarioExport): string {
  return JSON.stringify(exportData, null, 2);
}

export function parseScenarioExport(text: string): ScenarioExport | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== SCENARIO_EXPORT_VERSION) return null;
  if (typeof obj.projectName !== 'string') return null;
  if (typeof obj.exportedAt !== 'string') return null;
  if (!Array.isArray(obj.scenarios)) return null;
  const scenarios: ScenarioSnapshot[] = [];
  for (const item of obj.scenarios) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    const s = item as Record<string, unknown>;
    if (typeof s.id !== 'string' || typeof s.label !== 'string' || typeof s.capturedAt !== 'string') return null;
    if (typeof s.designLevelM !== 'number' || !Number.isFinite(s.designLevelM)) return null;
    if (typeof s.planning !== 'object' || s.planning === null) return null;
    if (typeof s.waste !== 'object' || s.waste === null) return null;
    if (typeof s.earthworks !== 'object' || s.earthworks === null) return null;
    scenarios.push(s as unknown as ScenarioSnapshot);
  }
  return {
    version: SCENARIO_EXPORT_VERSION,
    projectName: obj.projectName,
    exportedAt: obj.exportedAt,
    scenarios,
  };
}
