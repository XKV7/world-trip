import { AUG_BY_ID, TIER_NAMES, type AugId } from '../data/augments';
import { AUG, BAL } from '../data/balance';
import { BOARD, REGIONS } from '../data/board';
import { DISRUPTS } from '../data/disrupts';
import {
  assets, handLimit, hasMonopoly, inflation, isDark, landmarkRound, maxLevel, maxRounds, owned, passCount, stampCount, tollOf, valueAt, visitCash,
} from '../engine/calc';
import { regionsHeld, tollCap } from '../engine/hooks';
import type { GameState } from '../engine/types';
import type { Seat } from '../net/session';
import { REGION_COLORS, SEATS } from '../view/palette';
import { drawPattern, iconOf, iconUrl } from '../view/textures';
import { btn, h, won, wonShort } from './dom';
import { LEVELS } from './text';

const patterns = new Map<number, string>();
/** 자리 무늬 이미지 */
export function patternUrl(seat: number): string {
  let u = patterns.get(seat);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    drawPattern(c.getContext('2d')!, seat, 48);
    u = c.toDataURL();
    patterns.set(seat, u);
  }
  return u;
}
export const seatMark = (seat: number): HTMLElement => h('span', { class: 'mark', style: `background-image:url(${patternUrl(seat)})`, 'aria-hidden': 'true' });

interface PTag { root: HTMLElement; cash: HTMLElement; asset: HTMLElement; chips: HTMLElement; name: HTMLElement; value: number }

export class Hud {
  readonly root = h('div', { class: 'hud' });
  readonly dock = h('div', { class: 'dock', 'aria-live': 'polite' });
  private status = h('div', { class: 'status' });
  private players = h('div', { class: 'players' });
  private logBox = h('div', { class: 'log', role: 'log' });
  private bannerBox = h('div', { class: 'banners' });
  private popBox = h('div', { class: 'pops' });
  private tags: PTag[] = [];
  readonly tools = h('div', { class: 'tools' });
  readonly cams = h('div', { class: 'cams' });
  /** 왼쪽 아래: 채팅(온라인), 그 아래 기록 */
  readonly corner = h('div', { class: 'corner' }, this.logBox);
  readonly sheet = h('div', { class: 'sheet', hidden: true });
  onPlayer: (seat: number) => void = () => {};
  /** 모든 기록 (펼쳐 보기) */
  lines: { text: string; seat: number }[] = [];

