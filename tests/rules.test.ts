import { describe, expect, it } from 'vitest';
import { AUG_BY_ID } from '../src/data/augments';
import { AUG, BAL, SECRET } from '../src/data/balance';
import { FUND, JAIL, REGION_TILES, SIZE, SPACE } from '../src/data/board';
import { DISRUPT_IDS } from '../src/data/disrupts';
import { KEYS } from '../src/data/keys';
import { assets, clone, down, inflation, isDark, maxLevel, rank, sellGain, stampCount, tierOdds, tierRow, tollOf, valueAt } from '../src/engine/calc';
import { apply, legalActions, matchOf, newGame, pending, secretActions } from '../src/engine/engine';
import { round } from '../src/engine/hooks';
import type { GameState } from '../src/engine/types';
import { aug, mk, own, play, region, S1, S2, S3, T, tileOf } from './helpers';

const testedKeys = new Set<string>();
const key = (ids: string[], name: string, f: () => void): void => { ids.forEach((i) => testedKeys.add(i)); it(name, f); };
const testedCards = new Set<string>();
const trap = (id: string, name: string, f: () => void): void => { testedCards.add(id); it(name, f); };

/** 0번 자리의 턴을 별일 없이 끝낸다 */
const idle = (s: GameState): GameState => { const g = play(s); return g.land(13).s; };

describe('경제', () => {
  it('시작 자금은 자리와 상관없이 같다', () => {
    for (const [n, c] of [[2, 300], [3, 260], [4, 220]]) {
      const s = newGame({ players: n, mode: 'r30', seed: 3 });
      expect(s.players.map((p) => p.cash)).toEqual(new Array(n).fill(c));
    }
  });
  it('통행료 단계와 독점, 교통', () => {
    const s = mk();
    const seoul = own(s, 0, '서울');
    expect([0, 1, 2, 3, 4].map((l) => tollOf(s, seoul, 0, l))).toEqual([24, 60, 116, 184, 280]);
    own(s, 0, '도쿄'); own(s, 0, '상하이');
    expect(tollOf(s, seoul)).toBe(48);
    const tr = ['고속열차', '크루즈', '여객기', '우주왕복선'].map((n) => { own(s, 1, n); return tollOf(s, T(n)); });
    expect(tr).toEqual([6, 14, 28, 50]);
  });
  it('물가: 5라운드부터 5라운드마다 15%p, 파산할 때까지는 24 뒤로 매 라운드 1.15배', () => {
    expect([1, 4, 5, 9, 10].map((r) => inflation(r, 'r30'))).toEqual([1, 1, 1.15, 1.15, 1.3]);
    expect(inflation(45, 'r30')).toBeCloseTo(2.35);
    expect(inflation(24, 'last')).toBeCloseTo(1.6);
    expect(inflation(25, 'last')).toBeCloseTo(1.75 * 1.15);
    expect(inflation(34, 'last')).toBeCloseTo(1.9 * 1.15 ** 10);
  });
  it('반올림 규칙', () => {
    expect([round(2.5), round(2.49), round(-0.5)]).toEqual([3, 2, 0]);
    expect(down(3.9)).toBe(3);
  });
  it('계산 순서: 기본값 반올림 → 독점 → 증강 → 축제 → 물가 → 반올림', () => {
    const s = mk(); aug(s, 0, 'landlord');
    ['하노이', '프놈펜', '마닐라'].forEach((n) => own(s, 0, n));
    s.festival = 0; s.round = 20;
    // 6×0.3=1.8→2, ×2, ×1.35, ×2, ×1.6 = 17.28 → 17
    expect(tollOf(s, T('하노이'))).toBe(17);
  });
  it('빈 도시를 사면서 바로 호텔까지, 살 돈만큼만', () => {
    const g = play(mk()).land(T('서울'));
    expect(g.legal().map((a) => (a.t === 'buy' ? a.lvl : a.t))).toEqual(['pass', 0, 1, 2, 3]);
    g.do({ t: 'buy', lvl: 3 });
    expect(g.p[0].cash).toBe(1000 - 80 - 40 - 64 - 96 + BAL.openCash);
    const poor = mk(); poor.players[0].cash = 125;
    expect(play(poor).land(T('서울')).legal()).toHaveLength(3);
  });
  it('내 도시에 다시 오면 또 지을 수 있다', () => {
    const s = mk(); own(s, 0, '서울', 1);
    expect(play(s).land(T('서울')).do({ t: 'build', lvl: 3 }).p[0].cash).toBe(1000 + Math.round(S1 * BAL.visitRate) - 64 - 96 + BAL.openCash);
  });
  it('현금이 모자라면 이유를 알리고 넘어간다', () => {
    const g = play(mk(2, 50)).land(T('서울'));
    expect(g.has('notice')[0].code).toBe('noCash');
    expect(g.s.cur).toBe(1);
  });
  it('랜드마크는 40라운드부터 누구나, 30라운드짜리 판은 25라운드부터', () => {
    const s = mk(); own(s, 0, '서울', 3);
    s.round = BAL.landmarkFrom - 1;
    expect(play(s).land(T('서울')).has('notice')[0].code).toBe('maxed');
    s.round = BAL.landmarkFrom;
    const g = play(s).land(T('서울')).do({ t: 'build', lvl: 4 });
    expect(g.s.lvl[T('서울')]).toBe(4);
    // 한 번에는 호텔까지만. 땅을 살 때도, 호텔보다 낮은 건물을 올릴 때도 같다
    const top = (x: GameState): number => Math.max(...play(x).land(T('서울')).legal().map((a) => ('lvl' in a ? a.lvl : 0)));
    const empty = mk(2, 5000); empty.round = BAL.landmarkFrom;
    expect(top(empty)).toBe(3);
    own(empty, 0, '서울', 1);
    expect(top(empty)).toBe(3);
    s.mode = 'r15'; s.round = 24;
    expect(maxLevel(s, 0)).toBe(3);
    s.round = 25;
    expect(maxLevel(s, 0)).toBe(4);
  });
  it('꼴찌는 출발을 지날 때 30만을 더 받는다. 모두 똑같으면 없다', () => {
    const s = mk(3);
    expect(play(s).land(1).got('cheer')).toBe(0);
    s.players[0].cash = 900;
    const g = play(s).land(1);
    expect([g.got('salary'), g.got('cheer')]).toEqual([BAL.salary, BAL.lastSalary]);
    s.players[1].cash = 800;
    expect(play(s).land(1).got('cheer')).toBe(0);
  });
  it('인수: 가치의 2배, 호텔 이상과 교통은 불가', () => {
    const s = mk(); own(s, 1, '서울', 2);
    const g = play(s).land(T('서울')).do({ t: 'takeover' });
    expect(g.p[0].cash).toBe(1000 - S2 + Math.round(S2 * BAL.comfortRate) - (80 + 40 + 64) * 2);
    expect(g.s.owner[T('서울')]).toBe(0);
    expect(g.s.lvl[T('서울')]).toBe(2);
    const h = mk(); own(h, 1, '서울', 3);
    expect(play(h).land(T('서울')).has('notice')[0].code).toBe('noTakeover');
    const t = mk(); own(t, 1, '크루즈');
    expect(play(t).land(T('크루즈')).s.cur).toBe(1);
  });
});

