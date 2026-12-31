/**
 * 순수 규칙 엔진. 턴 흐름은 state.stack(작업 스택)의 맨 위 작업을 하나씩 처리한다.
 * step()이 true를 돌려주면 사람의 선택을 기다린다는 뜻이고, 그때의 선택지는 legalActions()가 준다.
 */
import { AUGS_BY_TIER, type AugId } from '../data/augments';
import { AUG, BAL, type ModeId } from '../data/balance';
import { BOARD, CITIES, CORNERS, FUND, JAIL, REGIONS, REGION_TILES, SIZE, TRANSPORTS } from '../data/board';
import { DISRUPT_IDS, DISRUPTS, NEWS, NEWS_IDS, type DisruptId } from '../data/disrupts';
import { KEY_BY_ID, KEYS } from '../data/keys';
import {
  assets, buildCost, buildTop, canSwap, capTargets, cheapest, clone, coTargets, down, handLimit,
  hasMonopoly, heldEscape, heldPass, inflation, isDark, isBehind, owedCtx,
  landCost, liquidation, maxLevel, maxRounds, passCount, proxyReady, rank, sellGain, takeoverCost, teleportReady, tierRow,
  swapTargets, tollFor, tollOf, STAMP, stampCount, stamped, valueAt, working, owned, visitCash, fourthReady, nudgeReady, rerollReady,
} from './calc';
import {
  cardsOnGain, cardsOnPass, cardsOnVictim, cashHook, flag, flagAug, fold, foldIds, NOT_AT_START, passesOnGain, passesOnLap, regionsHeld, round,
  type CashHook, type CashHooksCtx,
} from './hooks';
import { int, pick, shuffle } from './rng';
import type {
  Action, AugWhy, Ev, EvBody, GameState, MoneyWhy, MoveMode, NewsCand, NoticeCode, Party, Player, Task, Throw,
} from './types';

interface Ctx { s: GameState; ev: Ev[] | null }
type T<K extends Task['k']> = Extract<Task, { k: K }>;

export interface NewGame { players: number; mode: ModeId; seed: number }

export function newGame(o: NewGame): GameState {
  const n = o.players;
  const s: GameState = {
    v: 1, mode: o.mode, rng: o.seed | 0, round: 0, cur: 0, order: Array.from({ length: n }, (_, i) => i), feted: [], turns: 0,
    players: Array.from({ length: n }, (): Player => ({
      cash: BAL.startCash[n], pos: 0, alive: true, laps: 0, jailed: false, jailTries: 0,
      space: false, seized: false, extra: false, augs: [], banned: [], cards: [], held: [], passes: 0,
      teleportAt: 0, charterAt: 0, twiceAt: 0, proxyAt: 0, nudgeAt: 0, rerollAt: 0, fourthAt: 0, co: -1, cap: -1, stamps: 0, swap: false, redrawn: false, compass: 0, hold: 0, ghostUntil: 0, ghostHits: 0, out: 0,
    })),
    owner: new Array<number>(SIZE).fill(-1), lvl: new Array<number>(SIZE).fill(0), dark: {}, dev: {}, buzz: {},
    fund: 0, bank: 0, deck: KEYS.map((k) => k.id), used: [], festival: -1, strike: -1, snowRound: -1,
    cardsUsed: 0, noExtra: false, stack: [{ k: 'round' }], over: null,
    stats: { assets: [], topToll: null, income: {} },
  };
  for (const p of s.players) s.bank -= p.cash;
  shuffle(s, s.deck);
  shuffle(s, s.order);
  s.cur = s.order[0];
  for (let i = n - 1; i >= 0; i--) s.stack.push(augTask(s.order[i], 'setup'));
  run({ s, ev: null });
  return s;
}

const augTask = (seat: number, why: AugWhy): Task => ({ k: 'askAug', seat, why, choices: [], rerolled: false });

// ───────────── 공개 API ─────────────

/** 지금 선택해야 하는 자리. 게임이 끝났으면 -1 */
export function actor(s: GameState): number {
  const t = s.stack[s.stack.length - 1];
  if (s.over || !t) return -1;
  return 'seat' in t ? t.seat : s.cur;
}

export const pending = (s: GameState): Task | null => (s.over ? null : (s.stack[s.stack.length - 1] ?? null));

const keyOf = (a: Action): string => {
  const { th: _th, ...rest } = a as Action & { th?: Throw };
  return Object.entries(rest).map(([k, v]) => `${k}=${String(v)}`).sort().join('&');
};
export const sameAction = (a: Action, b: Action): boolean => keyOf(a) === keyOf(b);

/** 원본 상태는 건드리지 않는다. 허용되지 않은 행동이면 예외. */
export function apply(state: GameState, action: Action): { state: GameState; events: Ev[] } {
  if (![...legalActions(state), ...secretActions(state)].some((a) => sameAction(a, action))) {
    throw new Error(`허용되지 않은 행동: ${JSON.stringify(action)}`);
  }
  const s = clone(state);
  const ev: Ev[] = [];
  act({ s, ev }, action);
  return { state: s, events: ev };
}

/** AI 모의 실행용. 상태를 직접 바꾸고 이벤트와 검사를 생략한다. */
export function applyFast(s: GameState, action: Action): void {
  act({ s, ev: null }, action);
}

/** 이번 증강을 목록에서 직접 고르는가 */
export const picksAny = (s: GameState, seat: number, why: AugWhy): boolean => s.players[seat].hold === 1 && why !== 'copy';

/** 숨은 행동. AI와 선택 창이 모르게 legalActions에는 넣지 않는다 */
export function secretActions(s: GameState): Action[] {
  if (pending(s)?.k !== 'askTurn') return [];
  const p = s.players[s.cur];
  const r: Action[] = [];
  if (!p.compass) r.push({ t: 'compass' });
  if (!p.hold) r.push({ t: 'roll', hold: true });
  return r;
}

