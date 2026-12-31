/** 선택 창. 규칙 판단은 하지 않고 legalActions가 준 것만 보여준다. */
import { AUG_BY_ID, type AugId, TIER_NAMES } from '../data/augments';
import { AUG, BAL, SECRET } from '../data/balance';
import { BOARD, REGIONS, SIZE } from '../data/board';
import { DISRUPTS, NEWS, type DisruptId } from '../data/disrupts';
import { KEY_BY_ID } from '../data/keys';
import { KEY_NAME } from '../data/names';
import {
  buildCost, hasMonopoly, landCost, passCount, sellGain, swapTargets, takeoverCost, teleportReady, tierOdds, tierRow, tollOf,
} from '../engine/calc';
import { actor, diceCount, legalActions, pending, picksAny } from '../engine/engine';
import { fold } from '../engine/hooks';
import type { Action, AugWhy, GameState, Throw } from '../engine/types';
import type { Seat } from '../net/session';
import { REGION_COLORS, SEATS } from '../view/palette';
import type { Stage } from '../view/stage';
import { iconOf, iconUrl } from '../view/textures';
import { btn, h, won } from './dom';
import { augRow, type Hud, seatMark } from './hud';
import { sound } from './sound';
import { josa, LEVELS, oddsText } from './text';

type Of<K extends Action['t']> = Extract<Action, { t: K }>;

export class Prompt {
  /** 칸을 고르는 중이면 그 처리 함수 */
  private tilePick: ((tile: number) => void) | null = null;
  private act: (a: Action) => void = () => {};
  private s!: GameState;
  private key = 0;
  private overlay = h('div', { class: 'overlay', hidden: true });

  constructor(private hud: Hud, private stage: Stage, private seats: () => Seat[]) {
    hud.root.append(this.overlay);
  }

  clear(): void {
    this.tilePick = null;
    this.stage.board.setAims([]);
    this.stage.board.select(-1);
    this.hud.dock.replaceChildren();
    this.hud.dock.className = 'dock';
    this.overlay.hidden = true;
    this.overlay.replaceChildren();
    if (this.stage.dice.holding) this.stage.dice.hide();
    document.body.classList.remove('peeking');
  }
  /** 칸을 눌렀을 때. 선택 중이면 true */
  tapTile(t: number): boolean {
    if (!this.tilePick) return false;
    this.tilePick(t);
    return true;
  }

  waiting(text: string): void {
    this.clear();
    this.hud.dock.append(h('div', { class: 'ticket wait' }, h('span', { class: 'dots', 'aria-hidden': 'true' }), text));
  }

