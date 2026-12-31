import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import type { OnlineSession } from '../src/net/online';
import { step, watch } from '../e2e/play';

// 상태가 맞는지 보는 검사라 3D는 초당 2번만 그린다
const Q = 'q=low&speed=100&debug&draw=2';
const S = (): OnlineSession => (window as unknown as { __trip: { session: OnlineSession } }).__trip.session;
const evalS = <T>(p: Page, f: string): Promise<T> => p.evaluate(`((s) => ${f})((${S.toString()})())`) as Promise<T>;
const version = (p: Page): Promise<number> => evalS(p, 's ? s.version : 0');
const round = (p: Page): Promise<number> => evalS(p, 's.state.round');

async function create(p: Page, name: string, kind = '잠긴'): Promise<string> {
  await p.goto(`/?${Q}`);
  await p.getByRole('button', { name: '온라인으로 하기' }).click();
  await p.getByLabel('내 이름').fill(name);
  await p.getByRole('button', { name: `${kind} 방 만들기` }).click();
  await expect(p.locator('.roomcode b')).toHaveText(/^[A-HJ-NP-Z2-9]{5}$/);
  return (await p.locator('.roomcode b').textContent())!;
}
async function joinByCode(p: Page, name: string, code: string): Promise<void> {
  await p.goto(`/?${Q}`);
  await p.getByRole('button', { name: '온라인으로 하기' }).click();
  await p.getByLabel('내 이름').fill(name);
  await p.getByLabel('방 코드').fill(code.toLowerCase());
  await p.getByRole('button', { name: '들어가기', exact: true }).click();
}
async function joinByLink(p: Page, name: string, code: string): Promise<void> {
  await p.goto(`/?${Q}&room=${code}`);
  await p.getByLabel('내 이름').fill(name);
  await p.getByRole('button', { name: '들어가기', exact: true }).click();
}
async function say(p: Page, text: string): Promise<void> {
  await p.getByLabel('채팅 입력').fill(text);
  await p.getByRole('button', { name: '전송' }).click();
}
/** 화면의 버튼을 눌러 조건이 될 때까지 진행한다 */
async function playUntil(pages: Page[], ok: () => Promise<boolean>, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ok()) return;
    for (const p of pages) await step(p);
    await pages[0].waitForTimeout(30);
  }
  throw new Error('시간 안에 끝나지 않았다');
}
/** 진행을 멈추고 모든 화면의 번호와 상태가 같은지 본다 */
async function same(pages: Page[]): Promise<void> {
  await expect(async () => {
    const all = await Promise.all(pages.map((p) => evalS<string>(p, 's.version + JSON.stringify(s.state)')));
    for (const a of all) expect(a).toBe(all[0]);
    // 사람 차례에서 멈춰 있어야 비교가 뜻이 있다
    const [v1] = await Promise.all([version(pages[0]), pages[0].waitForTimeout(500)]);
    expect(await version(pages[0])).toBe(v1);
  }).toPass({ timeout: 30_000 });
}