describe('열쇠', () => {
  const at = (id: string, s = mk()) => play(s).key(id);
  key(['goStart'], '출발로 이동', () => {
    const g = at('goStart');
    expect(g.p[0].pos).toBe(0);
    expect(g.got('salary')).toBe(BAL.salary);
  });
  key(['goJail'], '무인도로 이동: 월급 없음', () => {
    const g = at('goJail');
    expect(g.p[0]).toMatchObject({ pos: JAIL, jailed: true, cash: 1000 });
    const s = mk(); s.deck = ['goJail'];
    const h = play(s).land(47); // 무인도 뒤에서 가도 월급이 없다
    expect(h.got('salary')).toBe(0);
  });
  key(['goSpace', 'goFund', 'goSeoul', 'goTokyo', 'goParis', 'goPlane', 'goCruise'], '칸으로 이동하고 도착 처리', () => {
    const f = mk(); f.fund = 30; f.bank -= 30;
    expect(at('goFund', f).p[0]).toMatchObject({ pos: FUND, cash: 1030 });
    expect(at('goSpace').p[0]).toMatchObject({ pos: SPACE, space: true });
    for (const [c, n] of [['goSeoul', '서울'], ['goTokyo', '도쿄'], ['goParis', '파리'], ['goPlane', '여객기'], ['goCruise', '크루즈']]) {
      const g = at(c);
      expect(g.p[0].pos).toBe(T(n));
      expect(g.k).toBe('askBuy');
      expect(g.got('salary')).toBe(0);
    }
    const late = mk(); late.deck = ['goCruise'];
    expect(play(late).land(tileOf('key', T('크루즈'))).got('salary')).toBe(BAL.salary);
  });
  key(['back2', 'back3'], '뒤로 이동', () => {
    expect(at('back2').p[0].pos).toBe(8);
    expect(at('back3').p[0].pos).toBe(7);
    const s = mk(); s.deck = ['back3'];
    const g = play(s).land(3);
    expect(g.k).toBe('askAug'); // 출발을 지나온 것
    g.do({ t: 'aug', i: 0 });
    while (g.k === 'askCo' || g.k === 'askDiscard') g.do(g.legal()[0]);
    expect(g.has('pass')).toHaveLength(1); // 뒤로 가서 출발에 서도 월급이 없다
  });
  key(['tour'], '세계일주: 월급, 증강, 복지기금, 칸 효과 없음', () => {
    const s = mk(); s.fund = 50; s.bank -= 50;
    const g = at('tour', s);
    expect(g.p[0]).toMatchObject({ pos: 10, laps: 1, cash: 1050 + BAL.salary });
    expect(g.s.fund).toBe(0);
    expect(g.k).toBe('askAug');
    expect(g.has('key')).toHaveLength(1);
  });
  key(['busking', 'photo', 'wallet'], '은행에서 받기 (추가분)', () => {
    expect(['busking', 'photo', 'wallet'].map((c) => at(c).p[0].cash)).toEqual([1015, 1025, 1020]);
  });
  key(['postcard'], '내 도시마다 4만, 최대 40만', () => {
    const s = mk(); own(s, 0, '서울', 2); own(s, 0, '파리'); own(s, 0, '크루즈');
    expect(at('postcard', s).got('keyGain')).toBe(8);
    for (let r = 0; r < 12; r++) own(s, 0, REGION_TILES[r][0]);
    expect(at('postcard', s).got('keyGain')).toBe(40);
    expect(at('postcard').has('notice')[0].code).toBe('noCity');
  });
  key(['peace', 'lotto', 'race', 'scholar', 'pension'], '은행에서 받기', () => {
    expect(['peace', 'lotto', 'race', 'scholar', 'pension'].map((c) => at(c).p[0].cash)).toEqual([1030, 1020, 1010, 1010, 1005]);
  });
  key(['birthday', 'party'], '상대마다 받기. 모자란 상대는 자동 매각', () => {
    expect(at('birthday', mk(4)).p.map((p) => p.cash)).toEqual([1030, 990, 990, 990]);
    expect(at('party', mk(3)).p[0].cash).toBe(1010);
    const s = mk(3); s.players[1].cash = 3; own(s, 1, '하노이', 1); own(s, 1, '서울');
    const g = at('birthday', s);
    expect(g.has('sell').map((e) => [e.tile, e.gain])).toEqual([[T('하노이'), 1], [T('하노이'), 3], [T('서울'), 40]]);
    expect(g.p[0].cash).toBe(1020);
    expect(g.p[1].cash).toBe(3 + 1 + 3 + 40 - 10);
  });
  key(['hospital', 'speeding', 'study'], '벌금은 복지기금으로', () => {
    expect(['hospital', 'speeding', 'study'].map((c) => at(c).s.fund)).toEqual([5, 5, 10]);
  });
  key(['repair', 'guard', 'incomeTax'], '건물 비용은 은행으로', () => {
    const s = mk(); own(s, 0, '하노이', 1); own(s, 0, '서울', 2); own(s, 0, '도쿄', 3); own(s, 0, '파리', 4);
    const out = ['repair', 'guard', 'incomeTax'].map((c) => { const g = at(c, s); expect(g.s.fund).toBe(0); return 1000 - g.p[0].cash; });
    expect(out).toEqual([33, 14, 28]);
    expect(at('repair').has('notice')[0].code).toBe('noBuilding');
  });
  key(['halfSale'], '반액 매출: 가장 비싼 도시', () => {
    const s = mk(); own(s, 0, '하노이'); own(s, 0, '파리', 3); own(s, 0, '서울');
    const g = at('halfSale', s);
    expect(g.s.owner[T('파리')]).toBe(-1);
    expect(g.p[0].cash).toBe(1000 + Math.floor(valueAt(T('파리'), 3) / 2));
    expect(at('halfSale').has('notice')[0].code).toBe('noCityToSell');
  });
  key(['escape1', 'escape2'], '무인도 탈출권 보관과 사용', () => {
    const g = at('escape1');
    expect(g.p[0].held).toEqual(['escape1']);
    expect(g.s.used).not.toContain('escape1');
    g.s.cur = 0; g.s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    Object.assign(g.s.players[0], { jailed: true, pos: JAIL });
    g.do({ t: 'escape' });
    expect(g.p[0].jailed).toBe(false);
    expect(g.k).toBe('askTurn'); // 바로 정상 턴
    expect(g.s.used).toContain('escape1');
    expect(at('escape2').p[0].held).toEqual(['escape2']);
  });
  key(['pass1', 'pass2'], '통행료 우대권 보관과 사용', () => {
    const s = mk(); s.players[0].held = ['pass1', 'pass2']; own(s, 1, '서울', 3);
    const g = play(s).land(T('서울')).do({ t: 'toll', how: 'pass' });
    expect(g.p.map((p) => p.cash)).toEqual([1000, 1000]);
    expect(g.p[0].held).toEqual(['pass2']);
  });
  it('34장 모두 확인했다', () => { expect([...testedKeys].sort()).toEqual(KEYS.map((k) => k.id).sort()); });
  it('덱이 비면 쓴 카드를 다시 섞는다', () => {
    const s = mk(); s.deck = []; s.used = ['peace'];
    expect(play(s).land(10).p[0].cash).toBe(1030);
  });
});