export function legalActions(s: GameState): Action[] {
  const t = pending(s);
  if (!t) return [];
  const p = s.players[actor(s)];
  switch (t.k) {
    case 'askTurn': {
      const r: Action[] = [{ t: 'roll' }];
      if (p.jailed && heldEscape(p)) r.push({ t: 'escape' });
      if (s.cardsUsed < fold(p, 'cardsPerTurn', 1, null)) r.push(...cardActions(s));
      if (teleportReady(s, s.cur)) for (let i = 0; i < SIZE; i++) if (i !== p.pos) r.push({ t: 'teleport', tile: i });
      return r;
    }
    case 'askSpace': {
      const r: Action[] = [];
      for (let i = 0; i < SIZE; i++) if (i !== p.pos) r.push({ t: 'go', tile: i });
      return r;
    }
    case 'dice':
      if (t.phase === 0) return [{ t: 'keep' }, { t: 'reroll' }];
      if (t.phase === 1) return t.dice.map((_, i) => ({ t: 'drop', i }));
      if (t.phase === 3) return [{ t: 'runway', on: false }, { t: 'runway', on: true }];
      return [0, -1, 1].filter((d) => t.dice.reduce((a, b) => a + b, 0) + d >= 1).map((d) => ({ t: 'nudge', d }));
    case 'askAug': {
      const r: Action[] = t.choices.map((_, i) => ({ t: 'aug', i }));
      if (!t.rerolled && !s.players[t.seat].redrawn && !picksAny(s, t.seat, t.why)) r.push({ t: 'augReroll' });
      if (t.why !== 'copy') r.push({ t: 'pass' });
      return r;
    }
    case 'askBuy': {
      const r: Action[] = [{ t: 'pass' }];
      const top = BOARD[t.tile].kind === 'city' ? buildTop(s, s.cur, 0) : 0;
      for (let l = 0; l <= top && landCost(p, t.tile) + buildCost(p, t.tile, 0, l) <= p.cash; l++) r.push({ t: 'buy', lvl: l });
      return r;
    }
    case 'askBuild': {
      const r: Action[] = [{ t: 'pass' }];
      const from = s.lvl[t.tile];
      for (let l = from + 1; l <= buildTop(s, s.cur, from) && buildCost(p, t.tile, from, l) <= p.cash; l++) r.push({ t: 'build', lvl: l });
      return r;
    }
    case 'askToll': {
      const r: Action[] = [{ t: 'toll', how: 'pay' }];
      if (passCount(p) > 0) r.push({ t: 'toll', how: 'pass' });
      if (proxyReady(s, s.cur)) r.push({ t: 'toll', how: 'proxy' });
      return r;
    }
    case 'debt': {
      const r: Action[] = [];
      for (let i = 0; i < SIZE; i++) if (s.owner[i] === t.seat) r.push({ t: 'sell', tile: i });
      if (flag(p, 'phoenix')) r.push({ t: 'fall' });
      return r;
    }
    case 'askTakeover': return [{ t: 'pass' }, { t: 'takeover' }];
    case 'askKey': return t.cards.map((_, i) => ({ t: 'key', i }));
    case 'askDiscard': return DISRUPT_IDS.filter((c) => p.cards.includes(c)).map((card) => ({ t: 'discard', card }));
    case 'askNews': return t.cands.map((_, i) => ({ t: 'news', i }));
    case 'askCo': return coTargets(s, t.seat).map((tile) => ({ t: 'co', tile }));
    case 'askCap': return capTargets(s, t.seat).map((tile) => ({ t: 'cap', tile }));
    case 'askSwap': {
      const { give, take } = swapTargets(s, t.seat);
      const r: Action[] = [{ t: 'pass' }];
      for (const g of give) for (const x of take) r.push({ t: 'swap', give: g, take: x });
      return r;
    }
    default: return [];
  }
}

/** 방해 카드별로 고를 수 있는 대상 */
export function cardTargets(s: GameState, card: DisruptId): Action[] {
  const me = s.cur;
  const r: Action[] = [];
  const foe = (i: number): boolean => i >= 0 && i !== me && s.players[i].alive && !flag(s.players[i], 'immune');
  if (DISRUPTS[card].aim === 'tile') {
    for (let i = 1; i < SIZE; i++) if (!s.dev[i]) r.push({ t: 'card', card, tile: i });
  } else if (DISRUPTS[card].aim === 'player') {
    s.players.forEach((q, i) => {
      if (!foe(i)) return;
      if (card === 'seize' ? !q.seized : card === 'exile' ? !q.jailed : stealable(q) > 0) r.push({ t: 'card', card, seat: i });
    });
  } else {
    for (const i of CITIES) {
      if (foe(s.owner[i]) && s.players[s.owner[i]].cap !== i && (card === 'typhoon' ? s.lvl[i] > 0 && !flag(s.players[s.owner[i]], 'sturdy') : !isDark(s, i))) r.push({ t: 'card', card, tile: i });
    }
  }
  return r;
}
const cardActions = (s: GameState): Action[] => {
  const hand = s.players[s.cur].cards;
  return DISRUPT_IDS.flatMap((c) => (hand.includes(c) ? cardTargets(s, c) : []));
};
export const stealable = (q: Player): number => Math.min(BAL.pickMax, down(q.cash * BAL.pickRate));

// ───────────── 기본 동작 ─────────────

function emit(c: Ctx, body: EvBody): void {
  if (c.ev) c.ev.push({ ...body, view: clone(c.s) } as Ev);
}
const notice = (c: Ctx, seat: number, code: NoticeCode, tile = -1): void => emit(c, { e: 'notice', seat, code, tile });

function add(s: GameState, who: Party, v: number): void {
  if (who === 'bank') s.bank += v;
  else if (who === 'fund') s.fund += v;
  else s.players[who].cash += v;
}

function pay(c: Ctx, from: Party, to: Party, amount: number, why: MoneyWhy, tile = -1): void {
  if (amount <= 0) return;
  add(c.s, from, -amount);
  add(c.s, to, amount);
  emit(c, { e: 'money', from, to, amount, why, tile });
}

function fire<H extends CashHook>(c: Ctx, seat: number, hook: H, ctx: CashHooksCtx<H>, tile = -1): void {
  cashHook(c.s.players[seat], hook, ctx, (amount, why, id) => {
    emit(c, { e: 'augUse', seat, id, tile });
    pay(c, 'bank', seat, amount, why, tile);
  });
}

/** 다른 사람이 무언가 했을 때 받는 돈 */
function fireOthers(c: Ctx, seat: number, hook: 'otherPass' | 'otherJailed' | 'otherBought' | 'otherBuilt', tile: number): void {
  c.s.players.forEach((q, i) => { if (i !== seat && q.alive) fire(c, i, hook, null, tile); });
}

function setLevel(c: Ctx, seat: number, tile: number, to: number, why: 'build' | 'auto' | 'typhoon' | 'quake'): void {
  const from = c.s.lvl[tile];
  c.s.lvl[tile] = to;
  emit(c, { e: 'level', seat, tile, from, to, why });
}

function setOwner(c: Ctx, tile: number, seat: number): void {
  const s = c.s;
  const r = BOARD[tile].region;
  const before = seat >= 0 && r >= 0 && hasMonopoly(s, r, seat);
  s.owner[tile] = seat;
  delete s.buzz[tile];
  s.players.forEach((p, i) => {
    if (p.cap === tile && i !== seat) {
      p.cap = -1;
      emit(c, { e: 'cap', seat: i, tile, end: true });
    }
    if (p.co === tile) {
      p.co = -1;
      emit(c, { e: 'co', seat: i, tile, end: true });
    }
  });
  if (seat >= 0 && r >= 0 && !before && hasMonopoly(s, r, seat)) {
    emit(c, { e: 'monopoly', seat, region: r });
    if (!s.feted.includes(r)) {
      s.feted.push(r);
      pay(c, 'bank', seat, BAL.monoCash, 'mono', tile);
    }
  }
}

function giveCard(c: Ctx, seat: number): void {
  const p = c.s.players[seat];
  const card = pick(c.s, DISRUPT_IDS);
  p.cards.push(card);
  emit(c, { e: 'cardGet', seat, card });
  if (p.cards.length > handLimit(p)) c.s.stack.push({ k: 'askDiscard', seat });
}

/** 상대의 방해에 당했을 때 */
function victim(c: Ctx, seat: number): void {
  fire(c, seat, 'victim', null);
  for (let i = cardsOnVictim(c.s.players[seat]); i > 0; i--) giveCard(c, seat);
}

function sendJail(c: Ctx, seat: number): void {
  const p = c.s.players[seat];
  p.space = false;
  p.extra = false;
  if (p.pos !== JAIL) {
    const from = p.pos;
    p.pos = JAIL;
    emit(c, { e: 'move', seat, from, path: [JAIL], mode: 'jail' });
  }
  if (flag(p, 'noJail')) {
    emit(c, { e: 'free', seat, how: 'aug' });
    return;
  }
  p.jailed = true;
  p.jailTries = 0;
  emit(c, { e: 'jail', seat });
  fireOthers(c, seat, 'otherJailed', JAIL);
}