test('방 만들기, 코드 입장, 새로고침 복귀, 중복 전송, 방장 이탈과 승계, 복귀', async ({ browser }) => {
  const [ca, cb]: BrowserContext[] = [await browser.newContext(), await browser.newContext()];
  let a = await ca.newPage();
  const b = await cb.newPage();
  const errors = [watch(a), watch(b)];
  const code = await create(a, '하나');
  await joinByCode(b, '두리', code);
  await expect(a.locator('.lobby')).toContainText('두리');
  await a.getByRole('button', { name: 'AI 넣기' }).first().click();
  await expect(b.locator('.lobby')).toContainText('민트');
  await a.getByRole('button', { name: '3명으로 시작' }).click();
  await expect(a.locator('.players')).toContainText('두리');
  await expect(b.locator('.players')).toContainText('하나');

  // 몇 라운드 진행하고 비교
  await playUntil([a, b], async () => (await round(a)) >= 3, 60_000);
  await same([a, b]);

  // 한쪽 새로고침: 이름을 다시 묻지 않고 같은 자리로 돌아온다
  await b.reload();
  await expect(b.locator('.players')).toContainText('두리', { timeout: 20_000 });
  expect(await evalS(b, 's.controls(1)')).toBe(true);
  await same([a, b]);
  await playUntil([a, b], async () => (await round(a)) >= 4, 60_000);

  // 숨은 행동은 상태만 맞추고 상대 화면의 기록에는 아무것도 남기지 않는다
  const ready = (p: Page): Promise<boolean> => evalS(p, "s.controls(s.state.cur) && s.state.stack.at(-1).k === 'askTurn' && !s.state.players[s.state.cur].compass");
  await playUntil([a, b], async () => (await ready(a)) || (await ready(b)), 60_000);
  const [doer, other] = (await ready(a)) ? [a, b] : [b, a];
  await same([a, b]);
  const quiet = await other.locator('.log').innerText();
  await evalS(doer, "s.submit({ t: 'compass' })");
  await expect.poll(() => evalS(other, 's.state.players[s.state.cur].compass')).toBe(1);
  await same([a, b]);
  expect(await other.locator('.log').innerText()).toBe(quiet);
  await expect(other.locator('.pop, .banner')).toHaveCount(0);

  // 같은 쓰기를 두 번 보내도 한 번만 적용된다
  await same([a, b]);
  const mover = (await a.locator('.dock button, .overlay:not([hidden]) button').count()) ? a : b;
  const before = await version(mover);
  const results = await mover.evaluate(async () => {
    const s = (window as unknown as { __trip: { session: OnlineSession } }).__trip.session;
    const raw = s.room.write.bind(s.room);
    const out: string[] = [];
    let first: Promise<void> = Promise.resolve();
    // 화면이 보내는 바로 그 묶음을 가로채 두 번 보낸다
    s.room.write = (p) => {
      s.room.write = raw;
      first = raw(p);
      first.then(() => out.push('ok'), () => out.push('거부'));
      raw(p).then(() => out.push('ok'), () => out.push('거부'));
      return first;
    };
    const { legal } = (window as unknown as { __trip: { legal: (s: OnlineSession) => unknown[] } }).__trip;
    s.submit(legal(s)[0] as never);
    for (let i = 0; i < 100 && out.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    return out;
  });
  expect(results).toEqual(['ok', '거부']);
  await expect.poll(() => version(mover === a ? b : a)).toBeGreaterThan(before);
  await same([a, b]);

  // 방장이 나가면 남은 사람이 이어받아 AI를 돌리고, 60초 뒤에는 방장 자리도 AI가 대신한다
  await a.close();
  await expect.poll(() => evalS(b, 's.room.isHost'), { timeout: 20_000 }).toBe(true);
  await expect(b.locator('.ptag.offline')).toContainText('하나');
  const r0 = await round(b);
  await playUntil([b], async () => (await evalS<boolean>(b, 's.seats[0].standIn')) && (await round(b)) >= r0 + 2, 120_000);

  // 돌아오면 자리를 돌려받는다
  a = await ca.newPage();
  errors.push(watch(a));
  await a.goto(`/?${Q}&room=${code}`);
  await expect(a.locator('.players')).toContainText('하나', { timeout: 20_000 });
  await expect(b.locator('.ptag.offline')).toHaveCount(0);
  expect(await evalS(b, 's.seats[0].standIn')).toBe(false);
  expect(await evalS(a, 's.controls(0)')).toBe(true);
  const r1 = await round(b);
  await playUntil([a, b], async () => (await round(b)) >= r1 + 1, 60_000);
  await same([a, b]);
  expect(errors.flat().filter((e) => !/PERMISSION_DENIED|permission_denied/.test(e))).toEqual([]);
  await Promise.all([ca.close(), cb.close()]);
});

test('사람 넷과 AI 둘이 여섯 자리를 채워 함께 하고, 일곱 번째는 못 들어온다', async ({ browser }) => {
  const names = ['가람', '나래', '다온', '라온'];
  const pages = await Promise.all(names.map(async () => (await browser.newContext({ viewport: { width: 700, height: 420 } })).newPage()));
  const errors = pages.map(watch);
  const code = await create(pages[0], names[0]);
  // AI가 앞자리에 있으면 사람은 넷째~여섯째 자리에 앉는다
  for (const n of ['민트', '코코']) {
    await pages[0].getByRole('button', { name: 'AI 넣기' }).first().click();
    await expect(pages[0].locator('.lobby')).toContainText(n);
  }
  const mine = [0, 3, 4, 5];
  for (let i = 1; i < 4; i++) {
    await joinByLink(pages[i], names[i], code);
    await expect(pages[0].locator('.lobby')).toContainText(names[i]);
  }
  const seventh = await (await browser.newContext()).newPage();
  await joinByLink(seventh, '마루', code);
  await expect(seventh.getByRole('alert')).toContainText('들어갈 수 없다');
  await seventh.close();
  // 대기실에서 한 말은 게임에서도 보이고, 태그는 글자 그대로 나온다
  await say(pages[1], '다 왔어? <b>굵게</b>');
  for (const p of pages) await expect(p.locator('.talk')).toContainText('나래 다 왔어? <b>굵게</b>');
  await pages[0].getByRole('button', { name: '6명으로 시작' }).click();
  for (const p of pages) for (const n of names) await expect(p.locator('.players')).toContainText(n, { timeout: 20_000 });
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) expect(await evalS(pages[i], `s.controls(${k})`)).toBe(mine[i] === k);
  for (const p of pages) await expect(p.locator('.corner .talk')).toContainText('다 왔어?');
  await playUntil(pages, async () => (await round(pages[0])) >= 3, 120_000);
  await same(pages);
  // 차례가 아니어도 말할 수 있고, 게임 상태는 바뀌지 않는다
  const v = await version(pages[0]);
  for (let i = 0; i < 4; i++) await say(pages[i], `${names[i]}의 말`);
  for (const p of pages) for (const n of names) await expect(p.locator('.talk')).toContainText(`${n}의 말`);
  // 글을 다 쓰고 채팅이 작아져도, 그 뒤에 새 말이 와도 마지막 말이 보인다
  await expect(pages[0].locator('.talk p').last()).toBeInViewport({ ratio: 0.9 });
  await pages[0].getByLabel('채팅 입력').focus();
  await pages[0].getByLabel('채팅 입력').blur();
  await expect(pages[0].locator('.talk p').last()).toBeInViewport({ ratio: 0.9 });
  await pages[1].waitForTimeout(1100);
  await say(pages[1], '마지막 말');
  await expect(pages[0].getByText('마지막 말')).toBeInViewport({ ratio: 0.9 });
  // 너무 빨리 보내면 막고, 쓴 글은 남겨 둔다
  await pages[2].waitForTimeout(1100);
  await say(pages[2], '하나');
  await say(pages[2], '둘');
  await expect(pages[2].locator('.chat .warn')).toContainText('천천히');
  await expect(pages[2].getByLabel('채팅 입력')).toHaveValue('둘');
  expect(await version(pages[0])).toBe(v);
  expect(errors.flat().filter((e) => !/PERMISSION_DENIED|permission_denied/.test(e))).toEqual([]);
  // 닫지 않으면 뒤이은 검사 동안에도 3D를 계속 그려 느려진다
  await Promise.all(pages.map((p) => p.context().close()));
});

