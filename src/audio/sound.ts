/**
 * Every sound is synthesized with the Web Audio API — no audio files,
 * no licensing questions. Audio is off until the visitor turns it on.
 */
export class Sound {
  enabled = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private purrGain!: GainNode;
  private purrLevel = 0;
  private beatTimer = 0;
  private beatStep = 0;
  private nextBeatTime = 0;

  private ensure() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.buildPurr(ctx);
    return ctx;
  }

  private noiseBuffer(ctx: AudioContext, seconds: number) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      // brown-ish noise: warmer than white noise
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    return buf;
  }

  /** purr = low noise, pulsed ~26 times a second, swelling with each breath */
  private buildPurr(ctx: AudioContext) {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 4);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const pulse = ctx.createGain();
    pulse.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 26;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 0.5;
    lfo.connect(lfoAmt).connect(pulse.gain);
    const breath = ctx.createGain();
    breath.gain.value = 0.7;
    const breathLfo = ctx.createOscillator();
    breathLfo.frequency.value = 0.42;
    const breathAmt = ctx.createGain();
    breathAmt.gain.value = 0.3;
    breathLfo.connect(breathAmt).connect(breath.gain);
    this.purrGain = ctx.createGain();
    this.purrGain.gain.value = 0;
    src.connect(lp).connect(pulse).connect(breath).connect(this.purrGain).connect(this.master);
    src.start();
    lfo.start();
    breathLfo.start();
  }

  async setEnabled(on: boolean) {
    this.enabled = on;
    if (on) {
      const ctx = this.ensure();
      if (ctx.state === 'suspended') await ctx.resume();
      this.purr(this.purrLevel);
    } else if (this.ctx) {
      this.purrGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.stopBeat();
      await this.ctx.suspend();
    }
  }

  purr(level: number) {
    this.purrLevel = level;
    if (!this.enabled || !this.ctx) return;
    this.purrGain.gain.setTargetAtTime(level * 0.55, this.ctx.currentTime, 0.35);
  }

  private tone(freqs: number[], dur: number, type: OscillatorType = 'sine', vol = 0.25, when = 0) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freqs[0], t);
    freqs.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + (dur * (i + 1)) / (freqs.length - 1)));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  play(name: 'boop' | 'pat' | 'hey' | 'chirp' | 'yawn') {
    if (!this.enabled) return;
    switch (name) {
      case 'boop':
        this.tone([880, 1320, 620], 0.16, 'sine', 0.22);
        break;
      case 'pat':
        this.tone([260, 120], 0.09, 'triangle', 0.25);
        break;
      case 'hey':
        this.tone([520, 760, 480], 0.22, 'triangle', 0.18);
        break;
      case 'chirp':
        // a little "mrrp?" trill
        this.tone([620, 900, 1250], 0.18, 'sine', 0.2);
        this.tone([1250, 980], 0.12, 'sine', 0.14, 0.17);
        break;
      case 'yawn':
        this.tone([520, 680, 300], 0.9, 'sine', 0.08);
        break;
    }
  }

  // ── DJ mode: a tiny synthesized 124 BPM groove ──

  startBeat() {
    if (!this.enabled || !this.ctx) return;
    this.stopBeat();
    this.beatStep = 0;
    this.nextBeatTime = this.ctx.currentTime + 0.05;
    this.beatTimer = window.setInterval(() => this.schedule(), 25);
  }

  stopBeat() {
    if (this.beatTimer) window.clearInterval(this.beatTimer);
    this.beatTimer = 0;
  }

  private schedule() {
    const ctx = this.ctx!;
    const sixteenth = 60 / 124 / 4;
    while (this.nextBeatTime < ctx.currentTime + 0.12) {
      const s = this.beatStep % 16;
      const t = this.nextBeatTime - ctx.currentTime;
      if (s % 4 === 0) this.kick(this.nextBeatTime);
      if (s % 4 === 2) this.hat(this.nextBeatTime, 0.09);
      if (s % 2 === 1) this.hat(this.nextBeatTime, 0.03);
      const arp = [0, 7, 12, 15, 12, 7, 3, 7];
      if (s % 2 === 0) {
        const bar = Math.floor(this.beatStep / 16) % 2;
        const root = bar ? 196 : 220;
        this.tone([root * Math.pow(2, arp[(s / 2) % 8] / 12)], sixteenth * 1.6, 'square', 0.045, t);
      }
      this.nextBeatTime += sixteenth;
      this.beatStep++;
    }
  }

  private kick(at: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    g.gain.setValueAtTime(0.55, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    o.connect(g).connect(this.master);
    o.start(at);
    o.stop(at + 0.32);
  }

  private hat(at: number, vol: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
    src.connect(hp).connect(g).connect(this.master);
    src.start(at);
  }
}