describe('방해', () => {
  trap('mine', '지뢰: 현금 20%, 최대 50, 한 번 터지면 사라짐', () => {
    const g = play(mk()).card('mine', { tile: 30 });
    expect(g.s.dev[30]).toEqual({ kind: 'mine', seat: 0 });
    const s = mk(); s.dev[8] = { kind: 'mine', seat: 1 };
    const h = play(s).land(8);
    expect(h.p.map((p) => p.cash)).toEqual([950, 1050]);
    expect(h.s.dev[8]).toBeUndefined();
    s.players[0].cash = 104;
    expect(play(s).land(8).got('mine')).toBe(20);
    s.dev[8].seat = 0; // 내 지뢰는 안전
    expect(play(s).land(8).got('mine')).toBe(0);
  });
  trap('barricade', '바리케이드: 지나가는 상대만 세우고 사라짐', () => {
    const s = mk(); s.dev[13] = { kind: 'barricade', seat: 1 };
    s.players[0].pos = 9;
    const g = play(s).roll(1, 3, 6);
    expect(g.p[0].pos).toBe(13);
    expect(g.s.dev[13]).toBeUndefined();
    expect(g.p[0].cards).toHaveLength(1); // 멈춘 칸은 정상 도착
    s.dev[13].seat = 0;
    expect(play(s).roll(1, 3, 6).p[0].pos).toBe(19);
  });
  it('두 장치는 출발 칸과 이미 장치가 있는 칸에 놓을 수 없다', () => {
    const s = mk(); s.players[0].cards = ['mine', 'barricade']; s.dev[5] = { kind: 'mine', seat: 1 };
    const tiles = legalActions(s).flatMap((a) => (a.t === 'card' ? [a.tile] : []));
    expect(tiles).not.toContain(0);
    expect(tiles).not.toContain(5);
    expect(tiles).toHaveLength((SIZE - 2) * 2);
  });
  trap('blackout', '정전: 2라운드 동안 통행료 0', () => {
    const s = mk(); const t = own(s, 1, '서울', 3);
    const g = play(s).card('blackout', { tile: t });
    expect(tollOf(g.s, t)).toBe(0);
    const x = g.s;
    x.round = 2; x.cur = 1; expect(isDark(x, t)).toBe(true);
    x.round = 3; x.cur = 0; expect(isDark(x, t)).toBe(false);
    const h = play(g.s); h.s.round = 1; h.land(t);
    expect(h.has('toll')[0]).toMatchObject({ how: 'dark', amount: 0 });
  });
  trap('typhoon', '태풍: 건물 한 단계 철거', () => {
    const s = mk(); const t = own(s, 1, '서울', 3); const e = own(s, 1, '도쿄');
    expect(play(s).card('typhoon', { tile: t }).s.lvl[t]).toBe(2);
    s.players[0].cards = ['typhoon'];
    expect(() => apply(s, { t: 'card', card: 'typhoon', tile: e })).toThrow();
  });
  trap('seize', '주사위 압수: 다음 턴 1개', () => {
    const g = play(idle(play(mk()).card('seize', { seat: 1 }).s));
    g.land(13, [4]);
    expect(g.has('dice')[0].dice).toHaveLength(1);
    expect(g.p[1].seized).toBe(false);
  });
  trap('exile', '강제 추방: 무인도로, 우주여행 예약도 취소', () => {
    const s = mk(); s.players[1].space = true;
    const g = play(s).card('exile', { seat: 1 });
    expect(g.p[1]).toMatchObject({ pos: JAIL, jailed: true, space: false });
  });
  trap('pickpocket', '소매치기: 12%, 최대 35, 내림', () => {
    expect(play(mk()).card('pickpocket', { seat: 1 }).p.map((p) => p.cash)).toEqual([1035, 965]);
    const s = mk(); s.players[1].cash = 99;
    expect(play(s).card('pickpocket', { seat: 1 }).got('steal')).toBe(11);
  });
  it('굴리기 전 1장만, 3장 초과면 버릴 카드 선택', () => {
    const s = mk(); s.players[0].cards = ['mine', 'mine', 'mine'];
    const g = play(s).land(13);
    expect(g.k).toBe('askDiscard');
    expect(g.p[0].cards).toHaveLength(4);
    g.do({ t: 'discard', card: 'mine' });
    expect(g.p[0].cards).toHaveLength(3);
    const h = play(s).do({ t: 'card', card: 'mine', tile: 20 });
    expect(h.legal().some((a) => a.t === 'card')).toBe(false);
  });
  it('7종 모두 확인했다', () => { expect([...testedCards].sort()).toEqual([...DISRUPT_IDS].sort()); });
});

