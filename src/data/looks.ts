/** 외형은 번호만 저장한다: [캐릭터, 몸 색, 모자(0=없음), 소품(0=없음), 이동 효과] */
export type Look = readonly [number, number, number, number, number];

export const CHARACTERS = ['탐험가', '우주인', '로봇', '펭귄', '고양이', '곰', '유령', '공룡'] as const;
export const BODY_COLORS = [
  ['산호', '#f0705a'], ['하늘', '#4fa3e0'], ['민트', '#4fc3a1'], ['레몬', '#f5c944'], ['포도', '#8d6bc7'],
  ['초콜릿', '#8b5e3c'], ['분홍', '#f29bb7'], ['숲', '#4c8a4a'], ['먹', '#46525c'], ['우유', '#f1e8d8'],
] as const;
export const HATS = ['없음', '탐험 모자', '야구 모자', '밀짚모자', '털모자', '왕관', '고깔모자', '선장 모자', '베레모'] as const;
export const PROPS = ['없음', '배낭', '카메라', '캐리어', '튜브', '풍선', '목도리', '지도', '우쿨렐레'] as const;
export const TRAILS = ['발자국', '구름', '별', '불꽃', '물방울'] as const;

export const LOOK_SIZES = [CHARACTERS.length, BODY_COLORS.length, HATS.length, PROPS.length, TRAILS.length] as const;

/** 저장소나 네트워크에서 온 값을 범위 안으로 맞춘다 */
export function fixLook(v: unknown, seat = 0): Look {
  const a = Array.isArray(v) ? v : [];
  return LOOK_SIZES.map((n, i) => {
    const x = Number(a[i]);
    return Number.isInteger(x) && x >= 0 && x < n ? x : i < 2 ? seat % n : 0;
  }) as unknown as Look;
}
/** 0 이상 1 미만 난수 함수로 아무 외형이나 */
export const randomLook = (rnd: () => number): Look => LOOK_SIZES.map((n) => Math.floor(rnd() * n)) as unknown as Look;
