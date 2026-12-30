/**
 * Firebase Realtime Database로 하는 최대 6인 온라인.
 * 상태와 행동 기록을 한 번에 쓰고, 서버 규칙이 "version이 정확히 1 큰 쓰기"만 받아들인다. 그래서 같은 행동이 두 번 도착하거나
 * 두 사람이 동시에 써도 하나만 남는다. 다른 화면은 행동 기록을 번호 순서대로 엔진에 다시 넣어 같은 이벤트를 재생한다.
 */
import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence, signInAnonymously } from 'firebase/auth';
import {
  connectDatabaseEmulator, type Database, get, getDatabase, goOffline, goOnline, limitToLast, onChildAdded, onChildRemoved,
  onDisconnect, onValue, orderByChild, orderByKey, push, query, ref, remove, serverTimestamp, set, startAt, type Unsubscribe, update,
} from 'firebase/database';
import type { ModeId } from '../data/balance';
import { SIZE } from '../data/board';
import { fixLook, type Look } from '../data/looks';
import { upgrade } from '../engine/calc';
import { actor, apply, newGame } from '../engine/engine';
import type { Action, GameState } from '../engine/types';
import { CODE_CHARS, fbConfig, useEmulator } from './config';
import type { AiLevel, Chat, Msg, Seat, Session, Step } from './session';

export type SeatKey = 's0' | 's1' | 's2' | 's3' | 's4' | 's5';
export const SEAT_KEYS: readonly SeatKey[] = ['s0', 's1', 's2', 's3', 's4', 's5'];
export interface PlayerNode { uid?: string; name: string; look: string; ai?: AiLevel; online?: boolean; left?: number }
export interface MetaNode { host: string; seat: SeatKey; status: 'lobby' | 'playing'; mode: ModeId; created: number; open?: true }
/** 열린 방 목록의 한 줄 */
export interface OpenNode { name: string; n: number; mode: ModeId; at: number }
interface StateNode { v: number; game: number; order: string; actor: SeatKey; json: string; over: boolean }
interface ChatNode { seat: SeatKey; name: string; text: string; at: number }
interface ActionNode { a: string; uid: string; at: number; h: number }

const DAY = 86_400_000;
/** 끊긴 뒤 AI가 대신하기까지. 규칙은 60초, 시계 오차만큼 조금 더 기다린다 */
const STAND_IN = 61_500;
const START = '"start"';

/** 상태가 화면마다 같은지 견주는 지문 (FNV-1a) */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

