import { AUG } from './balance';

export type Tier = 0 | 1 | 2 | 3;
export const TIER_NAMES = ['실버', '골드', '프리즘', '전설'] as const;

const pct = (v: number): string => `${Math.round(v * 100)}%`;

const every = (n: number): string => (n > 1 ? `${n}라운드마다 한 번,` : '턴마다');

const def = <T extends string>(list: readonly (readonly [T, string, string])[], tier: Tier) =>
  list.map(([id, name, text]) => ({ id, name, text, tier }));

const silver = def([
  ['corner', '모서리 명당', `판의 네 모서리 칸에 도착할 때마다 ${AUG.cornerCash}만을 받는다.`],
  ['underdog', '역전의 발판', `총자산이 꼴찌인 동안 내는 통행료 ${pct(AUG.underdogOff)} 할인.`],
  ['longhaul', '장거리 노선', `주사위 합이 ${AUG.longMin} 이상이면 ${AUG.longCash}만.`],
  ['plusone', '1+1 건설', '호텔을 지으면 같은 지역의 내 다른 도시 하나가 한 단계 자란다.'],
  ['buzz', '입소문', `상대가 밟을 때마다 그 도시 통행료 +${pct(AUG.buzzStep)}. (최대 +${pct(AUG.buzzStep * AUG.buzzMax)})`],
  ['empire', '교통 제국', '교통 칸을 하나만 가져도 4개를 가진 통행료를 받는다.'],
  ['negotiator', '협상가', `인수 비용이 도시 가치의 ${AUG.negotiator}배로 줄어든다.`],
  ['shorthaul', '단거리 노선', `주사위 합이 ${AUG.shortMax} 이하면 ${AUG.shortCash}만.`],
  ['attraction', '관광 명소', `상대가 내 칸을 밟으면 은행에서 ${AUG.attraction}만을 더 받는다.`],
  ['greeter', '환영 인사', `상대가 출발을 지날 때마다 은행에서 ${AUG.greetCash}만을 받는다.`],
  ['vip', 'VIP 고객', '앞으로 나오는 증강 후보에 실버가 없다.'],
  ['landmark', '랜드마크', '랜드마크가 열리기 전에도 지을 수 있고, 호텔에 다시 오지 않아도 한 번에 랜드마크까지 짓는다.'],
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
  ['villa', '별장 애호가', `내 별장의 통행료 ${AUG.villaMult}배.`],
  ['transit', '환승 할인', '상대의 교통 칸에서 통행료를 내지 않는다.'],
  ['island', '무인도 별장', `무인도에 갇혀 있는 턴마다 ${AUG.islandCash}만을 받는다.`],
  ['subscriber', '뉴스 구독', `세계 뉴스가 나올 때마다 ${AUG.newsCash}만을 받는다.`],
  ['saboteur', '방해 보조금', `방해 카드를 쓸 때마다 ${AUG.cardCash}만을 받는다.`],
  ['premium', '권리금', `내 도시가 인수되면 은행이 대금의 ${pct(AUG.premium)}를 얹어 준다.`],
  ['tollgate', '톨게이트', `상대가 내 교통 칸을 걸어서 지나가기만 해도 은행에서 ${AUG.gateCash}만을 받는다.`],
  ['miner', '지뢰 전문가', `내 지뢰의 피해와 한도가 ${AUG.mineMult}배.`],
  ['editor', '편집장', '세계 뉴스 후보 2개 중 하나를 고른다.'],
  ['souvenir', '기념품 가게', `출발을 지날 때 내 도시마다 ${AUG.souvenirCash}만을 받는다.`],
  ['grouptour', '단체 관광', `내 땅에 도착할 때 받는 관광 수입이 ${AUG.visitMult}배.`],
  ['housewarming', '입주 축하금', `빈 땅을 살 때마다 은행에서 ${AUG.buyCash}만을 받는다.`],
  ['lucky', '행운의 숫자', `주사위 합이 딱 ${AUG.luckySum}이면 ${AUG.luckyCash}만.`],
  ['coupon', '할인 쿠폰', `내는 통행료에서 언제나 ${AUG.couponOff}만을 뺀다. (최소 1만)`],
  ['scratch', '즉석 복권', `열쇠 칸에 도착할 때마다 ${AUG.scratchCash}만을 더 받는다.`],
  ['savings', '정기 적금', `라운드가 시작할 때마다 ${AUG.savings}만을 받는다.`],
  ['sturdy', '내진 설계', '내 건물은 태풍과 지진에 무너지지 않는다.'],
  ['coown', '공동 명의', `상대 도시 하나를 골라 그 통행료의 ${pct(AUG.coRate)}를 은행에서 받는다.`],
  ['even', '짝수의 행운', `주사위 합이 짝수면 ${AUG.evenCash}만.`],
  ['mileage', '마일리지 적립', `교통 칸에 도착할 때마다 은행에서 ${AUG.mileageCash}만을 받는다.`],
  ['research', '연구 지원금', `앞으로 증강을 얻을 때마다 ${AUG.researchCash}만을 받는다.`],
  ['buildgrant', '공사 지원금', `내 돈으로 건물을 지을 때마다 은행에서 ${AUG.buildCash}만을 받는다.`],
  ['parking', '공터 주차장', `출발을 지날 때 건물 없는 내 도시마다 ${AUG.parkingCash}만을 받는다.`],
  ['dividend', '운수 배당', `출발을 지날 때 내 교통 칸마다 ${AUG.dividendCash}만을 받는다.`],
  ['nightmarket', '야시장', `홀수 라운드에는 내 모든 도시 통행료 +${pct(AUG.nightStep)}.`],
  ['collector', '카드 수집가', `라운드가 시작할 때 들고 있는 방해 카드마다 ${AUG.collectorCash}만을 받는다.`],
  ['oddluck', '홀수의 행운', `주사위 합이 홀수면 ${AUG.oddCash}만.`],
  ['stroll', '적당한 걸음', `주사위 합이 ${AUG.strollSums[0]}이나 ${AUG.strollSums[1]}이면 ${AUG.strollCash}만.`],
  ['dawnmarket', '새벽 시장', `짝수 라운드에는 내 모든 도시 통행료 +${pct(AUG.dawnStep)}.`],
  ['luxury', '명품 거리', `땅값 ${AUG.luxuryMin}만 이상인 내 도시 통행료 +${pct(AUG.luxuryMult - 1)}.`],
  ['landrent', '땅 임대업', `건물 없는 내 도시의 통행료 ${AUG.landrentMult}배.`],
  ['allowance', '생활 지원금', `라운드가 시작할 때 현금이 ${AUG.allowanceBelow}만보다 적으면 ${AUG.allowanceCash}만을 받는다.`],
  ['royalty', '특허료', `출발을 지날 때 가진 증강마다 ${AUG.royaltyCash}만을 받는다.`],
  ['regionrep', '지역 대표', `출발을 지날 때 독점한 지역마다 ${AUG.repCash}만을 받는다.`],
  ['hotelier', '호텔 체인', `출발을 지날 때 내 호텔과 랜드마크마다 ${AUG.hotelCash}만을 받는다.`],
  ['cottage', '민박 사업', `출발을 지날 때 내 별장마다 ${AUG.cottageCash}만을 받는다.`],
  ['rescue', '구조대', `상대가 무인도에 갇힐 때마다 은행에서 ${AUG.rescueCash}만을 받는다.`],
  ['association', '건설 협회', `상대가 돈을 내고 건물을 지을 때마다 은행에서 ${AUG.assocCash}만을 받는다.`],
  ['estate', '고급 분양', `땅값 ${AUG.estateMin}만 이상인 땅을 ${pct(1 - AUG.estateOff)} 싸게 산다.`],
  ['oldtown', '구시가지 보존', `내 별장과 빌딩의 통행료 +${pct(AUG.oldtownMult - 1)}.`],
  ['megacity', '메가시티', `독점한 지역의 통행료가 ${AUG.megaMult}배 더 오른다.`],
  ['district', '지역 상권', `한 지역에 정확히 2도시면 그 지역 통행료 +${pct(AUG.districtMult - 1)}.`],
], 0);

