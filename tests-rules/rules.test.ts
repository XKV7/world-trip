import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { get, limitToLast, orderByChild, query, ref, remove, serverTimestamp, set, update, type Database } from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const CODE = 'ABCDE';
const db = (uid: string): Database => env.authenticatedContext(uid).database() as unknown as Database;
const at = (uid: string, p = ''): ReturnType<typeof ref> => ref(db(uid), `rooms/${CODE}${p}`);
const now = serverTimestamp();
const seat = (uid: string, name = uid): object => ({ uid, name, look: '0,1,2,3,4', online: true });
const step = (v: number, uid: string, o: object = {}): object => ({
  state: { v, game: 1, order: 's0,s1,s2', actor: 's0', json: '{}', over: false, ...o },
  [`actions/${v}`]: { a: '{"t":"roll"}', uid, at: now, h: 1 },
});
/** 방장 host(s0), 친구 kim(s1), AI(s2). 지금 차례는 actor */
async function playing(actor = 's0', extra: Record<string, unknown> = {}): Promise<void> {
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.database() as unknown as Database;
    await set(ref(d, `rooms/${CODE}`), {
      meta: { host: 'host', seat: 's0', status: 'playing', mode: 'r30', created: Date.now() - 1000 },
      players: { s0: seat('host'), s1: seat('kim'), s2: { ai: 'normal', name: '민트', look: '1,1,0,0,0' } },
      state: { v: 5, game: 1, order: 's0,s1,s2', actor, json: '{}', over: false },
      actions: { 5: { a: '"start"', uid: 'host', at: 1, h: 1 } },
    });
    for (const [p, v] of Object.entries(extra)) await set(ref(d, `rooms/${CODE}/${p}`), v);
  });
}
const create = (uid: string): Promise<void> => update(at(uid), { meta: { host: uid, seat: 's0', status: 'lobby', mode: 'r30', created: now }, 'players/s0': seat(uid) });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rules', database: { host: '127.0.0.1', port: 9000, rules: readFileSync('database.rules.json', 'utf8') } });
});
beforeEach(() => env.clearDatabase());
afterAll(() => env.cleanup());

describe('방 만들기와 자리', () => {
  it('만들고, 최대 6명까지 앉고, 일곱 번째는 거부한다', async () => {
    await assertSucceeds(create('host'));
    for (const [i, u] of ['kim', 'lee', 'park', 'jung', 'kang'].entries()) await assertSucceeds(set(at(u, `/players/s${i + 1}`), seat(u)));
    await assertFails(set(at('choi', '/players/s6'), seat('choi')));
    for (let i = 0; i < 6; i++) await assertFails(set(at('choi', `/players/s${i}`), seat('choi')));
  });
  it('이미 있는 방을 덮어쓸 수 없고, 없는 방에 앉을 수 없다', async () => {
    await create('host');
    await assertFails(create('kim'));
    await assertFails(set(ref(db('kim'), 'rooms/ZZZZZ/players/s1'), seat('kim')));
  });
  it('한 사람이 두 자리에 앉거나 남의 uid로 앉을 수 없다', async () => {
    await create('host');
    await assertFails(set(at('host', '/players/s1'), seat('host')));
    await assertFails(set(at('kim', '/players/s1'), seat('lee')));
    // 뒤쪽 자리에 앉은 사람도 앞자리를 또 차지할 수 없다
    await assertSucceeds(set(at('kim', '/players/s5'), seat('kim')));
    await assertFails(set(at('kim', '/players/s1'), seat('kim')));
    await assertFails(set(at('host', '/players/s4'), seat('host')));
  });
  it('방장은 AI를 넣고 빼고, 참가자를 내보낼 수 있다. 참가자는 못 한다', async () => {
    await create('host');
    const ai = { ai: 'hard', name: '민트', look: '1,1,0,0,0' };
    await assertSucceeds(set(at('host', '/players/s2'), ai));
    await assertSucceeds(set(at('kim', '/players/s1'), seat('kim')));
    await assertFails(set(at('kim', '/players/s3'), ai));
    await assertFails(remove(at('kim', '/players/s2')));
    await assertFails(remove(at('kim', '/players/s0')));
    await assertSucceeds(remove(at('host', '/players/s1')));
  });
  it('시작한 뒤에는 새로 앉을 수 없다', async () => {
    await playing();
    await assertFails(set(at('lee', '/players/s3'), seat('lee')));
  });
  it('이름과 외형의 형식을 검사한다', async () => {
    await create('host');
    await assertFails(set(at('kim', '/players/s1'), { ...seat('kim'), look: '9,1,1,1,1' }));
    await assertFails(set(at('kim', '/players/s1'), { ...seat('kim'), name: '아홉글자가넘는이름' }));
    await assertFails(set(at('kim', '/players/s1'), { ...seat('kim'), hack: 1 }));
  });
});

