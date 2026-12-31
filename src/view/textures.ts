/** 그림 파일 없이 캔버스로 그리는 텍스처 */
import * as THREE from 'three';
import { BOARD } from '../data/board';
import { LAND, MAP_H, MAP_W } from '../data/worldmap';
import { COMPASS } from './layout';
import { SAND, SAND_EDGE, SEA, SEA_DEEP, SEATS } from './palette';

type G = CanvasRenderingContext2D;
export function canvasTexture(w: number, h: number, draw: (g: G) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function worldTexture(size: number): THREE.CanvasTexture {
  const w = size;
  const h = Math.round((size * MAP_H) / MAP_W);
  return canvasTexture(w, h, (g) => {
    const k = w / MAP_W;
    const sea = g.createRadialGradient(w / 2, h / 2, h * 0.1, w / 2, h / 2, w * 0.6);
    sea.addColorStop(0, SEA);
    sea.addColorStop(1, SEA_DEEP);
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    g.scale(k, k);
    // 위선과 경선
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 2;
    for (let x = 0; x <= MAP_W; x += MAP_W / 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, MAP_H); g.stroke(); }
    for (let y = 0; y <= MAP_H; y += MAP_W / 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(MAP_W, y); g.stroke(); }
    const land = new Path2D();
    for (const p of LAND) {
      land.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) land.lineTo(p[i], p[i + 1]);
      land.closePath();
    }
    g.lineJoin = 'round';
    // 얕은 바다 띠
    g.strokeStyle = 'rgba(140,220,214,0.16)';
    g.lineWidth = 30;
    g.stroke(land);
    g.lineWidth = 14;
    g.stroke(land);
    // 두께가 있는 나무 조각처럼 보이는 대륙
    g.save();
    g.translate(0, 6);
    g.fillStyle = '#08363e';
    g.fill(land, 'evenodd');
    g.restore();
    g.save();
    g.translate(0, 3);
    g.fillStyle = SAND_EDGE;
    g.fill(land, 'evenodd');
    g.restore();
    g.fillStyle = SAND;
    g.fill(land, 'evenodd');
    g.save();
    g.clip(land, 'evenodd');
    let seed = 7;
    const r = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,248,224,0.25)' : 'rgba(176,134,70,0.13)';
      g.beginPath();
      g.ellipse(r() * MAP_W, r() * MAP_H, 6 + r() * 34, 3 + r() * 12, r() * 3, 0, 7);
      g.fill();
    }
    g.restore();
    // 점선 항로
    g.setLineDash([10, 12]);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,246,227,0.5)';
    g.lineWidth = 3.5;
    const hop = (x1: number, y1: number, x2: number, y2: number, lift: number): void => {
      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - lift, x2, y2);
      g.stroke();
    };
    hop(1706, 395, 1775, 397, 40);
    hop(1706, 395, 1010, 310, 210);
    hop(1000, 300, 590, 370, 150);
    hop(590, 380, 745, 735, -60);
    hop(1580, 610, 1840, 760, 60);
    hop(1010, 330, 1100, 850, -120);
    g.setLineDash([]);
    // 나침반
    g.translate(COMPASS.x, COMPASS.y);
    g.strokeStyle = 'rgba(255,246,227,0.55)';
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 66, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) {
      const long = i % 2 === 0;
      g.fillStyle = i === 0 ? '#f08a24' : `rgba(255,246,227,${long ? 0.75 : 0.35})`;
      g.beginPath();
      g.moveTo(0, long ? -82 : -52);
      g.lineTo(9, -12);
      g.lineTo(-9, -12);
      g.fill();
      g.rotate(Math.PI / 4);
    }
  });
}

