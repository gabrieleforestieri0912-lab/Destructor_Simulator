import { describe, expect, it } from 'vitest';

import {
  COMMAND_HISTORY_LIMIT,
  CommandHistory,
  VoxelEditCommand,
  type VoxelEditor,
} from '../src/core/commands';
import { ACTION_HISTORY_LIMIT } from '../src/core/actionLog';

const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;

class FakeEditor implements VoxelEditor {
  private readonly cells = new Map<string, number>();

  get(x: number, y: number, z: number): number {
    return this.cells.get(key(x, y, z)) ?? 0;
  }

  set(x: number, y: number, z: number, material: number): boolean {
    const id = key(x, y, z);
    if (this.cells.get(id) === material) return false;
    this.cells.set(id, material);
    return true;
  }
}

describe('comandi reversibili', () => {
  it('rifiuta comandi vuoti o senza variazione', () => {
    expect(() => new VoxelEditCommand(1, 'demolish', [])).toThrow('Comando senza modifiche');
    expect(
      () => new VoxelEditCommand(1, 'demolish', [{ x: 0, y: 0, z: 0, before: 2, after: 2 }]),
    ).toThrow('senza variazione');
  });

  it('applica e annulla una modifica singola', () => {
    const editor = new FakeEditor();
    editor.set(1, 2, 3, 4);
    const command = new VoxelEditCommand(7, 'demolish', [
      { x: 1, y: 2, z: 3, before: 4, after: 0 },
    ]);

    expect(command.id).toBe(7);
    expect(command.kind).toBe('demolish');
    expect(command.apply(editor)).toBe(1);
    expect(editor.get(1, 2, 3)).toBe(0);
    expect(command.revert(editor)).toBe(1);
    expect(editor.get(1, 2, 3)).toBe(4);
    expect(command.apply(editor)).toBe(1);
  });

  it('gestisce più modifiche in un unico comando', () => {
    const editor = new FakeEditor();
    editor.set(0, 0, 0, 5);
    editor.set(1, 0, 0, 9);
    const command = new VoxelEditCommand(1, 'place', [
      { x: 0, y: 0, z: 0, before: 5, after: 0 },
      { x: 1, y: 0, z: 0, before: 9, after: 0 },
    ]);
    expect(command.apply(editor)).toBe(2);
    expect(command.revert(editor)).toBe(2);
    expect(editor.get(0, 0, 0)).toBe(5);
    expect(editor.get(1, 0, 0)).toBe(9);
  });

  it('annulla e ripete tramite la cronologia', () => {
    const editor = new FakeEditor();
    const history = new CommandHistory();
    const command = new VoxelEditCommand(1, 'place', [
      { x: 2, y: 0, z: 2, before: 0, after: 3 },
    ]);

    expect(history.canUndo).toBe(false);
    history.push(command);
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);

    expect(history.undo(editor)?.id).toBe(1);
    expect(editor.get(2, 0, 2)).toBe(0);
    expect(history.canRedo).toBe(true);

    expect(history.redo(editor)?.id).toBe(1);
    expect(editor.get(2, 0, 2)).toBe(3);
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);
  });

  it('azzera il redo quando arriva un nuovo comando', () => {
    const editor = new FakeEditor();
    const history = new CommandHistory();
    const first = new VoxelEditCommand(1, 'place', [{ x: 0, y: 0, z: 0, before: 0, after: 1 }]);
    const second = new VoxelEditCommand(2, 'place', [{ x: 1, y: 0, z: 0, before: 0, after: 2 }]);

    history.push(first);
    history.undo(editor);
    expect(history.canRedo).toBe(true);
    history.push(second);
    expect(history.canRedo).toBe(false);
    expect(history.redo(editor)).toBeUndefined();
    expect(history.undo(editor)?.id).toBe(2);
  });

  it('limita la catena e gestisce cronologie vuote', () => {
    const editor = new FakeEditor();
    const history = new CommandHistory();
    expect(COMMAND_HISTORY_LIMIT).toBe(ACTION_HISTORY_LIMIT);
    expect(history.undo(editor)).toBeUndefined();
    expect(history.redo(editor)).toBeUndefined();

    for (let i = 0; i < COMMAND_HISTORY_LIMIT + 2; i++) {
      history.push(
        new VoxelEditCommand(i + 1, 'place', [{ x: i, y: 0, z: 0, before: 0, after: 1 }]),
      );
    }
    expect(history.undoDepth).toBe(COMMAND_HISTORY_LIMIT);
    expect(history.undo(editor)?.id).toBe(COMMAND_HISTORY_LIMIT + 2);

    history.clear();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(history.undoDepth).toBe(0);
    expect(history.redoDepth).toBe(0);
  });
});