describe('세계 뉴스', () => {
  /** 4라운드로 넘어가며 원하는 뉴스가 나올 때까지 시드를 바꾼다 */
  const news = (id: string, prep: (s: GameState) => void = () => {}) => {
    for (let i = 0; i < 300; i++) {
      const s = mk(); s.round = 3; s.cur = 1; s.players[1].pos = 1; prep(s);
      s.stack = [{ k: 'endTurn' }, { k: 'askBuy', tile: 1 }]; s.rng = i * 7919;
      const g = play(s).do({ t: 'pass' });
      if (g.has('news')[0]?.id === id) return g;
    }
    throw new Error(id);
  };
  it('축제 2배와 파업 0배', () => {
    const f = news('festival', (s) => { own(s, 0, '서울', 1); });
    expect(f.s.festival).toBe(region('서울'));
    expect(tollOf(f.s, T('서울'))).toBe(2 * S1);
    const k = news('strike', (s) => { own(s, 0, '서울', 1); });
    expect(tollOf(k.s, T('서울'))).toBe(0);
    expect(play(k.s).s.festival).toBe(-1);
  });
  it('지진은 지역 건물을 한 단계씩', () => {
    const g = news('quake', (s) => { own(s, 0, '서울', 3); own(s, 1, '도쿄', 1); own(s, 1, '상하이'); });
    expect([T('서울'), T('도쿄'), T('상하이')].map((t) => g.s.lvl[t])).toEqual([2, 0, 0]);
    expect(news('quake').has('notice').some((n) => n.code === 'newsNoTarget')).toBe(true);
  });
  it('폭설은 그 라운드 주사위 1개', () => {
    const g = news('snow').do({ t: 'roll' });
    expect(g.has('dice')[0].dice).toHaveLength(1);
  });
  it('황금연휴는 모두에게', () => {
    const g = news('holiday');
    expect([0, 1].map((i) => g.got('holiday', i))).toEqual([BAL.holiday, BAL.holiday]);
  });
  it('국제 원조는 총자산 꼴찌에게 50', () => {
    const g = news('aid', (s) => { own(s, 0, '서울'); });
    expect(g.got('aid', 1)).toBe(50);
  });
});

