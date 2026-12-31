import { afterAll, describe, expect, it as vit } from 'vitest';
import { AUG_BY_ID, AUGMENTS, type AugId } from '../src/data/augments';
import { AUG, BAL } from '../src/data/balance';
import { BOARD, FUND, JAIL, REGION_TILES, SPACE } from '../src/data/board';
import { buildCost, clone, hasMonopoly, inflation, landCost, sellGain, takeoverCost, tollFor, tollOf, swapTargets, upgrade, valueAt, visitCash } from '../src/engine/calc';
import { cardTargets, applyFast, newGame } from '../src/engine/engine';
import { decide } from '../src/ai/policy';
import { seeded } from '../src/ai/rand';
import type { GameState, Task } from '../src/engine/types';
import { aug, mk, own, play, Play, region, S0, S1, S2, S3, S4, T } from './helpers';

const tested = new Set<AugId>();
const it = (id: AugId, f: () => void): void => { tested.add(id); vit(`${AUG_BY_ID[id].name}`, f); };

/** 증강 선택 창을 띄우고 이 증강을 고른다 */
function take(s: GameState, id: AugId): Play {
  const t: Task = { k: 'askAug', seat: 0, why: 'lab', choices: [id], rerolled: false };
  s.stack.push(t);
  return play(s).do({ t: 'aug', i: 0 });
}
const withAug = (id: AugId, players = 2, cash = 1000): GameState => { const s = mk(players, cash); aug(s, 0, id); return s; };

describe('증강 실버', () => {
  it('salary', () => { expect(play(withAug('salary')).land(1).got('salary')).toBe(BAL.salary + AUG.salaryPlus); });
  it('materials', () => {
    const s = withAug('materials');
    expect(buildCost(s.players[0], T('서울'), 0, 1)).toBe(30);
    expect(buildCost(s.players[1], T('서울'), 0, 1)).toBe(40);
    const g = play(s).land(T('서울')).do({ t: 'buy', lvl: 1 });
    expect(g.p[0].cash).toBe(1000 - 80 - 30);
  });
  it('regular', () => {
    const g = play(withAug('regular')).land(T('서울')).do({ t: 'buy', lvl: 0 });
    expect(g.p[0].cash).toBe(940);
  });
  it('insurance', () => {
    const s = withAug('insurance');
    own(s, 1, '서울', 1);
    const g = play(s).land(T('서울'));
    expect(g.got('toll')).toBe(S1);
    expect(g.got('insurance', 0)).toBe(Math.round(S1 * AUG.insurance));
    expect(g.p[1].cash).toBe(1000 + S1);
  });
  it('emergency', () => { expect(take(mk(), 'emergency').p[0].cash).toBe(1070); });
  it('escape', () => {
    const g = play(withAug('escape')).land(28);
    expect(g.p[0].pos).toBe(28);
    expect(g.p[0].jailed).toBe(false);
  });
  it('tycoon', () => {
    const s = withAug('tycoon');
    own(s, 0, '고속열차'); own(s, 0, '크루즈');
    expect(tollOf(s, T('고속열차'))).toBe(28);
  });
  it('smuggler', () => {
    const g = take(mk(), 'smuggler');
    expect(g.p[0].cards).toHaveLength(2);
    g.s.players[0].cards = ['mine', 'mine', 'mine', 'mine'];
    g.land(13);
    expect(g.p[0].cards).toHaveLength(5);
    expect(g.k).not.toBe('askDiscard');
  });
  it('taxfree', () => {
    for (const t of [T('세금'), T('기금 납부')]) expect(play(withAug('taxfree')).land(t).p[0].cash).toBe(1000);
    for (const c of ['hospital', 'speeding', 'study', 'repair', 'guard', 'incomeTax']) {
      const s = withAug('taxfree');
      own(s, 0, '서울', 3);
      expect(play(s).key(c).p[0].cash).toBe(1000);
    }
  });
  it('freepass', () => {
    const g = take(mk(), 'freepass');
    expect(g.p[0].passes).toBe(AUG.freePasses);
    own(g.s, 1, '서울', 3);
    g.land(T('서울')).do({ t: 'toll', how: 'pass' });
    expect(g.p[0].cash).toBe(1000);
    expect(g.p[0].passes).toBe(AUG.freePasses - 1);
  });
  it('meal', () => {
    expect(play(withAug('meal')).key('peace').p[0].cash).toBe(1045);
    const g = play(withAug('meal', 3)).key('birthday');
    expect(g.p.map((p) => p.cash)).toEqual([1030, 990, 990]);
  });
  it('used', () => {
    const s = withAug('used');
    expect(sellGain(s.players[0], T('서울'), 0)).toBe(60);
    expect(sellGain(s.players[1], T('서울'), 0)).toBe(40);
  });
  it('raiser', () => {
    const s = withAug('raiser');
    s.fund = 40; s.bank -= 40;
    const g = play(s).land(FUND);
    expect(g.p[0].cash).toBe(1060);
    expect(g.s.fund).toBe(0);
  });
  it('chain', () => {
    const g = play(withAug('chain')).card('seize', { seat: 1 }).card('pickpocket', { seat: 1 });
    expect(g.s.cardsUsed).toBe(2);
    g.s.players[0].cards.push('exile');
    expect(g.legal().some((a) => a.t === 'card')).toBe(false);
  });
  it('punctual', () => {
    expect(play(withAug('punctual')).land(0).got('salary')).toBe(BAL.salary * AUG.exactMult);
    expect(play(withAug('punctual')).land(1).got('salary')).toBe(BAL.salary);
    // 날아서 내리면 3배가 아니다
    const s = withAug('punctual');
    aug(s, 0, 'teleport');
    s.players[0].pos = 50;
    expect(play(s).do({ t: 'teleport', tile: 0 }).got('salary')).toBe(BAL.salary);
  });
  it('alley', () => {
    const s = withAug('alley');
    own(s, 0, '알마티', 1); own(s, 0, '바쿠', 1);
    expect(tollOf(s, T('알마티'))).toBe(AUG.alleyMult * Math.round(BOARD[T('알마티')].price * BAL.toll[1]));
    expect(tollOf(s, T('바쿠'))).toBe(Math.round(BOARD[T('바쿠')].price * BAL.toll[1])); // 20만 넘는 땅에는 안 붙는다
  });
  it('doublecheck', () => {
    const g = play(withAug('doublecheck')).key('hospital', 'peace');
    expect(g.k).toBe('askKey');
    g.do({ t: 'key', i: 1 });
    expect(g.p[0].cash).toBe(1030);
    expect(g.s.used).toEqual(expect.arrayContaining(['hospital', 'peace']));
  });
});

