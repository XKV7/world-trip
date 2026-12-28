import * as THREE from 'three';
import type { GameState } from '../engine/types';
import type { Look } from '../data/looks';
import { BoardView, type Mat } from './board';
import { CameraRig } from './camera';
import { DiceView } from './diceView';
import { Fx } from './fx';
import { PLACES, TILE_TOP } from './layout';
import { Timeline } from './timeline';
import { Token } from './token';

export type Quality = 'high' | 'mid' | 'low';

export class Stage {
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly tl = new Timeline();
  readonly renderer: THREE.WebGLRenderer;
  readonly board: BoardView;
  readonly dice: DiceView;
  readonly fx: Fx;
  tokens: Token[] = [];
  quality: Quality;
  /** 칸이나 말을 눌렀을 때 */
  onPick: (p: { tile: number; seat: number }) => void = () => {};
  onFrame: (dt: number) => void = () => {};
  fps = 60;
  private vertex: THREE.Material;
  private sun = new THREE.DirectionalLight('#fff0d2', 2.6);
  private hemi = new THREE.HemisphereLight('#e9f6ff', '#d6b483', 1.25);
  private last = 0;
  private time = 0;
  private slow = 0;
  private running = true;
  private raf = 0;
  /** 자동 품질: 느리면 한 단계씩 내린다 */
  autoQuality = true;
  onQuality: (q: Quality) => void = () => {};
  private look3: { active: boolean; scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;

  constructor(readonly canvas: HTMLCanvasElement, q: Quality) {
    this.quality = q;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color('#cf9f69');
    this.scene.fog = new THREE.Fog('#d8b283', 60, 135);
    const lambert = q === 'low';
    const mat: Mat = (o = {}) => {
      if (!lambert) return new THREE.MeshStandardMaterial(o);
      const { roughness: _r, metalness: _m, ...rest } = o;
      return new THREE.MeshLambertMaterial(rest);
    };
    this.vertex = mat({ vertexColors: true, roughness: 0.7 });
    this.board = new BoardView(mat, this.tl, q === 'low' ? 1024 : 2048);
    this.dice = new DiceView(mat({ vertexColors: true, roughness: 0.35 }), this.tl);
    this.fx = new Fx(this.tl, this.vertex);
    this.sun.position.set(-15, 26, 13);
    const c = this.sun.shadow.camera;
    c.left = -18; c.right = 18; c.top = 13; c.bottom = -13; c.near = 5; c.far = 60;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.board.group, this.dice.mesh, this.fx.group, this.sun, this.hemi);
    this.setQuality(q);
    this.input();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    this.resize();
    document.addEventListener('visibilitychange', () => {
      this.tl.instant = document.hidden;
      if (document.hidden) this.tl.flush();
      this.last = 0;
    });
    this.raf = requestAnimationFrame(this.loop);
  }

  get vertexMat(): THREE.Material { return this.vertex; }

