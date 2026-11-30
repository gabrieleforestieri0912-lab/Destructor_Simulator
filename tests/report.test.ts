import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { estimateEarthworks } from '../src/modules/earthworks';
import { buildDemolitionPlan } from '../src/modules/planning';
import {
  REPORT_DISCLAIMER,
  REPORT_SCHEMA_VERSION,
  buildModuleReport,
  reportFileName,
  reportToCsv,
  reportToJson,
  sanitizeFileName,
} from '../src/modules/report';
import { evaluateTraining } from '../src/modules/training';
import { buildWasteAudit } from '../src/modules/wasteAudit';
import { createSurveyFixture } from './fixtures/voxelSurveyFixture';

const GENERATED_AT = new Date('2026-11-30T12:00:00.000Z');

function createReport() {
  const survey = createSurveyFixture();
  const audit = buildWasteAudit(survey);
  return buildModuleReport(
    {
      projectName: 'Cantiere Nord',
      softwareName: 'DemoPlan',
      survey,
      plan: buildDemolitionPlan(survey),
      audit,
      training: evaluateTraining([], audit),
      earthworks: estimateEarthworks(survey, meters(0.25)),
    },
    GENERATED_AT,
  );
}

describe('report dei moduli professionali', () => {
  it('include versione, metadati e disclaimer', () => {
    const report = createReport();
    expect(report.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
    expect(report.metadata.projectName).toBe('Cantiere Nord');
    expect(report.metadata.softwareName).toBe('DemoPlan');
    expect(report.metadata.generatedAt).toBe('2026-11-30T12:00:00.000Z');
    expect(report.metadata.voxelSizeM).toBe(0.25);
    expect(report.metadata.grid).toEqual({ sx: 2, sy: 3, sz: 2 });
    expect(report.metadata.area).toEqual({ x0: 0, x1: 1, z0: 0, z1: 1, y0: 0 });
    expect(report.disclaimer).toBe(REPORT_DISCLAIMER);
    expect(report.disclaimer).toContain('non è una verifica strutturale');
  });

  it('esporta il piano in CSV con totale e nota', () => {
    const csv = reportToCsv(createReport(), 'planning');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      '\uFEFFfase;da_m;a_m;materiale_id;catalogo_id;materiale;voxel;volume_m3;massa_kg;fonte',
    );
    expect(csv).toContain('TOTALE;;;;;;5;0.078125;222.65625;');
    expect(csv).toContain('NOTA;Sequenza indicativa per la pianificazione, non verifica strutturale.');
    expect(csv).toContain(`NOTA;${REPORT_DISCLAIMER}`);
  });

  it('esporta l’audit rifiuti con codici mancanti', () => {
    const csv = reportToCsv(createReport(), 'waste');
    expect(csv).toContain('codice_rifiuto');
    expect(csv).toContain('codici mancanti: 5');
  });

  it('esporta formazione e movimento terra', () => {
    const training = reportToCsv(createReport(), 'training');
    expect(training).toContain('passaggio;completato');
    expect(training).toContain('completati;0');
    expect(training).toContain('totale;4');

    const earthworks = reportToCsv(createReport(), 'earthworks');
    expect(earthworks).toContain('quota_progetto;0.25;m');
    expect(earthworks).toContain('bilancio_netto;0.03125;m3');
  });

  it('protegge i valori CSV con separatori e virgolette', () => {
    const report = createReport();
    const first = report.wasteAudit.rows[0];
    if (first === undefined) throw new Error('fixture senza righe di audit');
    const audit = {
      ...report.wasteAudit,
      rows: [{ ...first, name: 'Calcestruzzo; "armato"' }],
    };
    const csv = reportToCsv({ ...report, wasteAudit: audit }, 'waste');
    expect(csv).toContain('"Calcestruzzo; ""armato"""');
  });

  it('serializza in JSON leggibile e completo', () => {
    const report = createReport();
    const text = reportToJson(report);
    expect(text).toContain('\n  "schemaVersion": 1,');
    const parsed: unknown = JSON.parse(text);
    expect(parsed).toMatchObject({
      schemaVersion: REPORT_SCHEMA_VERSION,
      metadata: { projectName: 'Cantiere Nord' },
      disclaimer: REPORT_DISCLAIMER,
    });
  });

  it('genera nomi file sicuri e deterministici', () => {
    expect(sanitizeFileName('Cantiere Nord / Fase 2')).toBe('cantiere-nord-fase-2');
    expect(sanitizeFileName('   ')).toBe('demoplan');
    expect(sanitizeFileName('Città È')).toBe('citta-e');
    expect(reportFileName(createReport(), 'waste', 'csv')).toBe(
      'cantiere-nord-waste-2026-11-30T12-00-00-000Z.csv',
    );
  });
});
