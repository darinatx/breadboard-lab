/** Continuity beep (REQ-INS-009; design §11): 2 kHz square wave at gain 0.05. */
export interface Beeper {
  set(on: boolean): void;
}

export interface ToneMaker {
  start(): void;
  stop(): void;
}

/** Plays while `on` and not muted; never before the first user gesture. */
export function createBeeper(opts: {
  tone: () => ToneMaker;
  muted: () => boolean;
  unlocked: () => boolean;
}): Beeper {
  let tone: ToneMaker | null = null;
  let playing = false;
  return {
    set(on) {
      const want = on && !opts.muted() && opts.unlocked();
      if (want === playing) return;
      tone ??= opts.tone();
      if (want) tone.start();
      else tone.stop();
      playing = want;
    },
  };
}

/** Web Audio tone, created lazily. */
export function webAudioTone(): ToneMaker {
  let ctx: AudioContext | null = null;
  let osc: OscillatorNode | null = null;
  return {
    start() {
      ctx ??= new AudioContext();
      void ctx.resume();
      osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2000;
      gain.gain.value = 0.05;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
    },
    stop() {
      osc?.stop();
      osc?.disconnect();
      osc = null;
    },
  };
}
