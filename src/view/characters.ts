/**
 * 캐릭터 8종, 모자 8종, 소품 8종. 나중에 GLB로 바꾸려면 이 파일의 build 함수가 돌려주는 지오메트리만 교체하면 된다.
 * 모든 캐릭터가 같은 뼈대(PIVOT)를 쓰고, 모자와 소품은 캐릭터마다 정한 자리(Fit)에 붙는다. 앞은 +z, 바닥은 y=0.
 */
import * as THREE from 'three';
import { BODY_COLORS } from '../data/looks';
import { kit, type Kit } from './kit';

export const PIVOT = { hip: 0.2, neck: 0.47, shoulderX: 0.175, shoulderY: 0.43, legX: 0.085 } as const;

export type PartName = 'torso' | 'head' | 'armL' | 'armR' | 'legL' | 'legR';
export type Parts = Partial<Record<PartName, THREE.BufferGeometry>>;

interface Fit {
  /** 머리 기준 모자 높이, 앞뒤, 크기, 기울기 */
  hat: [y: number, z: number, s: number, rx: number];
  /** 몸통 기준 등, 가슴 앞뒤 위치 */
  back: number;
  /** 등에 메는 것의 높이 보정 */
  backY?: number;
  chest: number;
  /** 카메라 끈이 닿는 목 옆 [x, z] */
  strap?: [number, number];
  /** 어깨끈 반지름. 없으면 등 위치에 맞춘다 */
  girth?: number;
  /** 튜브 높이와 크기, 목도리 높이와 크기 */
  waist: [y: number, s: number];
  neck: [y: number, s: number];
}

