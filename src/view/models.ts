/**
 * 건물, 랜드마크, 장치, 주사위 모델. 나중에 GLB로 바꾸려면 이 파일의 함수가 돌려주는 지오메트리만 교체하면 된다.
 * 캐릭터는 characters.ts에 있다. 모두 바닥이 y=0, 칸 폭 1에 맞춘 크기다.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { kit, type Kit } from './kit';

const WHITE = '#fffaf0';
const GLASS = '#5e8fa3';
const TREE = '#5c9a55';

function windows(k: Kit, w: number, d: number, y0: number, floors: number, gap: number, cols: number, color = GLASS): Kit {
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * (w / cols);
      k.box(w / cols * 0.55, gap * 0.5, 0.02, color, { x, y: y0 + f * gap, z: d / 2 });
      k.box(w / cols * 0.55, gap * 0.5, 0.02, color, { x, y: y0 + f * gap, z: -d / 2 });
    }
    k.box(0.02, gap * 0.5, d * 0.55, color, { x: w / 2, y: y0 + f * gap });
    k.box(0.02, gap * 0.5, d * 0.55, color, { x: -w / 2, y: y0 + f * gap });
  }
  return k;
}

/** 0단계: 주인은 있지만 건물이 없는 빈 터 (말뚝, 줄, 공사 팻말) */
export function emptyLot(): THREE.BufferGeometry {
  const k = kit().box(0.6, 0.025, 0.46, '#c79a63');
  for (const x of [-0.31, 0.31]) for (const z of [-0.23, 0.23]) k.cyl(0.02, 0.024, 0.17, '#fffaf0', { x, z }, 6);
  for (const z of [-0.23, 0.23]) k.box(0.62, 0.014, 0.014, '#e2694a', { y: 0.12, z });
  for (const x of [-0.31, 0.31]) k.box(0.014, 0.014, 0.46, '#e2694a', { y: 0.12, x });
  return k.box(0.03, 0.2, 0.03, '#8a5a2b').box(0.28, 0.13, 0.03, '#fffaf0', { y: 0.16, rx: -0.2 }).box(0.2, 0.025, 0.034, '#e2694a', { y: 0.21, rx: -0.2 }).build();
}

/** 1단계 별장 */
export function villa(): THREE.BufferGeometry {
  return kit()
    .box(0.42, 0.22, 0.36, WHITE, { x: -0.06 })
    .roof(0.52, 0.2, 0.44, '#d9603f', { x: -0.06, y: 0.22 })
    .box(0.07, 0.16, 0.07, '#b5492e', { x: 0.06, y: 0.28, z: -0.08 })
    .box(0.09, 0.14, 0.02, '#8a5a2b', { x: -0.06, z: 0.18 })
    .box(0.07, 0.07, 0.02, GLASS, { x: -0.19, y: 0.09, z: 0.18 })
    .cyl(0.025, 0.03, 0.1, '#8a5a2b', { x: 0.29, z: 0.06 }, 6)
    .cone(0.12, 0.26, TREE, { x: 0.29, y: 0.08, z: 0.06 }, 7)
    .build();
}
/** 2단계 빌딩 */
export function block(): THREE.BufferGeometry {
  const k = kit().box(0.56, 0.62, 0.42, '#f3c46b').box(0.6, 0.05, 0.46, '#c98a2f', { y: 0.62 }).box(0.62, 0.05, 0.48, '#c98a2f');
  windows(k, 0.56, 0.42, 0.14, 3, 0.16, 3, '#4f7f95');
  return k.box(0.18, 0.09, 0.16, '#d9d2c3', { x: 0.12, y: 0.67 }).cyl(0.06, 0.06, 0.1, '#a9563c', { x: -0.14, y: 0.67 }, 8).build();
}
/** 3단계 호텔 */
export function hotel(): THREE.BufferGeometry {
  const k = kit().box(0.72, 0.36, 0.5, '#e9785c').box(0.44, 0.95, 0.36, '#f08a6c').box(0.78, 0.05, 0.56, WHITE, { y: 0.34 }).box(0.5, 0.05, 0.42, WHITE, { y: 0.95 });
  windows(k, 0.44, 0.36, 0.44, 4, 0.13, 3, '#ffe7a8');
  windows(k, 0.72, 0.5, 0.12, 1, 0.2, 5, '#ffe7a8');
  return k
    .box(0.26, 0.04, 0.16, '#ffd25e', { y: 0.17, z: 0.3 })
    .box(0.05, 0.3, 0.05, WHITE, { y: 1.0 })
    .ball(0.075, '#ffd25e', { y: 1.33 }, 10)
    .build();
}