  show(s: GameState, act: (a: Action) => void): void {
    this.clear();
    this.s = s;
    const token = ++this.key;
    this.act = (a) => {
      if (token !== this.key) return;
      this.key++;
      sound.play('click');
      this.clear();
      act(a);
    };
    const t = pending(s)!;
    const seat = actor(s);
    const p = s.players[seat];
    switch (t.k) {
      case 'askTurn': this.turn(); return;
      case 'askSpace': this.tiles('어디로 날아갈까?', legalActions(s).map((a) => (a as Of<'go'>).tile), (tile) => this.act({ t: 'go', tile }), null, '여기로 출발'); return;
      case 'dice': this.dice(t); return;
      case 'askAug': this.augments(t.choices, legalActions(s).some((a) => a.t === 'augReroll'), { setup: '시작 증강', pass: '출발 통과 증강', lab: '증강 연구소', copy: '복제할 증강' }[t.why], seat, t.why); return;
      case 'askBuy': {
        const land = landCost(p, t.tile);
        this.lots(t.tile, legalActions(s).filter((a): a is Of<'buy'> => a.t === 'buy').map((a) => a.lvl), (l) => land + buildCost(p, t.tile, 0, l), (lvl) => ({ t: 'buy', lvl }), '살까?', '사지 않기');
        return;
      }
      case 'askBuild': {
        const from = s.lvl[t.tile];
        this.lots(t.tile, legalActions(s).filter((a): a is Of<'build'> => a.t === 'build').map((a) => a.lvl), (l) => buildCost(p, t.tile, from, l), (lvl) => ({ t: 'build', lvl }), '더 지을까?', '짓지 않기');
        return;
      }
      case 'askToll': {
        const o = s.owner[t.tile];
        const ways = legalActions(s).map((a) => (a as Of<'toll'>).how);
        this.ticket(`${BOARD[t.tile].name} 통행료 ${won(t.amount)}`, `주인 ${this.name(o)}`, [
          ways.includes('proxy') ? this.choice('은행이 대납', '내 돈은 그대로', () => this.act({ t: 'toll', how: 'proxy' }), 'main') : null,
          ways.includes('pass') ? this.choice(`면제권 쓰기`, `${passCount(p)}장 있음`, () => this.act({ t: 'toll', how: 'pass' }), ways.includes('proxy') ? '' : 'main') : null,
          this.choice(`${won(t.amount)} 내기`, p.cash >= t.amount ? `남는 현금 ${won(p.cash - t.amount)}` : `${won(t.amount - p.cash)} 모자람`, () => this.act({ t: 'toll', how: 'pay' })),
        ]);
        return;
      }
      case 'debt': this.debt(t.amount, seat); return;
      case 'askTakeover': {
        const cost = takeoverCost(s, seat, t.tile);
        const o = s.owner[t.tile];
        const next = { ...s, owner: s.owner.slice() };
        next.owner[t.tile] = seat;
        this.ticket(`${josa(BOARD[t.tile].name, '을/를')} 인수할까?`, `${this.name(o)}의 ${LEVELS[s.lvl[t.tile]]} · ${REGIONS[BOARD[t.tile].region]}${fold(s.players[o], 'defenseMult', 1, null) > 1 ? ` · ${AUG_BY_ID.fortress.name} ${AUG.fortressMult}배` : ''}`, [
          this.choice(`${won(cost)}에 인수`, `남는 현금 ${won(p.cash - cost)} · 새 통행료 ${won(tollOf(next, t.tile))}`, () => this.act({ t: 'takeover' }), 'main'),
          this.choice('그냥 두기', '', () => this.act({ t: 'pass' })),
        ], t.tile);
        return;
      }
      case 'askKey':
        this.ticket(`${KEY_NAME} 1장 고르기`, '고르지 않은 카드는 버린다', t.cards.map((id, i) =>
          this.choice(KEY_BY_ID[id].title, KEY_BY_ID[id].text, () => this.act({ t: 'key', i }), 'tall')));
        return;
      case 'askDiscard':
        this.ticket('버릴 방해 카드', `${p.cards.length}장이라 한 장을 버려야 한다`, legalActions(s).map((a) => {
          const { card } = a as Of<'discard'>;
          return this.choice(DISRUPTS[card].name, DISRUPTS[card].text, () => this.act({ t: 'discard', card }), 'tall');
        }));
        return;
      case 'askNews':
        this.ticket('편집장의 선택', '이번 세계 뉴스를 고른다', t.cands.map((c, i) =>
          this.choice(`${c.region >= 0 ? REGIONS[c.region] + ' ' : ''}${NEWS[c.id].name}`, NEWS[c.id].text, () => this.act({ t: 'news', i }), 'tall')));
        return;
      case 'askCo':
        this.tiles('공동 명의로 올릴 상대 도시', legalActions(s).map((a) => (a as Of<'co'>).tile), (tile) => this.act({ t: 'co', tile }), null, '이 도시로');
        return;
      case 'askCap':
        this.tiles('수도로 정할 내 도시', legalActions(s).map((a) => (a as Of<'cap'>).tile), (tile) => this.act({ t: 'cap', tile }), null, '수도로 정하기');
        return;
      case 'askSwap': this.swapGive(seat); return;
      default:
    }
  }

  private name(i: number): string { return this.seats()[i].name; }