const EYE = '#1d2a30';
const WHITE = '#fffaf0';
const mix = (a: string, b: string, k: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;

/** 눈과 볼 */
function face(k: Kit, y: number, z: number, gap = 0.085, r = 0.026, cheek = '#f59a8b'): Kit {
  for (const s of [-1, 1]) {
    k.ball(r, EYE, { x: s * gap, y, z, sy: 1.25, sz: 0.5 }, 10);
    k.ball(r * 0.36, '#ffffff', { x: s * gap + 0.008, y: y + 0.013, z: z + 0.011 }, 6);
    if (cheek) k.ball(0.026, cheek, { x: s * (gap + 0.055), y: y - 0.05, z: z - 0.022, sy: 0.6, sz: 0.35 }, 8);
  }
  return k;
}
/** 공 표면에 덧씌우는 둥근 조각. 겹친 공보다 경계가 깨끗하다 */
const cap = (k: Kit, r: number, ang: number, color: string, at: { y: number; sx?: number; sy?: number }): Kit =>
  k.add(new THREE.SphereGeometry(r, 26, 8, 0, Math.PI * 2, 0, ang).rotateX(Math.PI / 2), color, at, true);
/** 두 점을 잇는 가는 막대 */
function rod(k: Kit, a: [number, number, number], b: [number, number, number], r: number, color: string): Kit {
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = new THREE.CylinderGeometry(r, r, v.length(), 6).translate(0, v.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
  return k.add(g, color, { x: a[0], y: a[1], z: a[2] }, true);
}
const smile = (k: Kit, y: number, z: number, w = 0.03): Kit => k.add(new THREE.TorusGeometry(w, 0.006, 5, 10, Math.PI), EYE, { y, z, rz: Math.PI }, true);

/** 팔은 어깨에서 아래로, 다리는 골반에서 발바닥(-0.2)까지 */
const arm = (sleeve: string, hand: string, r = 0.047): THREE.BufferGeometry => kit().capsule(r, 0.1, sleeve, { y: -0.07 }).ball(r * 1.12, hand, { y: -0.155 }, 10).build();
const leg = (c: string, shoe: string, r = 0.056): THREE.BufferGeometry => kit().cyl(r, r, 0.14, c, { y: -0.15 }).ball(0.07, shoe, { y: -0.155, z: 0.02, sy: 0.65, sz: 1.35 }, 10).build();
const belly = (c: string, r = 0.165): Kit => kit().lathe([[0, -0.03], [r * 0.8, -0.02], [r, 0.06], [r * 0.93, 0.18], [r * 0.6, 0.28], [0, 0.3]], c, {}, 18);

interface Def { fit: Fit; build: (c: string, hat: boolean, pack: boolean) => Parts }
const FIT: Fit = { hat: [0.32, -0.01, 1, -0.06], back: -0.15, chest: 0.155, waist: [0.07, 1], neck: [0.27, 1] };

const DEFS: readonly Def[] = [
  // 탐험가
  {
    fit: { ...FIT, hat: [0.3, -0.015, 1.17, -0.08] },
    build: (c, hat) => {
      const skin = '#f2c39b';
      const hair = '#6b4226';
      const h = kit().ball(0.225, skin, { y: 0.2, sx: 1.02 }, 20)
        .dome(0.238, hair, { y: 0.215, z: -0.018, rx: -0.32 }, 20)
        .ball(0.03, '#eaae85', { y: 0.17, z: 0.225 }, 8);
      if (!hat) h.ball(0.09, hair, { x: 0.07, y: 0.42, z: 0.07, sy: 0.6 }, 10).ball(0.08, hair, { x: -0.05, y: 0.43, z: 0.05, sy: 0.6 }, 10);
      for (const s of [-1, 1]) h.ball(0.045, skin, { x: s * 0.225, y: 0.185 }, 8);
      smile(face(h, 0.215, 0.212), 0.135, 0.212);
      return {
        head: h.build(),
        torso: belly(c).cyl(0.157, 0.168, 0.04, '#6b4a2b', { y: 0.03 }, 18).box(0.05, 0.045, 0.02, '#f2b200', { y: 0.028, z: 0.16 })
          .box(0.075, 0.055, 0.02, mix(c, '#000000', 0.18), { x: -0.075, y: 0.14, z: 0.135, rx: -0.2 }).build(),
        armL: arm(c, skin), armR: arm(c, skin), legL: leg('#c8a266', '#7a4a28'), legR: leg('#c8a266', '#7a4a28'),
      };
    },
  },
  // 우주인
  {
    fit: { ...FIT, hat: [0.37, -0.01, 1.12, -0.06], back: -0.17, chest: 0.175, waist: [0.07, 1.07], neck: [0.25, 1.12] },
    build: (c) => ({
      head: smile(face(
        cap(cap(cap(kit().ball(0.262, WHITE, { y: 0.21 }, 24), 0.273, 0.94, c, { y: 0.205, sy: 0.92 }), 0.281, 0.84, '#214756', { y: 0.205, sy: 0.9 }), 0.289, 0.66, '#f2c39b', { y: 0.2, sy: 0.92 })
          .cyl(0.06, 0.06, 0.05, c, { x: 0.245, y: 0.2, rz: -Math.PI / 2 }).cyl(0.06, 0.06, 0.05, c, { x: -0.245, y: 0.2, rz: Math.PI / 2 }),
        0.215, 0.277, 0.066, 0.023, ''), 0.15, 0.284, 0.024).build(),
      torso: belly(c, 0.178).cyl(0.13, 0.15, 0.05, WHITE, { y: 0.235 }, 18).cyl(0.172, 0.176, 0.03, WHITE, { y: 0.03 }, 18)
        .round(0.14, 0.085, 0.04, 0.012, WHITE, { y: 0.1, z: 0.158 }).ball(0.014, '#d92f3c', { x: -0.035, y: 0.145, z: 0.18 }, 6).ball(0.014, '#1d9a55', { x: 0.0, y: 0.145, z: 0.18 }, 6).ball(0.014, '#f2b200', { x: 0.035, y: 0.145, z: 0.18 }, 6)
        .build(),
      armL: arm(c, WHITE, 0.054), armR: arm(c, WHITE, 0.054), legL: leg(c, WHITE, 0.064), legR: leg(c, WHITE, 0.064),
    }),
  },
  // 로봇
  {
    fit: { ...FIT, hat: [0.375, 0, 0.98, 0], back: -0.135, chest: 0.15, waist: [0.08, 1.12], neck: [0.255, 1.02] },
    build: (c, hat) => {
      const g = '#8d9aa3';
      const h = kit().cyl(0.06, 0.06, 0.05, g, { y: -0.01 }).round(0.42, 0.34, 0.35, 0.06, c, { y: 0.035 })
        .round(0.34, 0.2, 0.03, 0.012, '#173c46', { y: 0.105, z: 0.17 })
        .cyl(0.05, 0.05, 0.045, g, { x: 0.205, y: 0.2, rz: -Math.PI / 2 }).cyl(0.05, 0.05, 0.045, g, { x: -0.205, y: 0.2, rz: Math.PI / 2 });
      for (const s of [-1, 1]) h.cyl(0.036, 0.036, 0.02, '#8ff0e0', { x: s * 0.085, y: 0.22, z: 0.182, rx: Math.PI / 2 });
      h.box(0.12, 0.018, 0.012, '#8ff0e0', { y: 0.14, z: 0.188 });
      if (!hat) h.cyl(0.012, 0.012, 0.1, g, { y: 0.37 }, 6).ball(0.034, '#f08a24', { y: 0.49 }, 10);
      const limb = (): THREE.BufferGeometry => kit().ball(0.05, g, {}, 10).cyl(0.034, 0.034, 0.1, g, { y: -0.11 }, 10).round(0.095, 0.075, 0.095, 0.02, c, { y: -0.19 }).build();
      const foot = (): THREE.BufferGeometry => kit().cyl(0.036, 0.036, 0.14, g, { y: -0.14 }, 10).round(0.115, 0.075, 0.16, 0.022, c, { y: -0.2, z: 0.02 }).build();
      return {
        head: h.build(),
        torso: kit().round(0.32, 0.28, 0.25, 0.045, c, { y: -0.02 }).round(0.2, 0.12, 0.03, 0.01, mix(c, '#ffffff', 0.55), { y: 0.08, z: 0.122 })
          .cyl(0.022, 0.022, 0.02, '#f08a24', { x: -0.05, y: 0.14, z: 0.13, rx: Math.PI / 2 }).cyl(0.022, 0.022, 0.02, '#1d9a55', { x: 0.015, y: 0.14, z: 0.13, rx: Math.PI / 2 }).build(),
        armL: limb(), armR: limb(), legL: foot(), legR: foot(),
      };
    },
  },
  // 펭귄
  {
    fit: { ...FIT, hat: [0.31, -0.01, 1.03, -0.06], back: -0.17, chest: 0.185, waist: [0.05, 1.13], neck: [0.255, 1.08] },
    build: (c) => {
      const flip = (s: number): THREE.BufferGeometry => kit().ball(0.1, c, { x: s * 0.01, y: -0.09, sx: 0.36, sy: 1.15, sz: 0.75 }, 12).build();
      const foot = (): THREE.BufferGeometry => kit().cyl(0.03, 0.03, 0.09, '#f08a24', { y: -0.17 }, 8).ball(0.075, '#f08a24', { y: -0.175, z: 0.035, sy: 0.35, sz: 1.3 }, 10).build();
      return {
        head: face(kit().ball(0.23, c, { y: 0.19 }, 20).ball(0.115, WHITE, { x: 0.075, y: 0.185, z: 0.13, sz: 0.88 }, 14).ball(0.115, WHITE, { x: -0.075, y: 0.185, z: 0.13, sz: 0.88 }, 14)
          .cone(0.045, 0.095, '#f08a24', { y: 0.15, z: 0.21, rx: Math.PI / 2, sy: 1 }, 10), 0.215, 0.226, 0.075).build(),
        torso: kit().lathe([[0, -0.06], [0.14, -0.05], [0.19, 0.03], [0.185, 0.14], [0.13, 0.26], [0, 0.3]], c, {}, 18)
          .ball(0.13, WHITE, { y: 0.09, z: 0.11, sy: 1.12, sz: 0.78 }, 18).ball(0.06, c, { y: -0.03, z: -0.17, sy: 0.5, sz: 1.3 }, 8).build(),
        armL: flip(-1), armR: flip(1), legL: foot(), legR: foot(),
      };
    },
  },
  // 고양이
  {
    fit: { ...FIT, hat: [0.315, -0.02, 1.05, -0.08] },
    build: (c, hat, pack) => {
      const pale = mix(c, '#ffffff', 0.62);
      const dark = mix(c, '#000000', 0.22);
      const h = kit().ball(0.232, c, { y: 0.19, sx: 1.07, sy: 0.95 }, 20).ball(0.085, pale, { y: 0.13, z: 0.17, sx: 1.25, sy: 0.75, sz: 0.75 }, 12).ball(0.02, '#e8798a', { y: 0.163, z: 0.236, sx: 1.2, sy: 0.8 }, 8);
      // 모자를 쓰면 귀가 챙 아래 옆으로 눕는다
      for (const s of [-1, 1]) {
        if (hat) h.cone(0.07, 0.15, c, { x: s * 0.2, y: 0.215, z: -0.03, rz: -s * 1.35 }, 4).cone(0.04, 0.1, '#f3a6b4', { x: s * 0.215, y: 0.215, z: -0.012, rz: -s * 1.35 }, 4);
        else h.cone(0.085, 0.17, c, { x: s * 0.135, y: 0.335, rz: -s * 0.35 }, 4).cone(0.05, 0.115, '#f3a6b4', { x: s * 0.138, y: 0.345, z: 0.03, rz: -s * 0.35 }, 4);
        for (const j of [0, 1]) h.box(0.1, 0.005, 0.005, dark, { x: s * 0.17, y: 0.125 + j * 0.03, z: 0.18, rz: s * (0.08 - j * 0.2), ry: s * 0.5 });
      }
      if (!hat) for (const x of [-0.05, 0, 0.05]) h.box(0.022, 0.08, 0.02, dark, { x, y: 0.355 - Math.abs(x) * 0.4, z: 0.115, rx: -0.75 });
      face(h, 0.215, 0.212, 0.095, 0.03);
      return {
        head: h.build(),
        // 등에 멘 것이 있으면 꼬리를 아래 옆으로 뺀다
        torso: pack
          ? belly(c).ball(0.1, pale, { y: 0.095, z: 0.1, sy: 1.15, sz: 0.82 }, 16).capsule(0.028, 0.17, c, { x: 0.16, y: -0.055, z: -0.17, rz: 1.25, ry: 0.6 }).capsule(0.026, 0.06, dark, { x: 0.262, y: 0.0, z: -0.245, rz: 0.3 }).build()
          : belly(c).ball(0.1, pale, { y: 0.095, z: 0.1, sy: 1.15, sz: 0.82 }, 16).capsule(0.028, 0.16, c, { x: 0.05, y: 0.09, z: -0.21, rx: 0.5 }).capsule(0.026, 0.07, dark, { x: 0.05, y: 0.22, z: -0.24, rx: -0.3 }).build(),
        armL: arm(c, pale), armR: arm(c, pale), legL: leg(c, pale), legR: leg(c, pale),
      };
    },
  },
  // 곰
  {
    fit: { ...FIT, hat: [0.325, -0.015, 1.1, -0.06], back: -0.17, chest: 0.18, waist: [0.06, 1.1], neck: [0.26, 1.1] },
    build: (c, hat) => {
      const pale = mix(c, '#ffffff', 0.6);
      const h = kit().ball(0.242, c, { y: 0.195, sx: 1.05 }, 20).ball(0.095, pale, { y: 0.135, z: 0.175, sx: 1.1, sy: 0.82, sz: 0.85 }, 14).ball(0.032, EYE, { y: 0.17, z: 0.252, sx: 1.25, sy: 0.85 }, 10);
      for (const s of [-1, 1]) {
        const at = hat ? { x: s * 0.255, y: 0.23, z: -0.03 } : { x: s * 0.18, y: 0.375, z: -0.01 };
        h.ball(0.078, c, { ...at, sz: 0.6 }, 12).ball(0.048, pale, { ...at, z: at.z + 0.032, sz: 0.5 }, 10);
      }
      smile(face(h, 0.23, 0.222, 0.092, 0.025), 0.118, 0.252, 0.022);
      return {
        head: h.build(),
        torso: belly(c, 0.182).ball(0.112, pale, { y: 0.095, z: 0.108, sy: 1.08, sz: 0.82 }, 16).ball(0.05, pale, { y: 0.03, z: -0.18 }, 10).build(),
        armL: arm(c, c, 0.056), armR: arm(c, c, 0.056), legL: leg(c, c, 0.066), legR: leg(c, c, 0.066),
      };
    },
  },
  // 유령: 다리가 없고 떠 있다
  {
    fit: { ...FIT, hat: [0.3, 0, 1.06, 0], back: -0.19, chest: 0.2, waist: [0.07, 1.2], neck: [0.255, 1.68], strap: [0.105, 0.19], girth: 0.232 },
    build: (c) => {
      const w = mix(c, '#ffffff', 0.55);
      const t = kit().lathe([[0, -0.05], [0.17, -0.075], [0.215, -0.06], [0.205, 0.05], [0.2, 0.18], [0.196, 0.24], [0.17, 0.275], [0, 0.28]], w, {}, 20);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; t.ball(0.075, w, { x: Math.cos(a) * 0.145, y: -0.075, z: Math.sin(a) * 0.145, sy: 0.85 }, 10); }
      const nub = (): THREE.BufferGeometry => kit().ball(0.062, w, { y: -0.06, sy: 1.45 }, 12).build();
      const h = kit().ball(0.222, w, { y: 0.17, sy: 1.08 }, 20).lathe([[0.198, -0.07], [0.206, 0.0], [0.212, 0.1], [0.215, 0.2]], w, {}, 24);
      face(h, 0.2, 0.207, 0.08, 0.034, mix(c, '#ff5a6a', 0.35));
      return { head: h.ball(0.026, EYE, { y: 0.115, z: 0.21, sy: 1.25, sz: 0.5 }, 10).build(), torso: t.build(), armL: nub(), armR: nub() };
    },
  },
  // 공룡
  {
    fit: { ...FIT, hat: [0.325, -0.035, 1.03, -0.1], back: -0.185, backY: 0.065, chest: 0.175, waist: [0.06, 1.1], neck: [0.26, 1.08] },
    build: (c, hat) => {
      const pale = mix(c, '#fff3c4', 0.68);
      const spike = mix(c, '#f08a24', 0.72);
      const h = kit().ball(0.225, c, { y: 0.2 }, 20).ball(0.15, c, { y: 0.135, z: 0.15, sx: 1.12, sy: 0.72, sz: 0.95 }, 16).ball(0.13, pale, { y: 0.095, z: 0.15, sx: 1.1, sy: 0.5, sz: 0.98 }, 14);
      for (const s of [-1, 1]) h.ball(0.012, EYE, { x: s * 0.045, y: 0.19, z: 0.27 }, 6).cone(0.017, 0.032, WHITE, { x: s * 0.07, y: 0.12, z: 0.262, rx: Math.PI }, 6);
      if (!hat) for (const [y, z] of [[0.41, 0.02], [0.38, -0.12]]) h.cone(0.045, 0.1, spike, { y, z, rx: z ? -0.8 : -0.05, sx: 0.55 }, 6);
      h.cone(0.045, 0.1, spike, { y: 0.2, z: -0.205, rx: -1.5, sx: 0.55 }, 6);
      face(h, 0.26, 0.196, 0.1, 0.028);
      const t = belly(c, 0.178).ball(0.112, pale, { y: 0.095, z: 0.104, sy: 1.12, sz: 0.82 }, 16)
        .add(new THREE.ConeGeometry(0.095, 0.3, 12), c, { y: 0.0, z: -0.235, rx: -2.05 }, true)
        .cone(0.032, 0.07, spike, { y: 0.05, z: -0.25, rx: -0.5, sx: 0.55 }, 6);
      return { head: h.build(), torso: t.build(), armL: arm(c, c, 0.04), armR: arm(c, c, 0.04), legL: leg(c, pale, 0.066), legR: leg(c, pale, 0.066) };
    },
  },
];

/** 모자. y=0이 머리에 닿는 테두리, 안쪽 반지름 약 0.2 */
const HAT: readonly (() => Kit)[] = [
  () => kit().cyl(0.335, 0.345, 0.022, '#c9a063', {}, 24).lathe([[0.215, 0], [0.205, 0.09], [0.15, 0.17], [0, 0.19]], '#d8b478', { y: 0.01 }, 20).cyl(0.21, 0.217, 0.045, '#7a4a28', { y: 0.018 }, 20),
  () => kit().dome(0.215, '#d8433b', { sy: 0.85 }, 20).cyl(0.17, 0.175, 0.02, '#a82c28', { y: 0.005, z: 0.17, sz: 1.05 }, 18).ball(0.024, '#fffaf0', { y: 0.183 }, 8).box(0.09, 0.07, 0.02, '#fffaf0', { y: 0.05, z: 0.192, rx: -0.35 }),
  () => kit().cyl(0.36, 0.375, 0.018, '#ecc96c', {}, 24).lathe([[0.212, 0], [0.198, 0.1], [0.17, 0.13], [0, 0.135]], '#f3d684', { y: 0.01 }, 20).cyl(0.208, 0.216, 0.04, '#d8433b', { y: 0.016 }, 20),
  () => kit().dome(0.225, '#3f7fb5', { sy: 1.02 }, 20).cyl(0.23, 0.232, 0.06, '#fffaf0', { y: -0.025 }, 20).ball(0.06, '#fffaf0', { y: 0.25 }, 12),
  () => { const k = kit().cyl(0.192, 0.18, 0.07, '#f2b200', { y: -0.005 }, 20).cyl(0.198, 0.186, 0.018, '#c98a00', { y: -0.005 }, 20); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; k.cone(0.052, 0.12, '#f2b200', { x: Math.sin(a) * 0.168, y: 0.055, z: Math.cos(a) * 0.168 }, 4).ball(0.021, i % 2 ? '#d92f3c' : '#1f63d6', { x: Math.sin(a) * 0.17, y: 0.18, z: Math.cos(a) * 0.17 }, 8); } return k; },
  () => { const k = kit().cone(0.165, 0.33, '#e0559a', { y: 0.03 }, 20).ball(0.045, '#ffe07a', { y: 0.37 }, 10); for (const [y, r] of [[0.1, 0.133], [0.2, 0.083]]) k.ring(r, 0.012, '#fffaf0', { y, rx: Math.PI / 2 }); return k.cyl(0.172, 0.176, 0.025, '#ffe07a', { y: 0.02 }, 20); },
  () => kit().cyl(0.2, 0.212, 0.075, '#1f3f63', {}, 20).cyl(0.262, 0.2, 0.055, '#fffaf0', { y: 0.072 }, 22).cyl(0.23, 0.26, 0.02, '#fffaf0', { y: 0.126 }, 22).cyl(0.15, 0.155, 0.016, '#14212b', { y: 0.004, z: 0.135 }, 16).ball(0.032, '#f2b200', { y: 0.065, z: 0.215, sz: 0.5 }, 8),
  () => kit().ball(0.25, '#b5344a', { x: 0.03, y: 0.045, sy: 0.36, rz: -0.12 }, 20).cyl(0.2, 0.205, 0.035, '#8c2437', { y: -0.02 }, 20).cyl(0.012, 0.014, 0.05, '#8c2437', { x: 0.03, y: 0.125 }, 6),
];

