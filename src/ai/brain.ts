import { legalActions } from '../engine/engine';
import type { Action, GameState } from '../engine/types';
import type { AiLevel } from '../net/session';
import { decide } from './policy';

/** AI에게 다음 행동을 묻는다 */
export async function askAi(level: AiLevel, s: GameState): Promise<Action> {
  if (level === 'easy' && Math.random() < 0.35) {
    const l = legalActions(s);
    return l[Math.floor(Math.random() * l.length)];
  }
  return decide(s, Math.random);
}