const palm = (k: Kit, x: number, z: number, h = 0.4): Kit => {
  k.cyl(0.02, 0.035, h, '#9a6b3c', { x, z, rz: 0.12 }, 6);
  for (let i = 0; i < 6; i++) k.box(0.05, 0.015, 0.2, '#4f9d5c', { x: x - 0.05 + Math.sin(i) * 0.09, y: h - 0.02, z: z + Math.cos(i) * 0.09, ry: i, rx: 0.35 });
  return k;
};

/** 지역별 랜드마크 24종. REGIONS 순서와 같다. */
export const LANDMARKS: readonly (() => THREE.BufferGeometry)[] = [
  // 동남아 항구: 붉은 돛 범선
  () => {
    const k = kit().cyl(0.44, 0.46, 0.05, '#2f8a93')
      .slab([[-0.4, 0.2], [-0.28, 0], [0.28, 0], [0.42, 0.24], [0.3, 0.16], [-0.3, 0.16]], 0.24, '#8a5230', { y: 0.05 });
    for (const [x, h] of [[-0.18, 0.72], [0.1, 0.95]]) {
      k.cyl(0.015, 0.02, h, '#5b3a22', { x, y: 0.15 }, 6)
        .slab([[-0.16, 0], [0.16, 0.06], [0.12, h * 0.72], [-0.05, h * 0.8]], 0.03, '#d6452f', { x: x + 0.03, y: 0.28 });
      for (let i = 1; i < 4; i++) k.box(0.27, 0.014, 0.04, '#f6d9a0', { x: x + 0.03, y: 0.28 + i * h * 0.17, rz: 0.1 });
    }
    return k.build();
  },
  // 메콩강: 황금 불탑과 강배
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#7a9a5a').box(0.62, 0.1, 0.52, WHITE, { y: 0.05, z: -0.06 }).box(0.5, 0.1, 0.42, '#f0dfae', { y: 0.15, z: -0.06 })
      .lathe([[0, 0.8], [0.02, 0.56], [0.05, 0.42], [0.12, 0.3], [0.17, 0.12], [0.2, 0]], '#e3b23c', { y: 0.25, z: -0.06 });
    for (const x of [-0.22, 0.22]) for (const z of [-0.24, 0.12]) k.lathe([[0, 0.3], [0.03, 0.16], [0.06, 0.06], [0.07, 0]], '#e3b23c', { x, z, y: 0.25 }, 8);
    return k.slab([[-0.3, 0.09], [-0.2, 0], [0.2, 0], [0.3, 0.09]], 0.1, '#8a5230', { y: 0.05, z: 0.35 }).box(0.2, 0.07, 0.09, '#d6452f', { y: 0.12, z: 0.35 }).build();
  },
  // 남아시아: 흰 돔과 네 첨탑
  () => {
    const k = kit().box(0.9, 0.08, 0.7, '#e9dfcb').box(0.46, 0.34, 0.42, WHITE, { y: 0.08 }).box(0.16, 0.24, 0.02, '#9fb3b0', { y: 0.08, z: 0.21 })
      .cyl(0.15, 0.17, 0.08, WHITE, { y: 0.42 }).lathe([[0, 0.42], [0.05, 0.35], [0.17, 0.2], [0.2, 0.1], [0.16, 0]], WHITE, { y: 0.49 })
      .cone(0.02, 0.14, '#e0b84c', { y: 0.88 }, 6);
    for (const x of [-0.38, 0.38]) for (const z of [-0.28, 0.28]) k.cyl(0.03, 0.045, 0.66, WHITE, { x, z, y: 0.08 }, 8).dome(0.05, '#e9dfcb', { x, z, y: 0.74 }, 8);
    for (const x of [-0.17, 0.17]) k.dome(0.075, WHITE, { x, y: 0.42, z: 0.1 }, 10);
    return k.build();
  },
  // 동아프리카: 눈 덮인 산과 아카시아
  () => {
    const k = kit().cyl(0.46, 0.48, 0.05, '#c7a94f').cyl(0.12, 0.42, 0.72, '#7d8a6a', { y: 0.05, z: -0.05 }, 9).cyl(0.1, 0.18, 0.18, WHITE, { y: 0.62, z: -0.05 }, 9);
    for (const [x, z] of [[-0.3, 0.28], [0.32, 0.22]]) k.cyl(0.018, 0.026, 0.24, '#7a4f2a', { x, z, y: 0.05 }, 6).cyl(0.17, 0.11, 0.06, '#5f8f45', { x, z, y: 0.27 }, 9);
    return k.build();
  },
  // 서남아프리카: 테이블 산과 등대
  () => {
    const k = kit().cyl(0.46, 0.48, 0.05, '#4f9aa0').box(0.72, 0.4, 0.3, '#8f7f62', { y: 0.05, z: -0.14 }).box(0.66, 0.05, 0.26, '#7ba05b', { y: 0.45, z: -0.14 })
      .cyl(0.07, 0.1, 0.55, WHITE, { x: 0.2, z: 0.2, y: 0.05 }, 10);
    for (const y of [0.15, 0.35]) k.cyl(0.087, 0.093, 0.08, '#d9402f', { x: 0.2, z: 0.2, y }, 10);
    return k.cyl(0.06, 0.06, 0.09, '#ffe28a', { x: 0.2, z: 0.2, y: 0.6 }, 8).cone(0.09, 0.09, '#d9402f', { x: 0.2, z: 0.2, y: 0.69 }, 8).build();
  },
  // 실크로드: 푸른 타일 문
  () => kit().box(0.84, 0.06, 0.5, '#d9c08a').box(0.46, 0.7, 0.2, '#d9b36c', { y: 0.06 }).box(0.38, 0.6, 0.02, '#2d7fa6', { y: 0.08, z: 0.1 })
    .slab([[-0.12, 0], [0.12, 0], [0.12, 0.3], [0, 0.44], [-0.12, 0.3]], 0.03, '#123f55', { y: 0.06, z: 0.115 })
    .cyl(0.07, 0.08, 0.6, '#d9b36c', { x: -0.33, y: 0.06 }).cyl(0.07, 0.08, 0.6, '#d9b36c', { x: 0.33, y: 0.06 })
    .dome(0.11, '#35a3b8', { x: -0.33, y: 0.66 }).dome(0.11, '#35a3b8', { x: 0.33, y: 0.66 })
    .lathe([[0, 0.34], [0.08, 0.26], [0.17, 0.12], [0.15, 0]], '#35a3b8', { y: 0.7, z: -0.1 }).build(),
  // 북아프리카: 피라미드와 야자
  () => {
    const k = kit().cyl(0.47, 0.48, 0.04, '#ead09a').cone(0.42, 0.6, '#dcb468', { y: 0.04, ry: Math.PI / 4, x: -0.06, z: -0.06 }, 4)
      .cone(0.1, 0.145, '#f7e2ad', { y: 0.5, ry: Math.PI / 4, x: -0.06, z: -0.06 }, 4).cone(0.2, 0.28, '#cfa557', { x: 0.28, z: 0.16, y: 0.04, ry: Math.PI / 4 }, 4);
    return palm(k, -0.3, 0.28, 0.34).build();
  },
  // 안데스: 구름 위 계단 유적
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#7fae5e').cone(0.22, 0.86, '#6f8a56', { x: -0.16, z: -0.2, y: 0.05 }, 7).cone(0.17, 0.6, '#7f9a62', { x: 0.18, z: -0.24, y: 0.05 }, 7)
      .cone(0.08, 0.22, WHITE, { x: -0.16, z: -0.2, y: 0.71 }, 7);
    for (let i = 0; i < 4; i++) k.box(0.76 - i * 0.12, 0.08, 0.44 - i * 0.1, i % 2 ? '#b9ad94' : '#8fbb6a', { y: 0.05 + i * 0.08, z: 0.16 - i * 0.05 });
    for (const x of [-0.12, 0.08]) k.box(0.13, 0.1, 0.09, '#cfc3a8', { x, y: 0.37, z: 0.02 }).roof(0.16, 0.08, 0.1, '#a5815f', { x, y: 0.47, z: 0.02 });
    return k.round(0.15, 0.13, 0.08, 0.03, WHITE, { x: 0.3, y: 0.18, z: 0.3 }).box(0.05, 0.14, 0.05, WHITE, { x: 0.36, y: 0.26, z: 0.3 }).build();
  },
  // 중미 카리브: 계단 피라미드
  () => {
    const k = kit().cyl(0.47, 0.48, 0.04, '#7fb56a');
    for (let i = 0; i < 5; i++) k.box(0.72 - i * 0.12, 0.11, 0.6 - i * 0.1, i % 2 ? '#cdbb97' : '#dccba8', { y: 0.04 + i * 0.11 });
    k.box(0.2, 0.14, 0.16, '#b6a27c', { y: 0.59 }).box(0.26, 0.04, 0.2, '#dccba8', { y: 0.73 }).box(0.14, 0.62, 0.05, '#efe2c4', { z: 0.24, rx: -0.42, y: 0.03 });
    return palm(k, 0.4, 0.3, 0.42).build();
  },
  // 남아메리카: 바닷가 봉우리와 케이블카
  () => palm(kit().cyl(0.47, 0.48, 0.04, '#3f97a3')
    .lathe([[0, 0.78], [0.12, 0.72], [0.2, 0.5], [0.26, 0.2], [0.34, 0]], '#7f8f63', { x: -0.14, y: 0.04, z: -0.08 }, 9)
    .lathe([[0, 0.34], [0.1, 0.3], [0.17, 0]], '#8fa06e', { x: 0.28, y: 0.04, z: -0.04 }, 9)
    .box(0.52, 0.012, 0.012, '#333', { x: 0.08, y: 0.6, z: -0.05, rz: -0.82 }).round(0.13, 0.1, 0.09, 0.03, '#f08a24', { x: 0.1, y: 0.47, z: -0.05 })
    .box(0.09, 0.07, 0.09, WHITE, { x: -0.14, y: 0.8, z: -0.08 }), 0.05, 0.3, 0.3).build(),
  // 발칸반도: 둥근 지붕 성당
  () => {
    const k = kit().box(0.84, 0.06, 0.66, '#c9c2b0').box(0.66, 0.32, 0.4, '#efe3cb', { y: 0.06 }).box(0.36, 0.42, 0.52, '#f6ecd6', { y: 0.06 })
      .cyl(0.17, 0.17, 0.14, '#efe3cb', { y: 0.48 }).dome(0.2, '#3f9c86', { y: 0.62 }).cyl(0.012, 0.012, 0.14, '#ffd25e', { y: 0.8 }, 6).ball(0.03, '#ffd25e', { y: 0.95 }, 8);
    for (const x of [-0.25, 0.25]) k.cyl(0.085, 0.085, 0.1, '#efe3cb', { x, y: 0.38 }, 10).dome(0.105, '#e0b84c', { x, y: 0.48 }, 10);
    return k.slab([[-0.08, 0], [0.08, 0], [0.08, 0.16], [0, 0.24], [-0.08, 0.16]], 0.02, '#8a4a3a', { y: 0.06, z: 0.27 }).build();
  },
  // 동유럽: 첨탑 성
  () => {
    const k = kit().box(0.8, 0.08, 0.56, '#b7ab99').box(0.5, 0.34, 0.32, '#e8d9bd', { y: 0.08 }).roof(0.36, 0.2, 0.54, '#a8472f', { y: 0.42, ry: Math.PI / 2 });
    for (const [x, z, h] of [[-0.3, 0.16, 0.62], [0.3, 0.16, 0.62], [0, -0.12, 0.85]]) {
      k.cyl(0.085, 0.09, h, '#efe3cb', { x, z, y: 0.08 }, 8).cone(0.12, 0.3, '#3f6f7a', { x, z, y: 0.08 + h }, 8).ball(0.02, '#ffd25e', { x, z, y: 0.4 + h }, 6);
    }
    return k.box(0.13, 0.2, 0.02, '#6b4427', { y: 0.08, z: 0.165 }).build();
  },
  // 남유럽: 열주 신전
  () => {
    const k = kit().box(0.9, 0.06, 0.62, '#dcd3bf').box(0.82, 0.06, 0.54, '#e8e0cd', { y: 0.06 });
    for (let i = 0; i < 6; i++) for (const z of [-0.2, 0.2]) k.cyl(0.035, 0.042, 0.42, WHITE, { x: -0.34 + i * 0.136, z, y: 0.12 }, 8);
    return k.box(0.3, 0.38, 0.22, '#e8d9b0', { y: 0.12 }).box(0.84, 0.07, 0.54, WHITE, { y: 0.54 }).roof(0.54, 0.17, 0.86, '#d08a5a', { y: 0.61, ry: Math.PI / 2 }).build();
  },
  // 인도양 섬: 물 위의 초가 방갈로
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#45b9c4').cyl(0.22, 0.27, 0.05, '#f2e0ae', { x: -0.2, z: -0.16, y: 0.05 });
    for (const [x, z] of [[0.22, -0.14], [0.02, 0.24]]) {
      for (const a of [-0.09, 0.09]) for (const b of [-0.09, 0.09]) k.cyl(0.014, 0.014, 0.16, '#7a4f2a', { x: x + a, z: z + b, y: 0.03 }, 5);
      k.box(0.3, 0.03, 0.28, '#b98a56', { x, z, y: 0.18 }).box(0.2, 0.16, 0.18, WHITE, { x, z, y: 0.21 }).cone(0.23, 0.24, '#c79a4f', { x, z, y: 0.36 }, 8);
    }
    k.box(0.34, 0.025, 0.06, '#b98a56', { x: 0.02, y: 0.18, z: 0.02, ry: 0.9 });
    return palm(palm(k, -0.24, -0.2, 0.62), -0.12, -0.1, 0.44).build();
  },
  // 중동: 사막의 초고층 탑
  () => {
    const k = kit().cyl(0.46, 0.48, 0.05, '#e5cf9c');
    for (let i = 0; i < 6; i++) k.cyl(0.24 - i * 0.04, 0.26 - i * 0.04, 0.24, i % 2 ? '#a9cfd6' : '#d5e7e6', { y: 0.05 + i * 0.22, ry: i * 0.5 }, 6);
    return palm(k.cone(0.03, 0.36, '#f0f5f2', { y: 1.36 }, 6), 0.36, 0.22, 0.24).build();
  },
  // 동남아 휴양: 세 탑 위의 하늘 정원
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#4db0a8');
    for (const x of [-0.27, 0, 0.27]) windows(k.box(0.15, 0.72, 0.22, '#eadfcb', { x, y: 0.05, rz: x * -0.12 }), 0.01, 0.01, 0, 0, 1, 1).box(0.11, 0.6, 0.02, '#6aa3b5', { x, y: 0.1, z: 0.115 });
    k.slab([[-0.46, 0.05], [-0.38, 0], [0.4, 0], [0.5, 0.09], [-0.46, 0.09]], 0.26, WHITE, { y: 0.77 }).box(0.5, 0.02, 0.12, '#49b6d6', { y: 0.855, x: -0.08 });
    for (const x of [0.24, 0.34]) k.cone(0.05, 0.13, TREE, { x, y: 0.86 }, 6);
    return k.build();
  },
  // 오세아니아: 조개 지붕 공연장
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#3a93ab').box(0.82, 0.08, 0.5, '#c79c74', { y: 0.05 });
    for (const [x, s, z] of [[-0.2, 1, -0.06], [0.02, 0.85, -0.06], [0.2, 0.65, -0.06], [-0.05, 0.6, 0.17], [0.13, 0.48, 0.17]]) {
      k.add(new THREE.SphereGeometry(0.3 * s, 12, 8, 0, Math.PI, 0, Math.PI / 2), WHITE, { x, z, y: 0.13, ry: Math.PI / 2, sx: 0.55, sy: 1.75, rz: 0 }, true);
      k.add(new THREE.CircleGeometry(0.3 * s, 12, 0, Math.PI), '#7fb0bd', { x: x + 0.005, z, y: 0.13, ry: -Math.PI / 2, sx: 0.55, sy: 1.7 });
      k.add(new THREE.CircleGeometry(0.3 * s, 12, 0, Math.PI), '#7fb0bd', { x: x - 0.005, z, y: 0.13, ry: Math.PI / 2, sx: 0.55, sy: 1.7 });
    }
    return k.build();
  },
  // 북미 서부: 바늘 전망탑
  () => {
    const k = kit().cyl(0.44, 0.46, 0.05, '#7ba05b');
    for (let i = 0; i < 3; i++) k.box(0.05, 0.92, 0.05, WHITE, { x: Math.cos(i * 2.09) * 0.11, z: Math.sin(i * 2.09) * 0.11, y: 0.05, rz: Math.cos(i * 2.09) * 0.1, rx: -Math.sin(i * 2.09) * 0.1 });
    return k.cyl(0.03, 0.05, 0.95, '#d8e3e2', { y: 0.05 }, 8).cyl(0.27, 0.12, 0.08, WHITE, { y: 0.92 }, 16).cyl(0.27, 0.27, 0.05, '#e98b36', { y: 1.0 }, 16)
      .cone(0.2, 0.1, WHITE, { y: 1.05 }, 16).cone(0.02, 0.28, '#d8e3e2', { y: 1.13 }, 6).cone(0.12, 0.28, '#3f7a4f', { x: 0.32, z: 0.16, y: 0.05 }, 7).cone(0.1, 0.22, '#3f7a4f', { x: -0.3, z: 0.2, y: 0.05 }, 7).build();
  },
  // 북유럽: 겹지붕 목조 교회
  () => {
    const k = kit().cyl(0.46, 0.48, 0.05, WHITE).box(0.46, 0.26, 0.5, '#7b4a2c', { y: 0.05 }).roof(0.62, 0.24, 0.58, '#4a3527', { y: 0.29 })
      .box(0.28, 0.2, 0.32, '#8a5533', { y: 0.45 }).roof(0.42, 0.24, 0.42, '#4a3527', { y: 0.62 }).box(0.13, 0.16, 0.13, '#8a5533', { y: 0.82 }).cone(0.13, 0.38, '#4a3527', { y: 0.96, ry: Math.PI / 4 }, 4);
    return k.box(0.12, 0.18, 0.02, '#ffd98a', { y: 0.05, z: 0.255 }).cone(0.1, 0.3, '#cfe3e0', { x: 0.36, z: 0.18, y: 0.05 }, 7).cone(0.09, 0.24, '#cfe3e0', { x: -0.35, z: 0.22, y: 0.05 }, 7).build();
  },
  // 알프스: 뾰족 봉우리와 산장
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#7dbb6a').cone(0.36, 0.98, '#8b96a5', { x: -0.06, z: -0.1, y: 0.05, ry: 0.5 }, 5).cone(0.165, 0.45, WHITE, { x: -0.06, z: -0.1, y: 0.6, ry: 0.5 }, 5)
      .cone(0.2, 0.46, '#7a8594', { x: 0.27, z: -0.16, y: 0.05 }, 5).cone(0.09, 0.2, WHITE, { x: 0.27, z: -0.16, y: 0.32 }, 5)
      .box(0.2, 0.12, 0.16, WHITE, { x: 0.16, z: 0.26, y: 0.05 }).box(0.21, 0.07, 0.17, '#9a6234', { x: 0.16, z: 0.26, y: 0.16 }).roof(0.3, 0.13, 0.24, '#7a3f2a', { x: 0.16, z: 0.26, y: 0.23 });
    for (const [x, z] of [[-0.3, 0.24], [-0.16, 0.34], [0.37, 0.14]]) k.cone(0.07, 0.22, '#3f7a4f', { x, z, y: 0.05 }, 7);
    return k.build();
  },
  // 북미 동부: 계단식 마천루
  () => {
    const k = kit().box(0.8, 0.05, 0.6, '#9aa5a3').box(0.52, 0.4, 0.44, '#cfc3ab', { y: 0.05 }).box(0.38, 0.42, 0.34, '#d9ceb7', { y: 0.45 }).box(0.24, 0.3, 0.22, '#e4dac5', { y: 0.87 })
      .box(0.14, 0.12, 0.13, '#d9ceb7', { y: 1.17 }).cone(0.05, 0.36, '#c2d0d2', { y: 1.29 }, 8);
    windows(k, 0.52, 0.44, 0.12, 3, 0.11, 5);
    windows(k, 0.38, 0.34, 0.49, 4, 0.1, 4);
    windows(k, 0.24, 0.22, 0.9, 3, 0.09, 3);
    return k.build();
  },
  // 서유럽: 격자 철탑
  () => {
    const k = kit().box(0.8, 0.05, 0.66, '#8fb06f');
    const iron = '#8a6a4e';
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.box(0.09, 0.42, 0.09, iron, { x: x * 0.25, z: z * 0.22, y: 0.05, rz: x * 0.3, rx: -z * 0.26 })
        .box(0.055, 0.42, 0.055, iron, { x: x * 0.115, z: z * 0.1, y: 0.44, rz: x * 0.16, rx: -z * 0.14 });
    }
    k.box(0.36, 0.045, 0.32, '#a5815f', { y: 0.42 }).box(0.2, 0.04, 0.18, '#a5815f', { y: 0.82 }).cyl(0.02, 0.055, 0.45, iron, { y: 0.84 }, 4).box(0.09, 0.05, 0.09, '#a5815f', { y: 1.24 }).cone(0.015, 0.16, iron, { y: 1.29 }, 5);
    for (const z of [-0.21, 0.21]) k.ring(0.15, 0.018, '#a5815f', { y: 0.24, z }, Math.PI);
    return k.build();
  },
  // 동아시아 항구: 바다를 건너는 현수교
  () => {
    const k = kit().cyl(0.47, 0.48, 0.05, '#2f86a0').box(0.94, 0.04, 0.16, '#5b6770', { y: 0.32 });
    for (const x of [-0.24, 0.24]) {
      for (const z of [-0.085, 0.085]) k.box(0.05, 0.86, 0.035, '#e4edf0', { x, z, y: 0.05 });
      for (const y of [0.5, 0.82]) k.box(0.05, 0.05, 0.2, '#e4edf0', { x, y });
    }
    for (const z of [-0.085, 0.085]) {
      for (const [x, r] of [[-0.12, -0.99], [0.12, 0.99]]) k.box(0.44, 0.016, 0.016, '#f08a24', { x, z, y: 0.69, rz: r });
      for (const [x, r] of [[-0.355, 1.13], [0.355, -1.13]]) k.box(0.55, 0.016, 0.016, '#f08a24', { x, z, y: 0.62, rz: r });
    }
    return k.slab([[-0.2, 0.09], [-0.15, 0], [0.15, 0], [0.2, 0.09]], 0.1, '#c2503a', { y: 0.05, z: 0.3 }).box(0.16, 0.07, 0.08, WHITE, { y: 0.14, z: 0.3 }).cyl(0.02, 0.02, 0.07, '#2c3236', { x: 0.03, y: 0.21, z: 0.3 }, 6).build();
  },
  // 동아시아: 겹처마 탑
  () => {
    const k = kit().box(0.8, 0.06, 0.66, '#c9c2b0').box(0.6, 0.06, 0.5, '#ded8c8', { y: 0.06 });
    for (let i = 0; i < 4; i++) {
      const w = 0.42 - i * 0.07;
      const y = 0.12 + i * 0.25;
      k.box(w, 0.17, w * 0.9, i % 2 ? '#c2503a' : '#b5442f', { y }).cyl(w * 0.55, w * 1.02, 0.1, '#2f5d5a', { y: y + 0.15, ry: Math.PI / 4 }, 4)
        .box(w * 0.3, 0.1, w * 0.92, '#ffe0a0', { y: y + 0.03 });
    }
    return k.cyl(0.015, 0.02, 0.24, '#ffd25e', { y: 1.12 }, 6).ball(0.035, '#ffd25e', { y: 1.34 }, 8).build();
  },
];

