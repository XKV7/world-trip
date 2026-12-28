import { KEY_NAME } from './names';

export type TileKind =
  | 'start' | 'city' | 'transport' | 'key' | 'trap' | 'lab'
  | 'tax' | 'jail' | 'fund' | 'fee' | 'space';

export interface Tile { kind: TileKind; name: string; region: number; price: number }

export const REGIONS: readonly string[] = [
  '동남아 항구',
  '남아시아',
  '동아프리카',
  '서남아프리카',
  '실크로드',
  '북아프리카',
  '중미 카리브',
  '남아메리카',
  '동유럽',
  '남유럽',
  '중동',
  '동남아 휴양',
  '오세아니아',
  '북미 서부',
  '북유럽',
  '북미 동부',
  '서유럽',
  '동아시아',
];

export const BOARD: readonly Tile[] = [
  { kind: 'start', name: '출발', region: -1, price: 0 },
  { kind: 'city', name: '하노이', region: 0, price: 6 },
  { kind: 'city', name: '프놈펜', region: 0, price: 8 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '마닐라', region: 0, price: 10 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '카트만두', region: 1, price: 9 },
  { kind: 'transport', name: '고속열차', region: -1, price: 25 },
  { kind: 'city', name: '콜롬보', region: 1, price: 11 },
  { kind: 'city', name: '뭄바이', region: 1, price: 13 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '캄팔라', region: 2, price: 12 },
  { kind: 'city', name: '잔지바르', region: 2, price: 14 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '나이로비', region: 2, price: 16 },
  { kind: 'lab', name: '증강 연구소', region: -1, price: 0 },
  { kind: 'city', name: '다카르', region: 3, price: 15 },
  { kind: 'city', name: '라고스', region: 3, price: 17 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '케이프타운', region: 3, price: 19 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '타슈켄트', region: 4, price: 18 },
  { kind: 'city', name: '알마티', region: 4, price: 20 },
  { kind: 'city', name: '바쿠', region: 4, price: 22 },
  { kind: 'tax', name: '세금', region: -1, price: 0 },
  { kind: 'city', name: '튀니스', region: 5, price: 21 },
  { kind: 'city', name: '카사블랑카', region: 5, price: 23 },
  { kind: 'city', name: '카이로', region: 5, price: 25 },
  { kind: 'jail', name: '무인도', region: -1, price: 0 },
  { kind: 'city', name: '파나마', region: 6, price: 24 },
  { kind: 'city', name: '아바나', region: 6, price: 26 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '멕시코시티', region: 6, price: 28 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '리마', region: 7, price: 28 },
  { kind: 'city', name: '산티아고', region: 7, price: 30 },
  { kind: 'city', name: '상파울루', region: 7, price: 32 },
  { kind: 'transport', name: '크루즈', region: -1, price: 25 },
  { kind: 'city', name: '부다페스트', region: 8, price: 32 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '바르샤바', region: 8, price: 34 },
  { kind: 'city', name: '프라하', region: 8, price: 36 },
  { kind: 'fund', name: '복지기금', region: -1, price: 0 },
  { kind: 'city', name: '아테네', region: 9, price: 36 },
  { kind: 'city', name: '리스본', region: 9, price: 38 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '로마', region: 9, price: 40 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '암만', region: 10, price: 40 },
  { kind: 'city', name: '이스탄불', region: 10, price: 42 },
  { kind: 'transport', name: '여객기', region: -1, price: 25 },
  { kind: 'city', name: '두바이', region: 10, price: 44 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '방콕', region: 11, price: 44 },
  { kind: 'city', name: '발리', region: 11, price: 46 },
  { kind: 'city', name: '싱가포르', region: 11, price: 48 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '오클랜드', region: 12, price: 48 },
  { kind: 'fee', name: '기금 납부', region: -1, price: 0 },
  { kind: 'city', name: '멜버른', region: 12, price: 50 },
  { kind: 'city', name: '시드니', region: 12, price: 52 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '밴쿠버', region: 13, price: 52 },
  { kind: 'city', name: '시애틀', region: 13, price: 54 },
  { kind: 'city', name: 'LA', region: 13, price: 56 },
  { kind: 'lab', name: '증강 연구소', region: -1, price: 0 },
  { kind: 'city', name: '헬싱키', region: 14, price: 56 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '오슬로', region: 14, price: 58 },
  { kind: 'city', name: '스톡홀름', region: 14, price: 60 },
  { kind: 'space', name: '우주여행', region: -1, price: 0 },
  { kind: 'city', name: '시카고', region: 15, price: 60 },
  { kind: 'city', name: '토론토', region: 15, price: 62 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '뉴욕', region: 15, price: 64 },
  { kind: 'transport', name: '우주왕복선', region: -1, price: 25 },
  { kind: 'city', name: '베를린', region: 16, price: 64 },
  { kind: 'city', name: '파리', region: 16, price: 66 },
  { kind: 'city', name: '런던', region: 16, price: 68 },
  { kind: 'key', name: KEY_NAME, region: -1, price: 0 },
  { kind: 'city', name: '상하이', region: 17, price: 70 },
  { kind: 'city', name: '도쿄', region: 17, price: 72 },
  { kind: 'trap', name: '방해', region: -1, price: 0 },
  { kind: 'city', name: '서울', region: 17, price: 80 },
];

export const SIZE = 84;
export const JAIL = 28;
export const FUND = 42;
export const SPACE = 70;

const ids = (f: (t: Tile) => boolean): readonly number[] =>
  BOARD.map((t, i) => (f(t) ? i : -1)).filter((i) => i >= 0);

export const CITIES = ids((t) => t.kind === 'city');
export const TRANSPORTS = ids((t) => t.kind === 'transport');
/** 지역별 칸 번호 */
export const REGION_TILES: readonly (readonly number[])[] = REGIONS.map((_, r) => ids((t) => t.region === r));

export const tileByName = (name: string): number => {
  const i = BOARD.findIndex((t) => t.name === name);
  if (i < 0) throw new Error('칸 없음: ' + name);
  return i;
};
