import { describe, expect, it } from 'vitest';

import { meters } from '../src/domain/units';
import { ProfessionalEngine } from '../src/engine/professionalEngine';
import { createSurveyFixture } from './fixtures/voxelSurveyFixture';

describe('motore professionale headless', () => {
  it('calcola i moduli da una scansione', () => {
    const engine = new ProfessionalEngine(meters(0.25));
    engine.setWorldData(createSurveyFixture());
    engine.setActions([]);
    engine.refresh(true);
    expect(engine.plan?.totalVoxels).toBe(5);
    expect(engine.audit?.totalVoxels).toBe(5);
    expect(engine.earthworks?.cutVoxels).toBe(3);
  });

  it('salva e confronta scenari', () => {
    const engine = new ProfessionalEngine(meters(0.25));
    engine.setWorldData(createSurveyFixture());
    engine.setActions([]);
    engine.refresh(true);
    expect(engine.saveScenario('Base')).toBe(true);
    engine.setDesignLevel(meters(0.5));
    engine.refresh(true);
    const csv = engine.exportScenarioComparison();
    expect(csv).not.toBeNull();
    expect(csv).toContain('voce;base;attuale;delta');
  });

  it('rifiuta il sesto scenario', () => {
    const engine = new ProfessionalEngine(meters(0.25));
    engine.setWorldData(createSurveyFixture());
    engine.setActions([]);
    engine.refresh(true);
    for (let i = 0; i < 5; i++) {
      expect(engine.saveScenario(`Scenario ${i + 1}`)).toBe(true);
    }
    expect(engine.saveScenario('Extra')).toBe(false);
  });

  it('produce metadati di progetto', () => {
    const engine = new ProfessionalEngine(meters(0.25));
    engine.setWorldData(createSurveyFixture());
    engine.setActions([]);
    engine.refresh(true);
    const metadata = engine.getProjectMetadata('Cantiere Nord');
    expect(metadata.projectName).toBe('Cantiere Nord');
    expect(metadata.designLevelM).toBe(0.25);
  });
});
