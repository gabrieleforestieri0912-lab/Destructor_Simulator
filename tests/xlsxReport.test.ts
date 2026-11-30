import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { estimateEarthworks } from '../src/modules/earthworks';
import { buildDemolitionPlan } from '../src/modules/planning';
import { reportToXlsx } from '../src/modules/xlsxReport';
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

describe('report XLSX', () => {
  it('produce un archivio zip con i fogli attesi', () => {
    const bytes = reportToXlsx(createReport());
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text).toContain('xl/workbook.xml');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    expect(text).toContain('Cantiere Nord');
    expect(bytes.length).toBeGreaterThan(1000);
  });
});
