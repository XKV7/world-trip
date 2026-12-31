import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOARD, CITIES, SIZE } from '../data/board';
import { isDark } from '../engine/calc';
import type { GameState } from '../engine/types';
import { BOARD_BOX as BB, DEPTH, IN_H, IN_W, PLACES, TILE_TOP } from './layout';
import { landmark } from './landmarks';
import { barricadeModel, block, emptyLot, flagCloth, flagPole, hotel, mineModel, villa } from './models';
import { CREAM, KIND_COLORS, REGION_COLORS, SEATS } from './palette';
import { canvasTexture, ICON_NAMES, iconAtlas, iconOf, seatPattern, woodTexture, worldTexture } from './textures';
import { Names } from './names';
import { ease, type Timeline } from './timeline';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4();
const qt = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();

export type Mat = (o?: THREE.MeshStandardMaterialParameters) => THREE.Material;

/** 칸 위에서 건물 중심 */
export const spot = (t: number): { x: number; z: number } => {
  const p = PLACES[t];
  return { x: p.x + p.bx * 0.3, z: p.z + p.bz * 0.3 };
};

/** 보이는 것만 앞으로 모아 그리는 인스턴스 묶음 */
class Pack {
  private at = new Map<number, { m: THREE.Matrix4; c: THREE.Color | null }>();
  private dirty = true;
  constructor(readonly mesh: THREE.InstancedMesh) { mesh.count = 0; }
  set(key: number, m: THREE.Matrix4 | null, c: string | null = null): void {
    if (!m) { if (this.at.delete(key)) this.dirty = true; return; }
    this.at.set(key, { m: m.clone(), c: c ? new THREE.Color(c) : null });
    this.dirty = true;
  }
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    let i = 0;
    for (const { m, c } of this.at.values()) {
      this.mesh.setMatrixAt(i, m);
      if (c) this.mesh.setColorAt(i, c);
      i++;
    }
    this.mesh.count = i;
    this.mesh.visible = i > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

interface Look { owner: number; lvl: number }

export class BoardView {
  readonly group = new THREE.Group();
  readonly pickables: THREE.Object3D[] = [];
  private tiles: THREE.InstancedMesh;
  readonly names = new Names();
  private homes: Pack[];
  private lots: Pack;
  private marks = new Map<number, THREE.Mesh>();
  private packs: Pack[] = [];
  private vc: THREE.Material;
  private pads: Pack[];
  private poles: Pack;
  private cloths: Pack;
  private mines: Pack;
  private bars: Pack;
  private darks: Pack;
  private sel: THREE.Mesh;
  private aims: Pack;
  private look: Look[] = Array.from({ length: SIZE }, () => ({ owner: -1, lvl: 0 }));
  private busy = new Set<number>();
  private hover = 0;

