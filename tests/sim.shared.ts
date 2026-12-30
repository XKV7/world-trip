import { expect, it } from 'vitest';
import { decide } from '../src/ai/policy';
import { seeded } from '../src/ai/rand';
import { MODES } from '../src/data/balance';
import { SIZE } from '../src/data/board';
import { KEYS } from '../src/data/keys';
import { actor, applyFast, legalActions, newGame, pending, sameAction } from '../src/engine/engine';
import type { GameState } from '../src/engine/types';

let over = 0;
function check(s: GameState, players: number): string | null {
  let sum = s.fund + s.bank;
  for (const p of s.players) {
    sum += p.cash;
    // 손에 든 방해 카드는 한도까지. 넘치면 반드시 버리기 창이 떠 있어야 한다
    const limit = p.augs.includes('smuggler') ? 5 : 3;
    if (p.cards.length > limit) {
      const t = pending(s);
      if (t?.k !== 'askDiscard' && !s.stack.some((x) => x.k === 'askDiscard' && s.players[x.seat] === p)) return `방해 카드 ${p.cards.length}장`;
      over++;
    }
    if (p.cash < 0 || !Number.isInteger(p.cash)) return '현금 이상 ' + p.cash;
  }
  if (sum !== 0) return '장부가 맞지 않음 ' + sum;
  if (s.fund < 0) return '기금 음수';
  for (let t = 0; t < SIZE; t++) {
    const o = s.owner[t];
    if (o >= 0 && !s.players[o].alive && !s.players[o].ghostUntil) return '파산자의 땅';
    if (s.lvl[t] < 0 || s.lvl[t] > 4 || (o < 0 && s.lvl[t] > 0)) return '건물 단계 이상';
  }
  const held = s.players.reduce((a, p) => a + p.held.length, 0);
  const inHand = s.stack.reduce((a, x) => a + (x.k === 'askKey' ? x.cards.length : 0), 0);
  if (s.deck.length + s.used.length + held + inHand !== KEYS.length) return '열쇠 카드 장수';
  if (!s.over && !legalActions(s).length) return '합법 행동 없음';
  if (!s.over && !(actor(s) >= 0 && actor(s) < players)) return '행동할 자리 없음';
  return null;
}

export function simSuite(players: number): void {
  it(`보통 AI ${players}인 1,000판: 행동마다 불변식 확인, 100라운드 안에 종료`, () => {
    let longest = 0;
    let acts = 0;
    for (let g = 0; g < 1000; g++) {
      const s = newGame({ players, mode: 'last', seed: g * 104729 + players });
      const rnd = seeded(g);
      if (g % 3 === 0) s.players[g % players].augs.push('phoenix'); // 드문 전설도 자주 겪게
      if (g % 3 === 1) s.players[g % players].augs.push('conquest');
      while (!s.over) {
        const a = decide(s, rnd, g % 2 === 0);
        if (!legalActions(s).some((x) => sameAction(x, a))) throw new Error(`판 ${g}: AI가 불법 행동 ${JSON.stringify(a)}`);
        applyFast(s, a);
        const bad = check(s, players);
        if (bad) throw new Error(`판 ${g} 라운드 ${s.round}: ${bad} (${JSON.stringify(a)})`);
        if (++acts > 1e8) throw new Error('끝나지 않음');
      }
      longest = Math.max(longest, s.round);
    }
    expect(over).toBeGreaterThan(0); // 실제로 넘친 적이 있어야 확인한 것이다
    expect(longest).toBeLessThanOrEqual(MODES.last.rounds);
  }, 120_000);
}
