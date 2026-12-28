import { next } from '../engine/rng';
import type { Rand } from './policy';

/** 시드로 재현 가능한 AI용 난수 (게임 상태의 난수와 별개) */
export function seeded(seed: number): Rand {
  const h = { rng: seed | 0 };
  return () => next(h);
}
