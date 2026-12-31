/** 온라인 방: 만들기, 코드나 링크로 들어가기, 대기실 (최대 6명) */
import { MODES } from '../data/balance';
import { fixLook, type Look, randomLook } from '../data/looks';
import { cleanCode } from '../net/config';
import { type OnlineSession, Room, SEAT_KEYS, type SeatKey } from '../net/online';
import type { AiLevel, Session } from '../net/session';
import type { Stage } from '../view/stage';
import { chatBox } from './chat';
import { btn, graft, h } from './dom';
import { AI_LABEL, AI_NAMES, dressUp, face, modePicker, myLook, undress } from './home';
import { seatMark } from './hud';
import { saveSettings, settings } from './settings';

/** 주소에 방 코드를 남겨 새로고침해도 돌아오게 한다 */
export function setRoomUrl(code: string | null): void {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code); else u.searchParams.delete('room');
  history.replaceState(null, '', u);
}
const slow = <T>(p: Promise<T>): Promise<T> => Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('서버에 연결하지 못했다. 인터넷 연결과 Firebase 설정을 확인한다.')), 12_000))]);
const why = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e);
  if (/auth\/(operation-not-allowed|admin-restricted-operation|configuration-not-found)/.test(m)) return 'Firebase 콘솔에서 익명 로그인을 켜야 한다.';
  if (/auth\/network/.test(m)) return '인터넷에 연결돼 있지 않다.';
  return /[가-힣]/.test(m) ? m : `연결하지 못했다 (${m})`;
};

export class Online {
  private box = h('div', { class: 'panel lobby', 'data-online': '' });
  private room: Room | null = null;
  private note = '';
  private nameTimer = 0;
  /** 친구가 보낸 링크로 왔는가 */
  private invited: boolean;
  /** 열린 방 목록 구독 끊기 */
  private off: () => void = () => {};
  private chat: ReturnType<typeof chatBox> | null = null;

  constructor(private root: HTMLElement, private stage: Stage, private play: (s: Session) => void, private back: () => void, code = '') {
    root.replaceChildren(h('div', { class: 'home' }, this.box));
    this.invited = !!code;
    if (code) void this.resume(code); else this.door('');
  }

  /** 새로고침이나 재접속이면 이름을 묻지 않고 내 자리로 돌아간다 */
  private async resume(code: string): Promise<void> {
    this.busy('방을 찾는 중');
    try {
      const room = await slow(Room.resume(code));
      if (room) this.enter(room); else this.door(code);
    } catch (e) { this.note = why(e); this.door(code); }
  }
  private busy(text: string): void {
    this.box.replaceChildren(h('div', { class: 'wait' }, h('span', { class: 'dots', 'aria-hidden': 'true' }), text));
  }
  private leave(): void { this.off(); setRoomUrl(null); this.back(); }

