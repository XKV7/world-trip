import { expect, test } from '@playwright/test';
import { untilResult, watch } from './play';

test('한 기기에서 15라운드 한 판을 버튼만 눌러 끝까지 한다', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?q=low&speed=80&debug');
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
