/**
 * AuroraSynth — every sound in the game, synthesised in the browser with the Web Audio API.
 *
 * The game ships no audio files at all: each effect below is built from oscillators, a noise buffer
 * generated at startup, filters and gain envelopes, so the whole soundtrack costs zero bytes of
 * asset and zero network requests. Pops are a pentatonic scale that climbs with the chain, so a big
 * clear literally plays a rising melody; the Fusion boom is filtered noise over a falling sine; Arc
 * Lightning is a bandpassed saw sweep; Prism is a detuned shimmer arpeggio.
 *
 * The context is created lazily on the first real gesture, as browsers require, and every entry
 * point is a no-op when audio is unavailable (a headless screenshot run, or a muted player).
 */

/** A pentatonic ladder, in Hz: pops walk up it as a chain resolves, so chains sound like music. */
const POP_LADDER = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

/** The stage-clear fanfare, as scale degrees in Hz. */
const FANFARE = [523.25, 659.25, 783.99, 1046.5, 1318.51];

/** Build the synth. Nothing is allocated until `unlock()` is called from a user gesture. */
export function createAuroraSynth() {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let available = true;

  /** Create the audio graph on first use: a master gain with a gentle limiter-ish compressor. */
  function ensureContext() {
    if (context !== null || !available) return context;
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (Context === undefined) {
      available = false;
      return null;
    }
    try {
      context = new Context();
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 7;
      master = context.createGain();
      master.gain.value = 0.55;
      master.connect(compressor);
      compressor.connect(context.destination);
      noiseBuffer = createNoiseBuffer(context);
    } catch {
      available = false;
      context = null;
    }
    return context;
  }

  /** Two seconds of white noise, reused by every percussive effect. */
  function createNoiseBuffer(ctx) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Whether a sound may play right now. */
  function ready() {
    return !muted && available && ensureContext() !== null && context.state !== 'suspended';
  }

  /**
   * One shaped oscillator voice: `type` wave, an optional frequency glide, and an
   * attack/decay envelope. Every melodic sound in the game is one or more of these.
   */
  function playVoice({ type = 'sine', frequency, glideTo = null, gain = 0.3, attack = 0.005, decay = 0.25, delay = 0, detune = 0, filter = null }) {
    if (!ready()) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.detune.value = detune;
    if (glideTo !== null) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), start + decay);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    let tail = envelope;
    if (filter !== null) {
      const node = context.createBiquadFilter();
      node.type = filter.type;
      node.frequency.value = filter.frequency;
      node.Q.value = filter.q ?? 1;
      envelope.connect(node);
      tail = node;
    }
    oscillator.connect(envelope);
    tail.connect(master);
    oscillator.start(start);
    oscillator.stop(start + attack + decay + 0.05);
  }

  /** One shaped burst of the noise buffer through a filter: every impact sound uses this. */
  function playNoise({ gain = 0.3, decay = 0.2, delay = 0, type = 'bandpass', frequency = 1200, sweepTo = null, q = 1 }) {
    if (!ready()) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.setValueAtTime(frequency, start);
    node.Q.value = q;
    if (sweepTo !== null) node.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), start + decay);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    source.connect(node);
    node.connect(envelope);
    envelope.connect(master);
    source.start(start);
    source.stop(start + decay + 0.05);
  }

  return {
    /** Resume the context from a click or key press, as browser autoplay rules require. */
    unlock() {
      const ctx = ensureContext();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Silence or restore every sound. */
    setMuted(flag) {
      muted = flag;
      if (master !== null) master.gain.value = flag ? 0 : 0.55;
    },
    isMuted: () => muted,

    /** The cannon firing: a wooden thump with a pressurised hiss. */
    playLaunchThump() {
      playVoice({ type: 'triangle', frequency: 196, glideTo: 88, gain: 0.26, decay: 0.16 });
      playNoise({ gain: 0.12, decay: 0.07, frequency: 2400, sweepTo: 700, q: 0.8 });
    },
    /** One orb popping; `step` is its place in the chain and walks up the pentatonic ladder. */
    playOrbPop(step) {
      const frequency = POP_LADDER[Math.min(POP_LADDER.length - 1, step)];
      playVoice({ type: 'sine', frequency, glideTo: frequency * 1.6, gain: 0.2, attack: 0.004, decay: 0.16 });
      playNoise({ gain: 0.07, decay: 0.05, frequency: frequency * 3, q: 3 });
    },
    /** The bell that rewards a combo streak, brighter the longer the streak runs. */
    playComboChime(streak) {
      const base = 523.25 * (1 + Math.min(6, streak) * 0.12);
      playVoice({ type: 'sine', frequency: base, gain: 0.18, decay: 0.5 });
      playVoice({ type: 'sine', frequency: base * 2.01, gain: 0.09, decay: 0.42, delay: 0.015 });
      playVoice({ type: 'sine', frequency: base * 3.02, gain: 0.05, decay: 0.3, delay: 0.03 });
    },
    /** A Fusion Bomb: sub-bass drop under a wide noise blast. */
    playFusionBoom() {
      playVoice({ type: 'sine', frequency: 160, glideTo: 36, gain: 0.42, decay: 0.6 });
      playNoise({ gain: 0.3, decay: 0.45, type: 'lowpass', frequency: 1800, sweepTo: 180, q: 0.7 });
      playNoise({ gain: 0.12, decay: 0.12, frequency: 4200, sweepTo: 900, q: 1.2 });
    },
    /** Arc Lightning: a bandpassed saw sweep that cracks and sizzles. */
    playArcZap() {
      playVoice({ type: 'sawtooth', frequency: 1400, glideTo: 220, gain: 0.2, decay: 0.26, filter: { type: 'bandpass', frequency: 1800, q: 4 } });
      playNoise({ gain: 0.22, decay: 0.22, frequency: 3600, sweepTo: 1200, q: 2.4 });
    },
    /** A Prism orb taking a colour: a detuned four-note shimmer. */
    playPrismShimmer() {
      for (let index = 0; index < 4; index += 1) {
        playVoice({ type: 'triangle', frequency: 659.25 * (1 + index * 0.25), gain: 0.12, decay: 0.42, delay: index * 0.045, detune: index % 2 === 0 ? -8 : 8 });
      }
    },
    /** Orbs falling free of the ceiling: a soft descending whoosh. */
    playAvalancheRush(count) {
      playNoise({ gain: 0.14 + Math.min(0.16, count * 0.01), decay: 0.5, type: 'lowpass', frequency: 2600, sweepTo: 320, q: 0.6 });
      playVoice({ type: 'triangle', frequency: 330, glideTo: 110, gain: 0.14, decay: 0.5 });
    },
    /** The ceiling grinding down one row: the game's tension cue. */
    playCeilingGrind() {
      playNoise({ gain: 0.2, decay: 0.55, type: 'lowpass', frequency: 420, sweepTo: 110, q: 1.4 });
      playVoice({ type: 'sawtooth', frequency: 68, glideTo: 44, gain: 0.16, decay: 0.5, filter: { type: 'lowpass', frequency: 300 } });
    },
    /** Stage cleared: a rising bell arpeggio with a shimmering tail. */
    playStageFanfare() {
      for (let index = 0; index < FANFARE.length; index += 1) {
        playVoice({ type: 'sine', frequency: FANFARE[index], gain: 0.22, decay: 0.55, delay: index * 0.09 });
        playVoice({ type: 'sine', frequency: FANFARE[index] * 2, gain: 0.08, decay: 0.4, delay: index * 0.09 + 0.01 });
      }
      playNoise({ gain: 0.08, decay: 0.9, type: 'highpass', frequency: 3000, delay: 0.3 });
    },
    /** The reactor breaching: a two-tone alarm falling away into noise. */
    playBreachAlarm() {
      playVoice({ type: 'square', frequency: 220, glideTo: 92, gain: 0.2, decay: 0.7, filter: { type: 'lowpass', frequency: 900 } });
      playVoice({ type: 'square', frequency: 164, glideTo: 62, gain: 0.16, decay: 0.8, delay: 0.18, filter: { type: 'lowpass', frequency: 700 } });
      playNoise({ gain: 0.16, decay: 0.8, type: 'lowpass', frequency: 900, sweepTo: 120 });
    },
    /** A menu move or selection: a dry little click. */
    playUiBlip(up = true) {
      playVoice({ type: 'square', frequency: up ? 740 : 540, glideTo: up ? 980 : 420, gain: 0.08, decay: 0.07, filter: { type: 'lowpass', frequency: 2600 } });
    },
    /** The orb swap between cannon and hold slot. */
    playSwapWhoosh() {
      playNoise({ gain: 0.12, decay: 0.16, type: 'bandpass', frequency: 900, sweepTo: 2400, q: 1.6 });
    },
  };
}