describe('이동과 턴 (B8)', () => {
  it('출발을 지나거나 도착하면 월급. 증강 선택은 이동 뒤, 도착 처리 전', () => {
    const g = play(mk()).land(T('하노이'));
    expect(g.got('salary')).toBe(BAL.salary);
    expect(g.p[0].pos).toBe(1);
    expect(g.k).toBe('askAug');
    expect(g.has('move').map((m) => m.path.at(-1))).toEqual([0, 1]);
    g.do({ t: 'aug', i: 0 });
    while (g.k === 'askCo' || g.k === 'askDiscard') g.do(g.legal()[0]);
    expect(['askBuy']).toContain(g.k);
  });
  it('같은 눈 3개면 한 턴 더, 무인도에 갇히면 사라짐', () => {
    expect(BAL.extraTurnMatch).toBe(3);
    const g = play(mk());
    g.s.players[0].pos = 1;
    g.roll(4, 4, 4);
    expect(g.s.cur).toBe(0);
    expect(g.has('turn').at(-1)).toMatchObject({ seat: 0, extra: true });
    const j = play(mk()); j.land(JAIL, [2, 2, 2]);
    expect(j.p[0].jailed).toBe(true);
    expect(j.s.cur).toBe(1);
    const sp = play(mk()); sp.land(SPACE, [2, 2, 2]);
    expect(sp.s.cur).toBe(1);
    expect(sp.p[0].extra).toBe(false);
  });
  it('추가 턴은 한 턴에 하나만 쌓이고 추가 턴에서 또 이어진다', () => {
    const s = mk(); aug(s, 0, 'nonstop');
    const g = play(s).land(5, [3, 3, 3]); // 같은 눈 + 논스톱
    expect(g.has('extra')).toHaveLength(2);
    const finish = (): void => { while (g.k !== 'askTurn') g.do(g.k === 'askAug' ? { t: 'aug', i: 0 } : g.legal()[0]); };
    finish();
    expect(g.s.cur).toBe(0);
    g.s.players[0].augs = [];
    g.land(20, [5, 5, 5]); finish();
    expect(g.s.cur).toBe(0);
    g.land(33); finish();
    expect(g.s.cur).toBe(1);
  });
  it('주사위 1개인 턴에는 같은 눈과 네 번째 주사위가 없다', () => {
    const s = mk(); aug(s, 0, 'fourth', 'runway', 'hunter'); s.players[0].seized = true;
    const g = play(s).roll(4);
    expect(g.has('dice')[0].dice).toHaveLength(1);
    expect(g.got('hunter')).toBe(0);
    expect(g.k).toBe('askBuy');
  });
  it('보정 순서: 다시 굴리기 → 네 번째 → 활주로 → 한 끗', () => {
    const s = mk(); aug(s, 0, 'nudge', 'runway', 'fourth', 'reroll'); s.players[0].pos = 1;
    const g = play(s).roll(2, 2, 5, 6);
    const seen: number[] = [];
    const ph = (): void => { const t = g.s.stack.at(-1)!; if (t.k === 'dice') seen.push(t.phase); };
    ph(); g.do({ t: 'keep' }); ph(); g.do({ t: 'drop', i: 3 }); ph(); g.do({ t: 'runway', on: true }); ph(); g.do({ t: 'nudge', d: -1 });
    expect(seen).toEqual([0, 1, 3, 4]);
    expect(g.p[0].pos).toBe(1 + 9 + 3 - 1);
  });
  it('같은 눈 판정은 최종 3개로 한다', () => {
    const s = mk(); aug(s, 0, 'fourth', 'hunter');
    expect(play(s).roll(2, 2, 5, 6).do({ t: 'drop', i: 0 }).got('hunter')).toBe(0);
    expect(play(s).roll(2, 2, 5, 6).do({ t: 'drop', i: 3 }).got('hunter')).toBe(12);
    expect(matchOf([3, 3, 3])).toBe(3);
  });
  it('우주여행: 다음 턴에 굴리지 않고 이동, 도착 처리 후 턴 끝', () => {
    const g = play(mk()).land(SPACE);
    expect(g.p[0].space).toBe(true);
    g.land(13); // 1번 턴
    expect(g.k).toBe('askSpace');
    g.do({ t: 'go', tile: 5 });
    expect(g.got('salary', 0)).toBe(BAL.salary);
    g.do({ t: 'aug', i: 0 });
    while (g.s.cur === 0) g.do(g.legal()[0]);
    expect(g.s.cur).toBe(1);
  });
  it('갇혀 있어도 통행료는 받는다', () => {
    const s = mk(); s.players[1].jailed = true; own(s, 1, '서울');
    expect(play(s).land(T('서울')).p[1].cash).toBe(1024);
  });
});

describe('무인도', () => {
  const jail = (tries = 0): GameState => { const s = mk(); Object.assign(s.players[0], { pos: JAIL, jailed: true, jailTries: tries }); return s; };
  it('같은 눈 2개 이상이면 그 합만큼 나가고 추가 턴 없음', () => {
    const g = play(jail()).roll(3, 3, 3);
    expect(g.p[0]).toMatchObject({ pos: JAIL + 9, jailed: false, extra: false });
  });
  it('실패하면 갇힌 채 턴이 끝난다', () => {
    const g = play(jail()).roll(1, 2, 4);
    expect(g.p[0]).toMatchObject({ pos: JAIL, jailed: true, jailTries: 1 });
    expect(g.s.cur).toBe(1);
  });
  it('세 번째 실패면 그 합으로 이동하며 나간다', () => {
    expect(play(jail(2)).roll(1, 2, 4).p[0]).toMatchObject({ pos: JAIL + 7, jailed: false });
  });
});

describe('특수 칸', () => {
  it('세금 10%(최대 40)는 은행, 기금 납부 20은 기금', () => {
    const t = play(mk()).land(T('세금'));
    expect([t.p[0].cash, t.s.fund]).toEqual([960, 0]);
    expect(play(mk(2, 95)).land(T('세금')).p[0].cash).toBe(85);
    const f = play(mk()).land(T('기금 납부'));
    expect([f.p[0].cash, f.s.fund]).toEqual([980, 20]);
  });
  it('복지기금은 전부, 비어 있으면 이유 표시', () => {
    const s = mk(); s.fund = 77; s.bank -= 77;
    expect(play(s).land(FUND).p[0].cash).toBe(1077);
    expect(play(mk()).land(FUND).has('notice')[0].code).toBe('fundEmpty');
  });
});