  private choice(label: string, sub: string, on: () => void, cls = ''): HTMLElement {
    return h('button', { type: 'button', class: `choice ${cls}`, onclick: on }, h('b', {}, label), sub ? h('small', {}, sub) : null);
  }
  /** 하단 표 모양 창 */
  private ticket(title: Node | string, sub: string, choices: (HTMLElement | null)[], tile = -1, extra: HTMLElement | null = null): HTMLElement {
    const seat = actor(this.s);
    const list = choices.filter((c): c is HTMLElement => c !== null);
    const el = h('div', { class: 'ticket', style: `--seat:${SEATS[seat].color}` },
      h('div', { class: 'thead' },
        tile >= 0 ? this.stamp(tile) : seatMark(seat),
        h('div', {}, h('h2', {}, title), sub ? h('p', {}, sub) : null)),
      extra,
      h('div', { class: 'choices', 'data-n': list.length }, list));
    this.hud.dock.replaceChildren(el);
    if (tile >= 0) this.stage.board.select(tile);
    return el;
  }
  private stamp(tile: number): HTMLElement {
    const t = BOARD[tile];
    return t.region >= 0
      ? h('span', { class: 'stamp', style: `background:${REGION_COLORS[t.region]}` })
      : h('span', { class: 'stamp' }, h('img', { src: iconUrl(iconOf(tile)), alt: '' }));
  }

  // ───────────── 턴 시작 ─────────────
  private turn(): void {
    const s = this.s;
    const p = s.players[s.cur];
    const legal = legalActions(s);
    const n = diceCount(s);
    const cards = legal.filter((a): a is Of<'card'> => a.t === 'card');
    const kinds = [...new Set(p.cards)];
    const notes = [
      p.jailed ? `무인도 ${p.jailTries + 1}번째 시도. 같은 눈 2개 이상이면 탈출` : '',
      p.seized ? '압수당해 주사위 1개' : s.snowRound === s.round ? '폭설이라 주사위 1개' : '',
    ].filter(Boolean).join(' · ');

    const roll = h('button', { type: 'button', class: 'rollbtn', id: 'roll' }, h('b', {}, '굴리기'), h('small', {}, '누르고 있다가 놓기'));
    let t0 = 0;
    let x0 = 0;
    const throwIt = (th: Throw, hold = false): void => { sound.unlock(); this.stage.dice.hold(n); this.key++; const a = this.actKeepDice; a(hold ? { t: 'roll', th, hold } : { t: 'roll', th }); };
    roll.addEventListener('pointerdown', (e) => {
      if (t0 || e.button !== 0) return;
      sound.unlock();
      t0 = performance.now();
      x0 = e.clientX;
      try { roll.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ }
      roll.classList.add('held');
      this.stage.rig.suggest('dice');
      this.stage.dice.hold(n);
      const rattle = (): void => { if (!t0 || !roll.isConnected) return; sound.play('shake'); setTimeout(rattle, 170); };
      rattle();
    });
    const release = (e: PointerEvent): void => {
      if (!t0) return;
      const held = performance.now() - t0;
      const power = Math.min(1, held / 1100);
      t0 = 0;
      throwIt([power, Math.max(-1, Math.min(1, (e.clientX - x0) / 160)), s.turns * 7 + Math.floor(power * 1000)], held >= SECRET.holdMin && held <= SECRET.holdMax && !p.hold);
    };
    roll.addEventListener('pointerup', release);
    roll.addEventListener('pointercancel', release);
    roll.addEventListener('contextmenu', (e) => e.preventDefault());
    roll.addEventListener('click', (e) => { if (e.detail === 0 && !t0) throwIt([0.5, 0, s.turns * 7]); });

    const side: HTMLElement[] = [];
    if (kinds.length) {
      side.push(this.choice(`방해 카드 ${p.cards.length}`, cards.length ? '굴리기 전에 쓴다' : s.cardsUsed ? '이번 턴엔 다 썼다' : '쓸 대상이 없다', () => this.cards(kinds, cards)));
    }
    if (legal.some((a) => a.t === 'escape')) side.push(this.choice('탈출권', '바로 풀려나 굴린다', () => this.act({ t: 'escape' })));
    if (teleportReady(s, s.cur)) {
      side.push(this.choice('순간이동', '굴리는 대신 이동', () =>
        this.tiles('순간이동: 어디로 갈까?', legal.filter((a): a is Of<'teleport'> => a.t === 'teleport').map((a) => a.tile), (tile) => this.act({ t: 'teleport', tile }), () => this.turnAgain(), '여기로 이동')));
    }
    const el = this.ticket(`${this.name(s.cur)}의 차례`, notes || `${BOARD[p.pos].name}에서 출발`, side);
    el.classList.add('turn');
    el.append(roll);
  }
  /** 굴릴 때는 손에 쥔 주사위를 그대로 두고 창만 닫는다 */
  private actKeepDice = (a: Action): void => {
    const act = this.raw;
    this.tilePick = null;
    this.hud.dock.replaceChildren();
    act(a);
  };
  private raw: (a: Action) => void = () => {};
  setRaw(f: (a: Action) => void): void { this.raw = f; }
  private turnAgain(): void {
    this.tilePick = null;
    this.stage.board.setAims([]);
    this.stage.board.select(-1);
    this.turn();
  }

