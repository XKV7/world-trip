/** 상태를 바꾸지 않는 계산. 화면 미리보기와 AI도 이 함수들만 쓴다. */
import { BAL, MODES, type ModeId } from '../data/balance';
import { BOARD, CITIES, REGIONS, SIZE } from '../data/board';
import { flag, fold, heldInRegion, round } from './hooks';
import type { GameState, Player } from './types';

export const clone = (s: GameState): GameState => ({
  ...s,
  players: s.players.map((p) => ({
    ...p, augs: p.augs.slice(), banned: p.banned.slice(), cards: p.cards.slice(), held: p.held.slice(),
  })),
  owner: s.owner.slice(),
  lvl: s.lvl.slice(),
  dark: { ...s.dark },
  dev: { ...s.dev },
  buzz: { ...s.buzz },
  feted: s.feted.slice(),
  deck: s.deck.slice(),
  used: s.used.slice(),
  stack: s.stack.map(cloneTask),
  stats: { ...s.stats, assets: s.stats.assets.slice(), income: { ...s.stats.income } },
});

/** 증강이 늘기 전에 저장된 판을 이어할 수 있게 빈 항목을 채운다 */
export function upgrade(s: GameState): GameState {
  s.buzz ??= {};
  s.order ??= s.players.map((_, i) => i);
  s.feted ??= [];
  for (const p of s.players) {
    p.cap ??= -1; p.swap ??= false; p.redrawn ??= false; p.compass ??= 0; p.hold ??= 0; p.rerollAt ??= 0; p.stamps ??= 0; p.twiceAt ??= 0; p.ghostUntil ??= 0; p.ghostHits ??= 0;
    p.teleportAt ??= 0; p.charterAt ??= 0; p.proxyAt ??= 0; p.nudgeAt ??= 0; p.fourthAt ??= 0; p.co ??= -1; p.out ??= 0;
  }
  return s;
}

function cloneTask<T extends GameState['stack'][number]>(t: T): T {
  const c = { ...t };
  if (c.k === 'dice') c.dice = c.dice.slice();
  else if (c.k === 'askAug') c.choices = c.choices.slice();
  else if (c.k === 'askKey') c.cards = c.cards.slice();
  else if (c.k === 'askNews') c.cands = c.cands.slice();
  return c;
}

/** 내림. 0.12 × 25 같은 이진 소수 오차만 보정한다. */
export const down = (x: number): number => Math.floor(x + 1e-9);

/** 할인 없는 단계별 가치 [칸][단계] */
export const STEP_VALUE: readonly (readonly number[])[] = BOARD.map((t) =>
  BAL.build.map((m, l) => (l === 0 ? t.price : t.kind === 'city' ? round(t.price * m) : 0)));
const VALUE = STEP_VALUE.map((steps) => steps.map((_, l) => steps.slice(0, l + 1).reduce((a, b) => a + b, 0)));
/** 도시 가치 = 땅값 + 건설비 합 */
export const valueAt = (tile: number, lvl: number): number => VALUE[tile][lvl];

export const maxRounds = (s: GameState): number => MODES[s.mode].rounds;

export function inflation(r: number, mode: ModeId): number {
  let m = 1;
  if (r >= BAL.inflationFrom) m += BAL.inflationStep * (Math.floor((r - BAL.inflationFrom) / BAL.inflationEvery) + 1);
  if (mode === 'last') for (let i = BAL.lateAfter; i < r; i++) m *= BAL.lateGrow; // Math.pow는 브라우저마다 끝자리가 다를 수 있다
  return m;
}

export function isDark(s: GameState, tile: number): boolean {
  const d = s.dark[tile];
  return d !== undefined && (s.round < d.until || (s.round === d.until && s.order.indexOf(s.cur) < s.order.indexOf(d.seat)));
}

export function hasMonopoly(s: GameState, region: number, seat: number, assume = -1): boolean {
  return heldInRegion(s, region, seat, assume) >= fold(s.players[seat], 'monopolyNeed', BAL.monopolyNeed, null);
}

