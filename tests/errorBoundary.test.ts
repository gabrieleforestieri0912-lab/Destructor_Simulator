import { beforeEach, describe, expect, it } from 'vitest';

import {
  errorCode,
  normalizeError,
  reportError,
  resetErrorState,
  userMessage,
  type ErrorReport,
  type ErrorPresenter,
} from '../src/core/errorBoundary';
import { Logger, type LogEntry } from '../src/core/logger';

describe('error boundary', () => {
  beforeEach(() => {
    resetErrorState();
  });

  it('normalizza Error, stringa e valore sconosciuto', () => {
    const error = normalizeError(new Error('dettaglio interno'), 'error');
    expect(error.name).toBe('Error');
    expect(error.message).toBe('dettaglio interno');
    expect(error.source).toBe('error');
    expect(error.stack).not.toBeNull();

    const text = normalizeError('testo', 'manual');
    expect(text.message).toBe('testo');
    expect(text.stack).toBeNull();

    const unknown = normalizeError({ arbitrary: true }, 'unhandledrejection');
    expect(unknown.source).toBe('unhandledrejection');
    expect(unknown.message).toBe('Si è verificato un errore imprevisto.');
  });

  it('genera un codice stabile e non mostra dettagli interni', () => {
    const report: ErrorReport = {
      source: 'error',
      name: 'TypeError',
      message: '/home/utente/segreti/token.txt',
      stack: 'TypeError: /home/utente/segreti/token.txt',
      timestamp: '2026-11-30T12:34:56.789Z',
    };
    const message = userMessage(report);
    expect(errorCode(report)).toBe('ERR-ERR-456789');
    expect(message).toContain(errorCode(report));
    expect(message).not.toContain('/home/utente');
    expect(message).not.toContain('token.txt');
    expect(message).not.toContain('TypeError');
    expect(message).not.toMatch(/sicuro|verificata/i);
  });

  it('registra il report e mostra un solo avviso', () => {
    const entries: LogEntry[] = [];
    const shown: ErrorReport[] = [];
    const log = new Logger({ minLevel: 'debug', sink: (entry) => entries.push(entry) });
    const presenter: ErrorPresenter = { show: (report) => shown.push(report) };

    const options = { logger: log, presenter };
    reportError(new Error('primo'), 'error', options);
    reportError(new Error('secondo'), 'error', options);

    expect(shown).toHaveLength(1);
    expect(entries).toHaveLength(2);
    expect(entries[0]?.context['source']).toBe('error');
    expect(entries[0]?.context['name']).toBe('Error');
  });
});