  /** 이름과 외형을 정하고, 방을 만들거나 열린 방을 골라 들어가거나 코드로 들어간다 */
  private door(code: string): void {
    this.off();
    const look = myLook();
    const name = h('input', { value: settings.name, maxlength: 8, placeholder: '이름', 'aria-label': '내 이름', oninput: () => saveSettings({ name: name.value.trim() }) });
    const codeIn = h('input', { class: 'codein', value: code, maxlength: 8, placeholder: this.invited ? '방 코드' : '잠긴 방 코드', 'aria-label': '방 코드', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' });
    const who = (): string => settings.name || '여행자';
    const go = async (text: string, f: () => Promise<Room>): Promise<void> => {
      this.note = '';
      this.off();
      this.busy(text);
      const room = f();
      try { this.enter(await slow(room)); } catch (e) {
        // 늦게라도 자리가 잡히면 비운다. 아무도 없는 방이 목록에 남지 않게
        room.then((r) => (this.room?.code === r.code ? undefined : r.leave())).catch(() => {});
        this.note = why(e);
        this.door(codeIn.value);
      }
    };
    const enter = (c: string): void => void go('들어가는 중', () => Room.join(c, who(), myLook()));
    const join = (): void => {
      const c = cleanCode(codeIn.value);
      if (c.length < 5) { this.note = '방 코드는 5글자다.'; this.door(codeIn.value); return; }
      enter(c);
    };
    codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    const make = (open: boolean, label: string, sub: string): HTMLButtonElement =>
      btn([h('span', {}, label), h('small', {}, sub)], () => void go('방을 만드는 중', () => Room.create(who(), myLook(), 'r30', open)), `two ${this.invited ? '' : 'main'}`);
    this.box.replaceChildren(
      h('header', {}, h('h2', {}, this.invited ? '친구 방에 들어가기' : '온라인으로 하기'), btn('뒤로', () => this.leave(), 'small ghost')),
      h('div', { class: 'seat' }, face(this.stage, look, () => dressUp(this.root, this.stage, 0, who(), look, (l) => { saveSettings({ look: [...l] }); this.door(codeIn.value); }), '나'), name),
      this.invited ? '' : this.openRooms(enter),
      h('div', { class: 'seat' }, codeIn, btn('들어가기', join, this.invited ? 'main' : '')),
      this.note ? h('p', { class: 'warn', role: 'alert' }, this.note) : '',
      h('div', { class: 'makes' }, make(true, '열린 방 만들기', '목록에 보이고 누구나 들어온다'), make(false, '잠긴 방 만들기', '코드나 링크로만 들어온다')));
  }

  /** 열린 방 목록. 새 방이 생기거나 사람이 늘면 바로 바뀐다 */
  private openRooms(enter: (code: string) => void): HTMLElement {
    const list = h('div', { class: 'rooms', 'aria-live': 'polite' }, h('p', { class: 'fine' }, '열린 방을 찾는 중'));
    const say = (t: string): void => list.replaceChildren(h('p', { class: 'fine' }, t));
    let off: () => void = () => {};
    let gone = false;
    this.off = () => { gone = true; off(); };
    slow(new Promise<void>((ok, no) => {
      Room.watchOpen((rooms) => {
        ok();
        if (gone) return;
        if (!rooms.length) { say('지금은 열린 방이 없다. 아래에서 만들 수 있다.'); return; }
        list.replaceChildren(...rooms.map((r) => btn([
          h('b', {}, `${r.name}의 방`), h('span', { class: 'fine' }, MODES[r.mode].name), h('span', { class: 'count' }, `${r.n}/${SEAT_KEYS.length}`), h('span', { class: 'go' }, r.n < SEAT_KEYS.length ? '들어가기' : '꽉 참'),
        ], () => enter(r.code), 'room', { disabled: r.n >= SEAT_KEYS.length })));
      }, no).then((f) => { if (gone) f(); else off = f; }, no);
    })).catch((e: unknown) => {
      if (!gone) say(/permission/i.test(String(e)) ? '열린 방 목록을 볼 수 없다. Firebase 보안 규칙을 새것으로 게시했는지 확인한다.' : why(e));
    });
    return h('section', {}, h('h3', {}, '열린 방'), list);
  }

  private enter(room: Room): void {
    this.room = room;
    this.note = '';
    setRoomUrl(room.code);
    room.onChange = () => { if (!room.session) this.paint(); };
    room.onGone = (t) => {
      if (room.session) return;
      this.note = t;
      this.chat = null;
      undress(this.stage);
      setRoomUrl(null);
      this.root.replaceChildren(h('div', { class: 'home' }, this.box));
      this.door(room.code);
    };
    room.onStart = (s: OnlineSession) => { undress(this.stage); this.play(s); };
    this.chat = chatBox(room);
    this.root.querySelector('.home')!.append(h('div', { class: 'corner' }, this.chat.root));
    this.paint();
    room.begin();
  }

  private paint(): void {
    const room = this.room!;
    const host = room.isHost;
    const filled = SEAT_KEYS.filter((k) => room.players[k]);
    const typing = document.activeElement instanceof HTMLInputElement && document.activeElement.dataset.me !== undefined ? document.activeElement : null;
    const link = `${location.origin}${location.pathname}?room=${room.code}`;
    const copy = btn('링크 복사', () => {
      const done = (t: string): void => { copy.textContent = t; setTimeout(() => { copy.textContent = '링크 복사'; }, 1600); };
      navigator.clipboard?.writeText(link).then(() => done('복사했다'), () => prompt('이 주소를 친구에게 보낸다', link)) ?? prompt('이 주소를 친구에게 보낸다', link);
    }, 'small');
    const waiting = room.meta.status === 'playing' ? '게임을 불러오는 중' : host ? '' : '방장이 시작하기를 기다리는 중';
    const view = [
      h('header', {}, h('h2', {}, '대기실'), btn('나가기', () => { void room.leave(); this.leave(); }, 'small ghost')),
      h('div', { class: 'roomcode' }, h('span', {}, h('small', {}, room.meta.open ? '열린 방 · 코드' : '잠긴 방 · 코드'), h('b', {}, room.code)), copy,
        typeof navigator.share === 'function' ? btn('보내기', () => void navigator.share({ title: '지구 한바퀴', text: `방 코드 ${room.code}`, url: link }).catch(() => {}), 'small') : null),
      h('div', { class: 'seats' }, SEAT_KEYS.map((k) => this.seat(k, filled.indexOf(k), host))),
      host ? modePicker(room.meta.mode, (m) => room.setMode(m)) : modePicker(room.meta.mode, () => {}, true),
      !room.linked ? h('p', { class: 'warn', role: 'alert' }, '연결이 끊겼다. 다시 잇는 중이다.') : this.note ? h('p', { class: 'warn', role: 'alert' }, this.note) : '',
      waiting ? h('div', { class: 'wait' }, h('span', { class: 'dots', 'aria-hidden': 'true' }), waiting)
        : btn(filled.length < 2 ? '친구나 AI가 한 명 더 필요하다' : `${filled.length}명으로 시작`, () => {
          this.note = '';
          room.start().catch((e: unknown) => { this.note = why(e); this.paint(); });
        }, 'main wide', { disabled: filled.length < 2 })];
    graft(this.box, view, typing);
    // 자리가 바뀌면 말 앞의 무늬도 바뀐다
    this.chat?.paint();
  }

  private seat(k: SeatKey, order: number, host: boolean): HTMLElement {
    const room = this.room!;
    const p = room.players[k];
    if (!p) {
      return h('div', { class: 'seat empty' }, h('span', { class: 'nomark' }), h('span', { class: 'who' }, '빈자리'),
        host ? btn('AI 넣기', () => {
          const used = Object.values(room.players).map((x) => x.name);
          room.setAi(k, AI_NAMES.find((n) => !used.includes(n)) ?? 'AI', randomLook(Math.random), 'normal');
        }, 'small') : null);
    }
    const look = fixLook(p.look.split(',').map(Number), order);
    if (p.uid === room.uid) {
      const send = (l: Look): void => room.setMe(settings.name || '여행자', l);
      const input = h('input', { value: p.name, maxlength: 8, 'aria-label': '내 이름', 'data-me': '', oninput: (e: Event) => {
        saveSettings({ name: (e.target as HTMLInputElement).value.trim() });
        clearTimeout(this.nameTimer);
        this.nameTimer = window.setTimeout(() => send(myLook()), 350);
      } });
      return h('div', { class: 'seat' }, seatMark(order), face(this.stage, look, () => dressUp(this.root, this.stage, order, p.name, look, (l) => { saveSettings({ look: [...l] }); send(l); }), p.name),
        input, room.meta.seat === k ? h('span', { class: 'tagchip' }, '방장') : null);
    }
    return h('div', { class: 'seat' }, seatMark(order), face(this.stage, look, null, p.name),
      h('span', { class: 'who' }, h('b', {}, p.name), h('small', {}, p.ai ? 'AI' : p.online === false ? '연결 끊김' : '접속 중')),
      room.meta.seat === k ? h('span', { class: 'tagchip' }, '방장') : null,
      host && p.ai ? h('select', { 'aria-label': `${p.name} 실력`, onchange: (e: Event) => room.setAi(k, p.name, look, (e.target as HTMLSelectElement).value as AiLevel) },
        (['easy', 'normal', 'hard'] as const).map((l) => h('option', { value: l, selected: p.ai === l }, `AI ${AI_LABEL[l]}`))) : null,
      host ? btn(p.ai ? '빼기' : '내보내기', () => room.clear(k), 'small ghost') : null);
  }
}
