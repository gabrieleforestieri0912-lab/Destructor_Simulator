import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { estimateEarthworks } from '../src/modules/earthworks';
import { buildDemolitionPlan } from '../src/modules/planning';
import { captureScenario } from '../src/modules/scenario';
import { exportScenarios, parseScenarioExport, scenarioExportToJson } from '../src/modules/scenarioExport';
import { buildWasteAudit } from '../src/modules/wasteAudit';
import { createSurveyFixture } from './fixtures/voxelSurveyFixture';

describe('export/import scenari', () => {
  it('serializza e rilegge gli scenari', () => {
    const survey = createSurveyFixture();
    const audit = buildWasteAudit(survey);
    const scenario = captureScenario('Base', buildDemolitionPlan(survey), audit, estimateEarthworks(survey, meters(0.25)));
    const exported = exportScenarios([scenario], 'Cantiere Nord');
    const text = scenarioExportToJson(exported);
    const parsed = parseScenarioExport(text);
    expect(parsed).not.toBeNull();
    if (parsed === null) return;
    expect(parsed.projectName).toBe('Cantiere Nord');
    expect(parsed.scenarios).toHaveLength(1);
    expect(parsed.scenarios[0]?.label).toBe('Base');
  });

  it('rifiuta JSON non valido', () => {
    expect(parseScenarioExport('{not json')).toBeNull();
    expect(parseScenarioExport('{}')).toBeNull();
    expect(parseScenarioExport('[]')).toBeNull();
  });
});
