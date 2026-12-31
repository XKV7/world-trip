/** 보통 AI. 난수와 상태만 보고 합법 행동 하나를 고른다. 어려움 AI의 모의 실행에도 쓰이므로 빨라야 한다. */
import type { AugId } from '../data/augments';
import { AUG, BAL } from '../data/balance';
import { BOARD, CITIES, REGION_TILES, SIZE } from '../data/board';
import type { DisruptId } from '../data/disrupts';
import { KEY_BY_ID } from '../data/keys';
import {
  assets, buildCost, buildTop, capTargets, cheapest, coTargets, handLimit, heldEscape, landCost, maxLevel, passCount, proxyReady, stamped, takeoverCost,
  swapTargets, teleportReady, tollFor, tollOf, valueAt, visitCash, owned,
} from '../engine/calc';
import { actor, cardTargets, matchOf, pending } from '../engine/engine';
import { flag, fold, heldInRegion } from '../engine/hooks';
import type { Action, GameState } from '../engine/types';

export type Rand = () => number;
const RESERVE = 35;

/**
 * 증강의 세기. 쥐여 줬을 때 승률이 오른 폭(%p)에 5를 더한 값이다. docs/BALANCE.md의 등급 재심사 측정값이고,
 * 철옹성만은 사람이 해 본 느낌을 따라 올렸다 (AI끼리는 인수를 덜 해서 낮게 나온다).
 */
const POWER: Record<AugId, number> = {
  timelord: 33, teleport: 25, conquest: 24, runway: 21, nudge: 20, reroll: 20, charter: 20, fourth: 19, ceiling: 19, proxy: 17,
  bonusfloor: 13, globe: 13, landlord: 11, museum: 11, immune: 10, earlymono: 10, copycat: 10, fortress: 10, freeland: 9, phoenix: 9,
  ribbon: 8, revenge: 8, materials: 8, courier: 8, jury: 7, autobuild: 7, worldbank: 7, insurance: 7, skyline: 6, tip: 6, suburb: 6,
  agency: 6, freepass: 6, stampfan: 6, doublecheck: 6, alley: 6, punctual: 6, district: 5, salary: 5, hub: 5, hunter: 5, investor: 5,
  souvenir: 5, longhaul: 5, nonstop: 5, swap: 5, revive: 5, regular: 4, housewarming: 4, capital: 4, underdog: 4, smuggler: 4,
  shorthaul: 4, subscriber: 4, lucky: 4, greeter: 4, coupon: 4, emergency: 4, corner: 4, attraction: 4, sturdy: 4, savings: 4,
  grouptour: 4, megacity: 4, scratch: 3, used: 3, editor: 3, empire: 3, negotiator: 3, escape: 3, raiser: 3, vip: 3, buzz: 3, plusone: 3,
  taxfree: 3, coown: 3, island: 3, tycoon: 3, saboteur: 3, premium: 3, transit: 3, tollgate: 2, villa: 2, miner: 2, meal: 2, landmark: 2,
  chain: 2,
  flyer: 7, pension: 7, overtake: 7, oldtown: 5, nightmarket: 5, even: 5, mileage: 4, research: 4, buildgrant: 4, parking: 4, dividend: 4, collector: 4,
  oddluck: 5, stroll: 5, dawnmarket: 5, broker: 5, association: 5, royalty: 5, hotelier: 5, towersale: 5, hotelsale: 5, estate: 5,
  luxury: 4, landrent: 4, allowance: 4, regionrep: 4, cottage: 4, rescue: 4,
};

