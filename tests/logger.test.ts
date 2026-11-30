import { beforeEach, describe, expect, it } from 'vitest';

import { Logger, formatLogEntry, sanitizeContext } from '../src/core/logger';
import type { LogEntry } from '../src/core/logger';

describe('logger strutturato', () => {
  const entries: LogEntry[] = [];

  beforeEach(() => {
    entries.length = 0;
  });

  it('filtra i livelli inferiori alla soglia', () => {
    const log = new Logger({ minLevel: 'warn', sink: (entry) => entries.push(entry) });
    log.debug('debug');
    log.info('info');
    log.warn('warn');
    log.error('error');
    expect(entries.map((entry) => entry.level)).toEqual(['warn', 'error']);
  });

  it('rimuove le chiavi sensibili in modo ricorsivo', () => {
    const clean = sanitizeContext({
      apiToken: 'segreto',
      nested: { password: 'segreto', safe: 42 },
      values: [{ secretKey: 'x' }, 'ok'],
    });
    expect(clean).toEqual({
      apiToken: '[REDACTED]',
      nested: { password: '[REDACTED]', safe: 42 },
      values: [{ secretKey: '[REDACTED]' }, 'ok'],
    });
  });

  it('produce una riga JSON con contesto sanificato', () => {
    const log = new Logger({ minLevel: 'debug', sink: (entry) => entries.push(entry) });
    log.info('progetto salvato', { bytes: 128, authorization: 'Bearer abc' });
    const parsed: { message: string; context: Record<string, unknown> } = JSON.parse(
      formatLogEntry(entries[0] ?? { level: 'info', message: '', context: {}, timestamp: '' }),
    );
    expect(parsed.message).toBe('progetto salvato');
    expect(parsed.context['bytes']).toBe(128);
    expect(parsed.context['authorization']).toBe('[REDACTED]');
  });

  it('limita la cronologia e la restituisce come copia', () => {
    const log = new Logger({ minLevel: 'debug', historySize: 2, sink: () => undefined });
    log.info('uno');
    log.info('due');
    log.info('tre');
    expect(log.getHistory().map((entry) => entry.message)).toEqual(['due', 'tre']);
    expect(log.getHistory()).not.toBe(log.getHistory());
    expect(log.getHistory()).toHaveLength(2);
    log.clearHistory();
    expect(log.getHistory()).toHaveLength(0);
  });

  it('non interrompe l\'applicazione se il sink fallisce', () => {
    const log = new Logger({ minLevel: 'info', sink: () => { throw new Error('sink rotto'); } });
    expect(() => log.error('errore', { code: 1 })).not.toThrow();
    expect(log.getHistory()).toHaveLength(1);
  });
});
