import type { AugId } from '../data/augments';
import type { ModeId } from '../data/balance';
import type { DisruptId, NewsId } from '../data/disrupts';

export type Party = number | 'bank' | 'fund';

export interface Player {
  cash: number;
  pos: number;
  alive: boolean;
  /** 출발을 지난 횟수 */
  laps: number;
  jailed: boolean;
  jailTries: number;
  /** 우주여행 예약 */
  space: boolean;
  /** 주사위 압수: 다음 턴 주사위 1개 */
  seized: boolean;
  /** 이번 턴이 끝나면 한 턴 더 */
  extra: boolean;
  augs: AugId[];
  /** 다시 후보에 나오지 않는 증강 */
  banned: AugId[];
  cards: DisruptId[];
  /** 열쇠 덱에서 나온 보관 카드 id */
  held: string[];
  /** 프리패스로 받은 통행료 면제권 */
  passes: number;
  teleportAt: number;
  /** 전세기를 다시 예약할 수 있는 라운드 */
  charterAt: number;
  /** 시간 여행자의 추가 턴을 마지막으로 쓴 라운드 */
  twiceAt: number;
  proxyAt: number;
  nudgeAt: number;
  rerollAt: number;
  fourthAt: number;
  /** 공동 명의 도시. -1 없음, -2 고를 차례를 기다림 */
  co: number;
  /** 수도. -1 없음, -2 고를 도시를 기다림 */
  cap: number;
  /** 여권 도장. 지역 번호를 비트로 */
  stamps: number;
  /** 맞교환을 아직 안 썼다 */
  swap: boolean;
  /** 증강 다시 뽑기를 썼다 (한 게임에 한 번) */
  redrawn: boolean;
  /** 숨은 행동: 0 아직, 1 다음에 받는 증강을 기다림, 2 씀. compass 후보에 프리즘 이상 한 장, hold 목록에서 직접 고르기 */
  compass: number;
  hold: number;
  /** 기사회생을 기다리는 마지막 라운드 (0이면 아님)와 그동안 상대가 내 땅을 밟은 횟수 */
  ghostUntil: number;
  ghostHits: number;
  /** 파산한 순서 (0이면 생존) */
  out: number;
}

export interface Device { kind: 'mine' | 'barricade'; seat: number }
export interface Dark { until: number; seat: number }
export interface NewsCand { id: NewsId; region: number }

export type AugWhy = 'setup' | 'pass' | 'lab' | 'copy';
export type MoveMode = 'walk' | 'fly' | 'back' | 'jail' | 'tour';

export type Task =
  | { k: 'round' }
  | { k: 'turn'; seat: number; extra: boolean }
  | { k: 'go'; extra: boolean }
  | { k: 'endTurn' }
  | { k: 'askTurn' }
  | { k: 'askSpace' }
  | { k: 'dice'; phase: number; dice: number[]; single: boolean; nudge: number; run: boolean; wasJailed: boolean }
  | { k: 'move'; steps: number; mode: MoveMode }
  | { k: 'arrive' }
  | { k: 'askAug'; seat: number; why: AugWhy; choices: AugId[]; rerolled: boolean }
  | { k: 'askBuy'; tile: number }
  | { k: 'askBuild'; tile: number }
  | { k: 'askToll'; tile: number; amount: number }
  | { k: 'debt'; seat: number; to: Party; amount: number; why: MoneyWhy; tile: number }
  | { k: 'tollPaid'; tile: number; amount: number; paid: boolean }
  | { k: 'askTakeover'; tile: number }
  | { k: 'askKey'; cards: string[] }
  | { k: 'keyDo'; card: string }
  | { k: 'askDiscard'; seat: number }
  | { k: 'askNews'; seat: number; cands: NewsCand[] }
  | { k: 'askCo'; seat: number }
  | { k: 'askCap'; seat: number }
  | { k: 'askSwap'; seat: number };

