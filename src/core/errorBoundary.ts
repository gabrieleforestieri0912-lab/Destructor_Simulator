import { logger, type Logger } from './logger';

export type ErrorSource = 'error' | 'unhandledrejection' | 'manual';

export interface ErrorReport {
  readonly source: ErrorSource;
  readonly name: string;
  readonly message: string;
  readonly stack: string | null;
  readonly timestamp: string;
}

export interface ErrorPresenter {
  show(report: ErrorReport): void;
}

export interface BoundaryOptions {
  readonly logger?: Logger;
  readonly presenter?: ErrorPresenter;
  readonly target?: HTMLElement;
}

let activePresenter: ErrorPresenter | null = null;
let reported = false;

/** Converte qualsiasi valore lanciato in un report serializzabile. */
export function normalizeError(value: unknown, source: ErrorSource = 'manual'): ErrorReport {
  const timestamp = new Date().toISOString();
  if (value instanceof Error) {
    return {
      source,
      name: value.name,
      message: value.message,
      stack: value.stack ?? null,
      timestamp,
    };
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return { source, name: 'Errore', message: value, stack: null, timestamp };
  }
  return {
    source,
    name: 'Errore',
    message: 'Si è verificato un errore imprevisto.',
    stack: null,
    timestamp,
  };
}

/** Codice stabile da mostrare all'utente, senza dettagli interni. */
export function errorCode(report: ErrorReport): string {
  const digits = report.timestamp.replace(/\D/g, '').slice(-6);
  return `ERR-${report.source.slice(0, 3).toUpperCase()}-${digits}`;
}

/**
 * Messaggio per l'utente: nessuno stack, nessun percorso file, nessuna
 * dichiarazione di validazione strutturale.
 */
export function userMessage(report: ErrorReport): string {
  return (
    `Si è verificato un errore imprevisto (codice ${errorCode(report)}). ` +
    'Ricarica la pagina o riprova l\'operazione. ' +
    'DemoPlan non è uno strumento di verifica strutturale.'
  );
}

/** Registra il report e mostra un solo avviso all'utente per sessione. */
export function reportError(
  value: unknown,
  source: ErrorSource = 'manual',
  options: BoundaryOptions = {},
): ErrorReport {
  const report = normalizeError(value, source);
  const log = options.logger ?? logger;
  log.error('errore applicativo', {
    source: report.source,
    name: report.name,
    message: report.message,
    stack: report.stack,
  });
  const presenter = options.presenter ?? activePresenter;
  if (!reported && presenter !== null) {
    reported = true;
    presenter.show(report);
  }
  return report;
}

/** Pannello non bloccante in italiano: mai stack trace all'utente finale. */
export function createOverlayPresenter(target: HTMLElement): ErrorPresenter {
  return {
    show(report): void {
      const panel = document.createElement('div');
      panel.className = 'error-boundary';
      panel.setAttribute('role', 'alert');
      panel.setAttribute('aria-live', 'assertive');

      const title = document.createElement('strong');
      title.textContent = 'Errore applicativo';
      const message = document.createElement('p');
      message.textContent = userMessage(report);
      const reload = document.createElement('button');
      reload.type = 'button';
      reload.textContent = 'RICARICA LA PAGINA';
      reload.addEventListener('click', () => window.location.reload());

      panel.append(title, message, reload);
      target.appendChild(panel);
    },
  };
}

/** Installa i gestori globali. Restituisce una funzione di rimozione. */
export function installErrorBoundary(options: BoundaryOptions = {}): () => void {
  const presenter = options.presenter ?? (options.target ? createOverlayPresenter(options.target) : null);
  activePresenter = presenter;
  reported = false;

  if (typeof window === 'undefined') {
    return () => {
      activePresenter = null;
    };
  }

  const onError = (event: ErrorEvent): void => {
    event.preventDefault();
    reportError(event.error ?? event.message, 'error', options);
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    event.preventDefault();
    reportError(event.reason, 'unhandledrejection', options);
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    activePresenter = null;
  };
}

/** Solo per i test: riabilita la presentazione di un nuovo errore. */
export function resetErrorState(): void {
  reported = false;
  activePresenter = null;
}
