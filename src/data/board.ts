import { KEY_NAME } from './names';

export type TileKind =
  | 'start' | 'city' | 'transport' | 'key' | 'trap' | 'lab'
  | 'tax' | 'jail' | 'fund' | 'fee' | 'space';

export interface Tile { kind: TileKind; name: string; region: number; price: number }

export const REGIONS: readonly string[] = [
  '동남아 항구',
  '메콩강',
  '남아시아',
  '동아프리카',
  '서남아프리카',
  '실크로드',
  '북아프리카',
  '안데스',
  '중미 카리브',
  '남아메리카',
  '발칸반도',
  '동유럽',
  '남유럽',
  '인도양 섬',
  '중동',
  '동남아 휴양',
  '오세아니아',
  '북미 서부',
  '북유럽',
  '알프스',
  '북미 동부',
  '서유럽',
  '동아시아 항구',
  '동아시아',
];

/** 윗변과 아랫변에 34칸씩, 옆변에 16칸씩, 모서리 4칸. 지역 하나는 한 변 안에 모여 있다. */
export const BOARD: readonly Tile[] = [
  { kind: 'start', name: '출발', region: -1, price: 0 },
  { kind: 'city', name: '하노이', region: 0, price: 6 },
  { kind: 'city', name: '프놈펜', region: 0, price: 8 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '마닐라', region: 0, price: 10 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '비엔티안', region: 1, price: 8 },
  { kind: 'transport', name: '고속열차', region: -1, price: 25 },
  { kind: 'city', name: '루앙프라방', region: 1, price: 10 },
  { kind: 'city', name: '양곤', region: 1, price: 12 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '카트만두', region: 2, price: 10 },
  { kind: 'city', name: '콜롬보', region: 2, price: 12 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '뭄바이', region: 2, price: 14 },
  { kind: 'lab', name: '증강 연구소', region: -1, price: 0 },
  { kind: 'city', name: '캄팔라', region: 3, price: 13 },
  { kind: 'city', name: '잔지바르', region: 3, price: 15 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '나이로비', region: 3, price: 17 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '다카르', region: 4, price: 15 },
  { kind: 'city', name: '라고스', region: 4, price: 17 },
  { kind: 'city', name: '케이프타운', region: 4, price: 19 },
  { kind: 'tax', name: '세금', region: -1, price: 0 },
  { kind: 'city', name: '타슈켄트', region: 5, price: 18 },
  { kind: 'city', name: '알마티', region: 5, price: 20 },
  { kind: 'city', name: '바쿠', region: 5, price: 22 },
  { kind: 'city', name: '튀니스', region: 6, price: 20 },
  { kind: 'city', name: '카사블랑카', region: 6, price: 22 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '카이로', region: 6, price: 24 },
  { kind: 'city', name: '라파스', region: 7, price: 23 },
  { kind: 'city', name: '키토', region: 7, price: 25 },
  { kind: 'city', name: '보고타', region: 7, price: 27 },
  { kind: 'jail', name: '무인도', region: -1, price: 0 },
  { kind: 'city', name: '파나마', region: 8, price: 26 },
  { kind: 'city', name: '아바나', region: 8, price: 28 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '멕시코시티', region: 8, price: 30 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '리마', region: 9, price: 29 },
  { kind: 'city', name: '산티아고', region: 9, price: 31 },
  { kind: 'city', name: '상파울루', region: 9, price: 33 },
  { kind: 'transport', name: '크루즈', region: -1, price: 25 },
  { kind: 'city', name: '소피아', region: 10, price: 32 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '부쿠레슈티', region: 10, price: 34 },
  { kind: 'city', name: '베오그라드', region: 10, price: 36 },
  { kind: 'city', name: '부다페스트', region: 11, price: 34 },
  { kind: 'city', name: '바르샤바', region: 11, price: 36 },
  { kind: 'city', name: '프라하', region: 11, price: 38 },
  { kind: 'fund', name: '복지기금', region: -1, price: 0 },
  { kind: 'city', name: '아테네', region: 12, price: 37 },
  { kind: 'city', name: '리스본', region: 12, price: 39 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '로마', region: 12, price: 41 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '세이셸', region: 13, price: 40 },
  { kind: 'city', name: '모리셔스', region: 13, price: 42 },
  { kind: 'city', name: '몰디브', region: 13, price: 44 },
  { kind: 'transport', name: '여객기', region: -1, price: 25 },
  { kind: 'city', name: '암만', region: 14, price: 43 },
  { kind: 'city', name: '이스탄불', region: 14, price: 45 },
  { kind: 'city', name: '두바이', region: 14, price: 47 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '방콕', region: 15, price: 46 },
  { kind: 'city', name: '발리', region: 15, price: 48 },
  { kind: 'city', name: '싱가포르', region: 15, price: 50 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '오클랜드', region: 16, price: 49 },
  { kind: 'fee', name: '기금 납부', region: -1, price: 0 },
  { kind: 'city', name: '멜버른', region: 16, price: 51 },
  { kind: 'city', name: '시드니', region: 16, price: 53 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '밴쿠버', region: 17, price: 52 },
  { kind: 'city', name: '시애틀', region: 17, price: 54 },
  { kind: 'city', name: 'LA', region: 17, price: 56 },
  { kind: 'lab', name: '증강 연구소', region: -1, price: 0 },
  { kind: 'city', name: '헬싱키', region: 18, price: 55 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '오슬로', region: 18, price: 57 },
  { kind: 'city', name: '스톡홀름', region: 18, price: 59 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '인스브루크', region: 19, price: 58 },
  { kind: 'city', name: '제네바', region: 19, price: 60 },
  { kind: 'city', name: '취리히', region: 19, price: 62 },
  { kind: 'space', name: '우주여행', region: -1, price: 0 },
  { kind: 'city', name: '시카고', region: 20, price: 60 },
  { kind: 'city', name: '토론토', region: 20, price: 62 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '뉴욕', region: 20, price: 64 },
  { kind: 'transport', name: '우주왕복선', region: -1, price: 25 },
  { kind: 'city', name: '베를린', region: 21, price: 63 },
  { kind: 'city', name: '파리', region: 21, price: 65 },
  { kind: 'city', name: '런던', region: 21, price: 67 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '부산', region: 22, price: 67 },
  { kind: 'city', name: '오사카', region: 22, price: 69 },
  { kind: 'city', name: '홍콩', region: 22, price: 71 },
  { kind: 'city', name: '상하이', region: 23, price: 71 },
  { kind: 'city', name: '도쿄', region: 23, price: 73 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '서울', region: 23, price: 80 },
];

export const SIZE = 104;
export const JAIL = 35;
export const FUND = 52;
export const SPACE = 87;

const ids = (f: (t: Tile) => boolean): readonly number[] =>
  BOARD.map((t, i) => (f(t) ? i : -1)).filter((i) => i >= 0);

export const CORNERS: readonly number[] = [0, JAIL, FUND, SPACE];
export const CITIES = ids((t) => t.kind === 'city');
export const TRANSPORTS = ids((t) => t.kind === 'transport');
/** 지역별 칸 번호 */
export const REGION_TILES: readonly (readonly number[])[] = REGIONS.map((_, r) => ids((t) => t.region === r));

export const tileByName = (name: string): number => {
  const i = BOARD.findIndex((t) => t.name === name);
  if (i < 0) throw new Error('칸 없음: ' + name);
  return i;
};