export type MoneyWhy =
  | 'start' | 'salary' | 'buy' | 'build' | 'toll' | 'takeover' | 'sell' | 'tax' | 'fee' | 'fund' | 'fundBonus'
  | 'keyGain' | 'keyGift' | 'keyFine' | 'keyTax' | 'mine' | 'steal' | 'aid' | 'augFull' | 'bankrupt'
  | 'emergency' | 'insurance' | 'attraction' | 'interest' | 'hunter' | 'longhaul' | 'shorthaul'
  | 'revenge' | 'premium' | 'revive' | 'proxy' | 'coown' | 'meal'
  | 'stamp' | 'stampSet' | 'open' | 'treasure' | 'comfort' | 'holiday' | 'visit' | 'match' | 'mono' | 'island' | 'subscriber' | 'saboteur' | 'tollgate' | 'agency' | 'copycat' | 'cheer'
  | 'souvenir' | 'worldbank' | 'greeter' | 'savings' | 'housewarming' | 'scratch' | 'corner' | 'tip' | 'lucky' | 'comeback'
  | 'even' | 'mileage' | 'research' | 'buildgrant' | 'parking' | 'dividend' | 'collector' | 'overtake' | 'pension'
  | 'oddluck' | 'stroll' | 'allowance' | 'royalty' | 'regionrep' | 'hotelier' | 'cottage' | 'rescue' | 'broker' | 'association';

/** 던지기 연출값. 규칙에는 쓰지 않는다. [세기 0~1, 방향 라디안, 변주 번호] */
export type Throw = [number, number, number];

export type Action =
  | { t: 'roll'; th?: Throw; hold?: true }
  | { t: 'compass' }
  | { t: 'escape' }
  | { t: 'teleport'; tile: number }
  | { t: 'card'; card: DisruptId; tile?: number; seat?: number }
  | { t: 'go'; tile: number }
  | { t: 'reroll'; th?: Throw }
  | { t: 'keep' }
  | { t: 'drop'; i: number }
  | { t: 'runway'; on: boolean }
  | { t: 'nudge'; d: number }
  | { t: 'aug'; i: number }
  | { t: 'augReroll' }
  | { t: 'buy'; lvl: number }
  | { t: 'build'; lvl: number }
  | { t: 'pass' }
  | { t: 'toll'; how: 'pay' | 'pass' | 'proxy' }
  | { t: 'sell'; tile: number }
  /** 기사회생을 믿고 땅을 팔지 않은 채 파산한다 */
  | { t: 'fall' }
  | { t: 'takeover' }
  | { t: 'key'; i: number }
  | { t: 'discard'; card: DisruptId }
  | { t: 'news'; i: number }
  | { t: 'co'; tile: number }
  | { t: 'cap'; tile: number }
  | { t: 'swap'; give: number; take: number };

export interface Stats {
  /** 라운드가 끝날 때의 총자산 [라운드][자리] */
  assets: number[][];
  topToll: { amount: number; tile: number; owner: number; payer: number } | null;
  /** "자리:칸" → 받은 통행료 합 */
  income: Record<string, number>;
}

export interface GameState {
  v: 1;
  mode: ModeId;
  rng: number;
  round: number;
  /** 지금 턴인 자리 */
  cur: number;
  /** 차례대로 늘어놓은 자리. 판마다 섞는다 */
  order: number[];
  /** 독점 축하금을 이미 준 지역 */
  feted: number[];
  /** 시작부터 센 턴 수 */
  turns: number;
  players: Player[];
  /** 칸 주인 (-1 빈 칸) */
  owner: number[];
  /** 칸 건물 단계 0~4 */
  lvl: number[];
  dark: Record<string, Dark>;
  dev: Record<string, Device>;
  /** 입소문: 칸 → 상대가 밟은 횟수. 주인이 바뀌면 지운다 */
  buzz: Record<string, number>;
  fund: number;
  /** 은행 장부. 밖으로 나간 돈만큼 음수 */
  bank: number;
  deck: string[];
  used: string[];
  festival: number;
  strike: number;
  snowRound: number;
  /** 이번 턴에 쓴 방해 카드 수 */
  cardsUsed: number;
  noExtra: boolean;
  stack: Task[];
  over: { ranking: number[]; winners: number[] } | null;
  stats: Stats;
}