const gold = def([
  ['autobuild', '자동 증축', '출발을 지날 때마다 내 도시 하나가 한 단계 자란다.'],
  ['investor', '투자의 귀재', `출발을 지날 때 현금의 ${pct(AUG.interest)}를 이자로 받는다. (최대 ${AUG.interestMax}만)`],
  ['hunter', '더블 헌터', `같은 눈이 2개 이상 나오면 ${AUG.doubleHunter}만.`],
  ['revenge', '앙갚음', `방해를 당하면 ${AUG.revengeCash}만과 방해 카드 1장을 받는다.`],
  ['swap', '맞교환', '한 번, 내 도시 하나를 상대의 빌딩 이하 도시와 건물째 맞바꾼다.'],
  ['materials', '건축 자재 할인', `건설비 ${pct(1 - AUG.buildOff)} 할인.`],
  ['jury', '특별 심사', `출발에서 받는 증강 후보가 ${AUG.juryChoices}개로 늘어난다.`],
  ['salary', '월급 협상', `월급이 ${AUG.salaryPlus}만 오른다.`],
  ['fortress', '철옹성', `상대가 내 도시를 인수하려면 비용을 ${AUG.fortressMult}배로 내야 한다.`],
  ['revive', '두 번째 인생', `파산을 한 번 막고 ${AUG.revive}만으로 다시 시작한다.`],
  ['worldbank', '세계 은행', `출발을 지날 때 총자산의 ${pct(AUG.bankRate)}를 받는다. (최대 ${AUG.bankMax}만)`],
  ['alley', '골목상권', `땅값 ${AUG.alleyMax}만 이하인 내 도시 통행료 ${AUG.alleyMult}배.`],
  ['doublecheck', '두 번 확인', `열쇠 카드를 ${AUG.doubleKeys}장 뽑아 1장을 고른다.`],
  ['stampfan', '도장 수집가', `여권 도장으로 받는 돈이 ${AUG.stampMult}배.`],
  ['ribbon', '개업 잔치', `호텔 개장 축하금이 ${AUG.openMult}배.`],
  ['punctual', '정시 도착', `걸어서 출발 칸에 정확히 도착하면 월급 ${AUG.exactMult}배. (날아서 도착하면 제외)`],
  ['freepass', '프리패스', `통행료 면제권 ${AUG.freePasses}장을 받는다.`],
  ['insurance', '여행자 보험', `낸 통행료의 ${pct(AUG.insurance)}를 은행이 돌려준다.`],
  ['agency', '여행사', `출발을 지날 때 내 도시가 있는 지역마다 ${AUG.agencyCash}만을 받는다.`],
  ['capital', '수도 지정', `내 도시 하나를 수도로 정한다. 통행료 ${AUG.capitalMult}배, 인수·태풍·정전이 통하지 않는다.`],
  ['suburb', '신도시 개발', '별장은 언제나 공짜로 짓는다.'],
  ['skyline', '스카이라인', `내 호텔과 랜드마크의 통행료 +${pct(AUG.skylineMult - 1)}.`],
  ['hub', '허브 공항', `내 교통 칸 하나마다 내 모든 도시 통행료 +${pct(AUG.hubStep)}.`],
  ['courier', '비밀 배송', '출발을 지날 때마다 방해 카드 1장을 받는다.'],
  ['tip', '팁 문화', `통행료를 받을 때마다 은행이 ${pct(AUG.tipRate)}를 얹어 준다.`],
  ['nonstop', '논스톱 비행', '출발을 지날 때마다 한 턴 더.'],
  ['overtake', '추월 차선', `걸어서 상대의 말을 지나칠 때마다 은행에서 ${AUG.overtakeCash}만을 받는다.`],
  ['pension', '국민 연금', `라운드가 시작할 때마다 라운드 수의 ${AUG.pensionDiv}분의 1만큼 받는다. (40라운드면 ${40 / AUG.pensionDiv}만)`],
  ['flyer', '상용 고객', `출발을 ${AUG.flyerLaps}번 지날 때마다 통행료 면제권 1장을 받는다.`],
  ['towersale', '빌딩 특가', `빌딩을 올리는 비용 ${pct(1 - AUG.towerOff)} 할인.`],
  ['broker', '부동산 중개', `상대가 빈 땅을 살 때마다 은행에서 ${AUG.brokerCash}만을 받는다.`],
  ['hotelsale', '호텔 특가', `호텔을 올리는 비용 ${pct(1 - AUG.hotelOff)} 할인.`],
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
  ['copycat', '복제', '상대가 가진 증강 3개 중 하나를 골라 이 증강 대신 갖는다. 같은 증강을 둘이 갖는 유일한 방법이다.'],
  ['immune', '방탄 여권', '상대의 방해 카드, 지뢰, 바리케이드가 통하지 않는다.'],
  ['freeland', '무혈 입성', `땅값 ${AUG.freeLandMax}만 이하인 빈 도시를 공짜로 얻는다.`],
  ['ceiling', '요금 상한제', `통행료를 한 번에 ${AUG.tollCap}만 넘게 내지 않는다. 이 상한은 물가만큼 오른다.`],
  ['charter', '전세기', `출발을 지나면 다음 턴에 굴리는 대신 원하는 칸으로 간다. (${AUG.charterEvery}라운드마다 한 번)`],
  ['bonusfloor', '덤 한 층', '내 돈으로 건물을 지을 때마다 한 단계가 공짜로 더 올라간다.'],
  ['museum', '증강 박물관', `가진 증강 하나마다 내 모든 도시 통행료 +${pct(AUG.museumStep)}.`],
], 2);