describe('증강 골드', () => {
  it('reroll', () => {
    const g = play(withAug('reroll')).roll(1, 2, 4);
    expect(g.k).toBe('dice');
    g.do({ t: 'reroll' });
    expect(g.has('dice')).toHaveLength(2);
    expect(g.has('diceDone')).toHaveLength(1); // 한 턴에 한 번뿐
    expect(g.p[0].rerollAt).toBe(1 + AUG.rerollEvery);
  });
  it('nudge', () => {
    const g = play(withAug('nudge'));
    g.s.players[0].pos = 1;
    g.roll(1, 2, 4).do({ t: 'nudge', d: 1 });
    expect(g.p[0].pos).toBe(9);
    expect(g.p[0].nudgeAt).toBe(1 + AUG.nudgeEvery);
  });
  it('immune', () => {
    const s = withAug('immune');
    s.dev[10] = { kind: 'barricade', seat: 1 };
    s.dev[14] = { kind: 'mine', seat: 1 };
    const g = play(s).land(14, [1, 2, 6]);
    expect(g.p[0].pos).toBe(14);
    expect(g.got('mine')).toBe(0);
    const e = mk(); aug(e, 1, 'immune'); own(e, 1, '서울', 1);
    e.players[0].cards = ['blackout', 'typhoon', 'seize'];
    expect(play(e).legal().filter((a) => a.t === 'card')).toHaveLength(0);
  });
  it('landlord', () => {
    const s = withAug('landlord');
    own(s, 0, '서울', 1);
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * AUG.landlord));
  });
  it('negotiator', () => {
    const s = withAug('negotiator');
    own(s, 1, '서울', 0);
    expect(takeoverCost(s, 0, T('서울'))).toBe(112);
    expect(play(s).land(T('서울')).do({ t: 'takeover' }).p[1].cash).toBe(1000 + 24 + 112);
  });
  it('fortress', () => {
    const s = mk(); aug(s, 1, 'fortress'); own(s, 1, '서울');
    expect(takeoverCost(s, 0, T('서울'))).toBe(80 * BAL.takeover * AUG.fortressMult);
    const g = play(s).land(T('서울')).do({ t: 'takeover' });
    expect(g.p.map((p) => p.cash)).toEqual([1000 - S0 - 320, 1000 + S0 + 320]); // 두 배 값은 주인이 받는다
    aug(s, 0, 'negotiator');
    expect(takeoverCost(s, 0, T('서울'))).toBe(224); // 협상가와 겹치면 곱한다
    s.players[0].cash = 200;
    expect(play(s).land(T('서울')).has('notice')[0].code).toBe('takeoverCash');
  });
  it('attraction', () => {
    const s = mk(); aug(s, 1, 'attraction'); own(s, 1, '고속열차');
    expect(play(s).land(T('고속열차')).p[1].cash).toBe(1000 + 6 + 12);
  });
  it('autobuild', () => {
    const s = withAug('autobuild');
    own(s, 0, '하노이'); own(s, 0, '서울', 1);
    const g = play(s).land(3);
    expect(g.s.lvl[T('서울')]).toBe(2);
    expect(g.s.lvl[T('하노이')]).toBe(0);
  });
  it('investor', () => {
    expect(play(withAug('investor', 2, 100)).land(1).got('interest')).toBe(30); // (100+100)×15%
    expect(play(withAug('investor')).land(1).got('interest')).toBe(50);
  });
  it('hunter', () => {
    expect(play(withAug('hunter')).roll(2, 2, 5).got('hunter')).toBe(12);
    expect(play(withAug('hunter')).roll(1, 2, 5).got('hunter')).toBe(0);
  });
  it('miner', () => {
    const s = mk(); aug(s, 1, 'miner');
    s.dev[8] = { kind: 'mine', seat: 1 };
    expect(play(s).land(8).got('mine')).toBe(100);
    s.players[0].cash = 100;
    expect(play(s).land(8).got('mine')).toBe(40);
  });
  it('longhaul', () => {
    expect(play(withAug('longhaul')).roll(6, 5, 2).got('longhaul')).toBe(15);
    expect(play(withAug('longhaul')).roll(6, 5, 1).got('longhaul')).toBe(0);
  });
  it('shorthaul', () => {
    expect(play(withAug('shorthaul')).roll(1, 3, 4).got('shorthaul')).toBe(15);
    const one = withAug('shorthaul'); one.players[0].seized = true;
    expect(play(one).roll(3).got('shorthaul')).toBe(0);
  });
  it('district', () => {
    const s = withAug('district');
    own(s, 0, '서울', 1);
    expect(tollOf(s, T('서울'))).toBe(S1);
    own(s, 0, '도쿄');
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * AUG.districtMult));
    own(s, 0, '상하이');
    expect(tollOf(s, T('서울'))).toBe(2 * S1); // 독점이면 상권 보너스 없음
  });
  it('revenge', () => {
    const s = mk(); aug(s, 1, 'revenge');
    const g = play(s).card('seize', { seat: 1 });
    expect(g.p[1].cash).toBe(1015);
    expect(g.p[1].cards).toHaveLength(1);
    const m = withAug('revenge'); m.dev[8] = { kind: 'mine', seat: 1 };
    expect(play(m).land(8).got('revenge')).toBe(15);
    const b = withAug('revenge'); b.dev[4] = { kind: 'barricade', seat: 1 };
    expect(play(b).land(8).got('revenge')).toBe(15);
  });
  it('premium', () => {
    const s = mk(); aug(s, 1, 'premium'); own(s, 1, '서울');
    const g = play(s).land(T('서울')).do({ t: 'takeover' });
    expect(g.p[1].cash).toBe(1000 + 24 + 160 + 80);
  });
  it('runway', () => {
    const g = play(withAug('runway'));
    g.s.players[0].pos = 1;
    g.roll(2, 2, 5).do({ t: 'runway', on: true });
    expect(g.p[0].pos).toBe(13);
    expect(play(withAug('runway')).roll(1, 2, 5).has('diceDone')).toHaveLength(1);
  });
});

