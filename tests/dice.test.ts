import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { seeded } from '../src/ai/rand';
import { CUBE_ROTATIONS, initPhysics, planThrow, poseAt, topFace } from '../src/view/dicePhysics';
import { IN_H, IN_W } from '../src/view/layout';
import { DIE, FACE_DIR } from '../src/view/models';

beforeAll(initPhysics);

describe('주사위', () => {
  it('숫자 재배치는 24가지 회전뿐이고 마주 보는 면의 합은 7', () => {
    const seen = new Set(CUBE_ROTATIONS.map((q) => FACE_DIR.slice(1).map((d) => new Vector3(...d).applyQuaternion(q).round().toArray().join()).join('|')));
    expect(seen.size).toBe(24);
    for (let f = 1; f <= 6; f++) expect(FACE_DIR[f].map((x, i) => x + FACE_DIR[7 - f][i])).toEqual([0, 0, 0]);
  });
  for (const part of [0, 1]) {
    it(`500번 던져 윗면이 100% 일치하고, 밖으로 나가거나 안 멈추는 경우가 없다 (${part + 1}/2)`, () => {
      const r = seeded(77 + part);
      const p = new Vector3();
      const q = new Quaternion();
      let worst = 0;
      for (let n = 0; n < 500; n++) {
        const count = [3, 3, 3, 4, 1][n % 5];
        const dice = Array.from({ length: count }, () => 1 + Math.floor(r() * 6));
        const t = planThrow(dice, [r(), (r() - 0.5) * 3, Math.floor(r() * 1e6)]);
        worst = Math.max(worst, t.tries);
        expect(t.frames).toBeLessThanOrEqual(180);
        for (let i = 0; i < count; i++) {
          for (let f = 0; f < t.frames; f += 3) {
            poseAt(t, f, i, p, q);
            if (Math.abs(p.x) > IN_W / 2 || Math.abs(p.z) > IN_H / 2 || p.y < DIE / 2 - 0.15) throw new Error('트레이 이탈');
          }
          poseAt(t, t.frames - 1, i, p, q);
          expect(topFace(q)).toBe(dice[i]);
          expect(CUBE_ROTATIONS.some((c) => Math.abs(c.dot(t.remap[i])) > 0.9999)).toBe(true);
        }
      }
      console.log('가장 많이 다시 계산한 횟수', worst);
    }, 60_000);
  }
});
