import { expect, type Page } from '@playwright/test';

/** 콘솔 오류를 모은다. 소프트웨어 렌더러 성능 경고는 오류가 아니다. */
export function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

/** 화면에 보이는 버튼만 눌러서 한 수를 둔다. 둘 것이 없으면 false */
export async function step(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const vis = (e: Element): boolean => { const r = e.getBoundingClientRect(); return r.width > 0 && !(e as HTMLButtonElement).disabled && getComputedStyle(e).visibility !== 'hidden'; };
    const all = [...document.querySelectorAll<HTMLButtonElement>('.overlay:not([hidden]) button, .dock button')].filter(vis);
    if (!all.length) return false;
    const roll = all.find((b) => b.textContent?.includes('굴리기'));
    if (roll) {
      const o = { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0 };
      roll.dispatchEvent(new PointerEvent('pointerdown', o));
      roll.dispatchEvent(new PointerEvent('pointerup', o));
      return true;
    }
    const skip = /보드 보기|다시 뽑기|카드 쓰기|취소|돌아가기/;
    const main = all.filter((b) => !skip.test(b.textContent ?? ''));
    const pick = main.find((b) => b.classList.contains('main')) ?? main[0] ?? all[0];
    pick.click();
    return true;
  });
}

export async function untilResult(page: Page, ms: number): Promise<number> {
  const end = Date.now() + ms;
  let n = 0;
  while (Date.now() < end) {
    if (await page.locator('.result').count()) return n;
    if (await step(page)) n++;
    await page.waitForTimeout(25);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 1000 });
  return n;
}
