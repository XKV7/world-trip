/**
 * 어려움 AI. 후보 행동마다 같은 미래 주사위로 7라운드 뒤까지 여러 번 두어 보고, 자산 비중이 가장 높은 것을 고른다.
 * 미래의 난수·열쇠 순서·상대의 방해 카드는 실제 값을 쓰지 않고 매번 새로 섞는다.
 */
import { BAL } from '../data/balance';
import { DISRUPTS, type DisruptId } from '../data/disrupts';
import { assets, clone } from '../engine/calc';
import { actor, applyFast, legalActions, pending, sameAction } from '../engine/engine';
import { shuffle } from '../engine/rng';
import type { Action, GameState } from '../engine/types';
import { bestSwaps, decide, landingValue, type Rand } from './policy';

export interface Budget {
  /** 멈출 시각을 재는 시계. 없으면 횟수만 본다 */
  now?: () => number;
  ms: number;
  /** 모의 실행 횟수 상한 */
  sims: number;
  rounds: number;
}
export const HARD: Budget = { ms: 72, sims: 1200, rounds: 7 };

const KINDS = Object.keys(DISRUPTS) as DisruptId[];

/** 숨은 정보를 지운 사본의 본 */
function hide(s: GameState): GameState {
  const c = clone(s);
  c.stats = { assets: [], topToll: null, income: {} };
  c.deck.sort();
  return c;
}
function deal(base: GameState, me: number, seed: number): GameState {
  const c = clone(base);
  c.rng = seed;
  shuffle(c, c.deck);
  c.players.forEach((p, i) => {
    if (i !== me) for (let k = 0; k < p.cards.length; k++) { c.rng = (Math.imul(c.rng, 48271) + 11) | 0; p.cards[k] = KINDS[(c.rng >>> 8) % KINDS.length]; }
  });
  return c;
}

/** 살펴볼 후보. 보통 AI의 선택을 맨 앞에 두고, 칸 고르기처럼 많은 것은 유망한 것만 남긴다. */
function candidates(s: GameState, rnd: Rand): Action[] {
  const first = decide(s, rnd);
  const top = pending(s)!;
  // 증강을 받지 않는 것은 사람만 고른다
  const rest = legalActions(s).filter((a) => !sameAction(a, first) && !(top.k === 'askAug' && a.t === 'pass'));
  const tiles: { a: Action; v: number }[] = [];
  const out: Action[] = [first];
  const cards = new Map<string, Action[]>();
  for (const a of rest) {
    if (a.t === 'teleport' || a.t === 'go') tiles.push({ a, v: landingValue(s, s.cur, a.tile) + (a.tile < s.players[s.cur].pos ? BAL.salary + 20 : 0) });
    else if (a.t === 'card') cards.set(a.card, [...(cards.get(a.card) ?? []), a]);
    else if (a.t !== 'augReroll' && a.t !== 'swap') out.push(a);
  }
  if (top.k === 'askSwap') out.push(...bestSwaps(s, top.seat, 6).filter((a) => !sameAction(a, first)));
  tiles.sort((x, y) => y.v - x.v);
  out.push(...tiles.slice(0, 5).map((x) => x.a));
  // 방해 카드는 종류마다 대상 3개까지 (상대 대상은 모두)
  for (const l of cards.values()) out.push(...(l[0].t === 'card' && l[0].seat !== undefined ? l : shuffled(l, rnd).slice(0, 3)));
  return out;
}
const shuffled = <T>(a: T[], rnd: Rand): T[] => a.map((x) => ({ x, k: rnd() })).sort((p, q) => p.k - q.k).map((p) => p.x);

function rollout(s: GameState, me: number, first: Action, until: number, rnd: Rand): number {
  applyFast(s, first);
  while (!s.over && s.round < until && (s.players[me].alive || s.players[me].ghostUntil)) applyFast(s, decide(s, rnd));
  if (s.over) return s.over.winners.includes(me) ? 1.15 : value(s, me) * 0.85;
  return value(s, me);
}
function value(s: GameState, me: number): number {
  const mine = s.players[me];
  if (!mine.alive && !mine.ghostUntil) return 0;
  let all = 0;
  s.players.forEach((p, i) => { if (p.alive || i === me) all += assets(s, i); });
  return all ? assets(s, me) / all * (mine.alive ? 1 : 0.5) : 0;
}

export function search(s: GameState, rnd: Rand, b: Budget = HARD): Action {
  const start = b.now?.() ?? 0;
  const me = actor(s);
  const list = candidates(s, rnd);
  // 후보가 하나뿐이거나 굴리기만 남았으면 생각할 것이 없다
  if (list.length === 1 || !pending(s)) return list[0];
  const base = hide(s);
  const until = s.round + b.rounds;
  let alive = list.map((a, i) => ({ a, i, sum: 0, n: 0, d: 0, d2: 0 }));
  const head = alive[0];
  let used = 0;
  // 라운드마다 모든 후보를 같은 난수로 한 번씩. 뒤처진 후보는 반씩 버린다.
  for (let r = 1; ; r++) {
    if (used + alive.length > b.sims || (b.now && b.now() - start > b.ms)) break;
    const seed = (rnd() * 4294967296) | 0;
    let h = 0;
    for (const c of alive) {
      let k = seed ^ 0x9e3779b9;
      const roll = (): number => { k = Math.imul(k ^ (k >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0; return ((k ^ (k >>> 13)) >>> 0) / 4294967296; };
      const v = rollout(deal(base, me, seed), me, c.a, until, roll);
      if (c === head) h = v;
      c.sum += v;
      c.n++;
      c.d += v - h;
      c.d2 += (v - h) * (v - h);
      used++;
    }
    if (alive.length > 3 && (r === 16 || r === 40 || r === 90)) {
      const best = alive.slice(1).sort((x, y) => y.sum / y.n - x.sum / x.n);
      alive = [head, ...best.slice(0, Math.max(2, Math.ceil(best.length / 2)))];
    }
  }
  // 우연한 차이로 뒤집지 않도록, 보통 AI의 선택보다 뚜렷이 나을 때만 바꾼다
  let pick = head;
  let top = 0;
  for (const c of alive.slice(1)) {
    if (c.n < 6) continue;
    const m = c.d / c.n;
    const se = Math.sqrt(Math.max(1e-9, c.d2 / c.n - m * m) / c.n);
    if (m > se * 0.7 && m > top) { top = m; pick = c; }
  }
  return pick.a;
}