  private cards(kinds: DisruptId[], legal: Of<'card'>[]): void {
    this.ticket('방해 카드 쓰기', '한 장을 고른다', [
      ...kinds.map((k) => {
        const targets = legal.filter((a) => a.card === k);
        const b = this.choice(DISRUPTS[k].name, targets.length ? DISRUPTS[k].text : '지금은 쓸 대상이 없다', () => this.aim(k, targets), 'tall');
        if (!targets.length) b.setAttribute('disabled', '');
        return b;
      }),
      this.choice('돌아가기', '', () => this.turnAgain()),
    ]);
  }
  private aim(card: DisruptId, targets: Of<'card'>[]): void {
    const d = DISRUPTS[card];
    if (d.aim === 'player') {
      this.ticket(`${d.name}: 누구에게?`, d.text, [
        ...targets.map((a) => this.choice(this.name(a.seat!), `현금 ${won(this.s.players[a.seat!].cash)}`, () => this.act(a), 'main')),
        this.choice('돌아가기', '', () => this.turnAgain()),
      ]);
      return;
    }
    this.tiles(`${d.name}: 어느 칸에?`, targets.map((a) => a.tile!), (tile) => this.act({ t: 'card', card, tile }), () => this.turnAgain(), '여기에 쓰기');
  }

  /** 맞교환: 줄 도시, 받을 도시 순서로 고른다 */
  private swapGive(seat: number): void {
    const { give, take } = swapTargets(this.s, seat);
    this.tiles('맞교환 1/2: 내줄 내 도시', give, (g) => {
      this.tiles(`맞교환 2/2: ${josa(BOARD[g].name, '과/와')} 바꿀 상대 도시`, take, (x) => this.act({ t: 'swap', give: g, take: x }), () => this.swapGive(seat), '이 도시와 바꾸기');
    }, () => this.act({ t: 'pass' }), '이 도시를 내주기', '바꾸지 않기');
  }

  /** 보드에서 칸 고르기 */
  private tiles(title: string, list: number[], choose: (t: number) => void, back: (() => void) | null, ok: string, no = '돌아가기'): void {
    const s = this.s;
    let cur = list.find((t) => t > s.players[s.cur].pos) ?? list[0];
    this.stage.rig.suggest('full');
    this.stage.board.setAims(list);
    const info = h('p', {});
    const go = h('button', { type: 'button', class: 'choice main', onclick: () => choose(cur) }, h('b', {}, ok));
    const pickTile = (t: number, follow = false): void => {
      if (t < 0) return; // 보드 바깥을 눌렀다
      if (!list.includes(t)) { info.textContent = `${BOARD[t].name}: 고를 수 없는 칸`; return; }
      cur = t;
      const o = s.owner[t];
      const b = BOARD[t];
      info.textContent = `${b.name}${o >= 0 ? ` · ${this.name(o)}${b.kind === 'city' ? ` · ${LEVELS[s.lvl[t]]}` : ''} · 통행료 ${won(tollOf(s, t))}` : b.price ? ` · 빈 땅 · ${won(b.price)}` : ''}`;
      this.stage.board.select(t);
      this.stage.focus(t);
      if (follow && this.stage.rig.close) this.stage.rig.suggest('follow');
    };
    const step = (d: number): void => pickTile(list[(list.indexOf(cur) + d + list.length) % list.length], true);
    const el = this.ticket(title, '보드에서 칸을 누르거나 버튼으로 옮긴다', [
      go, back ? this.choice(no, '', back) : null,
    ], -1, h('div', { class: 'tilepick' }, btn('이전', () => step(-1), 'small'), info, btn('다음', () => step(1), 'small')));
    el.classList.add('picker');
    pickTile(cur);
    this.tilePick = pickTile;
  }

