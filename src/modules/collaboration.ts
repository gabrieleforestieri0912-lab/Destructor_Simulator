import { MAX_SCENARIOS, parseScenarioSnapshot, type ScenarioSnapshot } from './scenario';

export const COLLABORATION_FORMAT = 'demoplan-session';
export const COLLABORATION_VERSION = 1;
export const DEFAULT_COLLABORATOR_NAME = 'Utente locale';

const MAX_NAME_LENGTH = 40;
const INVALID_ID_CHARS = /[^a-z0-9]+/g;
const TRIM_DASHES = /^-+|-+$/g;

export interface Collaborator {
  readonly id: string;
  readonly name: string;
}

export interface SharedScenario {
  readonly scenario: ScenarioSnapshot;
  readonly author: Collaborator;
  readonly updatedAt: string;
}

export interface CollaborationSession {
  readonly format: typeof COLLABORATION_FORMAT;
  readonly version: number;
  readonly projectName: string;
  readonly exportedAt: string;
  readonly scenarios: readonly SharedScenario[];
}

export interface CollaborationMerge {
  readonly session: CollaborationSession;
  readonly added: number;
  readonly updated: number;
  readonly ignored: number;
}

function readRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readCollaborator(value: unknown): Collaborator | null {
  const record = readRecord(value);
  if (record === null) return null;
  if (typeof record.id !== 'string' || typeof record.name !== 'string') return null;
  if (record.id.length === 0 || record.name.length === 0) return null;
  return { id: record.id, name: record.name };
}

function readSharedScenario(value: unknown): SharedScenario | null {
  const record = readRecord(value);
  if (record === null) return null;
  const scenario = parseScenarioSnapshot(record.scenario);
  const author = readCollaborator(record.author);
  if (scenario === null || author === null || typeof record.updatedAt !== 'string') return null;
  return { scenario, author, updatedAt: record.updatedAt };
}

/** Normalizza il nome del collaboratore, senza usare il locale del browser. */
export function sanitizeCollaboratorName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0) return DEFAULT_COLLABORATOR_NAME;
  return trimmed.slice(0, MAX_NAME_LENGTH);
}

export function collaboratorFromName(name: string): Collaborator {
  const safeName = sanitizeCollaboratorName(name);
  const id = safeName.toLowerCase().replace(INVALID_ID_CHARS, '-').replace(TRIM_DASHES, '');
  return { id: id.length > 0 ? id : 'utente-locale', name: safeName };
}

export function createCollaborationSession(
  scenarios: readonly ScenarioSnapshot[],
  author: Collaborator,
  projectName: string,
  now: Date = new Date(),
): CollaborationSession {
  return {
    format: COLLABORATION_FORMAT,
    version: COLLABORATION_VERSION,
    projectName,
    exportedAt: now.toISOString(),
    scenarios: scenarios.slice(0, MAX_SCENARIOS).map((scenario) => ({
      scenario,
      author,
      updatedAt: scenario.capturedAt,
    })),
  };
}

export function collaborationSessionToJson(session: CollaborationSession): string {
  return JSON.stringify(session, null, 2);
}

export function parseCollaborationSession(text: string): CollaborationSession | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const record = readRecord(parsed);
  if (record === null) return null;
  if (record.format !== COLLABORATION_FORMAT || record.version !== COLLABORATION_VERSION) return null;
  if (typeof record.projectName !== 'string' || typeof record.exportedAt !== 'string') return null;
  if (!Array.isArray(record.scenarios)) return null;
  const scenarios: SharedScenario[] = [];
  for (const entry of record.scenarios) {
    const shared = readSharedScenario(entry);
    if (shared === null) return null;
    scenarios.push(shared);
  }
  return {
    format: COLLABORATION_FORMAT,
    version: COLLABORATION_VERSION,
    projectName: record.projectName,
    exportedAt: record.exportedAt,
    scenarios,
  };
}

function timeOf(iso: string): number {
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Fondevole sessioni per ID scenario: vince la revisione con `updatedAt` più recente.
 * È una fusione deterministica offline, non una sincronizzazione in tempo reale.
 */
export function mergeCollaborationSessions(
  local: CollaborationSession,
  incoming: CollaborationSession,
  now: Date = new Date(),
): CollaborationMerge {
  const merged = new Map<string, SharedScenario>();
  for (const entry of local.scenarios) merged.set(entry.scenario.id, entry);

  let added = 0;
  let updated = 0;
  let ignored = 0;

  for (const entry of incoming.scenarios) {
    const existing = merged.get(entry.scenario.id);
    if (existing === undefined) {
      if (merged.size >= MAX_SCENARIOS) {
        ignored++;
        continue;
      }
      merged.set(entry.scenario.id, entry);
      added++;
      continue;
    }
    if (timeOf(entry.updatedAt) > timeOf(existing.updatedAt)) {
      merged.set(entry.scenario.id, entry);
      updated++;
    } else {
      ignored++;
    }
  }

  return {
    session: {
      format: COLLABORATION_FORMAT,
      version: COLLABORATION_VERSION,
      projectName: local.projectName,
      exportedAt: now.toISOString(),
      scenarios: Array.from(merged.values()),
    },
    added,
    updated,
    ignored,
  };
}
