/** 뼈대에 부위를 붙이고 동작을 계산한다. 말과 꾸미기 화면이 같이 쓴다. */
import * as THREE from 'three';
import type { Look } from '../data/looks';
import { buildCharacter, cage, type PartName, PIVOT, type PropDef } from './characters';

export type Anim = 'idle' | 'walk' | 'joy' | 'sad' | 'throw' | 'jail' | 'broke' | 'win';

/** 관절 값: 몸 높이·앞뒤 기울기·옆 기울기·회전, 머리 3축, 팔 [앞뒤, 옆]×2, 다리×2, 눌림 */
interface Pose { y: number; rx: number; rz: number; ry: number; hx: number; hy: number; hz: number; lx: number; lz: number; rxA: number; rzA: number; ll: number; lr: number; sq: number }
const REST: Pose = { y: 0, rx: 0, rz: 0, ry: 0, hx: 0, hy: 0, hz: 0, lx: 0, lz: 0.22, rxA: 0, rzA: 0.22, ll: 0, lr: 0, sq: 1 };
const { sin, cos, abs, PI } = Math;

/** 동작 7개와 우승 포즈. t는 동작을 시작한 뒤의 초 */
const POSES: Readonly<Record<Anim, (t: number) => Partial<Pose>>> = {
  idle: (t) => ({ y: 0, sq: 1 + sin(t * 2.4) * 0.018, hz: sin(t * 1.2) * 0.05, hy: sin(t * 0.7) * 0.18, lx: sin(t * 1.2) * 0.08, rxA: -sin(t * 1.2) * 0.08, lz: 0.22 + sin(t * 2.4) * 0.04, rzA: 0.22 + sin(t * 2.4) * 0.04 }),
  walk: (t) => ({ rx: 0.12, ll: sin(t * 21) * 0.95, lr: -sin(t * 21) * 0.95, lx: -sin(t * 21) * 0.9, rxA: sin(t * 21) * 0.9, hx: -0.06 }),
  joy: (t) => ({ y: abs(sin(t * 7)) * 0.2, lz: 2.1 + sin(t * 14) * 0.25, rzA: 2.1 - sin(t * 14) * 0.25, hx: -0.18, ry: sin(t * 3.5) * 0.35, ll: -abs(cos(t * 7)) * 0.3, lr: abs(cos(t * 7)) * 0.3 }),
  sad: (t) => ({ rx: 0.2, hx: 0.5 + sin(t * 3) * 0.05, hy: sin(t * 4) * 0.22, lz: 0.05, rzA: 0.05, lx: -0.25, rxA: -0.25, sq: 0.95 }),
  throw: (t) => (t < 0.35
    ? { rxA: -2.2 + sin(t * 40) * 0.35, rzA: 0.25, lx: -2.2 - sin(t * 40) * 0.35, lz: 0.25, rx: -0.12, sq: 0.95 }
    : { rxA: -0.7, rzA: 0.7, lx: -0.7, lz: 0.7, rx: 0.3, y: 0.03, ll: 0.35, lr: -0.3 }),
  jail: (t) => ({ y: -0.13, ll: -1.45, lr: -1.45, rx: 0.08, hx: 0.22 + sin(t * 1.6) * 0.06, hy: sin(t * 0.9) * 0.55, lx: -0.95, rxA: -0.95, lz: 0.05, rzA: 0.05 }),
  broke: (t) => {
    const k = Math.min(1, t / 0.7);
    return t < 0.5 ? { rz: sin(t * 26) * 0.16, lz: 1.6, rzA: 1.6, hx: -0.3 } : { rx: -PI / 2 * k, y: 0.13 * k, lz: 1.5, rzA: 1.5, ll: -0.35 + (t < 1.2 ? sin(t * 18) * 0.3 : 0), lr: -0.1, hx: 0.1 };
  },
  win: (t) => ({ y: abs(sin(t * 5)) * 0.13, ry: sin(t * 2.5) * 0.45, lz: 2.05 + sin(t * 10) * 0.35, rzA: 2.05 + cos(t * 10) * 0.35, hz: sin(t * 5) * 0.16, hx: -0.12, ll: sin(t * 5) * 0.4, lr: -sin(t * 5) * 0.4 }),
};

