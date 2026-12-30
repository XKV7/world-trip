import { describe, expect, it } from 'vitest';
import { AUGMENTS, AUGS_BY_TIER } from '../src/data/augments';
import { BOARD, CITIES, FUND, JAIL, REGION_TILES, REGIONS, SIZE, SPACE, TRANSPORTS } from '../src/data/board';
import { DISRUPT_IDS, NEWS_IDS } from '../src/data/disrupts';
import { KEYS } from '../src/data/keys';
import { LANDMARKS } from '../src/view/models';
import { REGION_COLORS } from '../src/view/palette';

const count = (k: string): number => BOARD.filter((t) => t.kind === k).length;

describe('데이터', () => {
  it('보드는 104칸, 도시 72, 교통 4', () => {
    expect(BOARD).toHaveLength(SIZE);
    expect(SIZE).toBe(104);
    expect(CITIES).toHaveLength(72);
    expect(TRANSPORTS).toHaveLength(4);
    expect([BOARD[0].kind, BOARD[JAIL].kind, BOARD[FUND].kind, BOARD[SPACE].kind]).toEqual(['start', 'jail', 'fund', 'space']);
    expect([JAIL, FUND, SPACE]).toEqual([35, 52, 87]);
    expect([count('lab'), count('tax'), count('fee')]).toEqual([2, 1, 1]);
    expect(count('city') + count('transport') + count('key') + count('trap') + 8).toBe(104);
    // 마주 보는 변의 칸 수가 같아야 네모가 된다
    expect([FUND - JAIL, SIZE - SPACE]).toEqual([17, 17]);
    expect(SPACE - FUND).toBe(JAIL);
  });
  it('지역 24개가 도시 3개씩', () => {
    expect(REGIONS).toHaveLength(24);
    for (const r of REGION_TILES) {
      expect(r).toHaveLength(3);
      // 지역 이름을 한 변에 인쇄하므로 모서리를 넘지 않는다
      expect(new Set(r.map((t) => [JAIL, FUND, SPACE].filter((c) => t > c).length)).size).toBe(1);
    }
    expect(LANDMARKS).toHaveLength(24);
    expect(REGION_COLORS).toHaveLength(24);
    expect(new Set(CITIES.map((t) => BOARD[t].name)).size).toBe(72);
  });
  it('열쇠 34장: 이동 12, 받기 11, 내기 7, 보관 4', () => {
    expect(KEYS).toHaveLength(34);
    const n = (g: string): number => KEYS.filter((k) => k.group === g).length;
    expect([n('이동'), n('받기'), n('내기'), n('보관')]).toEqual([12, 11, 7, 4]);
    expect(new Set(KEYS.map((k) => k.id)).size).toBe(34);
  });
  it('증강 87종: 실버 40, 골드 28, 프리즘 16, 전설 3', () => {
    expect(AUGMENTS).toHaveLength(87);
    expect(AUGS_BY_TIER.map((t) => t.length)).toEqual([40, 28, 16, 3]);
    expect(new Set(AUGMENTS.map((a) => a.id)).size).toBe(87);
  });
  it('방해 7종, 뉴스 6종', () => {
    expect(DISRUPT_IDS).toHaveLength(7);
    expect(NEWS_IDS).toHaveLength(6);
  });
});
