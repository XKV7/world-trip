/**
 * 증강 효과가 끼어드는 지점. 규칙 코드는 증강 이름을 모르고 여기 정의된 지점만 부른다.
 * 숫자를 바꾸는 지점은 fold(), 켜짐/꺼짐은 flag(), 돈을 주는 지점은 engine의 fire()로 부른다.
 */
import type { AugId } from '../data/augments';
import { AUG } from '../data/balance';
import { BOARD, REGION_TILES } from '../data/board';
import type { GameState, MoneyWhy, Player } from './types';

/** 유일한 반올림 */
export const round = (x: number): number => Math.floor(x + 0.5);

export interface TollCtx { s: GameState; tile: number; owner: number; monopoly: boolean; held: number; lvl: number }

interface NumHooks {
  /** 월급. ctx = 정확히 도착했는가 */
  salary: boolean;
  /** ctx = 원래 땅값 */
  landCost: number;
  buildCost: null;
  cityToll: TollCtx;
  transportToll: null;
  sellRate: null;
  takeoverRate: null;
  /** 내 도시를 상대가 인수할 때 비용에 곱하는 값 */
  defenseMult: null;
  fundGain: null;
  hand: null;
  cardsPerTurn: null;
  keyDraw: null;
  passChoices: null;
  monopolyNeed: null;
  maxLevel: null;
  mineMult: null;
}
export type NumHook = keyof NumHooks;

const NUM: { [H in NumHook]: readonly (readonly [AugId, (v: number, ctx: NumHooks[H]) => number])[] } = {
  salary: [
    ['salary', (v) => v + AUG.salaryPlus],
    ['punctual', (v, exact) => (exact ? v * AUG.exactMult : v)],
    ['timelord', (v) => v * AUG.timeSalary],
  ],
  landCost: [
    ['regular', (v) => v * AUG.landOff],
    ['freeland', (v, price) => (price <= AUG.freeLandMax ? 0 : v)],
  ],
  buildCost: [['materials', (v) => v * AUG.buildOff]],
  cityToll: [
    ['landlord', (v) => v * AUG.landlord],
    ['alley', (v, c) => (BOARD[c.tile].price <= AUG.alleyMax ? v * AUG.alleyMult : v)],
    ['district', (v, c) => (!c.monopoly && c.held === 2 ? v * AUG.districtMult : v)],
    ['villa', (v, c) => (c.lvl === 1 ? v * AUG.villaMult : v)],
    ['buzz', (v, c) => v * (1 + AUG.buzzStep * Math.min(AUG.buzzMax, c.s.buzz[c.tile] ?? 0))],
    ['capital', (v, c) => (c.s.players[c.owner].cap === c.tile ? v * AUG.capitalMult : v)],
    ['globe', (v, c) => (regionsHeld(c.s, c.owner) >= AUG.globeRegions ? v * AUG.globeMult : v)],
  ],
  transportToll: [['tycoon', (v) => v * AUG.transportMult]],
  sellRate: [['used', () => AUG.usedRate]],
  takeoverRate: [['negotiator', () => AUG.negotiator]],
  defenseMult: [['fortress', () => AUG.fortressMult]],
  fundGain: [['raiser', (v) => v * AUG.raiser]],
  hand: [['smuggler', (v) => v + AUG.smugglerHand]],
  cardsPerTurn: [['chain', () => AUG.chainCards]],
  keyDraw: [['doublecheck', () => AUG.doubleKeys]],
  passChoices: [['jury', () => AUG.juryChoices]],
  monopolyNeed: [['earlymono', () => 2]],
  maxLevel: [['landmark', () => 4]],
  mineMult: [['miner', (v) => v * AUG.mineMult]],
};

export function fold<H extends NumHook>(p: Player, hook: H, value: number, ctx: NumHooks[H]): number {
  const augs = p.augs;
  if (augs.length === 0) return value;
  const list = NUM[hook];
  let v = value;
  for (let i = 0; i < list.length; i++) if (augs.includes(list[i][0])) v = list[i][1](v, ctx);
  return v;
}

/** 켜짐/꺼짐만 있는 효과 */
const FLAGS = {
  noJail: 'escape',
  taxFree: 'taxfree',
  immune: 'immune',
  reroll: 'reroll',
  nudge: 'nudge',
  runway: 'runway',
  fourth: 'fourth',
  nonstop: 'nonstop',
  teleport: 'teleport',
  proxy: 'proxy',
  editor: 'editor',
  revive: 'revive',
  autobuild: 'autobuild',
  coown: 'coown',
  transit: 'transit',
  plusone: 'plusone',
  buzz: 'buzz',
  underdog: 'underdog',
  tollgate: 'tollgate',
  swap: 'swap',
  capital: 'capital',
  copycat: 'copycat',
  vip: 'vip',
  twice: 'timelord',
} as const satisfies Record<string, AugId>;
export type Flag = keyof typeof FLAGS;
export const flag = (p: Player, f: Flag): boolean => p.augs.includes(FLAGS[f]);
export const flagAug = (f: Flag): AugId => FLAGS[f];

