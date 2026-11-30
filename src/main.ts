import './style.css';
import { Game } from './core/Game';
import { installErrorBoundary, reportError } from './core/errorBoundary';
import { logger } from './core/logger';

// Il boundary va installato prima di qualsiasi altra inizializzazione.
installErrorBoundary({ target: document.body, logger });

try {
  const game = new Game();
  if (import.meta.env.DEV) {
    const devWindow = window as Window & { __destructor?: Game };
    devWindow.__destructor = game;
  }
} catch (error) {
  reportError(error, 'error', { logger });
}
