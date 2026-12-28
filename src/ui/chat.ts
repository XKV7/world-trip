/** 왼쪽 아래에 늘 떠 있는 채팅 */
import { CHAT_GAP, CHAT_MAX, type Chat } from '../net/session';
import { h } from './dom';
import { seatMark } from './hud';

export function chatBox(chat: Chat): { root: HTMLElement; paint: () => void } {
  const list = h('div', { class: 'talk', role: 'log', 'aria-label': '채팅', tabindex: 0 });
  const note = h('p', { class: 'warn', role: 'alert', hidden: true });
  const input = h('input', { maxlength: CHAT_MAX, placeholder: '채팅', 'aria-label': '채팅 입력', autocomplete: 'off', enterkeyhint: 'send' });
  const say = (t: string): void => { note.textContent = t; note.hidden = !t; };
  let last = 0;
  let shown = new Set<string>();
  let first = true;
  // 마지막 말을 따라간다. 위로 올려 지난 말을 읽는 동안만 멈춘다
  let follow = true;
  const down = (): void => { if (follow) list.scrollTop = list.scrollHeight; };
  list.addEventListener('scroll', () => { follow = list.scrollHeight - list.scrollTop - list.clientHeight < 24; });
  // 글을 쓸 때 커졌다가 작아져도 마지막 말이 보이게
  new ResizeObserver(down).observe(list);

  const submit = (e: Event): void => {
    e.preventDefault();
    const text = input.value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (!chat.linked) { say('연결이 끊겨 보낼 수 없다.'); return; }
    if (Date.now() - last < CHAT_GAP) { say('조금 천천히 보낸다.'); return; }
    last = Date.now();
    say('');
    input.value = '';
    chat.send(text).catch(() => {
      if (!input.value) input.value = text;
      say('보내지 못했다. Firebase 보안 규칙을 새것으로 게시했는지 확인한다.');
    });
  };
  const paint = (): void => {
    const all = chat.messages();
    if (all.some((m) => m.mine && !shown.has(m.id))) follow = true;
    list.replaceChildren(...all.map((m) => h('p', { class: first || shown.has(m.id) || m.mine ? '' : 'new' }, m.seat >= 0 ? seatMark(m.seat) : null, h('b', {}, m.name), ' ', m.text)));
    list.hidden = !all.length;
    shown = new Set(all.map((m) => m.id));
    first = false;
    down();
  };
  const root = h('form', { class: 'chat', onsubmit: submit }, list, note,
    h('div', { class: 'say' }, input, h('button', { type: 'submit', class: 'btn small' }, '전송')));
  input.addEventListener('input', () => say(''));
  root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget as Node | null)) { follow = true; down(); } });
  chat.onMessage = paint;
  paint();
  return { root, paint };
}
