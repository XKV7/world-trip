import { legalActions, sameAction } from '../engine/engine';
import type { Action, GameState } from '../engine/types';
import type { AiLevel } from '../net/session';
import { decide } from './policy';
import { HARD, search } from './search';

let worker: Worker | null | undefined;
let id = 0;
const waiting = new Map<number, (a: Action | null) => void>();

function boot(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; a: Action }>) => { waiting.get(e.data.id)?.(e.data.a); waiting.delete(e.data.id); };
    worker.onerror = () => { worker = null; for (const f of waiting.values()) f(null); waiting.clear(); };
  } catch { worker = null; }
  return worker;
}
/** Worker에게 맡기고, 답이 없으면 null */
function think(s: GameState): Promise<Action | null> {
  const w = boot();
  if (!w) return Promise.resolve(null);
  return new Promise((done) => {
    const n = ++id;
    waiting.set(n, done);
    w.postMessage({ id: n, s });
    setTimeout(() => { if (waiting.delete(n)) done(null); }, 3000);
  });
}

/** AI에게 다음 행동을 묻는다 */
export async function askAi(level: AiLevel, s: GameState): Promise<Action> {
  const legal = legalActions(s);
  if (legal.length === 1) return legal[0];
  if (level === 'easy' && Math.random() < 0.35) return legal[Math.floor(Math.random() * legal.length)];
  if (level === 'hard') {
    const a = await think(s) ?? search(s, Math.random, { ...HARD, ms: 30, now: () => performance.now() });
    if (legal.some((x) => sameAction(x, a))) return a;
  }
  return decide(s, Math.random);
}
