import { LitElement, css, html } from 'lit';

import type { ToolAction } from '../core/actionLog';
import { TOOLS, toolById, type ToolId } from '../domain/tools';
import { t } from '../i18n';

export const TOOL_PANEL_TAG = 'demoplan-tool-panel';

/**
 * Primo pannello Lit: strumenti tecnici, materiale selezionato, ispezione e
 * registro operazioni. Non sostituisce l'HUD imperativo, gli affianca.
 */
export class ToolPanel extends LitElement {
  static override properties = {
    activeTool: { type: String, attribute: 'active-tool' },
    materialLabel: { type: String, attribute: 'material-label' },
    materialDetail: { type: String, attribute: 'material-detail' },
    inspection: { type: String, attribute: 'inspection' },
    actions: { attribute: false },
    canUndo: { type: Boolean, attribute: 'can-undo' },
    canRedo: { type: Boolean, attribute: 'can-redo' },
  };

  static override styles = css`
    :host {
      display: block;
      pointer-events: auto;
      font-size: 11px;
      color: var(--text);
    }
    .tool-panel {
      width: 210px;
      padding: 10px;
      background: var(--panel);
      border: 1px solid var(--panel-border);
      border-radius: 8px;
      backdrop-filter: blur(8px);
    }
    h2 {
      margin: 0 0 8px;
      font-size: 10px;
      letter-spacing: 0.12em;
      color: var(--accent);
    }
    .tools {
      display: grid;
      gap: 4px;
      margin-bottom: 10px;
    }
    .tool {
      display: flex;
      gap: 6px;
      align-items: baseline;
      padding: 4px 6px;
      border-left: 2px solid transparent;
      color: var(--muted);
    }
    .tool.active {
      color: var(--text);
      border-left-color: var(--accent);
      background: var(--accent-soft);
    }
    .tool kbd {
      min-width: 12px;
      color: var(--accent);
      font-family: inherit;
    }
    .tool small {
      color: var(--muted);
    }
    .block {
      margin-top: 8px;
    }
    .label {
      font-size: 9px;
      letter-spacing: 0.1em;
      color: var(--muted);
    }
    .value {
      margin-top: 2px;
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    ol {
      margin: 4px 0 0;
      padding-left: 16px;
      max-height: 96px;
      overflow-y: auto;
      color: var(--muted);
    }
    li {
      margin-bottom: 2px;
    }
    .empty {
      list-style: none;
      margin-left: -16px;
    }
    .history {
      display: flex;
      gap: 10px;
      margin-top: 4px;
    }
    .history .ready {
      color: var(--accent);
    }
    .history .idle {
      color: var(--muted);
      opacity: 0.55;
    }
    .disclaimer {
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid var(--panel-border);
      color: var(--muted);
      line-height: 1.35;
    }
  `;

  activeTool: ToolId = 'inspect';
  materialLabel = '';
  materialDetail = '';
  inspection = '';
  actions: readonly ToolAction[] = [];
  canUndo = false;
  canRedo = false;

  override render() {
    const active = toolById(this.activeTool);
    return html`
      <div class="tool-panel">
        <h2>${t('tool.panel.title')}</h2>
        <div class="tools">
          ${TOOLS.map(
            (tool) => html`
              <div class="tool ${tool.id === active.id ? 'active' : ''}">
                <kbd>${tool.shortcut}</kbd>
                <span>${t(tool.labelKey)}</span>
                <small>${tool.reachM} m</small>
              </div>
            `,
          )}
        </div>
        <div class="block">
          <div class="label">${t('tool.panel.material')}</div>
          <div class="value">${this.materialLabel}</div>
          <div class="value">${this.materialDetail}</div>
        </div>
        <div class="block">
          <div class="label">${t('tool.panel.inspection')}</div>
          <div class="value">${this.inspection}</div>
        </div>
        <div class="block">
          <div class="label">${t('tool.panel.history')}</div>
          <div class="history">
            <span class="${this.canUndo ? 'ready' : 'idle'}">${t('tool.undo')} · ${t('tool.panel.undoHint')}</span>
            <span class="${this.canRedo ? 'ready' : 'idle'}">${t('tool.redo')} · ${t('tool.panel.redoHint')}</span>
          </div>
        </div>
        <div class="block">
          <div class="label">${t('tool.panel.actions')}</div>
          <ol>
            ${this.actions.length === 0
              ? html`<li class="empty">${t('tool.panel.empty')}</li>`
              : this.actions.map(
                  (action) => html`
                    <li>
                      ${action.timestamp.slice(11, 19)} · ${t(`tool.${action.tool}`)} ·
                      ${action.materialId} · (${action.voxel.x}, ${action.voxel.y},
                      ${action.voxel.z})
                    </li>
                  `,
                )}
          </ol>
        </div>
        <div class="disclaimer">${t('tool.panel.disclaimer')}</div>
      </div>
    `;
  }
}

let registered = false;

/** Registra il web component una sola volta, anche con bootstrap multiplo. */
export function ensureToolPanelRegistered(): void {
  if (registered) return;
  customElements.define(TOOL_PANEL_TAG, ToolPanel);
  registered = true;
}
