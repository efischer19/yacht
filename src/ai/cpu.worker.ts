import { hydrateRuleset, type GameState } from '../engine';
import { chooseEvDecision } from './ev';
import { chooseGreedyDecision } from './greedy';
import type { TurnDecision } from './types';

export interface CpuWorkerRequest {
  readonly requestId: number;
  readonly mode: 'greedy' | 'ev';
  readonly state: GameState;
}

export interface CpuWorkerResponse {
  readonly requestId: number;
  readonly decision?: TurnDecision;
  readonly error?: string;
}

self.onmessage = (event: MessageEvent<CpuWorkerRequest>) => {
  const { requestId, mode, state } = event.data;
  try {
    const config = hydrateRuleset(state.rulesetSpec);
    const decision =
      mode === 'ev' && config.isStandard
        ? chooseEvDecision(state, config)
        : chooseGreedyDecision(state, config);
    const response: CpuWorkerResponse = { requestId, decision };
    self.postMessage(response);
  } catch (err) {
    const response: CpuWorkerResponse = {
      requestId,
      error: err instanceof Error ? err.message : 'CPU worker failed',
    };
    self.postMessage(response);
  }
};
