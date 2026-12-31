/** 이벤트를 순서대로 보여준다. 판단은 하지 않는다. */
import { AUG_BY_ID, TIER_NAMES } from '../data/augments';
import { AUG } from '../data/balance';
import { BOARD, FUND, REGIONS, REGION_TILES, SIZE } from '../data/board';
import { DISRUPTS, NEWS } from '../data/disrupts';
import { KEY_BY_ID } from '../data/keys';
import { KEY_NAME } from '../data/names';
import { landmarkRound } from '../engine/calc';
import type { Ev, Party } from '../engine/types';
import type { Seat } from '../net/session';
import { spot } from '../view/board';
import { regionCenter } from '../view/fx';
import { PLACES } from '../view/layout';
import type { Stage } from '../view/stage';
import { h, won } from './dom';
import { type Hud } from './hud';
import { sound } from './sound';
import { inflationRises, inflationText, josa, LEVELS, logLine, NOTICE, QUIET } from './text';

const EXTRA = { match: '같은 눈 3개', nonstop: AUG_BY_ID.nonstop.name, twice: AUG_BY_ID.timelord.name } as const;

export class Director {
  private sum: HTMLElement | null = null;
  private lastDice: number[] = [];
  /** 돈이 같은 사람에게 여러 번 떠오를 때 겹치지 않게 */
  private stackY = 0;

  constructor(private stage: Stage, private hud: Hud, private seats: () => Seat[], private mine: (seat: number) => boolean) {}

  private name(i: number): string { return this.seats()[i]?.name ?? ''; }

  private at(p: Party): { x: number; z: number } {
    if (p === 'bank') return { x: 0, z: -3 };
    if (p === 'fund') return PLACES[FUND];
    const g = this.stage.tokens[p].group.position;
    return { x: g.x, z: g.z };
  }
  private float(p: Party, text: string, kind: 'plus' | 'minus' | 'info'): void {
    const a = this.at(p);
    const s = this.stage.project(a.x, 1.2, a.z);
    this.stackY = (this.stackY + 1) % 3;
    if (s.ok) this.hud.float(s.x, s.y - this.stackY * 22, text, kind);
  }
  private clearSum(): void { this.sum?.remove(); this.sum = null; }
  private get tl() { return this.stage.tl; }
  /** 도중에 던져도 게임이 멈추지 않게 */
  async play(ev: Ev): Promise<void> {
    try { await this.run(ev); } catch (e) { console.error('연출 오류', ev.e, e); }
    const line = logLine(ev, (i) => this.name(i));
    if (line) this.hud.log(line, 'seat' in ev ? ev.seat : -1);
    this.hud.sync(ev.view);
  }

  private async show(title: string, sub: string, ms: number, strong = false, seat = -1): Promise<void> {
    if (this.tl.instant) return;
    const el = this.hud.banner(title, sub, strong, seat);
    await this.tl.wait(ms);
    el.remove();
  }