function collectFund(c: Ctx, seat: number): void {
  const base = c.s.fund;
  if (base <= 0) {
    notice(c, seat, 'fundEmpty', FUND);
    return;
  }
  const bonus = round(fold(c.s.players[seat], 'fundGain', base, null)) - base;
  pay(c, 'fund', seat, base, 'fund', FUND);
  pay(c, 'bank', seat, bonus, 'fundBonus', FUND);
}

/** 출발 통과. 증강 선택은 이동이 끝난 뒤 처리되도록 스택에 올린다. */
function passStart(c: Ctx, exact: boolean): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  p.laps++;
  const last = isBehind(s, seat);
  emit(c, { e: 'pass', seat, exact });
  pay(c, 'bank', seat, round(fold(p, 'salary', BAL.salary, exact)), 'salary', 0);
  if (last) pay(c, 'bank', seat, BAL.lastSalary, 'cheer', 0);
  const mine = CITIES.filter((t) => s.owner[t] === seat);
  fire(c, seat, 'passStart', {
    regions: regionsHeld(s, seat), monos: REGION_TILES.filter((_, r) => hasMonopoly(s, r, seat)).length,
    cities: mine.length, lots: mine.filter((t) => s.lvl[t] === 0).length,
    villas: mine.filter((t) => s.lvl[t] === 1).length, hotels: mine.filter((t) => s.lvl[t] >= 3).length,
    transports: TRANSPORTS.filter((t) => s.owner[t] === seat).length, worth: assets(s, seat),
  }, 0);
  if (passesOnLap(p)) {
    p.passes += passesOnLap(p);
    emit(c, { e: 'augUse', seat, id: flagAug('flyer'), tile: 0 });
  }
  fireOthers(c, seat, 'otherPass', 0);
  for (let i = cardsOnPass(p); i > 0; i--) giveCard(c, seat);
  if (flag(p, 'autobuild')) autoBuild(c, seat);
  if (flag(p, 'nonstop') && !s.noExtra) {
    p.extra = true;
    emit(c, { e: 'extra', seat, why: 'nonstop' });
  }
  // 라운드 간격이 없으면 출발 바로 앞에 내려 두세 라운드마다 출발을 지날 수 있다
  if (flag(p, 'charter') && s.round >= p.charterAt) {
    p.space = true;
    p.charterAt = s.round + AUG.charterEvery;
    emit(c, { e: 'augUse', seat, id: flagAug('charter'), tile: 0 });
    emit(c, { e: 'space', seat });
  }
  s.stack.push(augTask(seat, 'pass'));
}

function autoBuild(c: Ctx, seat: number): void {
  const s = c.s;
  const top = maxLevel(s, seat);
  let best = -1;
  let gain = 0;
  for (const t of CITIES) {
    if (s.owner[t] !== seat || s.lvl[t] >= top) continue;
    const g = BOARD[t].price * (BAL.toll[s.lvl[t] + 1] - BAL.toll[s.lvl[t]]);
    if (g > gain) { gain = g; best = t; }
  }
  if (best < 0) notice(c, seat, 'autobuildNone');
  else {
    emit(c, { e: 'augUse', seat, id: flagAug('autobuild'), tile: best });
    setLevel(c, seat, best, s.lvl[best] + 1, 'auto');
  }
}

/** 같은 지역에서 가장 이득이 큰 다른 도시를 한 단계 올린다 */
function plusOne(c: Ctx, seat: number, built: number): void {
  const s = c.s;
  let best = -1;
  let gain = 0;
  for (const t of REGION_TILES[BOARD[built].region]) {
    if (t === built || s.owner[t] !== seat || s.lvl[t] >= 3) continue;
    const g = BOARD[t].price * (BAL.toll[s.lvl[t] + 1] - BAL.toll[s.lvl[t]]);
    if (g > gain) { gain = g; best = t; }
  }
  if (best < 0) return;
  emit(c, { e: 'augUse', seat, id: flagAug('plusone'), tile: best });
  setLevel(c, seat, best, s.lvl[best] + 1, 'auto');
}
/** 내 돈으로 짓기 */
function build(c: Ctx, seat: number, tile: number, to: number): void {
  const p = c.s.players[seat];
  const from = c.s.lvl[tile];
  setLevel(c, seat, tile, to, 'build');
  fire(c, seat, 'built', null, tile);
  fireOthers(c, seat, 'otherBuilt', tile);
  if (flag(p, 'bonusFloor') && to < buildTop(c.s, seat, from)) {
    emit(c, { e: 'augUse', seat, id: flagAug('bonusFloor'), tile });
    setLevel(c, seat, tile, to + 1, 'auto');
  }
  const hotel = from < 3 && c.s.lvl[tile] >= 3;
  if (hotel) pay(c, 'bank', seat, fold(p, 'openCash', BAL.openCash, null), 'open', tile);
  if (hotel && flag(c.s.players[seat], 'plusone')) plusOne(c, seat, tile);
}

function gainAug(c: Ctx, seat: number, id: AugId): void {
  const p = c.s.players[seat];
  fire(c, seat, 'newAug', null);
  p.augs.push(id);
  emit(c, { e: 'augGet', seat, id });
  cashHook(p, 'gain', null, (amount, why, from) => { if (from === id) pay(c, 'bank', seat, amount, why); });
  p.passes += passesOnGain(id);
  for (let i = cardsOnGain(id); i > 0; i--) giveCard(c, seat);
  if (id === flagAug('coown')) {
    p.co = -2;
    if (coTargets(c.s, seat).length) c.s.stack.push({ k: 'askCo', seat });
    else notice(c, seat, 'coWait');
  }
  if (id === flagAug('capital')) {
    p.cap = -2;
    if (capTargets(c.s, seat).length) c.s.stack.push({ k: 'askCap', seat });
    else notice(c, seat, 'capWait');
  }
  if (id === flagAug('swap')) {
    p.swap = true;
    if (canSwap(c.s, seat)) c.s.stack.push({ k: 'askSwap', seat });
    else notice(c, seat, 'swapWait');
  }
  if (id === flagAug('copycat')) {
    // 고른 증강이 이 자리를 대신한다
    p.augs.pop();
    p.banned.push(id);
    const pool = [...new Set(othersAugs(c.s, seat))]
      .filter((a) => !p.augs.includes(a) && !p.banned.includes(a));
    if (pool.length) c.s.stack.push({ k: 'askAug', seat, why: 'copy', choices: shuffle(c.s, pool).slice(0, 3), rerolled: true });
    else {
      notice(c, seat, 'copyNone');
      pay(c, 'bank', seat, BAL.augFullCash, 'copycat');
    }
  }
}

/** 상대들이 가진 증강. 기사회생을 기다리는 사람도 센다 */
const othersAugs = (s: GameState, seat: number): AugId[] => s.players.flatMap((q, i) => (i !== seat && (q.alive || q.ghostUntil > 0) ? q.augs : []));

