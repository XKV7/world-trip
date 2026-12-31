/**
 * 건물, 장치, 주사위 모델. 나중에 GLB로 바꾸려면 이 파일의 함수가 돌려주는 지오메트리만 교체하면 된다.
 * 캐릭터는 characters.ts, 랜드마크는 landmarks.ts에 있다. 모두 바닥이 y=0, 칸 폭 1에 맞춘 크기다.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { kit, type Kit } from './kit';

export const WHITE = '#fffaf0';
export const GLASS = '#5e8fa3';
export const TREE = '#5c9a55';

export function windows(k: Kit, w: number, d: number, y0: number, floors: number, gap: number, cols: number, color = GLASS): Kit {
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * (w / cols);
      k.box(w / cols * 0.55, gap * 0.5, 0.02, color, { x, y: y0 + f * gap, z: d / 2 });
      k.box(w / cols * 0.55, gap * 0.5, 0.02, color, { x, y: y0 + f * gap, z: -d / 2 });
    }
    k.box(0.02, gap * 0.5, d * 0.55, color, { x: w / 2, y: y0 + f * gap });
    k.box(0.02, gap * 0.5, d * 0.55, color, { x: -w / 2, y: y0 + f * gap });
  }
  return k;
}

/** 0단계: 주인은 있지만 건물이 없는 빈 터 (말뚝, 줄, 공사 팻말) */
export function emptyLot(): THREE.BufferGeometry {
  const k = kit().box(0.6, 0.025, 0.46, '#c79a63');
  for (const x of [-0.31, 0.31]) for (const z of [-0.23, 0.23]) k.cyl(0.02, 0.024, 0.17, '#fffaf0', { x, z }, 6);
  for (const z of [-0.23, 0.23]) k.box(0.62, 0.014, 0.014, '#e2694a', { y: 0.12, z });
  for (const x of [-0.31, 0.31]) k.box(0.014, 0.014, 0.46, '#e2694a', { y: 0.12, x });
  return k.box(0.03, 0.2, 0.03, '#8a5a2b').box(0.28, 0.13, 0.03, '#fffaf0', { y: 0.16, rx: -0.2 }).box(0.2, 0.025, 0.034, '#e2694a', { y: 0.21, rx: -0.2 }).build();
}

/** 1단계 별장 */
export function villa(): THREE.BufferGeometry {
  return kit()
    .box(0.42, 0.22, 0.36, WHITE, { x: -0.06 })
    .roof(0.52, 0.2, 0.44, '#d9603f', { x: -0.06, y: 0.22 })
    .box(0.07, 0.16, 0.07, '#b5492e', { x: 0.06, y: 0.28, z: -0.08 })
    .box(0.09, 0.14, 0.02, '#8a5a2b', { x: -0.06, z: 0.18 })
    .box(0.07, 0.07, 0.02, GLASS, { x: -0.19, y: 0.09, z: 0.18 })
    .cyl(0.025, 0.03, 0.1, '#8a5a2b', { x: 0.29, z: 0.06 }, 6)
    .cone(0.12, 0.26, TREE, { x: 0.29, y: 0.08, z: 0.06 }, 7)
    .build();
}
/** 2단계 빌딩 */
export function block(): THREE.BufferGeometry {
  const k = kit().box(0.56, 0.62, 0.42, '#f3c46b').box(0.6, 0.05, 0.46, '#c98a2f', { y: 0.62 }).box(0.62, 0.05, 0.48, '#c98a2f');
  windows(k, 0.56, 0.42, 0.14, 3, 0.16, 3, '#4f7f95');
  return k.box(0.18, 0.09, 0.16, '#d9d2c3', { x: 0.12, y: 0.67 }).cyl(0.06, 0.06, 0.1, '#a9563c', { x: -0.14, y: 0.67 }, 8).build();
}
/** 3단계 호텔 */
export function hotel(): THREE.BufferGeometry {
  const k = kit().box(0.72, 0.36, 0.5, '#e9785c').box(0.44, 0.95, 0.36, '#f08a6c').box(0.78, 0.05, 0.56, WHITE, { y: 0.34 }).box(0.5, 0.05, 0.42, WHITE, { y: 0.95 });
  windows(k, 0.44, 0.36, 0.44, 4, 0.13, 3, '#ffe7a8');
  windows(k, 0.72, 0.5, 0.12, 1, 0.2, 5, '#ffe7a8');
  return k
    .box(0.26, 0.04, 0.16, '#ffd25e', { y: 0.17, z: 0.3 })
    .box(0.05, 0.3, 0.05, WHITE, { y: 1.0 })
    .ball(0.075, '#ffd25e', { y: 1.33 }, 10)
    .build();
}