  private async run(ev: Ev): Promise<void> {
    const { stage, tl } = this;
    const { rig, board, fx, dice } = stage;
    switch (ev.e) {
      case 'round':
        fx.snow = false;
        board.syncDark(ev.view);
        this.hud.sync(ev.view); // 안내와 위쪽 숫자가 같이 바뀌게
        if (ev.round === 1) await this.show('이번 판 차례', ev.view.order.map((i) => this.name(i)).join(' → '), 1400);
        if (inflationRises(ev.round, ev.mode)) await this.show('물가 상승!', inflationText(ev.round, ev.mode), 1000);
        if (ev.round === landmarkRound(ev.view)) { sound.play('big'); await this.show(`${LEVELS[4]} 개방!`, '내 호텔에 다시 도착하면 올릴 수 있다', 1400); }
        break;
      case 'turn': {
        this.clearSum();
        dice.hide();
        stage.arrange(ev.view);
        stage.focus(ev.view.players[ev.seat].pos);
        rig.suggest(rig.portrait ? 'follow' : 'full');
        sound.play('turn');
        await this.show(ev.extra ? '한 턴 더!' : `${this.name(ev.seat)}의 차례`, '', this.mine(ev.seat) ? 500 : 420, false, ev.seat);
        break;
      }
      case 'dice': {
        this.clearSum();
        if (tl.speed < 4) rig.suggest('dice');
        const tk = stage.tokens[ev.seat];
        tk.play('throw');
        if (!dice.holding && !tl.instant) { dice.hold(ev.dice.length); sound.play('shake'); await tl.wait(320); }
        sound.play('roll');
        await dice.roll(ev.dice, ev.th);
        this.lastDice = ev.dice.slice();
        if (tl.instant) break;
        this.sumAt(ev.dice.reduce((a, b) => a + b, 0), ev.dice.length > 3 ? '4개 중 3개' : '');
        await tl.wait(380);
        break;
      }
      case 'diceDone': {
        if (this.lastDice.length > ev.dice.length) {
          const left = ev.dice.slice();
          this.lastDice.forEach((d, i) => { const k = left.indexOf(d); if (k >= 0) left.splice(k, 1); else dice.drop(i); });
        }
        if (tl.instant) break;
        const note = !ev.moves ? '탈출 실패' : ev.match >= 3 ? '셋 다 같은 눈!' : '';
        this.sumAt(ev.moves ? ev.steps : ev.sum, note);
        await tl.wait(note ? 620 : 300);
        break;
      }
      case 'move': {
        const tk = stage.tokens[ev.seat];
        this.clearSum();
        stage.focus(ev.from);
        if (tl.speed < 4 || rig.portrait) rig.suggest('follow');
        if (ev.mode === 'walk' || ev.mode === 'back') {
          await tl.wait(160);
          tk.play('walk');
          let i = 0;
          for (const t of ev.path) {
            stage.focus(t);
            sound.play('hop', i++);
            await tk.hop(t, 150, 0.42, ev.mode === 'back' ? -1 : 1);
            this.trail(ev.seat, t);
          }
          tk.play('idle');
        } else if (ev.mode === 'tour') {
          sound.play('fly');
          tk.play('joy');
          rig.suggest('full');
          for (let i = 1; i <= 13; i++) await tk.hop((ev.from + i * (SIZE / 13)) % SIZE, 125, 1.6);
          tk.play('idle');
        } else {
          sound.play(ev.mode === 'jail' ? 'bad' : 'fly');
          const to = ev.path[ev.path.length - 1];
          rig.suggest(rig.portrait ? 'follow' : 'full');
          stage.focus(to);
          await tk.hop(to, 850, 5);
          fx.dust(to, 8);
        }
        break;
      }
      case 'pass':
        if (tl.instant) break;
        await fx.light(0, '#ffd27a', 450);
        break;
      case 'money': {
        const secret = ev.why === 'start';
        if (secret) break;
        if (typeof ev.from === 'number') { this.float(ev.from, `-${won(ev.amount)}`, 'minus'); }
        if (typeof ev.to === 'number') this.float(ev.to, `+${won(ev.amount)}`, 'plus');
        const mineGain = typeof ev.to === 'number';
        sound.play(mineGain ? 'coin' : 'pay');
        if (!tl.instant) await fx.coins(this.at(ev.from), this.at(ev.to), ev.amount);
        break;
      }
      case 'buy':
        sound.play('buy');
        fx.dust(ev.tile, 8);
        await board.raiseFlag(ev.tile, ev.seat);
        break;
      case 'level': {
        if (ev.why === 'typhoon') {
          sound.play('wind');
          rig.suggest(rig.portrait ? 'follow' : 'full');
          stage.focus(ev.tile);
          if (tl.instant) break;
          await fx.typhoon(ev.tile, () => { rig.shake(0.5); void board.setLevel(ev.tile, ev.to, 'blow'); });
          await tl.wait(200);
        } else if (ev.why === 'quake') {
          sound.play('quake');
          rig.shake(1);
          fx.dust(ev.tile, 14);
          await board.setLevel(ev.tile, ev.to, 'crumble');
        } else {
          sound.play(ev.to >= 3 ? 'big' : 'build');
          fx.dust(ev.tile, 12);
          await board.setLevel(ev.tile, ev.to, 'grow');
          if (ev.to >= 3 && !tl.instant) {
            const p = spot(ev.tile);
            fx.confetti(p.x, p.z, 40, ev.seat);
            await this.show(`${BOARD[ev.tile].name} ${LEVELS[ev.to]} 완공`, this.name(ev.seat), 900, true, ev.seat);
          }
        }
        break;
      }
      case 'monopoly': {
        const c = regionCenter(ev.region);
        sound.play('big');
        fx.confetti(c.x, c.z, 70, ev.seat);
        await this.show(`${REGIONS[ev.region]} 독점!`, `${this.name(ev.seat)} · 통행료 2배`, 1200, true, ev.seat);
        break;
      }
      case 'toll': {
        if (ev.how === 'ghost') {
          await this.show(`기사회생 ${ev.view.players[ev.owner].ghostHits}/${AUG.ghostHits}`, `파산한 ${this.name(ev.owner)}의 땅, 통행료 없음`, 900, false, ev.owner);
          break;
        }
        if (ev.how === 'dark' || ev.how === 'strike') {
          await this.show(ev.how === 'dark' ? '정전 중' : '파업 중', '통행료를 내지 않는다', 700, false, ev.seat);
          break;
        }
        const big = ev.amount >= 100;
        if (ev.how === 'pay') {
          if (big) { sound.play('bad'); rig.shake(0.6); }
          await this.show(`통행료 ${won(ev.amount)}`, `${this.name(ev.seat)} → ${this.name(ev.owner)} · ${BOARD[ev.tile].name}`, big ? 1000 : 520, big, ev.owner);
          if (big) stage.tokens[ev.seat].play('sad');
        } else await this.show(ev.how === 'proxy' ? '은행이 대납' : '면제권 사용', `${won(ev.amount)}을 내지 않는다`, 800, false, ev.seat);
        break;
      }
      case 'sell':
        sound.play('pay');
        this.float(ev.seat, `+${won(ev.gain)}`, 'plus');
        if (ev.to >= 0) await board.setLevel(ev.tile, ev.to, 'crumble');
        else { board.sync(ev.view); await tl.wait(180); }
        break;
      case 'takeover':
        sound.play('buy');
        await board.raiseFlag(ev.tile, ev.seat);
        await this.show(`${BOARD[ev.tile].name} 인수`, `${this.name(ev.seat)} · ${won(ev.cost)}`, 800, false, ev.seat);
        break;
      case 'key': {
        const k = KEY_BY_ID[ev.card];
        sound.play('card');
        await this.card('key', KEY_NAME, k.title, k.text, 1500);
        break;
      }
      case 'held':
        if (ev.used) await this.show(KEY_BY_ID[ev.card].title, '보관 카드를 썼다', 700, false, ev.seat);
        break;
      case 'card': {
        const d = DISRUPTS[ev.card];
        sound.play('card');
        const where = ev.target >= 0 ? this.name(ev.target) : ev.tile >= 0 ? BOARD[ev.tile].name : '';
        if (ev.tile >= 0) { stage.focus(ev.tile); rig.suggest(rig.portrait ? 'follow' : 'full'); }
        await this.show(d.name, `${this.name(ev.seat)} → ${ev.tile >= 0 && ev.target >= 0 ? `${where}의 ${BOARD[ev.tile].name}` : where}`, 850, false, ev.seat);
        if (ev.card === 'mine' || ev.card === 'barricade') { board.syncDevices(ev.view); await fx.light(ev.tile, '#ff8a5a', 500); }
        if (ev.card === 'blackout') { sound.play('power'); fx.spark(ev.tile); board.syncDark(ev.view); await tl.wait(500); }
        if (ev.card === 'seize' || ev.card === 'pickpocket') { stage.tokens[ev.target].play('sad'); await tl.wait(300); }
        break;
      }
      case 'cardGet':
        sound.play('card');
        this.float(ev.seat, this.mine(ev.seat) ? `방해: ${DISRUPTS[ev.card].name}` : '방해 카드 +1', 'info');
        if (this.mine(ev.seat)) await this.card('trap', '방해 카드', DISRUPTS[ev.card].name, DISRUPTS[ev.card].text, 1100);
        else await tl.wait(380);
        break;
      case 'mine':
        board.syncDevices(ev.view);
        sound.play('boom');
        rig.shake(1.2);
        stage.tokens[ev.seat].play('sad');
        await fx.explode(ev.tile);
        await this.show('지뢰!', `${josa(this.name(ev.owner), '이/가')} 묻은 지뢰 · ${won(ev.amount)}`, 700, false, ev.owner);
        break;
      case 'barricade':
        board.syncDevices(ev.view);
        sound.play('crack');
        rig.shake(0.7);
        fx.splinter(ev.tile);
        await this.show('바리케이드!', `${BOARD[ev.tile].name}에서 멈췄다`, 800, false, ev.owner);
        break;
      case 'jail':
        sound.play('bad');
        stage.tokens[ev.seat].play('jail');
        await this.show('무인도에 갇혔다', this.name(ev.seat), 750, false, ev.seat);
        break;
      case 'free':
        stage.tokens[ev.seat].play('joy');
        await this.show(ev.how === 'aug' ? '갇히지 않는다' : '무인도 탈출', this.name(ev.seat), 600, false, ev.seat);
        break;
      case 'space':
        sound.play('fly');
        await this.show('비행 예약', '다음 턴에 원하는 칸으로', 800, false, ev.seat);
        break;
      case 'extra':
        await this.show('한 턴 더', EXTRA[ev.why], 600, false, ev.seat);
        break;
      case 'augGet': {
        const a = AUG_BY_ID[ev.id];
        const legend = a.tier === 3;
        sound.play(legend ? 'big' : 'aug');
        stage.tokens[ev.seat].play('joy');
        if (legend) { fx.confetti(0, 0, 60); rig.shake(0.5); }
        await this.card(`aug t${a.tier}`, `${this.name(ev.seat)} · ${TIER_NAMES[a.tier]}`, a.name, a.text, legend ? 2400 : this.mine(ev.seat) ? 700 : 1100);
        break;
      }
      case 'augUse':
        this.float(ev.seat, AUG_BY_ID[ev.id].name, 'info');
        break;
      case 'co':
        await this.show(ev.end ? '공동 명의 종료' : '공동 명의', `${this.name(ev.seat)} · ${BOARD[ev.tile].name}`, 700, false, ev.seat);
        break;
      case 'cap':
        await this.show(ev.end ? '수도 해제' : `수도 ${BOARD[ev.tile].name}`, this.name(ev.seat), 800, !ev.end, ev.seat);
        break;
      case 'swap':
        sound.play('buy');
        stage.focus(ev.tile);
        await Promise.all([board.raiseFlag(ev.tile, ev.seat), board.raiseFlag(ev.give, ev.from)]);
        await this.show('맞교환', `${this.name(ev.seat)} ${BOARD[ev.give].name} ↔ ${this.name(ev.from)} ${BOARD[ev.tile].name}`, 1300, false, ev.seat);
        break;
      case 'news': await this.news(ev.id, ev.region); fx.snow = ev.id === 'snow'; break;
      case 'revive':
        sound.play('big');
        await fx.light(ev.view.players[ev.seat].pos, '#ffe08a', 700);
        await this.show('두 번째 인생', `${josa(this.name(ev.seat), '이/가')} 다시 일어선다`, 1200, true, ev.seat);
        break;
      case 'bankrupt':
        sound.play('broke');
        stage.tokens[ev.seat].play('broke');
        await this.show('파산', this.name(ev.seat) + (ev.view.players[ev.seat].ghostUntil ? ` · 땅은 ${AUG.ghostRounds}라운드 동안 남는다` : ''), 1700, true, ev.seat);
        board.sync(ev.view);
        stage.tokens[ev.seat].group.visible = false;
        break;
      case 'comeback':
        sound.play('big');
        stage.tokens[ev.seat].group.visible = true;
        await fx.light(ev.view.players[ev.seat].pos, '#ffe08a', 700);
        stage.tokens[ev.seat].play('joy');
        fx.confetti(0, 0, 60);
        await this.show('기사회생', `${josa(this.name(ev.seat), '이/가')} 땅과 건물을 모두 갖고 되살아났다`, 1800, true, ev.seat);
        break;
      case 'ghostEnd':
        sound.play('crack');
        board.sync(ev.view);
        await this.show('기사회생 실패', `${this.name(ev.seat)}의 땅이 사라졌다`, 1100, false, ev.seat);
        break;
      case 'notice':
        if (ev.seat >= 0 && !QUIET.has(ev.code)) await this.show(NOTICE[ev.code], '', 750, false, ev.seat);
        break;
      case 'over': {
        this.clearSum();
        rig.suggest('full');
        sound.play('win');
        const w = ev.winners[0];
        const g = stage.tokens[w].group.position;
        stage.tokens[w].play('joy');
        for (let i = 0; i < 3; i++) { fx.confetti(g.x * (1 - i * 0.4), g.z * (1 - i * 0.4), 60); await tl.wait(260); }
        await this.show('여행 끝', `우승 ${ev.winners.map((x) => this.name(x)).join(', ')}`, 1500, true, w);
        break;
      }
      default:
    }
  }

