import { MAT_PROPS } from '../world/materials';
import { requireElement } from './requireElement';

export class HUD {
  readonly hud: HTMLElement;
  readonly minimapCanvas: HTMLCanvasElement;
  readonly help: HTMLElement;

  private readonly pct: HTMLElement;
  private readonly score: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly voxels: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly crosshair: HTMLElement;
  private readonly startOverlay: HTMLElement;
  private readonly pauseOverlay: HTMLElement;
  private readonly loadingOverlay: HTMLElement;
  private readonly inventorySlots: readonly HTMLElement[];

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private crossTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.hud = requireElement<HTMLElement>('hud');
    this.pct = requireElement<HTMLElement>('pct');
    this.score = requireElement<HTMLElement>('score');
    this.bar = requireElement<HTMLElement>('bar-fill');
    this.fps = requireElement<HTMLElement>('fps');
    this.voxels = requireElement<HTMLElement>('voxels');
    this.prompt = requireElement<HTMLElement>('prompt');
    this.toastEl = requireElement<HTMLElement>('toast');
    this.crosshair = requireElement<HTMLElement>('crosshair');
    this.minimapCanvas = requireElement<HTMLCanvasElement>('minimap-canvas');
    this.help = requireElement<HTMLElement>('help');
    this.startOverlay = requireElement<HTMLElement>('overlay-start');
    this.pauseOverlay = requireElement<HTMLElement>('overlay-pause');
    this.loadingOverlay = requireElement<HTMLElement>('overlay-loading');

    const inventory = requireElement<HTMLElement>('inventory');
    this.inventorySlots = Array.from(inventory.querySelectorAll<HTMLElement>('.inv-slot'));
  }

  showHUD(): void {
    this.hud.classList.remove('hidden');
  }

  hideStart(): void {
    this.startOverlay.classList.add('hidden');
  }

  showStart(): void {
    this.startOverlay.classList.remove('hidden');
  }

  showPause(): void {
    this.pauseOverlay.classList.remove('hidden');
  }

  hidePause(): void {
    this.pauseOverlay.classList.add('hidden');
  }

  showLoading(show: boolean): void {
    this.loadingOverlay.classList.toggle('hidden', !show);
  }

  setInventoryCounts(items: readonly number[], inv: ReadonlyMap<number, number>): void {
    this.inventorySlots.forEach((slot, i) => {
      const id = items[i];
      if (id === undefined) {
        slot.style.background = '#888';
        slot.textContent = '';
        slot.title = '';
        return;
      }

      const count = inv.get(id) ?? 0;
      const p = MAT_PROPS[id] ?? null;
      slot.style.background = p ? `#${p.color.toString(16).padStart(6, '0')}` : '#888';
      slot.textContent = count > 0 ? String(count) : '';
      slot.title = `${p ? p.sound.toUpperCase() : 'MATERIALE'} x${count}`;
    });
  }

  setSelectedSlot(index: number): void {
    this.inventorySlots.forEach((el, i) => {
      el.classList.toggle('active', i === index);
    });
  }

  setStats(score: number, percent: number, destroyed: number): void {
    this.pct.textContent = percent.toFixed(1);
    this.score.textContent = Math.floor(score).toLocaleString('it-IT');
    this.bar.style.width = `${Math.min(100, percent)}%`;
    this.voxels.textContent = destroyed.toLocaleString('it-IT');
  }

  setFps(fps: number): void {
    this.fps.textContent = String(Math.round(fps));
  }

  setPrompt(text: string): void {
    if (text === '') {
      this.prompt.classList.add('hidden');
      this.prompt.textContent = '';
      return;
    }
    this.prompt.classList.remove('hidden');
    this.prompt.textContent = text;
  }

  toast(text: string, ms = 1800): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, ms);
  }

  pulseCrosshair(): void {
    this.crosshair.classList.add('fire');
    if (this.crossTimer !== null) clearTimeout(this.crossTimer);
    this.crossTimer = setTimeout(() => {
      this.crosshair.classList.remove('fire');
    }, 90);
  }

  toggleHelp(): void {
    this.help.classList.toggle('hidden');
  }

  setHelpVisible(visible: boolean): void {
    this.help.classList.toggle('hidden', !visible);
  }
}
