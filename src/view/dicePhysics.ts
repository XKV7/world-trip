/**
 * 주사위 사전 계산. 화면에 보이기 전에 물리를 끝까지 돌려 궤적을 기록하고,
 * 엔진이 정한 눈이 위로 오도록 숫자 배치를 24가지 회전 중 하나로 돌려놓는다.
 */
import type RapierNs from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import type { Throw } from '../engine/types';
import { IN_H, IN_W } from './layout';
import { DIE, FACE_DIR } from './models';

export const STEP = 1 / 60;
const MAX_FRAMES = 180; // 3초
const HALF = DIE / 2;
const R = 0.17;

export interface DiceTrack {
  count: number;
  frames: number;
  /** 프레임마다 주사위마다 [x,y,z, qx,qy,qz,qw] */
  data: Float32Array;
  /** 숫자 배치를 돌려놓는 회전 (주사위 하나에 하나) */
  remap: Quaternion[];
  tries: number;
}

let RAPIER: typeof RapierNs;
let ready: Promise<void> | null = null;
/** 물리 엔진은 덩치가 커서(압축 1.7MB) 첫 화면을 띄운 뒤 따로 받는다. 실패하면 다음에 다시 시도한다 */
export const initPhysics = (): Promise<void> => (ready ??= (async () => {
  RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  await RAPIER.init();
})().catch((e: unknown) => { ready = null; throw e; }));

/** 정육면체의 24가지 회전 */
export const CUBE_ROTATIONS: readonly Quaternion[] = (() => {
  const out: Quaternion[] = [];
  const X = new Vector3(1, 0, 0);
  const Y = new Vector3(0, 1, 0);
  const Z = new Vector3(0, 0, 1);
  const q = (a: Vector3, n: number): Quaternion => new Quaternion().setFromAxisAngle(a, (Math.PI / 2) * n);
  const ups = [q(X, 0), q(X, 1), q(X, 2), q(X, 3), q(Z, 1), q(Z, 3)];
  for (const u of ups) for (let i = 0; i < 4; i++) out.push(u.clone().multiply(q(Y, i)));
  return out;
})();

const rnd = (seed: number) => {
  let s = (seed * 2654435761) >>> 0 || 1;
  return (): number => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
};

/** 던지기 전 손 안의 자리 */
export function handPose(i: number, n: number): [number, number, number] {
  return [(i - (n - 1) / 2) * (DIE + 0.25), 3.1 + (i % 2) * 0.35, 4.1 + (i % 2) * 0.5];
}

const v = new Vector3();
const q0 = new Quaternion();

/** 위를 향한 면의 눈. 비스듬하면 0 */
export function topFace(q: Quaternion): number {
  for (let f = 1; f <= 6; f++) {
    v.set(...FACE_DIR[f]).applyQuaternion(q);
    if (v.y > 0.999) return f;
  }
  return 0;
}

