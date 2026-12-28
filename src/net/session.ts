import type { Look } from '../data/looks';
import type { Action, Ev, GameState } from '../engine/types';

export type AiLevel = 'easy' | 'normal' | 'hard';
export interface Seat {
  name: string;
  look: Look;
  ai: AiLevel | null;
  /** 접속 중인가 (로컬은 항상 true) */
  online: boolean;
  /** 끊겨서 AI가 대신하는 중 */
  standIn: boolean;
}
export interface Step { state: GameState; events: Ev[] }

/** 화면이 아는 유일한 게임 통로. 한 기기 플레이와 온라인이 같은 모양이다. */
export interface Session {
  readonly kind: 'local' | 'online';
  readonly code: string;
  seats: Seat[];
  state: GameState;
  /** 서버와 이어져 있는가 (로컬은 항상 true) */
  readonly linked: boolean;
  onStep: (s: Step) => void;
  onSeats: () => void;
  onNotice: (text: string) => void;
  /** 이 화면의 사람이 조작하는 자리인가 */
  controls(seat: number): boolean;
  /** 이 화면이 AI를 계산해야 하는 자리인가 */
  drives(seat: number): AiLevel | null;
  submit(a: Action): void;
  /** 같은 사람들로 다시 */
  canRestart(): boolean;
  restart(): void;
  onRestart: () => void;
  leave(): void;
}
