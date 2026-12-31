/**
 * 증강 효과가 끼어드는 지점. 규칙 코드는 증강 이름을 모르고 여기 정의된 지점만 부른다.
 * 숫자를 바꾸는 지점은 fold(), 켜짐/꺼짐은 flag(), 돈을 주는 지점은 engine의 fire()로 부른다.
 */
import type { AugId } from '../data/augments';
import { AUG } from '../data/balance';
import { BOARD, REGION_TILES, TRANSPORTS } from '../data/board';
import type { GameState, MoneyWhy, Player } from './types';

/** 유일한 반올림 */
export const round = (x: number): number => Math.floor(x + 0.5);
/** 요금 상한제: 한 번에 내는 통행료의 상한 */
export const tollCap = (inflation: number): number => round(AUG.tollCap * inflation);

export interface TollCtx { s: GameState; tile: number; owner: number; monopoly: boolean; held: number; lvl: number }

interface NumHooks {
  /** 월급. ctx = 정확히 도착했는가 */
  salary: boolean;
  /** ctx = 원래 땅값 */
  landCost: number;
  /** 올라갈 단계 */
  buildCost: number;
  cityToll: TollCtx;
  /** 4개를 다 가졌을 때의 통행료 */
  transportToll: number;
  /** 이 사람이 낼 통행료 */
  tollOwed: { last: () => boolean; inflation: number };
  /** 여권 도장, 관광 수입, 호텔 개장 축하금 */
  stampCash: null;
  visitCash: null;
  openCash: null;
  sellRate: null;
  takeoverRate: null;
  /** 인수할 수 있는 가장 높은 단계 */
  takeoverMax: null;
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
    ['estate', (v, price) => (price >= AUG.estateMin ? v * AUG.estateOff : v)],
    ['freeland', (v, price) => (price <= AUG.freeLandMax ? 0 : v)],
  ],
  buildCost: [
    ['materials', (v) => v * AUG.buildOff],
    ['suburb', (v, lvl) => (lvl === 1 ? 0 : v)],
    ['towersale', (v, lvl) => (lvl === 2 ? v * AUG.towerOff : v)],
    ['hotelsale', (v, lvl) => (lvl === 3 ? v * AUG.hotelOff : v)],
  ],
  cityToll: [
    ['landlord', (v) => v * AUG.landlord],
    ['alley', (v, c) => (BOARD[c.tile].price <= AUG.alleyMax ? v * AUG.alleyMult : v)],
    ['district', (v, c) => (!c.monopoly && c.held === 2 ? v * AUG.districtMult : v)],
    ['villa', (v, c) => (c.lvl === 1 ? v * AUG.villaMult : v)],
    ['buzz', (v, c) => v * (1 + AUG.buzzStep * Math.min(AUG.buzzMax, c.s.buzz[c.tile] ?? 0))],
    ['capital', (v, c) => (c.s.players[c.owner].cap === c.tile ? v * AUG.capitalMult : v)],
    ['oldtown', (v, c) => (c.lvl === 1 || c.lvl === 2 ? v * AUG.oldtownMult : v)],
    ['nightmarket', (v, c) => (c.s.round % 2 ? v * (1 + AUG.nightStep) : v)],
    ['dawnmarket', (v, c) => (c.s.round % 2 ? v : v * (1 + AUG.dawnStep))],
    ['luxury', (v, c) => (BOARD[c.tile].price >= AUG.luxuryMin ? v * AUG.luxuryMult : v)],
    ['landrent', (v, c) => (c.lvl === 0 ? v * AUG.landrentMult : v)],
    ['skyline', (v, c) => (c.lvl >= 3 ? v * AUG.skylineMult : v)],
    ['hub', (v, c) => v * (1 + AUG.hubStep * TRANSPORTS.filter((t) => c.s.owner[t] === c.owner).length)],
    ['megacity', (v, c) => (c.monopoly ? v * AUG.megaMult : v)],
    ['museum', (v, c) => v * (1 + AUG.museumStep * c.s.players[c.owner].augs.length)],
    ['globe', (v, c) => (regionsHeld(c.s, c.owner) >= AUG.globeRegions ? v * AUG.globeMult : v)],
  ],
  tollOwed: [
    ['underdog', (v, c) => (c.last() ? round(v * (1 - AUG.underdogOff)) : v)],
    ['coupon', (v) => Math.max(1, v - AUG.couponOff)],
    ['ceiling', (v, c) => Math.min(v, tollCap(c.inflation))],
  ],
  stampCash: [['stampfan', (v) => v * AUG.stampMult]],
  visitCash: [['grouptour', (v) => v * AUG.visitMult]],
  openCash: [['ribbon', (v) => v * AUG.openMult]],
  transportToll: [['empire', (_, all) => all], ['tycoon', (v) => v * AUG.transportMult]],
  sellRate: [['used', () => AUG.usedRate]],
  takeoverRate: [['negotiator', () => AUG.negotiator], ['conquest', () => AUG.conquest]],
  takeoverMax: [['conquest', () => 4]],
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

/** 값을 실제로 바꾼 증강들. 화면에 무엇이 통했는지 알릴 때 쓴다 */
export const foldIds = <H extends NumHook>(p: Player, hook: H, value: number, ctx: NumHooks[H]): AugId[] => {
  let v = value;
  return NUM[hook].flatMap(([id, f]) => {
    if (!p.augs.includes(id)) return [];
    const before = v;
    v = f(v, ctx);
    return v === before ? [] : [id];
  });
};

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
  phoenix: 'phoenix',
  conquest: 'conquest',
  autobuild: 'autobuild',
  coown: 'coown',
  transit: 'transit',
  plusone: 'plusone',
  buzz: 'buzz',
  tollgate: 'tollgate',
  swap: 'swap',
  capital: 'capital',
  copycat: 'copycat',
  vip: 'vip',
  twice: 'timelord',
  sturdy: 'sturdy',
  charter: 'charter',
  bonusFloor: 'bonusfloor',
  overtake: 'overtake',
  flyer: 'flyer',
} as const satisfies Record<string, AugId>;
export type Flag = keyof typeof FLAGS;
export const flag = (p: Player, f: Flag): boolean => p.augs.includes(FLAGS[f]);
export const flagAug = (f: Flag): AugId => FLAGS[f];