let ready: Promise<{ db: Database; uid: string }> | null = null;
function connect(): Promise<{ db: Database; uid: string }> {
  ready ??= (async () => {
    const app = initializeApp(fbConfig);
    const auth = getAuth(app);
    const db = getDatabase(app);
    if (useEmulator) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectDatabaseEmulator(db, '127.0.0.1', 9000);
    }
    await setPersistence(auth, browserLocalPersistence);
    await auth.authStateReady();
    const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
    return { db, uid: user.uid };
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

/** 그제 이전에 만들어진 방을 치운다. 실패해도 새 방 만들기에는 영향이 없다 */
async function sweep(db: Database): Promise<void> {
  const today = Math.floor(Date.now() / DAY);
  await Promise.all(Array.from({ length: 14 }, async (_, i) => {
    const day = today - 2 - i;
    const codes = Object.keys(((await get(ref(db, `index/${day}`))).val() as Record<string, true> | null) ?? {}).slice(0, 20);
    for (const c of codes) {
      await remove(ref(db, `rooms/${c}`)).catch(() => {});
      await remove(ref(db, `index/${day}/${c}`)).catch(() => {});
    }
  })).catch(() => {});
}

export class Room implements Chat {
  meta!: MetaNode;
  players: Partial<Record<SeatKey, PlayerNode>> = {};
  linked = true;
  /** 로비에 보여줄 것이 바뀜 */
  onChange: () => void = () => {};
  onStart: (s: OnlineSession) => void = () => {};
  /** 내보내졌거나 방이 사라짐 */
  onGone: (why: string) => void = () => {};
  session: OnlineSession | null = null;
  onMessage: () => void = () => {};
  private listed: OpenNode | null = null;
  private listWait = 0;
  private chat = new Map<string, ChatNode>();
  private subs: Unsubscribe[] = [];
  private offset = 0;
  private timer = 0;
  private hostGone = 0;
  private closed = false;
  private opening = false;

  private constructor(readonly db: Database, readonly uid: string, readonly code: string) {}

  /** 열린 방 목록을 지켜본다. 최근 것부터 */
  static async watchOpen(show: (rooms: (OpenNode & { code: string })[]) => void, fail: (e: Error) => void): Promise<Unsubscribe> {
    const { db } = await connect();
    return onValue(query(ref(db, 'open'), orderByChild('at'), limitToLast(30)), (s) => {
      const all = Object.entries((s.val() ?? {}) as Record<string, OpenNode>).map(([code, r]) => ({ ...r, code }));
      for (const r of all) if (Date.now() - r.at > DAY) void remove(ref(db, `open/${r.code}`)).catch(() => {});
      show(all.filter((r) => Date.now() - r.at <= DAY).sort((a, b) => b.at - a.at));
    }, fail);
  }
  static async create(name: string, look: Look, mode: ModeId, open: boolean): Promise<Room> {
    const { db, uid } = await connect();
    void sweep(db);
    for (let i = 0; i < 6; i++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
      try {
        await update(ref(db, `rooms/${code}`), {
          meta: { host: uid, seat: 's0', status: 'lobby', mode, created: serverTimestamp(), ...(open ? { open } : {}) },
          'players/s0': { uid, name, look: look.join(), online: true },
        });
      } catch { continue; }
      void set(ref(db, `index/${Math.floor(Date.now() / DAY)}/${code}`), true).catch(() => {});
      return new Room(db, uid, code).open();
    }
    throw new Error(open ? '열린 방을 만들지 못했다. Firebase 보안 규칙을 새것으로 게시했는지 확인한다.' : '방을 만들지 못했다. 잠시 뒤 다시 해 본다.');
  }
  static async join(code: string, name: string, look: Look): Promise<Room> {
    const { db, uid } = await connect();
    const room = new Room(db, uid, code);
    if (await room.seated()) return room.open();
    for (const k of SEAT_KEYS) {
      const ok = await set(ref(db, `rooms/${code}/players/${k}`), { uid, name, look: look.join(), online: true }).then(() => true, () => false);
      if (ok) return room.open();
    }
    throw new Error('들어갈 수 없다. 코드가 틀렸거나, 자리가 꽉 찼거나(최대 6명), 이미 시작했거나, 24시간이 지난 방이다.');
  }

  /** 이미 내 자리가 있는 방이면 돌아간다. 아니면 null */
  static async resume(code: string): Promise<Room | null> {
    const { db, uid } = await connect();
    const room = new Room(db, uid, code);
    return (await room.seated()) ? room.open() : null;
  }
  /** 규칙상 자리에 앉은 사람만 읽을 수 있으니, 읽히면 내 자리가 있는 것이다 */
  private seated(): Promise<boolean> { return get(this.at()).then((s) => s.exists(), () => false); }

  private at(p = ''): ReturnType<typeof ref> { return ref(this.db, `rooms/${this.code}${p}`); }
  get mySeat(): SeatKey | null { return SEAT_KEYS.find((k) => this.players[k]?.uid === this.uid) ?? null; }
  get isHost(): boolean { return this.meta.host === this.uid; }
  get now(): number { return Date.now() + this.offset; }
  get expired(): boolean { return this.now - this.meta.created > DAY; }

  private async open(): Promise<Room> {
    const s = (await get(this.at())).val() as { meta: MetaNode; players: Record<SeatKey, PlayerNode> };
    this.meta = s.meta;
    this.players = s.players;
    if (this.expired) throw new Error('만들어진 지 24시간이 지나 만료된 방이다.');
    return this;
  }
  /** 화면이 준비된 뒤 구독을 시작한다 */
  begin(): void {
    const lost = (): void => this.gone('방에서 나왔다.');
    const talk = query(this.at('/chat'), orderByKey(), limitToLast(50));
    this.subs.push(
      onValue(ref(this.db, '.info/serverTimeOffset'), (v) => { this.offset = (v.val() as number) ?? 0; }),
      onValue(ref(this.db, '.info/connected'), (v) => { void this.link(v.val() === true); }),
      onValue(this.at('/meta'), (v) => { if (v.exists()) { this.meta = v.val() as MetaNode; this.changed(); } }, lost),
      onValue(this.at('/players'), (v) => {
        this.players = (v.val() ?? {}) as Partial<Record<SeatKey, PlayerNode>>;
        if (!this.mySeat) { this.gone('방장이 자리를 비웠다. 다시 들어올 수 있다.'); return; }
        // 새로고침 전의 옛 연결이나 다른 탭이 늦게 끊기며 내 표시를 끄면 다시 켠다
        if (this.linked && this.players[this.mySeat]?.online === false) void this.link(true);
        this.changed();
      }, lost),
      onValue(ref(this.db, `open/${this.code}`), (v) => { this.listed = v.val() as OpenNode | null; }, () => {}),
      onChildAdded(talk, (s) => { this.chat.set(s.key!, s.val() as ChatNode); this.onMessage(); }),
      // 50개를 넘겨 밀려난 것과, 먼저 보여줬다가 서버가 거절한 내 말
      onChildRemoved(talk, (s) => { this.chat.delete(s.key!); this.onMessage(); }),
    );
    this.timer = window.setInterval(() => this.tick(), 1000);
  }
  /** 연결될 때마다: 끊기면 서버가 접속 표시를 꺼 주도록 걸어 두고, 접속 중으로 표시 */
  private async link(ok: boolean): Promise<void> {
    this.linked = ok;
    this.changed();
    const k = this.mySeat;
    if (!ok || !k || this.closed) return;
    try {
      await onDisconnect(this.at(`/players/${k}`)).update({ online: false, left: serverTimestamp() });
      await update(this.at(`/players/${k}`), { online: true, left: null });
    } catch { /* 자리가 사라졌으면 players 구독이 알려 준다 */ }
  }
  private changed(): void {
    if (this.closed) return;
    this.onChange();
    this.list();
    this.session?.refresh();
    if (this.meta.status === 'playing' && !this.session && !this.opening) void this.enter();
  }
  /** 방장이 목록을 방과 맞춘다. 시작하면 내리고, 방장이 끊기면 서버가 내린다 (이어받은 방장이 다시 올린다) */
  private list(): void {
    if (this.closed || !this.linked || !this.isHost || Date.now() < this.listWait) return;
    const at = ref(this.db, `open/${this.code}`);
    const { open, status, mode, created } = this.meta;
    const host = this.players[this.meta.seat];
    if (!open || status !== 'lobby' || !host || this.expired) {
      if (this.listed) void remove(at).catch(() => {});
      return;
    }
    const want: OpenNode = { name: host.name, n: Object.keys(this.players).length, mode, at: created };
    const now = this.listed;
    if (now && now.name === want.name && now.n === want.n && now.mode === want.mode) return;
    onDisconnect(at).remove().then(() => set(at, want)).catch(() => { this.listWait = Date.now() + 5000; });
  }
  private async enter(): Promise<void> {
    this.opening = true;
    try {
      const n = (await get(this.at('/state'))).val() as StateNode | null;
      if (!n || this.closed) return;
      if ((JSON.parse(n.json) as GameState).owner.length !== SIZE) { this.gone('게임이 새 버전으로 바뀌어 이 방은 이어서 할 수 없다. 새 방을 만든다.'); return; }
      this.session = new OnlineSession(this, n);
      this.onStart(this.session);
    } catch { /* 다음 변화 때 다시 시도 */ } finally { this.opening = false; }
  }
  private gone(why: string): void { if (this.closed) return; this.close(); this.onGone(why); }
  private close(): void {
    this.closed = true;
    clearInterval(this.timer);
    this.subs.forEach((f) => f());
    this.session?.stop();
  }

  /** 끊긴 지 60초가 넘었는가 */
  standIn(k: SeatKey): boolean {
    const p = this.players[k];
    return !!p && !p.ai && p.online === false && this.now - (p.left ?? 0) > STAND_IN;
  }
  private tick(): void {
    this.list();
    this.session?.refresh();
    const h = this.players[this.meta.seat];
    if (!this.linked || this.isHost || (h?.online && h.uid === this.meta.host)) { this.hostGone = 0; return; }
    // 방장이 끊겼다. 앞자리 접속자부터 차례로 이어받는다
    this.hostGone++;
    const rank = SEAT_KEYS.filter((k) => this.players[k]?.online).indexOf(this.mySeat!);
    if (this.hostGone >= 4 + rank * 2) {
      this.hostGone = 0;
      void update(this.at('/meta'), { host: this.uid, seat: this.mySeat }).catch(() => {});
    }
  }

  // ───────────── 채팅 ─────────────
  messages(): Msg[] {
    const order = this.session?.keys ?? SEAT_KEYS.filter((k) => this.players[k]);
    const mine = this.mySeat;
    return [...this.chat].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, m]) => ({ id, seat: order.indexOf(m.seat), name: m.name, text: m.text, mine: m.seat === mine }));
  }
  /** 말과 보낸 시각을 함께 써서 규칙이 도배를 막게 한다 */
  async send(text: string): Promise<void> {
    const k = this.mySeat;
    if (!k) return;
    await update(this.at(), {
      [`chat/${push(this.at('/chat')).key}`]: { seat: k, name: this.players[k]!.name, text, at: serverTimestamp() },
      [`said/${k}`]: serverTimestamp(),
    });
  }

  // ───────────── 로비 ─────────────
  private quiet = (p: Promise<void>): void => { p.catch(() => this.onChange()); };
  setMode(mode: ModeId): void { this.quiet(update(this.at('/meta'), { mode })); }
  setMe(name: string, look: Look): void { const k = this.mySeat; if (k) this.quiet(update(this.at(`/players/${k}`), { name, look: look.join() })); }
  setAi(k: SeatKey, name: string, look: Look, ai: AiLevel): void { this.quiet(set(this.at(`/players/${k}`), { ai, name, look: look.join() })); }
  clear(k: SeatKey): void { this.quiet(remove(this.at(`/players/${k}`))); }
  async start(): Promise<void> {
    const order = SEAT_KEYS.filter((k) => this.players[k]);
    if (order.length < 2) return;
    const s = newGame({ players: order.length, mode: this.meta.mode, seed: crypto.getRandomValues(new Int32Array(1))[0] });
    await update(this.at(), { 'meta/status': 'playing', ...this.packet(s, 1, 1, order, START) });
  }
  /** 상태와 행동을 함께 쓰는 묶음 */
  packet(s: GameState, v: number, game: number, order: readonly SeatKey[], a: string): Record<string, unknown> {
    const json = JSON.stringify(s);
    const node: StateNode = { v, game, order: order.join(), actor: s.over ? order[0] : order[actor(s)], json, over: !!s.over };
    return { state: node, [`actions/${v}`]: { a, uid: this.uid, at: serverTimestamp(), h: hash(json) } };
  }
  write(p: Record<string, unknown>): Promise<void> { return update(this.at(), p); }
  read(): Promise<StateNode | null> { return get(this.at('/state')).then((s) => s.val() as StateNode | null); }
  actionsFrom(v: number, f: (n: number, a: ActionNode) => void): Unsubscribe {
    return onChildAdded(query(this.at('/actions'), orderByKey(), startAt(String(v))), (s) => f(Number(s.key), s.val() as ActionNode));
  }

  /** 나가기. 로비면 자리를 비우고, 게임 중이면 바로 AI가 이어받게 한다 */
  async leave(): Promise<void> {
    const k = this.mySeat;
    const lobby = this.meta.status === 'lobby';
    this.close();
    if (!k) return;
    try {
      await onDisconnect(this.at(`/players/${k}`)).cancel();
      if (lobby) {
        if (this.isHost && this.meta.open) await remove(ref(this.db, `open/${this.code}`)).catch(() => {});
        await remove(this.at(`/players/${k}`));
      }
      else await update(this.at(`/players/${k}`), { online: false, left: 1 });
    } catch { /* 이미 끊김 */ }
  }
  /** 검사용: 네트워크를 끊었다 잇기 */
  cut(on: boolean): void { if (on) goOnline(this.db); else goOffline(this.db); }
}

