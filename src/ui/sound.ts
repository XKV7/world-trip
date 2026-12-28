/** 효과음과 배경음. 파일 없이 WebAudio로 합성한다. */
export type Sfx =
  | 'click' | 'shake' | 'roll' | 'hop' | 'coin' | 'pay' | 'buy' | 'build' | 'big' | 'card' | 'aug' | 'bad' | 'boom'
  | 'wind' | 'quake' | 'power' | 'news' | 'turn' | 'win' | 'broke' | 'crack' | 'fly';

class Sound {
  sfxOn = true;
  bgmOn = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private beat = 0;
  private when = 0;

  /** 첫 터치 뒤에만 소리를 낼 수 있다 */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.connect(c.destination);
    this.out = c.createGain();
    this.out.gain.value = 0.5;
    this.out.connect(comp);
    this.music = c.createGain();
    this.music.gain.value = this.bgmOn ? 0.13 : 0;
    this.music.connect(comp);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.when = c.currentTime + 0.2;
    this.timer = window.setInterval(() => this.compose(), 180);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume(); });
  }
  setBgm(on: boolean): void {
    this.bgmOn = on;
    if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.13 : 0, this.ctx.currentTime, 0.1);
  }

  private tone(f: number, at: number, len: number, vol: number, type: OscillatorType = 'triangle', to = f, dest: AudioNode = this.out): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    const t = c.currentTime + at;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  private hiss(at: number, len: number, vol: number, freq: number, q = 1, to = freq): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = 'bandpass';
    f.Q.value = q;
    const t = c.currentTime + at;
    f.frequency.setValueAtTime(freq, t);
    if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + len);
  }

  play(n: Sfx, k = 0): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const T = this.tone.bind(this);
    const H = this.hiss.bind(this);
    switch (n) {
      case 'click': T(660, 0, 0.06, 0.16, 'triangle', 880); break;
      case 'shake': for (let i = 0; i < 3; i++) H(i * 0.05, 0.04, 0.25, 2600 + i * 400, 4); break;
      case 'roll': for (let i = 0; i < 9; i++) { const t = 0.1 + i * 0.085 + i * i * 0.007; H(t, 0.05, 0.6 / (1 + i * 0.35), 1500 + ((i * 613) % 900), 3); T(190 + ((i * 37) % 60), t, 0.05, 0.22 / (1 + i * 0.3)); } break;
      case 'hop': T(420 + (k % 8) * 26, 0, 0.09, 0.16, 'sine', 620 + (k % 8) * 26); break;
      case 'fly': H(0, 0.6, 0.35, 500, 0.8, 1800); break;
      case 'coin': T(1175, 0, 0.09, 0.14, 'square'); T(1568, 0.07, 0.2, 0.14, 'square'); break;
      case 'pay': T(520, 0, 0.12, 0.18, 'triangle', 390); T(390, 0.1, 0.18, 0.18, 'triangle', 290); break;
      case 'buy': [523, 659, 784].forEach((f, i) => T(f, i * 0.07, 0.18, 0.2)); break;
      case 'build': for (let i = 0; i < 3; i++) { H(i * 0.1, 0.06, 0.5, 900, 2); T(250, i * 0.1, 0.07, 0.25, 'square'); } break;
      case 'big': [392, 523, 659, 784, 1047].forEach((f, i) => { T(f, i * 0.09, 0.4, 0.2); T(f / 2, i * 0.09, 0.4, 0.1, 'sawtooth'); }); break;
      case 'card': H(0, 0.12, 0.35, 3000, 1.5, 5200); T(700, 0.05, 0.12, 0.1, 'sine', 1000); break;
      case 'aug': [659, 880, 1109, 1319].forEach((f, i) => T(f, i * 0.06, 0.35, 0.13, 'sine')); break;
      case 'bad': T(330, 0, 0.2, 0.2, 'sawtooth', 220); T(262, 0.16, 0.3, 0.2, 'sawtooth', 150); break;
      case 'boom': H(0, 0.7, 1, 420, 0.6, 60); T(120, 0, 0.6, 0.6, 'sine', 32); break;
      case 'crack': H(0, 0.1, 0.8, 1800, 1); T(170, 0, 0.14, 0.4, 'square', 80); break;
      case 'wind': H(0, 1.5, 0.5, 380, 2.5, 1100); H(0.3, 1.2, 0.3, 700, 4, 300); break;
      case 'quake': for (let i = 0; i < 7; i++) T(58 + ((i * 13) % 17), i * 0.11, 0.22, 0.5, 'sine', 38); H(0, 0.9, 0.5, 160, 0.7); break;
      case 'power': T(880, 0, 0.5, 0.2, 'sawtooth', 50); H(0, 0.09, 0.6, 4200, 2); break;
      case 'news': [784, 784, 1047].forEach((f, i) => T(f, i * 0.12, 0.16, 0.16, 'square')); break;
      case 'turn': T(587, 0, 0.1, 0.1, 'sine'); T(880, 0.08, 0.16, 0.1, 'sine'); break;
      case 'broke': [392, 370, 349, 262].forEach((f, i) => T(f, i * 0.22, 0.34, 0.22, 'sawtooth', f * 0.94)); break;
      case 'win': [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { T(f, i * 0.13, 0.3, 0.2); T(f * 1.26, i * 0.13, 0.3, 0.1); }); break;
    }
  }

  /** 느긋한 여행 음악: 우쿨렐레 풍 반주와 실로폰 */
  private compose(): void {
    const c = this.ctx!;
    if (c.state !== 'running') return;
    if (this.when < c.currentTime) this.when = c.currentTime + 0.1;
    const chords = [[262, 330, 392, 440], [220, 262, 330, 392], [175, 262, 349, 440], [196, 247, 294, 392]];
    const tune = [659, 0, 784, 880, 0, 784, 659, 0, 587, 0, 659, 523, 0, 0, 0, 0, 698, 0, 880, 1047, 0, 880, 784, 0, 659, 587, 0, 523, 0, 0, 0, 0];
    while (this.when < c.currentTime + 0.5) {
      const at = this.when - c.currentTime;
      const b = this.beat;
      const ch = chords[Math.floor(b / 8) % 4];
      if (this.bgmOn) {
        if (b % 8 === 0) this.tone(ch[0] / 2, at, 0.7, 0.8, 'sine', ch[0] / 2, this.music);
        if (b % 4 === 2 || b % 8 === 5) ch.forEach((f, i) => this.tone(f, at + i * 0.012, 0.28, 0.22, 'triangle', f, this.music));
        const n = tune[b % 32];
        if (n && Math.floor(b / 64) % 2 === 0) this.tone(n, at, 0.5, 0.4, 'sine', n, this.music);
      }
      this.beat++;
      this.when += 0.24;
    }
  }
  stop(): void { clearInterval(this.timer); }
}
export const sound = new Sound();
