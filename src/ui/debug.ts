import type { Stage } from '../view/stage';
import { h } from './dom';

/** ?debug: FPS, 드로우콜, 삼각형 수 */
export function showDebug(stage: Stage): void {
  const box = h('pre', { class: 'debug' });
  document.body.append(box);
  setInterval(() => {
    const i = stage.renderer.info;
    box.textContent = `FPS ${stage.fps.toFixed(0)}\n드로우콜 ${i.render.calls}\n삼각형 ${i.render.triangles.toLocaleString()}\n품질 ${stage.quality}\n지오메트리 ${i.memory.geometries} 텍스처 ${i.memory.textures}`;
  }, 500);
}