test('열린 방은 목록에서 눌러 들어가고, 잠긴 방은 목록에 없다', async ({ browser }) => {
  const pages = await Promise.all([0, 1, 2, 3].map(async () => (await browser.newContext({ viewport: { width: 700, height: 420 } })).newPage()));
  const [a, b, c, d] = pages;
  const errors = pages.map(watch);
  const room = (p: Page, name: string) => p.getByRole('button', { name: `${name}의 방` });
  await create(d, '잠금');
  const code = await create(a, '열림', '열린');
  for (const [p, name] of [[b, '손님'], [c, '구경']] as const) {
    await p.goto(`/?${Q}`);
    await p.getByRole('button', { name: '온라인으로 하기' }).click();
    await p.getByLabel('내 이름').fill(name);
    await expect(room(p, '열림')).toContainText('1/6');
    await expect(room(p, '잠금')).toHaveCount(0);
  }
  // 코드 없이 들어간다. 보고 있던 사람의 목록은 저절로 바뀐다
  await room(b, '열림').click();
  await expect(b.locator('.roomcode b')).toHaveText(code);
  await expect(room(c, '열림')).toContainText('2/6');
  for (let i = 0; i < 4; i++) await a.getByRole('button', { name: 'AI 넣기' }).first().click();
  await expect(room(c, '열림')).toContainText('꽉 참');
  await expect(room(c, '열림')).toBeDisabled();
  await a.getByRole('button', { name: '빼기' }).first().click();
  await expect(room(c, '열림')).toContainText('5/6');
  // 방장이 갑자기 꺼지면 내려가고, 남은 사람이 방장이 되어 다시 올린다
  await a.context().close();
  await expect(room(c, '열림')).toHaveCount(0);
  await expect(room(c, '손님')).toContainText('5/6', { timeout: 20_000 });
  await b.getByRole('button', { name: '내보내기' }).click();
  await expect(room(c, '손님')).toContainText('4/6');
  // 시작하면 목록에서 사라진다
  await b.getByRole('button', { name: '4명으로 시작' }).click();
  await expect(b.locator('.players')).toContainText('손님');
  await expect(room(c, '손님')).toHaveCount(0);
  expect(errors.flat().filter((e) => !/PERMISSION_DENIED|permission_denied/.test(e))).toEqual([]);
  await Promise.all([b, c, d].map((p) => p.context().close()));
});