describe('읽기', () => {
  it('참가자만 읽는다', async () => {
    await playing();
    await assertSucceeds(get(at('kim')));
    await assertFails(get(at('stranger')));
    await assertFails(get(at('stranger', '/state')));
    await assertFails(get(ref(env.unauthenticatedContext().database() as unknown as Database, `rooms/${CODE}`)));
  });
});

describe('외형', () => {
  it('남의 외형은 방장도 못 바꾼다. 내 것은 로비에서 바꾼다', async () => {
    await create('host');
    await set(at('kim', '/players/s1'), seat('kim'));
    await assertFails(update(at('kim', '/players/s0'), { look: '3,3,3,3,3' }));
    await assertFails(update(at('host', '/players/s1'), { look: '3,3,3,3,3' }));
    await assertFails(set(at('host', '/players/s1/look'), '3,3,3,3,3'));
    await assertSucceeds(update(at('kim', '/players/s1'), { look: '3,3,3,3,3' }));
  });
});

describe('게임 상태', () => {
  it('자기 차례에 version을 1 올려 쓴다', async () => {
    await playing('s1');
    await assertSucceeds(update(at('kim'), step(6, 'kim')));
  });
  it('여섯 명이면 마지막 자리도 자기 차례에 쓰고 말한다', async () => {
    const order = 's0,s1,s2,s3,s4,s5';
    await playing('s5', { 'players/s3': seat('lee'), 'players/s4': seat('park'), 'players/s5': seat('jung'), 'state/order': order });
    for (const u of ['park', 'jung']) await assertSucceeds(get(at(u)));
    await assertFails(update(at('park'), step(6, 'park', { order })));
    await assertSucceeds(update(at('jung'), step(6, 'jung', { order, actor: 's4' })));
    await assertFails(update(at('park'), step(7, 'park', { order, actor: 's6' })));
    await assertSucceeds(update(at('jung'), { [`chat/${'-'.padEnd(20, 'x')}`]: { seat: 's5', name: 'jung', text: '안녕', at: now }, 'said/s5': now }));
  });
  it('남의 차례에는 못 쓴다 (방장도, 접속 중인 사람 대신은 안 된다)', async () => {
    await playing('s0');
    await assertFails(update(at('kim'), step(6, 'kim')));
    await playing('s1');
    await assertFails(update(at('host'), step(6, 'host')));
    await assertFails(update(at('stranger'), step(6, 'stranger')));
  });
  it('version을 건너뛰거나 되돌리거나 같은 번호를 다시 쓸 수 없다', async () => {
    await playing('s0');
    for (const v of [4, 5, 7, 50]) await assertFails(update(at('host'), step(v, 'host')));
    await assertSucceeds(update(at('host'), step(6, 'host')));
    await assertFails(update(at('host'), step(6, 'host')));
  });
  it('상태와 행동 기록은 반드시 함께 쓴다', async () => {
    await playing('s0');
    await assertFails(set(at('host', '/state'), { v: 6, game: 1, order: 's0,s1,s2', actor: 's0', json: '{}', over: false }));
    await assertFails(set(at('host', '/actions/6'), { a: '1', uid: 'host', at: now, h: 1 }));
    await assertFails(update(at('host'), { ...step(6, 'host'), 'actions/7': { a: '1', uid: 'host', at: now, h: 1 } }));
    await assertFails(set(at('host', '/actions/5'), { a: '1', uid: 'host', at: now, h: 1 }));
  });
  it('AI 차례는 방장만 쓴다', async () => {
    await playing('s2');
    await assertFails(update(at('kim'), step(6, 'kim')));
    await assertSucceeds(update(at('host'), step(6, 'host')));
  });
  it('끊긴 사람은 60초가 지나야 방장이 대신한다', async () => {
    await playing('s1', { 'players/s1/online': false, 'players/s1/left': Date.now() - 30_000 });
    await assertFails(update(at('host'), step(6, 'host')));
    await playing('s1', { 'players/s1/online': false, 'players/s1/left': Date.now() - 61_000 });
    await assertSucceeds(update(at('host'), step(6, 'host')));
  });
  it('끝난 판은 방장만 새 판으로 시작한다', async () => {
    await playing('s0', { 'state/over': true });
    await assertFails(update(at('host'), step(6, 'host')));
    await assertFails(update(at('kim'), step(6, 'kim', { game: 2 })));
    await assertSucceeds(update(at('host'), step(6, 'host', { game: 2 })));
  });
  it('도중에 새 판으로 바꿀 수 없다', async () => {
    await playing('s0');
    await assertFails(update(at('host'), step(6, 'host', { game: 2 })));
  });
});