describe('증강 프리즘', () => {
  it('earlymono', () => {
    const s = withAug('earlymono');
    own(s, 0, '서울', 1); own(s, 0, '도쿄');
    expect(tollOf(s, T('서울'))).toBe(2 * S1);
    expect(hasMonopoly(s, region('서울'), 0)).toBe(true);
  });
  it('landmark', () => {
    const s = withAug('landmark');
    own(s, 0, '서울', 3);
    const g = play(s).land(T('서울')).do({ t: 'build', lvl: 4 });
    expect(g.got('visit')).toBe(Math.min(BAL.visitMax, Math.round(S3 * BAL.visitRate)));
    expect(g.p[0].cash).toBe(1000 - 120 + g.got('visit'));
    expect(tollOf(g.s, T('서울'))).toBe(S4);
    const n = mk(); own(n, 0, '서울', 3);
    expect(play(n).land(T('서울')).has('notice')[0].code).toBe('maxed');
  });
  vit('랜드마크 증강은 빈 땅에서도, 모두에게 열린 뒤에도 한 번에 랜드마크까지 짓는다', () => {
    for (const round of [1, BAL.landmarkFrom]) {
      const s = withAug('landmark', 2, 5000);
      s.round = round;
      expect(play(s).land(T('서울')).do({ t: 'buy', lvl: 4 }).s.lvl[T('서울')]).toBe(4);
    }
  });
  it('revive', () => {
    const s = withAug('revive', 2, 10);
    own(s, 1, '서울', 3); own(s, 0, '하노이');
    const g = play(s).land(T('서울'));
    expect(g.p[0]).toMatchObject({ alive: true, cash: 120, banned: ['revive'], augs: [] });
    expect(g.p[1].cash).toBe(20);
    expect(g.s.owner[T('하노이')]).toBe(0);
    // 다시 후보에 나오지 않는다
    for (let i = 0; i < 400; i++) {
      const q = play(g.s);
      q.s.rng = i * 977;
      q.s.players[0].laps = 5;
      q.s.stack.push({ k: 'askAug', seat: 0, why: 'lab', choices: ['salary'], rerolled: false });
      q.do({ t: 'augReroll' });
      expect((q.s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices).not.toContain('revive');
    }
  });
  it('nonstop', () => {
    const g = play(withAug('nonstop')).land(3);
    expect(g.p[0].extra).toBe(true);
  });
  it('freeland', () => {
    const s = withAug('freeland');
    expect(landCost(s.players[0], T('LA'))).toBe(0);
    expect(landCost(s.players[0], T('서울'))).toBe(80); // 상한보다 비싼 땅
    expect(landCost(s.players[0], T('고속열차'))).toBe(25);
    expect(play(s).land(T('LA')).do({ t: 'buy', lvl: 0 }).p[0].cash).toBe(1000);
  });
  it('teleport', () => {
    const s = withAug('teleport');
    s.players[0].pos = 10;
    const g = play(s).do({ t: 'teleport', tile: 3 });
    expect(g.got('salary')).toBe(BAL.salary); // 앞으로 가는 이동이라 출발을 지난다
    expect(g.p[0].teleportAt).toBe(1 + AUG.teleportEvery);
    const w = withAug('teleport'); w.players[0].teleportAt = 1 + AUG.teleportEvery;
    w.round = AUG.teleportEvery;
    expect(play(w).legal().some((a) => a.t === 'teleport')).toBe(false);
    w.round++;
    expect(play(w).legal().some((a) => a.t === 'teleport')).toBe(true);
  });
  it('fourth', () => {
    const g = play(withAug('fourth'));
    g.s.players[0].pos = 1;
    g.roll(1, 2, 4, 6);
    expect(g.k).toBe('dice');
    expect(g.legal()).toHaveLength(4);
    g.do({ t: 'drop', i: 0 });
    expect(g.p[0].pos).toBe(13);
  });
  it('proxy', () => {
    const s = withAug('proxy');
    own(s, 1, '서울', 3);
    const g = play(s).land(T('서울'));
    expect(g.k).toBe('askToll'); // 자동이 아니라 선택
    g.do({ t: 'toll', how: 'proxy' });
    expect(g.p.map((p) => p.cash)).toEqual([1000, 1000 + S3]);
    expect(g.p[0].proxyAt).toBe(1 + AUG.proxyEvery);
  });
  it('editor', () => {
    const s = mk(3);
    aug(s, 0, 'editor'); aug(s, 2, 'editor');
    s.players[2].cash = 900;
    s.round = 3;
    s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    s.cur = 2;
    const g = play(s);
    g.s.players[2].pos = 13;
    g.roll(1, 2, 4); // 20번 방해 칸
    expect(g.k).toBe('askNews');
    const t = g.s.stack.at(-1) as Extract<Task, { k: 'askNews' }>;
    expect(t.seat).toBe(2); // 총자산이 낮은 쪽
    expect(t.cands).toHaveLength(2);
    expect(t.cands[0].id).not.toBe(t.cands[1].id);
    g.do({ t: 'news', i: 1 });
    expect(g.has('news')[0].id).toBe(t.cands[1].id);
  });
  it('jury', () => {
    const g = play(withAug('jury')).land(3);
    expect((g.s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices).toHaveLength(5);
    const lab = play(withAug('jury')).land(15);
    expect((lab.s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices).toHaveLength(3);
  });
  it('coown', () => {
    const s = mk(3);
    own(s, 1, '서울', 1);
    const g = take(s, 'coown').do({ t: 'co', tile: T('서울') });
    expect(g.p[0].co).toBe(T('서울'));
    g.land(SPACE); // 0번 턴 넘기기
    g.s.cur = 2; g.s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    g.land(T('서울'));
    expect(g.got('coown', 0)).toBe(Math.round(S1 * AUG.coRate));
    g.do({ t: 'takeover' });
    expect(g.p[0].co).toBe(-1); // 주인이 바뀌면 끝
  });
});

vit('상대 도시가 없으면 공동 명의는 생긴 뒤 첫 상대 턴 시작에 고른다', () => {
  const g = take(mk(), 'coown');
  expect(g.p[0].co).toBe(-2);
  expect(g.k).toBe('askTurn');
  own(g.s, 1, '서울');
  g.land(13);
  expect(g.s.cur).toBe(1);
  expect(g.k).toBe('askCo');
  expect((g.s.stack.at(-1) as Extract<Task, { k: 'askCo' }>).seat).toBe(0);
});

vit('증강: 시작 때 1개, 최대 8개, 중복 없음, 가득 차면 30만', () => {
  const s = newGame({ players: 3, mode: 'r30', seed: 9 });
  const g = play(s);
  for (let i = 0; i < 3; i++) g.do({ t: 'aug', i: 0 });
  expect(g.p.every((p) => p.augs.length === 1)).toBe(true);
  const full = mk();
  full.players[0].augs = ['escape', 'meal', 'raiser', 'chain', 'alley', 'used', 'taxfree', 'tycoon'];
  expect(play(full).land(15).p[0].cash).toBe(1030);
});

describe('증강 전설', () => {
  it('timelord', () => {
    const s = withAug('timelord');
    expect(play(s).land(1).got('salary')).toBe(BAL.salary * AUG.timeSalary);
    aug(s, 0, 'salary');
    expect(play(s).land(1).got('salary')).toBe((BAL.salary + AUG.salaryPlus) * AUG.timeSalary);
    s.players[0].augs = ['timelord'];
    own(s, 0, 'LA'); own(s, 0, '파리');
    const g = play(s).land(T('LA')); // 내 땅
    while (g.k !== 'askTurn') g.do({ t: 'pass' });
    expect([g.s.cur, g.s.round, g.p[0].twiceAt]).toEqual([0, 1, 1]); // 한 번 더
    expect(g.has('extra').map((e) => e.why)).toEqual(['twice']);
    g.land(T('파리'));
    while (g.k !== 'askTurn') g.do({ t: 'pass' });
    expect(g.s.cur).toBe(1); // 라운드마다 한 번뿐
    g.land(T('파리')).do({ t: 'pass' });
    expect([g.s.cur, g.s.round, g.p[0].twiceAt]).toEqual([0, 2, 1]); // 다음 라운드에 다시 쓸 수 있다
  });
  it('conquest', () => {
    const s = withAug('conquest', 3, 5000);
    own(s, 1, '서울', 4); own(s, 1, '하노이');
    const value = valueAt(T('서울'), 4);
    const worth = Math.round(value * AUG.conquest);
    expect(takeoverCost(s, 0, T('서울'))).toBe(worth);
    expect(takeoverCost(s, 2, T('서울'))).toBe(value * BAL.takeover);
    const g = play(s).land(T('서울')).do({ t: 'takeover' });
    expect([g.s.owner[T('서울')], g.s.lvl[T('서울')], g.got('takeover', 1)]).toEqual([0, 4, worth]);
    // 증강이 없으면 호텔부터 인수할 수 없고, 수도는 세계 정복도 막는다
    s.cur = 2;
    expect(play(s).land(T('서울')).k).not.toBe('askTakeover');
    s.cur = 0;
    s.players[1].cap = T('서울');
    expect(play(s).land(T('서울')).has('notice').some((n) => n.code === 'capital')).toBe(true);
    s.players[1].cap = -1;
    aug(s, 0, 'negotiator'); // 협상가와 겹쳐도 그대로
    expect(takeoverCost(s, 0, T('서울'))).toBe(worth);
    aug(s, 1, 'fortress');
    expect(takeoverCost(s, 0, T('서울'))).toBe(Math.round(value * AUG.conquest * AUG.fortressMult));
  });
  /** 0번이 서울 통행료를 못 내고 파산한 직후 */
  const broke = (players: number): Play => {
    const s = withAug('phoenix', players, 1000);
    s.mode = 'last';
    s.players[0].cash = 5;
    own(s, 0, '하노이', 3); own(s, 0, '파리'); own(s, 0, '크루즈'); own(s, 1, '서울', 4);
    return play(s).land(T('서울'));
  };
  /** 1번이 이 칸을 밟는다 */
  const visit = (g: Play, tile: number): Play => {
    g.s.cur = 1;
    g.s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    g.land(tile);
    return g.k === 'askAug' ? g.do({ t: 'aug', i: 0 }) : g;
  };
  it('phoenix', () => {
    for (const n of [2, 3]) {
      const g = broke(n);
      expect(g.s.over).toBeNull(); // 한 명만 남아도 기다린다
      expect(g.p[0]).toMatchObject({ alive: false, cash: 0, ghostUntil: 1 + AUG.ghostRounds });
      expect(g.p[1].cash).toBe(1005); // 채권자는 현금만 받는다
      expect([g.s.owner[T('하노이')], g.s.lvl[T('하노이')], tollOf(g.s, T('하노이'))]).toEqual([0, 3, 0]);
      for (const t of ['하노이', '파리', '크루즈']) {
        expect(g.p[0].alive).toBe(false);
        visit(g, T(t));
        expect(g.k).not.toBe('askTakeover');
      }
      expect([g.got('toll'), g.got('takeover')]).toEqual([0, 0]);
      expect(g.p[0]).toMatchObject({ alive: true, ghostUntil: 0, out: 0, augs: ['phoenix'] });
      expect(g.got('comeback', 0)).toBe(Math.round(AUG.ghostCash * inflation(g.s.round, g.s.mode)));
      expect([g.s.owner[T('하노이')], g.s.lvl[T('하노이')], g.has('comeback').length]).toEqual([0, 3, 1]);
      expect(tollOf(g.s, T('하노이'))).toBeGreaterThan(0);
    }
  });
  vit('기사회생을 기다리는 동안 땅은 카드, 지진, 맞교환이 건드리지 못한다', () => {
    const g = broke(3);
    const s = g.s;
    s.cur = 1;
    for (const c of ['typhoon', 'blackout'] as const) expect(cardTargets(s, c).some((a) => a.t === 'card' && a.tile === T('하노이'))).toBe(false);
    expect(swapTargets(s, 1).take).toEqual([]);
    s.stack = [{ k: 'endTurn' }, { k: 'askNews', seat: 1, cands: [{ id: 'quake', region: region('하노이') }] }];
    expect(play(s).do({ t: 'news', i: 0 }).s.lvl[T('하노이')]).toBe(3);
  });
  vit('기한 안에 세 번 밟히지 않으면 땅이 사라지고, 한 명만 남았으면 끝난다', () => {
    for (const n of [2, 3]) {
      const g = broke(n);
      const last = g.p[0].ghostUntil;
      const next = (round: number): Play => {
        const s = clone(g.s);
        s.round = round; s.cur = s.order[n - 1]; s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
        return play(s).land(20);
      };
      expect(next(last - 1).s.owner[T('하노이')]).toBe(0);
      const e = next(last);
      expect(e.s.owner[T('하노이')]).toBe(-1);
      expect(e.has('ghostEnd')).toHaveLength(1);
      expect(e.s.over?.winners ?? null).toEqual(n === 2 ? [1] : null);
    }
  });
  vit('기사회생이 있으면 땅을 팔지 않고 바로 파산할 수 있다', () => {
    const s = withAug('phoenix', 3);
    s.players[0].cash = 100;
    for (const t of ['하노이', '파리', '런던', '도쿄']) own(s, 0, t, 3);
    own(s, 1, '서울', 4);
    const g = play(s).land(T('서울'));
    expect([g.k, g.legal().some((a) => a.t === 'fall')]).toEqual(['debt', true]);
    g.do({ t: 'fall' });
    expect(g.p[0]).toMatchObject({ alive: false, cash: 0 });
    expect([g.p[1].cash, g.s.lvl[T('도쿄')], g.s.cur]).toEqual([1100, 3, 1]);
    s.players[0].augs = [];
    expect(play(s).land(T('서울')).legal().some((a) => a.t === 'fall')).toBe(false);
  });
  vit('남의 차례에 낼 돈이 모자랄 때도 팔지 않고 파산할 수 있다', () => {
    for (const has of [true, false]) {
      const s = mk(2, 1000);
      if (has) aug(s, 0, 'phoenix');
      s.players[0].cash = 1;
      s.cur = 1;
      own(s, 0, '파리', 3);
      s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
      const g = play(s).key('birthday');
      if (!has) { expect(g.s.lvl[T('파리')]).toBe(2); continue; }
      expect([g.k, g.s.lvl[T('파리')]]).toEqual(['debt', 3]);
      const sold = play(clone(g.s)).do({ t: 'sell', tile: T('파리') });
      expect([sold.s.lvl[T('파리')], sold.p[0].alive]).toEqual([2, true]);
      g.do({ t: 'fall' });
      expect([g.p[0].alive, g.s.owner[T('파리')], g.s.lvl[T('파리')]]).toEqual([false, 0, 3]);
    }
  });
  vit('땅이 하나도 없으면 기사회생을 기다리지 않는다', () => {
    const s = withAug('phoenix');
    s.players[0].cash = 5;
    own(s, 1, '서울', 4);
    expect(play(s).land(T('서울')).s.over?.winners).toEqual([1]);
  });
});

vit('전설은 후보 한 장마다 0.1%로 나온다', () => {
  let n = 0;
  let all = 0;
  for (let i = 0; i < 30000; i++) {
    const g = newGame({ players: 2, mode: 'r30', seed: i * 7919 });
    for (const a of (g.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices) { all++; if (AUG_BY_ID[a].tier === 3) n++; }
  }
  expect(n / all).toBeGreaterThan(0.0007);
  expect(n / all).toBeLessThan(0.0013);
});

vit('시작 증강도 4:2:1로 나오고, 복제는 없고, 다시 뽑기는 한 번', () => {
  const n = [0, 0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const g = play(newGame({ players: 2, mode: 'r30', seed: i }));
    const c = (g.s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices;
    expect(new Set(c).size).toBe(3);
    for (const a of c) n[AUG_BY_ID[a].tier]++;
    expect(c).not.toContain('copycat');
    g.do({ t: 'augReroll' });
    expect(g.legal().some((a) => a.t === 'augReroll')).toBe(false);
  }
  BAL.tiers.forEach((v, t) => expect(Math.abs((100 * n[t]) / 1200 - v)).toBeLessThan(4));
});

describe('증강 추가분', () => {
  it('villa', () => {
    const s = withAug('villa');
    own(s, 0, '서울', 1); own(s, 0, '도쿄', 2); own(s, 1, '파리', 1);
    const base = clone(s);
    base.players[0].augs = [];
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * AUG.villaMult));
    expect(tollOf(s, T('도쿄'))).toBe(tollOf(base, T('도쿄')));
    expect(tollOf(s, T('서울'), 0, 0)).toBe(S0); // 미리보기의 다른 단계에는 안 붙는다
  });
  it('transit', () => {
    const s = withAug('transit');
    own(s, 1, '크루즈'); own(s, 1, '서울');
    expect(play(s).land(T('크루즈')).p[0].cash).toBe(1000);
    expect(play(s).land(T('서울')).got('toll')).toBe(24);
  });
  it('island', () => {
    const s = withAug('island');
    s.players[0].jailed = true; s.players[0].pos = 28;
    s.stack = [{ k: 'turn', seat: 0, extra: false }, { k: 'askDiscard', seat: 1 }];
    s.players[1].cards = ['mine', 'mine', 'mine', 'mine'];
    const g = play(s).do({ t: 'discard', card: 'mine' });
    expect(g.k).toBe('askTurn');
    expect(g.got('island', 0)).toBe(AUG.islandCash);
    g.roll(1, 2, 4);
    expect(g.got('island', 0)).toBe(AUG.islandCash);
  });
  it('subscriber', () => {
    const s = withAug('subscriber');
    s.round = 3; s.cur = 1; s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    const g = play(s).land(20);
    expect(g.has('news')).toHaveLength(1);
    expect(g.got('subscriber', 0)).toBe(AUG.newsCash);
    expect(g.got('subscriber', 1)).toBe(0);
  });
  it('saboteur', () => {
    const g = play(withAug('saboteur')).card('mine', { tile: 5 });
    expect(g.got('saboteur', 0)).toBe(AUG.cardCash);
  });
  it('plusone', () => {
    const s = withAug('plusone', 2, 5000);
    own(s, 0, '서울', 2); own(s, 0, '도쿄', 1);
    const g = play(s).land(T('서울')).do({ t: 'build', lvl: 3 });
    expect(g.s.lvl[T('도쿄')]).toBe(2);
    const h = withAug('plusone', 2, 5000);
    own(h, 0, '서울', 0); own(h, 0, '도쿄', 1);
    expect(play(h).land(T('서울')).do({ t: 'build', lvl: 2 }).s.lvl[T('도쿄')]).toBe(1);
  });
  it('buzz', () => {
    const s = withAug('buzz');
    own(s, 0, '서울', 1);
    s.cur = 1;
    const g = play(s).land(T('서울'));
    expect(g.got('toll')).toBe(S1); // 이번 통행료에는 안 붙는다
    expect(tollOf(g.s, T('서울'))).toBe(Math.round(S1 * (1 + AUG.buzzStep)));
    g.s.buzz[T('서울')] = AUG.buzzMax;
    expect(tollOf(g.s, T('서울'))).toBe(Math.round(S1 * (1 + AUG.buzzStep * AUG.buzzMax)));
    if (g.k === 'askTakeover') g.do({ t: 'takeover' });
    expect(g.s.buzz).toEqual({});
  });
  it('tollgate', () => {
    const s = withAug('tollgate');
    const t = own(s, 0, '크루즈');
    s.cur = 1;
    expect(play(s).land(t + 2).got('tollgate', 0)).toBe(AUG.gateCash);
    expect(play(s).land(t).got('tollgate', 0)).toBe(0); // 멈추면 통행료만
    s.cur = 0;
    expect(play(s).land(t + 2).got('tollgate', 0)).toBe(0);
  });
  it('underdog', () => {
    const s = withAug('underdog', 3);
    own(s, 1, '서울', 1);
    s.players[0].cash = 900;
    const g = play(s).land(T('서울'));
    expect(g.got('toll')).toBe(Math.round(S1 * (1 - AUG.underdogOff)));
    s.players[2].cash = 500;
    expect(play(s).land(T('서울')).got('toll')).toBe(S1);
  });
  it('swap', () => {
    const s = mk(3);
    own(s, 0, '하노이', 3); own(s, 1, '서울', 2); own(s, 2, '도쿄', 3); own(s, 2, '파리', 0);
    s.players[2].cap = T('파리');
    const g = take(s, 'swap');
    expect(g.legal()).toEqual([{ t: 'pass' }, { t: 'swap', give: T('하노이'), take: T('서울') }]); // 호텔, 수도는 제외
    g.do({ t: 'swap', give: T('하노이'), take: T('서울') });
    expect([g.s.owner[T('서울')], g.s.lvl[T('서울')], g.s.owner[T('하노이')], g.s.lvl[T('하노이')]]).toEqual([0, 2, 1, 3]);
    expect(g.p[0].swap).toBe(false);
    expect(g.k).toBe('askTurn');
  });
  it('capital', () => {
    const s = mk();
    own(s, 0, '서울', 1); own(s, 0, '도쿄', 1);
    const g = take(s, 'capital').do({ t: 'cap', tile: T('서울') });
    expect(tollOf(g.s, T('서울'))).toBe(S1 * AUG.capitalMult);
    g.s.cur = 1;
    expect(cardTargets(g.s, 'typhoon')).toEqual([{ t: 'card', card: 'typhoon', tile: T('도쿄') }]);
    expect(cardTargets(g.s, 'blackout')).toHaveLength(1);
    g.land(T('서울'));
    expect(g.k).not.toBe('askTakeover');
    expect(g.has('notice').some((n) => n.code === 'capital')).toBe(true);
  });
  it('globe', () => {
    const s = withAug('globe');
    for (let r = 0; r < AUG.globeRegions - 1; r++) own(s, 0, REGION_TILES[r][0], 1);
    const before = tollOf(s, REGION_TILES[0][0]);
    own(s, 0, REGION_TILES[17][0], 1);
    expect(tollOf(s, REGION_TILES[0][0])).toBeCloseTo(before * AUG.globeMult, -0.3);
  });
  it('agency', () => {
    const s = withAug('agency');
    own(s, 0, '서울'); own(s, 0, '도쿄'); own(s, 0, '파리'); own(s, 0, '크루즈');
    expect(play(s).land(1).got('agency', 0)).toBe(2 * AUG.agencyCash);
  });
  it('copycat', () => {
    const s = mk(3);
    aug(s, 0, 'salary'); aug(s, 1, 'salary', 'emergency'); aug(s, 2, 'fortress');
    const g = take(s, 'copycat');
    const t = g.s.stack.at(-1) as Extract<Task, { k: 'askAug' }>;
    expect(t.choices.slice().sort()).toEqual(['emergency', 'fortress']); // 이미 가진 것은 빠진다
    g.do({ t: 'aug', i: t.choices.indexOf('emergency') });
    expect(g.p[0].augs).toEqual(['salary', 'emergency']);
    expect(g.p[0].cash).toBe(1070);
    expect(g.p[1].augs).toEqual(['salary', 'emergency']);
    expect(take(mk(), 'copycat').p[0].cash).toBe(1030); // 복제할 것이 없으면
  });
  it('vip', () => {
    const s = withAug('vip');
    for (let i = 0; i < 60; i++) {
      s.rng = i;
      s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
      const c = (play(s).land(15).s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices;
      expect(c.every((a) => AUG_BY_ID[a].tier > 0)).toBe(true);
    }
  });
});

describe('새 증강 24종', () => {
  it('souvenir', () => {
    const s = withAug('souvenir');
    own(s, 0, '서울'); own(s, 0, '파리'); own(s, 0, '크루즈');
    expect(play(s).land(1).got('souvenir', 0)).toBe(2 * AUG.souvenirCash);
  });
  it('stampfan', () => {
    const s = withAug('stampfan');
    s.players[0].stamps = (1 << (BAL.stampSet - 1)) - 1;
    const g = play(s).land(T('서울'));
    expect(g.got('stamp')).toBe(BAL.stampCash * AUG.stampMult);
    expect(g.got('stampSet')).toBe(BAL.stampSetCash * AUG.stampMult);
  });
  it('grouptour', () => {
    const s = withAug('grouptour');
    own(s, 0, '서울', 1);
    const plain = mk();
    own(plain, 0, '서울', 1);
    expect(visitCash(s, T('서울'))).toBe(visitCash(plain, T('서울')) * AUG.visitMult);
    expect(play(s).land(T('서울')).got('visit')).toBe(visitCash(s, T('서울')));
  });
  it('housewarming', () => {
    const g = play(withAug('housewarming')).land(T('서울'));
    expect(g.got('housewarming')).toBe(0);
    expect(g.do({ t: 'buy', lvl: 0 }).got('housewarming', 0)).toBe(AUG.buyCash);
  });
  it('ribbon', () => {
    expect(play(withAug('ribbon', 2, 5000)).land(T('서울')).do({ t: 'buy', lvl: 3 }).got('open')).toBe(BAL.openCash * AUG.openMult);
  });
  it('lucky', () => {
    expect(play(withAug('lucky')).land(20, [2, 3, 5]).got('lucky', 0)).toBe(AUG.luckyCash);
    expect(play(withAug('lucky')).land(20, [1, 3, 5]).got('lucky', 0)).toBe(0);
  });
  it('coupon', () => {
    const s = withAug('coupon');
    own(s, 1, '서울', 1);
    const g = play(s).land(T('서울'));
    expect(g.got('toll')).toBe(S1 - AUG.couponOff);
    expect(g.has('augUse').map((e) => e.id)).toEqual(['coupon']);
  });
  it('scratch', () => { expect(play(withAug('scratch')).key('peace').got('scratch', 0)).toBe(AUG.scratchCash); });
  it('savings', () => {
    const s = withAug('savings');
    s.cur = 1;
    s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    expect(play(s).land(20).got('savings', 0)).toBe(AUG.savings);
  });
  it('sturdy', () => {
    const s = withAug('sturdy');
    own(s, 0, '서울', 2); own(s, 1, '도쿄', 2);
    s.cur = 1;
    expect(cardTargets(s, 'typhoon')).toEqual([]);
    expect(cardTargets(s, 'blackout')).toHaveLength(1);
    s.stack = [{ k: 'endTurn' }, { k: 'askNews', seat: 1, cands: [{ id: 'quake', region: region('서울') }] }];
    const g = play(s).do({ t: 'news', i: 0 });
    expect([g.s.lvl[T('서울')], g.s.lvl[T('도쿄')]]).toEqual([2, 1]);
  });
  it('suburb', () => {
    const g = play(withAug('suburb')).land(T('서울')).do({ t: 'buy', lvl: 1 });
    expect([g.s.lvl[T('서울')], g.p[0].cash]).toEqual([1, 920]);
    const s = withAug('suburb');
    const all = mk().players[0];
    expect(buildCost(s.players[0], T('서울'), 0, 3)).toBe(buildCost(all, T('서울'), 1, 3));
  });
  it('skyline', () => {
    const s = withAug('skyline');
    own(s, 0, '서울', 3);
    expect(tollOf(s, T('서울'))).toBe(Math.round(S3 * AUG.skylineMult));
    s.lvl[T('서울')] = 2;
    expect(tollOf(s, T('서울'))).toBe(S2);
  });
  it('hub', () => {
    const s = withAug('hub');
    own(s, 0, '서울', 1); own(s, 0, '크루즈'); own(s, 0, '고속열차');
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * (1 + 2 * AUG.hubStep)));
  });
  it('corner', () => {
    // 출발에서는 통과 증강을 고른 뒤에 받는다
    expect(play(withAug('corner')).land(0).do({ t: 'aug', i: 0 }).got('corner', 0)).toBe(AUG.cornerCash);
    for (const t of [JAIL, FUND, SPACE]) expect(play(withAug('corner')).land(t).got('corner', 0)).toBe(AUG.cornerCash);
    expect(play(withAug('corner')).land(10).got('corner', 0)).toBe(0);
  });
  it('courier', () => { expect(play(withAug('courier')).land(1).p[0].cards).toHaveLength(1); });
  it('tip', () => {
    const s = withAug('tip');
    own(s, 0, '서울', 1);
    s.cur = 1;
    expect(play(s).land(T('서울')).got('tip', 0)).toBe(Math.round(S1 * AUG.tipRate));
  });
  it('greeter', () => {
    const s = withAug('greeter');
    expect(play(s).land(1).got('greeter')).toBe(0); // 내가 지나면 없다
    s.cur = 1;
    expect(play(s).land(1).got('greeter', 0)).toBe(AUG.greetCash);
  });
  it('empire', () => {
    const s = withAug('empire');
    own(s, 0, '크루즈');
    expect(tollOf(s, T('크루즈'))).toBe(BAL.transportToll[4]);
  });
  it('ceiling', () => {
    const s = withAug('ceiling');
    own(s, 1, '서울', 3);
    s.lvl[T('서울')] = 4;
    expect(S4).toBeGreaterThan(AUG.tollCap);
    expect(play(s).land(T('서울')).got('toll')).toBe(AUG.tollCap);
    s.round = 40;
    expect(tollFor(s, 0, T('서울'))).toBe(Math.round(AUG.tollCap * inflation(40, s.mode)));
    s.round = 1;
    s.lvl[T('서울')] = 0;
    expect(play(s).land(T('서울')).got('toll')).toBe(S0);
  });
  it('charter', () => {
    const g = play(withAug('charter')).land(1);
    expect(g.has('space')).toHaveLength(1);
    expect(g.p[0].space).toBe(true);
    expect(g.p[0].charterAt).toBe(g.s.round + AUG.charterEvery);
    // 정해진 라운드가 지나기 전에는 출발을 또 지나도 예약되지 않는다
    for (const [wait, booked] of [[1, false], [0, true]] as const) {
      const s = withAug('charter');
      s.players[0].charterAt = s.round + wait;
      const h = play(s).land(1);
      expect(h.has('pass')).toHaveLength(1);
      expect(h.p[0].space).toBe(booked);
    }
  });
  it('megacity', () => {
    const s = withAug('megacity');
    own(s, 0, '서울', 1);
    expect(tollOf(s, T('서울'))).toBe(S1);
    for (const t of REGION_TILES[region('서울')]) own(s, 0, t, 1);
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * BAL.monopoly * AUG.megaMult));
  });
  it('bonusfloor', () => {
    const g = play(withAug('bonusfloor', 2, 5000)).land(T('서울')).do({ t: 'buy', lvl: 2 });
    expect(g.s.lvl[T('서울')]).toBe(3);
    expect(g.p[0].cash).toBe(5000 - 80 - buildCost(g.p[0], T('서울'), 0, 2) + BAL.openCash);
    // 이미 끝까지 지었거나 땅만 사면 덤이 없다
    expect(play(withAug('bonusfloor', 2, 5000)).land(T('서울')).do({ t: 'buy', lvl: 3 }).s.lvl[T('서울')]).toBe(3);
    expect(play(withAug('bonusfloor', 2, 5000)).land(T('서울')).do({ t: 'buy', lvl: 0 }).s.lvl[T('서울')]).toBe(0);
    // 덤으로도 한 번에 랜드마크가 되지는 않는다
    const late = withAug('bonusfloor', 2, 5000);
    late.round = BAL.landmarkFrom;
    expect(play(late).land(T('서울')).do({ t: 'buy', lvl: 3 }).s.lvl[T('서울')]).toBe(3);
  });
  it('museum', () => {
    const s = withAug('museum');
    own(s, 0, '서울', 1);
    aug(s, 0, 'salary', 'escape');
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * (1 + 3 * AUG.museumStep)));
  });
  it('worldbank', () => {
    const g = play(withAug('worldbank')).land(1);
    expect(g.got('worldbank', 0)).toBe(Math.round((1000 + BAL.salary) * AUG.bankRate));
    expect(play(withAug('worldbank', 2, 9000)).land(1).got('worldbank', 0)).toBe(AUG.bankMax);
  });
});