/** 후보에는 내가 가졌거나 써 버린 것, 상대가 가진 것이 나오지 않는다. 상대 것은 복제로만 얻는다 */
function rollChoices(s: GameState, seat: number, why: AugWhy, not: readonly AugId[]): AugId[] {
  const p = s.players[seat];
  const row = tierRow(p);
  const n = why === 'pass' ? fold(p, 'passChoices', BAL.augChoices, null) : BAL.augChoices;
  const vip = flag(p, 'vip');
  const gone = new Set<AugId>([...p.augs, ...p.banned, ...othersAugs(s, seat), ...not]);
  const out: AugId[] = [];
  const open = (t: number): AugId[] => AUGS_BY_TIER[t].filter((a) =>
    !(why === 'setup' && NOT_AT_START.has(a)) && !gone.has(a) && !out.includes(a));
  // 숨은 행동: 전설만 빼고 모두 늘어놓는다
  if (picksAny(s, seat, why)) return [...open(2), ...open(1), ...open(0)];
  for (let i = 0; i < n; i++) {
    if (int(s, BAL.legendOdds) === 0) {
      const pool = open(3);
      if (pool.length) { out.push(pick(s, pool)); continue; }
    }
    const r = int(s, 100);
    const tier = r < row[0] ? 0 : r < row[0] + row[1] ? 1 : 2;
    // 그 등급이 동나면 다른 등급에서. 프리즘이 없으면 골드부터 본다
    for (const t of tier === 2 ? [2, 1, 0] : [tier, tier + 1, (tier + 2) % 3]) {
      if ((t !== tier && row[t] === 0) || (vip && t === 0)) continue;
      const pool = open(t);
      if (pool.length) { out.push(pick(s, pool)); break; }
    }
    // VIP 고객이라도 골드와 프리즘이 모두 동났으면 실버로 채운다
    if (vip && out.length <= i && open(0).length) out.push(pick(s, open(0)));
  }
  if (p.compass === 1 && why !== 'copy' && out.length && !out.some((a) => AUGS_BY_TIER[2].includes(a) || AUGS_BY_TIER[3].includes(a))) {
    const pool = open(2);
    if (pool.length) out[int(s, out.length)] = pick(s, pool);
  }
  return out;
}

function draw(s: GameState): string {
  if (!s.deck.length) {
    s.deck = shuffle(s, s.used);
    s.used = [];
  }
  return s.deck.pop()!;
}

function sellStep(c: Ctx, seat: number, tile: number): void {
  const s = c.s;
  const from = s.lvl[tile];
  const gain = sellGain(s.players[seat], tile, from);
  if (from > 0) s.lvl[tile] = from - 1;
  else setOwner(c, tile, -1);
  add(s, 'bank', -gain);
  add(s, seat, gain);
  emit(c, { e: 'sell', seat, tile, from, to: from - 1, gain });
}

/** 낼 수 없는 빚. 부활 증강이 있으면 현금만 주고 살아난다. */
function goBroke(c: Ctx, seat: number, to: Party): void {
  const s = c.s;
  const p = s.players[seat];
  if (flag(p, 'revive')) {
    const paid = p.cash;
    pay(c, seat, to, paid, 'bankrupt');
    p.augs = p.augs.filter((a) => a !== flagAug('revive'));
    p.banned.push(flagAug('revive'));
    emit(c, { e: 'revive', seat });
    pay(c, 'bank', seat, AUG.revive, 'revive');
    const below = s.stack[s.stack.length - 1];
    if (below?.k === 'tollPaid') below.amount = paid;
    return;
  }
  const ghost = flag(p, 'phoenix') && owned(s, seat).length > 0;
  if (!ghost) {
    const v = liquidation(s, seat);
    clearLand(c, seat);
    pay(c, 'bank', seat, v, 'sell');
  }
  pay(c, seat, to, p.cash, 'bankrupt');
  for (const k of Object.keys(s.dev)) if (s.dev[k].seat === seat) delete s.dev[k];
  s.used.push(...p.held);
  Object.assign(p, {
    alive: false, jailed: false, space: false, seized: false, extra: false, held: [], cards: [], passes: 0,
    ghostUntil: ghost ? s.round + AUG.ghostRounds : 0, ghostHits: 0,
    out: 1 + Math.max(...s.players.map((q) => q.out)),
  });
  if (!ghost) forget(p);
  emit(c, { e: 'bankrupt', seat, to });
  if (decided(s)) finish(c);
  else if (seat === s.cur) s.stack = [{ k: 'endTurn' }];
}

const forget = (p: Player): void => { Object.assign(p, { co: -1, cap: -1, swap: false }); };

function clearLand(c: Ctx, seat: number): void {
  for (const t of owned(c.s, seat)) {
    c.s.lvl[t] = 0;
    setOwner(c, t, -1);
  }
}

/** 한 명만 남았고 되살아날 사람도 없는가 */
function decided(s: GameState): boolean {
  const n = s.players.filter((q) => q.alive).length;
  return n === 0 || (n === 1 && !s.players.some((q) => q.ghostUntil > 0));
}

/** 기사회생을 기다리는 사람의 땅을 밟았다. 통행료도 인수도 없다 */
function hauntedLand(c: Ctx, seat: number, owner: number, tile: number): void {
  const p = c.s.players[owner];
  p.ghostHits++;
  emit(c, { e: 'toll', seat, owner, tile, amount: 0, how: 'ghost' });
  if (p.ghostHits < AUG.ghostHits) return;
  Object.assign(p, { alive: true, ghostUntil: 0, ghostHits: 0, out: 0 });
  emit(c, { e: 'comeback', seat: owner });
  pay(c, 'bank', owner, round(AUG.ghostCash * inflation(c.s.round, c.s.mode)), 'comeback');
}

function finish(c: Ctx): void {
  const s = c.s;
  s.stats.assets.push(s.players.map((p, i) => (p.alive ? assets(s, i) : 0)));
  s.stack = [];
  s.over = rank(s);
  emit(c, { e: 'over', ...s.over });
}

// ───────────── 작업 스택 ─────────────

function run(c: Ctx): void {
  for (let guard = 0; guard < 2000; guard++) {
    if (c.s.over) return;
    const t = c.s.stack[c.s.stack.length - 1];
    if (!t) throw new Error('작업 스택이 비었다');
    if (step(c, t)) return;
  }
  throw new Error('작업 스택이 끝나지 않는다');
}

