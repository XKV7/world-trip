import { expect, test } from '@playwright/test';
import { BOARD, SIZE } from '../src/data/board';
import { T, aug, mk, own, rig } from '../tests/helpers';
import { step, untilResult, watch } from './play';

test('여섯 자리로 30라운드 한 판을 버튼만 눌러 끝까지 한다', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?q=low&speed=100&debug');
  await page.getByRole('button', { name: /^한 기기에서 하기/ }).click();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: '자리 추가' }).click();
  await expect(page.locator('.lobby .seat')).toHaveCount(6);
  await expect(page.getByRole('button', { name: '자리 추가' })).toHaveCount(0);
  await page.getByRole('button', { name: '30라운드' }).click();
  await page.getByRole('button', { name: '시작', exact: true }).click();
  const moves = await untilResult(page, 200_000);
  expect(moves).toBeGreaterThan(10);
  await expect(page.locator('.result h2')).toContainText('우승');
  await expect(page.locator('.result .ranks li')).toHaveCount(6);
  await page.getByRole('button', { name: '같은 멤버로 다시' }).click();
  await expect(page.locator('.result')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('도중에 새로고침해도 이어하기로 같은 상태가 나온다', async ({ page }) => {
  const errors = watch(page);
  // 닥치는 대로 사면 드물게(5.6%) 초반에 파산하므로 같은 판이 나오게 난수를 고정한다
  await page.addInitScript(() => { let x = 7; Math.random = () => { x = (x * 48271) % 2147483647; return x / 2147483647; }; });
  await page.goto('/?q=low&speed=100&debug&draw=2');
  await page.getByRole('button', { name: /^한 기기에서 하기/ }).click();
  await page.getByLabel('1번 이름').fill('지민');
  await page.getByRole('button', { name: '시작', exact: true }).click();
  let n = 0;
  for (let i = 0; i < 2000 && n < 8; i++) { if (await step(page)) n++; await page.waitForTimeout(25); }
  // 내 차례가 되어 상태가 멈출 때까지 기다린다
  await page.locator('.dock button, .overlay:not([hidden]) button').first().waitFor({ timeout: 30_000 });
  const read = (): Promise<string> => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('world-trip.save.v1')!).state));
  const before = await read();
  await page.reload();
  await page.getByRole('button', { name: /^이어하기/ }).click();
  await expect(page.locator('.players')).toContainText('지민');
  await page.locator('.dock button, .overlay:not([hidden]) button').first().waitFor({ timeout: 30_000 });
  expect(await read()).toBe(before);
  expect(errors).toEqual([]);
});

