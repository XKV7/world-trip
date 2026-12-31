/** 보드 좌표. x 오른쪽, z 화면 아래쪽. 트레이는 51×24, 칸은 바깥으로 1.5 깊이 */
import { FUND, JAIL, SIZE, SPACE } from '../data/board';

export const IN_W = JAIL - 1;
export const IN_H = FUND - JAIL - 1;
export const DEPTH = 1.5;
export const OUT_W = IN_W + DEPTH * 2;
export const OUT_H = IN_H + DEPTH * 2;
/** 도시 이름이 인쇄되는 바깥 테두리 폭. 북쪽은 건물 뒤로 이름이 숨지 않게 더 넓다 */
export const FRAME = { n: 3.2, s: 2.7, e: 2.6, w: 2.6 } as const;
export const BOARD_BOX = {
  x0: -OUT_W / 2 - FRAME.w, x1: OUT_W / 2 + FRAME.e, z0: -OUT_H / 2 - FRAME.n, z1: OUT_H / 2 + FRAME.s,
} as const;
export const TILE_TOP = 0.24;

export interface Place {
  x: number;
  z: number;
  corner: boolean;
  /** 세로변(오른쪽, 왼쪽)이면 true */
  vertical: boolean;
  /** 건물이 놓이는 쪽 */
  bx: number;
  bz: number;
}

const HX = IN_W / 2;
const HZ = IN_H / 2;
/** 지도에 그려진 나침반: 그림 속 자리와 반지름(그림 좌표) */
export const COMPASS = { x: 150, y: 800, r: 82 };
const OX = HX + DEPTH / 2;
const OZ = HZ + DEPTH / 2;

function place(i: number): Place {
  const corner = (x: number, z: number): Place => ({ x, z, corner: true, vertical: false, bx: 0, bz: -1 });
  if (i === 0) return corner(-OX, -OZ);
  if (i === JAIL) return corner(OX, -OZ);
  if (i === FUND) return corner(OX, OZ);
  if (i === SPACE) return corner(-OX, OZ);
  if (i < JAIL) return { x: -HX + i - 0.5, z: -OZ, corner: false, vertical: false, bx: 0, bz: -1 };
  if (i < FUND) return { x: OX, z: -HZ + (i - JAIL) - 0.5, corner: false, vertical: true, bx: 1, bz: 0 };
  if (i < SPACE) return { x: HX - (i - FUND) + 0.5, z: OZ, corner: false, vertical: false, bx: 0, bz: -1 };
  return { x: -OX, z: HZ - (i - SPACE) + 0.5, corner: false, vertical: true, bx: -1, bz: 0 };
}

export const PLACES: readonly Place[] = Array.from({ length: SIZE }, (_, i) => place(i));

/** 말이 서는 자리. 같은 칸에 여럿이면 조금씩 비켜 선다. */
export function standAt(tile: number, slot: number, of: number): { x: number; z: number } {
  const p = PLACES[tile];
  let x = p.x - p.bx * 0.36;
  let z = p.z - p.bz * 0.36;
  if (of > 3) {
    // 넷부터는 두 줄로 선다
    const o = (Math.floor(slot / 2) - (Math.ceil(of / 2) - 1) / 2) * (p.corner ? 0.46 : 0.33);
    const q = (slot % 2 ? 0.5 : -0.5) * (p.corner ? 0.56 : 0.46);
    if (p.vertical) { z += o; x += q; } else { x += o; z += q; }
  } else if (of > 1) {
    const o = (slot - (of - 1) / 2) * Math.min(0.42, 0.9 / of);
    if (p.vertical) { z += o; x += (slot % 2 ? 0.14 : -0.14); } else { x += o; z += (slot % 2 ? 0.14 : -0.14); }
  }
  return { x, z };
}

/** 말이 바라볼 방향(Y 회전). 앞으로 가는 방향 */
export function heading(tile: number): number {
  if (tile < JAIL) return Math.PI / 2;
  if (tile < FUND) return 0;
  if (tile < SPACE) return -Math.PI / 2;
  return Math.PI;
}
