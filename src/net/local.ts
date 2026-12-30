import type { ModeId } from '../data/balance';
import { SIZE } from '../data/board';
import { fixLook } from '../data/looks';
import { upgrade } from '../engine/calc';
import { apply, newGame } from '../engine/engine';
import type { Action, GameState } from '../engine/types';
import type { AiLevel, Seat, Session, Step } from './session';

const KEY = 'world-trip.save.v1';
export interface LocalSave { seats: Seat[]; state: GameState }

export class LocalSession implements Session {
  readonly kind = 'local';
  readonly code = '';
  readonly linked = true;
  readonly chat = null;
  onStep: (s: Step) => void = () => {};
  onSeats: () => void = () => {};
  onNotice: (t: string) => void = () => {};
  onRestart: () => void = () => {};

  constructor(public seats: Seat[], public state: GameState) { this.save(); }

  static start(seats: Seat[], mode: ModeId, seed = (Math.random() * 2 ** 32) | 0): LocalSession {
    return new LocalSession(seats, newGame({ players: seats.length, mode, seed }));
  }
  /** 이어할 판. 칸 수가 다른 옛 보드의 저장은 쓸 수 없어 없는 것으로 본다 */
  static saved(): LocalSave | null {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LocalSave | null;
      if (!s || s.state?.v !== 1 || s.state.over || s.state.owner?.length !== SIZE || s.seats?.length !== s.state.players.length) return null;
      upgrade(s.state);
      s.seats.forEach((x, i) => { x.look = fixLook(x.look, i); });
      return s;
    } catch { return null; }
  }
  static clear(): void { try { localStorage.removeItem(KEY); } catch { /* 저장소를 못 쓰는 환경 */ } }

  private save(): void {
    if (this.state.over) { LocalSession.clear(); return; }
    try { localStorage.setItem(KEY, JSON.stringify({ seats: this.seats, state: this.state } satisfies LocalSave)); } catch { /* 가득 참 */ }
  }
  controls(seat: number): boolean { return this.seats[seat]?.ai === null; }
  drives(seat: number): AiLevel | null { return this.seats[seat]?.ai ?? null; }
  submit(a: Action): void {
    const r = apply(this.state, a);
    this.state = r.state;
    this.save();
    this.onStep({ state: r.state, events: r.events });
  }
  canRestart(): boolean { return true; }
  restart(): void {
    this.state = newGame({ players: this.seats.length, mode: this.state.mode, seed: (Math.random() * 2 ** 32) | 0 });
    this.save();
    this.onRestart();
  }
  leave(): void { /* 저장된 판은 이어할 수 있게 남긴다 */ }
}
