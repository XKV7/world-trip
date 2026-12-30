import { BAL } from './balance';

export const DISRUPT_IDS = ['mine', 'barricade', 'blackout', 'typhoon', 'seize', 'exile', 'pickpocket'] as const;
export type DisruptId = (typeof DISRUPT_IDS)[number];
/** 무엇을 고르는 카드인가 */
export type AimKind = 'tile' | 'city' | 'building' | 'player';

export const DISRUPTS: Readonly<Record<DisruptId, { name: string; aim: AimKind; text: string }>> = {
  mine: { name: '지뢰', aim: 'tile', text: `칸에 묻는다. 밟은 상대가 현금 ${BAL.mineRate * 100}%(최대 ${BAL.mineMax}만)를 나에게 낸다.` },
  barricade: { name: '바리케이드', aim: 'tile', text: '칸에 세운다. 지나가던 상대가 그 자리에 멈춘다.' },
  blackout: { name: '정전', aim: 'city', text: `상대 도시의 통행료가 ${BAL.blackoutRounds}라운드 동안 0이 된다.` },
  typhoon: { name: '태풍', aim: 'building', text: '상대 건물을 한 단계 무너뜨린다.' },
  seize: { name: '주사위 압수', aim: 'player', text: '상대는 다음 턴에 주사위를 1개만 굴린다.' },
  exile: { name: '강제 추방', aim: 'player', text: '상대를 무인도로 보낸다.' },
  pickpocket: { name: '소매치기', aim: 'player', text: `상대 현금 ${BAL.pickRate * 100}%(최대 ${BAL.pickMax}만)를 훔친다.` },
};

export const NEWS_IDS = ['festival', 'strike', 'quake', 'snow', 'aid', 'holiday'] as const;
export type NewsId = (typeof NEWS_IDS)[number];
export const NEWS: Readonly<Record<NewsId, { name: string; regional: boolean; text: string }>> = {
  festival: { name: '축제', regional: true, text: '다음 뉴스까지 이 지역 통행료 2배' },
  strike: { name: '파업', regional: true, text: '다음 뉴스까지 이 지역 통행료 0' },
  quake: { name: '지진', regional: true, text: '이 지역 건물이 모두 한 단계 무너진다' },
  snow: { name: '폭설', regional: false, text: '이번 라운드는 모두 주사위 1개' },
  aid: { name: '국제 원조', regional: false, text: `총자산 꼴찌에게 ${BAL.aid}만` },
  holiday: { name: '황금연휴', regional: false, text: `모두 ${BAL.holiday}만씩 받는다` },
};