describe('같은 증강은 한 사람만', () => {
  vit('후보와 다시 뽑기에 상대가 가진 증강이 나오지 않는다', () => {
    const s = mk(3);
    const silver = AUGMENTS.filter((a) => a.tier === 0).map((a) => a.id);
    aug(s, 1, ...silver.slice(0, 8)); aug(s, 2, ...silver.slice(8, 16));
    const held = new Set(silver.slice(0, 16));
    for (let i = 0; i < 80; i++) {
      s.rng = i;
      s.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why: 'lab', choices: ['salary'], rerolled: false }];
      const c = (play(s).do({ t: 'augReroll' }).s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices;
      expect(c).toHaveLength(3);
      expect(c.some((a) => held.has(a))).toBe(false);
    }
  });
  vit('여섯 명이 끝까지 해도 복제한 사람만 같은 증강을 갖는다', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = newGame({ players: 6, mode: 'r30', seed });
      const r = seeded(seed);
      const copied = new Set<AugId>();
      while (!s.over) {
        const t = s.stack.at(-1)!;
        const a = decide(s, r, true);
        if (t.k === 'askAug' && t.choices.length) {
          expect(t.choices.length).toBeGreaterThanOrEqual(3);
          for (const [i, id] of t.choices.entries()) {
            const taken = s.players.some((q, k) => k !== t.seat && q.alive && q.augs.includes(id));
            expect(taken).toBe(t.why === 'copy');
            if (t.why === 'copy' && a.t === 'aug' && a.i === i) copied.add(id);
          }
        }
        s = clone(s);
        applyFast(s, a);
      }
      const all = s.players.filter((p) => p.alive).flatMap((p) => p.augs);
      for (const id of new Set(all)) if (all.filter((x) => x === id).length > 1) expect(copied.has(id)).toBe(true);
    }
  });
  vit('프리즘이 동나면 골드가 대신 나온다', () => {
    const s = mk(3);
    aug(s, 1, ...AUGMENTS.filter((a) => a.tier === 2).map((a) => a.id));
    s.players[0].laps = 3;
    const n = [0, 0, 0, 0];
    for (let i = 0; i < 400; i++) {
      s.rng = i * 7919;
      s.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why: 'lab', choices: ['salary'], rerolled: false }];
      for (const a of (play(s).do({ t: 'augReroll' }).s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices) n[AUG_BY_ID[a].tier]++;
    }
    expect(n[2]).toBe(0);
    expect(n[0] / 1200).toBeCloseTo(BAL.tiers[0] / 100, 1); // 실버 몫은 늘지 않는다
  });
  vit('파산한 사람의 증강은 다시 나올 수 있다', () => {
    const s = mk(3);
    aug(s, 1, 'timelord', ...AUGMENTS.filter((a) => a.tier === 2).map((a) => a.id));
    s.players[1].alive = false;
    let seen = false;
    for (let i = 0; i < 200 && !seen; i++) {
      s.rng = i;
      s.players[0].laps = 3;
      s.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why: 'lab', choices: ['salary'], rerolled: false }];
      seen = (play(s).do({ t: 'augReroll' }).s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices.some((a) => AUG_BY_ID[a].tier === 2);
    }
    expect(seen).toBe(true);
  });
});