/** 맨 위 작업을 처리한다. 선택을 기다려야 하면 true */
function step(c: Ctx, t: Task): boolean {
  const s = c.s;
  const p = s.players[s.cur];
  switch (t.k) {
    case 'askTurn': case 'askSpace': case 'askBuy': case 'askBuild': case 'askKey': case 'askNews':
      return true;
    case 'round': s.stack.pop(); startRound(c); return false;
    case 'turn': {
      s.stack.pop();
      s.cur = t.seat;
      s.turns++;
      s.cardsUsed = 0;
      s.noExtra = false;
      s.players[t.seat].extra = false;
      emit(c, { e: 'turn', seat: t.seat, extra: t.extra });
      s.stack.push({ k: 'go', extra: t.extra });
      if (s.players[t.seat].jailed) fire(c, t.seat, 'jailTurn', null);
      if (s.players[t.seat].swap && canSwap(s, t.seat)) s.stack.push({ k: 'askSwap', seat: t.seat });
      if (s.players[t.seat].cap === -2 && capTargets(s, t.seat).length) s.stack.push({ k: 'askCap', seat: t.seat });
      s.players.forEach((q, i) => {
        if (i !== t.seat && q.alive && q.co === -2 && coTargets(s, i).length) s.stack.push({ k: 'askCo', seat: i });
      });
      return false;
    }
    case 'go':
      s.stack.pop();
      s.stack.push({ k: 'endTurn' });
      if (p.space) {
        p.space = false;
        s.noExtra = true;
        s.stack.push({ k: 'askSpace' });
      } else s.stack.push({ k: 'askTurn' });
      return false;
    case 'endTurn': {
      s.stack.pop();
      p.seized = false;
      if (p.alive && !p.extra && flag(p, 'twice') && p.twiceAt < s.round) {
        p.twiceAt = s.round;
        p.extra = true;
        emit(c, { e: 'extra', seat: s.cur, why: 'twice' });
      }
      if (p.alive && p.extra) {
        s.stack.push({ k: 'turn', seat: s.cur, extra: true });
        return false;
      }
      const nextSeat = s.order.slice(s.order.indexOf(s.cur) + 1).find((i) => s.players[i].alive);
      s.stack.push(nextSeat === undefined ? { k: 'round' } : { k: 'turn', seat: nextSeat, extra: false });
      return false;
    }
    case 'dice': return stepDice(c, t);
    case 'move': s.stack.pop(); doMove(c, t.steps, t.mode); return false;
    case 'arrive': s.stack.pop(); arrive(c); return false;
    case 'askAug': {
      const q = s.players[t.seat];
      if (q.alive && q.augs.length < BAL.maxAugs) {
        if (t.choices.length) return true;
        t.choices = rollChoices(s, t.seat, t.why, []);
        if (t.choices.length) return true;
      }
      s.stack.pop();
      if (q.alive) pay(c, 'bank', t.seat, BAL.augFullCash, 'augFull');
      return false;
    }
    case 'askToll': {
      if (t.amount <= 0) {
        s.stack.pop();
        emit(c, {
          e: 'toll', seat: s.cur, owner: s.owner[t.tile], tile: t.tile, amount: 0, how: isDark(s, t.tile) ? 'dark' : 'strike',
        });
        return false;
      }
      if (passCount(p) > 0 || proxyReady(s, s.cur)) return true;
      payToll(c, t, 'pay');
      return false;
    }
    case 'debt': {
      const q = s.players[t.seat];
      if (!q.alive) { s.stack.pop(); return false; }
      if (q.cash >= t.amount) {
        s.stack.pop();
        pay(c, t.seat, t.to, t.amount, t.why, t.tile);
        return false;
      }
      if (q.cash + liquidation(s, t.seat) < t.amount) {
        s.stack.pop();
        goBroke(c, t.seat, t.to);
        return false;
      }
      // 남의 차례에는 싼 것부터 저절로 판다. 기사회생이 있으면 팔지 않고 파산할지 고르게 한다
      if (t.seat === s.cur || flag(q, 'phoenix')) return true;
      sellStep(c, t.seat, cheapest(s, t.seat));
      return false;
    }
    case 'tollPaid': {
      s.stack.pop();
      if (t.amount <= 0) return false;
      const owner = s.owner[t.tile];
      if (t.paid) {
        if (t.amount >= BAL.comfortFrom) pay(c, 'bank', s.cur, Math.min(BAL.comfortMax, round(t.amount * BAL.comfortRate)), 'comfort', t.tile);
        fire(c, s.cur, 'tollPaid', t.amount, t.tile);
      }
      if (owner >= 0) fire(c, owner, 'tollGot', t.amount, t.tile);
      s.players.forEach((q, i) => {
        if (!q.alive || q.co !== t.tile) return;
        emit(c, { e: 'augUse', seat: i, id: flagAug('coown'), tile: t.tile });
        pay(c, 'bank', i, round(t.amount * AUG.coRate), 'coown', t.tile);
      });
      const key = `${owner}:${t.tile}`;
      s.stats.income[key] = (s.stats.income[key] ?? 0) + t.amount;
      if (!s.stats.topToll || t.amount > s.stats.topToll.amount) {
        s.stats.topToll = { amount: t.amount, tile: t.tile, owner, payer: s.cur };
      }
      return false;
    }
    case 'askTakeover': {
      const owner = s.owner[t.tile];
      const why: NoticeCode | null =
        owner < 0 || owner === s.cur ? 'noTakeover'
          : BOARD[t.tile].kind !== 'city' ? 'transportNoTakeover'
            : s.lvl[t.tile] > fold(p, 'takeoverMax', BAL.takeoverMaxLevel, null) ? 'noTakeover'
              : s.players[owner].cap === t.tile ? 'capital'
                : takeoverCost(s, s.cur, t.tile) > p.cash ? 'takeoverCash' : null;
      if (!why) return true;
      s.stack.pop();
      notice(c, s.cur, why, t.tile);
      return false;
    }
    case 'keyDo': s.stack.pop(); doKey(c, t.card); return false;
    case 'askDiscard': {
      const q = s.players[t.seat];
      if (q.alive && q.cards.length > handLimit(q)) return true;
      s.stack.pop();
      return false;
    }
    case 'askCo': {
      const q = s.players[t.seat];
      if (q.alive && q.co === -2 && coTargets(s, t.seat).length) return true;
      s.stack.pop();
      return false;
    }
    case 'askCap': {
      const q = s.players[t.seat];
      if (q.alive && q.cap === -2 && capTargets(s, t.seat).length) return true;
      s.stack.pop();
      return false;
    }
    case 'askSwap': {
      const q = s.players[t.seat];
      if (q.alive && q.swap && canSwap(s, t.seat)) return true;
      s.stack.pop();
      return false;
    }
  }
}

function startRound(c: Ctx): void {
  const s = c.s;
  if (s.round > 0) {
    if (s.round >= maxRounds(s)) { finish(c); return; }
    s.stats.assets.push(s.players.map((p, i) => (p.alive ? assets(s, i) : 0)));
  }
  s.round++;
  s.players.forEach((p, i) => {
    if (!p.ghostUntil || s.round <= p.ghostUntil) return;
    p.ghostUntil = 0;
    clearLand(c, i);
    forget(p);
    emit(c, { e: 'ghostEnd', seat: i });
  });
  if (decided(s)) { finish(c); return; }
  s.cur = s.order.find((i) => s.players[i].alive)!;
  add(s, 'bank', -BAL.fundDrip);
  add(s, 'fund', BAL.fundDrip);
  for (const k of Object.keys(s.dark)) if (!isDark(s, +k)) delete s.dark[k];
  emit(c, { e: 'round', round: s.round, mode: s.mode });
  s.players.forEach((p, i) => { if (p.alive) fire(c, i, 'roundStart', s.round); });
  s.stack.push({ k: 'turn', seat: s.cur, extra: false });
  if (s.round % BAL.newsEvery !== 0) return;
  s.festival = -1;
  s.strike = -1;
  let editor = -1;
  s.players.forEach((p, i) => {
    if (!p.alive || !flag(p, 'editor')) return;
    if (editor < 0 || assets(s, i) < assets(s, editor)) editor = i;
  });
  const ids = shuffle(s, NEWS_IDS.slice());
  const cands = ids.slice(0, editor < 0 ? 1 : 2).map((id): NewsCand => ({ id, region: NEWS[id].regional ? newsRegion(s, id === 'quake') : -1 }));
  if (editor < 0) doNews(c, cands[0]);
  else s.stack.push({ k: 'askNews', seat: editor, cands });
}

/** 헛소식이 되지 않도록 주인(지진은 건물)이 있는 지역을 먼저 고른다. */
function newsRegion(s: GameState, needBuilding: boolean): number {
  const all = REGIONS.map((_, i) => i);
  const live = all.filter((r) => REGION_TILES[r].some((t) => working(s, t) && (!needBuilding || s.lvl[t] > 0)));
  return pick(s, live.length ? live : all);
}

