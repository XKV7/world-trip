import { AUG } from './balance';

export type Tier = 0 | 1 | 2 | 3;
export const TIER_NAMES = ['실버', '골드', '프리즘', '전설'] as const;

const pct = (v: number): string => `${Math.round(v * 100)}%`;

const every = (n: number): string => (n > 1 ? `${n}라운드마다 한 번,` : '턴마다');

const def = <T extends string>(list: readonly (readonly [T, string, string])[], tier: Tier) =>
  list.map(([id, name, text]) => ({ id, name, text, tier }));

const silver = def([
  ['salary', '월급 협상', `월급이 ${AUG.salaryPlus}만 오른다.`],
  ['regular', '단골 부동산', `땅값 ${pct(1 - AUG.landOff)} 할인.`],
  ['emergency', '비상금', `지금 바로 ${AUG.emergency}만을 받는다.`],
  ['escape', '탈출의 달인', '무인도에 갇히지 않는다.'],
  ['tycoon', '교통 재벌', `내 교통 통행료 ${AUG.transportMult}배.`],
  ['smuggler', '밀수꾼', `방해 카드 ${AUG.smugglerCards}장을 받고 보관 한도 +${AUG.smugglerHand}.`],
  ['taxfree', '절세의 신', '세금, 기금 납부, 카드 벌금을 내지 않는다.'],
  ['meal', '기내식', `열쇠 카드로 받는 돈 +${pct(AUG.mealBonus)}.`],
  ['used', '중고 거래', `팔 때 절반이 아니라 ${pct(AUG.usedRate)}를 받는다.`],
  ['raiser', '모금가', `복지기금에서 받는 돈 ${AUG.raiser}배.`],
  ['chain', '연쇄 공작', `방해 카드를 한 턴에 ${AUG.chainCards}장까지 쓴다.`],
  ['alley', '골목상권', `땅값 ${AUG.alleyMax}만 이하인 내 도시 통행료 ${AUG.alleyMult}배.`],
  ['doublecheck', '두 번 확인', `열쇠 카드를 ${AUG.doubleKeys}장 뽑아 1장을 고른다.`],
  ['villa', '별장 애호가', `내 별장의 통행료 ${AUG.villaMult}배.`],
  ['transit', '환승 할인', '상대의 교통 칸에서 통행료를 내지 않는다.'],
  ['island', '무인도 별장', `무인도에 갇혀 있는 턴마다 ${AUG.islandCash}만을 받는다.`],
  ['subscriber', '뉴스 구독', `세계 뉴스가 나올 때마다 ${AUG.newsCash}만을 받는다.`],
  ['saboteur', '방해 보조금', `방해 카드를 쓸 때마다 ${AUG.cardCash}만을 받는다.`],
  ['premium', '권리금', `내 도시가 인수되면 은행이 대금의 ${pct(AUG.premium)}를 얹어 준다.`],
  ['tollgate', '톨게이트', `상대가 내 교통 칸을 걸어서 지나가기만 해도 은행에서 ${AUG.gateCash}만을 받는다.`],
  ['miner', '지뢰 전문가', `내 지뢰의 피해와 한도가 ${AUG.mineMult}배.`],
  ['editor', '편집장', '세계 뉴스 후보 2개 중 하나를 고른다.'],
  ['coown', '공동 명의', `상대 도시 하나를 골라 그 통행료의 ${pct(AUG.coRate)}를 은행에서 받는다.`],
], 0);