/** 통행료. owner와 lvl을 주면 "그렇게 된다면"의 값을 돌려준다. */
export function tollOf(s: GameState, tile: number, owner = s.owner[tile], lvl = s.lvl[tile]): number {
  if (owner < 0 || !s.players[owner].alive) return 0;
  const t = BOARD[tile];
  const p = s.players[owner];
  let v: number;
  if (t.kind === 'transport') {
    let n = s.owner[tile] === owner ? 0 : 1;
    for (let i = 0; i < SIZE; i++) if (s.owner[i] === owner && BOARD[i].kind === 'transport') n++;
    v = fold(p, 'transportToll', BAL.transportToll[n], BAL.transportToll[4]);
  } else {
    if (isDark(s, tile) || s.strike === t.region) return 0;
    v = round(t.price * BAL.toll[lvl]);
    const held = heldInRegion(s, t.region, owner, tile);
    const monopoly = held >= fold(p, 'monopolyNeed', BAL.monopolyNeed, null);
    if (monopoly) v *= BAL.monopoly;
    v = fold(p, 'cityToll', v, { s, tile, owner, monopoly, held, lvl });
    if (s.festival === t.region) v *= BAL.festival;
  }
  return round(v * inflation(s.round, s.mode));
}

/** 내 땅에 도착했을 때 받는 관광 수입 */
export const visitCash = (s: GameState, tile: number): number =>
  fold(s.players[s.owner[tile]], 'visitCash', Math.min(BAL.visitMax, round(tollOf(s, tile) * BAL.visitRate)), null);
export function stampCount(p: Player): number {
  let n = 0;
  for (let b = p.stamps; b > 0; b = Math.floor(b / 2)) n += b % 2;
  return n;
}
/** 지역 도장의 자릿값. 지역이 32개를 넘어 비트 연산(32비트)을 쓰지 않는다 */
export const STAMP: readonly number[] = REGIONS.reduce<number[]>((a, _, i) => [...a, i ? a[i - 1] * 2 : 1], []);
export const stamped = (p: Player, region: number): boolean => Math.floor(p.stamps / STAMP[region]) % 2 === 1;
/** 총자산이 살아 있는 사람 중 가장 적은가 (같아도 꼴찌로 친다) */
export function isLast(s: GameState, seat: number): boolean {
  const mine = assets(s, seat);
  return s.players.every((p, i) => i === seat || !p.alive || assets(s, i) >= mine);
}
/** 꼴찌이고 앞선 사람이 있는가. 모두 똑같으면 아니다 */
export const isBehind = (s: GameState, seat: number): boolean =>
  isLast(s, seat) && s.players.some((p, i) => p.alive && assets(s, i) > assets(s, seat));
export const owedCtx = (s: GameState, seat: number): { last: () => boolean; inflation: number } =>
  ({ last: () => isLast(s, seat), inflation: inflation(s.round, s.mode) });
/** 이 사람이 이 칸에서 실제로 낼 통행료 */
export function tollFor(s: GameState, seat: number, tile: number): number {
  const v = tollOf(s, tile);
  const p = s.players[seat];
  if (v <= 0) return v;
  if (BOARD[tile].kind === 'transport' && flag(p, 'transit')) return 0;
  return fold(p, 'tollOwed', v, owedCtx(s, seat));
}

export const landCost = (p: Player, tile: number): number =>
  BOARD[tile].kind === 'city' ? round(fold(p, 'landCost', BOARD[tile].price, BOARD[tile].price)) : BOARD[tile].price;

/** from 단계에서 to 단계까지 올리는 비용 */
export function buildCost(p: Player, tile: number, from: number, to: number): number {
  let c = 0;
  for (let l = from + 1; l <= to; l++) c += round(fold(p, 'buildCost', BOARD[tile].price * BAL.build[l], l));
  return c;
}

/** 증강 후보의 등급 확률(%) [실버, 골드, 프리즘]. VIP 고객은 실버 몫이 골드로 간다 */
export function tierRow(p: Player): readonly number[] {
  const [s, g, r] = BAL.tiers;
  return flag(p, 'vip') ? [0, s + g, r] : [s, g, r];
}
/** 후보 한 장의 등급별 확률(%) [실버, 골드, 프리즘, 전설] */
export const tierOdds = (row: readonly number[]): number[] =>
  [...row.map((v) => v * (1 - 1 / BAL.legendOdds)), 100 / BAL.legendOdds];

export const landmarkRound = (s: GameState): number => Math.min(BAL.landmarkFrom, maxRounds(s) - BAL.landmarkBefore);
export const landmarkOpen = (s: GameState): boolean => s.round >= landmarkRound(s);
export const maxLevel = (s: GameState, seat: number): number => (landmarkOpen(s) ? 4 : fold(s.players[seat], 'maxLevel', 3, null));
/** 지금 단계가 from인 칸에 와서 한 번에 지을 수 있는 가장 높은 단계. 랜드마크는 호텔에 다시 와야 올린다 (랜드마크 증강은 예외) */
export const buildTop = (s: GameState, seat: number, from: number): number =>
  (from >= 3 ? maxLevel(s, seat) : fold(s.players[seat], 'maxLevel', 3, null));