export function woodTexture(): THREE.CanvasTexture {
  const t = canvasTexture(1024, 1024, (g) => {
    let seed = 11;
    const r = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tones = ['#d9a871', '#d3a068', '#dcae7a', '#cf9b63'];
    for (let p = 0; p < 4; p++) {
      const y = p * 256;
      g.fillStyle = tones[p];
      g.fillRect(0, y, 1024, 256);
      for (let i = 0; i < 46; i++) {
        const yy = y + r() * 256;
        g.strokeStyle = `rgba(${r() < 0.5 ? '120,72,32' : '255,226,180'},${0.05 + r() * 0.12})`;
        g.lineWidth = 1 + r() * 4;
        g.beginPath();
        g.moveTo(0, yy);
        for (let x = 0; x <= 1024; x += 64) g.lineTo(x, yy + Math.sin((x / 1024) * Math.PI * 2 + i) * 5);
        g.stroke();
      }
      g.fillStyle = 'rgba(80,44,18,0.45)';
      g.fillRect(0, y, 1024, 3);
      g.fillRect((p * 410 + 200) % 1024, y, 3, 256);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  return t;
}

/** 자리별 무늬 (소유 표시) */
export function seatPattern(seat: number, size = 128): THREE.CanvasTexture {
  return canvasTexture(size, size, (g) => drawPattern(g, seat, size));
}

export function drawPattern(g: G, seat: number, n: number): void {
  const s = SEATS[seat];
  g.fillStyle = s.color;
  g.fillRect(0, 0, n, n);
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.strokeStyle = 'rgba(255,255,255,0.88)';
  if (s.pattern === 'stripe') {
    g.lineWidth = n * 0.11;
    for (let i = -1; i < 4; i++) { g.beginPath(); g.moveTo(i * n * 0.36, n * 1.05); g.lineTo(i * n * 0.36 + n, -n * 0.05); g.stroke(); }
  } else if (s.pattern === 'dot') {
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { g.beginPath(); g.arc(n * (0.2 + x * 0.3), n * (0.2 + y * 0.3), n * 0.085, 0, 7); g.fill(); }
  } else if (s.pattern === 'check') {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) g.fillRect((x * n) / 4, (y * n) / 4, n / 4, n / 4);
  } else if (s.pattern === 'ring') {
    g.lineWidth = n * 0.075;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.beginPath(); g.arc(n * (0.27 + x * 0.46), n * (0.27 + y * 0.46), n * 0.14, 0, 7); g.stroke(); }
  } else if (s.pattern === 'cross') {
    g.lineWidth = n * 0.09;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const cx = n * (0.27 + x * 0.46), cy = n * (0.27 + y * 0.46), r = n * 0.12;
      g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); g.stroke();
    }
  } else {
    g.lineWidth = n * 0.09;
    for (let y = 0; y < 3; y++) {
      g.beginPath();
      for (let x = 0; x <= n; x += 2) g.lineTo(x, n * (0.2 + y * 0.31) + Math.sin((x / n) * Math.PI * 4) * n * 0.065);
      g.stroke();
    }
  }
}

// ───────────── 특수 칸 그림 ─────────────

const path = (g: G, pts: number[], close = true): void => {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  if (close) g.closePath();
};

