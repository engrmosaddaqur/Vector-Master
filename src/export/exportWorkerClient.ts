import {
  executeExportJob,
  type ExportWorkerRequest,
  type ExportWorkerResponse,
} from './exportWorker';

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
export type ExportJobInput = DistributiveOmit<ExportWorkerRequest, 'id'>;

let sharedWorker: Worker | null = null;
let workerFailedToInit = false;
const pendingJobs = new Map<string, (res: ExportWorkerResponse) => void>();

function getOrCreateWorker(): Worker | null {
  if (workerFailedToInit || typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (sharedWorker) return sharedWorker;
  try {
    sharedWorker = new Worker(new URL('./exportWorker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (ev: MessageEvent<ExportWorkerResponse>) => {
      const resolve = pendingJobs.get(ev.data.id);
      if (resolve) {
        pendingJobs.delete(ev.data.id);
        resolve(ev.data);
      }
    };
    sharedWorker.onerror = () => {
      workerFailedToInit = true;
      for (const [id, resolve] of pendingJobs.entries()) {
        pendingJobs.delete(id);
        resolve({ id, ok: false, error: 'Export worker failed; falling back to main thread.' });
      }
      sharedWorker?.terminate();
      sharedWorker = null;
    };
    return sharedWorker;
  } catch {
    workerFailedToInit = true;
    return null;
  }
}

/**
 * Runs an SVG, PNG/WebP, or PDF export job in a dedicated Web Worker when available,
 * seamlessly falling back to the main thread in headless Node or restricted WebViews.
 */
export async function runExportJob(input: ExportJobInput): Promise<ExportWorkerResponse> {
  const id = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const req = { ...input, id } as ExportWorkerRequest;

  const worker = getOrCreateWorker();
  if (!worker) {
    return executeExportJob(req);
  }

  const workerRes = await new Promise<ExportWorkerResponse>((resolve) => {
    pendingJobs.set(id, resolve);
    worker.postMessage(req);
  });

  if (!workerRes.ok && workerRes.error.includes('falling back to main thread')) {
    return executeExportJob(req);
  }
  return workerRes;
}

export function disposeExportWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  pendingJobs.clear();
}
