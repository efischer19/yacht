import { hydrateRuleset, type GameState } from '../engine';
import type { CpuWorkerRequest, CpuWorkerResponse } from './cpu.worker';
import { chooseEvDecision } from './ev';
import { chooseGreedyDecision } from './greedy';
import type { OpponentAgent, TurnDecision } from './types';

export type CpuSpeed = 'normal' | 'fast';

interface PendingRequest {
  readonly resolve: (decision: TurnDecision) => void;
  readonly reject: (reason: Error) => void;
}

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./cpu.worker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (event: MessageEvent<CpuWorkerResponse>) => {
      const { requestId, decision, error } = event.data;
      const entry = pending.get(requestId);
      if (!entry) return;
      pending.delete(requestId);
      if (error || !decision) {
        entry.reject(new Error(error ?? 'Empty decision from CPU worker'));
      } else {
        entry.resolve(decision);
      }
    };
    sharedWorker.onerror = (event) => {
      const err = new Error(event.message || 'CPU worker error');
      for (const entry of pending.values()) {
        entry.reject(err);
      }
      pending.clear();
    };
  }
  return sharedWorker;
}

function abortError(): DOMException {
  return new DOMException('CPU turn aborted', 'AbortError');
}

function waitWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(abortError());
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function computeInWorker(
  mode: 'greedy' | 'ev',
  state: GameState,
  signal: AbortSignal,
): Promise<TurnDecision> {
  if (signal.aborted) return Promise.reject(abortError());
  const worker = getWorker();
  if (!worker) {
    const config = hydrateRuleset(state.rulesetSpec);
    const decision =
      mode === 'ev' && config.isStandard
        ? chooseEvDecision(state, config)
        : chooseGreedyDecision(state, config);
    return Promise.resolve(decision);
  }

  return new Promise<TurnDecision>((resolve, reject) => {
    const requestId = nextRequestId++;
    const onAbort = () => {
      pending.delete(requestId);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    pending.set(requestId, {
      resolve: (decision) => {
        signal.removeEventListener('abort', onAbort);
        resolve(decision);
      },
      reject: (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    });
    const req: CpuWorkerRequest = { requestId, mode, state };
    worker.postMessage(req);
  });
}

export function createWorkerCpuAgent(
  mode: 'greedy' | 'ev',
  getSpeed: () => CpuSpeed,
): OpponentAgent {
  return {
    async chooseAction(state, _seatIndex, signal) {
      const startedAt = Date.now();
      const decision = await computeInWorker(mode, state, signal);
      const minDelay = getSpeed() === 'fast' ? 60 : 420;
      const elapsed = Date.now() - startedAt;
      if (elapsed < minDelay) {
        await waitWithSignal(minDelay - elapsed, signal);
      }
      return decision;
    },
  };
}
