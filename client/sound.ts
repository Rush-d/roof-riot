// Recordings from the game-sound-effects package. Others are heard from where they are, quieter than you.
const files = ['step1', 'step2', 'step3', 'jump1', 'jump2', 'land', 'hurt', 'hit', 'dash', 'disc', 'hook', 'chain', 'slam', 'clank', 'power', 'crate', 'swap', 'zap', 'snare', 'thunder', 'spring', 'horn', 'win', 'cheer', 'wind', 'block', 'click', 'lap', 'slide'];
export class Sound {
  private ctx?: AudioContext; private out!: GainNode; private buf = new Map<string, AudioBuffer>(); private windGain?: GainNode; muted = false; ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  constructor(private base: string) {}
  wake() {
    if (this.ctx) { this.ctx.resume(); return; } try { this.ctx = new AudioContext(); } catch { return; }
    this.out = this.ctx.createGain(); this.out.gain.value = this.muted ? 0 : .8; const c = this.ctx.createDynamicsCompressor(); this.out.connect(c).connect(this.ctx.destination);
    for (const f of files) fetch(this.base + 'sfx/' + f + '.mp3').then(r => r.arrayBuffer()).then(b => this.ctx!.decodeAudioData(b)).then(b => { this.buf.set(f, b); if (f === 'wind') this.wind(b); }).catch(() => {});
  }
  private wind(b: AudioBuffer) { const s = this.ctx!.createBufferSource(); s.buffer = b; s.loop = true; this.windGain = this.ctx!.createGain(); this.windGain.gain.value = 0; s.connect(this.windGain).connect(this.out); s.start(); }
  speed(v: number) { if (this.windGain) this.windGain.gain.setTargetAtTime(Math.min(.55, .05 + Math.max(0, v - 6) * .021), this.ctx!.currentTime, .15); }
  play(name: string, vol = 1, rate = 1, at?: { x: number; y: number; z: number }) {
    const b = this.buf.get(name); if (!b || !this.ctx) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (.95 + Math.random() * .1); let p: AudioNode = g;
    if (at) { const x = at.x - this.ear.x, y = at.y - this.ear.y, z = at.z - this.ear.z, d = Math.hypot(x, y, z); if (d > 55) return; vol *= .6 / (1 + d * d / 160); const pan = this.ctx.createStereoPanner(); pan.pan.value = Math.max(-.8, Math.min(.8, (x * this.ear.rx + z * this.ear.rz) / (d + 3))); g.connect(pan); p = pan; }
    g.gain.value = vol; s.connect(g); p.connect(this.out); s.start();
  }
  mute(m: boolean) { this.muted = m; if (this.ctx) this.out.gain.value = m ? 0 : .8; }
}
