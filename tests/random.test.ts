import { expect, it } from 'vitest';
import { seeded } from '../src/ai/rand';
import { apply, legalActions, newGame } from '../src/engine/engine';

it('무작위 행동으로도 멈추지 않고, 같은 행동 기록을 재생하면 같은 상태가 된다', () => {
  for (let g = 0; g < 60; g++) {
    const rnd = seeded(g);
    const start = newGame({ players: 2 + (g % 3), mode: g % 2 ? 'r15' : 'last', seed: g });
    let s = start;
    const log = [];
    while (!s.over) {
      const l = legalActions(s);
      expect(l.length).toBeGreaterThan(0);
      const a = l[Math.floor(rnd() * l.length)];
      log.push(a);
      s = apply(s, a).state;
    }
    let r = JSON.parse(JSON.stringify(start)) as typeof start;
    for (const a of log) r = apply(r, a).state;
    expect(JSON.stringify(r)).toBe(JSON.stringify(s));
  }
}, 60_000);
