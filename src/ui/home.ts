import { GAME_NAME } from '../data/names';
import { MODES, type ModeId } from '../data/balance';
import type { Look } from '../data/looks';
import { LocalSession } from '../net/local';
import type { AiLevel, Seat, Session } from '../net/session';
import type { Stage } from '../view/stage';
import { btn, h } from './dom';
import { seatMark } from './hud';
import { menuPanel } from './menu';
import { settings } from './settings';

const AI_NAMES = ['민트', '코코', '바람', '두부'];
export const AI_LABEL: Record<AiLevel, string> = { easy: '쉬움', normal: '보통', hard: '어려움' };

export class Home {
  constructor(private root: HTMLElement, private stage: Stage, private play: (s: Session) => void) { this.main(); }

  main(): void {
    document.body.dataset.screen = 'home';
    this.stage.rig.set('full');
    const save = LocalSession.saved();
    this.root.replaceChildren(h('div', { class: 'home' },
      h('div', { class: 'title' }, h('h1', {}, GAME_NAME), h('p', {}, '주사위 세 개로 세계 84칸을 도는 보드게임')),
      h('div', { class: 'panel homecard' },
        save ? btn([h('b', {}, '이어하기'), h('small', {}, `${save.state.round}라운드 · ${save.seats.map((s) => s.name).join(', ')}`)], () => this.play(new LocalSession(save.seats, save.state)), 'main wide two') : null,
        btn('한 기기에서 하기', () => this.local(), save ? 'wide' : 'main wide'),
        btn('설정', () => this.root.append(menuPanel(this.stage, () => {}, null)), 'ghost wide'))));
  }

  private local(): void {
    let seats: Seat[] = [
      { name: settings.name || '나', look: [0, 0, 0, 0, 0] as Look, ai: null, online: true, standIn: false },
      ...[0, 1, 2].map((i): Seat => ({ name: AI_NAMES[i], look: [i + 1, i + 1, 0, 0, 0], ai: 'normal', online: true, standIn: false })),
    ];
    let mode: ModeId = 'r30';
    const box = h('div', { class: 'panel lobby' });
    const paint = (): void => {
      box.replaceChildren(
        h('header', {}, h('h2', {}, '한 기기에서 하기'), btn('뒤로', () => this.main(), 'small ghost')),
        h('div', { class: 'seats' }, seats.map((s, i) => h('div', { class: 'seat' },
          seatMark(i),
          h('input', { value: s.name, maxlength: 8, 'aria-label': `${i + 1}번 이름`, oninput: (e: Event) => { s.name = (e.target as HTMLInputElement).value.trim() || `${i + 1}번`; } }),
          h('select', { 'aria-label': `${i + 1}번 조작`, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; s.ai = v === 'me' ? null : (v as AiLevel); } },
            h('option', { value: 'me', selected: s.ai === null }, '사람'),
            ...(['easy', 'normal', 'hard'] as const).map((l) => h('option', { value: l, selected: s.ai === l }, `AI ${AI_LABEL[l]}`))),
          seats.length > 2 ? btn('빼기', () => { seats = seats.filter((_, k) => k !== i); paint(); }, 'small ghost') : null))),
        ...(seats.length < 4 ? [btn('자리 추가', () => { seats.push({ name: AI_NAMES[seats.length - 1], look: [seats.length, seats.length, 0, 0, 0], ai: 'normal', online: true, standIn: false }); paint(); }, 'ghost wide')] : []),
        h('div', { class: 'row' }, h('span', {}, '길이'), h('div', { class: 'seg' }, (Object.keys(MODES) as ModeId[]).map((m) =>
          btn(MODES[m].name, () => { mode = m; paint(); }, 'small', { 'aria-pressed': String(mode === m) })))),
        btn('시작', () => this.play(LocalSession.start(seats, mode)), 'main wide'));
    };
    paint();
    this.root.replaceChildren(h('div', { class: 'home' }, box));
  }
}
