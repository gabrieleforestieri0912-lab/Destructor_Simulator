import { MAT_PROPS } from '../world/materials.js';

export class HUD {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.hud = $('hud');
    this.pct = $('pct');
    this.score = $('score');
    this.bar = $('bar-fill');
    this.fps = $('fps');
    this.voxels = $('voxels');
    this.prompt = $('prompt');
    this.toastEl = $('toast');
    this.crosshair = $('crosshair');
    this.minimapCanvas = $('minimap-canvas');
    this.hotbar = document.querySelectorAll('#hotbar .slot');
    this.health = $('health');
    this.healthFill = $('health-fill');
    this.healthVal = $('health-val');
    this.vehicleHud = $('vehicle-hud');
    this.vehicleSpeed = $('veh-speed');
    this.help = $('help');
    this.startOverlay = $('overlay-start');
    this.pauseOverlay = $('overlay-pause');
    this.loadingOverlay = $('overlay-loading');

    this.toastTimer = null;
    this.crossTimer = null;
    this.setActiveSlot(0);
    this.setHealth(100, 100);
  }

  showHUD() {
    this.hud.classList.remove('hidden');
  }

  hideStart() {
    this.startOverlay.classList.add('hidden');
  }

  showStart() {
    this.startOverlay.classList.remove('hidden');
  }

  showPause() {
    this.pauseOverlay.classList.remove('hidden');
  }

  hidePause() {
    this.pauseOverlay.classList.add('hidden');
  }

  showLoading(show) {
    this.loadingOverlay.classList.toggle('hidden', !show);
  }

  setInventoryItems(items) {
    const slots = document.querySelectorAll('#inventory .inv-slot');
    slots.forEach((slot, i) => {
      const p = MAT_PROPS ? MAT_PROPS[items[i]] : null;
      slot.style.background = p ? '#' + p.color.toString(16).padStart(6, '0') : '#888';
      slot.title = p ? p.sound.toUpperCase() : '';
    });
  }

  setInventoryCounts(items, inv) {
    const slots = document.querySelectorAll('#inventory .inv-slot');
    slots.forEach((slot, i) => {
      const id = items[i];
      const count = inv.get(id) || 0;
      const p = MAT_PROPS ? MAT_PROPS[id] : null;
      slot.style.background = p ? '#' + p.color.toString(16).padStart(6, '0') : '#888';
      slot.textContent = count > 0 ? String(count) : '';
      slot.title = (p ? p.sound.toUpperCase() : 'MATERIALE') + ' x' + count;
    });
  }

  setSelectedSlot(index) {
    const slots = document.querySelectorAll('#inventory .inv-slot');
    slots.forEach((el, i) => el.classList.toggle('active', i === index));
  }

  setActiveSlot(index) {
    this.hotbar.forEach((el, i) => {
      el.classList.toggle('active', i === index);
    });
  }

  setTool(index) {
    this.setActiveSlot(index);
  }

  setInventory(inv) {
    const panel = document.getElementById('inventory');
    if (!panel) return;
    panel.classList.remove('hidden');
    const slots = panel.querySelectorAll('.inv-slot');
    const entries = Array.from(inv.entries());
    slots.forEach((slot, i) => {
      if (i < entries.length) {
        const [matId, count] = entries[i];
        const p = MAT_PROPS ? MAT_PROPS[matId] : null;
        const color = p ? '#' + p.color.toString(16).padStart(6, '0') : '#888';
        slot.style.background = color;
        slot.textContent = count > 1 ? '×' + count : '';
        slot.title = (p ? p.sound.toUpperCase() : 'MATERIALE') + ' x' + count;
      } else {
        slot.style.background = '';
        slot.textContent = '';
        slot.title = '';
      }
    });
  }

  setHealth(hp, max = 100) {
    const pct = Math.max(0, Math.min(100, (hp / max) * 100));
    if (this.healthFill) this.healthFill.style.width = pct + '%';
    if (this.healthVal) this.healthVal.textContent = Math.round(hp);
    if (this.health) {
      this.health.classList.toggle('low', pct < 30);
      this.health.classList.toggle('critical', pct < 15);
    }
  }

  setStats(score, percent, destroyed) {
    this.pct.textContent = percent.toFixed(1);
    this.score.textContent = Math.floor(score).toLocaleString('it-IT');
    this.bar.style.width = Math.min(100, percent) + '%';
    this.voxels.textContent = destroyed.toLocaleString('it-IT');
  }

  setFps(fps) {
    this.fps.textContent = Math.round(fps);
  }

  setPrompt(text) {
    if (!text) {
      this.prompt.classList.add('hidden');
      return;
    }
    this.prompt.classList.remove('hidden');
    this.prompt.innerHTML = text;
  }

  toast(text, ms = 1800) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, ms);
  }

  pulseCrosshair() {
    this.crosshair.classList.add('fire');
    if (this.crossTimer) clearTimeout(this.crossTimer);
    this.crossTimer = setTimeout(() => {
      this.crosshair.classList.remove('fire');
    }, 90);
  }

  setVehicle(show) {
    this.vehicleHud.classList.toggle('hidden', !show);
    this.crosshair.classList.toggle('vehicle', show);
    if (show) this.setActiveSlot(7);
  }

  setVehicleSpeed(kmh) {
    this.vehicleSpeed.textContent = Math.round(kmh);
  }

  toggleHelp() {
    this.help.classList.toggle('hidden');
  }
}
