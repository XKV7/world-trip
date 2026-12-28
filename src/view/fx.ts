/** 입자와 보드 위 연출 */
import * as THREE from 'three';
import { BOARD, REGION_TILES } from '../data/board';
import { spot } from './board';
import { kit } from './kit';
import { IN_H, IN_W, PLACES, TILE_TOP } from './layout';
import { SEATS } from './palette';
import type { Timeline } from './timeline';

interface P { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; life: number; max: number; size: number; spin: number; floor: number; flat: number }
const MAX = 320;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Fx {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private ps: P[] = Array.from({ length: MAX }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 0, max: 1, size: 1, spin: 0, floor: -9, flat: 0 }));
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private snowOn = false;
  private snowT = 0;
  private funnel: THREE.Mesh;
  private flash: THREE.Mesh;
  private beam: THREE.Mesh;
  /** 품질이 낮으면 입자를 줄인다 */
  density = 1;
  reduced = false;

  constructor(private tl: Timeline, vertexMat: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial(), MAX);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, HIDE); this.mesh.setColorAt(i, this.c.set('#fff')); }
    this.group.add(this.mesh);
    const f = kit();
    for (let i = 0; i < 9; i++) f.ring(0.1 + i * 0.075, 0.05 + i * 0.006, i % 2 ? '#dfe7e6' : '#a9babb', { x: Math.sin(i * 0.9) * 0.08, y: 0.1 + i * 0.2, z: Math.cos(i * 0.9) * 0.08, rx: Math.PI / 2 + 0.12 });
    this.funnel = new THREE.Mesh(f.build(), vertexMat);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, depthWrite: false }));
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 6, 20, 1, true).translate(0, 3, 0), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    for (const x of [this.funnel, this.flash, this.beam]) { x.visible = false; this.group.add(x); }
  }

  spawn(o: Partial<P> & { color: string }): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    Object.assign(this.ps[i], { on: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: -9, life: 0, max: 0.8, size: 0.1, spin: Math.random() * 6, floor: -9, flat: 0 }, o);
    this.mesh.setColorAt(i, this.c.set(o.color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  burst(x: number, y: number, z: number, n: number, colors: readonly string[], o: { speed?: number; up?: number; size?: number; g?: number; life?: number } = {}): void {
    const sp = o.speed ?? 2.4;
    for (let i = 0; i < n * this.density; i++) {
      const a = Math.random() * 6.283;
      const r = sp * (0.3 + Math.random() * 0.7);
      this.spawn({
        x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: (o.up ?? 3) * (0.5 + Math.random()), g: o.g ?? -9,
        size: (o.size ?? 0.12) * (0.6 + Math.random() * 0.8), max: (o.life ?? 0.8) * (0.7 + Math.random() * 0.6), floor: 0.05, color: colors[i % colors.length],
      });
    }
  }
  /** 바닥에 잠깐 남는 발자국 두 개 */
  prints(x: number, y: number, z: number, yaw: number): void {
    for (const s of [-1, 1]) {
      this.spawn({ x: x + Math.cos(yaw) * s * 0.1 + Math.sin(yaw) * s * 0.12, y, z: z - Math.sin(yaw) * s * 0.1 + Math.cos(yaw) * s * 0.12, g: 0, max: 2.6, size: 0.17, spin: yaw, flat: 1, color: '#6b4a2b' });
    }
  }
  /** 건물이 지어질 때 먼지 */
  dust(tile: number, n = 10): void {
    const p = spot(tile);
    this.burst(p.x, TILE_TOP, p.z, n, ['#fff3d8', '#e8d3a6'], { speed: 1.5, up: 1, g: -1.5, size: 0.14, life: 0.6 });
  }
  confetti(x: number, z: number, n = 60, seat = -1): void {
    const c = seat >= 0 ? [SEATS[seat].color, SEATS[seat].soft, '#f08a24'] : ['#d92f3c', '#1f63d6', '#1d9a55', '#f2b200', '#f08a24'];
    this.burst(x, 0.6, z, n, c, { speed: 3, up: 7, g: -8, size: 0.13, life: 1.6 });
  }
  /** 동전이 날아간다 */
  async coins(from: { x: number; z: number }, to: { x: number; z: number }, amount: number): Promise<void> {
    const n = Math.min(12, 3 + Math.floor(amount / 25));
    const T = 0.62;
    for (let i = 0; i < n; i++) {
      const g = -12;
      const ox = (Math.random() - 0.5) * 0.5;
      const oz = (Math.random() - 0.5) * 0.5;
      this.spawn({
        x: from.x + ox, y: 0.8, z: from.z + oz, vx: (to.x - from.x - ox) / T, vz: (to.z - from.z - oz) / T, vy: (0.2 - 0.5 * g * T * T) / T,
        g, max: T, size: 0.19, color: i % 2 ? '#ffcf4a' : '#f2a516', life: -i * 0.035,
      });
    }
    await this.tl.wait(420);
  }
  async explode(tile: number): Promise<void> {
    const p = PLACES[tile];
    this.flash.position.set(p.x, 0.6, p.z);
    this.flash.visible = true;
    this.burst(p.x, 0.5, p.z, 46, ['#ff7a2f', '#ffd27a', '#4a4a4a', '#2c3236'], { speed: 4, up: 5, size: 0.2, life: 0.9 });
    const m = this.flash.material as THREE.MeshBasicMaterial;
    await this.tl.tween(380, (k) => { this.flash.scale.setScalar(0.3 + k * 1.7); m.opacity = this.reduced ? 0.25 * (1 - k) : 0.9 * (1 - k); });
    this.flash.visible = false;
  }
  splinter(tile: number): void {
    const p = PLACES[tile];
    this.burst(p.x, 0.5, p.z, 26, ['#e2452f', '#fffaf0', '#7a5a3a'], { speed: 3, up: 3.5, size: 0.17 });
  }
  /** 회오리가 다가와 건물을 뜯는다. 도착하면 onHit */
  async typhoon(tile: number, onHit: () => void): Promise<void> {
    const p = spot(tile);
    const f = this.funnel;
    f.visible = true;
    const sx = p.x * 0.3;
    const sz = p.z * 0.2;
    await this.tl.tween(900, (k) => {
      f.position.set(sx + (p.x - sx) * k + Math.sin(k * 9) * 0.5 * (1 - k), 0.1, sz + (p.z - sz) * k);
      f.rotation.y = k * 16;
      f.scale.setScalar(0.5 + k * 0.7);
    });
    onHit();
    this.burst(p.x, 0.7, p.z, 26, ['#d9603f', '#fffaf0', '#8a5a2b', '#a9babb'], { speed: 3.4, up: 5, size: 0.15 });
    await this.tl.tween(650, (k) => { f.rotation.y = 16 + k * 14; f.position.y = 0.1 + k * 2.5; f.scale.setScalar(1.2 * (1 - k * 0.9)); });
    f.visible = false;
  }
  async light(tile: number, color: string, ms = 700): Promise<void> {
    const p = PLACES[tile];
    this.beam.position.set(p.x, TILE_TOP, p.z);
    this.beam.visible = true;
    const m = this.beam.material as THREE.MeshBasicMaterial;
    m.color.set(color);
    await this.tl.tween(ms, (k) => { m.opacity = Math.sin(k * Math.PI) * 0.45; this.beam.scale.set(1.3 - k * 0.5, 1, 1.3 - k * 0.5); });
    this.beam.visible = false;
  }
  /** 정전: 불꽃이 튀며 꺼진다 */
  spark(tile: number): void {
    const p = spot(tile);
    this.burst(p.x, 0.8, p.z, 22, ['#fff27a', '#ffffff', '#ffd23a'], { speed: 2.6, up: 2, size: 0.08, life: 0.5 });
  }
  region(r: number, n: number, colors: readonly string[]): void {
    for (const t of REGION_TILES[r]) { const p = spot(t); this.burst(p.x, 0.5, p.z, n, colors, { speed: 1.6, up: 6, size: 0.12, life: 1.2 }); }
  }
  set snow(v: boolean) { this.snowOn = v; }

  update(dt: number): void {
    if (this.snowOn && !this.reduced) {
      this.snowT += dt * 46 * this.density;
      while (this.snowT > 1) {
        this.snowT -= 1;
        this.spawn({ x: (Math.random() - 0.5) * (IN_W + 4), y: 7, z: (Math.random() - 0.5) * (IN_H + 4), vx: 0.4, vy: -2.2, vz: 0.2, g: 0, max: 3.4, size: 0.2, color: '#ffffff', floor: 0.05 });
      }
    }
    const d = dt * Math.min(2, this.tl.speed);
    let any = false;
    for (let i = 0; i < MAX; i++) {
      const p = this.ps[i];
      if (!p.on) continue;
      any = true;
      p.life += d;
      if (p.life < 0) { this.mesh.setMatrixAt(i, HIDE); continue; }
      if (p.life >= p.max) { p.on = false; this.mesh.setMatrixAt(i, HIDE); continue; }
      p.vy += p.g * d;
      p.x += p.vx * d; p.y += p.vy * d; p.z += p.vz * d;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const k = p.size * Math.min(1, (p.max - p.life) / (p.max * 0.35));
      if (p.flat) this.m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(0, p.spin, 0)), this.s.set(k * 0.75, 0.03, k * 1.3));
      else this.m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.life * p.spin, p.life * 4, 0)), this.s.set(k, k * 0.7, k));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.visible = any;
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
export const regionCenter = (r: number): { x: number; z: number } => {
  const t = REGION_TILES[r].map((i) => PLACES[i]);
  return { x: t.reduce((a, p) => a + p.x, 0) / 3, z: t.reduce((a, p) => a + p.z, 0) / 3 };
};
export const regionOf = (tile: number): number => BOARD[tile].region;
