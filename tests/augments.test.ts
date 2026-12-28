import { afterAll, describe, expect, it as vit } from 'vitest';
import { AUG_BY_ID, AUGMENTS, type AugId } from '../src/data/augments';
import { AUG } from '../src/data/balance';
import { SPACE } from '../src/data/board';
import { buildCost, hasMonopoly, landCost, sellGain, takeoverCost, tollOf } from '../src/engine/calc';
import { newGame } from '../src/engine/engine';
import type { GameState, Task } from '../src/engine/types';
import { aug, mk, own, play, Play, T } from './helpers';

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
  it('salary', () => { expect(play(withAug('salary')).land(1).got('salary')).toBe(40); });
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
    expect(g.got('toll')).toBe(112);
    expect(g.got('insurance', 0)).toBe(28);
    expect(g.p[1].cash).toBe(1112);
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
    const g = play(s).land(42);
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
    expect(play(withAug('punctual')).land(0).got('salary')).toBe(75);
    expect(play(withAug('punctual')).land(1).got('salary')).toBe(25);
  });
  it('alley', () => {
    const s = withAug('alley');
    own(s, 0, '알마티', 1); own(s, 0, '바쿠', 1);
    expect(tollOf(s, T('알마티'))).toBe(56);
    expect(tollOf(s, T('바쿠'))).toBe(31);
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
    expect(tollOf(s, T('서울'))).toBe(151);
  });
  it('negotiator', () => {
    const s = withAug('negotiator');
    own(s, 1, '서울', 0);
    expect(takeoverCost(s, 0, T('서울'))).toBe(112);
    expect(play(s).land(T('서울')).do({ t: 'takeover' }).p[1].cash).toBe(1000 + 28 + 112);
  });
  it('fortress', () => {
    const s = mk(); aug(s, 1, 'fortress'); own(s, 1, '서울');
    const g = play(s).land(T('서울'));
    expect(g.has('notice').some((n) => n.code === 'fortress')).toBe(true);
    expect(g.s.cur).toBe(1);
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
    expect(play(withAug('investor', 2, 100)).land(1).got('interest')).toBe(19); // (100+25)×15%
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
    expect(tollOf(s, T('서울'))).toBe(112);
    own(s, 0, '도쿄');
    expect(tollOf(s, T('서울'))).toBe(157);
    own(s, 0, '상하이');
    expect(tollOf(s, T('서울'))).toBe(224); // 독점이면 상권 보너스 없음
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
    expect(g.p[1].cash).toBe(1000 + 28 + 160 + 80);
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
    expect(tollOf(s, T('서울'))).toBe(224);
    expect(hasMonopoly(s, 17, 0)).toBe(true);
  });
  it('landmark', () => {
    const s = withAug('landmark');
    own(s, 0, '서울', 3);
    const g = play(s).land(T('서울')).do({ t: 'build', lvl: 4 });
    expect(g.p[0].cash).toBe(880);
    expect(tollOf(g.s, T('서울'))).toBe(720);
    const n = mk(); own(n, 0, '서울', 3);
    expect(play(n).land(T('서울')).has('notice')[0].code).toBe('maxed');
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
    expect(g.got('salary')).toBe(25); // 앞으로 가는 이동이라 출발을 지난다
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
    expect(g.p.map((p) => p.cash)).toEqual([1000, 1480]);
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
    expect(g.got('coown', 0)).toBe(34);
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

vit('시작 증강 등급은 프리즘이 없고 다시 뽑기는 한 번', () => {
  let gold = 0;
  let all = 0;
  for (let i = 0; i < 400; i++) {
    const g = play(newGame({ players: 2, mode: 'r30', seed: i }));
    const c = (g.s.stack.at(-1) as Extract<Task, { k: 'askAug' }>).choices;
    expect(new Set(c).size).toBe(3);
    for (const a of c) { all++; gold += AUG_BY_ID[a].tier; expect(AUG_BY_ID[a].tier).toBeLessThan(2); }
    g.do({ t: 'augReroll' });
    expect(g.legal().some((a) => a.t === 'augReroll')).toBe(false);
  }
  expect(gold / all).toBeGreaterThan(0.25);
  expect(gold / all).toBeLessThan(0.35);
});

afterAll(() => { expect([...tested].sort()).toEqual(AUGMENTS.map((a) => a.id).sort()); });
