import * as THREE from 'three';
import type { GameState } from '../engine/types';
import type { Look } from '../data/looks';
import { Avatar } from './avatar';
import { BoardView, type Mat } from './board';
import { CameraRig } from './camera';
import { DiceView } from './diceView';
import { Fx } from './fx';
import { MAP_H, MAP_W } from '../data/worldmap';
import { COMPASS, IN_H, IN_W, PLACES, TILE_TOP } from './layout';
import { Timeline } from './timeline';
import { Token } from './token';

export type Quality = 'high' | 'mid' | 'low';

/** 보드 대신 보여줄 장면 (캐릭터 고르기) */
export interface Shown { scene: THREE.Scene; cam: THREE.PerspectiveCamera; onDrag: (dx: number) => void; onFrame: (dt: number, w: number, h: number) => void }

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
  /** 지도에 그려진 나침반을 눌렀을 때. 화면 자리 */
  onCompass: (x: number, y: number) => void = () => {};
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
  /** 초당 그리는 횟수 제한. 0이면 제한 없음. GPU 없는 컴퓨터에서 자동 검사할 때만 쓴다 */
  drawLimit = 0;
  private drawn = 0;
  onQuality: (q: Quality) => void = () => {};
  private look3: Shown | null = null;

  private fog = new THREE.Fog('#d8b283', 90, 200);

  constructor(readonly canvas: HTMLCanvasElement, q: Quality) {
    this.quality = q;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color('#cf9f69');
    this.scene.fog = this.fog;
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
    this.sun.position.set(-22, 38, 19);
    const c = this.sun.shadow.camera;
    c.left = -32; c.right = 32; c.top = 22; c.bottom = -22; c.near = 5; c.far = 85;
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
    const size = q === 'high' ? 3072 : 1536;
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
    for (const t of this.tokens) t.dispose();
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
  showScene(s: Shown | null): void { this.look3 = s; }

  private shots = new Map<string, string>();
  private booth: { scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;
  /** 외형의 작은 얼굴 그림 (로비 목록용) */
  portrait(look: Look): string {
    const key = look.join();
    let url = this.shots.get(key);
    if (url) return url;
    if (!this.booth) {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#f7e2b8');
      const sun = new THREE.DirectionalLight('#fff3dc', 2.4);
      sun.position.set(1.5, 2.5, 3);
      scene.add(sun, new THREE.HemisphereLight('#eef8ff', '#e2b77d', 1.6));
      const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 10);
      cam.position.set(0.5, 0.78, 2.1);
      cam.lookAt(0, 0.66, 0);
      this.booth = { scene, cam };
    }
    const av = new Avatar(this.vertex, look);
    av.freeze('idle', 0);
    this.booth.scene.add(av.root);
    const r = this.renderer;
    const n = 112;
    const k = r.getPixelRatio();
    r.setViewport(0, 0, n / k, n / k);
    r.setScissor(0, 0, n / k, n / k);
    r.setScissorTest(true);
    r.render(this.booth.scene, this.booth.cam);
    const c = document.createElement('canvas');
    c.width = c.height = n;
    c.getContext('2d')!.drawImage(this.canvas, 0, this.canvas.height - n, n, n, 0, 0, n, n);
    url = c.toDataURL();
    r.setScissorTest(false);
    r.setViewport(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    av.dispose();
    // 같은 프레임 안에 원래 장면을 다시 그려 깜빡이지 않게 한다
    if (this.look3) r.render(this.look3.scene, this.look3.cam); else r.render(this.scene, this.rig.cam);
    this.shots.set(key, url);
    return url;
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
    // 멀리서 전체를 볼 때도 보드가 안개에 잠기지 않게 한다
    this.fog.near = this.rig.distance + 45;
    this.fog.far = this.rig.distance + 150;
    this.board.update(dt);
    this.board.names.update(this.rig.azimuth);
    this.dice.update(dt);
    this.fx.update(dt);
    Token.view = this.rig.azimuth;
    for (const t of this.tokens) t.update(dt);
    this.onFrame(dt);
    if (this.drawLimit && now - this.drawn < 1000 / this.drawLimit) return;
    this.drawn = now;
    if (this.look3) {
      this.look3.onFrame(dt, this.canvas.clientWidth, this.canvas.clientHeight);
      this.renderer.render(this.look3.scene, this.look3.cam);
    }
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
      if (this.look3) { this.look3.onDrag(dx); return; }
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
  /** 화면에 보이는 나침반의 자리와 누를 수 있는 반지름. 작게 보여도 손가락으로 누를 만큼은 준다 */
  compass(): { x: number; y: number; r: number } | null {
    const wx = (COMPASS.x / MAP_W - 0.5) * IN_W;
    const wz = (COMPASS.y / MAP_H - 0.5) * IN_H;
    const p = this.project(wx, 0, wz);
    const e = this.project(wx + (COMPASS.r / MAP_W) * IN_W, 0, wz);
    return p.ok ? { x: p.x, y: p.y, r: Math.max(24, Math.hypot(e.x - p.x, e.y - p.y)) } : null;
  }
  private tap(x: number, y: number): void {
    if (this.look3) return;
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.rig.cam);
    const tile = this.board.pick(ray);
    // 파산해 치운 말은 눌리지 않게
    const hits = ray.intersectObjects(this.tokens.map((t) => t.group).filter((g) => g.visible), true);
    const seat = hits.length ? this.tokens.findIndex((t) => { let o: THREE.Object3D | null = hits[0].object; while (o && o !== t.group) o = o.parent; return !!o; }) : -1;
    this.onPick({ tile, seat });
    if (tile >= 0 || seat >= 0) return;
    const c = this.compass();
    if (c && Math.hypot(x - r.left - c.x, y - r.top - c.y) <= c.r) this.onCompass(c.x, c.y);
  }
}