export function mineModel(): THREE.BufferGeometry {
  const k = kit().cyl(0.2, 0.24, 0.07, '#39434a').dome(0.17, '#2a3238', { y: 0.06 }).ball(0.05, '#ff4a36', { y: 0.24 }, 10);
  for (let i = 0; i < 8; i++) k.cone(0.03, 0.09, '#8d9aa0', { x: Math.cos(i * 0.785) * 0.17, z: Math.sin(i * 0.785) * 0.17, y: 0.1, rz: -Math.cos(i * 0.785) * 1.2, rx: Math.sin(i * 0.785) * 1.2 }, 5);
  return k.build();
}
export function barricadeModel(): THREE.BufferGeometry {
  const k = kit();
  for (const x of [-0.32, 0.32]) k.box(0.05, 0.42, 0.05, '#5b4632', { x, z: 0.07, rx: -0.2 }).box(0.05, 0.42, 0.05, '#5b4632', { x, z: -0.07, rx: 0.2 });
  for (const y of [0.16, 0.31]) for (let i = 0; i < 6; i++) k.box(0.13, 0.1, 0.05, i % 2 ? '#fffaf0' : '#e2452f', { x: -0.325 + i * 0.13, y });
  return k.ball(0.045, '#ffb020', { x: -0.32, y: 0.46 }, 8).ball(0.045, '#ffb020', { x: 0.32, y: 0.46 }, 8).build();
}