/** 은행이 돈을 주는 효과 */
interface CashHooks {
  gain: null;
  /** 내 도시가 있는 지역 수, 독점한 지역 수, 내 도시 수와 그중 빈 땅, 별장, 호텔 이상, 내 교통 칸 수, 총자산 */
  passStart: { regions: number; monos: number; cities: number; lots: number; villas: number; hotels: number; transports: number; worth: number };
  /** 상대가 출발을 지남 */
  otherPass: null;
  /** 상대가 무인도에 갇힘, 빈 땅을 삼, 자기 돈으로 지음 */
  otherJailed: null;
  otherBought: null;
  otherBuilt: null;
  /** 라운드 번호 */
  roundStart: number;
  /** 빈 땅을 삼 */
  bought: null;
  keyTile: null;
  /** 교통 칸에 도착 (주인이 누구든) */
  transportTile: null;
  /** 내 돈으로 지음 */
  built: null;
  /** 다른 증강을 얻음 */
  newAug: null;
  /** 걸어서 지나친 상대의 말 수 */
  overtake: number;
  corner: null;
  /** 통행료를 받음 */
  tollGot: number;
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
    ['agency', 'agency', (_, c) => c.regions * AUG.agencyCash],
    ['souvenir', 'souvenir', (_, c) => c.cities * AUG.souvenirCash],
    ['worldbank', 'worldbank', (_, c) => Math.min(AUG.bankMax, round(c.worth * AUG.bankRate))],
    ['parking', 'parking', (_, c) => c.lots * AUG.parkingCash],
    ['dividend', 'dividend', (_, c) => c.transports * AUG.dividendCash],
    ['royalty', 'royalty', (p) => p.augs.length * AUG.royaltyCash],
    ['regionrep', 'regionrep', (_, c) => c.monos * AUG.repCash],
    ['hotelier', 'hotelier', (_, c) => c.hotels * AUG.hotelCash],
    ['cottage', 'cottage', (_, c) => c.villas * AUG.cottageCash],
  ],
  otherPass: [['greeter', 'greeter', () => AUG.greetCash]],
  otherJailed: [['rescue', 'rescue', () => AUG.rescueCash]],
  otherBought: [['broker', 'broker', () => AUG.brokerCash]],
  otherBuilt: [['association', 'association', () => AUG.assocCash]],
  roundStart: [
    ['savings', 'savings', () => AUG.savings],
    ['collector', 'collector', (p) => p.cards.length * AUG.collectorCash],
    ['pension', 'pension', (_, r) => round(r / AUG.pensionDiv)],
    ['allowance', 'allowance', (p) => (p.cash < AUG.allowanceBelow ? AUG.allowanceCash : 0)],
  ],
  bought: [['housewarming', 'housewarming', () => AUG.buyCash]],
  keyTile: [['scratch', 'scratch', () => AUG.scratchCash]],
  transportTile: [['mileage', 'mileage', () => AUG.mileageCash]],
  built: [['buildgrant', 'buildgrant', () => AUG.buildCash]],
  newAug: [['research', 'research', () => AUG.researchCash]],
  overtake: [['overtake', 'overtake', (_, n) => n * AUG.overtakeCash]],
  corner: [['corner', 'corner', () => AUG.cornerCash]],
  tollGot: [['tip', 'tip', (_, v) => round(v * AUG.tipRate)]],
  jailTurn: [['island', 'island', () => AUG.islandCash]],
  news: [['subscriber', 'subscriber', () => AUG.newsCash]],
  cardUsed: [['saboteur', 'saboteur', () => AUG.cardCash]],
  gate: [['tollgate', 'tollgate', () => AUG.gateCash]],
  dice: [
    ['hunter', 'hunter', (_, c) => (!c.single && c.match >= 2 ? AUG.doubleHunter : 0)],
    ['longhaul', 'longhaul', (_, c) => (c.sum >= AUG.longMin ? AUG.longCash : 0)],
    ['shorthaul', 'shorthaul', (_, c) => (!c.single && c.sum <= AUG.shortMax ? AUG.shortCash : 0)],
    ['lucky', 'lucky', (_, c) => (!c.single && c.sum === AUG.luckySum ? AUG.luckyCash : 0)],
    ['even', 'even', (_, c) => (!c.single && c.sum % 2 === 0 ? AUG.evenCash : 0)],
    ['oddluck', 'oddluck', (_, c) => (!c.single && c.sum % 2 ? AUG.oddCash : 0)],
    ['stroll', 'stroll', (_, c) => (!c.single && AUG.strollSums.some((n) => n === c.sum) ? AUG.strollCash : 0)],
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
export const cardsOnPass = (p: Player): number => (p.augs.includes('courier') ? 1 : 0);
export const passesOnGain = (id: AugId): number => (id === 'freepass' ? AUG.freePasses : 0);
export const passesOnLap = (p: Player): number => (p.augs.includes('flyer') && p.laps % AUG.flyerLaps === 0 ? 1 : 0);

/** 시작 때는 상대에게 땅도 증강도 없어 쓸 수 없는 증강 */
export const NOT_AT_START: ReadonlySet<AugId> = new Set<AugId>(['copycat', 'swap']);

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