let cageGeo: THREE.BufferGeometry | null = null;

export class Avatar {
  readonly root = new THREE.Group();
  private hip = new THREE.Group();
  private bone = new Map<PartName, THREE.Object3D>();
  private pose: Pose = { ...REST };
  private prop: PropDef | null = null;
  private cage: THREE.Mesh;
  private t = Math.random() * 5;
  private anim: Anim = 'idle';
  private until = 0;
  private legless = false;

  constructor(private mat: THREE.Material, look: Look) {
    this.root.add(this.hip);
    this.cage = new THREE.Mesh(cageGeo ??= cage(), mat);
    this.cage.visible = false;
    this.cage.castShadow = true;
    this.root.add(this.cage);
    this.dress(look);
  }
  dress(look: Look): void {
    for (const b of this.bone.values()) { b.removeFromParent(); b.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
    this.bone.clear();
    const { parts, prop } = buildCharacter(look[0], look[1], look[2], look[3]);
    this.prop = prop;
    this.legless = !parts.legL;
    const { hip, neck, shoulderX, shoulderY, legX } = PIVOT;
    const at: Record<PartName, [number, number]> = {
      torso: [0, 0], head: [0, neck - hip], armL: [-shoulderX, shoulderY - hip], armR: [shoulderX, shoulderY - hip], legL: [-legX, 0], legR: [legX, 0],
    };
    for (const [n, g] of Object.entries(parts) as [PartName, THREE.BufferGeometry][]) {
      const m = new THREE.Mesh(g, this.mat);
      m.castShadow = true;
      m.position.set(at[n][0], at[n][1], 0);
      this.bone.set(n, m);
      this.hip.add(m);
    }
    this.apply(1);
  }
  play(a: Anim): void {
    if (a === this.anim) return;
    this.anim = a;
    this.t = a === 'idle' ? Math.random() * 5 : 0;
    this.until = a === 'joy' ? 1.3 : a === 'sad' ? 1.9 : a === 'throw' ? 1 : 0;
    this.cage.visible = a === 'jail';
  }
  get playing(): Anim { return this.anim; }

  update(dt: number): void {
    this.t += dt;
    if (this.until && this.t > this.until) this.play('idle');
    this.apply(1 - Math.exp(-dt * (this.anim === 'walk' ? 26 : 13)));
  }
  /** 특정 동작의 한 순간으로 고정 (검사용) */
  freeze(a: Anim, t: number): void { this.play(a); this.t = t; this.apply(1); }

  private apply(k: number): void {
    const g: Pose = { ...REST, ...POSES[this.anim](this.t) };
    const p = this.pose;
    for (const n of Object.keys(p) as (keyof Pose)[]) p[n] += (g[n] - p[n]) * k;
    const float = this.legless && this.anim !== 'broke' ? 0.07 + sin(this.t * 2.2) * 0.025 : 0;
    this.hip.position.y = PIVOT.hip + p.y + float;
    this.hip.rotation.set(p.rx, p.ry, p.rz);
    const s = 1 / Math.sqrt(p.sq);
    this.hip.scale.set(s, p.sq, s);
    this.bone.get('head')?.rotation.set(p.hx, p.hy, p.hz);
    // 물건을 든 팔은 고정하되, 손을 드는 동작에서는 옆으로만 조금 움직인다
    const L = this.prop?.armL;
    const R = this.prop?.armR;
    this.bone.get('armL')?.rotation.set(L ? L[0] + p.lx * 0.1 : p.lx, 0, L ? -L[1] - sin(p.lz) * 0.1 : -p.lz);
    this.bone.get('armR')?.rotation.set(R ? R[0] + p.rxA * 0.1 : p.rxA, 0, R ? R[1] + sin(p.rzA) * 0.1 : p.rzA);
    this.bone.get('legL')?.rotation.set(p.ll, 0, 0);
    this.bone.get('legR')?.rotation.set(p.lr, 0, 0);
  }
  dispose(): void { this.root.removeFromParent(); for (const b of this.bone.values()) (b as THREE.Mesh).geometry.dispose(); }
}