/** 이 칸에 도착했을 때의 대략적인 이득(만) */
export function landingValue(s: GameState, seat: number, tile: number): number {
  const p = s.players[seat];
  const t = BOARD[tile];
  let v = 0;
  const d = s.dev[tile];
  if (d?.kind === 'mine' && d.seat !== seat && !flag(p, 'immune')) v -= Math.min(BAL.mineMax, p.cash * BAL.mineRate);
  switch (t.kind) {
    case 'start': return v + BAL.salary;
    case 'fund': return v + s.fund;
    case 'jail': return v - (flag(p, 'noJail') ? 0 : 12);
    case 'space': return v + 12;
    case 'lab': return v + 28;
    case 'tax': return v - (flag(p, 'taxFree') ? 0 : Math.min(BAL.taxMax, p.cash * BAL.taxRate));
    case 'fee': return v - (flag(p, 'taxFree') ? 0 : BAL.fundFee);
    case 'key': return v + 4;
    case 'trap': return v + 8;
    default: {
      const o = s.owner[tile];
      if (t.region >= 0 && !stamped(p, t.region)) v += BAL.stampCash;
      // 기사회생을 기다리는 사람을 도와주지 않는다
      if (o >= 0 && !s.players[o].alive) return v - 20 * (1 + s.players[o].ghostHits);
      if (o >= 0 && o !== seat) {
        const toll = tollFor(s, seat, tile);
        return v - (toll > p.cash ? toll * 1.5 : toll);
      }
      if (o === seat) v += visitCash(s, tile);
      if (t.kind === 'transport') return v + (o < 0 && p.cash >= t.price ? 14 : 0);
      if (o < 0) {
        const cost = landCost(p, tile);
        if (cost > p.cash) return v;
        const held = heldInRegion(s, t.region, seat);
        return v + t.price * (p.cash >= cost + t.price ? 0.8 : 0.4) + held * 12;
      }
      const l = s.lvl[tile];
      if (l >= maxLevel(s, seat) || buildCost(p, tile, l, l + 1) > p.cash) return v;
      return v + t.price * (BAL.toll[l + 1] - BAL.toll[l]) * 0.35;
    }
  }
}

const stepsValue = (s: GameState, steps: number): number => {
  const pos = s.players[s.cur].pos;
  return landingValue(s, s.cur, (pos + steps) % SIZE) + (pos + steps >= SIZE ? 5 : 0);
};

function bestTile(s: GameState): { tile: number; v: number } {
  const p = s.players[s.cur];
  let tile = -1;
  let v = -Infinity;
  for (let i = 0; i < SIZE; i++) {
    if (i === p.pos) continue;
    const x = landingValue(s, s.cur, i) + (i < p.pos ? BAL.salary + 20 : 0);
    if (x > v) { v = x; tile = i; }
  }
  return { tile, v };
}

/** 앞으로 걸어올 거리 */
const ahead = (from: number, to: number): number => (to - from + SIZE) % SIZE;

function strongestFoe(s: GameState, ok: (i: number) => boolean): number {
  let best = -1;
  let v = -1;
  s.players.forEach((q, i) => {
    if (i === s.cur || !q.alive || !ok(i)) return;
    const a = assets(s, i);
    if (a > v) { v = a; best = i; }
  });
  return best;
}

function chooseCard(s: GameState, rnd: Rand): Action | null {
  const me = s.cur;
  const p = s.players[me];
  const full = p.cards.length >= handLimit(p);
  const tried = new Set<DisruptId>();
  for (const card of p.cards) {
    if (tried.has(card)) continue;
    tried.add(card);
    if (card === 'mine' || card === 'barricade') {
      // 내 비싼 도시 앞에 세우거나, 앞선 상대가 밟기 쉬운 곳에 둔다
      let best = -1;
      let v = 0;
      for (let i = 0; i < s.players.length; i++) {
        const q = s.players[i];
        if (i === me || !q.alive || q.jailed || flag(q, 'immune')) continue;
        for (let k = 4; k <= 15; k++) {
          const tile = (q.pos + k) % SIZE;
          if (tile === 0 || s.dev[tile]) continue;
          const odds = 6 - Math.abs(10.5 - k);
          const x = card === 'mine' ? odds * 5 + rnd() * 8 : s.owner[tile] === me ? tollOf(s, tile) * 0.6 : 0;
          if (x > v) { v = x; best = tile; }
        }
      }
      if (best >= 0 && (v > 24 || full)) return { t: 'card', card, tile: best };
      continue;
    }
    if (card === 'typhoon' || card === 'blackout') {
      let best = -1;
      let v = 0;
      for (const a of cardTargets(s, card)) {
        if (a.t !== 'card' || a.tile === undefined) continue;
        const k = ahead(p.pos, a.tile);
        const near = k >= 3 && k <= 18;
        const toll = tollOf(s, a.tile);
        const x = card === 'typhoon' ? toll * (near ? 1.5 : 1) : near ? toll : toll * 0.3;
        if (x > v) { v = x; best = a.tile; }
      }
      if (best >= 0 && (v > 40 || full)) return { t: 'card', card, tile: best };
      continue;
    }
    const seat = strongestFoe(s, (i) => {
      const q = s.players[i];
      if (flag(q, 'immune')) return false;
      if (card === 'seize') return !q.seized && !q.jailed;
      if (card === 'exile') return !q.jailed && s.round <= 40 && !flag(q, 'noJail');
      return q.cash >= 100 || (full && q.cash >= 20);
    });
    if (seat >= 0) return { t: 'card', card, seat };
  }
  return null;
}

