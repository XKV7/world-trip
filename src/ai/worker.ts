import type { GameState } from '../engine/types';
import { HARD, search } from './search';

self.onmessage = (e: MessageEvent<{ id: number; s: GameState }>) => {
  const a = search(e.data.s, Math.random, { ...HARD, now: () => performance.now() });
  self.postMessage({ id: e.data.id, a });
};
