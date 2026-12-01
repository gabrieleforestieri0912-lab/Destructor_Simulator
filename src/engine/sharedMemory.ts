/**
 * `SharedArrayBuffer` è disponibile solo con isolamento cross-origin
 * (header COOP/COEP). Senza isolamento si usa memoria normale.
 */
export function canUseSharedMemory(): boolean {
  return (
    typeof SharedArrayBuffer !== 'undefined' &&
    typeof crossOriginIsolated !== 'undefined' &&
    crossOriginIsolated
  );
}

/** Alloca il buffer voxel condiviso quando l'ambiente lo consente. */
export function createVoxelBuffer(length: number): Uint8Array {
  if (canUseSharedMemory()) return new Uint8Array(new SharedArrayBuffer(length));
  return new Uint8Array(length);
}

/** Restituisce il buffer condiviso, se i dati voxel sono allocati su SharedArrayBuffer. */
export function sharedBufferOf(data: Uint8Array): SharedArrayBuffer | null {
  if (typeof SharedArrayBuffer === 'undefined') return null;
  return data.buffer instanceof SharedArrayBuffer ? data.buffer : null;
}
