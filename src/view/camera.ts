import * as THREE from 'three';
import { BOARD_BOX as BB, OUT_H, OUT_W, TILE_TOP } from './layout';

export type CamMode = 'full' | 'follow' | 'dice';
export interface Insets { top: number; right: number; bottom: number; left: number }

const FOV = 32;
const corners = [BB.x0, BB.x1].flatMap((x) => [BB.z0, BB.z1].map((z) => new THREE.Vector3(x, TILE_TOP, z)));

/** 세 가지 시점 + 손으로 돌리기와 확대 */
export class CameraRig {
  readonly cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 480);
  mode: CamMode = 'full';
  auto = true;
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  reduced = false;
  private w = 1;
  private h = 1;
  private focus = new THREE.Vector3();
  private target = new THREE.Vector3();
  private az = 0;
  private pol = 0.86;
  private dist = 40;
  private goal = { target: new THREE.Vector3(), az: 0, pol: 0.86, dist: 40 };
  /** 사용자가 더한 값 */
  private user = { az: 0, pol: 0, zoom: 1, x: 0, z: 0 };
  private shakeT = 0;
  private started = false;

  get portrait(): boolean { return this.w < this.h * 0.8; }
  /** 전체를 비추면 칸이 24픽셀보다 작아져 읽기 어려운 화면. 평소에 말을 따라간다 */
  get close(): boolean { return this.portrait || this.tilePx < 24; }
  private tilePx = 99;
  get azimuth(): number { return this.az; }
  get distance(): number { return this.dist; }
  get lookAt(): THREE.Vector3 { return this.target; }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.measure();
    this.solve();
  }
  setInsets(i: Insets): void { this.insets = i; this.measure(); this.solve(); }

  /** 자동 전환. 자동이 꺼져 있으면 무시한다. */
  suggest(m: CamMode): void { if (this.auto) this.set(m); }
  set(m: CamMode): void {
    this.mode = m;
    this.user = { az: 0, pol: 0, zoom: 1, x: 0, z: 0 };
    this.solve();
  }
  follow(x: number, z: number): void {
    this.focus.set(x, 0.3, z);
    if (this.mode === 'follow') this.solve();
  }
  shake(k = 1): void { if (!this.reduced) this.shakeT = Math.max(this.shakeT, 0.45 * k); }

  drag(dx: number, dy: number): void {
    this.user.az -= dx * 0.005;
    this.user.pol = Math.max(-0.75, Math.min(0.5, this.user.pol - dy * 0.004));
    this.solve();
  }
  pan(dx: number, dy: number): void {
    const k = this.dist * 0.0011;
    const a = this.goal.az;
    this.user.x -= (dx * Math.cos(a) + dy * Math.sin(a)) * k;
    this.user.z -= (dy * Math.cos(a) - dx * Math.sin(a)) * k;
    this.user.x = Math.max(-OUT_W / 2, Math.min(OUT_W / 2, this.user.x));
    this.user.z = Math.max(-OUT_H / 2, Math.min(OUT_H / 2, this.user.z));
    this.solve();
  }
  zoom(f: number): void {
    this.user.zoom = Math.max(0.22, Math.min(1.7, this.user.zoom * f));
    this.solve();
  }

  private measure(): void {
    this.goal.target.set(0, 0, 0);
    this.tilePx = this.h / (2 * Math.tan((FOV / 2) * (Math.PI / 180)) * this.fit(0, 0.62));
  }

  private solve(): void {
    const g = this.goal;
    const m = this.mode;
    if (m === 'full') {
      g.az = this.portrait ? Math.PI / 2 : 0;
      g.pol = this.portrait ? 0.4 : 0.62;
      g.target.set(0, 0, 0);
      g.dist = this.fit(g.az, g.pol);
    } else if (m === 'dice') {
      g.az = 0;
      g.pol = this.portrait ? 0.55 : 0.62;
      g.target.set(0, 0, 0);
      g.dist = this.portrait ? 34 : 25;
    } else {
      g.az = 0;
      g.pol = 0.78;
      g.target.copy(this.focus);
      g.dist = this.portrait ? 15 : 17;
      // 화면 가운데를 HUD 여백만큼 옮긴다
      const k = (g.dist * Math.tan((FOV / 2) * (Math.PI / 180))) / this.h;
      g.target.z += (this.insets.bottom - this.insets.top) * k;
      g.target.x += (this.insets.right - this.insets.left) * k;
    }
    g.az += this.user.az;
    g.pol = Math.max(0.05, Math.min(1.42, g.pol + this.user.pol));
    g.target.x += this.user.x;
    g.target.z += this.user.z;
    g.dist *= this.user.zoom;
    if (!this.started) this.snap();
  }
  snap(): void {
    this.started = true;
    this.az = this.goal.az;
    this.pol = this.goal.pol;
    this.dist = this.goal.dist;
    this.target.copy(this.goal.target);
  }

  /** 보드 전체가 HUD를 뺀 영역에 들어오는 거리와 중심 */
  private fit(az: number, pol: number): number {
    const c = this.cam.clone();
    const { top, bottom, left, right } = this.insets;
    const v = new THREE.Vector3();
    let lo = 8;
    let hi = 320;
    const place = (d: number): { x0: number; x1: number; y0: number; y1: number } => {
      this.pose(c, this.goal.target, az, pol, d);
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of corners) {
        v.copy(p).project(c);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      return { x0, x1, y0, y1 };
    };
    const aw = 2 * (1 - (left + right) / this.w);
    const ah = 2 * (1 - (top + bottom) / this.h);
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2;
      const b = place(d);
      if (b.x1 - b.x0 <= aw && b.y1 - b.y0 <= ah) hi = d; else lo = d;
    }
    // 가운데 맞추기: 화면에서 어긋난 만큼 바닥 위 중심을 옮긴다
    const b = place(hi);
    const cx = (left - right) / this.w - (b.x0 + b.x1) / 2;
    const cy = (bottom - top) / this.h - (b.y0 + b.y1) / 2;
    const half = hi * Math.tan((FOV / 2) * (Math.PI / 180));
    const sx = -cx * half * c.aspect;
    const sy = (-cy * half) / Math.max(0.3, Math.cos(pol));
    this.goal.target.set(sx * Math.cos(az) - sy * Math.sin(az), 0, -sy * Math.cos(az) - sx * Math.sin(az));
    return hi;
  }

  private pose(c: THREE.PerspectiveCamera, t: THREE.Vector3, az: number, pol: number, d: number): void {
    c.position.set(t.x + Math.sin(az) * Math.sin(pol) * d, t.y + Math.cos(pol) * d, t.z + Math.cos(az) * Math.sin(pol) * d);
    c.lookAt(t);
    c.updateMatrixWorld();
  }

  update(dt: number, time: number): void {
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * 4.2);
    this.az += (this.goal.az - this.az) * k;
    this.pol += (this.goal.pol - this.pol) * k;
    this.dist += (this.goal.dist - this.dist) * k;
    this.target.lerp(this.goal.target, k);
    this.pose(this.cam, this.target, this.az, this.pol, this.dist);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeT * 0.5;
      this.cam.position.x += Math.sin(time * 61) * a;
      this.cam.position.y += Math.sin(time * 47) * a;
    }
  }
}
