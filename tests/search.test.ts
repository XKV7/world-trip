import { describe, expect, it } from 'vitest';
import { seeded } from '../src/ai/rand';
import { decide } from '../src/ai/policy';
import { search } from '../src/ai/search';
import { applyFast, legalActions, newGame, sameAction } from '../src/engine/engine';

describe('어려움 AI', () => {
  it('항상 합법 행동을 고르고 원래 상태를 건드리지 않는다', () => {
    for (let g = 0; g < 4; g++) {
      const s = newGame({ players: 2 + (g % 3), mode: 'r15', seed: g + 1 });
      const rnd = seeded(g + 9);
      for (let i = 0; i < 160 && !s.over; i++) {
        const before = JSON.stringify(s);
        const a = search(s, rnd, { ms: 1e9, sims: 24, rounds: 3 });
        expect(JSON.stringify(s)).toBe(before);
        expect(legalActions(s).some((x) => sameAction(x, a))).toBe(true);
        applyFast(s, a);
      }
    }
  });
  it('진짜 난수와 열쇠 순서, 상대 카드 내용이 달라도 결정이 같다 (숨은 정보를 보지 않는다)', () => {
    let s = newGame({ players: 2, mode: 'r30', seed: 77 });
    const rnd = seeded(3);
    let n = 0;
    for (let game = 78; n < 25; ) {
      if (s.over) s = newGame({ players: 2, mode: 'r30', seed: game++ }); // 일찍 끝나면 다음 판에서 이어 센다
      if (s.cur === 0 && s.players[0].alive && legalActions(s).length > 1) {
        const t = structuredClone(s);
        t.rng ^= 0x5a5a5a;
        t.deck.reverse();
        t.players[1].cards = t.players[1].cards.map(() => 'mine');
        const b = { ms: 1e9, sims: 60, rounds: 3 };
        expect(search(t, seeded(n), b)).toEqual(search(s, seeded(n), b));
        n++;
      }
      applyFast(s, decide(s, rnd));
    }
    expect(n).toBe(25);
  });
});
