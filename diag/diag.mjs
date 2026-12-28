import { chromium } from '@playwright/test';
import os from 'node:os';
console.log('cpu', os.cpus().length, os.cpus()[0].model, 'mem', Math.round(os.totalmem() / 1e9), 'GB');
const gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const Q = 'q=low&debug&draw=2';
const cases = [
  ['인자 없음 1', {}, {}, Q],
  ['인자 셋', { args: gl }, {}, Q],
  ['인자 없음 2', {}, {}, Q],
  ['angle만', { args: [gl[0]] }, {}, Q],
  ['unsafe만', { args: [gl[1]] }, {}, Q],
  ['blocklist만', { args: [gl[2]] }, {}, Q],
  ['인자 없음, 전체 그리기', {}, {}, 'q=low&debug'],
];
for (const [n, l, c, q] of cases) {
  const b = await chromium.launch(l);
  const p = await b.newPage(c);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
  const t = Date.now(); const T = () => Date.now() - t;
  await p.goto('http://localhost:4173/?' + q, { timeout: 120000 }); const load = T();
  await p.getByRole('button', { name: /^한 기기에서 하기/ }).waitFor({ timeout: 120000 }); const btn = T();
  await p.waitForTimeout(3000); const idle = T();
  const { profile } = await cdp.send('Profiler.stop');
  const dt = profile.timeDeltas; const self = new Map(); const byId = new Map(profile.nodes.map((x) => [x.id, x]));
  profile.samples.forEach((id, i) => { const f = byId.get(id).callFrame; const k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().slice(0, 24)}:${f.lineNumber}:${f.columnNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i] / 1000); });
  await p.reload({ timeout: 120000 }); const rel = T() - idle;
  await p.getByRole('button', { name: /^한 기기에서 하기/ }).waitFor({ timeout: 120000 }); const rel2 = T() - idle;
  const info = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g?.getExtension('WEBGL_debug_renderer_info'); return g?.getParameter(e.UNMASKED_RENDERER_WEBGL); });
  const c0 = Date.now(); await b.close();
  console.log(`\n== ${n} | load ${load} 버튼 ${btn} (3초 대기 뒤 ${idle}) | 새로고침 ${rel} 버튼 ${rel2} | 닫기 ${Date.now() - c0}\n${info}`);
  if (0) for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 9)) console.log('  ', v.toFixed(0).padStart(6), 'ms', k);
}
