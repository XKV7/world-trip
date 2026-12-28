/** 연출 시간. 배속, 건너뛰기, 숨은 탭에서 즉시 끝내기를 한곳에서 처리한다. */
export const ease = {
  linear: (t: number): number => t,
  out: (t: number): number => 1 - (1 - t) ** 3,
  inOut: (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t: number): number => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
};

interface Job { t: number; ms: number; fn: (k: number) => void; done: () => void }

export class Timeline {
  speed = 1;
  private skip = false;
  /** true면 모든 연출이 즉시 끝난다. 배속 100 이상(자동 검사용)도 같다 */
  get instant(): boolean { return this.skip || this.speed >= 100; }
  set instant(v: boolean) { this.skip = v; }
  private jobs = new Set<Job>();

  tween(ms: number, fn: (k: number) => void, e: (t: number) => number = ease.linear): Promise<void> {
    if (this.instant || ms <= 0) { fn(1); return Promise.resolve(); }
    return new Promise((done) => this.jobs.add({ t: 0, ms, fn: (k) => fn(e(k)), done }));
  }
  wait(ms: number): Promise<void> { return this.tween(ms, () => {}); }

  update(dt: number): void {
    const d = dt * 1000 * this.speed;
    for (const j of [...this.jobs]) {
      j.t += d;
      const k = Math.min(1, j.t / j.ms);
      j.fn(k);
      if (k >= 1) { this.jobs.delete(j); j.done(); }
    }
  }
  /** 진행 중인 연출을 끝 상태로 보낸다 */
  flush(): void {
    for (const j of [...this.jobs]) { this.jobs.delete(j); j.fn(1); j.done(); }
  }
}
