import type { Stage } from '../view/stage';
import { btn, h } from './dom';
import { guessQuality, saveSettings, settings } from './settings';
import { sound } from './sound';

/** 설정과 나가기 */
export function menuPanel(stage: Stage, changed: () => void, leave: (() => void) | null, code = ''): HTMLElement {
  const wrap = h('div', { class: 'modal', role: 'dialog', 'aria-label': '메뉴' });
  const close = (): void => wrap.remove();
  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): HTMLElement => {
    const b = btn('', () => { set(!get()); paint(); changed(); }, 'small');
    const paint = (): void => { b.textContent = get() ? '켜짐' : '꺼짐'; b.setAttribute('aria-pressed', String(get())); };
    paint();
    return h('div', { class: 'row' }, h('span', {}, label), b);
  };
  const pick = <T extends string | number>(label: string, opts: readonly (readonly [T, string])[], get: () => T, set: (v: T) => void): HTMLElement => {
    const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    const paint = (): void => {
      box.replaceChildren(...opts.map(([v, t]) => btn(t, () => { set(v); paint(); changed(); }, 'small', { 'aria-pressed': String(get() === v) })));
    };
    paint();
    return h('div', { class: 'row' }, h('span', {}, label), box);
  };
  wrap.append(h('div', { class: 'panel' },
    h('header', {}, h('h2', {}, '메뉴'), btn('닫기', close, 'small ghost')),
    code ? h('p', { class: 'sub' }, `방 코드 ${code}`) : null,
    toggle('효과음', () => settings.sfx, (v) => { saveSettings({ sfx: v }); sound.sfxOn = v; }),
    toggle('배경음', () => settings.bgm, (v) => { saveSettings({ bgm: v }); sound.setBgm(v); }),
    pick('연출 속도', [[1, '1배'], [2, '2배'], [4, '4배']] as const, () => settings.speed, (v) => saveSettings({ speed: v })),
    toggle('시점 자동 전환', () => settings.autoCam, (v) => saveSettings({ autoCam: v })),
    toggle('움직임 줄이기', () => settings.reduced, (v) => saveSettings({ reduced: v })),
    pick('화면 품질', [['auto', '자동'], ['high', '상'], ['mid', '중'], ['low', '하']] as const, () => settings.quality, (v) => {
      saveSettings({ quality: v });
      stage.autoQuality = v === 'auto';
      stage.setQuality(v === 'auto' ? guessQuality() : v);
    }),
    h('details', { class: 'help' }, h('summary', {}, '조작과 규칙 요약'),
      h('ul', {},
        h('li', {}, '보드: 마우스 끌기 회전, 오른쪽 끌기 이동, 휠 확대. 손가락 하나 이동, 둘 확대와 회전.'),
        h('li', {}, '칸이나 말, 위쪽 이름표를 누르면 자세한 정보가 나온다.'),
        h('li', {}, '출발을 지나면 월급과 증강 1개. 같은 지역 3도시면 독점으로 통행료 2배.'),
        h('li', {}, '주사위 3개가 모두 같으면 한 턴 더. 무인도에서는 2개만 같아도 나온다.'),
        h('li', {}, '10라운드부터 물가가 올라 통행료가 비싸진다. 4라운드마다 세계 뉴스가 나온다.'))),
    leave ? btn('게임 나가기', () => { close(); leave(); }, 'wide danger') : null,
  ));
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  return wrap;
}