function doNews(c: Ctx, n: NewsCand): void {
  const s = c.s;
  if (n.id === 'festival') s.festival = n.region;
  if (n.id === 'strike') s.strike = n.region;
  if (n.id === 'snow') s.snowRound = s.round;
  emit(c, { e: 'news', id: n.id, region: n.region });
  s.players.forEach((p, i) => { if (p.alive) fire(c, i, 'news', null); });
  if (n.id === 'quake') {
    const hit = REGION_TILES[n.region].filter((t) => working(s, t) && s.lvl[t] > 0);
    if (!hit.length) notice(c, -1, 'newsNoTarget');
    for (const t of hit) if (flag(s.players[s.owner[t]], 'sturdy')) emit(c, { e: 'augUse', seat: s.owner[t], id: flagAug('sturdy'), tile: t });
    else setLevel(c, s.owner[t], t, s.lvl[t] - 1, 'quake');
  }
  if (n.id === 'holiday') s.players.forEach((p, i) => { if (p.alive) pay(c, 'bank', i, BAL.holiday, 'holiday'); });
  if (n.id === 'aid') {
    let low = -1;
    s.players.forEach((p, i) => {
      if (!p.alive) return;
      const d = low < 0 ? -1 : assets(s, i) - assets(s, low) || p.cash - s.players[low].cash;
      if (d < 0) low = i;
    });
    pay(c, 'bank', low, BAL.aid, 'aid');
  }
}

// ───────────── 주사위와 이동 ─────────────

const isSingle = (s: GameState): boolean => s.players[s.cur].seized || s.snowRound === s.round;
export const diceCount = (s: GameState): number => (isSingle(s) ? 1 : fourthReady(s, s.players[s.cur]) ? 4 : 3);

export function matchOf(dice: readonly number[]): number {
  let m = 0;
  for (const d of dice) m = Math.max(m, dice.filter((x) => x === d).length);
  return m;
}

function rollDice(c: Ctx, th: Throw | undefined, again: boolean, n: number): number[] {
  const s = c.s;
  const dice = Array.from({ length: n }, () => 1 + int(s, 6));
  emit(c, { e: 'dice', seat: s.cur, dice, th: th ?? [0.5, 0, s.turns], again });
  return dice;
}

function stepDice(c: Ctx, t: T<'dice'>): boolean {
  const s = c.s;
  const p = s.players[s.cur];
  const match = t.single ? 1 : matchOf(t.dice);
  switch (t.phase) {
    case 0:
      if (rerollReady(s, p)) return true;
      break;
    case 1:
      if (t.dice.length > 3) return true;
      break;
    case 2:
      if (t.wasJailed) {
        if (match >= 2) freeFromJail(c, 'match');
        else if (++p.jailTries >= BAL.jailTries) freeFromJail(c, 'tries');
        else { settleDice(c, t, match, false); return false; }
      }
      break;
    case 3:
      if (flag(p, 'runway') && !t.single && match >= 2) return true;
      break;
    case 4:
      if (nudgeReady(s, p)) return true;
      break;
    default:
      settleDice(c, t, match, true);
      return false;
  }
  t.phase++;
  return false;
}

function freeFromJail(c: Ctx, how: 'match' | 'tries' | 'card'): void {
  const p = c.s.players[c.s.cur];
  p.jailed = false;
  p.jailTries = 0;
  emit(c, { e: 'free', seat: c.s.cur, how });
  if (how === 'match') pay(c, 'bank', c.s.cur, BAL.treasure, 'treasure', JAIL);
}

function settleDice(c: Ctx, t: T<'dice'>, match: number, moves: boolean): void {
  const s = c.s;
  const seat = s.cur;
  const sum = t.dice.reduce((a, b) => a + b, 0) + t.nudge;
  const steps = moves ? sum + (t.run ? AUG.runway : 0) : 0;
  s.stack.pop();
  emit(c, { e: 'diceDone', seat, dice: t.dice, sum, steps, match, moves });
  if (!t.single) pay(c, 'bank', seat, BAL.matchCash[match], 'match', s.players[seat].pos);
  fire(c, seat, 'dice', { sum, match, single: t.single });
  if (!moves) return;
  if (BAL.extraTurnMatch > 0 && match >= BAL.extraTurnMatch && !t.single && !t.wasJailed && !s.noExtra) {
    s.players[seat].extra = true;
    emit(c, { e: 'extra', seat, why: 'match' });
  }
  s.stack.push({ k: 'arrive' }, { k: 'move', steps, mode: 'walk' });
}

function doMove(c: Ctx, steps: number, mode: MoveMode): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  let from = p.pos;
  if (mode === 'tour') {
    emit(c, { e: 'move', seat, from, path: [from], mode });
    passStart(c, false);
    collectFund(c, seat);
    return;
  }
  if (mode === 'fly') {
    const to = (from + steps) % SIZE;
    p.pos = to;
    emit(c, { e: 'move', seat, from, path: [to], mode });
    // 날아서 내린 것은 정확히 도착한 것으로 치지 않는다 (정시 도착)
    if (from + steps >= SIZE) passStart(c, false);
    return;
  }
  const dir = mode === 'back' ? -1 : 1;
  let path: number[] = [];
  const flush = (): void => {
    if (path.length) emit(c, { e: 'move', seat, from, path, mode });
    from = p.pos;
    path = [];
  };
  for (let i = 1; i <= steps; i++) {
    p.pos = (p.pos + dir + SIZE) % SIZE;
    path.push(p.pos);
    if (p.pos === 0 && dir > 0) {
      flush();
      passStart(c, i === steps);
    }
    const d = s.dev[p.pos];
    if (d?.kind === 'barricade' && d.seat !== seat) {
      if (!flag(p, 'immune')) {
        flush();
        delete s.dev[p.pos];
        emit(c, { e: 'barricade', seat, owner: d.seat, tile: p.pos });
        victim(c, seat);
        return;
      }
      if (i < steps) notice(c, seat, 'barricadeImmune', p.pos);
    }
    const o = s.owner[p.pos];
    if (i < steps && o >= 0 && o !== seat && s.players[o].alive && BOARD[p.pos].kind === 'transport' && flag(s.players[o], 'tollgate')) {
      flush();
      fire(c, o, 'gate', null, p.pos);
    }
    if (i < steps && dir > 0 && flag(p, 'overtake')) {
      const passed = s.players.filter((q, k) => k !== seat && q.alive && q.pos === p.pos).length;
      if (passed) { flush(); fire(c, seat, 'overtake', passed, p.pos); }
    }
  }
  flush();
}

/** 정확히 칸을 정해 앞으로 이동 */
function flyTo(s: GameState, tile: number): void {
  const steps = (tile - s.players[s.cur].pos + SIZE) % SIZE || SIZE;
  s.stack.push({ k: 'arrive' }, { k: 'move', steps, mode: 'fly' });
}

// ───────────── 도착 ─────────────