/** 바퀴 수와 상관없이 아주 드물게만 나온다 (BAL.legendOdds) */
const legend = def([
  ['timelord', '시간 여행자', `라운드마다 한 턴 더 하고, 월급이 ${AUG.timeSalary}배.`],
  ['conquest', '세계 정복', `상대의 호텔과 랜드마크도 인수할 수 있고, 인수 비용은 도시 가치의 ${pct(AUG.conquest)}만 낸다. (수도는 제외)`],
  ['phoenix', '기사회생', `파산해도 ${AUG.ghostRounds}라운드 동안 땅과 건물이 남는다. (통행료는 없다) 그 안에 상대가 내 땅을 ${AUG.ghostHits}번 밟으면 모두 갖고 ${AUG.ghostCash}만(물가만큼 증가)과 함께 되살아난다. 돈이 모자랄 때 땅을 팔지 않고 바로 파산할 수도 있다.`],
], 3);

export type AugId = (typeof silver)[number]['id'] | (typeof gold)[number]['id'] | (typeof prism)[number]['id'] | (typeof legend)[number]['id'];
export interface AugDef { id: AugId; name: string; text: string; tier: Tier }

export const AUGMENTS: readonly AugDef[] = [...silver, ...gold, ...prism, ...legend];
export const AUG_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a])) as Readonly<Record<AugId, AugDef>>;
export const AUGS_BY_TIER: readonly (readonly AugId[])[] = [0, 1, 2, 3].map((t) =>
  AUGMENTS.filter((a) => a.tier === t).map((a) => a.id));