  constructor(private seats: () => Seat[]) {
    this.root.append(
      h('div', { class: 'top' }, this.status, this.players, this.tools),
      this.corner, this.cams, this.popBox, this.bannerBox, this.dock, this.sheet,
    );
    this.logBox.addEventListener('click', () => this.logBox.classList.toggle('open'));
    this.build();
  }
  build(): void {
    this.players.replaceChildren();
    this.tags = this.seats().map((s, i) => {
      const cash = h('b', { class: 'cash' });
      const asset = h('span', { class: 'asset' });
      const chips = h('span', { class: 'chips' });
      const name = h('span', { class: 'name' }, s.name);
      const root = h('button', { type: 'button', class: 'ptag', style: `--seat:${SEATS[i].color};--soft:${SEATS[i].soft};--dark:${SEATS[i].dark}`, onclick: () => this.onPlayer(i) },
        seatMark(i), h('span', { class: 'who' }, name, chips), h('span', { class: 'money' }, cash, asset));
      this.players.append(root);
      return { root, cash, asset, chips, name, value: NaN };
    });
    this.players.dataset.n = String(this.tags.length);
  }
  syncSeats(): void {
    this.seats().forEach((s, i) => {
      const t = this.tags[i];
      if (!t) return;
      t.name.textContent = s.name;
      t.root.classList.toggle('offline', !s.online);
      t.root.title = s.standIn ? 'AI가 대신하는 중' : s.online ? '' : '연결 끊김';
    });
  }
  sync(s: GameState): void {
    const inf = Math.round(inflation(Math.max(1, s.round), s.mode) * 100);
    const news = s.festival >= 0 ? `축제 ${REGIONS[s.festival]}` : s.strike >= 0 ? `파업 ${REGIONS[s.strike]}` : s.snowRound === s.round ? '폭설' : '';
    this.status.replaceChildren(
      h('span', { class: 'round' }, h('small', {}, '라운드'), h('b', {}, String(Math.max(1, s.round))), h('small', {}, `/${maxRounds(s)}`)),
      h('span', { class: 'stat' }, h('small', {}, '물가'), h('b', {}, `${inf}%`)),
      h('span', { class: 'stat' }, h('small', {}, '기금'), h('b', {}, wonShort(s.fund, ''))),
      ...(news ? [h('span', { class: 'newschip' }, news)] : []),
    );
    // 이름표는 차례 순서로 놓는다
    const roots = s.order.flatMap((i) => this.tags[i]?.root ?? []);
    if (roots.some((r, k) => this.players.children[k] !== r)) this.players.append(...roots);
    s.players.forEach((p, i) => {
      const t = this.tags[i];
      if (!t) return;
      if (t.value !== p.cash) {
        if (!Number.isNaN(t.value)) {
          t.cash.classList.remove('up', 'down');
          void t.cash.offsetWidth;
          t.cash.classList.add(p.cash > t.value ? 'up' : 'down');
        }
        t.value = p.cash;
      }
      t.cash.textContent = wonShort(p.cash);
      t.asset.textContent = p.alive ? `총 ${wonShort(assets(s, i), '')}` : p.ghostUntil ? `부활 ${p.ghostHits}/${AUG.ghostHits} · ${p.ghostUntil}R까지` : '파산';
      t.root.classList.toggle('now', i === s.cur && !s.over);
      t.root.classList.toggle('dead', !p.alive);
      const state = p.jailed ? '갇힘' : p.space ? '비행 예약' : p.seized ? '주사위 1개' : '';
      t.chips.replaceChildren(
        // 자리가 좁으면 뒤쪽이 잘리므로 급한 것부터 둔다
        ...(state ? [h('i', { class: 'chip s' }, state)] : []),
        h('i', { class: 'chip d', title: '방해 카드와 보관 한도' }, `방해 ${p.cards.length}/${handLimit(p)}`),
        h('i', { class: 'chip a', title: '증강' }, `증강 ${p.augs.length}`),
      );
    });
  }
  log(text: string, seat = -1): void {
    this.lines.push({ text, seat });
    if (this.lines.length > 80) this.lines.shift();
    const line = h('div', { class: 'line' }, seat >= 0 ? seatMark(seat) : null, text);
    this.logBox.append(line);
    while (this.logBox.childElementCount > 40) this.logBox.firstElementChild!.remove();
    this.logBox.scrollTop = this.logBox.scrollHeight;
  }
  /** 가운데 위에 잠깐 뜨는 알림. strong은 큰 사건에만 */
  banner(title: string, sub = '', strong = false, seat = -1): HTMLElement {
    this.bannerBox.replaceChildren();
    const el = h('div', { class: `banner ${strong ? 'strong' : ''}`, style: seat >= 0 ? `--seat:${SEATS[seat].color}` : '' },
      seat >= 0 ? seatMark(seat) : null, h('b', {}, title), sub ? h('span', {}, sub) : null);
    this.bannerBox.append(el);
    return el;
  }
  clearBanner(el?: HTMLElement): void { if (el) el.remove(); else this.bannerBox.replaceChildren(); }
  /** 말 위로 떠오르는 금액 */
  float(x: number, y: number, text: string, kind: 'plus' | 'minus' | 'info'): void {
    const el = h('div', { class: `pop ${kind}`, style: `left:${x}px;top:${y}px` }, text);
    this.popBox.append(el);
    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), 1600);
  }
  bigNumber(n: number, x: number, y: number, note = ''): HTMLElement {
    const el = h('div', { class: 'dicesum', style: `left:${x}px;top:${y}px` }, String(n), note ? h('small', {}, note) : null);
    this.popBox.append(el);
    return el;
  }

  closeSheet(): void { this.sheet.hidden = true; }
  private openSheet(title: Node | string, body: (Node | null)[], close: () => void): void {
    this.sheet.replaceChildren(
      h('header', {}, h('h2', {}, title), btn('닫기', () => { this.closeSheet(); close(); }, 'small ghost')),
      h('div', { class: 'body' }, ...body),
    );
    this.sheet.hidden = false;
  }

  /** 칸 정보: 단계별 통행료표, 주인, 장치 */
  tileSheet(s: GameState, tile: number, close: () => void): void {
    const t = BOARD[tile];
    const o = s.owner[tile];
    const name = (i: number): string => this.seats()[i].name;
    const d = s.dev[tile];
    const notes = [
      d ? h('p', { class: 'warnline' }, `${name(d.seat)}의 ${DISRUPTS[d.kind].name}`) : null,
      isDark(s, tile) ? h('p', { class: 'warnline' }, `정전 중 (${s.dark[tile].until}라운드에 끝남)`) : null,
      t.region >= 0 && s.festival === t.region ? h('p', { class: 'warnline' }, '축제 중: 통행료 2배') : null,
      t.region >= 0 && s.strike === t.region ? h('p', { class: 'warnline' }, '파업 중: 통행료 0') : null,
      o >= 0 && s.players[o].cap === tile ? h('p', { class: 'warnline' }, `${name(o)}의 수도: 인수·태풍·정전이 통하지 않는다`) : null,
      o >= 0 && s.buzz[tile] ? h('p', { class: 'warnline' }, `입소문: 통행료 +${Math.round(s.buzz[tile] * AUG.buzzStep * 100)}%`) : null,
    ];
    const head = h('span', { class: 'tilehead' },
      t.kind === 'city' ? h('i', { class: 'swatch', style: `background:${REGION_COLORS[t.region]}` }) : h('img', { src: iconUrl(iconOf(tile)), alt: '' }),
      t.name);
    const ownerLine = h('p', { class: 'ownerline' }, o >= 0 ? seatMark(o) : null, o >= 0 ? `주인 ${name(o)}` : '주인 없음');
    if (t.kind === 'city') {
      const as = o >= 0 ? o : s.cur;
      const top = Math.max(maxLevel(s, as), s.lvl[tile]);
      const mono = o >= 0 && hasMonopoly(s, t.region, o);
      this.openSheet(head, [
        h('p', { class: 'sub' }, `${REGIONS[t.region]} · 땅값 ${won(t.price)} · 가치 ${won(valueAt(tile, Math.max(0, s.lvl[tile])))}${mono ? ' · 독점' : ''}`),
        ownerLine, ...notes,
        h('table', { class: 'tolls' }, h('tbody', {}, LEVELS.slice(0, top + 1).map((n, l) =>
          h('tr', { class: o >= 0 && s.lvl[tile] === l ? 'on' : '' }, h('th', {}, n), h('td', {}, l ? `건설 ${won(Math.floor(t.price * BAL.build[l] + 0.5))}` : `땅값 ${won(t.price)}`), h('td', {}, h('b', {}, won(tollOf(s, tile, as, l))))))),
        ),
        top < 4 ? h('p', { class: 'fine' }, `${landmarkRound(s)}라운드부터 내 호텔에 다시 도착하면 ${LEVELS[4]}로 올릴 수 있다`) : null,
        h('p', { class: 'fine' }, o >= 0 ? `지금 물가, 증강, 독점을 반영한 통행료. 주인이 오면 ${won(visitCash(s, tile))}을 번다` : `${name(as)} 기준 예상 통행료`),
      ], close);
      return;
    }
    if (t.kind === 'transport') {
      const n = o >= 0 ? owned(s, o).filter((x) => BOARD[x].kind === 'transport').length : 0;
      this.openSheet(head, [ownerLine, ...notes,
        h('table', { class: 'tolls' }, h('tbody', {}, [1, 2, 3, 4].map((k) => h('tr', { class: n === k ? 'on' : '' }, h('th', {}, `${k}개 소유`), h('td', {}, h('b', {}, won(BAL.transportToll[k]))))))),
        h('p', { class: 'fine' }, o >= 0 ? `지금 통행료 ${won(tollOf(s, tile))} (물가 반영). 주인이 오면 ${won(visitCash(s, tile))}을 번다` : `가격 ${won(t.price)}. 건물을 지을 수 없고 인수되지 않는다.`)], close);
      return;
    }
    const about: Record<string, string> = {
      start: `지나거나 도착하면 월급 ${won(BAL.salary)}과 증강 1개`,
      key: '카드를 한 장 뽑는다', trap: '방해 카드 1장을 얻는다', lab: '증강 1개를 고른다',
      tax: `현금의 ${BAL.taxRate * 100}%를 낸다 (최대 ${won(BAL.taxMax)})`,
      jail: '갇힌다. 같은 눈 2개 이상이 나오거나 세 번 굴리면 나간다. 같은 눈으로 나가면 보물 ' + won(BAL.treasure),
      fund: `쌓인 기금 전부를 받는다 (지금 ${won(s.fund)}). 라운드마다 ${won(BAL.fundDrip)}씩 쌓인다`, fee: `복지기금에 ${won(BAL.fundFee)}을 낸다`,
      space: '다음 턴에 굴리는 대신 원하는 칸으로 간다',
    };
    this.openSheet(head, [h('p', {}, about[t.kind]), ...notes], close);
  }

  /** 플레이어 정보: 증강, 카드, 소유 도시 */
  playerSheet(s: GameState, seat: number, mine: boolean, close: () => void): void {
    const p = s.players[seat];
    const lands = owned(s, seat);
    const cards = new Map<string, number>();
    for (const c of p.cards) cards.set(DISRUPTS[c].name, (cards.get(DISRUPTS[c].name) ?? 0) + 1);
    const esc = p.held.filter((x) => x.startsWith('escape')).length;
    this.openSheet(h('span', { class: 'tilehead' }, seatMark(seat), this.seats()[seat].name), [
      h('p', { class: 'sub' }, p.alive ? `현금 ${won(p.cash)} · 총자산 ${won(assets(s, seat))} · ${p.laps}바퀴 · 여권 도장 ${stampCount(p)}/${REGIONS.length}` : p.ghostUntil ? `파산했다. ${p.ghostUntil}라운드까지 상대가 내 땅을 ${AUG.ghostHits - p.ghostHits}번 더 밟으면 되살아난다` : '파산했다'),
      h('h3', {}, `증강 ${p.augs.length}/${BAL.maxAugs}`),
      p.augs.length ? h('ul', { class: 'auglist' }, p.augs.map((a: AugId) => augRow(s, seat, a))) : h('p', { class: 'fine' }, '아직 없다'),
      h('h3', {}, `방해 카드 ${p.cards.length}/${handLimit(p)}`),
      h('p', { class: 'fine' }, mine ? [...cards].map(([k, n]) => (n > 1 ? `${k} ${n}장` : k)).join(', ') || '없음' : '상대의 카드는 장수만 보인다'),
      passCount(p) || esc ? h('p', { class: 'fine' }, [passCount(p) ? `통행료 면제권 ${passCount(p)}장` : '', esc ? `무인도 탈출권 ${esc}장` : ''].filter(Boolean).join(' · ')) : null,
      h('h3', {}, `소유 ${lands.length}곳`),
      h('ul', { class: 'lands' }, lands.map((t) => h('li', {},
        h('i', { class: 'swatch', style: `background:${BOARD[t].region >= 0 ? REGION_COLORS[BOARD[t].region] : '#b8c7cc'}` }),
        h('span', {}, BOARD[t].name), h('small', {}, BOARD[t].kind === 'city' ? LEVELS[s.lvl[t]] : '교통'), h('b', {}, won(tollOf(s, t)))))),
    ], close);
  }
}

