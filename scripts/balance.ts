/** npm run balance [판수=4000]  보통 AI끼리 붙여 밸런스를 잰다. CPU 코어 수만큼 나눠 돌린다. */
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { AUGMENTS, TIER_NAMES } from '../src/data/augments';
import type { ModeId } from '../src/data/balance';
import { playGame } from './sim';

interface Job { players: number; mode: ModeId; from: number; to: number }
interface Out { players: number; mode: ModeId; n: number; rounds: number[]; broke: number; seat: number[]; aug: Record<string, [number, number]> }

const COUNTS = [2, 3, 4, 5, 6];

function work(j: Job): Out {
  const o: Out = { players: j.players, mode: j.mode, n: 0, rounds: [], broke: 0, seat: new Array<number>(j.players).fill(0), aug: {} };
  for (let g = j.from; g < j.to; g++) {
    const s = playGame(j.players, j.mode, g * 7919 + j.players * 31 + (j.mode === 'r30' ? 0 : 5e8));
    o.n++;
    o.rounds.push(s.round);
    if (s.players.filter((p) => p.alive).length === 1) o.broke++;
    const share = 1 / s.over!.winners.length;
    for (const w of s.over!.winners) o.seat[s.order.indexOf(w)] += share;
    s.players.forEach((p, i) => {
      for (const a of new Set([...p.augs, ...p.banned])) {
        const r = (o.aug[a] ??= [0, 0]);
        r[0]++;
        if (s.over!.winners.includes(i)) r[1] += share;
      }
    });
  }
  return o;
}

if (process.send) {
  process.on('message', (j: Job) => { process.send!(work(j)); });
} else {
  const n = Number(process.argv[2] ?? 4000);
  const w = Math.max(1, cpus().length);
  const jobs: Job[] = [];
  for (const mode of ['r30', 'last'] as const) for (const players of COUNTS) {
    const total = mode === 'last' ? n / 2 : n;
    for (let i = 0; i < total; i += 250) jobs.push({ players, mode, from: i, to: Math.min(total, i + 250) });
  }
  const outs: Out[] = [];
  await Promise.all(Array.from({ length: w }, () => new Promise<void>((done) => {
    const c = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
    const go = (): void => { const j = jobs.pop(); if (j) c.send(j); else { c.kill(); done(); } };
    c.on('message', (o: Out) => { outs.push(o); go(); });
    go();
  })));
  const med = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1];
  for (const mode of ['r30', 'last'] as const) {
    console.log(mode === 'r30' ? '\n■ 60라운드 모드' : '\n■ 파산할 때까지 (최대 100라운드)');
    for (const p of COUNTS) {
      const os = outs.filter((o) => o.players === p && o.mode === mode);
      const t = os.reduce((a, o) => a + o.n, 0);
      const broke = os.reduce((a, o) => a + o.broke, 0) / t;
      const seat = Array.from({ length: p }, (_, i) => os.reduce((a, o) => a + o.seat[i], 0) / t);
      const dev = Math.max(...seat.map((x) => Math.abs(x - 1 / p)));
      console.log(`${p}인 ${t}판 | 종료 라운드 중앙값 ${med(os.flatMap((o) => o.rounds))} | 한 명만 남아 끝남 ${(broke * 100).toFixed(1)}% | 자리별 승률 ${seat.map((x) => (x * 100).toFixed(1)).join(' / ')}% | 균등값과 최대 차이 ${(dev * 100).toFixed(1)}%p`);
    }
  }
  console.log('\n■ 3인 60라운드: 증강을 가졌던 자리의 승률 (목표 23~50%)');
  const aug: Record<string, [number, number]> = {};
  for (const o of outs) if (o.players === 3 && o.mode === 'r30') for (const [k, [a, b]] of Object.entries(o.aug)) {
    const r = (aug[k] ??= [0, 0]);
    r[0] += a;
    r[1] += b;
  }
  for (const a of AUGMENTS.map((x) => ({ x, r: aug[x.id] ?? [0, 0] })).sort((p, q) => q.r[1] / q.r[0] - p.r[1] / p.r[0])) {
    const v = a.r[1] / a.r[0] * 100;
    console.log(`${v.toFixed(1).padStart(5)}%  ${TIER_NAMES[a.x.tier]} ${a.x.name} (표본 ${a.r[0]})${a.x.tier < 3 && (v < 23 || v > 50) ? '  ← 범위 밖' : ''}`);
  }
}
