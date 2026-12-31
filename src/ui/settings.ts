import type { Quality } from '../view/stage';

export interface Settings {
  sfx: boolean;
  bgm: boolean;
  speed: 1 | 2 | 4;
  autoCam: boolean;
  /** auto면 느릴 때 스스로 내린다 */
  quality: 'auto' | Quality;
  reduced: boolean;
  name: string;
  look: number[] | null;
}
const KEY = 'world-trip.settings.v1';
const base: Settings = {
  sfx: true, bgm: true, speed: 1, autoCam: true, quality: 'auto',
  reduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  name: '', look: null,
};
function load(): Settings {
  try {
    const s = { ...base, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
    // 검사용 배속(?speed=)이 남았거나 값이 깨졌으면 1배로
    if (![1, 2, 4].includes(s.speed)) s.speed = 1;
    return s;
  } catch { return { ...base }; }
}
export const settings: Settings = load();
export function saveSettings(p: Partial<Settings>): void {
  Object.assign(settings, p);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* 저장소를 못 쓰는 환경 */ }
}

/** 기기를 보고 첫 품질을 고른다. 실제 속도는 Stage가 재면서 내린다. */
export function guessQuality(): Quality {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* 정보 없음 */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu) || cores <= 2) return 'low';
  if (mobile || cores <= 4 || /intel/i.test(gpu)) return 'mid';
  return 'high';
}
