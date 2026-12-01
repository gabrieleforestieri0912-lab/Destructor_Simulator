import { describe, expect, it } from 'vitest';

import {
  canUseSharedMemory,
  createVoxelBuffer,
  sharedBufferOf,
} from '../src/engine/sharedMemory';

describe('memoria condivisa dei voxel', () => {
  it('in un ambiente non isolato usa memoria normale', () => {
    expect(canUseSharedMemory()).toBe(false);
    const buffer = createVoxelBuffer(8);
    expect(buffer).toHaveLength(8);
    expect(buffer.buffer).toBeInstanceOf(ArrayBuffer);
    expect(sharedBufferOf(buffer)).toBeNull();
  });

  it('riconosce un buffer condiviso allocato esplicitamente', () => {
    if (typeof SharedArrayBuffer === 'undefined') return;
    const shared = new Uint8Array(new SharedArrayBuffer(4));
    expect(sharedBufferOf(shared)).toBeInstanceOf(SharedArrayBuffer);
  });

  it('scrive e legge i voxel nel buffer creato', () => {
    const buffer = createVoxelBuffer(4);
    buffer[2] = 7;
    expect(buffer[2]).toBe(7);
    expect(buffer[0]).toBe(0);
  });
});