describe('방장 승계와 접속 표시', () => {
  it('방장이 접속 중이면 못 뺏고, 끊기면 다른 참가자가 이어받는다', async () => {
    await playing('s2');
    const take = (u: string, s: string): Promise<void> => update(at(u, '/meta'), { host: u, seat: s });
    await assertFails(take('kim', 's1'));
    await playing('s2', { 'players/s0/online': false });
    await assertFails(take('stranger', 's1'));
    await assertFails(take('kim', 's2'));
    await assertSucceeds(take('kim', 's1'));
    await assertSucceeds(update(at('kim'), step(6, 'kim')));
    await assertFails(take('host', 's0'));
  });
  it('접속 표시는 본인만 바꾼다', async () => {
    await playing();
    await assertFails(set(at('host', '/players/s1/online'), false));
    await assertSucceeds(update(at('kim', '/players/s1'), { online: false, left: now }));
  });
});

describe('24시간 지난 방', () => {
  const old = Date.now() - 25 * 3600_000;
  it('아무나 지울 수 있고, 새 방은 못 지운다', async () => {
    await playing('s0');
    await assertFails(remove(at('stranger')));
    await playing('s0', { 'meta/created': old });
    await assertSucceeds(remove(at('stranger')));
  });
  it('목록에서는 그제 이전 날짜만 읽을 수 있다', async () => {
    const today = Math.floor(Date.now() / 86_400_000);
    await env.withSecurityRulesDisabled((c) => set(ref(c.database() as unknown as Database, 'index'), { [today - 3]: { AAAAA: true }, [today]: { BBBBB: true } }));
    const d = db('kim');
    await assertSucceeds(get(ref(d, `index/${today - 3}`)));
    await assertFails(get(ref(d, 'index')));
    for (const k of [0, -1, 1]) await assertFails(get(ref(d, `index/${today + k}`)));
    await assertSucceeds(remove(ref(d, `index/${today - 3}/AAAAA`)));
  });
  it('목록에는 내가 만든 방만 오늘 날짜로 올린다', async () => {
    const today = Math.floor(Date.now() / 86_400_000);
    await create('host');
    await assertFails(set(ref(db('kim'), `index/${today}/${CODE}`), true));
    await assertFails(set(ref(db('host'), `index/${today - 5}/${CODE}`), true));
    await assertSucceeds(set(ref(db('host'), `index/${today}/${CODE}`), true));
    await assertFails(remove(ref(db('kim'), `index/${today}/${CODE}`)));
  });
});

describe('채팅', () => {
  const talk = (uid: string, seat: string, o: object = {}, said: unknown = now): Promise<void> => update(at(uid), {
    'chat/-Nabcdefghijklmnopqr': { seat, name: uid, text: '안녕', at: now, ...o }, ...(said === null ? {} : { [`said/${seat}`]: said }),
  });
  it('자리에 앉은 사람은 로비와 게임 중에 말할 수 있다', async () => {
    await create('host');
    await assertSucceeds(talk('host', 's0'));
    await playing();
    await assertSucceeds(talk('kim', 's1'));
  });
  it('자리가 없는 사람은 쓰지도 읽지도 못한다', async () => {
    await playing();
    await assertFails(talk('choi', 's1'));
    await assertFails(talk('choi', 's3'));
    await assertFails(get(at('choi', '/chat')));
    await assertSucceeds(get(at('kim', '/chat')));
  });
  it('남의 자리, AI 자리, 다른 이름으로 말할 수 없다', async () => {
    await playing();
    await assertFails(talk('kim', 's0', { name: 'host' }));
    await assertFails(talk('host', 's2', { name: '민트' }));
    await assertFails(talk('kim', 's1', { name: 'host' }));
  });
  it('비었거나 60자를 넘거나 시각이 가짜이거나 다른 항목이 있으면 거부한다', async () => {
    await playing();
    for (const o of [{ text: '' }, { text: '가'.repeat(61) }, { text: 1 }, { at: 1 }, { extra: 1 }]) await assertFails(talk('kim', 's1', o));
    await assertSucceeds(talk('kim', 's1', { text: '가'.repeat(60) }));
  });
  it('보낸 시각을 빼거나 0.5초 안에 또 보내면 거부한다', async () => {
    await playing();
    await assertFails(talk('kim', 's1', {}, null));
    await assertFails(talk('kim', 's1', {}, 1));
    await playing('s0', { 'said/s1': Date.now() + 200 });
    await assertFails(talk('kim', 's1'));
    await playing('s0', { 'said/s1': Date.now() - 2000 });
    await assertSucceeds(talk('kim', 's1'));
  });
  it('한 말은 고치거나 지울 수 없고, 만료된 방에서는 말할 수 없다', async () => {
    await playing('s0', { 'chat/-Nabcdefghijklmnopqr': { seat: 's1', name: 'kim', text: '처음', at: 1 } });
    await assertFails(talk('kim', 's1'));
    await assertFails(remove(at('kim', '/chat/-Nabcdefghijklmnopqr')));
    await playing('s0', { 'meta/created': Date.now() - 90_000_000 });
    await assertFails(talk('kim', 's1'));
  });
});

