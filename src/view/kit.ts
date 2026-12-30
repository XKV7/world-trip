/** 기본 도형을 모아 정점 색이 들어간 지오메트리 하나로 합치는 도구 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface At { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; s?: number }

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const C = new THREE.Color();

export class Kit {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: string, at: At = {}, smooth = false): this {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    if (!smooth) g.computeVertexNormals();
    const s = at.s ?? 1;
    M.compose(
      new THREE.Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0),
      Q.setFromEuler(E.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)),
      new THREE.Vector3((at.sx ?? 1) * s, (at.sy ?? 1) * s, (at.sz ?? 1) * s),
    );
    g = g.applyMatrix4(M);
    C.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([C.r, C.g, C.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    geo.dispose();
    return this;
  }
  /** y는 바닥 기준 */
  box(w: number, h: number, d: number, color: string, at: At = {}): this {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, at);
  }
  round(w: number, h: number, d: number, r: number, color: string, at: At = {}): this {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, r).translate(0, h / 2, 0), color, at, true);
  }
  cyl(rt: number, rb: number, h: number, color: string, at: At = {}, seg = 12): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0), color, at, seg >= 12);
  }
  cone(r: number, h: number, color: string, at: At = {}, seg = 12): this {
    return this.add(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), color, at, seg >= 12);
  }
  ball(r: number, color: string, at: At = {}, seg = 14): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), color, at, true);
  }
  /** 위쪽 반구 */
  dome(r: number, color: string, at: At = {}, seg = 14): this {
    return this.add(new THREE.SphereGeometry(r, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2), color, at, true);
  }
  ring(r: number, t: number, color: string, at: At = {}, arc = Math.PI * 2): this {
    return this.add(new THREE.TorusGeometry(r, t, 7, 18, arc), color, at, true);
  }
  capsule(r: number, len: number, color: string, at: At = {}): this {
    return this.add(new THREE.CapsuleGeometry(r, len, 4, 10), color, at, true);
  }
  lathe(pts: readonly (readonly [number, number])[], color: string, at: At = {}, seg = 14): this {
    // 아래에서 위로 이어야 겉면이 바깥을 본다
    if (pts[0][1] > pts[pts.length - 1][1]) pts = pts.slice().reverse();
    return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), color, at, true);
  }
  /** 맞배지붕. 길이는 z */
  roof(w: number, h: number, d: number, color: string, at: At = {}): this {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
    return this.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), color, at);
  }
  /** xy 평면 다각형을 두께 d로 */
  slab(pts: readonly (readonly [number, number])[], d: number, color: string, at: At = {}): this {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    return this.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), color, at);
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
}
export const kit = (): Kit => new Kit();