export class OnlineSession implements Session {
  readonly kind = 'online';
  readonly code: string;
  seats: Seat[] = [];
  state: GameState;
  version: number;
  onStep: (s: Step) => void = () => {};
  onSeats: () => void = () => {};
  onNotice: (t: string) => void = () => {};
  onRestart: () => void = () => {};
  private game: number;
  private order: SeatKey[];
  private off: Unsubscribe = () => {};
  private wait = new Map<number, ActionNode>();
  private syncing = false;
  private stopped = false;
  private sig = '';
  private host = '';

  constructor(readonly room: Room, n: StateNode) {
    this.code = room.code;
    this.state = upgrade(JSON.parse(n.json) as GameState);
    this.version = n.v;
    this.game = n.game;
    this.order = n.order.split(',') as SeatKey[];
    this.refresh();
    this.listen();
  }
  private listen(): void {
    this.off();
    this.wait.clear();
    this.off = this.room.actionsFrom(this.version + 1, (n, a) => { this.wait.set(n, a); this.drain(); });
  }
  /** 도착한 행동을 번호 순서대로 한 번씩만 적용한다 */
  private drain(): void {
    if (this.syncing || this.stopped) return;
    for (let r = this.wait.get(this.version + 1); r; r = this.wait.get(this.version + 1)) {
      const n = this.version + 1;
      this.wait.delete(n);
      if (r.a === START) { void this.resync(); return; }
      try {
        const x = apply(this.state, JSON.parse(r.a) as Action);
        const json = JSON.stringify(x.state);
        if (hash(json) !== r.h) throw new Error('상태가 다르다');
        // 읽어 온 상태와 열쇠 순서까지 같게 유지해 지문이 화면마다 일치하게 한다
        this.state = JSON.parse(json) as GameState;
        this.version = n;
        this.onStep({ state: this.state, events: x.events });
      } catch { void this.resync(); return; }
    }
    for (const k of this.wait.keys()) if (k <= this.version) this.wait.delete(k);
    if (this.wait.size) setTimeout(() => { if (this.wait.size && !this.wait.has(this.version + 1)) void this.resync(); }, 1500);
  }
  /** 서버에 저장된 상태로 맞춘다 */
  private async resync(): Promise<void> {
    if (this.syncing || this.stopped) return;
    this.syncing = true;
    for (let i = 0; !this.stopped; i++) {
      try {
        const n = await this.room.read();
        if (!n) throw new Error('상태 없음');
        this.state = upgrade(JSON.parse(n.json) as GameState);
        this.version = n.v;
        this.game = n.game;
        this.order = n.order.split(',') as SeatKey[];
        break;
      } catch { await new Promise((r) => setTimeout(r, Math.min(5000, 700 * (i + 1)))); }
    }
    this.syncing = false;
    if (this.stopped) return;
    this.sig = '';
    this.refresh(true);
    this.onRestart();
    this.listen();
  }