function arrive(c: Ctx): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  const tile = p.pos;
  const d = s.dev[tile];
  if (d?.kind === 'mine' && d.seat !== seat) {
    if (flag(p, 'immune')) notice(c, seat, 'mineImmune', tile);
    else {
      const mult = fold(s.players[d.seat], 'mineMult', 1, null);
      const amount = Math.min(BAL.mineMax * mult, down(p.cash * BAL.mineRate * mult));
      delete s.dev[tile];
      emit(c, { e: 'mine', seat, owner: d.seat, tile, amount });
      pay(c, seat, d.seat, amount, 'mine', tile);
      victim(c, seat);
    }
  }
  if (CORNERS.includes(tile)) fire(c, seat, 'corner', null, tile);
  switch (BOARD[tile].kind) {
    case 'start': return;
    case 'city': case 'transport': arriveLand(c, tile); return;
    case 'key': {
      fire(c, seat, 'keyTile', null, tile);
      const cards = Array.from({ length: fold(p, 'keyDraw', 1, null) }, () => draw(s));
      s.stack.push(cards.length > 1 ? { k: 'askKey', cards } : { k: 'keyDo', card: cards[0] });
      return;
    }
    case 'trap': giveCard(c, seat); return;
    case 'lab': s.stack.push(augTask(seat, 'lab')); return;
    case 'tax': {
      if (flag(p, 'taxFree')) { notice(c, seat, 'taxFree', tile); return; }
      const v = Math.min(BAL.taxMax, round(p.cash * BAL.taxRate));
      if (v <= 0) notice(c, seat, 'noCash0', tile);
      pay(c, seat, 'bank', v, 'tax', tile);
      return;
    }
    case 'fee':
      if (flag(p, 'taxFree')) notice(c, seat, 'taxFree', tile);
      else s.stack.push({ k: 'debt', seat, to: 'fund', amount: BAL.fundFee, why: 'fee', tile });
      return;
    case 'fund': collectFund(c, seat); return;
    case 'jail': sendJail(c, seat); return;
    case 'space':
      p.space = true;
      if (p.extra) { p.extra = false; notice(c, seat, 'lostExtra', tile); }
      emit(c, { e: 'space', seat });
      return;
  }
}

/** 처음 온 지역이면 여권에 도장을 찍는다 */
function stamp(c: Ctx, seat: number, region: number): void {
  const p = c.s.players[seat];
  if (stamped(p, region)) return;
  p.stamps += STAMP[region];
  pay(c, 'bank', seat, fold(p, 'stampCash', BAL.stampCash, null), 'stamp', p.pos);
  if (stampCount(p) % BAL.stampSet === 0) pay(c, 'bank', seat, fold(p, 'stampCash', BAL.stampSetCash, null), 'stampSet', p.pos);
}

function arriveLand(c: Ctx, tile: number): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  const owner = s.owner[tile];
  if (BOARD[tile].kind === 'city') stamp(c, seat, BOARD[tile].region);
  else fire(c, seat, 'transportTile', null, tile);
  if (owner < 0) {
    if (landCost(p, tile) > p.cash) notice(c, seat, 'noCash', tile);
    else s.stack.push({ k: 'askBuy', tile });
    return;
  }
  if (owner === seat) {
    pay(c, 'bank', seat, visitCash(s, tile), 'visit', tile);
    if (BOARD[tile].kind !== 'city') return;
    const l = s.lvl[tile];
    if (l >= maxLevel(s, s.cur)) notice(c, seat, 'maxed', tile);
    else if (buildCost(p, tile, l, l + 1) > p.cash) notice(c, seat, 'noCash', tile);
    else s.stack.push({ k: 'askBuild', tile });
    return;
  }
  if (!s.players[owner].alive) { hauntedLand(c, seat, owner, tile); return; }
  fire(c, owner, 'stepped', null, tile);
  if (BOARD[tile].kind === 'city') s.stack.push({ k: 'askTakeover', tile });
  else if (flag(p, 'transit')) { notice(c, seat, 'transit', tile); return; }
  const amount = tollFor(s, seat, tile);
  const full = tollOf(s, tile);
  if (amount < full) for (const id of foldIds(p, 'tollOwed', full, owedCtx(s, seat))) emit(c, { e: 'augUse', seat, id, tile });
  s.stack.push({ k: 'askToll', tile, amount });
  // 이번 통행료를 정한 뒤에 소문이 퍼진다
  if (BOARD[tile].kind === 'city' && flag(s.players[owner], 'buzz') && (s.buzz[tile] ?? 0) < AUG.buzzMax) {
    s.buzz[tile] = (s.buzz[tile] ?? 0) + 1;
    emit(c, { e: 'augUse', seat: owner, id: flagAug('buzz'), tile });
  }
}

function payToll(c: Ctx, t: T<'askToll'>, how: 'pay' | 'pass' | 'proxy'): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  const owner = s.owner[t.tile];
  s.stack.pop();
  emit(c, { e: 'toll', seat, owner, tile: t.tile, amount: t.amount, how });
  if (how === 'pass') {
    const h = heldPass(p);
    if (h) useHeld(c, h);
    else p.passes--;
    return;
  }
  s.stack.push({ k: 'tollPaid', tile: t.tile, amount: t.amount, paid: how === 'pay' });
  if (how === 'proxy') {
    p.proxyAt = s.round + AUG.proxyEvery;
    pay(c, 'bank', owner, t.amount, 'proxy', t.tile);
  } else s.stack.push({ k: 'debt', seat, to: owner, amount: t.amount, why: 'toll', tile: t.tile });
}

function useHeld(c: Ctx, id: string): void {
  const p = c.s.players[c.s.cur];
  p.held.splice(p.held.indexOf(id), 1);
  c.s.used.push(id);
  emit(c, { e: 'held', seat: c.s.cur, card: id, used: true });
}

// ───────────── 열쇠 카드 ─────────────

function doKey(c: Ctx, id: string): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  const fx = KEY_BY_ID[id].fx;
  emit(c, { e: 'key', seat, card: id });
  if (fx.k === 'keepEscape' || fx.k === 'keepPass') {
    p.held.push(id);
    emit(c, { e: 'held', seat, card: id, used: false });
    return;
  }
  s.used.push(id);
  switch (fx.k) {
    case 'go': flyTo(s, fx.tile); return;
    case 'jail': sendJail(c, seat); return;
    case 'back': s.stack.push({ k: 'arrive' }, { k: 'move', steps: fx.steps, mode: 'back' }); return;
    case 'tour': s.stack.push({ k: 'move', steps: SIZE, mode: 'tour' }); return;
    case 'gain':
      pay(c, 'bank', seat, fx.amount, 'keyGain');
      fire(c, seat, 'keyGain', fx.amount);
      return;
    case 'perCity': {
      const v = Math.min(40, fx.amount * CITIES.filter((t) => s.owner[t] === seat).length);
      if (v <= 0) { notice(c, seat, 'noCity'); return; }
      pay(c, 'bank', seat, v, 'keyGain');
      fire(c, seat, 'keyGain', v);
      return;
    }
    case 'each': {
      let total = 0;
      for (let i = s.players.length - 1; i >= 0; i--) {
        if (i === seat || !s.players[i].alive) continue;
        total += fx.amount;
        s.stack.push({ k: 'debt', seat: i, to: seat, amount: fx.amount, why: 'keyGift', tile: -1 });
      }
      fire(c, seat, 'keyGain', total);
      return;
    }
    case 'fine': case 'perBuilding': {
      if (flag(p, 'taxFree')) { notice(c, seat, 'taxFree'); return; }
      let v = 0;
      if (fx.k === 'fine') v = fx.amount;
      else for (const t of CITIES) if (s.owner[t] === seat && s.lvl[t] > 0) v += fx.costs[Math.min(s.lvl[t], 3) - 1];
      if (v <= 0) { notice(c, seat, 'noBuilding'); return; }
      s.stack.push(fx.k === 'fine'
        ? { k: 'debt', seat, to: 'fund', amount: v, why: 'keyFine', tile: -1 }
        : { k: 'debt', seat, to: 'bank', amount: v, why: 'keyTax', tile: -1 });
      return;
    }
    case 'halfSale': {
      let best = -1;
      for (const t of CITIES) if (s.owner[t] === seat && (best < 0 || valueAt(t, s.lvl[t]) > valueAt(best, s.lvl[best]))) best = t;
      if (best < 0) { notice(c, seat, 'noCityToSell'); return; }
      const from = s.lvl[best];
      const gain = down(valueAt(best, from) * fold(p, 'sellRate', BAL.sellRate, null));
      s.lvl[best] = 0;
      setOwner(c, best, -1);
      add(s, 'bank', -gain);
      add(s, seat, gain);
      emit(c, { e: 'sell', seat, tile: best, from, to: -1, gain });
      return;
    }
  }
}

