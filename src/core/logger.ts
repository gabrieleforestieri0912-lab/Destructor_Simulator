export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  readonly level: LogLevel;
  readonly message: string;
  readonly context: Readonly<Record<string, unknown>>;
  readonly timestamp: string;
}

export type LogSink = (entry: LogEntry) => void;

const LEVEL_RANK: Readonly<Record<LogLevel, number>> = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
});

const SENSITIVE_KEY = /password|passwd|secret|token|apikey|api_key|authorization|cookie/i;
const MAX_DEPTH = 3;
const REDACTED = '[REDACTED]';
const TRUNCATED = '[TRONCATO]';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rende il contesto serializzabile e rimuove chiavi sensibili prima della registrazione. */
export function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return TRUNCATED;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value instanceof Uint8Array) return { type: 'Uint8Array', length: value.length };
  if (Array.isArray(value)) return value.map((item) => sanitizeValue(item, depth + 1));
  if (isRecord(value)) return sanitizeContext(value, depth + 1);
  return String(value);
}

/** Copia un contesto rimuovendo le chiavi sensibili, in modo ricorsivo e limitato in profondità. */
export function sanitizeContext(
  context: Readonly<Record<string, unknown>>,
  depth = 0,
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    clean[key] = SENSITIVE_KEY.test(key) ? REDACTED : sanitizeValue(value, depth);
  }
  return clean;
}

/** Una riga JSON per evento: adatta a raccolta centralizzata dei log. */
export function formatLogEntry(entry: LogEntry): string {
  return JSON.stringify({
    timestamp: entry.timestamp,
    level: entry.level,
    message: entry.message,
    context: sanitizeContext(entry.context),
  });
}

const consoleSink: LogSink = (entry) => {
  const line = formatLogEntry(entry);
  switch (entry.level) {
    case 'debug':
      console.debug(line);
      break;
    case 'info':
      console.info(line);
      break;
    case 'warn':
      console.warn(line);
      break;
    case 'error':
      console.error(line);
      break;
  }
};

export interface LoggerOptions {
  readonly minLevel?: LogLevel;
  readonly sink?: LogSink;
  readonly historySize?: number;
}

/**
 * Logger strutturato: gli eventi sono dati, non testo libero.
 * Il sink predefinito scrive su console; i test possono iniettarne uno.
 */
export class Logger {
  private readonly minRank: number;
  private readonly sink: LogSink;
  private readonly historySize: number;
  private readonly history: LogEntry[] = [];

  constructor(options: LoggerOptions = {}) {
    this.minRank = LEVEL_RANK[options.minLevel ?? 'info'];
    this.sink = options.sink ?? consoleSink;
    this.historySize = Math.max(1, Math.floor(options.historySize ?? 200));
  }

  log(level: LogLevel, message: string, context: Readonly<Record<string, unknown>> = {}): void {
    if (LEVEL_RANK[level] < this.minRank) return;
    const entry: LogEntry = {
      level,
      message,
      context: sanitizeContext(context),
      timestamp: new Date().toISOString(),
    };
    this.history.push(entry);
    if (this.history.length > this.historySize) {
      this.history.splice(0, this.history.length - this.historySize);
    }
    try {
      this.sink(entry);
    } catch {
      // Un sink difettoso non deve mai interrompere l'applicazione.
    }
  }

  debug(message: string, context: Readonly<Record<string, unknown>> = {}): void {
    this.log('debug', message, context);
  }

  info(message: string, context: Readonly<Record<string, unknown>> = {}): void {
    this.log('info', message, context);
  }

  warn(message: string, context: Readonly<Record<string, unknown>> = {}): void {
    this.log('warn', message, context);
  }

  error(message: string, context: Readonly<Record<string, unknown>> = {}): void {
    this.log('error', message, context);
  }

  getHistory(): readonly LogEntry[] {
    return this.history.slice();
  }

  clearHistory(): void {
    this.history.length = 0;
  }
}

export const logger = new Logger({
  minLevel: import.meta.env.PROD ? 'info' : 'debug',
});