  constructor(private mat: Mat, private tl: Timeline, mapSize: number) {
    const g = this.group;
    g.add(this.names.group);
    void this.names.load();
    // 책상
    const wood = woodTexture();
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), mat({ map: wood, roughness: 0.75 }));
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -0.75;
    desk.receiveShadow = true;
    g.add(desk);
    // 보드 몸통과 트레이 바닥
    const base = new THREE.Mesh(new RoundedBoxGeometry(BB.x1 - BB.x0, 0.75, BB.z1 - BB.z0, 3, 0.3), mat({ color: '#f1dcb0', roughness: 0.6 }));
    base.position.set((BB.x0 + BB.x1) / 2, -0.375, (BB.z0 + BB.z1) / 2);
    base.castShadow = base.receiveShadow = true;
    g.add(base);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(IN_W, IN_H), mat({ map: worldTexture(mapSize), roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.005;
    floor.receiveShadow = true;
    g.add(floor);
    const rimMat = mat({ color: '#f3dcb1', roughness: 0.55 });
    for (const [w, d, x, z] of [[IN_W, 0.16, 0, -IN_H / 2 + 0.08], [IN_W, 0.16, 0, IN_H / 2 - 0.08], [0.16, IN_H, -IN_W / 2 + 0.08, 0], [0.16, IN_H, IN_W / 2 - 0.08, 0]]) {
      const r = new THREE.Mesh(new RoundedBoxGeometry(w, 0.36, d, 2, 0.07), rimMat);
      r.position.set(x, 0.17, z);
      r.castShadow = r.receiveShadow = true;
      g.add(r);
    }

    // 칸
    const inst = (geo: THREE.BufferGeometry, material: THREE.Material, n: number, shadow = true): THREE.InstancedMesh => {
      const i = new THREE.InstancedMesh(geo, material, n);
      i.frustumCulled = false;
      i.castShadow = shadow;
      i.receiveShadow = true;
      for (let k = 0; k < n; k++) i.setMatrixAt(k, ZERO);
      g.add(i);
      return i;
    };
    const pack = (geo: THREE.BufferGeometry, material: THREE.Material, shadow = true): Pack => {
      const p = new Pack(inst(geo, material, SIZE, shadow));
      this.packs.push(p);
      return p;
    };
    const white = mat({ roughness: 0.7 });
    const vc = this.vc = mat({ vertexColors: true, roughness: 0.75 });
    this.tiles = inst(new RoundedBoxGeometry(1, TILE_TOP, 1, 1, 0.05), white, SIZE, false);
    const bands = inst(new RoundedBoxGeometry(1, 0.05, 1, 1, 0.02), white, CITIES.length, false);
    for (let t = 0; t < SIZE; t++) {
      const p = PLACES[t];
      const w = p.corner ? DEPTH - 0.06 : p.vertical ? DEPTH - 0.06 : 0.94;
      const d = p.corner ? DEPTH - 0.06 : p.vertical ? 0.94 : DEPTH - 0.06;
      this.tiles.setMatrixAt(t, m4.compose(v3.set(p.x, TILE_TOP / 2, p.z), qt.identity(), s3.set(w, 1, d)));
      const k = BOARD[t].kind;
      this.tiles.setColorAt(t, new THREE.Color(k === 'city' ? CREAM : KIND_COLORS[k]));
      if (k === 'city') {
        const c = CITIES.indexOf(t);
        const s = spot(t);
        bands.setMatrixAt(c, m4.compose(v3.set(s.x, TILE_TOP + 0.012, s.z), qt, s3.set(p.vertical ? 0.78 : 0.86, 1, p.vertical ? 0.86 : 0.78)));
        bands.setColorAt(c, new THREE.Color(REGION_COLORS[BOARD[t].region]));
      }
    }
    this.pickables.push(this.tiles);

    // 특수 칸 그림
    const icons: number[] = [];
    const uv: number[] = [];
    for (let t = 0; t < SIZE; t++) {
      if (BOARD[t].kind === 'city') continue;
      const p = PLACES[t];
      const h = p.corner ? 0.56 : 0.38;
      const x = p.corner ? p.x : BOARD[t].kind === 'transport' ? spot(t).x : p.x;
      const z = p.corner ? p.z : BOARD[t].kind === 'transport' ? spot(t).z : p.z;
      const i = ICON_NAMES.indexOf(iconOf(t));
      const u = (i % 4) / 4;
      const w = 1 - Math.floor(i / 4) / 4;
      const y = TILE_TOP + 0.012;
      icons.push(x - h, y, z - h, x - h, y, z + h, x + h, y, z + h, x - h, y, z - h, x + h, y, z + h, x + h, y, z - h);
      uv.push(u, w, u, w - 0.25, u + 0.25, w - 0.25, u, w, u + 0.25, w - 0.25, u + 0.25, w);
    }
    const ig = new THREE.BufferGeometry();
    ig.setAttribute('position', new THREE.Float32BufferAttribute(icons, 3));
    ig.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    ig.computeVertexNormals();
    const im = new THREE.Mesh(ig, mat({ map: iconAtlas(), transparent: true, roughness: 0.8 }));
    im.receiveShadow = true;
    g.add(im);

    // 소유 표시
    const pad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.pads = SEATS.map((_, i) => pack(pad, mat({ map: seatPattern(i), roughness: 0.8 }), false));
    this.poles = pack(flagPole(), vc);
    this.cloths = pack(flagCloth(), vc);
    this.homes = [villa(), block(), hotel()].map((b) => pack(b, vc));
    this.lots = pack(emptyLot(), vc);
    this.mines = pack(mineModel(), vc);
    this.bars = pack(barricadeModel(), vc);
    const shade = canvasTexture(64, 64, (c) => {
      const r = c.createRadialGradient(32, 32, 6, 32, 32, 32);
      r.addColorStop(0, 'rgba(8,16,24,0.85)');
      r.addColorStop(0.7, 'rgba(8,16,24,0.6)');
      r.addColorStop(1, 'rgba(8,16,24,0)');
      c.fillStyle = r;
      c.fillRect(0, 0, 64, 64);
    });
    this.darks = pack(pad.clone(), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }), false);