test('24시간 지난 방은 새 방을 만들 때 치우고, 만료됐다고 알린다', async ({ page, request }) => {
  const errors = watch(page);
  const url = (p: string): string => `http://127.0.0.1:9000/${p}.json?ns=demo-world-trip-default-rtdb`;
  const headers = { Authorization: 'Bearer owner' };
  const put = (p: string, data: unknown): Promise<unknown> => request.put(url(p), { headers, data: JSON.stringify(data) });
  const old = Date.now() - 3 * 86_400_000;
  const day = Math.floor(old / 86_400_000);
  await put('rooms/ZZZZZ', { meta: { host: 'gone', seat: 's0', status: 'playing', mode: 'r30', created: old }, players: { s0: { uid: 'gone', name: '옛날', look: '0,0,0,0,0', online: false, left: old } } });
  await put(`index/${day}/ZZZZZ`, true);
  const code = await create(page, '하나');
  await expect.poll(async () => (await request.get(url('rooms/ZZZZZ'), { headers })).json(), { timeout: 15_000 }).toBeNull();
  await expect.poll(async () => (await request.get(url(`index/${day}`), { headers })).json()).toBeNull();
  // 내 방의 날짜를 옛날로 바꾸고 다시 열면 만료 안내가 나온다
  await put(`rooms/${code}/meta/created`, old);
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('만료된 방');
  expect(errors.filter((e) => !/PERMISSION_DENIED|permission_denied/.test(e))).toEqual([]);
});

test('칸 수가 다른 옛 보드로 하던 방은 새 방을 만들라고 알린다', async ({ page, request }) => {
  const errors = watch(page);
  const code = await create(page, '하나');
  await page.getByRole('button', { name: 'AI 넣기' }).first().click();
  await page.getByRole('button', { name: '2명으로 시작' }).click();
  await expect(page.locator('.players')).toContainText('하나');
  const url = `http://127.0.0.1:9000/rooms/${code}/state/json.json?ns=demo-world-trip-default-rtdb`;
  const headers = { Authorization: 'Bearer owner' };
  const state = JSON.parse((await (await request.get(url, { headers })).json()) as string) as { owner: number[] };
  state.owner.length = 84;
  await request.put(url, { headers, data: JSON.stringify(JSON.stringify(state)) });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('새 버전');
  expect(errors.filter((e) => !/PERMISSION_DENIED|permission_denied/.test(e))).toEqual([]);
});