  // ───────────── 주사위 보정 ─────────────
  private dice(t: Extract<GameState['stack'][number], { k: 'dice' }>): void {
    const s = this.s;
    const sum = t.dice.reduce((a, b) => a + b, 0) + (t.run ? AUG.runway : 0);
    const at = (steps: number): string => BOARD[(s.players[s.cur].pos + steps) % SIZE].name;
    const jailed = t.wasJailed && s.players[s.cur].jailed;
    if (t.phase === 0) {
      this.ticket(`합 ${sum}`, jailed ? '무인도 탈출 시도' : `그대로 가면 ${at(sum)}`, [
        this.choice('그대로 가기', '', () => this.act({ t: 'keep' }), 'main'),
        this.choice('다시 굴리기', `쓰면 ${s.round + AUG.rerollEvery}라운드부터 다시`, () => { this.stage.rig.suggest('dice'); this.act({ t: 'reroll', th: [0.6, 0, s.turns * 7 + 3] }); }),
      ]);
    } else if (t.phase === 1) {
      this.ticket('뺄 주사위 1개', '남은 3개로 이동한다', t.dice.map((d, i) => this.choice(`${d} 빼기`, `합 ${sum - d} · ${at(sum - d)}`, () => this.act({ t: 'drop', i }))));
    } else if (t.phase === 3) {
      this.ticket('활주로 연장', '같은 눈이 나왔다', [
        this.choice(`${sum}칸`, at(sum), () => this.act({ t: 'runway', on: false })),
        this.choice(`${sum + AUG.runway}칸`, at(sum + AUG.runway), () => this.act({ t: 'runway', on: true }), 'main'),
      ]);
    } else {
      this.ticket('한 끗 차이', '합을 1 바꿀 수 있다', legalActions(s).map((a) => (a as Of<'nudge'>).d).sort((a, b) => a - b).map((d) =>
        this.choice(`${sum + d}칸`, at(sum + d), () => this.act({ t: 'nudge', d }), d === 0 ? 'main' : '')));
    }
  }

  // ───────────── 구매와 건설 ─────────────
  private lots(tile: number, levels: number[], cost: (l: number) => number, make: (l: number) => Action, q: string, no: string): void {
    const s = this.s;
    const p = s.players[s.cur];
    const t = BOARD[tile];
    const next = { ...s, owner: s.owner.slice() };
    next.owner[tile] = s.cur;
    const mono = t.region >= 0 && !hasMonopoly(s, t.region, s.cur) && hasMonopoly(next, t.region, s.cur);
    const table = h('div', { class: 'lots' }, levels.map((l) => {
      const c = cost(l);
      return h('button', { type: 'button', class: 'lot', 'data-lvl': l, onclick: () => this.act(make(l)) },
        h('b', {}, t.kind === 'city' ? (l === 0 ? '땅만' : LEVELS[l]) : '사기'),
        h('strong', {}, c ? won(c) : '공짜'),
        h('small', {}, `남는 현금 ${won(p.cash - c)}`),
        h('small', { class: 'toll' }, `통행료 ${won(tollOf(next, tile, s.cur, l))}`));
    }));
    this.ticket(`${t.name} ${q}`, `${t.region >= 0 ? REGIONS[t.region] : '교통'} · 현금 ${won(p.cash)}${mono ? ' · 사면 독점!' : ''}`, [
      this.choice(no, '', () => this.act({ t: 'pass' }), 'slim'),
    ], tile, table);
  }

  // ───────────── 매각 ─────────────
  private debt(amount: number, seat: number): void {
    const s = this.s;
    const p = s.players[seat];
    const all = legalActions(s);
    const rows = all.flatMap((a) => (a.t === 'sell' ? [a.tile] : []));
    const fall = all.some((a) => a.t === 'fall');
    const list = h('div', { class: 'lots sell' }, rows.map((t) => {
      const l = s.lvl[t];
      return h('button', { type: 'button', class: 'lot', onclick: () => this.act({ t: 'sell', tile: t }) },
        h('b', {}, BOARD[t].name),
        h('strong', {}, `+${won(sellGain(p, t, l))}`),
        h('small', {}, BOARD[t].kind === 'city' ? (l ? `${LEVELS[l]} 팔기` : '땅 팔기') : '교통 팔기'),
        h('small', { class: 'toll' }, `지금 통행료 ${won(tollOf(s, t))}`));
    }));
    this.ticket(`${won(amount - p.cash)}이 모자란다`, `낼 돈 ${won(amount)} · 현금 ${won(p.cash)}. 팔 것을 고른다`,
      fall ? [this.choice(`팔지 않고 파산하기 (${AUG_BY_ID.phoenix.name})`, `땅은 ${AUG.ghostRounds}라운드 동안 남는다. ${AUG.ghostHits}번 밟히면 되살아난다`, () => this.act({ t: 'fall' }), 'slim')] : [], -1, list);
  }