const gold = def([
  ['negotiator', '협상가', `인수 비용이 도시 가치의 ${AUG.negotiator}배로 줄어든다.`],
  ['attraction', '관광 명소', `상대가 내 칸을 밟으면 은행에서 ${AUG.attraction}만을 더 받는다.`],
  ['autobuild', '자동 증축', '출발을 지날 때마다 내 도시 하나가 한 단계 자란다.'],
  ['investor', '투자의 귀재', `출발을 지날 때 현금의 ${pct(AUG.interest)}를 이자로 받는다. (최대 ${AUG.interestMax}만)`],
  ['hunter', '더블 헌터', `같은 눈이 2개 이상 나오면 ${AUG.doubleHunter}만.`],
  ['longhaul', '장거리 노선', `주사위 합이 ${AUG.longMin} 이상이면 ${AUG.longCash}만.`],
  ['shorthaul', '단거리 노선', `주사위 합이 ${AUG.shortMax} 이하면 ${AUG.shortCash}만.`],
  ['district', '지역 상권', `한 지역에 정확히 2도시면 그 지역 통행료 +${pct(AUG.districtMult - 1)}.`],
  ['revenge', '앙갚음', `방해를 당하면 ${AUG.revengeCash}만과 방해 카드 1장을 받는다.`],
  ['plusone', '1+1 건설', '호텔을 지으면 같은 지역의 내 다른 도시 하나가 한 단계 자란다.'],
  ['buzz', '입소문', `상대가 밟을 때마다 그 도시 통행료 +${pct(AUG.buzzStep)}. (최대 +${pct(AUG.buzzStep * AUG.buzzMax)})`],
  ['underdog', '역전의 발판', `총자산이 꼴찌인 동안 내는 통행료 ${pct(AUG.underdogOff)} 할인.`],
  ['swap', '맞교환', '한 번, 내 도시 하나를 상대의 빌딩 이하 도시와 건물째 맞바꾼다.'],
  ['materials', '건축 자재 할인', `건설비 ${pct(1 - AUG.buildOff)} 할인.`],
  ['punctual', '정시 도착', `출발 칸에 정확히 도착하면 월급 ${AUG.exactMult}배.`],
  ['freepass', '프리패스', `통행료 면제권 ${AUG.freePasses}장을 받는다.`],
  ['insurance', '여행자 보험', `낸 통행료의 ${pct(AUG.insurance)}를 은행이 돌려준다.`],
  ['agency', '여행사', `출발을 지날 때 내 도시가 있는 지역마다 ${AUG.agencyCash}만을 받는다.`],
  ['vip', 'VIP 고객', '앞으로 나오는 증강 후보에 실버가 없다.'],
  ['landmark', '랜드마크', '랜드마크가 열리기 전에도 호텔을 랜드마크로 올릴 수 있다.'],
  ['capital', '수도 지정', `내 도시 하나를 수도로 정한다. 통행료 ${AUG.capitalMult}배, 인수·태풍·정전이 통하지 않는다.`],
  ['nonstop', '논스톱 비행', '출발을 지날 때마다 한 턴 더.'],
], 1);

const prism = def([
  ['fourth', '네 번째 주사위', `${every(AUG.fourthEvery)} 주사위 4개를 굴려 3개를 골라 쓴다.`],
  ['teleport', '순간이동', `${AUG.teleportEvery}라운드마다 굴리는 대신 원하는 칸으로 간다.`],
  ['nudge', '한 끗 차이', `${every(AUG.nudgeEvery)} 주사위 합을 1 늘리거나 줄일 수 있다.`],
  ['runway', '활주로 연장', `같은 눈이 2개면 원할 때 ${AUG.runway}칸 더 간다.`],
  ['reroll', '다시 굴리기', `${every(AUG.rerollEvery)} 주사위를 다시 굴릴 수 있다.`],
  ['proxy', '대납', `${AUG.proxyEvery}라운드마다 한 번, 내 통행료를 은행이 대신 낸다.`],
  ['globe', '세계 여행가', `${AUG.globeRegions}개 지역 이상에 도시가 있으면 내 모든 도시 통행료 ${AUG.globeMult}배.`],
  ['landlord', '건물주', `내 도시 통행료 +${pct(AUG.landlord - 1)}.`],
  ['earlymono', '조기 독점', '같은 지역 도시 2개만 있어도 독점으로 친다.'],
  ['copycat', '복제', '상대가 가진 증강 3개 중 하나를 골라 이 증강 대신 갖는다.'],
  ['immune', '방탄 여권', '상대의 방해 카드, 지뢰, 바리케이드가 통하지 않는다.'],
  ['freeland', '무혈 입성', `땅값 ${AUG.freeLandMax}만 이하인 빈 도시를 공짜로 얻는다.`],
  ['fortress', '철옹성', `상대가 내 도시를 인수하려면 비용을 ${AUG.fortressMult}배로 내야 한다.`],
  ['revive', '두 번째 인생', `파산을 한 번 막고 ${AUG.revive}만으로 다시 시작한다.`],
  ['jury', '특별 심사', `출발에서 받는 증강 후보가 ${AUG.juryChoices}개로 늘어난다.`],
], 2);

/** 바퀴 수와 상관없이 아주 드물게만 나온다 (BAL.legendOdds) */
const legend = def([
  ['timelord', '시간 여행자', `라운드마다 한 턴 더 하고, 월급이 ${AUG.timeSalary}배.`],
], 3);

export type AugId = (typeof silver)[number]['id'] | (typeof gold)[number]['id'] | (typeof prism)[number]['id'] | (typeof legend)[number]['id'];
export interface AugDef { id: AugId; name: string; text: string; tier: Tier }

export const AUGMENTS: readonly AugDef[] = [...silver, ...gold, ...prism, ...legend];
export const AUG_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a])) as Readonly<Record<AugId, AugDef>>;
export const AUGS_BY_TIER: readonly (readonly AugId[])[] = [0, 1, 2, 3].map((t) =>
  AUGMENTS.filter((a) => a.tier === t).map((a) => a.id));
