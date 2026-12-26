export type SoundId =
  | 'sling'
  | 'clapper'
  | 'rat'
  | 'bird'
  | 'monkey'
  | 'boar'
  | 'elephant'
  | 'thief'
  | 'thud'
  | 'drum'
  | 'firebrand'
  | 'hoi'
  | 'mantra'
  | 'lamp'
  | 'dog'
  | 'cat'
  | 'repair'
  | 'fenceBreak'
  | 'star';

export type AmbienceId = 'day' | 'rain';

/**
 * Procedural Web Audio synthesizer generating organic village foley,
 * creature calls, firebrand whoosh, "Hoi!" shout, spirit mantra drone,
 * night lamp flare, guard dog bark, barn cat meow, repairs, and star chimes.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceStop: (() => void) | null = null;
  private currentAmbience: AmbienceId | null = null;
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.75;
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.22;
      this.ambienceGain.connect(this.masterGain);

      // 2-second white noise buffer
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      if (this.currentAmbience) {
        this.startAmbience(this.currentAmbience);
      }
    } catch {
      this.ctx = null;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.75, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  private dbToGain(db: number): number {
    return Math.pow(10, db / 20);
  }

  play(id: SoundId, db = 0, pitch = 1.0): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const vol = this.dbToGain(db);

    switch (id) {
      case 'sling': {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 2.4;
        filter.frequency.setValueAtTime(1600 * pitch, now);
        filter.frequency.exponentialRampToValueAtTime(320 * pitch, now + 0.14);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.65 * vol, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        src.connect(filter).connect(g).connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.18);
        break;
      }
      case 'clapper': {
        for (const offset of [0, 0.055, 0.12]) {
          const t = now + offset;
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.value = 8;
          bp.frequency.setValueAtTime((offset === 0 ? 1150 : 1420) * pitch, t);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.9 * vol * (offset === 0 ? 1 : 0.7), t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
          src.connect(bp).connect(g).connect(this.masterGain);
          src.start(t);
          src.stop(t + 0.12);

          const osc = this.ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(680 * pitch * (offset === 0.12 ? 1.15 : 1), t);
          osc.frequency.exponentialRampToValueAtTime(320 * pitch, t + 0.06);
          const og = this.ctx.createGain();
          og.gain.setValueAtTime(0.32 * vol, t);
          og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
          osc.connect(og).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.08);
        }
        break;
      }
      case 'thud': {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145 * pitch, now);
        osc.frequency.exponentialRampToValueAtTime(42 * pitch, now + 0.14);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.55 * vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      }
      case 'drum': {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(135 * pitch, now);
        osc.frequency.exponentialRampToValueAtTime(58 * pitch, now + 0.28);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.8 * vol, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.55);

        const slap = this.ctx.createBufferSource();
        slap.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900 * pitch, now);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.35 * vol, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        slap.connect(lp).connect(sg).connect(this.masterGain);
        slap.start(now);
        slap.stop(now + 0.1);
        break;
      }
      case 'bird': {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(2100 * pitch, now);
        osc.frequency.linearRampToValueAtTime(2950 * pitch, now + 0.07);
        osc.frequency.exponentialRampToValueAtTime(1450 * pitch, now + 0.22);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2300 * pitch;
        bp.Q.value = 3.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.35 * vol, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(bp).connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.25);
        break;
      }
      case 'rat': {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(3600 * pitch, now);
        osc.frequency.linearRampToValueAtTime(4800 * pitch, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(2900 * pitch, now + 0.13);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.28 * vol, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      case 'monkey': {
        for (const offset of [0, 0.11]) {
          const t = now + offset;
          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime((540 + offset * 400) * pitch, t);
          osc.frequency.exponentialRampToValueAtTime(280 * pitch, t + 0.09);
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1100 * pitch;
          bp.Q.value = 2.0;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.35 * vol, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
          osc.connect(bp).connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.11);
        }
        break;
      }
      case 'boar': {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(145 * pitch, now);
        osc.frequency.linearRampToValueAtTime(92 * pitch, now + 0.22);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 460 * pitch;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.42 * vol, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(lp).connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.28);
        break;
      }
      case 'thief': {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240 * pitch, now);
        osc.frequency.exponentialRampToValueAtTime(115 * pitch, now + 0.18);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.35 * vol, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.22);
        break;
      }
      case 'elephant': {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc2.type = 'square';
        osc1.frequency.setValueAtTime(210 * pitch, now);
        osc1.frequency.linearRampToValueAtTime(420 * pitch, now + 0.18);
        osc1.frequency.exponentialRampToValueAtTime(160 * pitch, now + 0.95);
        osc2.frequency.setValueAtTime(425 * pitch, now);
        osc2.frequency.linearRampToValueAtTime(840 * pitch, now + 0.18);
        osc2.frequency.exponentialRampToValueAtTime(325 * pitch, now + 0.95);

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 2.2;
        bp.frequency.setValueAtTime(750 * pitch, now);
        bp.frequency.linearRampToValueAtTime(1400 * pitch, now + 0.25);
        bp.frequency.exponentialRampToValueAtTime(480 * pitch, now + 0.95);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.45 * vol, now + 0.06);
        g.gain.setValueAtTime(0.38 * vol, now + 0.45);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

        osc1.connect(bp);
        osc2.connect(bp);
        bp.connect(g).connect(this.masterGain);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.02);
        osc2.stop(now + 1.02);
        break;
      }
      case 'firebrand': {
        // Whoosh + blazing burst
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.2;
        bp.frequency.setValueAtTime(320, now);
        bp.frequency.exponentialRampToValueAtTime(1800, now + 0.18);
        bp.frequency.exponentialRampToValueAtTime(420, now + 0.55);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.85 * vol, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        src.connect(bp).connect(g).connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.65);
        break;
      }
      case 'hoi': {
        // Energetic shout formant sweep
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190 * pitch, now);
        osc.frequency.exponentialRampToValueAtTime(430 * pitch, now + 0.1);
        osc.frequency.exponentialRampToValueAtTime(220 * pitch, now + 0.45);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 3.2;
        bp.frequency.setValueAtTime(620, now);
        bp.frequency.linearRampToValueAtTime(1550, now + 0.14);
        bp.frequency.linearRampToValueAtTime(980, now + 0.44);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.68 * vol, now + 0.04);
        g.gain.setValueAtTime(0.55 * vol, now + 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.connect(bp).connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.52);
        break;
      }
      case 'mantra': {
        // Resonant harmonic chant chord
        const freqs = [174, 261, 348, 522];
        freqs.forEach((f, idx) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f * pitch, now);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime((0.22 / (idx + 1)) * vol, now + 0.35);
          g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
          osc.connect(g).connect(this.masterGain);
          osc.start(now);
          osc.stop(now + 2.15);
        });
        break;
      }
      case 'lamp': {
        // Bright warm oil flare chime
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(720 * pitch, now);
        osc.frequency.exponentialRampToValueAtTime(1240 * pitch, now + 0.16);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.28 * vol, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.24);
        break;
      }
      case 'dog': {
        // Double bark
        for (const offset of [0, 0.17]) {
          const t = now + offset;
          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime((offset === 0 ? 360 : 390) * pitch, t);
          osc.frequency.exponentialRampToValueAtTime(185 * pitch, t + 0.12);
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 780 * pitch;
          bp.Q.value = 2.0;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.45 * vol, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(bp).connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.15);
        }
        break;
      }
      case 'cat': {
        // Quick sharp meow
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(640 * pitch, now);
        osc.frequency.linearRampToValueAtTime(980 * pitch, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.26);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.26 * vol, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
      }
      case 'repair': {
        // Wood hammer double tap
        for (const offset of [0, 0.1]) {
          const t = now + offset;
          const osc = this.ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime((offset === 0 ? 290 : 350) * pitch, t);
          osc.frequency.exponentialRampToValueAtTime(120 * pitch, t + 0.07);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.4 * vol, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
          osc.connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.1);
        }
        break;
      }
      case 'fenceBreak': {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.6;
        bp.frequency.setValueAtTime(850, now);
        bp.frequency.exponentialRampToValueAtTime(190, now + 0.32);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.75 * vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        src.connect(bp).connect(g).connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.38);
        break;
      }
      case 'star': {
        // Bright chime triad
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((n, i) => {
          if (!this.ctx || !this.masterGain) return;
          const t = now + i * 0.09;
          const osc = this.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(n * pitch, t);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.28 * vol, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
          osc.connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.45);
        });
        break;
      }
    }
  }

  setAmbience(id: AmbienceId): void {
    if (this.currentAmbience === id && this.ambienceStop) return;
    this.currentAmbience = id;
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    this.startAmbience(id);
  }

  private startAmbience(id: AmbienceId): void {
    if (this.ambienceStop) {
      this.ambienceStop();
      this.ambienceStop = null;
    }
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (id === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.55;
      g.gain.value = 0.55;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      filter.Q.value = 0.7;
      g.gain.value = 0.22;
    }

    src.connect(filter).connect(g).connect(this.ambienceGain);
    src.start();
    this.ambienceStop = () => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    };
  }

  dispose(): void {
    if (this.ambienceStop) {
      this.ambienceStop();
      this.ambienceStop = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
