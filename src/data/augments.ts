import { AUG } from './balance';

export type Tier = 0 | 1 | 2;
export const TIER_NAMES = ['실버', '골드', '프리즘'] as const;

const pct = (v: number): string => `${Math.round(v * 100)}%`;

const every = (n: number): string => (n > 1 ? `${n}라운드마다 한 번,` : '턴마다');

const def = <T extends string>(list: readonly (readonly [T, string, string])[], tier: Tier) =>
  list.map(([id, name, text]) => ({ id, name, text, tier }));

const silver = def([
  ['salary', '월급 협상', `월급이 ${AUG.salaryPlus}만 오른다.`],
  ['materials', '건축 자재 할인', `건설비 ${pct(1 - AUG.buildOff)} 할인.`],
  ['regular', '단골 부동산', `땅값 ${pct(1 - AUG.landOff)} 할인.`],
  ['insurance', '여행자 보험', `낸 통행료의 ${pct(AUG.insurance)}를 은행이 돌려준다.`],
  ['emergency', '비상금', `지금 바로 ${AUG.emergency}만을 받는다.`],
  ['escape', '탈출의 달인', '무인도에 갇히지 않는다.'],
  ['tycoon', '교통 재벌', `내 교통 통행료 ${AUG.transportMult}배.`],
  ['smuggler', '밀수꾼', `방해 카드 ${AUG.smugglerCards}장을 받고 보관 한도 +${AUG.smugglerHand}.`],
  ['taxfree', '절세의 신', '세금, 기금 납부, 카드 벌금을 내지 않는다.'],
  ['freepass', '프리패스', `통행료 면제권 ${AUG.freePasses}장을 받는다.`],
  ['meal', '기내식', `열쇠 카드로 받는 돈 +${pct(AUG.mealBonus)}.`],
  ['used', '중고 거래', `팔 때 절반이 아니라 ${pct(AUG.usedRate)}를 받는다.`],
  ['raiser', '모금가', `복지기금에서 받는 돈 ${AUG.raiser}배.`],
  ['chain', '연쇄 공작', `방해 카드를 한 턴에 ${AUG.chainCards}장까지 쓴다.`],
  ['punctual', '정시 도착', `출발 칸에 정확히 도착하면 월급 ${AUG.exactMult}배.`],
  ['alley', '골목상권', `땅값 ${AUG.alleyMax}만 이하인 내 도시 통행료 ${AUG.alleyMult}배.`],
  ['doublecheck', '두 번 확인', `열쇠 카드를 ${AUG.doubleKeys}장 뽑아 1장을 고른다.`],
], 0);

const gold = def([
  ['reroll', '다시 굴리기', '턴마다 주사위를 한 번 다시 굴릴 수 있다.'],
  ['nudge', '한 끗 차이', `${every(AUG.nudgeEvery)} 주사위 합을 1 늘리거나 줄일 수 있다.`],
  ['immune', '방탄 여권', '상대의 방해 카드, 지뢰, 바리케이드가 통하지 않는다.'],
  ['landlord', '건물주', `내 도시 통행료 +${pct(AUG.landlord - 1)}.`],
  ['negotiator', '협상가', `인수 비용이 도시 가치의 ${AUG.negotiator}배로 줄어든다.`],
  ['fortress', '철옹성', '내 도시는 인수당하지 않는다.'],
  ['attraction', '관광 명소', `상대가 내 칸을 밟으면 은행에서 ${AUG.attraction}만을 더 받는다.`],
  ['autobuild', '자동 증축', '출발을 지날 때마다 내 도시 하나가 한 단계 자란다.'],
  ['investor', '투자의 귀재', `출발을 지날 때 현금의 ${pct(AUG.interest)}를 이자로 받는다. (최대 ${AUG.interestMax}만)`],
  ['hunter', '더블 헌터', `같은 눈이 2개 이상 나오면 ${AUG.doubleHunter}만.`],
  ['miner', '지뢰 전문가', `내 지뢰의 피해와 한도가 ${AUG.mineMult}배.`],
  ['longhaul', '장거리 노선', `주사위 합이 ${AUG.longMin} 이상이면 ${AUG.longCash}만.`],
  ['shorthaul', '단거리 노선', `주사위 합이 ${AUG.shortMax} 이하면 ${AUG.shortCash}만.`],
  ['district', '지역 상권', `한 지역에 정확히 2도시면 그 지역 통행료 +${pct(AUG.districtMult - 1)}.`],
  ['revenge', '앙갚음', `방해를 당하면 ${AUG.revengeCash}만과 방해 카드 1장을 받는다.`],
  ['premium', '권리금', `내 도시가 인수되면 은행이 대금의 ${pct(AUG.premium)}를 얹어 준다.`],
  ['runway', '활주로 연장', `같은 눈이 2개면 원할 때 ${AUG.runway}칸 더 간다.`],
], 1);

const prism = def([
  ['earlymono', '조기 독점', '같은 지역 도시 2개만 있어도 독점으로 친다.'],
  ['landmark', '랜드마크', '호텔을 랜드마크로 올릴 수 있다.'],
  ['revive', '두 번째 인생', `파산을 한 번 막고 ${AUG.revive}만으로 다시 시작한다.`],
  ['nonstop', '논스톱 비행', '출발을 지날 때마다 한 턴 더.'],
  ['freeland', '무혈 입성', `땅값 ${AUG.freeLandMax}만 이하인 빈 도시를 공짜로 얻는다.`],
  ['teleport', '순간이동', `${AUG.teleportEvery}라운드마다 굴리는 대신 원하는 칸으로 간다.`],
  ['fourth', '네 번째 주사위', `${every(AUG.fourthEvery)} 주사위 4개를 굴려 3개를 골라 쓴다.`],
  ['proxy', '대납', `${AUG.proxyEvery}라운드마다 한 번, 내 통행료를 은행이 대신 낸다.`],
  ['editor', '편집장', '세계 뉴스 후보 2개 중 하나를 고른다.'],
  ['jury', '특별 심사', `출발에서 받는 증강 후보가 ${AUG.juryChoices}개로 늘어난다.`],
  ['coown', '공동 명의', `상대 도시 하나를 골라 그 통행료의 ${pct(AUG.coRate)}를 은행에서 받는다.`],
], 2);

export type AugId = (typeof silver)[number]['id'] | (typeof gold)[number]['id'] | (typeof prism)[number]['id'];
export interface AugDef { id: AugId; name: string; text: string; tier: Tier }

export const AUGMENTS: readonly AugDef[] = [...silver, ...gold, ...prism];
export const AUG_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a])) as Readonly<Record<AugId, AugDef>>;
export const AUGS_BY_TIER: readonly (readonly AugId[])[] = [0, 1, 2].map((t) =>
  AUGMENTS.filter((a) => a.tier === t).map((a) => a.id));
