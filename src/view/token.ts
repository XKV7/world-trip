import * as THREE from 'three';
import type { Look } from '../data/looks';
import type { Fx } from './fx';
import { heading, standAt, TILE_TOP } from './layout';
import { SEATS } from './palette';
import { canvasTexture, drawPattern } from './textures';
import { ease, type Timeline } from './timeline';

export type Anim = 'idle' | 'walk' | 'joy' | 'sad' | 'throw' | 'jail' | 'broke' | 'win';

/** 자리 색 원판 위에 선 말 */
export class Token {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  tile = 0;
  private slot = 0;
  private of = 1;

  constructor(readonly seat: number, _look: Look, mat: THREE.Material, private tl: Timeline) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.36, 0.07, 28).translate(0, 0.035, 0),
      [mat, new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTexture(96, 96, (g) => drawPattern(g, seat, 96)) }), mat],
    );
    const c = new THREE.Color(SEATS[seat].dark);
    const n = disc.geometry.attributes.position.count;
    disc.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    disc.castShadow = true;
    this.group.add(disc, this.body);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.7, 20).translate(0, 0.42, 0), new THREE.MeshStandardMaterial({ color: SEATS[seat].color }));
    post.castShadow = true;
    this.body.add(post);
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
    this.body.rotation.y = heading(tile);
  }
  /** 한 칸 점프 */
  async hop(to: number, ms: number, lift: number, dir = 1): Promise<void> {
    const a = this.group.position.clone();
    const p = standAt(to, 0, 1);
    const r0 = this.body.rotation.y;
    let turn = heading(dir > 0 ? this.tile : to) + (dir > 0 ? 0 : Math.PI) - r0;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.tile = to;
    await this.tl.tween(ms, (k) => {
      this.group.position.set(a.x + (p.x - a.x) * k, TILE_TOP + Math.sin(k * Math.PI) * lift, a.z + (p.z - a.z) * k);
      this.body.rotation.y = r0 + turn * Math.min(1, k * 3);
      const sq = 1 - Math.sin(k * Math.PI * 2) * 0.09;
      this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    });
    this.body.scale.set(1, 1, 1);
  }
  trail(fx: Fx, x: number, z: number): void { fx.burst(x, TILE_TOP, z, 3, ['#fff3d8'], { speed: 0.8, up: 0.8, g: -2, size: 0.1, life: 0.5 }); }
  play(_a: Anim): void { /* 4단계에서 캐릭터 동작으로 바뀐다 */ }
  update(_dt: number): void { /* 4단계 */ }
}