  /** 접속·AI 대신하기·방장 표시를 자리 목록에 반영한다 */
  refresh(quiet = false): void {
    const { room } = this;
    const seats = this.order.map((k, i): Seat => {
      const p = room.players[k];
      return {
        name: p?.name ?? `${i + 1}번`, look: fixLook(p?.look.split(',').map(Number), i), ai: p ? p.ai ?? null : 'normal',
        online: p?.ai ? true : p?.online === true, standIn: room.standIn(k),
      };
    });
    const sig = JSON.stringify([seats, room.meta.host, room.linked]);
    if (sig === this.sig) return;
    const before = this.seats;
    this.seats = seats;
    this.sig = sig;
    if (quiet || !before.length) { this.host = room.meta.host; return; }
    seats.forEach((s, i) => {
      const b = before[i];
      if (!b) return;
      if (b.online && !s.online) this.onNotice(`${s.name}: 연결이 끊겼다. 60초 뒤 AI가 대신한다`);
      if (!b.online && s.online) this.onNotice(`${s.name}: 다시 들어왔다`);
      if (!b.standIn && s.standIn) this.onNotice(`${s.name}: AI가 대신한다`);
    });
    if (this.host !== room.meta.host) {
      this.host = room.meta.host;
      this.onNotice(`방장이 ${room.players[room.meta.seat]?.name ?? ''}(으)로 바뀌었다`);
    }
    this.onSeats();
  }