  setQuality(q: Quality): void {
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'mid' ? 1.4 : 1));
    this.renderer.shadowMap.enabled = q !== 'low';
    this.sun.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.fx.density = q === 'high' ? 1 : q === 'mid' ? 0.6 : 0.35;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
    });
    this.resize();
  }
  setReduced(v: boolean): void { this.rig.reduced = v; this.fx.reduced = v; }

  resize(): void {
    const p = this.canvas.parentElement!;
    const w = Math.max(1, p.clientWidth);
    const h = Math.max(1, p.clientHeight);
    this.renderer.setSize(w, h, false);
    this.rig.resize(w, h);
  }

  setTokens(looks: readonly Look[]): void {
    for (const t of this.tokens) this.scene.remove(t.group);
    this.tokens = looks.map((l, i) => new Token(i, l, this.vertex, this.tl));
    for (const t of this.tokens) this.scene.add(t.group);
  }
  /** 연출 없이 상태 그대로 놓는다 */
  sync(s: GameState): void {
    this.board.sync(s);
    this.tokens.forEach((t, i) => {
      const p = s.players[i];
      t.group.visible = p.alive;
      if (t.tile !== p.pos) t.put(p.pos);
      t.play(p.jailed ? 'jail' : 'idle');
    });
    this.fx.snow = s.snowRound === s.round;
    this.arrange(s);
  }
  arrange(s: GameState): void {
    const by = new Map<number, number[]>();
    s.players.forEach((p, i) => { if (p.alive) by.set(this.tokens[i].tile, [...(by.get(this.tokens[i].tile) ?? []), i]); });
    for (const [, seats] of by) seats.forEach((i, k) => this.tokens[i].arrange(k, seats.length));
  }
  focus(tile: number): void { this.rig.follow(PLACES[tile].x, PLACES[tile].z); }

  /** 월드 좌표 → 화면 픽셀 */
  project(x: number, y: number, z: number): { x: number; y: number; ok: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.rig.cam);
    const c = this.canvas;
    return { x: ((v.x + 1) / 2) * c.clientWidth, y: ((1 - v.y) / 2) * c.clientHeight, ok: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }
  projectTile(t: number, lift = 0): { x: number; y: number; ok: boolean } {
    return this.project(PLACES[t].x, TILE_TOP + lift, PLACES[t].z);
  }

  /** 다른 장면(캐릭터 고르기)을 대신 그린다 */
  showScene(scene: THREE.Scene | null, cam?: THREE.PerspectiveCamera): void {
    this.look3 = scene && cam ? { active: true, scene, cam } : null;
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    if (!this.last) { this.last = now; return; }
    const raw = (now - this.last) / 1000;
    if (this.quality === 'low' && raw < 1 / 45) return;
    this.last = now;
    const dt = Math.min(0.1, raw);
    this.time += dt;
    this.fps += (1 / raw - this.fps) * 0.06;
    this.watch(raw);
    this.tl.update(dt);
    this.rig.update(dt, this.time);
    this.board.update(dt);
    this.board.names.update(this.rig.azimuth);
    this.dice.update(dt);
    this.fx.update(dt);
    for (const t of this.tokens) t.update(dt);
    this.onFrame(dt);
    if (this.look3) this.renderer.render(this.look3.scene, this.look3.cam);
    else this.renderer.render(this.scene, this.rig.cam);
  };
  private watch(raw: number): void {
    if (!this.autoQuality || this.quality === 'low' || raw > 0.5) return;
    this.slow = raw > 1 / 27 ? this.slow + raw : Math.max(0, this.slow - raw * 2);
    if (this.slow < 4) return;
    this.slow = 0;
    this.setQuality(this.quality === 'high' ? 'mid' : 'low');
    this.onQuality(this.quality);
  }
  dispose(): void { this.running = false; cancelAnimationFrame(this.raf); this.renderer.dispose(); }

  // ───────────── 입력 ─────────────
  private input(): void {
    const c = this.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let gap = 0;
    let ang = 0;
    c.style.touchAction = 'none';
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      try { c.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) moved = 0;
      gap = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1) {
        if (moved < 6) return;
        if (e.pointerType === 'mouse' && !(e.buttons & 2) && !e.shiftKey) this.rig.drag(dx, dy);
        else this.rig.pan(dx, dy);
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const g = Math.hypot(a.x - b.x, a.y - b.y);
        const r = Math.atan2(a.y - b.y, a.x - b.x);
        if (gap) {
          this.rig.zoom(gap / g);
          let d = r - ang;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          this.rig.drag(-d * 200, 0);
        }
        gap = g;
        ang = r;
      }
    });
    const up = (e: PointerEvent): void => {
      if (!pts.delete(e.pointerId)) return;
      gap = 0;
      if (moved < 8 && pts.size === 0 && e.type === 'pointerup' && e.button === 0) this.tap(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.rig.zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });
  }
  private tap(x: number, y: number): void {
    if (this.look3) return;
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.rig.cam);
    const tile = this.board.pick(ray);
    const hits = ray.intersectObjects(this.tokens.map((t) => t.group), true);
    const seat = hits.length ? this.tokens.findIndex((t) => { let o: THREE.Object3D | null = hits[0].object; while (o && o !== t.group) o = o.parent; return !!o; }) : -1;
    this.onPick({ tile, seat });
  }
}
