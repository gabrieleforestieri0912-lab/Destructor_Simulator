import type { ToolId } from '../domain/tools';
import { ACTION_HISTORY_LIMIT } from './actionLog';

/** Limite della catena di comandi; allineato al registro operazioni. */
export const COMMAND_HISTORY_LIMIT = ACTION_HISTORY_LIMIT;

/** Singola modifica di voxel: stato prima e dopo l'applicazione del comando. */
export interface VoxelChange {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly before: number;
  readonly after: number;
}

/** Interfaccia minima necessaria per applicare e annullare una modifica. */
export interface VoxelEditor {
  get(x: number, y: number, z: number): number;
  set(x: number, y: number, z: number, material: number): boolean;
}

export interface Command {
  readonly id: number;
  readonly kind: ToolId;
  readonly changes: readonly VoxelChange[];
  apply(editor: VoxelEditor): number;
  revert(editor: VoxelEditor): number;
}

/**
 * Comando reversibile su uno o più voxel. Le modifiche sono catturate dopo
 * l'azione dell'utente: `revert` ripristina `before`, `apply` riporta `after`.
 */
export class VoxelEditCommand implements Command {
  readonly id: number;
  readonly kind: ToolId;
  readonly changes: readonly VoxelChange[];

  constructor(id: number, kind: ToolId, changes: readonly VoxelChange[]) {
    if (changes.length === 0) throw new Error('Comando senza modifiche');
    if (changes.some((change) => change.before === change.after)) {
      throw new Error('Modifica voxel senza variazione di materiale');
    }
    this.id = id;
    this.kind = kind;
    this.changes = changes.map((change) => ({ ...change }));
  }

  apply(editor: VoxelEditor): number {
    return this.write(editor, 'after');
  }

  revert(editor: VoxelEditor): number {
    return this.write(editor, 'before');
  }

  private write(editor: VoxelEditor, field: 'before' | 'after'): number {
    let applied = 0;
    for (const change of this.changes) {
      if (editor.set(change.x, change.y, change.z, change[field])) applied++;
    }
    return applied;
  }
}

/** Catena undo/redo di comandi voxel. Il redo si azzera a ogni nuova azione. */
export class CommandHistory {
  private readonly undoStack: VoxelEditCommand[] = [];
  private readonly redoStack: VoxelEditCommand[] = [];

  push(command: VoxelEditCommand): void {
    this.undoStack.push(command);
    if (this.undoStack.length > COMMAND_HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo(editor: VoxelEditor): VoxelEditCommand | undefined {
    const command = this.undoStack.pop();
    if (command === undefined) return undefined;
    command.revert(editor);
    this.redoStack.push(command);
    return command;
  }

  redo(editor: VoxelEditor): VoxelEditCommand | undefined {
    const command = this.redoStack.pop();
    if (command === undefined) return undefined;
    command.apply(editor);
    this.undoStack.push(command);
    return command;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get undoDepth(): number {
    return this.undoStack.length;
  }

  get redoDepth(): number {
    return this.redoStack.length;
  }
}