test('칸 수가 다른 옛 보드의 저장은 이어하기에 나오지 않는다', async ({ page }) => {
  const errors = watch(page);
  const state = mk(2);
  state.owner.length = state.lvl.length = 84;
  const seats = ['하나', '두리'].map((name) => ({ name, look: [0, 0, 0, 0, 0], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => localStorage.setItem('world-trip.save.v1', v), JSON.stringify({ seats, state }));
  await page.goto('/?q=low&debug&draw=2');
  await expect(page.getByRole('button', { name: /^한 기기에서 하기/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^이어하기/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('증강을 고를 때 화면이 짧아도 받지 않기가 보이고 눌린다', async ({ page }) => {
  const errors = watch(page);
  const state = mk(2);
  state.stack = [{ k: 'endTurn' }, { k: 'askAug', seat: 0, why: 'pass', choices: ['even', 'phoenix', 'charter'], rerolled: false }];
  const seats = ['하나', '두리'].map((name) => ({ name, look: [0, 0, 0, 0, 0], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => localStorage.setItem('world-trip.save.v1', v), JSON.stringify({ seats, state }));
  await page.goto('/?q=low&debug&draw=2');
  await page.getByRole('button', { name: /^이어하기/ }).click();
  const skip = page.getByRole('button', { name: '받지 않기' });
  for (const [width, height] of [[740, 360], [360, 560], [390, 844], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect(skip).toBeInViewport({ ratio: 1 });
  }
  await skip.click();
  await expect(page.locator('.augmodal')).toBeHidden();
  expect(errors).toEqual([]);
});

test('숨은 행동 두 가지가 화면에서 된다', async ({ page }) => {
  const errors = watch(page);
  const state = mk(2);
  const seats = ['하나', '두리'].map((name) => ({ name, look: [0, 0, 0, 0, 0], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => { if (!localStorage.getItem('world-trip.save.v1')) localStorage.setItem('world-trip.save.v1', v); }, JSON.stringify({ seats, state }));
  await page.goto('/?q=low&debug&draw=2&speed=100');
  await page.getByRole('button', { name: /^이어하기/ }).click();
  const me = (): Promise<{ compass: number; hold: number }> => page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.save.v1')!).state.players[0]);
  await page.locator('.cam', { hasText: '전체' }).click();
  await page.waitForTimeout(2500);
  const log = await page.locator('.log').innerText();
  const at = await page.evaluate(() => {
    const { stage } = (window as unknown as { __trip: { stage: { canvas: HTMLElement; compass(): { x: number; y: number } } } }).__trip;
    const r = stage.canvas.getBoundingClientRect();
    const c = stage.compass();
    return { x: r.left + c.x, y: r.top + c.y };
  });
  for (let i = 0; i < 6; i++) await page.mouse.click(at.x, at.y);
  expect((await me()).compass).toBe(0);
  await page.mouse.click(at.x, at.y);
  await expect.poll(async () => (await me()).compass).toBe(1);
  expect(await page.locator('.log').innerText()).toBe(log);
  await page.locator('#roll').hover();
  await page.mouse.down();
  await page.waitForTimeout(7000);
  await page.mouse.up();
  await expect.poll(async () => (await me()).hold).toBe(1);
  expect(errors).toEqual([]);
});

test('꾸민 외형이 저장되고 다시 열어도 남아 있다', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?q=low&debug&draw=2');
  await page.getByRole('button', { name: /^한 기기에서 하기/ }).click();
  await page.getByRole('button', { name: '나 꾸미기' }).click();
  for (const n of ['펭귄', '포도', '왕관', '튜브', '별']) await page.getByRole('button', { name: n, exact: true }).click();
  await page.getByRole('button', { name: '이 모습으로' }).click();
  await page.reload();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.settings.v1')!).look)).toEqual([3, 4, 5, 4, 2]);
  expect(errors).toEqual([]);
});

test('Firebase 설정값이 없으면 온라인 버튼은 설정이 필요하다고 알리고 한 기기 모드는 된다', async ({ page }) => {
  const errors = watch(page);
  // 받은 링크로 열어도 처음 화면이 나온다
  await page.goto('/?q=low&debug&draw=2&room=ABCDE');
  const online = page.getByRole('button', { name: /^온라인으로 하기/ });
  await expect(online).toBeDisabled();
  await expect(online).toContainText('설정이 필요하다');
  await expect(page.getByRole('button', { name: /^한 기기에서 하기/ })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('복제, 수도 지정, 맞교환을 화면에서 고른다', async ({ page }) => {
  const errors = watch(page);
  const s = mk(3, 300);
  own(s, 0, '하노이', 1); own(s, 0, '파리', 2); own(s, 1, '서울', 2); own(s, 1, '뉴욕', 3); own(s, 2, '도쿄');
  aug(s, 1, 'swap', 'capital'); aug(s, 2, 'salary');
  // 쌓인 순서의 반대로 묻는다: 복제 → 수도 → 맞교환
  s.players[0].augs = ['capital', 'swap'];
  s.players[0].cap = -2;
  s.players[0].swap = true;
  s.stack.push({ k: 'askSwap', seat: 0 }, { k: 'askCap', seat: 0 }, { k: 'askAug', seat: 0, why: 'lab', choices: ['copycat', 'vip', 'globe'], rerolled: false });
  const seats = ['지민', '민트', '코코'].map((name, k) => ({ name, look: [k, k, k + 1, k + 1, k], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; localStorage.setItem('world-trip.save.v1', v); } }, JSON.stringify({ seats, state: s }));
  await page.goto('/?q=low&speed=100&debug');
  await page.getByRole('button', { name: /^이어하기/ }).click();
  const state = async (): Promise<typeof s> => page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.save.v1')!).state);

  await page.locator('.augcard', { hasText: '복제' }).click();
  await expect(page.locator('.augmodal h2')).toHaveText('복제할 증강');
  await page.locator('.augcard', { hasText: '월급 협상' }).click();

  await expect(page.locator('.picker')).toContainText('수도로 정할 내 도시');
  for (let i = 0; i < 3 && !(await page.locator('.tilepick p').innerText()).startsWith('파리'); i++) await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '수도로 정하기' }).click();

  await expect(page.locator('.picker')).toContainText('맞교환 1/2');
  await page.getByRole('button', { name: '이 도시를 내주기' }).click();
  await page.getByRole('button', { name: '돌아가기' }).click();
  await expect(page.locator('.picker')).toContainText('맞교환 1/2');
  await page.getByRole('button', { name: '이 도시를 내주기' }).click();
  await expect(page.locator('.picker')).toContainText('하노이와 바꿀 상대 도시');
  for (let i = 0; i < 3 && !(await page.locator('.tilepick p').innerText()).startsWith('서울'); i++) await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '이 도시와 바꾸기' }).click();
  await page.locator('#roll').waitFor();

  const r = await state();
  expect(r.players[0].augs).toEqual(['capital', 'swap', 'salary']);
  expect(r.players[0].cap).toBe(T('파리'));
  expect([r.owner[T('서울')], r.owner[T('하노이')], r.lvl[T('서울')]]).toEqual([0, 1, 2]);
  expect(errors).toEqual([]);
});

test('기사회생: 파산해도 땅이 남고, 세 번째로 밟히면 말이 돌아온다', async ({ page }) => {
  const errors = watch(page);
  const s = mk(3, 300);
  aug(s, 0, 'phoenix');
  Object.assign(s.players[0], { alive: false, cash: 0, ghostUntil: 8, ghostHits: 2, out: 1 });
  // 1번이 어디에 서도 0번의 땅이다
  for (let t = 1; t < SIZE; t++) if (BOARD[t].kind === 'city' || BOARD[t].kind === 'transport') own(s, 0, t, BOARD[t].kind === 'city' ? 2 : 0);
  s.players[1].pos = T('런던') - 7;
  s.cur = 1;
  rig(s, [1, 2, 4]);
  s.bank = -s.players.reduce((a, p) => a + p.cash, 0);
  const seats = ['지민', '하나', '코코'].map((name, k) => ({ name, look: [k, k, k + 1, k + 1, k], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; localStorage.setItem('world-trip.save.v1', v); } }, JSON.stringify({ seats, state: s }));
  await page.goto('/?q=low&speed=100&debug');
  await page.getByRole('button', { name: /^이어하기/ }).click();
  await expect(page.locator('.players')).toContainText('부활 2/3 · 8R까지');
  await page.locator('#roll').click();
  await expect(page.locator('.players')).not.toContainText('부활', { timeout: 20_000 });
  await expect(page.locator('.log')).toContainText('지민이 땅과 건물을 모두 갖고 되살아났다');
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.save.v1')!).state) as typeof s;
  expect([r.players[0].alive, r.owner[T('런던')], r.lvl[T('런던')], r.players[1].cash]).toEqual([true, 0, 2, 300]);
  expect(errors).toEqual([]);
});

test('기사회생: 돈이 모자랄 때 땅을 팔지 않고 파산하기를 고른다', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const s = mk(3, 100);
  aug(s, 0, 'phoenix');
  for (const t of ['하노이', '파리', '런던', '도쿄', '뉴욕', '로마']) own(s, 0, t, 3);
  own(s, 1, '서울', 4);
  s.players[0].pos = T('서울') - 7;
  rig(s, [1, 2, 4]);
  const seats = ['지민', '하나', '코코'].map((name, k) => ({ name, look: [k, k, k + 1, k + 1, k], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; localStorage.setItem('world-trip.save.v1', v); } }, JSON.stringify({ seats, state: s }));
  await page.goto('/?q=low&speed=100');
  await page.getByRole('button', { name: /^이어하기/ }).click();
  await page.locator('#roll').click();
  const fall = page.getByRole('button', { name: /^팔지 않고 파산하기/ });
  await expect(fall).toBeInViewport({ ratio: 1, timeout: 20_000 });
  await fall.click();
  await expect(page.locator('.players')).toContainText('부활 0/3 · 11R까지', { timeout: 20_000 });
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.save.v1')!).state) as typeof s;
  expect([r.owner[T('파리')], r.lvl[T('파리')], r.players[1].cash]).toEqual([0, 3, 200]);
  expect(errors).toEqual([]);
});

test('세계 정복: 상대의 랜드마크를 화면에서 인수한다', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const s = mk(3, 2000);
  aug(s, 0, 'conquest');
  own(s, 1, '서울', 4);
  s.players[0].pos = T('서울') - 7;
  rig(s, [1, 2, 4]);
  const seats = ['지민', '하나', '코코'].map((name, k) => ({ name, look: [k, k, k + 1, k + 1, k], ai: null, online: true, standIn: false }));
  await page.addInitScript((v) => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; localStorage.setItem('world-trip.save.v1', v); } }, JSON.stringify({ seats, state: s }));
  await page.goto('/?q=low&speed=100');
  await page.getByRole('button', { name: /^이어하기/ }).click();
  await page.locator('#roll').click();
  const buy = page.getByRole('button', { name: /에 인수/ });
  await expect(buy).toBeInViewport({ ratio: 1, timeout: 20_000 });
  await buy.click();
  await expect(page.locator('.log')).toContainText('지민이 서울을', { timeout: 20_000 });
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.save.v1')!).state) as typeof s;
  expect([r.owner[T('서울')], r.lvl[T('서울')]]).toEqual([0, 4]);
  expect(errors).toEqual([]);
});
