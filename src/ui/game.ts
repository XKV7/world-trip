/** 게임 화면. 세션에서 온 단계를 차례로 재생하고, 끝나면 선택 창이나 AI로 넘긴다. */
import { askAi } from '../ai/brain';
import { SECRET } from '../data/balance';
import { actor, secretActions } from '../engine/engine';
import type { GameState } from '../engine/types';
import type { Session, Step } from '../net/session';
import { PLACES, TILE_TOP } from '../view/layout';
import type { CamMode, Insets } from '../view/camera';
import type { Stage } from '../view/stage';
import { BOARD } from '../data/board';
import { isDark, tollOf } from '../engine/calc';
import { chatBox } from './chat';
import { Director } from './director';
import { btn, h, won } from './dom';
import { Hud } from './hud';
import { menuPanel } from './menu';
import { Prompt } from './prompt';
import { showResult } from './result';
import { saveSettings, settings } from './settings';
import { josa } from './text';

const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class GameScreen {
  readonly hud: Hud;
  private director: Director;
  private prompt: Prompt;
  private queue: Step[] = [];
  private playing = false;
  private dead = false;
  private cornerUp = 0;
  private shown: GameState;
  private labels = h('div', { class: 'labels', 'aria-hidden': 'true' });
  private pool: HTMLElement[] = [];
  private selected = -1;
  private role = '';
  private skipBtn!: HTMLButtonElement;
  private aiTurn = 0;
  private camBtns = new Map<CamMode, HTMLButtonElement>();

  constructor(private session: Session, private stage: Stage, private root: HTMLElement, private exit: () => void) {
    this.shown = session.state;
    this.hud = new Hud(() => session.seats);
    this.director = new Director(stage, this.hud, () => session.seats, (i) => session.controls(i));
    this.prompt = new Prompt(this.hud, stage, () => session.seats);
    this.prompt.setRaw((a) => session.submit(a));
    root.replaceChildren(this.labels, this.hud.root);
    if (session.chat) this.hud.corner.prepend(chatBox(session.chat).root);
    document.body.dataset.screen = 'game';

    session.onStep = (s) => { this.queue.push(s); void this.pump(); };
    session.onSeats = () => { this.syncLink(); if (!this.playing) this.decide(false); };
    session.onNotice = (t) => this.hud.log(t);
    session.onRestart = () => { if (!this.dead) this.begin(); };
    this.hud.onPlayer = (i) => { this.hud.playerSheet(this.shown, i, session.controls(i), () => {}); };
    stage.onPick = ({ tile, seat }) => {
      if (this.prompt.tapTile(tile)) return;
      if (seat >= 0) { this.hud.playerSheet(this.shown, seat, session.controls(seat), () => {}); return; }
      if (tile < 0) { this.select(-1); this.hud.closeSheet(); return; }
      this.select(tile);
      this.hud.tileSheet(this.shown, tile, () => this.select(-1));
    };
    stage.onCompass = (x, y) => this.tapCompass(x, y);
    stage.onFrame = () => this.drawLabels();
    this.controls();
    this.begin();
  }

  private begin(): void {
    this.run++;
    this.queue = [];
    if (this.playing) {
      // 끝나는 연출을 보는 중에 방장이 새 판을 열었다. 남은 연출을 한꺼번에 끝낸 다음 새 판을 놓는다
      this.playing = false;
      this.stage.tl.instant = true;
      this.stage.tl.flush();
      setTimeout(() => { if (!this.dead) this.begin(); });
      return;
    }
    this.stage.tl.instant = document.hidden;
    this.skipBtn.hidden = true;
    this.shown = this.session.state;
    this.root.querySelector('.result')?.remove();
    this.hud.build();
    this.syncLink();
    this.stage.setTokens(this.session.seats.map((s) => s.look));
    this.stage.dice.hide();
    this.stage.tokens.forEach((t, i) => t.put(this.shown.players[i].pos));
    this.stage.sync(this.shown);
    this.hud.sync(this.shown);
    this.applySettings();
    this.layout();
    this.stage.focus(this.shown.players[this.shown.cur].pos);
    this.stage.rig.set(this.stage.rig.close ? 'follow' : 'full');
    this.stage.rig.snap();
    this.decide();
  }

  private applySettings(): void {
    this.stage.tl.speed = settings.speed;
    this.stage.rig.auto = settings.autoCam;
    this.stage.setReduced(settings.reduced);
  }

  private controls(): void {
    const mode = (m: CamMode, label: string): HTMLButtonElement => {
      const b = btn(label, () => { this.stage.rig.set(m); this.markCam(); }, 'small cam');
      this.camBtns.set(m, b);
      return b;
    };
    const auto = btn('자동', () => {
      saveSettings({ autoCam: !settings.autoCam });
      this.stage.rig.auto = settings.autoCam;
      auto.setAttribute('aria-pressed', String(settings.autoCam));
    }, 'small cam', { 'aria-pressed': settings.autoCam, title: '시점 자동 전환' });
    this.hud.cams.append(mode('full', '전체'), mode('follow', '말'), mode('dice', '주사위'), auto);
    const speed = btn(`${settings.speed}배`, () => {
      const next = ({ 1: 2, 2: 4, 4: 1 } as const)[settings.speed] ?? 1;
      saveSettings({ speed: next });
      this.stage.tl.speed = next;
      speed.textContent = `${next}배`;
    }, 'small', { title: '연출 속도' });
    this.skipBtn = btn('건너뛰기', () => { if (this.playing) { this.stage.tl.instant = true; this.stage.tl.flush(); } }, 'small', { hidden: true });
    this.hud.tools.append(speed, this.skipBtn, btn('메뉴', () => {
      this.root.append(menuPanel(this.stage, () => { this.applySettings(); speed.textContent = `${settings.speed}배`; auto.setAttribute('aria-pressed', String(settings.autoCam)); }, () => this.leave(), this.session.code));
    }, 'small'));
    addEventListener('resize', this.layout);
    this.dockWatch.observe(this.hud.dock);
  }
  private markCam(): void { for (const [m, b] of this.camBtns) b.classList.toggle('on', this.stage.rig.mode === m); }

  private layout = (): void => {
    const w = innerWidth;
    const hgt = innerHeight;
    const phone = w < 700;
    // 선택 창이 커지면 그만큼 보드를 위로 밀어 가리지 않게 한다
    const dock = this.hud.dock.firstElementChild?.getBoundingClientRect().height ?? 0;
    const room = Math.min(hgt * 0.4, dock + 22);
    // 다섯 명부터는 이름표가 여러 줄이라 실제 높이를 잰다
    const many = this.session.seats.length > 4;
    const tags = many ? this.hud.root.querySelector('.players')!.getBoundingClientRect().bottom : 0;
    const i: Insets = phone
      ? { top: many ? 146 : 118, bottom: Math.min(300, hgt * 0.34), left: 6, right: 6 }
      : { top: Math.max(hgt < 800 ? 70 : 82, tags + 14), bottom: Math.max(hgt < 800 ? 118 : 150, room), left: 10, right: 10 };
    // 결과 창이 떠 있으면 남은 자리 가운데에 우승한 말이 오게 한다
    const end = this.root.querySelector('.result .panel')?.getBoundingClientRect();
    if (end && phone) Object.assign(i, { top: 60, bottom: hgt - end.top });
    else if (end) i.right = w - end.left;
    this.stage.rig.setInsets(i);
    // 왼쪽 아래 채팅과 기록이 가운데 선택 창과 겹치면 그 위로 올린다. 글을 쓰는 동안에는 내리지 않는다
    const { corner, dock: d } = this.hud;
    const side = corner.offsetLeft + corner.offsetWidth + 8;
    let up = d.offsetHeight && (w - ((d.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0)) / 2 < side ? hgt - d.offsetTop + 8 : 0;
    if (corner.contains(document.activeElement)) up = Math.max(up, this.cornerUp);
    this.cornerUp = up;
    corner.style.setProperty('--corner-b', `${up}px`);
  };

  private dockWatch = new ResizeObserver(() => { if (!this.dead) this.layout(); });

  /** 숨은 행동. 내 차례에만 되고, 한 사람 화면에만 작은 표시가 뜬다 */
  private taps = 0;
  private tapAt = 0;
  private tapCompass(x: number, y: number): void {
    const now = performance.now();
    this.taps = now - this.tapAt < SECRET.compassGap ? this.taps + 1 : 1;
    this.tapAt = now;
    const s = this.session.state;
    if (this.taps < SECRET.compassTaps || this.playing || !this.session.controls(actor(s)) || !secretActions(s).some((a) => a.t === 'compass')) return;
    this.taps = 0;
    this.hud.float(x, y, '🍀', 'info');
    this.session.submit({ t: 'compass' });
  }

  private select(t: number): void { this.selected = t; this.stage.board.select(t); }

  /** 판이 바뀔 때마다 하나씩 는다. 지난 판의 연출이 새 판 위에 이어지지 않게 한다 */
  private run = 0;
  private async pump(): Promise<void> {
    if (this.playing) return;
    const run = this.run;
    const old = (): boolean => this.dead || run !== this.run;
    this.playing = true;
    this.prompt.clear();
    this.skipBtn.hidden = false;
    while (this.queue.length && !old()) {
      const step = this.queue.shift()!;
      // 밀린 기록이 많으면(재접속) 앞의 것은 바로 넘긴다
      if (this.queue.length > 2) { this.stage.tl.instant = true; this.stage.tl.flush(); }
      for (const ev of step.events) {
        await this.director.play(ev);
        if (old()) return;
      }
      this.shown = step.state;
      this.stage.sync(step.state);
      this.hud.sync(step.state);
      if (this.queue.length <= 2) this.stage.tl.instant = document.hidden;
    }
    this.playing = false;
    this.skipBtn.hidden = true;
    if (!this.dead) this.decide();
  }

  private syncLink(): void {
    this.hud.syncSeats();
    this.root.classList.toggle('unlinked', !this.session.linked);
  }

  /** 지금 누가 무엇을 해야 하는지 보여준다 */
  private decide(fresh = true): void {
    const s = this.session.state;
    // 접속 표시만 바뀐 것이면 고르던 창을 그대로 둔다
    const seatNow = s.over ? -1 : actor(s);
    const role = s.over ? `over${this.session.canRestart()}` : `${seatNow}|${this.session.controls(seatNow)}|${this.session.drives(seatNow)}`;
    if (!fresh && role === this.role) return;
    this.role = role;
    const turn = ++this.aiTurn;
    if (s.over) {
      this.prompt.clear();
      this.root.querySelector('.result')?.remove();
      showResult(this.root, this.session, this.stage, () => this.leave());
      this.layout();
      return;
    }
    const seat = actor(s);
    const ai = this.session.drives(seat);
    if (this.session.controls(seat) && !ai) {
      this.prompt.show(s, (a) => this.session.submit(a));
      return;
    }
    const name = this.session.seats[seat].name;
    this.prompt.waiting(ai ? `${josa(name, '이/가')} 생각하는 중` : `${josa(name, '이/가')} 고르는 중`);
    if (!ai) return;
    void (async () => {
      const [a] = await Promise.all([askAi(ai, s), document.hidden ? null : delay(260 / settings.speed)]);
      if (!this.dead && turn === this.aiTurn && this.session.state === s) this.session.submit(a);
    })();
  }

  /** 가까이 있거나 고른 칸의 이름표 */
  private drawLabels(): void {
    this.markCam();
    const rig = this.stage.rig;
    const s = this.shown;
    const near: number[] = [];
    if (rig.distance < 21) {
      const c = rig.lookAt;
      near.push(...PLACES.map((p, t) => ({ t, d: Math.hypot(p.x - c.x, p.z - c.z) })).filter((x) => x.d < 7.5).sort((a, b) => a.d - b.d).slice(0, 12).map((x) => x.t));
    }
    if (this.selected >= 0 && !near.includes(this.selected)) near.push(this.selected);
    for (let i = 0; i < Math.max(near.length, this.pool.length); i++) {
      let el = this.pool[i];
      if (!el) { el = h('div', { class: 'tlabel' }); this.pool.push(el); this.labels.append(el); }
      const t = near[i];
      if (t === undefined) { el.hidden = true; continue; }
      const pl = PLACES[t];
      const p = this.stage.project(pl.x - pl.bx * 0.36, TILE_TOP, pl.z - pl.bz * 0.36 + 0.42);
      el.hidden = !p.ok;
      if (!p.ok) continue;
      const toll = s.owner[t] >= 0 ? tollOf(s, t) : 0;
      // 이름은 보드에 인쇄돼 있으니 금액만. 고른 칸은 이름까지
      const cost = s.owner[t] >= 0 ? (isDark(s, t) ? '정전' : toll ? `${s.players[s.owner[t]].cap === t ? '수도 ' : ''}통행료 ${won(toll)}` : '통행료 없음') : BOARD[t].price ? won(BOARD[t].price) : '';
      const text = t === this.selected ? BOARD[t].name + (cost ? `\n${cost}` : '') : cost;
      if (!text) { el.hidden = true; continue; }
      if (el.textContent !== text) { el.textContent = text; el.classList.toggle('owned', s.owner[t] >= 0); }
      el.style.transform = `translate(-50%,0) translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
    }
  }

  private leave(): void {
    this.dead = true;
    removeEventListener('resize', this.layout);
    this.dockWatch.disconnect();
    this.stage.tl.instant = false;
    this.stage.tl.flush();
    this.stage.onFrame = () => {};
    this.stage.onPick = () => {};
    this.stage.onCompass = () => {};
    this.prompt.clear();
    this.root.classList.remove('unlinked');
    this.session.leave();
    this.exit();
  }
}