function attempt(count: number, th: Throw, seed: number): DiceTrack | null {
  const r = rnd(seed);
  const world = new RAPIER.World({ x: 0, y: -34, z: 0 });
  world.timestep = STEP;
  const fixed = (hx: number, hy: number, hz: number, x: number, y: number, z: number, e: number): void => {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRestitution(e).setFriction(0.7));
  };
  const W = IN_W / 2 - 0.35;
  const H = IN_H / 2 - 0.35;
  fixed(IN_W, 0.5, IN_H, 0, -0.5, 0, 0.35);
  fixed(0.5, 12, IN_H, W + 0.5, 12, 0, 0.5);
  fixed(0.5, 12, IN_H, -W - 0.5, 12, 0, 0.5);
  fixed(IN_W, 12, 0.5, 0, 12, H + 0.5, 0.5);
  fixed(IN_W, 12, 0.5, 0, 12, -H - 0.5, 0.5);
  const power = 9 + Math.min(1, Math.max(0, th[0])) * 9;
  const dir = Math.max(-1.1, Math.min(1.1, th[1]));
  const bodies = Array.from({ length: count }, (_, i) => {
    const [x, y, z] = handPose(i, count);
    const a = dir + (r() - 0.5) * 0.35;
    const p = power * (0.85 + r() * 0.3);
    const u = [r(), r() * Math.PI * 2, r() * Math.PI * 2];
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
        .setRotation({
          x: Math.sqrt(1 - u[0]) * Math.sin(u[1]), y: Math.sqrt(1 - u[0]) * Math.cos(u[1]),
          z: Math.sqrt(u[0]) * Math.sin(u[2]), w: Math.sqrt(u[0]) * Math.cos(u[2]),
        })
        .setLinvel(Math.sin(a) * p, 1 + r() * 2, -Math.cos(a) * p)
        .setAngvel({ x: -10 - r() * 14, y: (r() - 0.5) * 16, z: (r() - 0.5) * 20 })
        .setLinearDamping(1.1) // 트레이가 넓어서, 멈출 때까지 화면 밖으로 굴러가지 않게
        .setCcdEnabled(true),
    );
    world.createCollider(RAPIER.ColliderDesc.roundCuboid(HALF - R, HALF - R, HALF - R, R).setRestitution(0.32).setFriction(0.55).setDensity(1), b);
    return b;
  });
  const data = new Float32Array(MAX_FRAMES * count * 7);
  let frames = 0;
  let calm = 0;
  let inside = true;
  while (inside && frames < MAX_FRAMES && calm < 6) {
    let still = true;
    bodies.forEach((b, i) => {
      const t = b.translation();
      const q = b.rotation();
      data.set([t.x, t.y, t.z, q.x, q.y, q.z, q.w], (frames * count + i) * 7);
      if (Math.abs(t.x) > IN_W / 2 - HALF * 0.7 || Math.abs(t.z) > IN_H / 2 - HALF * 0.7 || t.y < HALF - 0.12) inside = false; // 벽이나 바닥에 박힘
      const l = b.linvel();
      const w = b.angvel();
      if (Math.hypot(l.x, l.y, l.z) > 0.06 || Math.hypot(w.x, w.y, w.z) > 0.08) still = false;
    });
    frames++;
    calm = still ? calm + 1 : 0;
    world.step();
  }
  let ok = inside && calm >= 6;
  const last = (frames - 1) * count;
  for (let i = 0; i < count && ok; i++) {
    const o = (last + i) * 7;
    if (Math.abs(data[o + 1] - HALF) > 0.03) ok = false; // 다른 주사위 위에 겹침
    if (Math.abs(data[o]) > W || Math.abs(data[o + 2]) > H) ok = false;
    q0.set(data[o + 3], data[o + 4], data[o + 5], data[o + 6]);
    if (topFace(q0) === 0) ok = false;
  }
  world.free();
  return ok ? { count, frames, data, remap: [], tries: 1 } : null;
}

/** dice: 엔진이 정한 눈. initPhysics()가 끝난 뒤 부른다. */
export function planThrow(dice: readonly number[], th: Throw): DiceTrack {
  for (let n = 0; n < 80; n++) {
    const t = attempt(dice.length, th, Math.abs(Math.floor(th[2])) * 97 + n * 7919 + 13);
    if (!t) continue;
    t.tries = n + 1;
    for (let i = 0; i < dice.length; i++) {
      const o = ((t.frames - 1) * dice.length + i) * 7;
      q0.set(t.data[o + 3], t.data[o + 4], t.data[o + 5], t.data[o + 6]);
      const up = FACE_DIR[topFace(q0)];
      // 원하는 눈의 면을 "위로 온 면" 자리에 옮기는 회전. 넷 중 하나를 골라 옆면도 다양하게 한다.
      const fits = CUBE_ROTATIONS.filter((r) => {
        v.set(...FACE_DIR[dice[i]]).applyQuaternion(r);
        return Math.abs(v.x - up[0]) + Math.abs(v.y - up[1]) + Math.abs(v.z - up[2]) < 0.01;
      });
      t.remap.push(fits[(i + Math.abs(Math.floor(th[2]))) % fits.length].clone());
    }
    return t;
  }
  throw new Error('주사위 궤적을 만들지 못했다');
}

/** f번째 프레임(소수 가능)의 주사위 i 자세 */
const qa = new Quaternion();
const qb = new Quaternion();
export function poseAt(t: DiceTrack, f: number, i: number, pos: Vector3, rot: Quaternion): void {
  const a = Math.min(t.frames - 1, Math.max(0, Math.floor(f)));
  const b = Math.min(t.frames - 1, a + 1);
  const k = Math.min(1, Math.max(0, f - a));
  const o = (a * t.count + i) * 7;
  const p = (b * t.count + i) * 7;
  const d = t.data;
  pos.set(d[o] + (d[p] - d[o]) * k, d[o + 1] + (d[p + 1] - d[o + 1]) * k, d[o + 2] + (d[p + 2] - d[o + 2]) * k);
  qa.set(d[o + 3], d[o + 4], d[o + 5], d[o + 6]);
  qb.set(d[p + 3], d[p + 4], d[p + 5], d[p + 6]);
  rot.copy(qa).slerp(qb, k).multiply(t.remap[i]);
}
