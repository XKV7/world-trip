import '@fontsource/jua';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './ui/style.css';
import { legalActions, newGame } from './engine/engine';
import type { Session } from './net/session';
import { GameScreen } from './ui/game';
import { Home } from './ui/home';
import { guessQuality, saveSettings, settings } from './ui/settings';
import { sound } from './ui/sound';
import { initPhysics } from './view/dicePhysics';
import { type Quality, Stage } from './view/stage';

const query = new URLSearchParams(location.search);
let played = false;
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const ui = document.querySelector<HTMLElement>('#ui')!;

const forced = query.get('q') as Quality | null;
const stage = new Stage(canvas, forced ?? (settings.quality === 'auto' ? guessQuality() : settings.quality));
stage.autoQuality = !forced && settings.quality === 'auto';
stage.setReduced(settings.reduced);
if (query.has('debug')) stage.drawLimit = Number(query.get('draw')) || 0;
if (query.has('speed')) saveSettings({ speed: Number(query.get('speed')) as 1 | 2 | 4 });
initPhysics().catch(() => { /* 던질 때 다시 받는다 */ });
sound.sfxOn = settings.sfx;
sound.bgmOn = settings.bgm;
addEventListener('pointerdown', () => sound.unlock(), { capture: true });

const goHome = (): void => {
  if (played) {
    const u = new URL(location.href);
    u.searchParams.delete('room');
    history.replaceState(null, '', u);
  }
  stage.dice.hide();
  stage.setTokens([]);
  stage.board.sync(newGame({ players: 2, mode: 'r30', seed: 1 }));
  stage.fx.snow = false;
  new Home(ui, stage, start);
};
const start = (s: Session): void => {
  played = true;
  if (window.__trip) window.__trip.session = s;
  new GameScreen(s, stage, ui, goHome);
};
if (import.meta.env.DEV || query.has('debug')) {
  window.__trip = { stage, start, legal: (s) => legalActions(s.state) };
}
goHome();

if (query.has('debug')) {
  void import('./ui/debug').then((m) => m.showDebug(stage));
}
declare global { interface Window { __trip?: { stage: Stage; start: (s: Session) => void; session?: Session; legal: (s: Session) => unknown[] } } }