describe('출발, 주사위, 통행료에 얹히는 12종', () => {
  it('even', () => {
    expect(play(withAug('even')).roll(1, 2, 5).got('even')).toBe(AUG.evenCash);
    expect(play(withAug('even')).roll(1, 2, 4).got('even')).toBe(0);
  });
  it('mileage', () => {
    const s = withAug('mileage');
    own(s, 1, '크루즈');
    expect(play(s).land(T('크루즈')).got('mileage', 0)).toBe(AUG.mileageCash); // 상대 것이라도 받는다
    expect(play(s).land(T('서울')).got('mileage', 0)).toBe(0);
  });
  it('research', () => {
    expect(take(mk(), 'research').got('research')).toBe(0); // 자기 자신은 세지 않는다
    expect(take(withAug('research'), 'salary').got('research', 0)).toBe(AUG.researchCash);
  });
  it('buildgrant', () => {
    expect(play(withAug('buildgrant')).land(T('서울')).do({ t: 'buy', lvl: 1 }).got('buildgrant')).toBe(AUG.buildCash);
    expect(play(withAug('buildgrant')).land(T('서울')).do({ t: 'buy', lvl: 0 }).got('buildgrant')).toBe(0);
  });
  it('parking', () => {
    const s = withAug('parking');
    own(s, 0, '서울'); own(s, 0, '파리'); own(s, 0, '도쿄', 1); own(s, 0, '크루즈');
    expect(play(s).land(1).got('parking')).toBe(2 * AUG.parkingCash);
  });
  it('dividend', () => {
    const s = withAug('dividend');
    own(s, 0, '서울'); own(s, 0, '크루즈'); own(s, 0, '고속열차');
    expect(play(s).land(1).got('dividend')).toBe(2 * AUG.dividendCash);
  });
  it('nightmarket', () => {
    const s = withAug('nightmarket');
    own(s, 0, '서울', 1);
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * (1 + AUG.nightStep)));
    s.round = 2;
    expect(tollOf(s, T('서울'))).toBe(S1);
  });
  it('collector', () => {
    const s = withAug('collector');
    s.players[0].cards = ['mine', 'typhoon'];
    s.cur = 1;
    s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    expect(play(s).land(20).got('collector', 0)).toBe(2 * AUG.collectorCash);
  });
  it('oldtown', () => {
    const s = withAug('oldtown');
    own(s, 0, '서울', 2); own(s, 0, '도쿄', 3); own(s, 0, '파리');
    const base = clone(s);
    base.players[0].augs = [];
    expect(tollOf(s, T('서울'))).toBe(Math.round(S2 * AUG.oldtownMult));
    for (const t of ['도쿄', '파리']) expect(tollOf(s, T(t))).toBe(tollOf(base, T(t)));
  });
  it('overtake', () => {
    const s = withAug('overtake', 4);
    const t = T('서울');
    s.players[1].pos = t - 1; s.players[2].pos = t - 1; s.players[3].pos = t;
    expect(play(s).land(t).got('overtake', 0)).toBe(2 * AUG.overtakeCash); // 나란히 선 말은 지나친 것이 아니다
    s.players[2].alive = false;
    expect(play(s).land(t).got('overtake', 0)).toBe(AUG.overtakeCash);
  });
  it('pension', () => {
    const s = withAug('pension');
    s.round = 39;
    s.cur = 1;
    s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    expect(play(s).land(20).got('pension', 0)).toBe(Math.round(40 / AUG.pensionDiv));
  });
  it('flyer', () => {
    const s = withAug('flyer');
    expect(play(s).land(1).p[0].passes).toBe(0);
    s.players[0].laps = AUG.flyerLaps - 1;
    expect(play(s).land(1).p[0].passes).toBe(1);
  });
});

