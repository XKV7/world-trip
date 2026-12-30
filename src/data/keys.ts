import { BOARD, FUND, JAIL, SPACE, tileByName } from './board';

export type KeyEffect =
  | { k: 'go'; tile: number }
  | { k: 'jail' }
  | { k: 'back'; steps: number }
  | { k: 'tour' }
  | { k: 'gain'; amount: number }
  | { k: 'each'; amount: number }
  | { k: 'perCity'; amount: number }
  | { k: 'fine'; amount: number }
  | { k: 'perBuilding'; costs: readonly [number, number, number] }
  | { k: 'halfSale' }
  | { k: 'keepEscape' }
  | { k: 'keepPass' };

export type KeyGroup = '이동' | '받기' | '내기' | '보관';
export interface KeyCard { id: string; group: KeyGroup; title: string; text: string; fx: KeyEffect }

const go = (id: string, title: string, text: string, tile: number): KeyCard =>
  ({ id, group: '이동', title, text, fx: { k: 'go', tile } });

/** 34장. 문구는 모두 이 게임을 위해 새로 썼다. */
export const KEYS: readonly KeyCard[] = [
  go('goStart', '집에 두고 온 여권', '여권을 놓고 왔다! 출발로 돌아가 월급부터 챙긴다.', 0),
  { id: 'goJail', group: '이동', title: '엉뚱한 배표', text: '배를 잘못 탔다. 무인도에 내린다. 월급은 없다.', fx: { k: 'jail' } },
  go('goSpace', '별 보러 갈래?', '발사장 견학 초대장. 우주여행 칸으로 간다.', SPACE),
  go('goFund', '나눔의 날', '복지기금 칸으로 가서 모인 돈을 받는다.', FUND),
  go('goSeoul', '한강 라면 약속', '친구가 물 올려놨다. 서울로 간다.', tileByName('서울')),
  go('goTokyo', '벚꽃 개화 알림', '지금 아니면 1년을 기다린다. 도쿄로 간다.', tileByName('도쿄')),
  go('goParis', '갓 구운 크루아상', '냄새에 이끌려 파리로 간다.', tileByName('파리')),
  go('goPlane', '탑승구 마감 5분 전', '여객기 칸으로 전력 질주한다.', tileByName('여객기')),
  go('goCruise', '바다 위의 뷔페', '크루즈 칸으로 간다.', tileByName('크루즈')),
  { id: 'back2', group: '이동', title: '신발 끈이 풀렸다', text: '뒤로 2칸 물러난다.', fx: { k: 'back', steps: 2 } },
  { id: 'back3', group: '이동', title: '지도를 거꾸로 봤다', text: '뒤로 3칸 물러난다.', fx: { k: 'back', steps: 3 } },
  { id: 'tour', group: '이동', title: '80분간의 세계일주', text: '한 바퀴 돌아 제자리로. 월급, 증강, 복지기금을 모두 챙긴다.', fx: { k: 'tour' } },

  { id: 'peace', group: '받기', title: '싸움 말리기 대장', text: '국경 다툼을 말로 풀었다. 상금 30만.', fx: { k: 'gain', amount: 30 } },
  { id: 'lotto', group: '받기', title: '주머니 속 복권', text: '작년 겨울 외투에서 당첨 복권이 나왔다. 20만.', fx: { k: 'gain', amount: 20 } },
  { id: 'race', group: '받기', title: '낙타 경주 1등', text: '아무도 안 건 낙타가 이겼다. 10만.', fx: { k: 'gain', amount: 10 } },
  { id: 'scholar', group: '받기', title: '공부하는 여행자', text: '장학금 10만을 받는다.', fx: { k: 'gain', amount: 10 } },
  { id: 'pension', group: '받기', title: '차곡차곡 연금', text: '연금 5만이 들어왔다.', fx: { k: 'gain', amount: 5 } },
  { id: 'birthday', group: '받기', title: '오늘은 내 생일', text: '상대마다 선물값 10만을 준다.', fx: { k: 'each', amount: 10 } },
  { id: 'party', group: '받기', title: '옥상 잔치', text: '상대마다 회비 5만을 낸다.', fx: { k: 'each', amount: 5 } },
  { id: 'busking', group: '받기', title: '광장의 즉석 공연', text: '모자에 동전이 가득 찼다. 15만.', fx: { k: 'gain', amount: 15 } },
  { id: 'photo', group: '받기', title: '노을 사진 대상', text: '여행 사진 공모전에서 1등. 상금 25만.', fx: { k: 'gain', amount: 25 } },
  { id: 'wallet', group: '받기', title: '돌아온 지갑', text: '잃어버린 지갑을 누가 맡겨 놨다. 20만.', fx: { k: 'gain', amount: 20 } },
  { id: 'postcard', group: '받기', title: '우리 동네 엽서', text: '내 도시마다 엽서가 팔려 4만씩 받는다. (최대 40만)', fx: { k: 'perCity', amount: 4 } },

  { id: 'hospital', group: '내기', title: '길거리 음식 배탈', text: '병원비 5만을 낸다.', fx: { k: 'fine', amount: 5 } },
  { id: 'speeding', group: '내기', title: '오토바이 과속', text: '벌금 5만을 낸다.', fx: { k: 'fine', amount: 5 } },
  { id: 'study', group: '내기', title: '어학연수 등록', text: '유학비 10만을 낸다.', fx: { k: 'fine', amount: 10 } },
  { id: 'repair', group: '내기', title: '지붕에서 물이 샌다', text: '수리비: 별장 3만, 빌딩 6만, 호텔 이상 12만씩.', fx: { k: 'perBuilding', costs: [3, 6, 12] } },
  { id: 'guard', group: '내기', title: '밤마다 순찰', text: '방범비: 별장 1만, 빌딩 3만, 호텔 이상 5만씩.', fx: { k: 'perBuilding', costs: [1, 3, 5] } },
  { id: 'incomeTax', group: '내기', title: '세무서에서 온 편지', text: '소득세: 별장 3만, 빌딩 5만, 호텔 이상 10만씩.', fx: { k: 'perBuilding', costs: [3, 5, 10] } },
  { id: 'halfSale', group: '내기', title: '눈물의 급매', text: '가장 비싼 내 도시를 가치의 절반에 은행으로 넘긴다.', fx: { k: 'halfSale' } },

  { id: 'escape1', group: '보관', title: '조명탄', text: '무인도 탈출권. 갇혔을 때 쓰면 바로 풀려난다.', fx: { k: 'keepEscape' } },
  { id: 'escape2', group: '보관', title: '고무보트', text: '무인도 탈출권. 갇혔을 때 쓰면 바로 풀려난다.', fx: { k: 'keepEscape' } },
  { id: 'pass1', group: '보관', title: '단골 도장 카드', text: '통행료 우대권. 통행료를 한 번 내지 않는다.', fx: { k: 'keepPass' } },
  { id: 'pass2', group: '보관', title: '귀빈 초대장', text: '통행료 우대권. 통행료를 한 번 내지 않는다.', fx: { k: 'keepPass' } },
];

export const KEY_BY_ID: Readonly<Record<string, KeyCard>> = Object.fromEntries(KEYS.map((k) => [k.id, k]));
export const keyTarget = (c: KeyCard): string =>
  c.fx.k === 'go' ? BOARD[c.fx.tile].name : c.fx.k === 'jail' ? BOARD[JAIL].name : '';
