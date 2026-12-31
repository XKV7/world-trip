import type { AugId } from '../src/data/augments';
import { BAL } from '../src/data/balance';
import { BOARD, REGIONS, SIZE, tileByName, type TileKind } from '../src/data/board';
import type { DisruptId } from '../src/data/disrupts';
import { clone } from '../src/engine/calc';
import { apply, legalActions, newGame, pending } from '../src/engine/engine';
import { int } from '../src/engine/rng';
import type { Action, Ev, EvKind, EvOf, GameState, MoneyWhy } from '../src/engine/types';

export const T = tileByName;
/** 도시가 속한 지역 번호 */
export const region = (name: string): number => BOARD[T(name)].region;
/** 물가 100%일 때 서울(땅값 80)의 단계별 통행료 */
export const SEOUL = BAL.toll.map((m) => Math.round(80 * m));
export const [S0, S1, S2, S3, S4] = SEOUL;

/** 1라운드 0번 자리의 굴리기 직전. 현금 1000, 증강 없음 */
export function mk(players = 2, cash = 1000): GameState {
  const s = newGame({ players, mode: 'r30', seed: 1 });
  s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
  s.round = 1;
  s.order = s.players.map((_, i) => i);
  s.cur = 0;
  // 여권 도장은 따로 확인하므로 미리 다 찍어 둔다
  s.players.forEach((p) => { p.cash = cash; p.stamps = 2 ** REGIONS.length - 1; });
  s.bank = -cash * players;
  return s;
}
export const aug = (s: GameState, seat: number, ...ids: AugId[]): void => { s.players[seat].augs.push(...ids); };
export function own(s: GameState, seat: number, tile: number | string, lvl = 0): number {
  const t = typeof tile === 'string' ? T(tile) : tile;
  s.owner[t] = seat;
  s.lvl[t] = lvl;
  return t;
}

/** 다음 주사위가 정확히 이 눈이 되도록 난수 상태를 고른다 */
export function rig(s: GameState, dice: number[]): void {
  for (let seed = 1; seed < 5e6; seed++) {
    const h = { rng: seed };
    if (dice.every((d) => 1 + int(h, 6) === d)) { s.rng = seed; return; }
  }
  throw new Error('시드를 못 찾음');
}

/** 어떤 종류의 칸: from번부터 처음 나오는 것. 7칸 앞에서 출발해도 출발 칸을 지나지 않게 8번부터 찾는다 */
export const tileOf = (kind: TileKind, from = 8): number => BOARD.findIndex((t, i) => i >= from && t.kind === kind);
export const TRAP = tileOf('trap');
export const LAB = tileOf('lab');

export class Play {
  s: GameState;
  ev: Ev[] = [];
  constructor(s: GameState) { this.s = clone(s); }
  do(a: Action): this {
    const r = apply(this.s, a);
    this.s = r.state;
    this.ev.push(...r.events);
    return this;
  }
  /** 주사위를 정하고 굴린다 */
  roll(...dice: number[]): this { rig(this.s, dice); return this.do({ t: 'roll' }); }
  /** tile 바로 앞에서 출발해 정확히 도착한다 (4칸, 서로 다른 눈은 아님) */
  land(tile: number, dice = [1, 2, 4]): this {
    const n = dice.reduce((a, b) => a + b, 0);
    this.s.players[this.s.cur].pos = (tile - n + SIZE) % SIZE;
    return this.roll(...dice);
  }
  get k(): string | undefined { return pending(this.s)?.k; }
  get p() { return this.s.players; }
  legal(): Action[] { return legalActions(this.s); }
  has<K extends EvKind>(e: K): EvOf<K>[] { return this.ev.filter((x) => x.e === e) as unknown as EvOf<K>[]; }
  got(why: MoneyWhy, who?: number): number {
    return this.has('money').filter((m) => m.why === why && (who === undefined || m.to === who)).reduce((a, m) => a + m.amount, 0);
  }
  /** 열쇠 덱 맨 위에 카드를 올리고 열쇠 칸에 도착 */
  key(...cards: string[]): this {
    this.s.deck = this.s.deck.filter((c) => !cards.includes(c)).concat(cards.slice().reverse());
    return this.land(tileOf('key'));
  }
  card(card: DisruptId, x: { tile?: number; seat?: number }): this {
    this.s.players[this.s.cur].cards.push(card);
    return this.do({ t: 'card', card, ...x });
  }
}
export const play = (s: GameState): Play => new Play(s);