export const flagPole = (): THREE.BufferGeometry => kit().cyl(0.016, 0.02, 0.78, '#7a5a3a', {}, 6).ball(0.032, '#ffd25e', { y: 0.79 }, 8).build();
export const flagCloth = (): THREE.BufferGeometry =>
  kit().slab([[0, 0], [0.34, 0.03], [0.27, 0.12], [0.34, 0.22], [0, 0.24]], 0.025, '#ffffff', { x: 0.012, y: 0.52 }).build();

export const DIE = 1.15;
/** 마주 보는 면의 합이 7 */
export const FACE_DIR: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, -1, 0],
];
export function dieGeometry(): THREE.BufferGeometry {
  const k = kit().add(new RoundedBoxGeometry(DIE, DIE, DIE, 3, 0.17), '#fffaf0', {}, true);
  const a = 0.27;
  const pips: Record<number, number[][]> = {
    1: [[0, 0]], 2: [[-a, -a], [a, a]], 3: [[-a, -a], [0, 0], [a, a]], 4: [[-a, -a], [a, a], [-a, a], [a, -a]],
    5: [[-a, -a], [a, a], [-a, a], [a, -a], [0, 0]], 6: [[-a, -a], [a, a], [-a, a], [a, -a], [-a, 0], [a, 0]],
  };
  const up = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  for (let v = 1; v <= 6; v++) {
    q.setFromUnitVectors(up, new THREE.Vector3(...FACE_DIR[v]));
    for (const [x, y] of pips[v]) {
      const g = new THREE.CircleGeometry(v === 1 ? 0.17 : 0.115, 18).translate(x, y, DIE / 2 + 0.004).applyQuaternion(q);
      k.add(g, v === 1 ? '#e2452f' : '#123b43', {}, true);
    }
  }
  return k.build();
}
