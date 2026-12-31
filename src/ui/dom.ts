type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown>;

/** 작은 요소 만들기 도우미. on으로 시작하는 속성은 이벤트로 붙인다. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
/**
 * box의 내용을 바꾸되, 글을 쓰고 있는 입력칸은 화면에서 떼지 않는다.
 * 떼었다 붙이면 한글 조합이 끊겨 글자가 깨진다. 새 내용에서 같은 자리는 data-me가 붙은 입력칸이다.
 */
export function graft(box: Element, next: Child[], keep: HTMLInputElement | null): void {
  const kids = next.filter((c): c is Node | string => c !== null && c !== undefined && c !== false && c !== '').map((c) => (c instanceof Node ? c : document.createTextNode(String(c))));
  const at = keep ? kids.findIndex((c) => c instanceof Element && (c.matches('[data-me]') || c.querySelector('[data-me]'))) : -1;
  const live = keep ? [...box.children].find((c) => c.contains(keep)) : undefined;
  if (at < 0 || !live) { box.replaceChildren(...kids); return; }
  for (const c of [...box.childNodes]) if (c !== live) c.remove();
  live.before(...kids.slice(0, at));
  live.after(...kids.slice(at + 1));
  if (live !== keep) graft(live, [...kids[at].childNodes], keep);
}
export const btn = (label: Child | Child[], onclick: () => void, cls = '', props: Props = {}): HTMLButtonElement =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, ...(Array.isArray(label) ? label : [label]));

const comma = (n: number): string => n.toLocaleString('ko-KR');
/** 금액. n의 단위는 만이다. 1만을 넘으면 억으로 올려 쓴다: 12345 → '1억 2,345만' */
export function won(n: number): string {
  if (n < 0) return `-${won(-n)}`;
  const eok = Math.floor(n / 10_000);
  const man = n % 10_000;
  return [eok ? `${comma(eok)}억` : '', man || !eok ? `${comma(man)}만` : ''].filter(Boolean).join(' ');
}
/** 자리가 좁은 곳. 억부터는 소수로 쓴다: 12345 → '1.23억', 123456 → '12.3억'. 단위 없이 쓰던 곳은 unit을 비운다 */
export const wonShort = (n: number, unit = '만'): string => (n < 10_000 ? comma(n) + unit : `${comma(n < 100_000 ? Math.floor(n / 100) / 100 : Math.floor(n / 1_000) / 10)}억`);
