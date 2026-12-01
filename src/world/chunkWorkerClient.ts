import type { ChunkMeshResult, ChunkSliceJob, ChunkSliceRequest, ChunkSliceResponse } from './chunkWorkerProtocol';

export interface ChunkWorkerHandlers {
  readonly onResult: (epoch: number, results: readonly ChunkMeshResult[]) => void;
  readonly onFailure: () => void;
}

/** Client del worker di meshing, con fallback silenzioso quando i Worker non sono disponibili. */
export class ChunkWorkerClient {
  private readonly worker: Worker;
  private readonly handlers: ChunkWorkerHandlers;
  private terminated = false;

  private constructor(worker: Worker, handlers: ChunkWorkerHandlers) {
    this.worker = worker;
    this.handlers = handlers;
    this.worker.addEventListener('message', (event: MessageEvent<ChunkSliceResponse>) => {
      const response = event.data;
      if (response.type !== 'meshed') return;
      this.handlers.onResult(response.epoch, response.results);
    });
    this.worker.addEventListener('error', () => {
      this.handlers.onFailure();
    });
    this.worker.addEventListener('messageerror', () => {
      this.handlers.onFailure();
    });
  }

  static create(handlers: ChunkWorkerHandlers): ChunkWorkerClient | null {
    if (typeof Worker === 'undefined') return null;
    try {
      const worker = new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' });
      return new ChunkWorkerClient(worker, handlers);
    } catch {
      return null;
    }
  }

  request(epoch: number, jobs: readonly ChunkSliceJob[]): void {
    if (this.terminated || jobs.length === 0) return;
    const request: ChunkSliceRequest = { type: 'mesh', epoch, jobs };
    const transfer: Transferable[] = [];
    for (const job of jobs) {
      if (job.slice.buffer instanceof ArrayBuffer) transfer.push(job.slice.buffer);
    }
    this.worker.postMessage(request, transfer);
  }

  terminate(): void {
    if (this.terminated) return;
    this.terminated = true;
    this.worker.terminate();
  }
}
