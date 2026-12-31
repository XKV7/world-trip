import { BOARD } from '../data/board';
import { assets } from '../engine/calc';
import type { Session } from '../net/session';
import { SEATS } from '../view/palette';
import type { Stage } from '../view/stage';
import { btn, h, won, wonShort } from './dom';
import { seatMark } from './hud';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, at: Record<string, string | number>, text = ''): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
};

/** 라운드별 총자산. 자리마다 색과 선 모양이 다르고 끝에 이름을 붙인다. */
function chart(data: number[][], names: string[]): SVGElement {
  const W = 560, H = 210, L = 44, R = 92, T = 18, B = 26;
  const max = Math.max(100, ...data.flat());
  const step = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => max / s <= 4) ?? 1e5;
  const x = (i: number): number => L + (data.length < 2 ? 0 : (i / (data.length - 1)) * (W - L - R));
  const y = (v: number): number => T + (1 - v / max) * (H - T - B);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', class: 'chart' });
  root.append(svg('title', {}, '라운드별 총자산 그래프'));
  for (let v = 0; v <= max; v += step) {
    root.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, wonShort(v, '')));
  }
  const every = Math.max(1, Math.ceil(data.length / 6));
  for (let i = 0; i < data.length; i += every) root.append(svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, `${i + 1}`));
  const dash = ['', '7 4', '2 4', '10 3 2 3', '14 5', '5 3 5 9'];
  const ends = names.map((n, s) => ({ n, s, y: y(data[data.length - 1]?.[s] ?? 0) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 16);
  const over = ends.length ? ends[ends.length - 1].y - (H - B) : 0;
  if (over > 0) for (const e of ends) e.y -= over;
  if (ends.length) ends[0].y = Math.max(ends[0].y, T);
  names.forEach((_, s) => root.append(svg('polyline', {
    points: data.map((r, i) => `${x(i).toFixed(1)},${y(r[s]).toFixed(1)}`).join(' '), fill: 'none', stroke: SEATS[s].color, 'stroke-width': 3, 'stroke-dasharray': dash[s], 'stroke-linejoin': 'round',
  })));
  for (const e of ends) root.append(svg('text', { x: W - R + 8, y: e.y + 4, fill: SEATS[e.s].dark, class: 'end' }, e.n.slice(0, 7)));
  return root;
}

export function showResult(root: HTMLElement, session: Session, stage: Stage, leave: () => void): void {
  const s = session.state;
  const { ranking, winners } = s.over!;
  const name = (i: number): string => session.seats[i].name;
  const best = Object.entries(s.stats.income).sort((a, b) => b[1] - a[1])[0];
  const top = s.stats.topToll;
  const [bs, bt] = best ? best[0].split(':').map(Number) : [-1, -1];
  stage.rig.set('follow');
  const g = stage.tokens[winners[0]].group.position;
  stage.rig.follow(g.x, g.z);
  stage.tokens[winners[0]].play('win');
  const card = h('div', { class: 'result', role: 'dialog', 'aria-label': '결과' },
    h('div', { class: 'panel' },
      h('p', { class: 'kicker' }, `${s.round}라운드에 끝`),
      h('h2', {}, winners.length > 1 ? `공동 우승 ${winners.map(name).join(', ')}` : `우승 ${name(winners[0])}`),
      h('ol', { class: 'ranks' }, ranking.map((i, k) => h('li', { class: winners.includes(i) ? 'win' : '' },
        h('span', { class: 'n' }, winners.includes(i) ? '1' : String(k + 1)), seatMark(i), h('b', {}, name(i)),
        h('span', {}, s.players[i].alive ? `총자산 ${won(assets(s, i))} · 현금 ${won(s.players[i].cash)}` : '파산')))),
      h('h3', {}, '라운드별 총자산 (만)'),
      chart(s.stats.assets, session.seats.map((x) => x.name)) as unknown as HTMLElement,
      h('dl', { class: 'facts' },
        h('div', {}, h('dt', {}, '최고 통행료'), h('dd', {}, top ? `${won(top.amount)} · ${BOARD[top.tile].name}` : '없음'), h('dd', { class: 'fine' }, top ? `${name(top.payer)} → ${name(top.owner)}` : '')),
        h('div', {}, h('dt', {}, '효자 도시'), h('dd', {}, best ? `${BOARD[bt].name} · 모두 ${won(best[1])}` : '없음'), h('dd', { class: 'fine' }, best ? `주인 ${name(bs)}` : ''))),
      h('footer', {},
        session.canRestart() ? btn('같은 멤버로 다시', () => session.restart(), 'main') : h('p', { class: 'fine' }, '방장이 다시 시작할 수 있다'),
        btn('처음으로', leave, 'ghost'))));
  root.append(card);
}
