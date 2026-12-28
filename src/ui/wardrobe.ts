/** 캐릭터 꾸미기. 손가락이나 마우스로 돌려 보면서 고르고, 번호만 저장한다. */
import * as THREE from 'three';
import { BODY_COLORS, CHARACTERS, HATS, type Look, PROPS, randomLook, TRAILS } from '../data/looks';
import { type Anim, Avatar } from '../view/avatar';
import type { Stage } from '../view/stage';
import { seatDisc } from '../view/token';
import { btn, h } from './dom';

const MOVES: readonly (readonly [Anim, string])[] = [['idle', '대기'], ['walk', '걷기'], ['joy', '기쁨'], ['sad', '슬픔'], ['throw', '던지기'], ['jail', '갇힘'], ['broke', '파산']];

export function wardrobe(root: HTMLElement, stage: Stage, seat: number, name: string, start: Look, done: (l: Look | null) => void): void {
  let look = [...start] as [number, number, number, number, number];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9c793');
  const sun = new THREE.DirectionalLight('#fff3dc', 2.4);
  sun.position.set(1.6, 3, 2.6);
  sun.castShadow = stage.quality !== 'low';
  Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -1.2, near: 0.5, far: 8 });
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new THREE.HemisphereLight('#eef8ff', '#e2b77d', 1.5));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#dcb47c', roughness: 0.9 }));
  floor.receiveShadow = true;
  scene.add(floor);
  const turn = new THREE.Group();
  const av = new Avatar(stage.vertexMat, look);
  av.root.position.y = 0.07;
  turn.add(seatDisc(seat, stage.vertexMat), av.root);
  scene.add(turn);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  let yaw = 0.25;
  let idle = 0;
  stage.showScene({
    scene, cam,
    onDrag: (dx) => { yaw += dx * 0.011; idle = 0; },
    onFrame: (dt, w, hh) => {
      idle += dt;
      if (idle > 3 && !stage.rig.reduced) yaw += dt * 0.5;
      turn.rotation.y = yaw;
      av.update(dt);
      // 패널이 가리지 않는 쪽 가운데에 세운다
      const phone = w < 700;
      cam.aspect = w / hh;
      cam.setViewOffset(w, hh, phone ? 0 : Math.min(260, w * 0.2), phone ? hh * 0.235 : 0, w, hh);
      const d = phone ? 8.2 : 3.7;
      cam.position.set(0, 0.95, d);
      cam.lookAt(0, 0.56, 0);
    },
  });

  const close = (l: Look | null): void => { stage.showScene(null); av.dispose(); box.remove(); done(l); };
  const wear = (): void => { av.dress(look); };
  const body = h('div', { class: 'wopts' });
  const group = (label: string, i: number, names: readonly string[], swatch?: readonly string[]): HTMLElement =>
    h('fieldset', {}, h('legend', {}, label, ' ', h('b', {}, names[look[i]])),
      h('div', { class: swatch ? 'swatches' : 'chipset' }, names.map((n, k) => btn(swatch ? '' : n, () => {
        look[i] = k;
        wear();
        if (i < 2) av.play('joy'); else if (i === 4) av.play('walk');
        paint();
      }, 'small', { 'aria-pressed': String(look[i] === k), 'aria-label': n, title: n, ...(swatch ? { style: `background:${swatch[k]}` } : {}) }))));
  const paint = (): void => {
    const y = body.scrollTop;
    body.replaceChildren(
      group('캐릭터', 0, CHARACTERS),
      group('몸 색', 1, BODY_COLORS.map((c) => c[0]), BODY_COLORS.map((c) => c[1])),
      group('모자', 2, HATS),
      group('소품', 3, PROPS),
      group('이동 효과', 4, TRAILS));
    body.scrollTop = y;
  };
  paint();
  const box = h('div', { class: 'wardrobe', role: 'dialog', 'aria-label': '캐릭터 꾸미기' },
    h('div', { class: 'moves' }, MOVES.map(([a, t]) => btn(t, () => av.play(a), 'small'))),
    h('div', { class: 'panel' },
      h('header', {}, h('h2', {}, `${name} 꾸미기`), btn('아무거나', () => { look = [...randomLook(Math.random)] as typeof look; wear(); av.play('joy'); paint(); }, 'small')),
      body,
      h('footer', {}, btn('취소', () => close(null), 'ghost'), btn('이 모습으로', () => close(look), 'main'))));
  root.append(box);
}
