// Chrono Maze — tiny synthesized sound kit. No audio files: every cue is
// a WebAudio oscillator shaped by an envelope, so the game stays a few
// kilobytes and works offline. The context is created on first user
// gesture, as browsers require.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  tone(freq, seconds, options) {
    if (this.muted || !this.ensure()) return;
    const opts = options || {};
    const t0 = this.ctx.currentTime + (opts.delay || 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.slideTo), t0 + seconds);
    }
    const peak = opts.volume || 0.16;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  step() {
    this.tone(190 + Math.random() * 40, 0.05, { type: "triangle", volume: 0.035 });
  }

  bump() {
    this.tone(95, 0.09, { type: "square", volume: 0.05, slideTo: 60 });
  }

  shard() {
    this.tone(1180, 0.14, { volume: 0.12 });
    this.tone(1760, 0.2, { volume: 0.1, delay: 0.06 });
  }

  keyTaken(count) {
    const base = 520 + count * 130;
    this.tone(base, 0.22, { type: "triangle", volume: 0.18 });
    this.tone(base * 1.5, 0.3, { type: "triangle", volume: 0.16, delay: 0.09 });
    this.tone(base * 2, 0.42, { volume: 0.13, delay: 0.18 });
  }

  gateOpen() {
    for (const [i, f] of [392, 523, 659, 784].entries()) {
      this.tone(f, 0.5, { type: "triangle", volume: 0.15, delay: i * 0.11 });
    }
  }

  caught() {
    this.tone(330, 0.4, { type: "sawtooth", volume: 0.14, slideTo: 82 });
    this.tone(165, 0.45, { type: "square", volume: 0.07, slideTo: 55, delay: 0.03 });
  }

  alarm() {
    this.tone(880, 0.1, { type: "square", volume: 0.05 });
  }

  levelClear() {
    for (const [i, f] of [523, 659, 784, 1046].entries()) {
      this.tone(f, 0.42, { type: "triangle", volume: 0.16, delay: i * 0.1 });
    }
  }

  gameOver() {
    for (const [i, f] of [392, 330, 262, 196].entries()) {
      this.tone(f, 0.55, { type: "triangle", volume: 0.15, delay: i * 0.16 });
    }
  }

  victory() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((f, i) => {
      this.tone(f, 0.5, { type: "triangle", volume: 0.16, delay: i * 0.13 });
    });
  }
}
