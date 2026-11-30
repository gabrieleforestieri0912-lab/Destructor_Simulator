import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { estimateEarthworks } from '../src/modules/earthworks';
import { buildDemolitionPlan } from '../src/modules/planning';
import { reportToPdf } from '../src/modules/pdfReport';
import { buildModuleReport } from '../src/modules/report';
import { evaluateTraining } from '../src/modules/training';
import { buildWasteAudit } from '../src/modules/wasteAudit';
import { createSurveyFixture } from './fixtures/voxelSurveyFixture';

function createReport() {
  const survey = createSurveyFixture();
  const audit = buildWasteAudit(survey);
  return buildModuleReport({
    projectName: 'Cantiere Nord',
    softwareName: 'DemoPlan',
    survey,
    plan: buildDemolitionPlan(survey),
    audit,
    training: evaluateTraining([], audit),
    earthworks: estimateEarthworks(survey, meters(0.25)),
  });
}

describe('report PDF', () => {
  it('produce un file PDF valido con i contenuti principali', () => {
    const bytes = reportToPdf(createReport());
    const text = new TextDecoder('latin1').decode(bytes);
    expect(bytes.length).toBeGreaterThan(1000);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('DemoPlan - Report professionale');
    expect(text).toContain('Cantiere Nord');
    expect(text).toContain('Pianificazione demolizioni');
    expect(text).toContain('Audit rifiuti');
    expect(text).toContain('Movimento terra');
    expect(text).toContain('Limiti dichiarati');
    expect(text).toContain('xref');
    expect(text).toContain('trailer');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});