  // ───────────── 증강 ─────────────
  private augments(ids: readonly (keyof typeof AUG_BY_ID)[], redraw: boolean, title: string, seat: number, why: AugWhy): void {
    const s = this.s;
    const p = s.players[seat];
    const row = picksAny(s, seat, why) ? this.augPicker(ids) : h('div', { class: 'augcards', 'data-n': ids.length }, ids.map((id, i) => {
      const d = AUG_BY_ID[id];
      return h('button', { type: 'button', class: `augcard t${d.tier}${d.text.length > 70 ? ' long' : ''}`, style: `--i:${i}`, onclick: () => this.act({ t: 'aug', i }) },
        h('span', { class: 'inner' },
          h('span', { class: 'back', 'aria-hidden': 'true' }),
          h('span', { class: 'front' }, h('em', {}, TIER_NAMES[d.tier]), h('b', {}, d.name), h('span', { class: 'desc' }, d.text), h('span', { class: 'take' }, '고르기'))));
    }));
    const peek = btn('보드 보기', () => {
      const on = document.body.classList.toggle('peeking');
      peek.textContent = on ? '카드로 돌아가기' : '보드 보기';
    }, 'ghost peek');
    this.overlay.replaceChildren(h('div', { class: 'augmodal' },
      h('header', {}, seatMark(seat), h('div', {}, h('h2', {}, title), h('p', {}, `${this.name(seat)} · 하나를 고른다 (${p.augs.length}/${BAL.maxAugs})`))),
      why === 'copy' || picksAny(s, seat, why) ? null : h('p', { class: 'odds' }, h('span', {}, '한 장마다'), oddsText(tierOdds(tierRow(p))).map((v, t) => h('em', { class: `t${t}` }, `${TIER_NAMES[t]} ${v}`))),
      row,
      p.augs.length ? h('details', { class: 'mine' }, h('summary', {}, `가진 증강 ${p.augs.length}개`), h('ul', { class: 'auglist' }, p.augs.map((a) => augRow(s, seat, a)))) : null,
      h('footer', {}, redraw ? btn('다시 뽑기 (게임당 1번)', () => this.act({ t: 'augReroll' }), 'ghost') : null,
        legalActions(s).some((a) => a.t === 'pass') ? btn('받지 않기', () => this.act({ t: 'pass' }), 'ghost skip') : null, peek)));
    this.overlay.hidden = false;
    sound.play('card');
  }
  /** 숨은 행동을 한 다음: 등급별 목록에서 하나를 직접 고른다 */
  private augPicker(ids: readonly AugId[]): HTMLElement {
    const list = h('div', { class: 'auglistpick' });
    const tiers = [2, 1, 0].filter((t) => ids.some((id) => AUG_BY_ID[id].tier === t));
    const tabs = tiers.map((t) => btn(TIER_NAMES[t], () => show(t), 'small'));
    const show = (tier: number): void => {
      tabs.forEach((b, k) => b.setAttribute('aria-pressed', String(tiers[k] === tier)));
      list.scrollTop = 0;
      list.replaceChildren(...ids.flatMap((id, i) => {
        const d = AUG_BY_ID[id];
        return d.tier === tier ? [h('button', { type: 'button', class: `augpick t${tier}`, onclick: () => this.act({ t: 'aug', i }) }, h('b', {}, d.name), h('span', {}, d.text))] : [];
      }));
    };
    show(tiers[0]);
    return h('div', { class: 'augpicker' }, h('div', { class: 'seg' }, tabs), list);
  }
}