/** 은행이 돈을 주는 효과 */
interface CashHooks {
  gain: null;
  /** ctx = 내 도시가 있는 지역 수 */
  passStart: number;
  /** 갇힌 채 턴 시작 */
  jailTurn: null;
  news: null;
  cardUsed: null;
  /** 상대가 내 교통 칸을 지나감 */
  gate: null;
  /** 주사위 확정 */
  dice: { sum: number; match: number; single: boolean };
  /** 열쇠 카드로 받은 돈 */
  keyGain: number;
  /** 상대가 내 칸을 밟음 */
  stepped: null;
  /** 통행료를 냄 */
  tollPaid: number;
  victim: null;
  takenOver: number;
}
export type CashHook = keyof CashHooks;
export type CashHooksCtx<H extends CashHook> = CashHooks[H];
type CashRow<C> = readonly [AugId, MoneyWhy, (p: Player, ctx: C) => number];

const CASH: { [H in CashHook]: readonly CashRow<CashHooks[H]>[] } = {
  gain: [['emergency', 'emergency', () => AUG.emergency]],
  passStart: [
    ['investor', 'interest', (p) => Math.min(AUG.interestMax, round(p.cash * AUG.interest))],
    ['agency', 'agency', (_, n) => n * AUG.agencyCash],
  ],
  jailTurn: [['island', 'island', () => AUG.islandCash]],
  news: [['subscriber', 'subscriber', () => AUG.newsCash]],
  cardUsed: [['saboteur', 'saboteur', () => AUG.cardCash]],
  gate: [['tollgate', 'tollgate', () => AUG.gateCash]],
  dice: [
    ['hunter', 'hunter', (_, c) => (!c.single && c.match >= 2 ? AUG.doubleHunter : 0)],
    ['longhaul', 'longhaul', (_, c) => (c.sum >= AUG.longMin ? AUG.longCash : 0)],
    ['shorthaul', 'shorthaul', (_, c) => (!c.single && c.sum <= AUG.shortMax ? AUG.shortCash : 0)],
  ],
  keyGain: [['meal', 'meal', (_, v) => round(v * AUG.mealBonus)]],
  stepped: [['attraction', 'attraction', () => AUG.attraction]],
  tollPaid: [['insurance', 'insurance', (_, v) => round(v * AUG.insurance)]],
  victim: [['revenge', 'revenge', () => AUG.revengeCash]],
  takenOver: [['premium', 'premium', (_, v) => round(v * AUG.premium)]],
};

export function cashHook<H extends CashHook>(
  p: Player, hook: H, ctx: CashHooks[H], give: (amount: number, why: MoneyWhy, id: AugId) => void,
): void {
  if (p.augs.length === 0) return;
  for (const [id, why, f] of CASH[hook]) {
    if (!p.augs.includes(id)) continue;
    const v = f(p, ctx);
    if (v > 0) give(v, why, id);
  }
}

/** 방해 카드를 주는 효과 */
export const cardsOnGain = (id: AugId): number => (id === 'smuggler' ? AUG.smugglerCards : 0);
export const cardsOnVictim = (p: Player): number => (p.augs.includes('revenge') ? 1 : 0);
export const passesOnGain = (id: AugId): number => (id === 'freepass' ? AUG.freePasses : 0);

/** 시작 때는 아무도 땅이 없어 쓸 수 없는 증강 */
export const NOT_AT_START: ReadonlySet<AugId> = new Set<AugId>(['swap']);
/** 누구나 랜드마크를 짓게 된 뒤에는 쓸모없는 증강 */
export const BEFORE_LANDMARK: ReadonlySet<AugId> = new Set<AugId>(['landmark']);

/** 도시를 가진 지역 수 */
export function regionsHeld(s: GameState, seat: number): number {
  let n = 0;
  for (const r of REGION_TILES) for (const t of r) if (s.owner[t] === seat) { n++; break; }
  return n;
}
/** 지역에서 가진 도시 수 */
export function heldInRegion(s: GameState, region: number, seat: number, assume = -1): number {
  let n = 0;
  for (const t of REGION_TILES[region]) if (s.owner[t] === seat || t === assume) n++;
  return n;
}
