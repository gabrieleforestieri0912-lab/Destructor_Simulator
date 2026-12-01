import { LitElement, css, html } from 'lit';

import { kilograms, kilogramsToTonnes } from '../domain/units';
import { getLocale, t, type TranslationKey } from '../i18n';
import type { EarthworksEstimate } from '../modules/earthworks';
import type { DemolitionPlan } from '../modules/planning';
import type { TrainingProgress, TrainingStepId } from '../modules/training';
import type { ScenarioSnapshot } from '../modules/scenario';
import type { WasteAudit, WasteAuditRow } from '../modules/wasteAudit';
import { MAX_SCENARIOS } from '../modules/scenario';

export const MODULES_PANEL_TAG = 'demoplan-modules-panel';

export type ModuleId = 'planning' | 'waste' | 'training' | 'earthworks' | 'scenarios';

const MODULE_TABS: readonly { readonly id: ModuleId; readonly key: TranslationKey }[] = [
  { id: 'planning', key: 'module.tab.planning' },
  { id: 'waste', key: 'module.tab.waste' },
  { id: 'training', key: 'module.tab.training' },
  { id: 'earthworks', key: 'module.tab.earthworks' },
  { id: 'scenarios', key: 'module.tab.scenarios' },
];

const TRAINING_LABELS: Readonly<Record<TrainingStepId, TranslationKey>> = {
  inspect: 'module.training.step.inspect',
  record: 'module.training.step.record',
  undo: 'module.training.step.undo',
  wasteCodes: 'module.training.step.wasteCodes',
};

const TONNES_DECIMALS = 1;
const VOLUME_DECIMALS = 2;
const LEVEL_DECIMALS = 2;
const EURO_DECIMALS = 2;

const fixed = (value: number, decimals: number): string => value.toFixed(decimals);

const formatTonnes = (kg: number): string =>
  `${fixed(kilogramsToTonnes(kilograms(kg)), TONNES_DECIMALS)} t`;

const formatEuros = (value: number): string => {
  const locale = getLocale() === 'it' ? 'it-IT' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: EURO_DECIMALS,
    maximumFractionDigits: EURO_DECIMALS,
  }).format(value);
};

/**
 * Pannello Lit dei moduli professionali. Riceve dati già calcolati: non
 * accede al mondo voxel e non modifica lo stato dell'applicazione.
 */
export class ModulesPanel extends LitElement {
  static override properties = {
    activeModule: { type: String, attribute: 'active-module' },
    plan: { attribute: false },
    audit: { attribute: false },
    training: { attribute: false },
    earthworks: { attribute: false },
    designLevelM: { type: Number, attribute: 'design-level-m' },
    designStepM: { type: Number, attribute: 'design-step-m' },
    canExport: { type: Boolean, attribute: 'can-export' },
    canSaveScenario: { type: Boolean, attribute: 'can-save-scenario' },
    scenarios: { attribute: false },
    selectedScenarioId: { type: String, attribute: 'selected-scenario-id' },
    collaboratorName: { type: String, attribute: 'collaborator-name' },
  };

  static override styles = css`
    :host {
      display: block;
      pointer-events: auto;
      font-size: 11px;
      color: var(--text);
    }
    .panel {
      width: 330px;
      max-height: 70vh;
      overflow-y: auto;
      padding: 10px;
      background: var(--panel);
      border: 1px solid var(--panel-border);
      border-radius: 8px;
      backdrop-filter: blur(8px);
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    h2 {
      margin: 0;
      font-size: 10px;
      letter-spacing: 0.12em;
      color: var(--accent);
    }
    button {
      font: inherit;
      color: var(--text);
      background: transparent;
      border: 1px solid var(--panel-border);
      border-radius: 4px;
      padding: 3px 6px;
      cursor: pointer;
    }
    button:hover,
    button.active {
      color: var(--accent);
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 8px 0;
    }
    .actions {
      display: flex;
      gap: 4px;
      margin-bottom: 6px;
    }
    button[disabled] {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .section {
      padding: 6px 0;
      border-top: 1px solid var(--panel-border);
    }
    .label {
      color: var(--muted);
      font-size: 9px;
      letter-spacing: 0.1em;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 3px;
      font-variant-numeric: tabular-nums;
    }
    .row span:first-child {
      color: var(--muted);
    }
    .row strong {
      font-weight: 700;
    }
    .title {
      margin-bottom: 4px;
      font-weight: 700;
    }
    .note {
      color: var(--muted);
      line-height: 1.35;
      margin-top: 4px;
    }
    .done {
      color: var(--accent);
    }
    .idle {
      color: var(--muted);
      opacity: 0.6;
    }
    .disclaimer {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--panel-border);
      color: var(--muted);
      line-height: 1.35;
    }
    input[type='number'],
    input[type='text'] {
      width: 90px;
      font: inherit;
      color: var(--text);
      background: transparent;
      border: 1px solid var(--panel-border);
      border-radius: 4px;
      padding: 2px 4px;
    }
    input[type='text'] {
      width: 130px;
    }
  `;

