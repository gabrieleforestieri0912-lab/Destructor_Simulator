import './style.css';
import { Game } from './core/Game';

const game = new Game();

if (import.meta.env.DEV) {
  const devWindow = window as Window & { __destructor?: Game };
  devWindow.__destructor = game;
}
