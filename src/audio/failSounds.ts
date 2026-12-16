/**
 * Failure sounds (REQ-FAIL-013; Phase 4 design §12): pop, crackle and snap once per
 * failure, and a sizzle looped while a battery is overloaded. Synthesized with Web Audio
 * like the continuity beep; muted by the shared mute; nothing before the first gesture.
 * The sound for a kind comes from its FailureDef, so this module knows no parts.
 */
export type FailSound = 'pop' | 'crackle' | 'snap' | 'sizzle';

export interface FailSynth {
  play(sound: FailSound): void;
  sizzle(on: boolean): void;
}

export interface FailSounds {
  /** Plays the sound of each new failure. */
  failed(sounds: readonly FailSound[]): void;
  /** Sizzle while any battery is overloaded. */
  setSizzle(on: boolean): void;
}

export function createFailSounds(opts: {
  synth: () => FailSynth;
  muted: () => boolean;
  unlocked: () => boolean;
}): FailSounds {
  let synth: FailSynth | null = null;
  let sizzling = false;
  const allowed = () => !opts.muted() && opts.unlocked();
  return {
    failed(sounds) {
      if (!allowed()) return;
      synth ??= opts.synth();
      for (const s of sounds) synth.play(s);
    },
    setSizzle(on) {
      const want = on && allowed();
      if (want === sizzling) return;
      synth ??= opts.synth();
      synth.sizzle(want);
      sizzling = want;
    },
  };
}

/** Web Audio synth, created lazily. */
export function webAudioFailSynth(): FailSynth {
  let ctx: AudioContext | null = null;
  let loop: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  const audio = () => {
    ctx ??= new AudioContext();
    void ctx.resume();
    return ctx;
  };
  const noise = (c: AudioContext, seconds: number) => {
    const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    return src;
  };
  /** A filtered noise burst with a fast decay. */
  const burst = (
    c: AudioContext,
    at: number,
    length: number,
    filter: BiquadFilterType,
    freq: number,
    peak: number,
  ) => {
    const src = noise(c, length);
    const f = c.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(f).connect(g).connect(c.destination);
    src.start(at);
  };
  return {
    play(sound) {
      const c = audio();
      const t = c.currentTime;
      if (sound === 'pop') {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.frequency.setValueAtTime(700, t);
        osc.frequency.exponentialRampToValueAtTime(70, t + 0.12);
        g.gain.setValueAtTime(0.25, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.16);
        burst(c, t, 0.06, 'lowpass', 2500, 0.2);
      } else if (sound === 'crackle') {
        for (let k = 0; k < 7; k++)
          burst(c, t + Math.random() * 0.3, 0.015, 'highpass', 1500, 0.15 + Math.random() * 0.1);
      } else if (sound === 'snap') {
        burst(c, t, 0.025, 'highpass', 3000, 0.35);
      } else {
        burst(c, t, 0.3, 'bandpass', 4000, 0.08);
      }
    },
    sizzle(on) {
      if (on && !loop) {
        const c = audio();
        const src = noise(c, 1);
        src.loop = true;
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 4500;
        f.Q.value = 0.7;
        const gain = c.createGain();
        gain.gain.setValueAtTime(0, c.currentTime);
        gain.gain.linearRampToValueAtTime(0.04, c.currentTime + 0.2);
        src.connect(f).connect(gain).connect(c.destination);
        src.start();
        loop = { src, gain };
      } else if (!on && loop && ctx) {
        const { src, gain } = loop;
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);
        src.stop(ctx.currentTime + 0.35);
        loop = null;
      }
    },
  };
}