/** 현금을 남기면서 지을 수 있는 가장 높은 단계 */
function bestLevel(s: GameState, tile: number, from: number, land: number, reserve: number): number {
  const p = s.players[s.cur];
  let l = from;
  // 덤으로 한 단계가 더 올라가면 마지막 단계는 돈을 내지 않는다
  const most = buildTop(s, s.cur, from);
  const top = most - (flag(p, 'bonusFloor') && from < most - 1 ? 1 : 0);
  while (l < top && p.cash - land - buildCost(p, tile, from, l + 1) >= reserve) l++;
  return l;
}

export function decide(s: GameState, rnd: Rand, randomAug = false): Action {
  const t = pending(s)!;
  const seat = actor(s);
  const p = s.players[seat];
  switch (t.k) {
    case 'askTurn': {
      if (p.cards.length && s.cardsUsed < fold(p, 'cardsPerTurn', 1, null)) {
        const c = chooseCard(s, rnd);
        if (c) return c;
      }
      if (p.jailed && heldEscape(p) && s.round <= 40) return { t: 'escape' };
      if (teleportReady(s, seat)) {
        const b = bestTile(s);
        if (b.v > 35) return { t: 'teleport', tile: b.tile };
      }
      return { t: 'roll' };
    }
    case 'askSpace': return { t: 'go', tile: bestTile(s).tile };
    case 'dice': {
      const sum = t.dice.reduce((a, b) => a + b, 0);
      const m = matchOf(t.dice);
      if (t.phase === 0) {
        if (t.wasJailed) return { t: m >= 2 || t.single ? 'keep' : 'reroll' };
        return { t: stepsValue(s, sum) + (m >= 2 && !t.single ? 20 : 0) < 0 ? 'reroll' : 'keep' };
      }
      if (t.phase === 1) {
        let best = 0;
        let v = -Infinity;
        for (let i = 0; i < 4; i++) {
          const rest = t.dice.filter((_, j) => j !== i);
          const x = stepsValue(s, sum - t.dice[i]) + (matchOf(rest) >= 2 ? 20 : 0);
          if (x > v) { v = x; best = i; }
        }
        return { t: 'drop', i: best };
      }
      if (t.phase === 3) return { t: 'runway', on: stepsValue(s, sum + AUG.runway) > stepsValue(s, sum) };
      const base = sum + (t.run ? AUG.runway : 0);
      let d = 0;
      let v = stepsValue(s, base);
      for (const x of [-1, 1]) {
        if (sum + x < 1) continue;
        const y = stepsValue(s, base + x);
        if (y > v) { v = y; d = x; }
      }
      return { t: 'nudge', d };
    }
    case 'askAug': {
      if (randomAug) return { t: 'aug', i: Math.floor(rnd() * t.choices.length) };
      let best = 0;
      let v = -1;
      t.choices.forEach((id, i) => {
        const x = POWER[id] + rnd();
        if (x > v) { v = x; best = i; }
      });
      return { t: 'aug', i: best };
    }
    case 'askBuy': {
      const land = landCost(p, t.tile);
      const b = BOARD[t.tile];
      if (b.kind === 'transport') return p.cash - land >= RESERVE ? { t: 'buy', lvl: 0 } : { t: 'pass' };
      // 독점을 완성하거나 막는 땅이면 현금을 덜 남긴다
      let key = heldInRegion(s, b.region, seat) >= 1;
      for (const x of REGION_TILES[b.region]) {
        const o = s.owner[x];
        if (o >= 0 && o !== seat && heldInRegion(s, b.region, o) >= 2) key = true;
      }
      const reserve = key ? 10 : RESERVE;
      if (p.cash - land < reserve) return { t: 'pass' };
      return { t: 'buy', lvl: bestLevel(s, t.tile, 0, land, RESERVE) };
    }
    case 'askBuild': {
      const l = bestLevel(s, t.tile, s.lvl[t.tile], 0, RESERVE);
      return l > s.lvl[t.tile] ? { t: 'build', lvl: l } : { t: 'pass' };
    }
    case 'askToll': {
      if (proxyReady(s, seat) && (t.amount >= 40 || t.amount > p.cash)) return { t: 'toll', how: 'proxy' };
      if (passCount(p) > 0 && (t.amount >= 50 || t.amount > p.cash)) return { t: 'toll', how: 'pass' };
      return { t: 'toll', how: 'pay' };
    }
    case 'debt': {
      // 기한 안에 넉넉히 밟힐 만큼 땅과 상대가 많으면 팔지 않고 되살아나기를 노린다
      const foes = s.players.filter((q, i) => i !== seat && q.alive).length;
      if (flag(p, 'phoenix') && foes * AUG.ghostRounds * owned(s, seat).length / SIZE >= AUG.ghostHits * 1.5) return { t: 'fall' };
      return { t: 'sell', tile: cheapest(s, seat) };
    }
    case 'askTakeover': {
      const cost = takeoverCost(s, seat, t.tile);
      const r = BOARD[t.tile].region;
      const mine = heldInRegion(s, r, seat);
      const foe = heldInRegion(s, r, s.owner[t.tile]);
      const left = p.cash - cost;
      // 헐값에 살 수 있으면 돈이 남는 대로 사들인다
      if (flag(p, 'conquest') && left >= RESERVE) return { t: 'takeover' };
      if ((mine === 2 || foe === 3) && left >= 15) return { t: 'takeover' };
      if ((mine === 1 || foe === 2) && left >= 80) return { t: 'takeover' };
      return { t: 'pass' };
    }
    case 'askKey': {
      const score = (id: string): number => {
        const k = KEY_BY_ID[id];
        if (k.fx.k === 'go') return landingValue(s, seat, k.fx.tile) + (k.fx.tile < p.pos ? BAL.salary + 20 : 0);
        if (k.fx.k === 'tour') return 60;
        if (k.fx.k === 'gain') return k.fx.amount;
        if (k.fx.k === 'perCity') return Math.min(40, k.fx.amount * citiesOwned(s, seat));
        if (k.fx.k === 'each') return k.fx.amount * (s.players.length - 1);
        return { 이동: 0, 받기: 0, 보관: 25, 내기: -15 }[k.group];
      };
      let best = 0;
      t.cards.forEach((id, i) => { if (score(id) > score(t.cards[best])) best = i; });
      return { t: 'key', i: best };
    }
    case 'askDiscard': {
      const worth: Record<DisruptId, number> = { exile: 1, barricade: 2, blackout: 3, mine: 4, seize: 5, pickpocket: 6, typhoon: 7 };
      const card = p.cards.slice().sort((a, b) => worth[a] - worth[b])[0];
      return { t: 'discard', card };
    }
    case 'askNews': {
      const score = (i: number): number => {
        const c = t.cands[i];
        if (c.id === 'aid') return assets(s, seat) <= Math.min(...s.players.map((q, k) => (q.alive ? assets(s, k) : Infinity))) ? 50 : -10;
        if (c.region < 0) return 0;
        let v = 0;
        for (const x of REGION_TILES[c.region]) {
          if (s.owner[x] < 0) continue;
          const w = valueAt(x, s.lvl[x]) * (s.owner[x] === seat ? 1 : -0.5);
          v += c.id === 'festival' ? w : -w;
        }
        return v;
      };
      return { t: 'news', i: score(1) > score(0) ? 1 : 0 };
    }
    case 'askCo': {
      let best = -1;
      let v = -1;
      for (const x of coTargets(s, seat)) {
        const y = tollOf(s, x);
        if (y > v) { v = y; best = x; }
      }
      return { t: 'co', tile: best };
    }
    case 'askCap': {
      let best = -1;
      let v = -1;
      for (const x of capTargets(s, seat)) {
        const y = tollOf(s, x, seat, Math.max(s.lvl[x], 2)) + tollOf(s, x);
        if (y > v) { v = y; best = x; }
      }
      return { t: 'cap', tile: best };
    }
    case 'askSwap': return bestSwaps(s, seat, 1)[0] ?? { t: 'pass' };
    default: throw new Error('선택할 것이 없다: ' + t.k);
  }
}

/** 이득이 되는 맞교환을 좋은 순서로 */
export function bestSwaps(s: GameState, seat: number, n: number): Action[] {
  const { give, take } = swapTargets(s, seat);
  const worth = (t: number, own: number): number => {
    const r = BOARD[t].region;
    return valueAt(t, s.lvl[t]) + tollOf(s, t, own) * 0.5 + (heldInRegion(s, r, own, t) - 1) * 30;
  };
  const cheap = give.map((t) => ({ t, v: worth(t, seat) })).sort((a, b) => a.v - b.v).slice(0, 3);
  const dear = take.map((t) => ({ t, v: worth(t, seat) + worth(t, s.owner[t]) * 0.3 })).sort((a, b) => b.v - a.v).slice(0, 5);
  return cheap.flatMap((g) => dear.map((x) => ({ a: { t: 'swap', give: g.t, take: x.t } as Action, v: x.v - g.v })))
    .filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.a);
}

export const citiesOwned = (s: GameState, seat: number): number => CITIES.filter((t) => s.owner[t] === seat).length;