    const ring = (): THREE.BufferGeometry => {
      const s = new THREE.Shape([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
      s.holes.push(new THREE.Path([[-0.42, -0.45], [-0.42, 0.45], [0.42, 0.45], [0.42, -0.45]].map(([x, y]) => new THREE.Vector2(x, y))));
      return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    };
    this.sel = new THREE.Mesh(ring(), new THREE.MeshBasicMaterial({ color: '#f08a24', depthTest: false, transparent: true }));
    this.sel.visible = false;
    this.sel.renderOrder = 5;
    g.add(this.sel);
    this.aims = pack(pad.clone(), new THREE.MeshBasicMaterial({ color: '#f08a24', transparent: true, opacity: 0.5, depthWrite: false }), false);
  }

  private bodies(t: number, scale: number, lift = 0, tilt = 0): void {
    const { lvl } = this.look[t];
    const s = spot(t);
    const y = TILE_TOP + 0.03 + lift;
    m4.compose(v3.set(s.x, y, s.z), qt.setFromAxisAngle(v3.set(0, 0, 1), tilt), s3.set(1.18 * scale, 1.25 * scale, 1.18 * scale).clone());
    m4.setPosition(s.x, y, s.z);
    this.homes.forEach((h, i) => h.set(t, i + 1 === lvl ? m4 : null));
    this.lots.set(t, lvl === 0 && this.look[t].owner >= 0 && BOARD[t].kind === 'city' ? m4 : null);
    this.mark(t, lvl === 4 ? m4 : null);
  }
  /** 랜드마크는 도시마다 하나뿐이라 처음 지어질 때 따로 만든다. 화면 밖이면 그리지 않는다 */
  private mark(t: number, at: THREE.Matrix4 | null): void {
    let m = this.marks.get(t);
    if (!m) {
      if (!at) return;
      m = new THREE.Mesh(landmark(BOARD[t].name), this.vc);
      m.matrixAutoUpdate = false;
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      this.marks.set(t, m);
    }
    m.visible = !!at;
    if (at) { m.matrix.copy(at); m.matrixWorldNeedsUpdate = true; }
  }

  private flag(t: number, scale: number): void {
    const { owner } = this.look[t];
    const p = PLACES[t];
    const x = p.x - p.bx * 0.36 + (p.vertical ? 0 : 0.36);
    const z = p.z - p.bz * 0.36 + (p.vertical ? 0.36 : 0);
    this.pads.forEach((m, i) => {
      const on = owner === i;
      if (on) m4.compose(v3.set(p.x - p.bx * 0.4, TILE_TOP + 0.012, p.z - p.bz * 0.4), qt.identity(), s3.set((p.vertical ? 0.58 : 0.86) * scale, 1, (p.vertical ? 0.86 : 0.58) * scale));
      m.set(t, on ? m4 : null);
    });
    const f = owner < 0 ? null : m4.compose(v3.set(x, TILE_TOP, z), qt.identity(), s3.set(scale, scale, scale));
    this.poles.set(t, f);
    this.cloths.set(t, f, owner >= 0 ? SEATS[owner].color : null);
  }

  /** 상태에 맞게 한 번에 맞춘다. 연출 중인 칸은 건드리지 않는다. */
  sync(s: GameState): void {
    for (let t = 0; t < SIZE; t++) {
      if (this.busy.has(t)) continue;
      const l = this.look[t];
      const moved = l.owner !== s.owner[t];
      if (moved) { l.owner = s.owner[t]; this.flag(t, 1); }
      if (moved || l.lvl !== s.lvl[t]) { l.lvl = s.lvl[t]; this.bodies(t, 1); }
    }
    this.syncDevices(s);
    this.syncDark(s);
  }
  syncDevices(s: GameState): void {
    for (let t = 0; t < SIZE; t++) {
      const d = s.dev[t];
      const p = PLACES[t];
      const x = p.x - p.bx * 0.36 - (p.vertical ? 0 : 0.22);
      const z = p.z - p.bz * 0.36 - (p.vertical ? 0.22 : 0);
      this.mines.set(t, d?.kind === 'mine' ? m4.makeTranslation(x, TILE_TOP, z) : null);
      this.bars.set(t, d?.kind === 'barricade' ? m4.makeRotationY(p.vertical ? 0 : Math.PI / 2).setPosition(p.x - p.bx * 0.36 + (p.vertical ? 0 : 0.1), TILE_TOP, p.z - p.bz * 0.36) : null);
    }
  }
  syncDark(s: GameState): void {
    for (let t = 0; t < SIZE; t++) {
      const p = PLACES[t];
      this.darks.set(t, isDark(s, t) ? m4.compose(v3.set(p.x, TILE_TOP + 0.05, p.z), qt.identity(), s3.set(p.vertical ? 1.9 : 1.3, 1, p.vertical ? 1.3 : 1.9)) : null);
    }
  }

  async raiseFlag(t: number, owner: number): Promise<void> {
    this.look[t].owner = owner;
    this.busy.add(t);
    await this.tl.tween(320, (k) => { this.flag(t, Math.max(0.01, k)); this.bodies(t, Math.max(0.01, k)); }, ease.back);
    this.busy.delete(t);
  }
  /** 건물 올리기 또는 무너뜨리기 */
  async setLevel(t: number, to: number, how: 'grow' | 'crumble' | 'blow'): Promise<void> {
    this.busy.add(t);
    if (how === 'grow') {
      this.look[t].lvl = to;
      await this.tl.tween(to >= 3 ? 620 : 380, (k) => this.bodies(t, Math.max(0.01, k), (1 - Math.min(1, k)) * 0.5), ease.back);
    } else {
      const dir = how === 'blow' ? 1 : -1;
      await this.tl.tween(420, (k) => this.bodies(t, 1 - k * 0.6, how === 'blow' ? k * 1.4 : -k * 0.25, dir * k * (how === 'blow' ? 1.6 : 0.35) + (how === 'crumble' ? Math.sin(k * 40) * 0.06 : 0)));
      this.look[t].lvl = to;
      await this.tl.tween(180, (k) => this.bodies(t, k), ease.out);
    }
    this.bodies(t, 1);
    this.busy.delete(t);
  }

  select(t: number): void {
    this.sel.visible = t >= 0;
    if (t < 0) return;
    const p = PLACES[t];
    this.sel.position.set(p.x, TILE_TOP + 0.06, p.z);
    this.sel.scale.set(p.corner || p.vertical ? DEPTH : 1, 1, p.corner || !p.vertical ? DEPTH : 1);
  }
  /** 고를 수 있는 칸을 표시 */
  setAims(list: readonly number[]): void {
    const on = new Set(list);
    for (let t = 0; t < SIZE; t++) {
      const p = PLACES[t];
      this.aims.set(t, on.has(t) ? m4.compose(v3.set(p.x, TILE_TOP + 0.05, p.z), qt.setFromAxisAngle(UP, 0), s3.set(p.corner || p.vertical ? DEPTH - 0.08 : 0.92, 1, p.corner || !p.vertical ? DEPTH - 0.08 : 0.92)) : null);
    }
  }
  update(dt: number): void {
    this.hover += dt;
    for (const p of this.packs) p.flush();
    (this.aims.mesh.material as THREE.MeshBasicMaterial).opacity = 0.38 + Math.sin(this.hover * 4) * 0.16;
  }
  /** 화면 좌표로 칸 찾기 */
  pick(ray: THREE.Raycaster): number {
    const h = ray.intersectObject(this.tiles, false)[0];
    return h?.instanceId ?? -1;
  }
  get material(): Mat { return this.mat; }
}
