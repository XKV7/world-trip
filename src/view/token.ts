import * as THREE from 'three';
import type { Look } from '../data/looks';
import { type Anim, Avatar } from './avatar';
import type { Fx } from './fx';
import { heading, standAt, TILE_TOP } from './layout';
import { SEATS } from './palette';
import { canvasTexture, drawPattern } from './textures';
import { ease, type Timeline } from './timeline';

export type { Anim } from './avatar';

/** 자리 색과 무늬가 들어간 발판 */
export function seatDisc(seat: number, mat: THREE.Material): THREE.Mesh {
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.39, 0.07, 28).translate(0, 0.035, 0),
    [mat, new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTexture(96, 96, (g) => drawPattern(g, seat, 96)) }), mat],
  );
  const c = new THREE.Color(SEATS[seat].dark);
  const n = disc.geometry.attributes.position.count;
  disc.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
  disc.castShadow = true;
  return disc;
}

/** 자리 색 원판 위에 선 말 */
export class Token {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  tile = 0;
  /** 카메라 방위. 가만히 있을 때 얼굴이 보이게 몸을 튼다 */
  static view = 0;
  private avatar: Avatar;
  private slot = 0;
  private of = 1;
  private hopping = false;

  constructor(readonly seat: number, private look: Look, mat: THREE.Material, private tl: Timeline) {
    this.avatar = new Avatar(mat, look);
    this.avatar.root.scale.setScalar(1.08);
    this.avatar.root.position.y = 0.07;
    this.body.add(this.avatar.root);
    this.group.add(seatDisc(seat, mat), this.body);
  }
  arrange(slot: number, of: number): void {
    if (slot === this.slot && of === this.of) return;
    this.slot = slot;
    this.of = of;
    const p = standAt(this.tile, slot, of);
    const a = this.group.position.clone();
    void this.tl.tween(200, (k) => this.group.position.set(a.x + (p.x - a.x) * k, TILE_TOP, a.z + (p.z - a.z) * k), ease.out);
  }
  put(tile: number): void {
    this.tile = tile;
    const p = standAt(tile, this.slot, this.of);
    this.group.position.set(p.x, TILE_TOP, p.z);
  }
  /** 한 칸 점프 */
  async hop(to: number, ms: number, lift: number, dir = 1): Promise<void> {
    const a = this.group.position.clone();
    const p = standAt(to, 0, 1);
    const r0 = this.body.rotation.y;
    let turn = heading(dir > 0 ? this.tile : to) + (dir > 0 ? 0 : Math.PI) - r0;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.tile = to;
    // 칸 가운데로 가므로 지난 칸에서 비켜 선 자리는 잊는다. 그래야 도착한 칸에서 다시 비켜 선다
    this.slot = 0;
    this.of = 1;
    this.hopping = true;
    await this.tl.tween(ms, (k) => {
      this.group.position.set(a.x + (p.x - a.x) * k, TILE_TOP + Math.sin(k * Math.PI) * lift, a.z + (p.z - a.z) * k);
      this.body.rotation.y = r0 + turn * Math.min(1, k * 3);
      const sq = 1 - Math.sin(k * Math.PI * 2) * 0.09;
      this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    });
    this.body.scale.set(1, 1, 1);
    this.hopping = false;
  }
  /** 고른 이동 효과를 칸마다 남긴다 */
  trail(fx: Fx, x: number, z: number): void {
    const y = TILE_TOP;
    switch (this.look[4]) {
      case 0: fx.prints(x, y + 0.02, z, this.body.rotation.y); break;
      case 1: fx.burst(x, y, z, 6, ['#ffffff', '#eef6fa'], { speed: 0.9, up: 0.9, g: -0.6, size: 0.22, life: 0.7 }); break;
      case 2: fx.burst(x, y + 0.2, z, 6, ['#ffd23a', '#fff3a8'], { speed: 1.2, up: 2.6, g: -5, size: 0.13, life: 0.8 }); break;
      case 3: fx.burst(x, y, z, 8, ['#ff7a2f', '#ffc23a', '#e2452f'], { speed: 0.6, up: 1.8, g: 1.5, size: 0.14, life: 0.5 }); break;
      default: fx.burst(x, y, z, 7, ['#4fb8e8', '#bfe8fa'], { speed: 1.3, up: 3, g: -10, size: 0.11, life: 0.6 });
    }
  }
  play(a: Anim): void { this.avatar.play(a); }
  update(dt: number): void {
    this.avatar.update(dt * Math.min(3, this.tl.speed));
    if (this.hopping || this.avatar.playing === 'walk') return;
    const h = heading(this.tile);
    let d = h - Token.view;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const want = Token.view + Math.max(-0.75, Math.min(0.75, d));
    let e = want - this.body.rotation.y;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    this.body.rotation.y += e * (1 - Math.exp(-dt * 6));
  }
  dispose(): void { this.group.removeFromParent(); this.avatar.dispose(); }
}
