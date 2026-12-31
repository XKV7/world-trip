/** 밸런스 숫자. 조정은 여기서만 한다. (변경 기록: docs/BALANCE.md) */
export const BAL = {
  startCash: { 2: 300, 3: 260, 4: 220, 5: 200, 6: 180 } as Record<number, number>,
  salary: 100,
  /** 출발을 지날 때 총자산이 꼴찌면 월급과 따로 받는 돈 */
  lastSalary: 50,
  /** 내 땅에 도착하면 받는 관광 수입: 지금 통행료의 비율과 상한 */
  visitRate: 0.2,
  visitMax: 40,
  /** 같은 눈 2개, 3개일 때 받는 돈 */
  matchCash: [0, 0, 5, 20],
  /** 지역마다 처음 독점한 사람이 받는 돈 */
  monoCash: 30,
  /** 라운드마다 은행이 복지기금에 넣는 돈 */
  fundDrip: 10,
  /** 여권 도장: 처음 밟는 지역마다, 그리고 stampSet개를 모을 때마다 */
  stampCash: 10,
  stampSet: 6,
  stampSetCash: 50,
  /** 내 돈으로 호텔을 지었을 때 */
  openCash: 30,
  /** 같은 눈으로 무인도를 나갈 때 */
  treasure: 30,
  /** 큰 통행료를 낸 사람에게 은행이 돌려주는 비율과 상한 */
  comfortFrom: 100,
  comfortRate: 0.1,
  comfortMax: 60,
  /** 뉴스 황금연휴 때 모두 받는 돈 */
  holiday: 40,
  /** 단계별 추가 건설비 (땅값 배수): 별장, 빌딩, 호텔, 랜드마크 */
  build: [0, 0.5, 0.8, 1.2, 1.5],
  /** 단계별 통행료 (땅값 배수): 땅, 별장, 빌딩, 호텔, 랜드마크 */
  toll: [0.3, 0.75, 1.45, 2.3, 3.5],
  /** 누구나 랜드마크를 지을 수 있는 라운드. 짧은 판에서는 끝나기 landmarkBefore라운드 전부터 */
  landmarkFrom: 40,
  landmarkBefore: 5,
  monopoly: 2,
  monopolyNeed: 3,
  transportToll: [0, 6, 14, 28, 50],
  inflationFrom: 5,
  inflationEvery: 5,
  inflationStep: 0.15,
  /** '파산할 때까지'에서만: 이 라운드 뒤로 매 라운드 lateGrow배. 판이 40~45라운드쯤에 끝나게 한다 */
  lateAfter: 24,
  lateGrow: 1.15,
  takeover: 2,
  takeoverMaxLevel: 2,
  sellRate: 0.5,
  taxRate: 0.1,
  taxMax: 40,
  fundFee: 20,
  jailTries: 3,
  /** 같은 눈이 이 개수 이상이면 추가 턴. 0이면 없음 */
  extraTurnMatch: 3,
  maxAugs: 8,
  augFullCash: 30,
  augChoices: 3,
  hand: 3,
  mineRate: 0.2,
  mineMax: 50,
  blackoutRounds: 2,
  pickRate: 0.12,
  pickMax: 35,
  newsEvery: 4,
  aid: 50,
  festival: 2,
  /** 등급 확률 [실버, 골드, 프리즘]. 4:2:1이고 시작 증강부터 끝까지 똑같다 */
  tiers: [57, 29, 14],
  /** 증강 후보 한 장이 전설일 확률 = 1 / legendOdds (0.1%) */
  legendOdds: 1000,
} as const;

/** 숨은 행동. 화면 어디에도 설명하지 않는다. 저마다 한 게임에 한 번 */
export const SECRET = {
  /** 지도의 나침반을 잇달아 누르는 횟수와, 이어진 것으로 보는 간격(ms) */
  compassTaps: 7,
  compassGap: 1500,
  /** 굴리기 버튼을 누르고 있는 시간(ms) */
  holdMin: 6600,
  holdMax: 7600,
  /** 버튼을 그만큼 누른 다음 증강: 후보 장수와, 한 장이 전설일 확률 = 1 / holdLegend */
  holdChoices: 9,
  holdLegend: 100,
} as const;

