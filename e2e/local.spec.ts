import { expect, test } from '@playwright/test';
import { step, untilResult, watch } from './play';

test('한 기기에서 15라운드 한 판을 버튼만 눌러 끝까지 한다', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?q=low&speed=100&debug');
  await page.getByRole('button', { name: /^한 기기에서 하기/ }).click();
  await page.getByRole('button', { name: '15라운드' }).click();
  await page.getByRole('button', { name: '시작', exact: true }).click();
  const moves = await untilResult(page, 200_000);
  expect(moves).toBeGreaterThan(10);
  await expect(page.locator('.result h2')).toContainText('우승');
  await expect(page.locator('.result .ranks li')).toHaveCount(4);
  await page.getByRole('button', { name: '같은 멤버로 다시' }).click();
  await expect(page.locator('.result')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('도중에 새로고침해도 이어하기로 같은 상태가 나온다', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?q=low&speed=100&debug');
  await page.getByRole('button', { name: /^한 기기에서 하기/ }).click();
  await page.getByLabel('1번 이름').fill('지민');
  await page.getByRole('button', { name: '시작', exact: true }).click();
  let n = 0;
  for (let i = 0; i < 2000 && n < 12; i++) { if (await step(page)) n++; await page.waitForTimeout(25); }
  // 내 차례가 되어 상태가 멈출 때까지 기다린다
  await page.locator('.dock button, .overlay:not([hidden]) button').first().waitFor();
  const read = (): Promise<string> => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('world-trip.save.v1')!).state));
  const before = await read();
  await page.reload();
  await page.getByRole('button', { name: /^이어하기/ }).click();
  await expect(page.locator('.players')).toContainText('지민');
  await page.locator('.dock button, .overlay:not([hidden]) button').first().waitFor();
  expect(await read()).toBe(before);
  expect(errors).toEqual([]);
});

test('꾸민 외형이 저장되고 다시 열어도 남아 있다', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?q=low&debug');
  await page.getByRole('button', { name: /^한 기기에서 하기/ }).click();
  await page.getByRole('button', { name: '나 꾸미기' }).click();
  for (const n of ['펭귄', '포도', '왕관', '튜브', '별']) await page.getByRole('button', { name: n, exact: true }).click();
  await page.getByRole('button', { name: '이 모습으로' }).click();
  await page.reload();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('world-trip.settings.v1')!).look)).toEqual([3, 4, 5, 4, 2]);
  expect(errors).toEqual([]);
});
