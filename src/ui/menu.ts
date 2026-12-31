import { AUG_BY_ID, type AugId, TIER_NAMES } from '../data/augments';
import { BAL, MODES } from '../data/balance';
import { BOARD, CITIES, REGIONS, SIZE, TRANSPORTS } from '../data/board';
import type { Stage } from '../view/stage';
import { tierOdds } from '../engine/calc';
import { btn, h } from './dom';
import { guessQuality, saveSettings, settings } from './settings';
import { sound } from './sound';
import { oddsText } from './text';

/** 숫자가 최근에 바뀐 증강. 설명은 증강 데이터에서 그대로 가져와 어긋나지 않는다 */
const CHANGED: readonly AugId[] = ['punctual', 'charter', 'ceiling', 'phoenix'];
const ODDS = oddsText(tierOdds(BAL.tiers)).map((v, t) => `${TIER_NAMES[t]} ${v}`).join(', ');
const LABS = BOARD.filter((t) => t.kind === 'lab').length;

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
    h('details', { class: 'help' }, h('summary', {}, '최근에 바뀐 숫자'),
      h('ul', {},
        h('li', {}, `보드 ${SIZE}칸: 지역 ${REGIONS.length}곳, 도시 ${CITIES.length}곳, 교통 ${TRANSPORTS.length}곳, 증강 연구소 ${LABS}곳. 도시마다 랜드마크가 다르다.`),
        h('li', {}, `증강 확률: ${ODDS}. 시작 증강부터 끝까지 똑같다.`),
        h('li', {}, '증강 다시 뽑기: 한 게임에 1번. 받지 않고 넘어갈 수도 있다.'),
        ...CHANGED.map((id) => h('li', {}, `${AUG_BY_ID[id].name} (${TIER_NAMES[AUG_BY_ID[id].tier]}): ${AUG_BY_ID[id].text}`)))),
    h('details', { class: 'help' }, h('summary', {}, '조작과 규칙 요약'),
      h('ul', {},
        h('li', {}, '보드: 마우스 끌기 회전, 오른쪽 끌기 이동, 휠 확대. 손가락 하나 이동, 둘 확대와 회전.'),
        h('li', {}, '칸이나 말, 위쪽 이름표를 누르면 자세한 정보가 나온다.'),
        h('li', {}, `출발을 지나면 월급 ${BAL.salary}만과 증강 1개. 같은 지역 3도시면 독점으로 통행료 2배.`),
        h('li', {}, `내 땅에 도착하면 통행료의 ${BAL.visitRate * 100}%를 번다 (최대 ${BAL.visitMax}만). 지역을 처음 독점하면 ${BAL.monoCash}만.`),
        h('li', {}, `같은 눈이 2개면 ${BAL.matchCash[2]}만, 3개면 ${BAL.matchCash[3]}만. 복지기금은 라운드마다 ${BAL.fundDrip}만씩 쌓인다.`),
        h('li', {}, `처음 밟는 지역마다 여권 도장을 찍고 ${BAL.stampCash}만. ${BAL.stampSet}개를 모을 때마다 ${BAL.stampSetCash}만 더.`),
        h('li', {}, `호텔을 지으면 ${BAL.openCash}만, 같은 눈으로 무인도를 나가면 ${BAL.treasure}만. ${BAL.comfortFrom}만 이상 통행료를 내면 ${BAL.comfortRate * 100}%를 돌려받는다.`),
        h('li', {}, `${BAL.landmarkFrom}라운드(${MODES.r15.name} 판은 ${MODES.r15.rounds - BAL.landmarkBefore}라운드)부터 내 호텔에 다시 도착하면 랜드마크로 올릴 수 있다. 한 번에 랜드마크까지 짓지는 못한다. 총자산이 꼴찌면 출발을 지날 때 ${BAL.lastSalary}만을 더 받는다.`),
        h('li', {}, '차례는 판마다 무작위로 정한다. 위쪽 이름표가 차례 순서다.'),
        h('li', {}, '주사위 3개가 모두 같으면 한 턴 더. 무인도에서는 2개만 같아도 나온다.'),
        h('li', {}, `${BAL.inflationFrom}라운드부터 ${BAL.inflationEvery}라운드마다 물가가 ${Math.round(BAL.inflationStep * 100)}%씩 올라 통행료가 비싸진다. ${BAL.newsEvery}라운드마다 세계 뉴스가 나온다. '${MODES.last.name}'는 ${BAL.lateAfter}라운드 뒤로 라운드마다 ${Math.round((BAL.lateGrow - 1) * 100)}%씩 더 오르고, ${MODES.last.rounds}라운드가 지나면 총자산이 가장 많은 사람이 이긴다.`),
        h('li', {}, `증강 후보는 한 장마다 ${ODDS} 확률로 나온다. 마음에 드는 것이 없으면 받지 않아도 된다. 다시 뽑기는 한 게임에 한 번만 쓴다. 상대가 가진 증강은 나오지 않고, ${AUG_BY_ID.copycat.name}로만 똑같이 가질 수 있다.`))),
    leave ? btn('게임 나가기', () => { close(); leave(); }, 'wide danger') : null,
  ));
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  return wrap;
}
