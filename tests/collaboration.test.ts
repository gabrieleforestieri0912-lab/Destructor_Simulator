import { describe, expect, it } from 'vitest';

import {
  COLLABORATION_FORMAT,
  COLLABORATION_VERSION,
  collaborationSessionToJson,
  collaboratorFromName,
  createCollaborationSession,
  mergeCollaborationSessions,
  parseCollaborationSession,
  sanitizeCollaboratorName,
} from '../src/modules/collaboration';
import { MAX_SCENARIOS, type ScenarioSnapshot } from '../src/modules/scenario';

function scenario(id: string, capturedAt: string, label = id): ScenarioSnapshot {
  return {
    id,
    label,
    capturedAt,
    designLevelM: 2.5,
    planning: { totalVoxels: 10, totalVolumeM3: 0.625, totalEstimatedMassKg: 1000 },
    waste: {
      totalVoxels: 10,
      totalVolumeM3: 0.625,
      totalMassTonnes: 1,
      recoverableMassTonnes: 0.5,
      disposalCostEuros: 100,
      recoveryRevenueEuros: 50,
      co2Kg: 25,
      missingWasteCodes: 1,
    },
    earthworks: {
      designLevelM: 2.5,
      cutVolumeM3: 1,
      fillVolumeM3: 0.5,
      netVolumeM3: 0.5,
      estimatedNetMassTonnes: 0.8,
    },
  };
}

const ANNA = collaboratorFromName('Anna');
const BRUNO = collaboratorFromName('Bruno');

describe('sessioni di collaborazione', () => {
  it('normalizza il nome del collaboratore', () => {
    expect(sanitizeCollaboratorName('  Anna   Rossi  ')).toBe('Anna Rossi');
    expect(collaboratorFromName('Anna Rossi').id).toBe('anna-rossi');
    expect(collaboratorFromName('   ').name).toBe('Utente locale');
    expect(collaboratorFromName('   ').id).toBe('utente-locale');
  });

  it('crea una sessione con autore e formato versionato', () => {
    const session = createCollaborationSession([scenario('s1', '2026-01-01T00:00:00Z')], ANNA, 'Cantiere');
    expect(session.format).toBe(COLLABORATION_FORMAT);
    expect(session.version).toBe(COLLABORATION_VERSION);
    expect(session.scenarios[0]?.author.name).toBe('Anna');
    expect(session.scenarios[0]?.updatedAt).toBe('2026-01-01T00:00:00Z');
  });

  it('limita gli scenari esportati al massimo consentito', () => {
    const many = Array.from({ length: MAX_SCENARIOS + 3 }, (_, index) =>
      scenario(`s${index}`, '2026-01-01T00:00:00Z'),
    );
    const session = createCollaborationSession(many, ANNA, 'Cantiere');
    expect(session.scenarios).toHaveLength(MAX_SCENARIOS);
  });

  it('serializza e rilegge una sessione', () => {
    const session = createCollaborationSession([scenario('s1', '2026-01-01T00:00:00Z')], ANNA, 'Cantiere');
    const parsed = parseCollaborationSession(collaborationSessionToJson(session));
    expect(parsed).not.toBeNull();
    expect(parsed?.projectName).toBe('Cantiere');
    expect(parsed?.scenarios[0]?.scenario.id).toBe('s1');
  });

  it('rifiuta sessioni non valide', () => {
    expect(parseCollaborationSession('{not json')).toBeNull();
    expect(parseCollaborationSession('{}')).toBeNull();
    expect(
      parseCollaborationSession(
        JSON.stringify({
          format: COLLABORATION_FORMAT,
          version: COLLABORATION_VERSION + 1,
          projectName: 'X',
          exportedAt: '2026-01-01T00:00:00Z',
          scenarios: [],
        }),
      ),
    ).toBeNull();
    expect(
      parseCollaborationSession(
        JSON.stringify({
          format: COLLABORATION_FORMAT,
          version: COLLABORATION_VERSION,
          projectName: 'X',
          exportedAt: '2026-01-01T00:00:00Z',
          scenarios: [{ scenario: { id: 's1' }, author: ANNA, updatedAt: '2026-01-01T00:00:00Z' }],
        }),
      ),
    ).toBeNull();
  });

  it('aggiunge gli scenari nuovi', () => {
    const local = createCollaborationSession([scenario('s1', '2026-01-01T00:00:00Z')], ANNA, 'Cantiere');
    const incoming = createCollaborationSession(
      [scenario('s2', '2026-01-02T00:00:00Z')],
      BRUNO,
      'Cantiere',
    );
    const merge = mergeCollaborationSessions(local, incoming);
    expect(merge.added).toBe(1);
    expect(merge.updated).toBe(0);
    expect(merge.session.scenarios).toHaveLength(2);
  });

  it('sostituisce uno scenario con una revisione più recente', () => {
    const local = createCollaborationSession(
      [scenario('s1', '2026-01-01T00:00:00Z', 'Vecchio')],
      ANNA,
      'Cantiere',
    );
    const incoming = createCollaborationSession(
      [scenario('s1', '2026-01-03T00:00:00Z', 'Nuovo')],
      BRUNO,
      'Cantiere',
    );
    const merge = mergeCollaborationSessions(local, incoming);
    expect(merge.updated).toBe(1);
    expect(merge.added).toBe(0);
    expect(merge.session.scenarios[0]?.scenario.label).toBe('Nuovo');
    expect(merge.session.scenarios[0]?.author.name).toBe('Bruno');
  });

  it('ignora una revisione più vecchia o uguale', () => {
    const local = createCollaborationSession(
      [scenario('s1', '2026-01-03T00:00:00Z', 'Nuovo')],
      ANNA,
      'Cantiere',
    );
    const older = createCollaborationSession(
      [scenario('s1', '2026-01-01T00:00:00Z', 'Vecchio')],
      BRUNO,
      'Cantiere',
    );
    const same = createCollaborationSession(
      [scenario('s1', '2026-01-03T00:00:00Z', 'Uguale')],
      BRUNO,
      'Cantiere',
    );
    expect(mergeCollaborationSessions(local, older).ignored).toBe(1);
    expect(mergeCollaborationSessions(local, same).ignored).toBe(1);
    expect(mergeCollaborationSessions(local, older).session.scenarios[0]?.scenario.label).toBe('Nuovo');
  });

  it('rispetta il limite massimo durante la fusione', () => {
    const local = createCollaborationSession(
      Array.from({ length: 3 }, (_, index) => scenario(`s${index}`, '2026-01-01T00:00:00Z')),
      ANNA,
      'Cantiere',
    );
    const incoming = createCollaborationSession(
      Array.from({ length: 4 }, (_, index) => scenario(`r${index}`, '2026-01-02T00:00:00Z')),
      BRUNO,
      'Cantiere',
    );
    const merge = mergeCollaborationSessions(local, incoming);
    expect(merge.session.scenarios).toHaveLength(MAX_SCENARIOS);
    expect(merge.added).toBe(MAX_SCENARIOS - 3);
    expect(merge.ignored).toBe(2);
  });
});