export interface PropDef {
  /** 팔을 고정하는 각도 [앞뒤, 옆]. 없으면 자유 */
  armL?: [number, number];
  armR?: [number, number];
  /** 몸통에 붙인 지오메트리 (몸통 기준 좌표) */
  make: (f: Fit) => Kit;
}
const PROP: readonly PropDef[] = [
  { make: (f) => { const k = kit().round(0.25, 0.25, 0.12, 0.04, '#d8433b', { y: 0.03, z: f.back - 0.05 }).round(0.17, 0.1, 0.05, 0.02, '#f0705a', { y: 0.05, z: f.back - 0.12 }).cyl(0.045, 0.045, 0.25, '#4fa3a0', { x: 0.125, y: 0.305, z: f.back - 0.05, rz: Math.PI / 2 }, 12);
    for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(f.girth ?? -f.back * 0.98, 0.014, 6, 16, Math.PI), '#8c2437', { x: s * 0.085, y: 0.155, rx: 0, ry: -Math.PI / 2, rz: -Math.PI / 2, sx: 0.78 }, true); return k; } },
  { make: (f) => {
    const k = kit().round(0.15, 0.1, 0.06, 0.016, '#2f3a40', { y: 0.075, z: f.chest + 0.028 }).cyl(0.038, 0.038, 0.05, '#59666d', { y: 0.122, z: f.chest + 0.055, rx: Math.PI / 2 }, 14).cyl(0.026, 0.026, 0.012, '#8ad0e8', { y: 0.122, z: f.chest + 0.102, rx: Math.PI / 2 }, 12).box(0.04, 0.02, 0.035, '#d8433b', { x: -0.04, y: 0.174, z: f.chest + 0.028 });
    const [x, z] = f.strap ?? [0.085, 0.085];
    for (const s of [-1, 1]) rod(k, [s * 0.062, 0.16, f.chest + 0.02], [s * x, 0.275, z], 0.009, '#7a4a28');
    return k;
  } },
  { armR: [0.15, 0.5], make: () => kit().round(0.21, 0.3, 0.13, 0.03, '#4fa3a0', { x: 0.36, y: -0.16, z: -0.02 }).box(0.215, 0.02, 0.135, '#fffaf0', { x: 0.36, y: -0.06, z: -0.02 }).box(0.215, 0.02, 0.135, '#fffaf0', { x: 0.36, y: 0.04, z: -0.02 })
    .box(0.014, 0.1, 0.014, '#59666d', { x: 0.31, y: 0.13, z: -0.02 }).box(0.014, 0.1, 0.014, '#59666d', { x: 0.41, y: 0.13, z: -0.02 }).box(0.125, 0.02, 0.025, '#2f3a40', { x: 0.36, y: 0.225, z: -0.02 })
    .ball(0.026, '#2f3a40', { x: 0.29, y: -0.175, z: -0.02 }, 8).ball(0.026, '#2f3a40', { x: 0.43, y: -0.175, z: -0.02 }, 8) },
  { armL: [0, 1.15], armR: [0, 1.15], make: (f) => { const k = kit(); const r = 0.205 * f.waist[1]; for (let i = 0; i < 8; i++) k.add(new THREE.TorusGeometry(r, 0.062, 10, 6, Math.PI / 4), i % 2 ? '#fffaf0' : '#f0705a', { y: f.waist[0], rx: Math.PI / 2, rz: (i * Math.PI) / 4 }, true); return k; } },
  { armR: [-0.75, 1.05], make: () => rod(kit(), [0.3, 0.17, 0.05], [0.5, 0.76, 0.06], 0.005, '#fffaf0').ball(0.135, '#e0559a', { x: 0.505, y: 0.92, z: 0.06, sy: 1.18 }, 16).cone(0.03, 0.04, '#b83a78', { x: 0.503, y: 0.745, z: 0.06 }, 8).ball(0.03, '#ffd0e4', { x: 0.46, y: 0.98, z: 0.155, sz: 0.4 }, 8) },
  { make: (f) => { const s = f.neck[1]; const y = f.neck[0]; return kit().ring(0.125 * s, 0.045, '#d8433b', { y: y - 0.015, rx: Math.PI / 2 }).round(0.075, 0.17, 0.035, 0.014, '#d8433b', { x: 0.065, y: y - 0.2, z: f.chest * 0.98, rx: -0.16 }).box(0.078, 0.022, 0.04, '#fffaf0', { x: 0.065, y: y - 0.155, z: f.chest * 0.985 + 0.004, rx: -0.16 }).box(0.078, 0.022, 0.04, '#fffaf0', { x: 0.065, y: y - 0.195, z: f.chest * 0.985 + 0.01, rx: -0.16 }); } },
  { armL: [-1.15, -0.1], armR: [-1.15, -0.1], make: (f) => { const z = f.chest + 0.13; const k = kit(); for (let i = 0; i < 4; i++) k.box(0.085, 0.2, 0.008, i % 2 ? '#f7e6b8' : '#ecd394', { x: (i - 1.5) * 0.08, y: 0.08, z: z + (i % 2 ? 0.008 : -0.008), ry: i % 2 ? 0.3 : -0.3, rx: -0.3 }); return k.box(0.09, 0.07, 0.006, '#4fa3a0', { x: -0.05, y: 0.15, z: z - 0.014, rx: -0.3 }).box(0.03, 0.03, 0.006, '#d8433b', { x: 0.08, y: 0.12, z: z + 0.012, rx: -0.3 }); } },
  { make: (f) => { const z = f.back - 0.05; const k = kit(); const a = 0.62; const put = (d: number): { x: number; y: number } => ({ x: -Math.sin(a) * d, y: 0.1 + Math.cos(a) * d });
    k.cyl(0.115, 0.115, 0.06, '#c98442', { x: put(-0.06).x, y: put(-0.06).y, z: z + 0.03, rx: -Math.PI / 2 }, 18).cyl(0.09, 0.09, 0.06, '#c98442', { x: put(0.085).x, y: put(0.085).y, z: z + 0.03, rx: -Math.PI / 2 }, 18)
      .cyl(0.035, 0.035, 0.008, '#4a2c16', { x: put(0.03).x, y: put(0.03).y, z: z - 0.03, rx: -Math.PI / 2 }, 12);
    return k.box(0.04, 0.26, 0.03, '#7a4a28', { x: put(0.13).x, y: put(0.13).y, z, rz: a }).box(0.07, 0.07, 0.035, '#5c3518', { x: put(0.38).x, y: put(0.38).y, z, rz: a })
      .add(new THREE.TorusGeometry(f.girth ?? -f.back, 0.012, 6, 24), '#fffaf0', { y: 0.12, ry: Math.PI / 2, rx: a, sy: 1.05 }, true); } },
];

