import { GAME_NAME } from '../data/names';
import { MODES, type ModeId } from '../data/balance';
import { SIZE } from '../data/board';
import { CHARACTERS, fixLook, type Look, randomLook } from '../data/looks';
import { LocalSession } from '../net/local';
import { cleanCode, onlineReady } from '../net/config';
import type { AiLevel, Seat, Session } from '../net/session';
import type { Stage } from '../view/stage';
import { btn, h } from './dom';
import { seatMark } from './hud';
import { menuPanel } from './menu';
import { saveSettings, settings } from './settings';
import { wardrobe } from './wardrobe';

export const AI_NAMES = ['민트', '코코', '바람', '두부', '보리', '호두'];
export const AI_LABEL: Record<AiLevel, string> = { easy: '쉬움', normal: '보통', hard: '어려움' };
export const MAX_SEATS = 6;

/** 내 외형. 처음이면 하나 뽑아 저장한다 */
export function myLook(): Look {
  if (!settings.look) saveSettings({ look: [...randomLook(Math.random)] });
  return fixLook(settings.look);
}
export const modePicker = (mode: ModeId, set: (m: ModeId) => void, locked = false): HTMLElement =>
  h('div', { class: 'row' }, h('span', {}, '길이'), h('div', { class: 'seg' }, (Object.keys(MODES) as ModeId[]).map((m) =>
    btn(MODES[m].name, () => set(m), 'small', { 'aria-pressed': String(mode === m), disabled: locked && mode !== m }))));

/** 꾸미기 창을 열고 닫힐 때까지 뒤의 창을 감춘다 */
export function dressUp(root: HTMLElement, stage: Stage, seat: number, name: string, look: Look, set: (l: Look) => void): void {
  document.body.dataset.dress = '1';
  wardrobe(root, stage, seat, name, look, (l) => { delete document.body.dataset.dress; if (l) set(l); });
}
/** 꾸미는 중에 게임이 시작되거나 방이 사라졌을 때 */
export function undress(stage: Stage): void {
  delete document.body.dataset.dress;
  stage.showScene(null);
}
export const face = (stage: Stage, look: Look, onclick: (() => void) | null, name: string): HTMLElement => {
  const img = h('img', { src: stage.portrait(look), alt: CHARACTERS[look[0]], width: 48, height: 48 });
  return onclick ? h('button', { type: 'button', class: 'face', onclick, 'aria-label': `${name} 꾸미기`, title: '꾸미기' }, img) : h('span', { class: 'face' }, img);
};

export class Home {
  constructor(private root: HTMLElement, private stage: Stage, private play: (s: Session) => void) {
    const code = cleanCode(new URLSearchParams(location.search).get('room') ?? '');
    if (code.length === 5 && onlineReady) this.online(code); else this.main();
  }

  main(): void {
    document.body.dataset.screen = 'home';
    this.stage.rig.set('full');
    const save = LocalSession.saved();
    this.root.replaceChildren(h('div', { class: 'home' },
      h('div', { class: 'title' }, h('h1', {}, GAME_NAME), h('p', {}, `주사위 세 개로 세계 ${SIZE}칸을 도는 보드게임`)),
      h('div', { class: 'panel homecard' },
        save ? btn([h('b', {}, '이어하기'), h('small', {}, `${save.state.round}라운드 · ${save.seats.map((s) => s.name).join(', ')}`)], () => this.play(new LocalSession(save.seats, save.state)), 'main wide two') : null,
        btn('한 기기에서 하기', () => this.local(), save ? 'wide' : 'main wide'),
        btn(onlineReady ? '온라인으로 하기' : [h('b', {}, '온라인으로 하기'), h('small', {}, 'Firebase 설정이 필요하다. README의 "온라인 켜기"를 본다')], () => this.online(''), onlineReady ? 'wide' : 'wide two', { disabled: !onlineReady }),
        btn('설정', () => this.root.append(menuPanel(this.stage, () => {}, null)), 'ghost wide'))));
  }

  /** Firebase는 온라인을 고를 때만 받는다 */
  private online(code: string): void {
    document.body.dataset.screen = 'home';
    this.stage.rig.set('full');
    this.root.replaceChildren(h('div', { class: 'home' }, h('div', { class: 'panel homecard wait' }, h('span', { class: 'dots', 'aria-hidden': 'true' }), '온라인 준비 중')));
    import('./online').then((m) => new m.Online(this.root, this.stage, this.play, () => this.main(), code), () => this.main());
  }

  private local(): void {
    const ai = (i: number): Seat => ({ name: AI_NAMES[i], look: randomLook(Math.random), ai: 'normal', online: true, standIn: false });
    let seats: Seat[] = [{ name: settings.name || '나', look: myLook(), ai: null, online: true, standIn: false }, ai(0), ai(1), ai(2)];
    let mode: ModeId = 'r30';
    const box = h('div', { class: 'panel lobby' });
    const paint = (): void => {
      box.replaceChildren(
        h('header', {}, h('h2', {}, '한 기기에서 하기'), btn('뒤로', () => this.main(), 'small ghost')),
        h('div', { class: 'seats' }, seats.map((s, i) => h('div', { class: 'seat' },
          seatMark(i),
          face(this.stage, s.look, () => dressUp(this.root, this.stage, i, s.name, s.look, (l) => {
            s.look = l;
            if (i === 0) saveSettings({ look: [...l] });
            paint();
          }), s.name),
          h('input', { value: s.name, maxlength: 8, 'aria-label': `${i + 1}번 이름`, oninput: (e: Event) => {
            const v = (e.target as HTMLInputElement).value.trim();
            s.name = v || `${i + 1}번`;
            if (i === 0) saveSettings({ name: v });
          } }),
          h('select', { 'aria-label': `${i + 1}번 조작`, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; s.ai = v === 'me' ? null : (v as AiLevel); } },
            h('option', { value: 'me', selected: s.ai === null }, '사람'),
            ...(['easy', 'normal', 'hard'] as const).map((l) => h('option', { value: l, selected: s.ai === l }, `AI ${AI_LABEL[l]}`))),
          seats.length > 2 ? btn('빼기', () => { seats = seats.filter((_, k) => k !== i); paint(); }, 'small ghost') : null))),
        ...(seats.length < MAX_SEATS ? [btn('자리 추가', () => { seats.push(ai(AI_NAMES.findIndex((n) => !seats.some((s) => s.name === n)))); paint(); }, 'ghost wide')] : []),
        modePicker(mode, (m) => { mode = m; paint(); }),
        btn('시작', () => this.play(LocalSession.start(seats, mode)), 'main wide'));
    };
    paint();
    this.root.replaceChildren(h('div', { class: 'home' }, box));
  }
}