export type NoticeCode =
  | 'noCash' | 'maxed' | 'noTakeover' | 'noCityToSell' | 'noCity' | 'noBuilding' | 'fundEmpty'
  | 'taxFree' | 'noCash0' | 'newsNoTarget' | 'autobuildNone' | 'coWait' | 'mineImmune' | 'barricadeImmune'
  | 'transit' | 'capital' | 'capWait' | 'swapWait' | 'copyNone' | 'lostExtra' | 'transportNoTakeover' | 'takeoverCash' | 'augPass';

type EvBody =
  | { e: 'start' }
  | { e: 'round'; round: number; mode: ModeId }
  | { e: 'news'; id: NewsId; region: number }
  | { e: 'turn'; seat: number; extra: boolean }
  | { e: 'dice'; seat: number; dice: number[]; th: Throw; again: boolean }
  | { e: 'diceDone'; seat: number; dice: number[]; sum: number; steps: number; match: number; moves: boolean }
  | { e: 'move'; seat: number; from: number; path: number[]; mode: MoveMode }
  | { e: 'pass'; seat: number; exact: boolean }
  | { e: 'money'; from: Party; to: Party; amount: number; why: MoneyWhy; tile: number }
  | { e: 'buy'; seat: number; tile: number; cost: number }
  | { e: 'level'; seat: number; tile: number; from: number; to: number; why: 'build' | 'auto' | 'typhoon' | 'quake' }
  | { e: 'monopoly'; seat: number; region: number }
  | { e: 'toll'; seat: number; owner: number; tile: number; amount: number; how: 'pay' | 'pass' | 'proxy' | 'dark' | 'strike' | 'ghost' }
  | { e: 'sell'; seat: number; tile: number; from: number; to: number; gain: number }
  | { e: 'takeover'; seat: number; from: number; tile: number; cost: number }
  | { e: 'key'; seat: number; card: string }
  | { e: 'held'; seat: number; card: string; used: boolean }
  | { e: 'card'; seat: number; card: DisruptId; tile: number; target: number }
  | { e: 'cardGet'; seat: number; card: DisruptId }
  | { e: 'cardDrop'; seat: number; card: DisruptId }
  | { e: 'mine'; seat: number; owner: number; tile: number; amount: number }
  | { e: 'barricade'; seat: number; owner: number; tile: number }
  | { e: 'jail'; seat: number }
  | { e: 'free'; seat: number; how: 'match' | 'tries' | 'card' | 'aug' }
  | { e: 'space'; seat: number }
  | { e: 'extra'; seat: number; why: 'match' | 'nonstop' | 'twice' }
  | { e: 'augGet'; seat: number; id: AugId }
  | { e: 'augUse'; seat: number; id: AugId; tile: number }
  | { e: 'co'; seat: number; tile: number; end: boolean }
  | { e: 'cap'; seat: number; tile: number; end: boolean }
  | { e: 'swap'; seat: number; from: number; give: number; tile: number }
  | { e: 'revive'; seat: number }
  | { e: 'bankrupt'; seat: number; to: Party }
  | { e: 'comeback'; seat: number }
  | { e: 'ghostEnd'; seat: number }
  | { e: 'notice'; seat: number; code: NoticeCode; tile: number }
  | { e: 'over'; ranking: number[]; winners: number[] };

export type EvKind = EvBody['e'];
/** view: 이 이벤트가 끝난 시점의 상태 사본 (화면 표시용) */
export type Ev = EvBody & { view: GameState };
export type EvOf<K extends EvKind> = Extract<EvBody, { e: K }> & { view: GameState };
export type { EvBody };