export function augRow(s: GameState, seat: number, a: AugId): HTMLElement {
  const p = s.players[seat];
  const d = AUG_BY_ID[a];
  const wait = (at: number): string => (s.round < at ? ` (${at}라운드부터)` : ' (지금 가능)');
  const extra = a === 'teleport' ? wait(p.teleportAt) : a === 'charter' ? wait(p.charterAt) : a === 'proxy' ? wait(p.proxyAt) : a === 'nudge' ? wait(p.nudgeAt) : a === 'reroll' ? wait(p.rerollAt) : a === 'fourth' ? wait(p.fourthAt)
    : a === 'coown' ? (p.co >= 0 ? ` (${BOARD[p.co].name})` : p.co === -2 ? ' (고를 도시를 기다림)' : ' (끝남)')
    : a === 'capital' ? (p.cap >= 0 ? ` (${BOARD[p.cap].name})` : p.cap === -2 ? ' (고를 도시를 기다림)' : ' (끝남)')
    : a === 'swap' ? (p.swap ? ' (아직 안 씀)' : ' (씀)')
    : a === 'ceiling' ? ` (지금 상한 ${won(tollCap(inflation(s.round, s.mode)))})`
    : a === 'globe' ? ` (지금 ${regionsHeld(s, seat)}개 지역)` : '';
  return h('li', { class: `aug t${d.tier}` }, h('em', {}, TIER_NAMES[d.tier]), h('b', {}, d.name), h('span', {}, d.text + extra));
}