  private sumAt(n: number, note: string): void {
    this.clearSum();
    const c = this.stage.dice.center(this.stage.tokens[0].group.position.clone());
    const p = this.stage.project(c.x, 2.4, c.z);
    this.sum = this.hud.bigNumber(n, p.x, p.y, note);
  }

  /** 카드 한 장을 보여준다. 누르면 바로 넘어간다. */
  private async card(cls: string, kind: string, title: string, text: string, ms: number): Promise<void> {
    if (this.tl.instant) return;
    const el = h('button', { type: 'button', class: `showcard ${cls}` }, h('em', {}, kind), h('b', {}, title), h('span', {}, text));
    this.hud.root.append(el);
    const tap = new Promise<void>((r) => { el.onclick = () => r(); });
    await Promise.race([this.tl.wait(ms), tap]);
    el.remove();
  }

  private trail(seat: number, tile: number): void {
    const p = PLACES[tile];
    this.stage.tokens[seat].trail(this.stage.fx, p.x - p.bx * 0.36, p.z - p.bz * 0.36);
  }

  private async news(id: keyof typeof NEWS, region: number): Promise<void> {
    const { stage, tl } = this;
    const { fx, rig } = stage;
    const n = NEWS[id];
    rig.suggest(rig.portrait && region >= 0 ? 'follow' : 'full');
    if (region >= 0) stage.focus(REGION_TILES[region][1]);
    sound.play('news');
    const wait = this.show(`세계 뉴스: ${region >= 0 ? REGIONS[region] + ' ' : ''}${n.name}`, n.text, 1900, true);
    if (tl.instant) return;
    if (id === 'festival') for (let i = 0; i < 3; i++) { fx.region(region, 12, ['#d92f3c', '#f2b200', '#1f63d6', '#1d9a55']); sound.play('hop', i * 3); await tl.wait(380); }
    if (id === 'strike') { for (const t of REGION_TILES[region]) { fx.dust(t, 8); sound.play('crack'); await tl.wait(200); } }
    if (id === 'quake') { sound.play('quake'); rig.shake(2); for (const t of REGION_TILES[region]) fx.dust(t, 14); }
    if (id === 'snow') fx.snow = true;
    if (id === 'aid' || id === 'holiday') fx.confetti(0, 0, 30);
    await wait;
  }
}
