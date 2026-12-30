/**
 * npm run ai-match [판수=300] [결정당 ms=72] [시작 시드=0]
 * 어려움 AI와 보통 AI를 2인전으로 붙인다. 홀수 판은 어려움이 선공, 짝수 판은 후공. 실제 게임과 같은 시간 제한을 쓴다.
 */
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { decide } from '../src/ai/policy';
import { seeded } from '../src/ai/rand';
import { HARD, search } from '../src/ai/search';
import { actor, applyFast, newGame } from '../src/engine/engine';

interface Out { win: number; seat: number; n: number; ms: number; max: number; rounds: number }

function game(g: number, ms: number): Out {
  const s = newGame({ players: 2, mode: 'r30', seed: g * 104729 + 17 });
  const seat = s.order[g % 2];
  const rnd = seeded(g * 31 + 5);
  const o: Out = { win: 0, seat: g % 2, n: 0, ms: 0, max: 0, rounds: 0 };
  while (!s.over) {
    if (actor(s) !== seat) { applyFast(s, decide(s, rnd)); continue; }
    const t = performance.now();
    const a = search(s, rnd, { ...HARD, ms, now: () => performance.now() });
    const d = performance.now() - t;
    o.n++; o.ms += d; o.max = Math.max(o.max, d);
    applyFast(s, a);
  }
  o.rounds = s.round;
  o.win = s.over.winners.includes(seat) ? 1 / s.over.winners.length : 0;
  return o;
}

if (process.send) {
  process.on('message', ([g, ms]: [number, number]) => { process.send!(game(g, ms)); });
} else {
  const n = Number(process.argv[2] ?? 300);
  const ms = Number(process.argv[3] ?? HARD.ms);
  const from = Number(process.argv[4] ?? 0);
  let next = 0;
  const outs: Out[] = [];
  const t0 = Date.now();
  await Promise.all(Array.from({ length: Math.max(1, cpus().length - 0) }, () => new Promise<void>((done) => {
    const c = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    const go = (): void => { if (next < n) c.send([from + next++, ms]); else { c.kill(); done(); } };
    c.on('message', (o: Out) => { outs.push(o); go(); });
    go();
  })));
  const rate = (l: Out[]): string => `${((l.reduce((a, o) => a + o.win, 0) / l.length) * 100).toFixed(1)}%`;
  const p = outs.reduce((a, o) => a + o.win, 0) / outs.length;
  const err = 1.96 * Math.sqrt((p * (1 - p)) / outs.length) * 100;
  console.log(`어려움 대 보통, 2인전 ${outs.length}판 (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  console.log(`어려움 승률 ${rate(outs)} (95% 오차 ±${err.toFixed(1)}%p) | 선공 ${rate(outs.filter((o) => !o.seat))} | 후공 ${rate(outs.filter((o) => o.seat))}`);
  console.log(`결정당 평균 ${(outs.reduce((a, o) => a + o.ms, 0) / outs.reduce((a, o) => a + o.n, 0)).toFixed(1)}ms, 최대 ${Math.max(...outs.map((o) => o.max)).toFixed(1)}ms`);
}