describe('돈 버는 방법', () => {
  it('내 땅에 도착하면 통행료의 20%, 정전이나 파업이면 없다', () => {
    const s = mk(); own(s, 0, '서울', 1); own(s, 0, '크루즈');
    expect(play(s).land(T('서울')).got('visit', 0)).toBe(Math.round(S1 * BAL.visitRate));
    expect(play(s).land(T('크루즈')).got('visit', 0)).toBe(1);
    s.strike = region('서울');
    expect(play(s).land(T('서울')).got('visit', 0)).toBe(0);
  });
  it('같은 눈 2개 5만, 3개 20만', () => {
    expect([[1, 2, 4], [2, 2, 3], [2, 2, 2]].map((d) => play(mk()).land(13, d).got('match'))).toEqual([0, 5, 20]);
  });
  it('독점 축하금은 지역마다 처음 한 번', () => {
    const s = mk(); own(s, 0, '도쿄'); own(s, 0, '상하이');
    const g = play(s).land(T('서울')).do({ t: 'buy', lvl: 0 });
    expect(g.got('mono', 0)).toBe(BAL.monoCash);
    expect(g.s.feted).toEqual([region('서울')]);
    s.feted = [region('서울')];
    expect(play(s).land(T('서울')).do({ t: 'buy', lvl: 0 }).got('mono')).toBe(0);
  });
  it('여권 도장: 처음 온 지역마다 10만, 6개째에 50만 더', () => {
    const s = mk(); s.players[0].stamps = 0b11111; own(s, 1, '서울');
    const g = play(s).land(T('서울'));
    expect([g.got('stamp', 0), g.got('stampSet', 0)]).toEqual([BAL.stampCash, BAL.stampSetCash]);
    expect(stampCount(g.p[0])).toBe(6);
    s.players[0].stamps = g.p[0].stamps;
    expect(play(s).land(T('서울')).got('stamp')).toBe(0);
  });
  it('같은 눈으로 무인도를 나가면 보물', () => {
    const s = mk(); Object.assign(s.players[0], { jailed: true, pos: JAIL });
    expect(play(s).roll(2, 2, 3).got('treasure', 0)).toBe(BAL.treasure);
    s.players[0].jailTries = 2;
    expect(play(s).roll(1, 2, 4).got('treasure')).toBe(0);
  });
  it('위로금은 100만 이상 냈을 때 10%, 최대 60만', () => {
    const s = mk(2, 3000); own(s, 1, '서울', 3); own(s, 1, '하노이', 3);
    expect(play(s).land(T('서울')).got('comfort', 0)).toBe(Math.round(S3 * BAL.comfortRate));
    expect(play(s).land(T('하노이')).got('comfort')).toBe(0);
    own(s, 1, '서울', 4); s.festival = region('서울'); s.round = 30;
    expect(play(s).land(T('서울')).got('comfort', 0)).toBe(BAL.comfortMax);
  });
  it('복지기금은 라운드마다 쌓인다', () => {
    const s = newGame({ players: 3, mode: 'r30', seed: 2 });
    expect(play(s).do({ t: 'aug', i: 0 }).do({ t: 'aug', i: 0 }).do({ t: 'aug', i: 0 }).s.fund).toBe(BAL.fundDrip);
  });
});

describe('차례', () => {
  it('판마다 섞이고, 모든 자리가 고르게 먼저 한다', () => {
    const first = [0, 0, 0, 0];
    for (let i = 0; i < 2000; i++) {
      const { order, cur } = newGame({ players: 4, mode: 'r30', seed: i * 7919 });
      expect(order.slice().sort()).toEqual([0, 1, 2, 3]);
      expect(cur).toBe(order[0]);
      first[order[0]]++;
    }
    for (const n of first) expect(Math.abs(n - 500)).toBeLessThan(90);
  });
  it('정한 차례대로 돌고, 파산한 사람은 건너뛴다', () => {
    const s = mk(4); s.order = [2, 0, 3, 1]; s.cur = 2; s.players[3].alive = false;
    const g = play(s);
    const seen = [];
    for (let i = 0; i < 4; i++) { seen.push(g.s.cur); g.land(13); }
    expect(seen).toEqual([2, 0, 1, 2]);
    expect(g.s.round).toBe(2);
  });
});