/** 100×100 좌표에 그린다. ink = 선 색, hi = 채움 색 */
export const ICONS: Readonly<Record<string, (g: G, ink: string, hi: string) => void>> = {
  key: (g, ink) => {
    g.strokeStyle = ink; g.lineWidth = 9;
    g.beginPath(); g.arc(50, 28, 15, 0, 7); g.stroke();
    path(g, [50, 43, 50, 86], false); g.stroke();
    path(g, [50, 66, 66, 66], false); g.stroke();
    path(g, [50, 82, 70, 82], false); g.stroke();
  },
  trap: (g, _ink, hi) => {
    g.fillStyle = hi;
    path(g, [58, 8, 24, 56, 46, 56, 38, 92, 76, 40, 53, 40]); g.fill();
  },
  lab: (g, ink, hi) => {
    g.strokeStyle = ink; g.lineWidth = 7; g.lineJoin = 'round';
    g.fillStyle = hi;
    path(g, [32, 62, 68, 62, 80, 86, 20, 86]); g.fill();
    path(g, [40, 14, 40, 42, 18, 86, 82, 86, 60, 42, 60, 14]); g.stroke();
    path(g, [34, 14, 66, 14], false); g.stroke();
  },
  tax: (g, ink, hi) => {
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 6;
    path(g, [24, 10, 76, 10, 76, 90, 67, 82, 58, 90, 50, 82, 42, 90, 33, 82, 24, 90]); g.fill(); g.stroke();
    for (const y of [30, 46]) { path(g, [36, y, 64, y], false); g.stroke(); }
    path(g, [36, 62, 52, 62], false); g.stroke();
  },
  fee: (g, ink, hi) => {
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath(); g.rect(20, 46, 60, 42); g.fill(); g.stroke();
    path(g, [38, 46, 62, 46], false); g.lineWidth = 11; g.stroke();
    g.lineWidth = 6; g.beginPath(); g.arc(50, 24, 13, 0, 7); g.fillStyle = '#ffd873'; g.fill(); g.stroke();
  },
  fund: (g, ink, hi) => {
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(50, 84); g.bezierCurveTo(4, 52, 18, 14, 50, 36); g.bezierCurveTo(82, 14, 96, 52, 50, 84);
    g.fill(); g.stroke();
  },
  start: (g, ink, hi) => {
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 6; g.lineJoin = 'round';
    path(g, [30, 90, 30, 10], false); g.stroke();
    path(g, [30, 12, 82, 28, 30, 48]); g.fill(); g.stroke();
  },
  jail: (g, ink, hi) => {
    g.fillStyle = hi; g.beginPath(); g.ellipse(50, 80, 38, 12, 0, 0, 7); g.fill();
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 8; g.beginPath(); g.moveTo(52, 78); g.quadraticCurveTo(44, 50, 56, 32); g.stroke();
    g.strokeStyle = ink; g.lineWidth = 9; g.lineCap = 'round';
    for (const [x, y, cx, cy] of [[24, 40, 36, 20], [88, 42, 78, 20], [40, 14, 46, 18], [80, 14, 70, 16]]) {
      g.beginPath(); g.moveTo(56, 32); g.quadraticCurveTo(cx, cy, x, y); g.stroke();
    }
  },
  space: (g, _ink, hi) => {
    g.fillStyle = '#fff6e3';
    g.beginPath(); g.moveTo(50, 6); g.bezierCurveTo(72, 26, 70, 56, 64, 72); g.lineTo(36, 72); g.bezierCurveTo(30, 56, 28, 26, 50, 6); g.fill();
    g.fillStyle = hi;
    path(g, [36, 52, 20, 78, 37, 72]); g.fill();
    path(g, [64, 52, 80, 78, 63, 72]); g.fill();
    path(g, [42, 76, 58, 76, 50, 96]); g.fill();
    g.fillStyle = '#26435f'; g.beginPath(); g.arc(50, 38, 9, 0, 7); g.fill();
  },
  train: (g, ink, hi) => {
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(8, 72); g.lineTo(8, 34); g.lineTo(56, 34); g.quadraticCurveTo(90, 40, 94, 72); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = ink; g.fillRect(18, 44, 14, 12); g.fillRect(40, 44, 14, 12);
    path(g, [4, 86, 96, 86], false); g.stroke();
  },
  ship: (g, ink, hi) => {
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 6; g.lineJoin = 'round';
    path(g, [6, 58, 94, 58, 80, 86, 20, 86]); g.fill(); g.stroke();
    g.fillStyle = '#fff6e3'; g.beginPath(); g.rect(26, 38, 44, 20); g.fill(); g.stroke();
    g.beginPath(); g.rect(50, 18, 12, 20); g.fill(); g.stroke();
  },
  plane: (g, ink, hi) => {
    g.save(); g.translate(50, 50); g.rotate(0.7); g.translate(-50, -50);
    g.fillStyle = hi; g.strokeStyle = ink; g.lineWidth = 5; g.lineJoin = 'round';
    path(g, [50, 4, 57, 20, 57, 40, 94, 62, 94, 70, 57, 60, 56, 80, 68, 90, 68, 95, 50, 90, 32, 95, 32, 90, 44, 80, 43, 60, 6, 70, 6, 62, 43, 40, 43, 20]);
    g.fill(); g.stroke(); g.restore();
  },
  shuttle: (g, ink, hi) => {
    g.fillStyle = '#fff6e3'; g.strokeStyle = ink; g.lineWidth = 5; g.lineJoin = 'round';
    path(g, [50, 6, 60, 26, 62, 56, 88, 80, 62, 80, 58, 90, 42, 90, 38, 80, 12, 80, 38, 56, 40, 26]); g.fill(); g.stroke();
    g.fillStyle = hi; path(g, [44, 28, 56, 28, 57, 38, 43, 38]); g.fill();
  },
};

export const iconOf = (tile: number): string => {
  const t = BOARD[tile];
  if (t.kind !== 'transport') return t.kind;
  return { 고속열차: 'train', 크루즈: 'ship', 여객기: 'plane', 우주왕복선: 'shuttle' }[t.name] ?? 'train';
};

export const ICON_NAMES = Object.keys(ICONS);
/** 4×4 아이콘 모음 */
export function iconAtlas(): THREE.CanvasTexture {
  return canvasTexture(1024, 1024, (g) => {
    ICON_NAMES.forEach((n, i) => {
      g.save();
      g.translate((i % 4) * 256 + 18, Math.floor(i / 4) * 256 + 18);
      g.scale(2.2, 2.2);
      const dark = n === 'trap' || n === 'space';
      ICONS[n](g, dark ? '#fff6e3' : '#0e3b43', dark ? '#ffb347' : n === 'fund' ? '#e2574c' : '#f08a24');
      g.restore();
    });
  });
}
/** HUD에서 쓰는 아이콘 이미지 주소 */
const urls = new Map<string, string>();
export function iconUrl(name: string, ink = '#0e3b43', hi = '#f08a24'): string {
  const k = name + ink + hi;
  let u = urls.get(k);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    g.scale(0.96, 0.96);
    ICONS[name](g, ink, hi);
    u = c.toDataURL();
    urls.set(k, u);
  }
  return u;
}