// ───────────── 방해 카드 ─────────────

function useCard(c: Ctx, card: DisruptId, tile: number, target: number): void {
  const s = c.s;
  const seat = s.cur;
  const p = s.players[seat];
  p.cards.splice(p.cards.indexOf(card), 1);
  s.cardsUsed++;
  const hit = tile >= 0 && DISRUPTS[card].aim !== 'tile' ? s.owner[tile] : target;
  if (card === 'mine' || card === 'barricade') s.dev[tile] = { kind: card, seat };
  if (card === 'blackout') s.dark[tile] = { until: s.round + BAL.blackoutRounds, seat };
  if (card === 'seize') s.players[hit].seized = true;
  emit(c, { e: 'card', seat, card, tile, target: hit });
  if (card === 'typhoon') setLevel(c, hit, tile, s.lvl[tile] - 1, 'typhoon');
  if (card === 'exile') sendJail(c, hit);
  if (card === 'pickpocket') pay(c, hit, seat, stealable(s.players[hit]), 'steal');
  fire(c, seat, 'cardUsed', null);
  if (hit >= 0) victim(c, hit);
}

// ───────────── 행동 처리 ─────────────

function act(c: Ctx, a: Action): void {
  const s = c.s;
  const t = s.stack[s.stack.length - 1];
  const p = s.players[s.cur];
  switch (a.t) {
    case 'compass': p.compass = 1; break;
    case 'roll':
      if (a.hold) p.hold = 1;
      s.stack.pop();
      s.stack.push({
        k: 'dice', phase: 0, dice: rollDice(c, a.th, false, diceCount(s)), single: isSingle(s), nudge: 0, run: false, wasJailed: p.jailed,
      });
      break;
    case 'escape':
      useHeld(c, heldEscape(p)!);
      freeFromJail(c, 'card');
      break;
    case 'teleport':
      s.stack.pop();
      p.teleportAt = s.round + AUG.teleportEvery;
      emit(c, { e: 'augUse', seat: s.cur, id: flagAug('teleport'), tile: a.tile });
      flyTo(s, a.tile);
      break;
    case 'go': s.stack.pop(); flyTo(s, a.tile); break;
    case 'card': useCard(c, a.card, a.tile ?? -1, a.seat ?? -1); break;
    case 'keep': (t as T<'dice'>).phase = 1; break;
    case 'reroll':
      p.rerollAt = s.round + AUG.rerollEvery;
      (t as T<'dice'>).dice = rollDice(c, a.th, true, (t as T<'dice'>).dice.length);
      break;
    case 'drop':
      (t as T<'dice'>).dice.splice(a.i, 1);
      p.fourthAt = s.round + AUG.fourthEvery;
      break;
    case 'runway': Object.assign(t, { run: a.on, phase: 4 }); break;
    case 'nudge':
      Object.assign(t, { nudge: a.d, phase: 5 });
      if (a.d !== 0) p.nudgeAt = s.round + AUG.nudgeEvery;
      break;
    case 'aug': {
      const k = t as T<'askAug'>;
      s.stack.pop();
      if (k.why !== 'copy') {
        // 둘 다 기다리면 한 번에 하나씩만 쓴다
        const q = s.players[k.seat];
        if (q.hold === 1) q.hold = 2;
        else if (q.compass === 1) q.compass = 2;
      }
      gainAug(c, k.seat, k.choices[a.i]);
      break;
    }
    case 'augReroll': {
      const k = t as T<'askAug'>;
      k.choices = rollChoices(s, k.seat, k.why, k.choices);
      k.rerolled = true;
      s.players[k.seat].redrawn = true;
      break;
    }
    case 'pass':
      if (t.k === 'askSwap') s.players[t.seat].swap = false;
      if (t.k === 'askAug') notice(c, t.seat, 'augPass');
      s.stack.pop();
      break;
    case 'buy': {
      const { tile } = t as T<'askBuy'>;
      s.stack.pop();
      const land = landCost(p, tile);
      const cost = buildCost(p, tile, 0, a.lvl);
      pay(c, s.cur, 'bank', land, 'buy', tile);
      emit(c, { e: 'buy', seat: s.cur, tile, cost: land });
      setOwner(c, tile, s.cur);
      if (a.lvl > 0) {
        pay(c, s.cur, 'bank', cost, 'build', tile);
        build(c, s.cur, tile, a.lvl);
      }
      fire(c, s.cur, 'bought', null, tile);
      fireOthers(c, s.cur, 'otherBought', tile);
      break;
    }
    case 'build': {
      const { tile } = t as T<'askBuild'>;
      s.stack.pop();
      pay(c, s.cur, 'bank', buildCost(p, tile, s.lvl[tile], a.lvl), 'build', tile);
      build(c, s.cur, tile, a.lvl);
      break;
    }
    case 'toll': payToll(c, t as T<'askToll'>, a.how); break;
    case 'sell': sellStep(c, (t as T<'debt'>).seat, a.tile); break;
    case 'fall': {
      const d = t as T<'debt'>;
      s.stack.pop();
      goBroke(c, d.seat, d.to);
      break;
    }
    case 'takeover': {
      const { tile } = t as T<'askTakeover'>;
      const owner = s.owner[tile];
      const cost = takeoverCost(s, s.cur, tile);
      s.stack.pop();
      pay(c, s.cur, owner, cost, 'takeover', tile);
      fire(c, owner, 'takenOver', cost, tile);
      setOwner(c, tile, s.cur);
      emit(c, { e: 'takeover', seat: s.cur, from: owner, tile, cost });
      break;
    }
    case 'key': {
      const { cards } = t as T<'askKey'>;
      s.stack.pop();
      cards.forEach((id, i) => { if (i !== a.i) s.used.push(id); });
      s.stack.push({ k: 'keyDo', card: cards[a.i] });
      break;
    }
    case 'discard': {
      const { seat } = t as T<'askDiscard'>;
      const q = s.players[seat];
      q.cards.splice(q.cards.indexOf(a.card), 1);
      emit(c, { e: 'cardDrop', seat, card: a.card });
      break;
    }
    case 'news': {
      const { cands } = t as T<'askNews'>;
      s.stack.pop();
      doNews(c, cands[a.i]);
      break;
    }
    case 'co': {
      const { seat } = t as T<'askCo'>;
      s.stack.pop();
      s.players[seat].co = a.tile;
      emit(c, { e: 'co', seat, tile: a.tile, end: false });
      break;
    }
    case 'cap': {
      const { seat } = t as T<'askCap'>;
      s.stack.pop();
      s.players[seat].cap = a.tile;
      emit(c, { e: 'cap', seat, tile: a.tile, end: false });
      break;
    }
    case 'swap': {
      const { seat } = t as T<'askSwap'>;
      const from = s.owner[a.take];
      s.stack.pop();
      s.players[seat].swap = false;
      setOwner(c, a.give, from);
      setOwner(c, a.take, seat);
      emit(c, { e: 'swap', seat, from, give: a.give, tile: a.take });
      break;
    }
  }
  run(c);
}