describe('비율을 1:2:4로 맞춘 16종', () => {
  /** 0번이 증강을 갖고 1번이 움직인다 */
  const watchOther = (id: AugId): GameState => { const s = withAug(id, 3); s.cur = 1; return s; };
  it('oddluck', () => {
    expect(play(withAug('oddluck')).roll(1, 2, 4).got('oddluck')).toBe(AUG.oddCash);
    expect(play(withAug('oddluck')).roll(1, 2, 5).got('oddluck')).toBe(0);
  });
  it('stroll', () => {
    const got = (d: number[]): number => play(withAug('stroll')).roll(...d).got('stroll');
    expect([[1, 3, 5], [2, 3, 5], [2, 3, 6], [1, 5, 6]].map(got)).toEqual([0, AUG.strollCash, AUG.strollCash, 0]);
  });
  it('dawnmarket', () => {
    const s = withAug('dawnmarket');
    own(s, 0, '서울', 1);
    expect(tollOf(s, T('서울'))).toBe(S1);
    s.round = 2;
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * (1 + AUG.dawnStep)));
  });
  it('luxury', () => {
    const s = withAug('luxury');
    own(s, 0, '서울', 1); own(s, 0, '하노이', 1);
    expect(tollOf(s, T('서울'))).toBe(Math.round(S1 * AUG.luxuryMult));
    expect(tollOf(s, T('하노이'))).toBe(Math.round(BOARD[T('하노이')].price * BAL.toll[1]));
  });
  it('landrent', () => {
    const s = withAug('landrent');
    own(s, 0, '서울');
    expect(tollOf(s, T('서울'))).toBe(S0 * AUG.landrentMult);
    s.lvl[T('서울')] = 1;
    expect(tollOf(s, T('서울'))).toBe(S1);
  });
  it('allowance', () => {
    const got = (cash: number): number => {
      const s = withAug('allowance');
      s.players[0].cash = cash;
      s.cur = 1;
      s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
      return play(s).land(20).got('allowance', 0);
    };
    expect([AUG.allowanceBelow - 1, AUG.allowanceBelow].map(got)).toEqual([AUG.allowanceCash, 0]);
  });
  it('royalty', () => {
    const s = withAug('royalty');
    aug(s, 0, 'even', 'salary');
    expect(play(s).land(1).got('royalty')).toBe(3 * AUG.royaltyCash);
  });
  it('regionrep', () => {
    const s = withAug('regionrep');
    REGION_TILES[region('서울')].forEach((t) => own(s, 0, t));
    own(s, 0, '파리'); own(s, 0, '런던');
    expect(play(s).land(1).got('regionrep')).toBe(AUG.repCash);
  });
  it('hotelier', () => {
    const s = withAug('hotelier');
    own(s, 0, '서울', 3); own(s, 0, '파리', 4); own(s, 0, '도쿄', 2);
    expect(play(s).land(1).got('hotelier')).toBe(2 * AUG.hotelCash);
  });
  it('cottage', () => {
    const s = withAug('cottage');
    own(s, 0, '서울', 1); own(s, 0, '파리', 1); own(s, 0, '도쿄', 2); own(s, 0, '런던');
    expect(play(s).land(1).got('cottage')).toBe(2 * AUG.cottageCash);
  });
  it('rescue', () => {
    expect(play(watchOther('rescue')).land(JAIL).got('rescue', 0)).toBe(AUG.rescueCash);
    expect(play(withAug('rescue')).land(JAIL).got('rescue')).toBe(0); // 내가 갇힌 것은 세지 않는다
  });
  it('broker', () => {
    expect(play(watchOther('broker')).land(T('서울')).do({ t: 'buy', lvl: 0 }).got('broker', 0)).toBe(AUG.brokerCash);
    expect(play(withAug('broker')).land(T('서울')).do({ t: 'buy', lvl: 0 }).got('broker')).toBe(0);
  });
  it('association', () => {
    expect(play(watchOther('association')).land(T('서울')).do({ t: 'buy', lvl: 1 }).got('association', 0)).toBe(AUG.assocCash);
    expect(play(watchOther('association')).land(T('서울')).do({ t: 'buy', lvl: 0 }).got('association')).toBe(0);
    expect(play(withAug('association')).land(T('서울')).do({ t: 'buy', lvl: 1 }).got('association')).toBe(0);
  });
  it('towersale', () => {
    const p = withAug('towersale').players[0];
    expect([1, 2, 3].map((l) => buildCost(p, T('서울'), l - 1, l))).toEqual([40, Math.round(64 * AUG.towerOff), 96]);
  });
  it('hotelsale', () => {
    const p = withAug('hotelsale').players[0];
    expect([1, 2, 3].map((l) => buildCost(p, T('서울'), l - 1, l))).toEqual([40, 64, Math.round(96 * AUG.hotelOff)]);
  });
  it('estate', () => {
    const p = withAug('estate').players[0];
    expect([landCost(p, T('서울')), landCost(p, T('하노이'))]).toEqual([Math.round(80 * AUG.estateOff), BOARD[T('하노이')].price]);
  });
});

