import { newGame, applyFast } from '../src/engine/engine';
import { decide } from '../src/ai/policy';
import { seeded } from '../src/ai/rand';
import type { GameState } from '../src/engine/types';
import type { ModeId } from '../src/data/balance';

export function playGame(players: number, mode: ModeId, seed: number, randomAug = true): GameState {
  const s = newGame({ players, mode, seed });
  const rnd = seeded(seed ^ 0x5bd1e995);
  while (!s.over) applyFast(s, decide(s, rnd, randomAug));
  return s;
}
