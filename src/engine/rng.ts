/** mulberry32. 상태는 32비트 정수 하나라 JSON에 그대로 담긴다. */
export interface HasRng { rng: number }

export function next(s: HasRng): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 0 이상 n 미만 정수 */
export const int = (s: HasRng, n: number): number => Math.floor(next(s) * n);
export const pick = <T>(s: HasRng, a: readonly T[]): T => a[int(s, a.length)];

export function shuffle<T>(s: HasRng, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(s, i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}