describe('빚과 파산', () => {
  /** 0번 자리가 그 단계의 도시를 끝까지 팔아 받는 돈 */
  const sold = (s: GameState, name: string, lvl: number): number =>
    Array.from({ length: lvl + 1 }, (_, l) => sellGain(s.players[0], T(name), l)).reduce((a, b) => a + b, 0);
  it('현금이 모자랄 때만 매각을 고르고, 낼 수 있으면 멈춘다', () => {
    const s = mk(2, 20); own(s, 1, '서울', 2); own(s, 0, '파리', 3); own(s, 0, '하노이');
    const g = play(s);
    expect(g.legal().some((a) => a.t === 'sell')).toBe(false); // 자발적 매각 없음
    g.land(T('서울'));
    expect(g.k).toBe('debt');
    expect(g.legal()).toEqual([{ t: 'sell', tile: T('하노이') }, { t: 'sell', tile: T('파리') }]);
    g.do({ t: 'sell', tile: T('파리') }).do({ t: 'sell', tile: T('파리') });
    expect(g.k).toBe('debt'); // 호텔과 빌딩만 팔아서는 모자란다
    g.do({ t: 'sell', tile: T('파리') }).do({ t: 'sell', tile: T('파리') });
    expect(g.p[0].cash).toBe(20 + sold(s, '파리', 3) - S2 + 12); // 위로금 10%
  });
  it('파산: 전 재산은 채권자에게, 땅은 빈 땅, 장치는 사라짐', () => {
    const s = mk(3, 10); own(s, 1, '서울', 3); const m = own(s, 0, '파리', 2);
    s.dev[50] = { kind: 'mine', seat: 0 }; s.dev[51] = { kind: 'mine', seat: 1 };
    s.players[0].held = ['escape1']; s.deck = s.deck.filter((c) => c !== 'escape1');
    const g = play(s).land(T('서울'));
    expect(g.p[0]).toMatchObject({ alive: false, cash: 0 });
    expect(g.p[1].cash).toBe(10 + 10 + sold(s, '파리', 2));
    expect([g.s.owner[m], g.s.lvl[m]]).toEqual([-1, 0]);
    expect(Object.keys(g.s.dev)).toEqual(['51']);
    expect(g.s.used).toContain('escape1');
    expect(g.s.cur).toBe(1);
  });
  it('한 명만 남으면 끝난다', () => {
    const s = mk(2, 10); own(s, 1, '서울', 3);
    const g = play(s).land(T('서울'));
    expect(g.s.over).toEqual({ ranking: [1, 0], winners: [1] });
    expect(g.legal()).toEqual([]);
  });
});

describe('증강 다시 뽑기', () => {
  it('사람마다 한 게임에 한 번만 쓴다', () => {
    const s = mk(2);
    const ask = (g: GameState, seat: number): ReturnType<typeof play> => {
      const t = clone(g);
      t.stack = [{ k: 'endTurn' }, { k: 'askAug', seat, why: 'lab', choices: ['even'], rerolled: false }];
      return play(t);
    };
    const can = (g: GameState, seat: number): boolean => ask(g, seat).legal().some((a) => a.t === 'augReroll');
    expect([can(s, 0), can(s, 1)]).toEqual([true, true]);
    const used = ask(s, 0).do({ t: 'augReroll' });
    expect(used.legal().some((a) => a.t === 'augReroll')).toBe(false);
    // 다음 증강을 고를 때도 못 쓰고, 다른 사람은 쓸 수 있다
    expect([can(used.s, 0), can(used.s, 1)]).toEqual([false, true]);
    expect(() => ask(used.s, 0).do({ t: 'augReroll' })).toThrow();
  });
});

describe('증강 받지 않기', () => {
  it('받지 않고 넘어갈 수 있고, 복제할 증강을 고를 때는 없다', () => {
    const ask = (why: 'setup' | 'pass' | 'lab' | 'copy'): ReturnType<typeof play> => {
      const s = mk(2);
      s.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why, choices: ['even'], rerolled: false }];
      return play(s);
    };
    for (const why of ['setup', 'pass', 'lab'] as const) {
      const cash = ask(why).p[0].cash;
      const g = ask(why).do({ t: 'pass' });
      expect(g.p[0].augs).toEqual([]);
      expect(g.p[0].cash).toBe(cash);
      expect(pending(g.s)?.k).not.toBe('askAug');
    }
    expect(ask('copy').legal().some((a) => a.t === 'pass')).toBe(false);
  });
});

describe('증강 등급 확률', () => {
  it('표시하는 확률은 합이 100이고 실제로 나오는 비율과 같다', () => {
    const s = mk();
    for (const [laps, why, vip] of [[0, 'setup', false], [1, 'pass', false], [9, 'pass', false], [9, 'lab', true]] as const) {
      const p = s.players[0];
      p.laps = laps; p.augs = vip ? ['vip'] : [];
      const odds = tierOdds(tierRow(p));
      expect(odds.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
      const got = [0, 0, 0, 0];
      for (let i = 0; i < 1500; i++) {
        const t: GameState = clone(s);
        t.rng = i * 7919;
        t.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why, choices: ['even'], rerolled: false }];
        const k = pending(apply(t, { t: 'augReroll' }).state);
        if (k?.k === 'askAug') k.choices.forEach((a) => got[AUG_BY_ID[a].tier]++);
      }
      odds.forEach((v, i) => expect(Math.abs((100 * got[i]) / 4500 - v), `${laps}바퀴 ${i}`).toBeLessThan(3));
    }
  });
});

describe('종료와 순위', () => {
  it('정한 라운드가 끝나면 총자산, 현금 순. 전부 같으면 공동 우승', () => {
    const s = mk(3); s.round = 60; s.cur = 2;
    own(s, 0, '서울', 1); s.players[0].cash = 880; s.bank += 120;
    s.stack = [{ k: 'endTurn' }, { k: 'askBuy', tile: 1 }];
    expect(assets(s, 0)).toBe(1000);
    const g = play(s).do({ t: 'pass' });
    expect(g.s.over?.winners).toEqual([1, 2]);
    expect(g.s.over?.ranking).toEqual([1, 2, 0]);
    expect(rank(g.s).winners).toEqual([1, 2]);
  });
  it('파산할 때까지: 70라운드가 지나면 총자산이 가장 많은 사람이 이긴다', () => {
    const end = (round: number): GameState => {
      const s = mk(3); s.mode = 'last'; s.round = round; s.cur = 2;
      own(s, 1, '서울', 1);
      s.stack = [{ k: 'endTurn' }, { k: 'askBuy', tile: 1 }];
      return play(s).do({ t: 'pass' }).s;
    };
    expect(end(69).over).toBeNull();
    expect(end(70).over?.winners).toEqual([1]);
  });
});

