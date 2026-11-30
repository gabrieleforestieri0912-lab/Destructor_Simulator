import { describe, expect, it } from 'vitest';

import { ACTION_HISTORY_LIMIT, ActionLog } from '../src/core/actionLog';

const now = new Date('2026-11-30T10:20:30.000Z');

describe('registro operazioni', () => {
  it('registra sequenza, timestamp ISO e dati del voxel', () => {
    const log = new ActionLog();
    const action = log.record(
      { tool: 'demolish', materialId: 4, voxel: { x: 1, y: 2, z: 3 } },
      now,
    );
    expect(action.sequence).toBe(1);
    expect(action.timestamp).toBe('2026-11-30T10:20:30.000Z');
    expect(action.tool).toBe('demolish');
    expect(action.materialId).toBe(4);
    expect(action.voxel).toEqual({ x: 1, y: 2, z: 3 });
    expect(log.size).toBe(1);
  });

  it('restituisce le operazioni più recenti prima', () => {
    const log = new ActionLog();
    log.record({ tool: 'inspect', materialId: 1, voxel: { x: 0, y: 0, z: 0 } }, now);
    log.record({ tool: 'place', materialId: 5, voxel: { x: 1, y: 0, z: 0 } }, now);
    expect(log.latest().map((action) => action.sequence)).toEqual([2, 1]);
    expect(log.latest(1).map((action) => action.tool)).toEqual(['place']);
    expect(log.latest(0)).toEqual([]);
  });

  it('traccia anche annullamento e ripetizione', () => {
    const log = new ActionLog();
    log.record({ tool: 'undo', materialId: 4, voxel: { x: 1, y: 0, z: 0 } }, now);
    log.record({ tool: 'redo', materialId: 4, voxel: { x: 1, y: 0, z: 0 } }, now);
    expect(log.latest().map((action) => action.tool)).toEqual(['redo', 'undo']);
  });

  it('limita la cronologia e azzera la sequenza su clear', () => {
    const log = new ActionLog();
    for (let i = 0; i < ACTION_HISTORY_LIMIT + 5; i++) {
      log.record({ tool: 'inspect', materialId: i, voxel: { x: i, y: 0, z: 0 } }, now);
    }
    expect(log.size).toBe(ACTION_HISTORY_LIMIT);
    const newest = log.latest(1)[0];
    expect(newest?.sequence).toBe(ACTION_HISTORY_LIMIT + 5);
    expect(newest?.materialId).toBe(ACTION_HISTORY_LIMIT + 4);
    log.clear();
    expect(log.size).toBe(0);
    expect(log.latest()).toEqual([]);
    expect(log.record({ tool: 'inspect', materialId: 1, voxel: { x: 0, y: 0, z: 0 } }, now).sequence).toBe(1);
  });
});