export interface Model { parts: Parts; prop: PropDef | null }

/** 번호로 캐릭터 하나를 조립한다. 모자는 머리에, 소품은 몸통에 합쳐서 드로우콜을 늘리지 않는다. */
export function buildCharacter(char: number, color: number, hat: number, prop: number): Model {
  const d = DEFS[char] ?? DEFS[0];
  const parts = d.build((BODY_COLORS[color] ?? BODY_COLORS[0])[1], hat > 0, prop === 1 || prop === 8);
  if (hat > 0) {
    const [y, z, s, rx] = d.fit.hat;
    parts.head = join(parts.head!, HAT[hat - 1]().build().scale(s, s, s).rotateX(rx).translate(0, y, z));
  }
  const p = prop > 0 ? PROP[prop - 1] : null;
  if (p) parts.torso = join(parts.torso!, p.make(d.fit).build().translate(0, prop === 1 || prop === 8 ? d.fit.backY ?? 0 : 0, 0));
  return { parts, prop: p };
}

function join(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'color']) {
    const x = a.getAttribute(n).array as Float32Array;
    const y = b.getAttribute(n).array as Float32Array;
    const c = new Float32Array(x.length + y.length);
    c.set(x);
    c.set(y, x.length);
    g.setAttribute(n, new THREE.BufferAttribute(c, 3));
  }
  a.dispose();
  b.dispose();
  return g;
}

/** 무인도에 갇혔을 때 두르는 통나무 울타리 */
export function cage(): THREE.BufferGeometry {
  const k = kit();
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.cyl(0.028, 0.03, 0.5, i % 2 ? '#a5713f' : '#8a5a2b', { x: Math.cos(a) * 0.4, z: Math.sin(a) * 0.4 }, 7); }
  return k.ring(0.4, 0.016, '#e2c98f', { y: 0.2, rx: Math.PI / 2 }).ring(0.4, 0.016, '#e2c98f', { y: 0.42, rx: Math.PI / 2 }).build();
}