export const handLimit = (p: Player): number => fold(p, 'hand', BAL.hand, null);
export const takeoverCost = (s: GameState, buyer: number, tile: number): number =>
  round(valueAt(tile, s.lvl[tile]) * fold(s.players[buyer], 'takeoverRate', BAL.takeover, null)
    * fold(s.players[s.owner[tile]], 'defenseMult', 1, null));

export const sellGain = (p: Player, tile: number, lvl: number): number =>
  down(STEP_VALUE[tile][lvl] * fold(p, 'sellRate', BAL.sellRate, null));

export function liquidation(s: GameState, seat: number): number {
  let v = 0;
  for (let t = 0; t < SIZE; t++) {
    if (s.owner[t] !== seat) continue;
    for (let l = 0; l <= s.lvl[t]; l++) v += sellGain(s.players[seat], t, l);
  }
  return v;
}

export function assets(s: GameState, seat: number): number {
  let v = s.players[seat].cash;
  for (let t = 0; t < SIZE; t++) if (s.owner[t] === seat) v += VALUE[t][s.lvl[t]];
  return v;
}

/** 가치가 가장 낮은 소유 칸 (자동 매각 순서) */
export function cheapest(s: GameState, seat: number): number {
  let best = -1;
  for (let t = 0; t < SIZE; t++) {
    if (s.owner[t] === seat && (best < 0 || VALUE[t][s.lvl[t]] < VALUE[best][s.lvl[best]])) best = t;
  }
  return best;
}

export const owned = (s: GameState, seat: number): number[] => {
  const r: number[] = [];
  for (let t = 0; t < SIZE; t++) if (s.owner[t] === seat) r.push(t);
  return r;
};

/** 살아 있는 주인이 있는 칸. 기사회생을 기다리는 땅은 누구도 건드릴 수 없다 */
export const working = (s: GameState, t: number): boolean => s.owner[t] >= 0 && s.players[s.owner[t]].alive;

/** 공동 명의로 고를 수 있는 상대 도시 */
export const coTargets = (s: GameState, seat: number): number[] =>
  CITIES.filter((t) => working(s, t) && s.owner[t] !== seat);

/** 수도로 정할 수 있는 내 도시 */
export const capTargets = (s: GameState, seat: number): number[] => CITIES.filter((t) => s.owner[t] === seat);

/** 맞교환으로 줄 수 있는 내 도시와 받을 수 있는 상대 도시 */
export function swapTargets(s: GameState, seat: number): { give: number[]; take: number[] } {
  const free = (t: number): boolean => s.players[s.owner[t]].cap !== t;
  return {
    give: CITIES.filter((t) => s.owner[t] === seat && free(t)),
    take: CITIES.filter((t) => working(s, t) && s.owner[t] !== seat && s.lvl[t] <= BAL.takeoverMaxLevel && free(t)),
  };
}
export const canSwap = (s: GameState, seat: number): boolean => {
  const x = swapTargets(s, seat);
  return x.give.length > 0 && x.take.length > 0;
};

export function rank(s: GameState): { ranking: number[]; winners: number[] } {
  const key = s.players.map((p, i) => ({ i, out: p.alive ? Infinity : p.out, a: p.alive ? assets(s, i) : 0, c: p.cash }));
  key.sort((x, y) => (x.out !== y.out ? (y.out > x.out ? 1 : -1) : y.a - x.a || y.c - x.c || x.i - y.i));
  const top = key[0];
  return {
    ranking: key.map((k) => k.i),
    winners: key.filter((k) => k.out === top.out && k.a === top.a && k.c === top.c).map((k) => k.i),
  };
}

export const teleportReady = (s: GameState, seat: number): boolean => {
  const p = s.players[seat];
  return flag(p, 'teleport') && !p.jailed && s.round >= p.teleportAt;
};
export const proxyReady = (s: GameState, seat: number): boolean =>
  flag(s.players[seat], 'proxy') && s.round >= s.players[seat].proxyAt;
export const rerollReady = (s: GameState, p: Player): boolean => flag(p, 'reroll') && s.round >= p.rerollAt;
export const nudgeReady = (s: GameState, p: Player): boolean => flag(p, 'nudge') && s.round >= p.nudgeAt;
export const fourthReady = (s: GameState, p: Player): boolean => flag(p, 'fourth') && s.round >= p.fourthAt;
export const heldEscape = (p: Player): string | undefined => p.held.find((h) => h.startsWith('escape'));
export const heldPass = (p: Player): string | undefined => p.held.find((h) => h.startsWith('pass'));
export const passCount = (p: Player): number => p.passes + p.held.filter((h) => h.startsWith('pass')).length;