/** 증강 효과 숫자 */
export const AUG = {
  salaryPlus: 40,
  buildOff: 0.75,
  landOff: 0.75,
  insurance: 0.25,
  emergency: 70,
  transportMult: 2,
  smugglerCards: 2,
  smugglerHand: 2,
  freePasses: 1,
  mealBonus: 0.5,
  usedRate: 0.75,
  raiser: 1.5,
  chainCards: 2,
  exactMult: 7,
  alleyMax: 20,
  alleyMult: 2,
  doubleKeys: 2,
  landlord: 1.35,
  negotiator: 1.4,
  /** 철옹성 주인의 도시를 인수할 때 비용에 곱하는 값 */
  fortressMult: 2,
  attraction: 12,
  interest: 0.15,
  interestMax: 50,
  doubleHunter: 12,
  mineMult: 2,
  longMin: 13,
  longCash: 15,
  shortMax: 8,
  shortCash: 15,
  districtMult: 1.4,
  revengeCash: 15,
  premium: 0.5,
  runway: 3,
  revive: 120,
  teleportEvery: 7,
  charterEvery: 7,
  proxyEvery: 5,
  /** 한 끗 차이를 쓴 뒤 다시 쓸 때까지의 라운드 (1이면 매 턴) */
  nudgeEvery: 4,
  rerollEvery: 4,
  /** 네 번째 주사위가 나오는 라운드 간격 (1이면 매 턴) */
  fourthEvery: 3,
  /** 무혈 입성으로 공짜가 되는 땅값 상한 */
  freeLandMax: 60,
  juryChoices: 5,
  coRate: 0.3,
  villaMult: 1.6,
  islandCash: 20,
  newsCash: 12,
  cardCash: 10,
  buzzStep: 0.1,
  buzzMax: 5,
  gateCash: 4,
  underdogOff: 0.35,
  capitalMult: 2,
  globeRegions: 7,
  globeMult: 1.5,
  agencyCash: 6,
  timeSalary: 2,
  /** 세계 정복: 인수 비용은 도시 가치의 몇 배인가 */
  conquest: 0.3,
  /** 기사회생: 파산 뒤 땅이 남는 라운드, 되살아나는 데 필요한 상대의 방문 */
  ghostRounds: 10,
  ghostHits: 3,
  /** 되살아날 때 받는 돈. 물가만큼 곱한다 */
  ghostCash: 1000,
  souvenirCash: 3,
  stampMult: 2,
  visitMult: 2,
  buyCash: 8,
  openMult: 2,
  luckySum: 10,
  luckyCash: 30,
  couponOff: 10,
  scratchCash: 20,
  savings: 3,
  skylineMult: 1.2,
  hubStep: 0.15,
  cornerCash: 35,
  tipRate: 0.2,
  greetCash: 12,
  tollCap: 80,
  megaMult: 2,
  museumStep: 0.05,
  bankRate: 0.04,
  bankMax: 120,
  evenCash: 7,
  mileageCash: 40,
  researchCash: 25,
  buildCash: 8,
  parkingCash: 15,
  dividendCash: 20,
  nightStep: 0.2,
  collectorCash: 5,
  oldtownMult: 1.5,
  overtakeCash: 20,
  /** 국민 연금: 라운드 수를 이 값으로 나눈 만큼 */
  pensionDiv: 4,
  /** 상용 고객: 면제권이 나오는 바퀴 간격 */
  flyerLaps: 4,
  oddCash: 7,
  strollSums: [10, 11],
  strollCash: 12,
  dawnStep: 0.2,
  luxuryMin: 50,
  luxuryMult: 1.25,
  landrentMult: 2,
  allowanceBelow: 100,
  allowanceCash: 12,
  royaltyCash: 6,
  repCash: 40,
  hotelCash: 4,
  cottageCash: 15,
  rescueCash: 20,
  brokerCash: 4,
  assocCash: 4,
  towerOff: 0.6,
  hotelOff: 0.7,
  estateMin: 40,
  estateOff: 0.65,
} as const;

/** 이름표(r30, r15, last)는 온라인 보안 규칙에 적혀 있어 바꾸지 않는다. 라운드 수와 이름만 바꾼다. */
export const MODES = {
  r30: { name: '45라운드', rounds: 45 },
  r15: { name: '30라운드', rounds: 30 },
  /** 이 라운드가 끝나도 여럿이 남아 있으면 총자산이 가장 많은 사람이 이긴다 */
  last: { name: '파산할 때까지', rounds: 70 },
} as const;
export type ModeId = keyof typeof MODES;