vit('수도와 맞교환은 도시가 생기면 내 턴 시작에 고른다', () => {
  const cap = take(mk(), 'capital');
  expect(cap.p[0].cap).toBe(-2);
  own(cap.s, 0, '서울');
  cap.s.cur = 1;
  cap.s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
  cap.land(20);
  expect([cap.s.cur, cap.k]).toEqual([0, 'askCap']);
  const sw = take(mk(), 'swap');
  expect(sw.p[0].swap).toBe(true);
  own(sw.s, 0, '하노이'); own(sw.s, 1, '서울');
  sw.s.cur = 1;
  sw.s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
  sw.land(20);
  expect([sw.s.cur, sw.k]).toEqual([0, 'askSwap']);
  sw.do({ t: 'pass' });
  expect([sw.p[0].swap, sw.k]).toEqual([false, 'askTurn']);
});

vit('방탄 여권으로 바리케이드를 지나도 톨게이트 요금은 난다', () => {
  const s = mk();
  aug(s, 0, 'tollgate'); aug(s, 1, 'immune');
  const t = own(s, 0, '크루즈');
  s.dev[t] = { kind: 'barricade', seat: 0 };
  s.cur = 1;
  expect(play(s).land(t + 2).got('tollgate', 0)).toBe(AUG.gateCash);
});