describe('열린 방 목록', () => {
  const made = Date.now() - 1000;
  const line = { name: 'host', n: 2, mode: 'r30', at: made };
  const entry = (uid: string): ReturnType<typeof ref> => ref(db(uid), `open/${CODE}`);
  const lobby = (o: Record<string, unknown> = {}): Promise<void> => playing('s0', { 'meta/status': 'lobby', 'meta/created': made, 'meta/open': true, ...o });
  it('방장만 열린 대기실을 사실대로 올릴 수 있다', async () => {
    await lobby();
    await assertFails(set(entry('kim'), line));
    for (const o of [{ name: '가짜' }, { n: 7 }, { n: 0 }, { mode: 'r15' }, { at: made + 1 }, { extra: 1 }]) await assertFails(set(entry('host'), { ...line, ...o }));
    await assertSucceeds(set(entry('host'), line));
    for (const n of [3, 6]) await assertSucceeds(set(entry('host'), { ...line, n }));
  });
  it('잠긴 방, 시작한 방, 만료된 방, 없는 방은 올릴 수 없다', async () => {
    await lobby({ 'meta/open': null });
    await assertFails(set(entry('host'), line));
    await lobby({ 'meta/status': 'playing' });
    await assertFails(set(entry('host'), line));
    const old = Date.now() - 90_000_000;
    await lobby({ 'meta/created': old });
    await assertFails(set(entry('host'), { ...line, at: old }));
    await assertFails(set(ref(db('host'), 'open/ZZZZZ'), line));
  });
  it('남이 살아 있는 대기실을 내릴 수 없고, 시작했거나 만료된 것은 내릴 수 있다', async () => {
    await lobby();
    await set(entry('host'), line);
    await assertFails(remove(entry('stranger')));
    await assertSucceeds(remove(entry('host')));
    await set(entry('host'), line);
    await env.withSecurityRulesDisabled((c) => set(ref(c.database() as unknown as Database, `rooms/${CODE}/meta/status`), 'playing'));
    await assertSucceeds(remove(entry('stranger')));
  });
  it('목록은 로그인한 사람이 30개까지만 읽고, 방 안은 여전히 못 본다', async () => {
    await lobby();
    await set(entry('host'), line);
    const top = (uid: string, n: number): ReturnType<typeof query> => query(ref(db(uid), 'open'), orderByChild('at'), limitToLast(n));
    await assertSucceeds(get(top('stranger', 30)));
    await assertFails(get(top('stranger', 31)));
    await assertFails(get(ref(db('stranger'), 'open')));
    await assertFails(get(query(ref(env.unauthenticatedContext().database() as unknown as Database, 'open'), orderByChild('at'), limitToLast(30))));
    await assertFails(get(at('stranger')));
  });
  it('열린 방 만들기와 승계는 되고, 승계하면서 공개 여부는 못 바꾼다', async () => {
    await assertSucceeds(update(at('host'), { meta: { host: 'host', seat: 's0', status: 'lobby', mode: 'r30', created: now, open: true }, 'players/s0': seat('host') }));
    await lobby({ 'meta/open': null, 'players/s0/online': false });
    await assertFails(update(at('kim', '/meta'), { host: 'kim', seat: 's1', open: true }));
    await assertSucceeds(update(at('kim', '/meta'), { host: 'kim', seat: 's1' }));
    await lobby({ 'players/s0/online': false });
    await assertSucceeds(update(at('kim', '/meta'), { host: 'kim', seat: 's1' }));
  });
});
