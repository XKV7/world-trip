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
export const btn = (label: Child | Child[], onclick: () => void, cls = '', props: Props = {}): HTMLButtonElement =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, ...(Array.isArray(label) ? label : [label]));

export const won = (n: number): string => `${n.toLocaleString('ko-KR')}만`;
