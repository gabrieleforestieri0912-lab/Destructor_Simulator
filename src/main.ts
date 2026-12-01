import './ui/theme.css';
import './style.css';
import { Simulator } from './core/Simulator';
import { installErrorBoundary, reportError } from './core/errorBoundary';
import { logger } from './core/logger';
import { applyBrand } from './app/brand';
import { applyI18n, getLocale } from './i18n';
import { applyTheme } from './ui/theme';

// Il boundary va installato prima di qualsiasi altra inizializzazione.
installErrorBoundary({ target: document.body, logger });

try {
  applyTheme();
  applyI18n();
  applyBrand(getLocale());
  const simulator = new Simulator();
  if (import.meta.env.DEV) {
    const devWindow = window as Window & { __destructor?: Simulator };
    devWindow.__destructor = simulator;
  }
} catch (error) {
  reportError(error, 'error', { logger });
}