  get linked(): boolean { return this.room.linked; }
  get chat(): Chat { return this.room; }
  get keys(): readonly SeatKey[] { return this.order; }
  controls(seat: number): boolean { return this.room.players[this.order[seat]]?.uid === this.room.uid; }
  drives(seat: number): AiLevel | null {
    if (!this.room.isHost || !this.room.linked) return null;
    const s = this.seats[seat];
    return s.ai ?? (s.standIn ? 'normal' : null);
  }
  submit(a: Action): void {
    if (this.syncing || this.stopped || this.state.over) return;
    const { state } = apply(this.state, a);
    // 내 쓰기는 바로 내 구독에도 들어와 화면이 기다리지 않는다. 거절되면 서버 상태로 되돌린다.
    this.room.write(this.room.packet(state, this.version + 1, this.game, this.order, JSON.stringify(a))).catch(() => { void this.resync(); });
  }
  canRestart(): boolean { return this.room.isHost; }
  restart(): void {
    if (!this.state.over || !this.room.isHost) return;
    const s = newGame({ players: this.order.length, mode: this.state.mode, seed: crypto.getRandomValues(new Int32Array(1))[0] });
    this.room.write(this.room.packet(s, this.version + 1, this.game + 1, this.order, START)).catch(() => { void this.resync(); });
  }
  stop(): void { this.stopped = true; this.off(); }
  leave(): void { void this.room.leave(); }
}
