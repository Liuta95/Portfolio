// All sound is synthesised, so there are no audio files to load.
const A = 220;
const SCALE = [0, 2, 3, 6, 7, 9, 10]; // Ukrainian Dorian
const TUNE = [4, null, 4, 5, 4, 3, 2, null, 3, null, 3, 4, 3, 2, 0, null, 2, null, 4, 7, 6, 5, 4, null, 3, 4, 3, 2, 1, 1, 0, null];
const BASS = [0, 0, 4, 4, 0, 0, 4, 0];
const note = (degree, octave = 0) => A * 2 ** ((SCALE[((degree % 7) + 7) % 7] + 12 * (Math.floor(degree / 7) + octave)) / 12);

export class Sound {
  constructor() { this.muted = localStorage.getItem('smachnoho-muted') === '1'; this.step = 0; this.next = 0; this.playing = false; this.fast = false; }

  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.5;
      this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.3;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.ctx.resume();
  }

  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('smachnoho-muted', this.muted ? '1' : '0');
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  tone(freq, { at = this.ctx.currentTime, length = 0.12, type = 'triangle', gain = 0.2, to } = {}) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + length);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(this.out);
    o.start(at); o.stop(at + length + 0.02);
  }

  hiss(freq, length, gain, at = this.ctx.currentTime) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    s.connect(f).connect(g).connect(this.out);
    s.start(at); s.stop(at + length);
  }

  play(type) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const run = (notes, gap, opts) => notes.forEach((n, i) => this.tone(note(n, 1), { at: now + i * gap, ...opts }));
    if (type === 'pick') this.tone(420, { to: 640, length: 0.08 });
    if (type === 'drop') this.tone(300, { to: 190, length: 0.09 });
    if (type === 'chop') { this.hiss(1900, 0.06, 0.5); this.tone(170, { length: 0.05 }); }
    if (type === 'chopped') this.tone(880, { length: 0.14 });
    if (type === 'splash') this.hiss(900, 0.22, 0.5);
    if (type === 'plate') run([2, 4], 0.06);
    if (type === 'smetana') this.tone(240, { to: 520, length: 0.16, type: 'sine', gain: 0.3 });
    if (type === 'ready') run([7, 7], 0.13, { length: 0.22 });
    if (type === 'serve') run([0, 2, 4, 7, 9], 0.07, { length: 0.3 });
    if (type === 'order') run([4, 7], 0.09, { gain: 0.1 });
    if (type === 'no') this.tone(150, { length: 0.14, type: 'square', gain: 0.08 });
    if (type === 'missed' || type === 'burnt') run([2, 1, 0], 0.11, { type: 'sawtooth', gain: 0.07, length: 0.2 });
    if (type === 'bin') this.hiss(400, 0.16, 0.5);
    if (type === 'dash') this.hiss(1200, 0.14, 0.2);
    if (type === 'over') run([7, 4, 2, 0], 0.16, { length: 0.5 });
  }

  // Call every frame. Schedules the next few notes of the tune.
  music() {
    if (!this.ctx || !this.playing) return;
    const beat = this.fast ? 0.135 : 0.17, now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.2) {
      const i = this.step++ % TUNE.length;
      if (TUNE[i] !== null) this.tone(note(TUNE[i], 1), { at: this.next, length: 0.26, gain: 0.07 });
      if (i % 4 === 0) this.tone(note(BASS[i / 4], -1), { at: this.next, length: 0.24, gain: 0.16 });
      if (i % 4 === 2) { this.tone(note(2), { at: this.next, length: 0.1, gain: 0.04 }); this.tone(note(4), { at: this.next, length: 0.1, gain: 0.04 }); }
      this.next += beat;
    }
  }
}