describe('숨은 행동', () => {
  /** 0번 자리가 다음에 보는 증강 창 */
  const next = (s: GameState, why: 'pass' | 'lab' = 'pass'): GameState => {
    const c = clone(s);
    c.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why, choices: [], rerolled: false }, { k: 'askCap', seat: 0 }];
    c.players[0].cap = -2;
    own(c, 0, '서울');
    return play(c).do({ t: 'cap', tile: T('서울') }).s;
  };
  const tiers = (s: GameState): number[] => { const t = pending(s)!; return t.k === 'askAug' ? t.choices.map((a) => AUG_BY_ID[a].tier) : []; };
  it('나침반을 누르면 다음 증강 후보에 프리즘 이상이 꼭 있다', () => {
    let plain = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = mk(2);
      s.rng = seed;
      if (tiers(next(s)).some((t) => t >= 2)) plain++;
      s.players[0].compass = 1;
      const got = tiers(next(s));
      expect(got).toHaveLength(BAL.augChoices);
      expect(got.some((t) => t >= 2)).toBe(true);
    }
    expect(plain).toBeLessThan(200);
  });
  it('7초 누르면 다음 증강 후보가 늘고 전설이 한 장마다 1%로 나온다', () => {
    let legends = 0;
    const N = 3000;
    for (let seed = 1; seed <= N; seed++) {
      const s = mk(2); aug(s, 1, 'charter');
      s.rng = seed;
      s.players[0].hold = 1;
      const c = next(s);
      const t = pending(c)!;
      if (t.k !== 'askAug') throw new Error();
      expect(new Set(t.choices).size).toBe(SECRET.holdChoices);
      expect(t.choices).not.toContain('charter');
      legends += tiers(c).filter((x) => x === 3).length;
    }
    expect(legends / (N * SECRET.holdChoices)).toBeGreaterThan(0.007);
    expect(legends / (N * SECRET.holdChoices)).toBeLessThan(0.013);
  });
  it('둘 다 했으면 후보 늘리기를 먼저 쓰고 나침반은 그다음 증강에 쓴다', () => {
    const s = mk(2);
    s.players[0].hold = s.players[0].compass = 1;
    const g = play(next(s)).do({ t: 'aug', i: 8 });
    expect([g.p[0].hold, g.p[0].compass]).toEqual([2, 1]);
    expect(tiers(next(g.s))).toHaveLength(BAL.augChoices);
  });
  it('내 차례에 한 번씩만 되고, 증강을 받으면 끝난다. 받지 않으면 남는다', () => {
    const g = play(mk(2)).do({ t: 'compass' });
    expect(g.ev).toHaveLength(0); // 다른 사람 화면에 보일 것이 없다
    expect(g.k).toBe('askTurn');
    expect(() => g.do({ t: 'compass' })).toThrow();
    g.do({ t: 'roll', hold: true });
    expect([g.p[0].compass, g.p[0].hold]).toEqual([1, 1]);
    const s = clone(g.s);
    s.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why: 'lab', choices: ['even'], rerolled: false }];
    const no = play(s).do({ t: 'pass' });
    expect([no.p[0].compass, no.p[0].hold]).toEqual([1, 1]);
    const yes = play(s).do({ t: 'aug', i: 0 });
    expect([yes.p[0].compass, yes.p[0].hold]).toEqual([1, 2]);
    yes.s.stack = [{ k: 'endTurn' }, { k: 'askTurn' }];
    yes.s.cur = 0;
    expect(secretActions(yes.s)).toEqual([]); // 기다리는 중이거나 이미 썼다
  });
  it('AI가 고르는 목록에는 없고, 주사위 눈에도 영향이 없다', () => {
    const s = mk(2);
    expect(legalActions(s).some((a) => a.t === 'compass' || (a.t === 'roll' && a.hold))).toBe(false);
    const dice = (hold?: true): number[] => play(s).do(hold ? { t: 'roll', hold } : { t: 'roll' }).has('dice')[0].dice;
    expect(dice(true)).toEqual(dice());
  });
});

describe('엔진 계약', () => {
  it('원본 상태를 바꾸지 않고, JSON을 거쳐도 결과가 같다', () => {
    const s = mk(3); own(s, 1, '서울', 2); aug(s, 0, 'reroll');
    const before = JSON.stringify(s);
    const a = apply(s, { t: 'roll', th: [0.9, 1, 2] });
    expect(JSON.stringify(s)).toBe(before);
    const b = apply(JSON.parse(before) as GameState, { t: 'roll' });
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state)); // 던진 값은 결과에 영향 없음
  });
  it('허용되지 않은 행동은 거부한다', () => {
    expect(() => apply(mk(), { t: 'buy', lvl: 0 })).toThrow();
    expect(() => apply(mk(), { t: 'teleport', tile: 3 })).toThrow();
  });
  it('이벤트마다 그 시점의 상태가 들어 있다', () => {
    const s = mk(); own(s, 1, '서울', 1); aug(s, 0, 'insurance');
    const g = play(s).land(T('서울'));
    const toll = g.has('money').find((m) => m.why === 'toll')!;
    const back = g.has('money').find((m) => m.why === 'insurance')!;
    expect(toll.view.players[0].cash).toBe(1000 - S1);
    expect(back.view.players[0].cash).toBe(1000 - S1 + Math.round(S1 * AUG.insurance)); // 보험
  });
  it('순간이동 간격 숫자가 데이터에서 온다', () => { expect(AUG.teleportEvery).toBeGreaterThanOrEqual(4); });
});