export const palm = (k: Kit, x: number, z: number, h = 0.4): Kit => {
  k.cyl(0.02, 0.035, h, '#9a6b3c', { x, z, rz: 0.12 }, 6);
  for (let i = 0; i < 6; i++) k.box(0.05, 0.015, 0.2, '#4f9d5c', { x: x - 0.05 + Math.sin(i) * 0.09, y: h - 0.02, z: z + Math.cos(i) * 0.09, ry: i, rx: 0.35 });
  return k;
};

export function mineModel(): THREE.BufferGeometry {
  const k = kit().cyl(0.2, 0.24, 0.07, '#39434a').dome(0.17, '#2a3238', { y: 0.06 }).ball(0.05, '#ff4a36', { y: 0.24 }, 10);
  for (let i = 0; i < 8; i++) k.cone(0.03, 0.09, '#8d9aa0', { x: Math.cos(i * 0.785) * 0.17, z: Math.sin(i * 0.785) * 0.17, y: 0.1, rz: -Math.cos(i * 0.785) * 1.2, rx: Math.sin(i * 0.785) * 1.2 }, 5);
  return k.build();
}
export function barricadeModel(): THREE.BufferGeometry {
  const k = kit();
  for (const x of [-0.32, 0.32]) k.box(0.05, 0.42, 0.05, '#5b4632', { x, z: 0.07, rx: -0.2 }).box(0.05, 0.42, 0.05, '#5b4632', { x, z: -0.07, rx: 0.2 });
  for (const y of [0.16, 0.31]) for (let i = 0; i < 6; i++) k.box(0.13, 0.1, 0.05, i % 2 ? '#fffaf0' : '#e2452f', { x: -0.325 + i * 0.13, y });
  return k.ball(0.045, '#ffb020', { x: -0.32, y: 0.46 }, 8).ball(0.045, '#ffb020', { x: 0.32, y: 0.46 }, 8).build();
}

export const flagPole = (): THREE.BufferGeometry => kit().cyl(0.016, 0.02, 0.78, '#7a5a3a', {}, 6).ball(0.032, '#ffd25e', { y: 0.79 }, 8).build();
export const flagCloth = (): THREE.BufferGeometry =>
  kit().slab([[0, 0], [0.34, 0.03], [0.27, 0.12], [0.34, 0.22], [0, 0.24]], 0.025, '#ffffff', { x: 0.012, y: 0.52 }).build();

export const DIE = 1.15;
/** 마주 보는 면의 합이 7 */
export const FACE_DIR: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, -1, 0],
];
export function dieGeometry(): THREE.BufferGeometry {
  const k = kit().add(new RoundedBoxGeometry(DIE, DIE, DIE, 3, 0.17), '#fffaf0', {}, true);
  const a = 0.27;
  const pips: Record<number, number[][]> = {
    1: [[0, 0]], 2: [[-a, -a], [a, a]], 3: [[-a, -a], [0, 0], [a, a]], 4: [[-a, -a], [a, a], [-a, a], [a, -a]],
    5: [[-a, -a], [a, a], [-a, a], [a, -a], [0, 0]], 6: [[-a, -a], [a, a], [-a, a], [a, -a], [-a, 0], [a, 0]],
  };
  const up = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  for (let v = 1; v <= 6; v++) {
    q.setFromUnitVectors(up, new THREE.Vector3(...FACE_DIR[v]));
    for (const [x, y] of pips[v]) {
      const g = new THREE.CircleGeometry(v === 1 ? 0.17 : 0.115, 18).translate(x, y, DIE / 2 + 0.004).applyQuaternion(q);
      k.add(g, v === 1 ? '#e2452f' : '#123b43', {}, true);
    }
  }
  return k.build();
}
