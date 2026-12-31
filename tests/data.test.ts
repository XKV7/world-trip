import { describe, expect, it } from 'vitest';
import { AUGMENTS, AUGS_BY_TIER } from '../src/data/augments';
import { BOARD, CITIES, FUND, JAIL, REGION_TILES, REGIONS, SIZE, SPACE, TRANSPORTS } from '../src/data/board';
import { DISRUPT_IDS, NEWS_IDS } from '../src/data/disrupts';
import { KEYS } from '../src/data/keys';
import { LANDMARKS, LIMIT, landmark } from '../src/view/landmarks';
import { REGION_COLORS } from '../src/view/palette';

const count = (k: string): number => BOARD.filter((t) => t.kind === k).length;

describe('데이터', () => {
  it('보드는 154칸, 도시 108, 교통 4', () => {
    expect(BOARD).toHaveLength(SIZE);
    expect(SIZE).toBe(154);
    expect(CITIES).toHaveLength(108);
    expect(TRANSPORTS).toHaveLength(4);
    expect([BOARD[0].kind, BOARD[JAIL].kind, BOARD[FUND].kind, BOARD[SPACE].kind]).toEqual(['start', 'jail', 'fund', 'space']);
    expect([JAIL, FUND, SPACE]).toEqual([52, 77, 129]);
    expect([count('lab'), count('tax'), count('fee')]).toEqual([4, 2, 2]);
    expect(count('city') + count('transport') + count('key') + count('trap') + 12).toBe(154);
    // 마주 보는 변의 칸 수가 같아야 네모가 된다
    expect([FUND - JAIL, SIZE - SPACE]).toEqual([25, 25]);
    expect(SPACE - FUND).toBe(JAIL);
  });
  it('지역 36개가 도시 3개씩', () => {
    expect(REGIONS).toHaveLength(36);
    for (const r of REGION_TILES) {
      expect(r).toHaveLength(3);
      // 지역 이름을 한 변에 인쇄하므로 모서리를 넘지 않는다
      expect(new Set(r.map((t) => [JAIL, FUND, SPACE].filter((c) => t > c).length)).size).toBe(1);
    }
    expect(REGION_COLORS).toHaveLength(36);
    expect(new Set(REGION_COLORS).size).toBe(36);
    expect(new Set(CITIES.map((t) => BOARD[t].name)).size).toBe(108);
  });
  it('랜드마크 108종: 도시마다 하나씩, 모두 다르고 옆 칸을 넘지 않는다', () => {
    const names = CITIES.map((t) => BOARD[t].name);
    expect(Object.keys(LANDMARKS).sort()).toEqual([...names].sort());
    const shapes = names.map((n) => {
      const g = landmark(n);
      const b = g.boundingBox!;
      // 칸 폭 1, 랜드마크가 된 건물은 1.18배로 커진다
      expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), n).toBeLessThanOrEqual(LIMIT + 1e-4);
      expect(b.max.y, n).toBeGreaterThan(0.4);
      return Array.from(g.getAttribute('position').array.slice(0, 6000), (v) => v.toFixed(3)).join();
    });
    expect(LIMIT * 1.18).toBeLessThan(0.5);
    expect(new Set(shapes).size).toBe(108);
  });
  it('열쇠 34장: 이동 12, 받기 11, 내기 7, 보관 4', () => {
    expect(KEYS).toHaveLength(34);
    const n = (g: string): number => KEYS.filter((k) => k.group === g).length;
    expect([n('이동'), n('받기'), n('내기'), n('보관')]).toEqual([12, 11, 7, 4]);
    expect(new Set(KEYS.map((k) => k.id)).size).toBe(34);
  });
  it('증강 115종: 실버 64, 골드 32, 프리즘 16 (4:2:1), 전설 3', () => {
    expect(AUGMENTS).toHaveLength(115);
    expect(AUGS_BY_TIER.map((t) => t.length)).toEqual([64, 32, 16, 3]);
    expect(new Set(AUGMENTS.map((a) => a.id)).size).toBe(115);
  });
  it('방해 7종, 뉴스 6종', () => {
    expect(DISRUPT_IDS).toHaveLength(7);
    expect(NEWS_IDS).toHaveLength(6);
  });
});
