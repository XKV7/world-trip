/** 보드에 인쇄된 도시 이름(바깥 테두리)과 지역 이름(트레이 안쪽). 카메라를 돌리면 읽을 수 있는 방향으로 바뀐다. */
import * as THREE from 'three';
import { BOARD, REGION_TILES, REGIONS, SIZE } from '../data/board';
import { DEPTH, FRAME, IN_H, IN_W, PLACES } from './layout';
import { INK, REGION_COLORS } from './palette';

const SHEET = 2048;
const FONT = "'Jua', 'Pretendard Variable', sans-serif";

interface Cell { u0: number; v0: number; u1: number; v1: number; w: number; h: number }

/** 글자를 큰 캔버스에 줄 맞춰 그려 넣는다 */
class Atlas {
  readonly canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private x = 4;
  private y = 4;
  private row = 0;
  constructor() {
    this.canvas.width = this.canvas.height = SHEET;
    this.g = this.canvas.getContext('2d')!;
    this.g.textAlign = 'center';
    this.g.textBaseline = 'middle';
  }
  private cell(w: number, h: number): { x: number; y: number; c: Cell } {
    if (this.x + w > SHEET - 4) { this.x = 4; this.y += this.row + 6; this.row = 0; }
    const x = this.x;
    const y = this.y;
    this.x += w + 6;
    this.row = Math.max(this.row, h);
    if (y + h > SHEET) console.error('이름을 그릴 자리가 모자란다');
    return { x, y, c: { u0: x / SHEET, v0: 1 - y / SHEET, u1: (x + w) / SHEET, v1: 1 - (y + h) / SHEET, w, h } };
  }
  /** 세로쓰기 */
  down(text: string, color: string): Cell {
    const s = 48;
    const chars = [...text.replace(' ', '')];
    const { x, y, c } = this.cell(s + 6, chars.length * s);
    this.g.fillStyle = color;
    this.g.font = `${/[A-Z]/.test(text) ? 42 : 47}px ${FONT}`;
    chars.forEach((ch, i) => this.g.fillText(ch, x + s / 2 + 3, y + s * (i + 0.54)));
    return c;
  }
  across(text: string, color: string, back = ''): Cell {
    const g = this.g;
    g.font = `47px ${FONT}`;
    const pad = back ? 21 : 3;
    const w = Math.ceil(g.measureText(text).width) + pad * 2;
    const h = back ? 66 : 54;
    const { x, y, c } = this.cell(w, h);
    if (back) {
      g.fillStyle = back;
      g.beginPath();
      g.roundRect(x, y, w, h, 15);
      g.fill();
      g.strokeStyle = 'rgba(255,248,234,.85)';
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(x + 4, y + 4, w - 8, h - 8, 11);
      g.stroke();
    }
    g.fillStyle = color;
    g.fillText(text, x + w / 2, y + h / 2 + 3);
    return c;
  }
}

export class Names {
  readonly group = new THREE.Group();
  private sets = new Map<number, THREE.Mesh>();
  private mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  private downs: Cell[] = [];
  private flats: Cell[] = [];
  private regions: Cell[] = [];
  private ready = false;
  private quarter = 0;

  /** 글꼴을 받은 뒤 한 번만 그린다 */
  async load(): Promise<void> {
    const all = BOARD.map((t) => t.name).join('') + REGIONS.join('');
    try { await document.fonts.load(`60px 'Jua'`, all); } catch { /* 기본 글꼴로 그린다 */ }
    const a = new Atlas();
    // 같은 이름은 한 번만 그리고, 높이가 비슷한 것끼리 모아 그려야 104칸이 한 장에 들어간다
    const each = (draw: (name: string, color: string) => Cell): Cell[] => {
      const done = new Map<string, Cell>();
      return BOARD.map((t) => {
        const c = done.get(t.name) ?? draw(t.name, t.kind === 'city' ? INK : '#7a4d17');
        done.set(t.name, c);
        return c;
      });
    };
    this.flats = each((n, c) => a.across(n, c));
    this.downs = each((n, c) => a.down(n, c));
    this.regions = REGIONS.map((r, i) => a.across(r, '#fffdf6', shade(REGION_COLORS[i])));
    const tex = new THREE.CanvasTexture(a.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    this.mat.map = tex;
    this.mat.needsUpdate = true;
    this.ready = true;
    this.face(this.quarter, true);
  }
  /** 카메라 방위에 맞춰 네 방향 중 하나로 */
  update(az: number): void {
    // 경계에서 깜빡이지 않도록 60도 넘게 돌아야 바꾼다
    let d = az - (this.quarter * Math.PI) / 2;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > Math.PI / 3) this.face(((Math.round(az / (Math.PI / 2)) % 4) + 4) % 4);
  }
  private face(q: number, force = false): void {
    if (!this.ready || (q === this.quarter && !force)) { if (!this.ready) this.quarter = q; return; }
    this.quarter = q;
    let m = this.sets.get(q);
    if (!m) {
      m = new THREE.Mesh(this.build(q), this.mat);
      m.renderOrder = 1;
      this.sets.set(q, m);
      this.group.add(m);
    }
    for (const [k, x] of this.sets) x.visible = k === q;
  }

