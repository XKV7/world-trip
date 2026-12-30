import { describe, expect, it } from 'vitest';
import { AUGMENTS, AUGS_BY_TIER } from '../src/data/augments';
import { BOARD, CITIES, FUND, JAIL, REGION_TILES, REGIONS, SPACE, TRANSPORTS } from '../src/data/board';
import { DISRUPT_IDS, NEWS_IDS } from '../src/data/disrupts';
import { KEYS } from '../src/data/keys';

const count = (k: string): number => BOARD.filter((t) => t.kind === k).length;

describe('데이터', () => {
  it('보드는 84칸, 도시 54, 교통 4', () => {
    expect(BOARD).toHaveLength(84);
    expect(CITIES).toHaveLength(54);
    expect(TRANSPORTS).toHaveLength(4);
    expect([BOARD[0].kind, BOARD[JAIL].kind, BOARD[FUND].kind, BOARD[SPACE].kind]).toEqual(['start', 'jail', 'fund', 'space']);
    expect([JAIL, FUND, SPACE]).toEqual([28, 42, 70]);
    expect([count('lab'), count('tax'), count('fee')]).toEqual([2, 1, 1]);
    expect(count('city') + count('transport') + count('key') + count('trap') + 8).toBe(84);
  });
  it('지역 18개가 도시 3개씩', () => {
    expect(REGIONS).toHaveLength(18);
    for (const r of REGION_TILES) expect(r).toHaveLength(3);
    expect(new Set(CITIES.map((t) => BOARD[t].name)).size).toBe(54);
  });
  it('열쇠 34장: 이동 12, 받기 11, 내기 7, 보관 4', () => {
    expect(KEYS).toHaveLength(34);
    const n = (g: string): number => KEYS.filter((k) => k.group === g).length;
    expect([n('이동'), n('받기'), n('내기'), n('보관')]).toEqual([12, 11, 7, 4]);
    expect(new Set(KEYS.map((k) => k.id)).size).toBe(34);
  });
  it('증강 61종: 실버 23, 골드 22, 프리즘 15, 전설 1', () => {
    expect(AUGMENTS).toHaveLength(61);
    expect(AUGS_BY_TIER.map((t) => t.length)).toEqual([23, 22, 15, 1]);
    expect(new Set(AUGMENTS.map((a) => a.id)).size).toBe(61);
  });
  it('방해 7종, 뉴스 6종', () => {
    expect(DISRUPT_IDS).toHaveLength(7);
    expect(NEWS_IDS).toHaveLength(6);
  });
});