vit('VIP 고객도 골드와 프리즘이 동나면 실버로 3장을 채운다', () => {
  const s = withAug('vip', 3);
  s.players[1].augs = AUGMENTS.filter((a) => a.tier === 1 || a.tier === 2).map((a) => a.id);
  s.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why: 'lab', choices: ['salary'], rerolled: false }];
  const t = play(s).do({ t: 'augReroll' }).s.stack.at(-1) as Extract<Task, { k: 'askAug' }>;
  expect(t.choices).toHaveLength(3);
});

vit('증강이 45종이던 때 저장된 판도 이어진다', () => {
  const s = JSON.parse(JSON.stringify(mk())) as GameState;
  for (const k of ['buzz', 'order', 'feted'] as const) delete (s as Partial<GameState>)[k];
  for (const p of s.players as Partial<GameState['players'][number]>[]) { delete p.cap; delete p.swap; delete p.stamps; delete p.rerollAt; delete p.twiceAt; delete p.teleportAt; delete p.co; delete p.out; }
  own(s, 1, '서울', 1);
  const g = play(upgrade(s)).land(T('서울'));
  expect([g.got('toll'), g.got('stamp'), g.s.order.join()]).toEqual([S1, BAL.stampCash, '0,1']);
});

afterAll(() => { expect([...tested].sort()).toEqual(AUGMENTS.map((a) => a.id).sort()); });