  activeModule: ModuleId = 'planning';
  plan: DemolitionPlan | null = null;
  audit: WasteAudit | null = null;
  training: TrainingProgress | null = null;
  earthworks: EarthworksEstimate | null = null;
  designLevelM = 0;
  designStepM = 0;
  canExport = false;
  canSaveScenario = false;
  scenarios: ScenarioSnapshot[] = [];
  selectedScenarioId: string | null = null;
  collaboratorName = '';

  /** Callback imperativi: il pannello non conosce il Simulator. */
  onRefresh: (() => void) | null = null;
  onDesignLevelChange: ((value: number) => void) | null = null;
  onExportCsv: ((module: ModuleId) => void) | null = null;
  onExportJson: (() => void) | null = null;
  onExportPdf: (() => void) | null = null;
  onExportXlsx: (() => void) | null = null;
  onSaveScenario: (() => void) | null = null;
  onDeleteScenario: ((id: string) => void) | null = null;
  onSelectScenario: ((id: string | null) => void) | null = null;
  onExportScenario: (() => void) | null = null;
  onExportScenarios: (() => void) | null = null;
  onImportScenarios: (() => void) | null = null;
  onExportSession: (() => void) | null = null;
  onImportSession: (() => void) | null = null;
  onCollaboratorChange: ((name: string) => void) | null = null;

  override render() {
    return html`
      <div class="panel">
        <div class="head">
          <h2>${t('module.panel.title')}</h2>
          <button @click=${this.handleRefresh}>${t('module.refresh')}</button>
        </div>
        <div class="tabs">
          ${MODULE_TABS.map(
            (tab) => html`
              <button
                class=${this.activeModule === tab.id ? 'active' : ''}
                aria-pressed=${this.activeModule === tab.id ? 'true' : 'false'}
                @click=${() => this.select(tab.id)}
              >
                ${t(tab.key)}
              </button>
            `,
          )}
        </div>
        <div class="actions">
          <button ?disabled=${!this.canExport} @click=${this.handleExportCsv}>
            ${t('module.export.csv')}
          </button>
          <button ?disabled=${!this.canExport} @click=${this.handleExportJson}>
            ${t('module.export.json')}
          </button>
          <button ?disabled=${!this.canExport} @click=${this.handleExportPdf}>
            ${t('module.export.pdf')}
          </button>
          <button ?disabled=${!this.canExport} @click=${this.handleExportXlsx}>
            ${t('module.export.xlsx')}
          </button>
        </div>
        ${this.renderContent()}
        <div class="disclaimer">${t('tool.panel.disclaimer')}</div>
      </div>
    `;
  }

  private select(module: ModuleId): void {
    this.activeModule = module;
  }

  private handleRefresh(): void {
    this.onRefresh?.();
  }

  private handleExportCsv(): void {
    if (!this.canExport) return;
    this.onExportCsv?.(this.activeModule);
  }

  private handleExportJson(): void {
    if (!this.canExport) return;
    this.onExportJson?.();
  }

  private handleExportPdf(): void {
    if (!this.canExport) return;
    this.onExportPdf?.();
  }

  private handleExportXlsx(): void {
    if (!this.canExport) return;
    this.onExportXlsx?.();
  }