  private build(q: number): THREE.BufferGeometry {
    const a = (q * Math.PI) / 2;
    // 화면의 오른쪽(r)과 아래쪽(d)이 보드에서 어느 방향인가
    const r = { x: Math.round(Math.cos(a)), z: Math.round(-Math.sin(a)) };
    const d = { x: Math.round(Math.sin(a)), z: Math.round(Math.cos(a)) };
    const pos: number[] = [];
    const uv: number[] = [];
    const quad = (c: Cell, x: number, y: number, z: number, w: number, h: number): void => {
      const p = (i: number, j: number): number[] => [x + (r.x * i * w + d.x * j * h) / 2, y, z + (r.z * i * w + d.z * j * h) / 2];
      const A = p(-1, -1), B = p(-1, 1), C = p(1, 1), D = p(1, -1);
      pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      uv.push(c.u0, c.v0, c.u0, c.v1, c.u1, c.v1, c.u0, c.v0, c.u1, c.v1, c.u1, c.v0);
    };
    for (let t = 0; t < SIZE; t++) {
      const p = PLACES[t];
      const o = p.corner ? { x: 0, z: Math.sign(p.z) } : p.vertical ? { x: Math.sign(p.x), z: 0 } : { x: 0, z: Math.sign(p.z) };
      const side = Math.abs(o.x * r.x + o.z * r.z) > 0.5;
      const flat = side || p.corner;
      const c = flat ? this.flats[t] : this.downs[t];
      const small = BOARD[t].kind === 'city' ? 1 : 0.86;
      const frame = o.x ? (o.x > 0 ? FRAME.e : FRAME.w) : o.z > 0 ? FRAME.s : FRAME.n;
      // 건물 뒤에 놓이는 쪽은 건물 높이만큼 더 띄운다
      const far = o.x * d.x + o.z * d.z < -0.5;
      const gap = p.corner ? 0.1 : far ? Math.max(0.12, frame - 2.1) : side ? 0.42 : 0.12;
      const room = frame - gap - 0.32;
      // 비스듬히 보면 눌려 보이므로 화면 세로 방향을 조금 늘린다
      let w: number;
      let h: number;
      if (flat) {
        h = 0.56 * small;
        w = (h / 1.12) * (c.w / c.h);
        const max = p.corner ? 2.2 : room;
        if (w > max) { h *= Math.max(0.8, max / w); w = max; }
      } else {
        w = 0.56 * small;
        h = Math.min(room, w * (c.h / c.w) * 1.16);
      }
      // 칸에 붙여 놓는다
      const len = side && !p.corner ? w : h;
      const off = DEPTH / 2 + gap + len / 2;
      quad(c, p.x + o.x * off, 0.012, p.z + o.z * off, w, h);
    }
    REGION_TILES.forEach((tiles, i) => {
      const a0 = PLACES[tiles[0]];
      const b0 = PLACES[tiles[2]];
      const c = this.regions[i];
      const h = 0.62;
      const w = (h / 1.1) * (c.w / c.h);
      const x = (a0.x + b0.x) / 2;
      const z = (a0.z + b0.z) / 2;
      const along = Math.abs((a0.vertical ? r.x : r.z)) > 0.5; // 글자가 안쪽으로 뻗는가
      const len = along ? w : h;
      // 보는 사람 쪽 변은 앞의 건물에 가리지 않게 더 안쪽으로
      const near = a0.vertical ? Math.sign(x) * d.x > 0.5 : Math.sign(z) * d.z > 0.5;
      const gap = near ? 0.95 : 0.3;
      const inX = a0.vertical ? Math.sign(x) * (IN_W / 2 - gap - len / 2) : x;
      // 옆변 끝 지역은 윗변·아랫변 이름과 겹치지 않게 가운데로 조금 당긴다
      const inZ = a0.vertical ? Math.sign(z) * Math.min(Math.abs(z), IN_H / 2 - 2.4) : Math.sign(z) * (IN_H / 2 - gap - len / 2);
      quad(c, inX, 0.02, inZ, w, h);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }
}

/** 흰 글자가 읽히도록 지역색을 어둡게 */
function shade(hex: string): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return `#${c.setHSL(hsl.h, Math.min(0.6, hsl.s * 1.1), 0.12).getHexString()}`;
}
