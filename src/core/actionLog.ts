import type { ToolId } from '../domain/tools';

/** Numero massimo di operazioni conservate nel registro in memoria. */
export const ACTION_HISTORY_LIMIT = 50;

export interface VoxelPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ToolActionInput {
  readonly tool: ToolId;
  readonly materialId: number;
  readonly voxel: VoxelPosition;
}

/** Operazione tecnica registrata, con progressione e timestamp ISO in UTC. */
export interface ToolAction extends ToolActionInput {
  readonly sequence: number;
  readonly timestamp: string;
}

/**
 * Registro diacronico delle operazioni. Non è ancora un sistema undo:
 * la reversibilità vera sarà introdotta nella fase seguente.
 */
export class ActionLog {
  private readonly entries: ToolAction[] = [];
  private sequence = 0;

  record(input: ToolActionInput, now: Date = new Date()): ToolAction {
    this.sequence += 1;
    const action: ToolAction = {
      tool: input.tool,
      materialId: input.materialId,
      voxel: input.voxel,
      sequence: this.sequence,
      timestamp: now.toISOString(),
    };
    this.entries.push(action);
    if (this.entries.length > ACTION_HISTORY_LIMIT) this.entries.shift();
    return action;
  }

  /** Operazioni più recenti prima, utili per il pannello strumenti. */
  latest(limit: number = ACTION_HISTORY_LIMIT): readonly ToolAction[] {
    if (limit <= 0) return [];
    const count = Math.min(limit, this.entries.length);
    return this.entries.slice(-count).reverse();
  }

  get size(): number {
    return this.entries.length;
  }

  clear(): void {
    this.entries.length = 0;
    this.sequence = 0;
  }
}