  private handleDesignChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.value.trim() === '') return;
    const value = Number(target.value);
    if (!Number.isFinite(value)) return;
    this.onDesignLevelChange?.(value);
  }

  private renderContent() {
    switch (this.activeModule) {
      case 'planning':
        return this.renderPlanning();
      case 'waste':
        return this.renderWaste();
      case 'training':
        return this.renderTraining();
      case 'earthworks':
        return this.renderEarthworks();
      case 'scenarios':
        return this.renderScenarios();
    }
  }

  private renderPlanning() {
    if (this.plan === null || this.plan.phases.length === 0) return html`<div class="note">${t('module.empty')}</div>`;
    return html`
      ${this.plan.phases.map(
        (phase) => html`
          <div class="section">
            <div class="title">${t('module.phase')} ${phase.index}</div>
            <div class="row">
              <span>${t('module.quote')}</span>
              <strong>${fixed(phase.fromM, LEVEL_DECIMALS)}–${fixed(phase.toM, LEVEL_DECIMALS)} m</strong>
            </div>
            <div class="row"><span>${t('module.voxels')}</span><strong>${phase.voxelCount}</strong></div>
            <div class="row">
              <span>${t('module.volume')}</span>
              <strong>${fixed(phase.volumeM3, VOLUME_DECIMALS)} m³</strong>
            </div>
            <div class="row">
              <span>${t('module.mass')}</span>
              <strong>${formatTonnes(phase.estimatedMassKg)}</strong>
            </div>
            ${phase.materials.map(
              (material) => html`
                <div class="row">
                  <span>${material.name}</span>
                  <strong>${material.voxelCount} · ${formatTonnes(material.estimatedMassKg)}</strong>
                </div>
              `,
            )}
          </div>
        `,
      )}
      <div class="note">${this.plan.disclaimer}</div>
    `;
  }

  private renderWaste() {
    if (this.audit === null || this.audit.rows.length === 0) return html`<div class="note">${t('module.empty')}</div>`;
    return html`
      <div class="section">
        <div class="row"><span>${t('module.voxels')}</span><strong>${this.audit.totalVoxels}</strong></div>
        <div class="row">
          <span>${t('module.volume')}</span>
          <strong>${fixed(this.audit.totalVolumeM3, VOLUME_DECIMALS)} m³</strong>
        </div>
        <div class="row">
          <span>${t('module.waste.recoverable')}</span>
          <strong>${fixed(this.audit.recoverableMassTonnes, TONNES_DECIMALS)} t</strong>
        </div>
        <div class="row">
          <span>${t('module.waste.missing')}</span>
          <strong>${this.audit.missingWasteCodes}</strong>
        </div>
      </div>
      ${this.audit.rows.map(
        (row: WasteAuditRow) => html`
          <div class="section">
            <div class="title">${row.name}</div>
            <div class="row">
              <span>${t('module.waste.code')}</span>
              <strong>${row.wasteCode === '' ? '—' : row.wasteCode}</strong>
            </div>
            <div class="row">
              <span>${t('module.mass')}</span>
              <strong>${fixed(row.estimatedMassTonnes, TONNES_DECIMALS)} t</strong>
            </div>
            <div class="row">
              <span>${t('module.waste.recoverable')}</span>
              <strong>${fixed(row.recoverableMassTonnes, TONNES_DECIMALS)} t</strong>
            </div>
            <div class="row">
              <span>${t('module.waste.disposal')}</span>
              <strong>${formatEuros(row.disposalCostEuros)}</strong>
            </div>
            <div class="row">
              <span>${t('module.waste.revenue')}</span>
              <strong>${formatEuros(row.recoveryRevenueEuros)}</strong>
            </div>
            <div class="row"><span>${t('module.waste.co2')}</span><strong>${fixed(row.co2Kg, 0)} kg</strong></div>
          </div>
        `,
      )}
      <div class="note">${this.audit.disclaimer}</div>
    `;
  }

  private renderTraining() {
    if (this.training === null) return html`<div class="note">${t('module.empty')}</div>`;
    return html`
      <div class="section">
        <div class="row">
          <span>${t('module.training.progress')}</span>
          <strong>${this.training.completed}/${this.training.total}</strong>
        </div>
        ${this.training.steps.map(
          (step) => html`
            <div class="row ${step.completed ? 'done' : 'idle'}">
              <span>${t(TRAINING_LABELS[step.id])}</span>
              <strong>${step.completed ? '✓' : '—'}</strong>
            </div>
          `,
        )}
      </div>
      <div class="note">${this.training.disclaimer}</div>
    `;
  }

  private renderEarthworks() {
    if (this.earthworks === null) return html`<div class="note">${t('module.empty')}</div>`;
    return html`
      <div class="section">
        <div class="row">
          <label for="design-level">${t('module.earthworks.designLevel')}</label>
          <input
            id="design-level"
            type="number"
            step=${this.designStepM}
            .value=${String(this.designLevelM)}
            @change=${this.handleDesignChange}
          />
        </div>
        <div class="row">
          <span>${t('module.earthworks.cut')}</span>
          <strong>${fixed(this.earthworks.cutVolumeM3, VOLUME_DECIMALS)} m³</strong>
        </div>
        <div class="row">
          <span>${t('module.earthworks.fill')}</span>
          <strong>${fixed(this.earthworks.fillVolumeM3, VOLUME_DECIMALS)} m³</strong>
        </div>
        <div class="row">
          <span>${t('module.earthworks.net')}</span>
          <strong>${fixed(this.earthworks.netVolumeM3, VOLUME_DECIMALS)} m³</strong>
        </div>
        <div class="row">
          <span>${t('module.mass')}</span>
          <strong>${fixed(this.earthworks.estimatedNetMassTonnes, TONNES_DECIMALS)} t</strong>
        </div>
        <div class="row">
          <span>${t('module.earthworks.density')}</span>
          <strong>${this.earthworks.densityKgM3} kg/m³</strong>
        </div>
        <div class="note">${this.earthworks.source}</div>
      </div>
      <div class="note">${this.earthworks.disclaimer}</div>
    `;
  }
  private renderScenarios() {
    const selected = this.scenarios.find((scenario) => scenario.id === this.selectedScenarioId) ?? null;
    return html`
      <div class="section">
        <button ?disabled=${!this.canSaveScenario || this.scenarios.length >= MAX_SCENARIOS} @click=${this.handleSaveScenario}>
          ${t('module.scenario.save')}
        </button>
        <button ?disabled=${selected === null} @click=${this.handleExportScenario}>
          ${t('module.scenario.export')}
        </button>
        <button @click=${this.handleExportScenarios}>
          ${t('module.scenario.exportAll')}
        </button>
        <button @click=${this.handleImportScenarios}>
          ${t('module.scenario.importAll')}
        </button>
      </div>
      <div class="section">
        <div class="row">
          <label for="collaborator">${t('module.session.collaborator')}</label>
          <input
            id="collaborator"
            type="text"
            .value=${this.collaboratorName}
            @change=${this.handleCollaboratorChange}
          />
        </div>
        <div class="actions">
          <button @click=${this.handleExportSession}>${t('module.session.export')}</button>
          <button @click=${this.handleImportSession}>${t('module.session.import')}</button>
        </div>
        <div class="note">${t('module.session.note')}</div>
      </div>
      ${
        this.scenarios.length === 0
          ? html`<div class="note">${t('module.scenario.empty')}</div>`
          : this.scenarios.map(
              (scenario) => html`
                <div class="section">
                  <button
                    class=${scenario.id === this.selectedScenarioId ? 'active' : ''}
                    @click=${() => this.handleSelectScenario(scenario.id)}
                  >
                    ${scenario.label}
                  </button>
                  <button @click=${() => this.handleDeleteScenario(scenario.id)}>${t('module.scenario.delete')}</button>
                  <div class="row"><span>${t('module.scenario.captured')}</span><strong>${scenario.capturedAt}</strong></div>
                </div>
              `,
            )
      }
      ${
        selected === null
          ? ''
          : html`
              <div class="section">
                <div class="title">${t('module.scenario.comparison')}</div>
                <div class="row"><span>${t('module.scenario.base')}</span><strong>${selected.label}</strong></div>
              </div>
            `
      }
      <div class="note">${t('module.scenario.disclaimer')}</div>
    `;
  }

  private handleSaveScenario(): void {
    if (!this.canSaveScenario) return;
    this.onSaveScenario?.();
  }

  private handleSelectScenario(id: string): void {
    this.onSelectScenario?.(id === this.selectedScenarioId ? null : id);
  }

  private handleDeleteScenario(id: string): void {
    this.onDeleteScenario?.(id);
  }

  private handleExportScenario(): void {
    this.onExportScenario?.();
  }

  private handleExportScenarios(): void {
    this.onExportScenarios?.();
  }

  private handleImportScenarios(): void {
    this.onImportScenarios?.();
  }

  private handleCollaboratorChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.onCollaboratorChange?.(target.value);
  }

  private handleExportSession(): void {
    this.onExportSession?.();
  }

  private handleImportSession(): void {
    this.onImportSession?.();
  }
}

let registered = false;

/** Registra il web component una sola volta, anche con bootstrap multiplo. */
export function ensureModulesPanelRegistered(): void {
  if (registered) return;
  customElements.define(MODULES_PANEL_TAG, ModulesPanel);
  registered = true;
}
