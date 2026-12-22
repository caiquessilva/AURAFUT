// Original "Aura Farming" Cinematic Stadium Phonk & Brass Walkout Anthem (Web Audio API).
// 100% pure instrumental, zero copyrighted audio, zero external downloads (works offline/PWA).
// Crafted in D Phrygian / Harmonic Minor at 122 BPM with:
//   - Massive tunnel sub-drop + cinema brass braams
//   - Wide haunting stadium choir/string swells (formant filtered)
//   - Saturated gliding 808 bass (audible on iPhone/Android speakers & booming on headphones)
//   - Punchy layered kick, crack snare/clap, crashing stadium cymbals & rolling trap hi-hats
//   - Hypnotic portamento aura lead riff + heroic upper-octave climax counter-melody

export const INTRO_DURATION_SECONDS = 32;

export interface ActiveIntroSession {
  stop: () => void;
  resume: () => void;
  setMuted: (muted: boolean) => void;
}

// 122 BPM: energetic walkout hype with heavy swagger bounce
const BPM = 122;
const BEAT_SEC = 60 / BPM; // ~0.4918s
const SIXTEENTH_SEC = BEAT_SEC / 4; // ~0.1229s
const BAR_SEC = BEAT_SEC * 4; // ~1.9672s
const LOOP_BARS = 8; // ~15.74s seamless anthem cycle

// D Harmonic Minor / D Phrygian notes (chosen so bass hits hard on both phones & subwoofers)
const N = {
  // Bass / 808 roots (D2–D3 sweet spot + A1/Bb1 weight)
  A1: 55.0,
  Bb1: 58.27,
  C2: 65.41,
  Cs2: 69.3,
  D2: 73.42,
  Eb2: 77.82,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  Cs3: 138.59,
  D3: 146.83,
  Eb3: 155.56,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  Cs4: 277.18,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  Cs5: 554.37,
  D5: 587.33,
  Eb5: 622.25,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  D6: 1174.66,
} as const;

// 8-bar epic walkout harmonic progression: Dm -> Dm -> Bb -> A7 -> Dm -> Eb -> Gm -> A7(b9)
const BAR_BASS: number[] = [
  N.D2, N.D2,
  N.Bb1, N.A1,
  N.D2, N.Eb2,
  N.G2, N.A2,
];

// Wide power chords for brass braams & choir pads
const BAR_CHORDS: number[][] = [
  [N.D3, N.A3, N.D4],
  [N.D3, N.F3, N.A3, N.D4],
  [N.Bb2, N.F3, N.Bb3, N.D4],
  [N.A2, N.E4, N.A3, N.Cs4],
  [N.D3, N.A3, N.D4, N.F4],
  [N.Eb3, N.Bb3, N.Eb4],
  [N.G2, N.D3, N.G3, N.Bb3],
  [N.A2, N.E4, N.Cs4, N.Bb3],
];

// Iconic hook motifs: [step16, freq, lengthSteps, accent, glideFromFreq?]
type LeadNote = [number, number, number, number, number?];

const HOOK_A: LeadNote[] = [
  [0, N.D5, 2.2, 1.0],
  [3, N.F5, 1.3, 0.88, N.E5],
  [6, N.E5, 1.8, 0.94],
  [8, N.D5, 2.0, 1.0, N.Eb5],
  [11, N.A4, 1.5, 0.9],
  [14, N.Bb4, 1.8, 0.92, N.A4],
];

const HOOK_B: LeadNote[] = [
  [0, N.A4, 2.0, 0.96],
  [2, N.D5, 1.8, 1.0, N.Cs5],
  [5, N.F5, 1.6, 0.94],
  [8, N.Eb5, 2.2, 1.0, N.D5],
  [12, N.D5, 1.6, 0.92],
  [14, N.Cs5, 2.0, 1.0, N.D5],
];

const HOOK_CLIMAX: LeadNote[] = [
  [0, N.F5, 2.0, 1.05, N.D5],
  [3, N.G5, 1.4, 0.96],
  [6, N.A5, 2.2, 1.08, N.G5],
  [9, N.F5, 1.6, 0.94],
  [12, N.E5, 1.6, 0.96],
  [14, N.D5, 2.0, 1.05, N.Eb5],
];

const HOOK_TURNAROUND: LeadNote[] = [
  [0, N.A5, 2.0, 1.08, N.G5],
  [3, N.F5, 1.4, 0.96],
  [6, N.E5, 1.8, 1.0],
  [8, N.Cs5, 2.0, 1.04, N.D5],
  [11, N.A4, 1.4, 0.92],
  [13, N.Cs5, 1.3, 0.98],
  [15, N.E5, 1.5, 1.04],
];

function createSaturationCurve(amount = 3.0): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const norm = Math.tanh(amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * amount) / norm;
  }
  return curve;
}

function createNoiseBuffer(ctx: AudioContext, seconds = 2.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createStadiumReverbBuffer(
  ctx: AudioContext,
  seconds = 2.6,
  decay = 2.7
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const preFade = Math.min(1, i / (ctx.sampleRate * 0.022));
      // Slight stereo decorrelation for wide arena size
      data[i] = (Math.random() * 2 - 1) * env * preFade;
    }
  }
  return buffer;
}

export function startUndergroundIntroAudio(
  _onEnded?: () => void
): ActiveIntroSession | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext;
  try {
    ctx = new AudioCtx();
  } catch {
    return null;
  }

  let closed = false;
  let isMuted = false;
  let schedulerTimer: number | null = null;

  const noiseBuffer = createNoiseBuffer(ctx, 2.0);
  const masterClipCurve = createSaturationCurve(2.2);
  const bassDriveCurve = createSaturationCurve(4.8);
  const brassDriveCurve = createSaturationCurve(2.9);

  // Target gain loud enough to feel epic without clipping
  const TARGET_GAIN = 0.66;

  // Master Chain: Sub-Cleanup HPF -> Presence Polish Shelf -> Glue Compressor -> Soft Clipper -> Master Gain
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  masterGain.connect(ctx.destination);

  const limiter = ctx.createWaveShaper();
  limiter.curve = masterClipCurve;
  limiter.oversample = '2x';
  limiter.connect(masterGain);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, ctx.currentTime);
  compressor.knee.setValueAtTime(12, ctx.currentTime);
  compressor.ratio.setValueAtTime(5.0, ctx.currentTime);
  compressor.attack.setValueAtTime(0.005, ctx.currentTime);
  compressor.release.setValueAtTime(0.16, ctx.currentTime);
  compressor.connect(limiter);

  const presenceShelf = ctx.createBiquadFilter();
  presenceShelf.type = 'peaking';
  presenceShelf.frequency.setValueAtTime(2600, ctx.currentTime);
  presenceShelf.Q.setValueAtTime(0.9, ctx.currentTime);
  presenceShelf.gain.setValueAtTime(2.6, ctx.currentTime);
  presenceShelf.connect(compressor);

  const subCleanHpf = ctx.createBiquadFilter();
  subCleanHpf.type = 'highpass';
  subCleanHpf.frequency.setValueAtTime(30, ctx.currentTime);
  subCleanHpf.Q.setValueAtTime(0.7, ctx.currentTime);
  subCleanHpf.connect(presenceShelf);

  // Sidechained ducking bus (gives that unmistakable modern pump on every kick)
  const duckBus = ctx.createGain();
  duckBus.gain.setValueAtTime(1.0, ctx.currentTime);
  duckBus.connect(subCleanHpf);

  // Direct punch bus for kick, 808, snare, claps, hats
  const drumBus = ctx.createGain();
  drumBus.gain.setValueAtTime(0.98, ctx.currentTime);
  drumBus.connect(subCleanHpf);

  // Massive Stadium Reverb Send
  const reverb = ctx.createConvolver();
  reverb.buffer = createStadiumReverbBuffer(ctx, 2.5, 2.65);
  const reverbHpf = ctx.createBiquadFilter();
  reverbHpf.type = 'highpass';
  reverbHpf.frequency.setValueAtTime(190, ctx.currentTime);
  const reverbLpf = ctx.createBiquadFilter();
  reverbLpf.type = 'lowpass';
  reverbLpf.frequency.setValueAtTime(3400, ctx.currentTime);
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.setValueAtTime(0.36, ctx.currentTime);

  reverb.connect(reverbHpf);
  reverbHpf.connect(reverbLpf);
  reverbLpf.connect(reverbReturn);
  reverbReturn.connect(duckBus);

  // Wide Stereo Dotted-8th Echo Send for Lead & Bell
  const delayL = ctx.createDelay(1.0);
  delayL.delayTime.setValueAtTime(BEAT_SEC * 0.75, ctx.currentTime);
  const delayR = ctx.createDelay(1.0);
  delayR.delayTime.setValueAtTime(BEAT_SEC * 0.5, ctx.currentTime);
  const delayFbL = ctx.createGain();
  delayFbL.gain.setValueAtTime(0.34, ctx.currentTime);
  const delayFbR = ctx.createGain();
  delayFbR.gain.setValueAtTime(0.28, ctx.currentTime);
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'bandpass';
  delayFilter.frequency.setValueAtTime(1550, ctx.currentTime);
  delayFilter.Q.setValueAtTime(0.75, ctx.currentTime);
  const delayReturn = ctx.createGain();
  delayReturn.gain.setValueAtTime(0.24, ctx.currentTime);

  const hasStereoPanner = typeof ctx.createStereoPanner === 'function';
  const delayIn = ctx.createGain();
  delayIn.connect(delayFilter);
  delayFilter.connect(delayL);
  delayFilter.connect(delayR);
  delayL.connect(delayFbL);
  delayFbL.connect(delayR);
  delayR.connect(delayFbR);
  delayFbR.connect(delayL);

  if (hasStereoPanner) {
    const panL = ctx.createStereoPanner();
    panL.pan.setValueAtTime(-0.55, ctx.currentTime);
    const panR = ctx.createStereoPanner();
    panR.pan.setValueAtTime(0.55, ctx.currentTime);
    delayL.connect(panL);
    delayR.connect(panR);
    panL.connect(delayReturn);
    panR.connect(delayReturn);
  } else {
    delayL.connect(delayReturn);
    delayR.connect(delayReturn);
  }
  delayReturn.connect(duckBus);

  // Instant energetic fade-in
  const startBase = ctx.currentTime + 0.04;
  masterGain.gain.linearRampToValueAtTime(TARGET_GAIN, startBase + 0.25);

  const duckAt = (time: number, depth = 0.4, recover = 0.2) => {
    duckBus.gain.cancelScheduledValues(time);
    duckBus.gain.setValueAtTime(1.0, time);
    duckBus.gain.linearRampToValueAtTime(depth, time + 0.012);
    duckBus.gain.exponentialRampToValueAtTime(1.0, time + recover);
  };

  // === INSTRUMENTS ===

  // 1. Chest-punch Stadium Kick + mobile click transient
  const playKick = (time: number, velocity = 1.0) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(162, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.075);
    osc.frequency.exponentialRampToValueAtTime(36, time + 0.22);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.82 * velocity, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);

    const click = ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(420, time);
    click.frequency.exponentialRampToValueAtTime(95, time + 0.022);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.32 * velocity, time);
    cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);

    osc.connect(g);
    g.connect(drumBus);
    click.connect(cg);
    cg.connect(drumBus);

    osc.start(time);
    osc.stop(time + 0.32);
    click.start(time);
    click.stop(time + 0.038);

    duckAt(time, 0.38, 0.21);
  };

  // 2. Massive Tunnel Sub-Boom Impact (opening & drop moments)
  const playImpactBoom = (time: number, freq: number = N.D2) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.8, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, time + 0.9);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.7, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 1.35);

    const crash = ctx.createBufferSource();
    crash.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3200, time);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, time);
    cg.gain.linearRampToValueAtTime(0.24, time + 0.008);
    cg.gain.exponentialRampToValueAtTime(0.0001, time + 1.25);

    osc.connect(g);
    g.connect(drumBus);
    crash.connect(hp);
    hp.connect(cg);
    cg.connect(duckBus);
    cg.connect(reverb);

    osc.start(time);
    osc.stop(time + 1.4);
    crash.start(time);
    crash.stop(time + 1.3);
  };

  // 3. Aggressive Saturated 808 Bass with Glide (booms on headphones, snarls on phone speakers)
  const play808 = (
    time: number,
    freq: number,
    dur: number,
    glideFrom?: number,
    velocity = 1.0
  ) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(glideFrom ?? freq, time);
    if (glideFrom) {
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.08);
    }

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(glideFrom ?? freq, time);
    if (glideFrom) {
      sub.frequency.exponentialRampToValueAtTime(freq, time + 0.08);
    }

    const drive = ctx.createWaveShaper();
    drive.curve = bassDriveCurve;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + dur * 0.85);
    lp.Q.setValueAtTime(1.4, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.38 * velocity, time + 0.015);
    g.gain.setValueAtTime(0.32 * velocity, time + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, time);
    subGain.gain.linearRampToValueAtTime(0.46 * velocity, time + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(drive);
    drive.connect(lp);
    lp.connect(g);
    g.connect(drumBus);

    sub.connect(subGain);
    subGain.connect(drumBus);

    osc.start(time);
    osc.stop(time + dur + 0.04);
    sub.start(time);
    sub.stop(time + dur + 0.04);
  };

  // 4. Layered Stadium Snare + Sharp Clap
  const playSnare = (time: number, velocity = 1.0) => {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, time);
    bp.Q.setValueAtTime(0.85, time);

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, time);
    ng.gain.linearRampToValueAtTime(0.38 * velocity, time + 0.003);
    ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    // Clap layer (slightly delayed double crack)
    const clap = ctx.createBufferSource();
    clap.buffer = noiseBuffer;
    const clapBp = ctx.createBiquadFilter();
    clapBp.type = 'bandpass';
    clapBp.frequency.setValueAtTime(1400, time);
    clapBp.Q.setValueAtTime(1.5, time);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, time + 0.008);
    cg.gain.linearRampToValueAtTime(0.24 * velocity, time + 0.012);
    cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);

    // Snare punch body
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(240, time);
    body.frequency.exponentialRampToValueAtTime(125, time + 0.08);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.28 * velocity, time);
    bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(drumBus);
    ng.connect(reverb);

    clap.connect(clapBp);
    clapBp.connect(cg);
    cg.connect(drumBus);
    cg.connect(reverb);

    body.connect(bg);
    bg.connect(drumBus);

    noise.start(time);
    noise.stop(time + 0.22);
    clap.start(time);
    clap.stop(time + 0.18);
    body.start(time);
    body.stop(time + 0.12);
  };

  // 5. Crisp Metallic Trap Hi-Hat
  const playHat = (time: number, velocity = 0.7, open = false) => {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(open ? 6400 : 8000, time);
    hp.Q.setValueAtTime(1.0, time);

    const dur = open ? 0.17 : 0.04;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.15 * velocity, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    noise.connect(hp);
    hp.connect(g);
    g.connect(drumBus);

    noise.start(time);
    noise.stop(time + dur + 0.02);
  };

  // 6. Epic Anime / Stadium Brass "BRAAM" Stab (pure adrenaline walkout horn)
  const playBrassBraam = (
    time: number,
    chord: number[],
    dur: number,
    velocity = 1.0,
    bright = false
  ) => {
    const drive = ctx.createWaveShaper();
    drive.curve = brassDriveCurve;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright ? 2900 : 1850, time);
    lp.frequency.exponentialRampToValueAtTime(bright ? 820 : 520, time + dur);
    lp.Q.setValueAtTime(1.1, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24 * velocity, time + 0.028);
    env.gain.setValueAtTime(0.19 * velocity, time + dur * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    drive.connect(lp);
    lp.connect(env);
    env.connect(duckBus);
    env.connect(reverb);

    const voices = chord.slice(0, 3);
    voices.forEach((baseFreq, idx) => {
      // Lower octave punch + detuned unison saws for huge orchestral horn wall
      [-8, 0, 8].forEach((detuneCents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        const oct = idx === 0 && detuneCents === 0 ? 0.5 : 1;
        osc.frequency.setValueAtTime(baseFreq * oct, time);
        osc.detune.setValueAtTime(detuneCents + idx * 1.5, time);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, time);
        osc.connect(g);
        g.connect(drive);

        osc.start(time);
        osc.stop(time + dur + 0.06);
      });
    });
  };

  // 7. Haunting Wide Stadium Choir / Dark String Swell (formant-filtered detuned ensemble)
  const playChoirPad = (
    time: number,
    chord: number[],
    dur: number,
    intensity = 1.0
  ) => {
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(640, time);
    formant.frequency.linearRampToValueAtTime(980, time + dur * 0.55);
    formant.frequency.linearRampToValueAtTime(720, time + dur);
    formant.Q.setValueAtTime(1.15, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.18 * intensity, time + 0.28);
    env.gain.setValueAtTime(0.14 * intensity, time + Math.max(0.3, dur - 0.32));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    formant.connect(lp);
    lp.connect(env);
    env.connect(duckBus);
    env.connect(reverb);

    chord.forEach((f, idx) => {
      const oA = ctx.createOscillator();
      oA.type = 'sawtooth';
      oA.frequency.setValueAtTime(f, time);
      oA.detune.setValueAtTime(-11 - idx * 2, time);

      const oB = ctx.createOscillator();
      oB.type = 'sawtooth';
      oB.frequency.setValueAtTime(f, time);
      oB.detune.setValueAtTime(11 + idx * 2, time);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, time);

      oA.connect(g);
      oB.connect(g);
      g.connect(formant);

      oA.start(time);
      oB.start(time);
      oA.stop(time + dur + 0.18);
      oB.stop(time + dur + 0.18);
    });
  };

  // 8. Hypnotic Aura Lead (fused metallic phonk shimmer + brass bite + portamento glide)
  const playAuraLead = (
    time: number,
    freq: number,
    dur: number,
    velocity = 1.0,
    glideFrom?: number,
    bright = false
  ) => {
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    const o3 = ctx.createOscillator();
    o3.type = 'square';

    const startFreq = glideFrom ?? freq;
    o1.frequency.setValueAtTime(startFreq, time);
    o2.frequency.setValueAtTime(startFreq, time);
    o3.frequency.setValueAtTime(startFreq * 1.498, time); // eerie hollow fifth ring

    if (glideFrom) {
      o1.frequency.exponentialRampToValueAtTime(freq, time + 0.048);
      o2.frequency.exponentialRampToValueAtTime(freq, time + 0.048);
      o3.frequency.exponentialRampToValueAtTime(freq * 1.498, time + 0.048);
    }

    o1.detune.setValueAtTime(-6, time);
    o2.detune.setValueAtTime(6, time);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const cut = bright ? 3400 : 2500;
    bp.frequency.setValueAtTime(cut, time);
    bp.frequency.exponentialRampToValueAtTime(Math.max(850, cut * 0.5), time + dur);
    bp.Q.setValueAtTime(1.15, time);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.11 * velocity, time);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.08 * velocity, time);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.055 * velocity, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(1.0, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur);

    o1.connect(g1);
    o2.connect(g2);
    o3.connect(g3);
    g1.connect(bp);
    g2.connect(bp);
    g3.connect(bp);
    bp.connect(env);
    env.connect(duckBus);
    env.connect(delayIn);
    env.connect(reverb);

    o1.start(time);
    o2.start(time);
    o3.start(time);
    o1.stop(time + dur + 0.05);
    o2.stop(time + dur + 0.05);
    o3.stop(time + dur + 0.05);
  };

  // 9. Shimmering Hero Bell Counter-Melody (adds goosebump sparkle during climax)
  const playAuraBell = (time: number, freq: number, dur: number, velocity = 0.7) => {
    const carrier = ctx.createOscillator();
    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(freq, time);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.12 * velocity, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05 * velocity, time);

    carrier.connect(env);
    overtone.connect(og);
    og.connect(env);
    env.connect(duckBus);
    env.connect(delayIn);
    env.connect(reverb);

    carrier.start(time);
    overtone.start(time);
    carrier.stop(time + dur + 0.04);
    overtone.stop(time + dur + 0.04);
  };

  // 10. Sweeping Stadium Tunnel Riser
  const playRiser = (time: number, dur: number) => {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, time);
    bp.frequency.exponentialRampToValueAtTime(4200, time + dur);
    bp.Q.setValueAtTime(2.8, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.24, time + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    noise.connect(bp);
    bp.connect(g);
    g.connect(duckBus);
    g.connect(reverb);

    noise.start(time);
    noise.stop(time + dur + 0.05);
  };

  // === ANTHEM BAR SCHEDULER ===
  const scheduleBar = (globalBar: number, barStart: number) => {
    const bar = globalBar % LOOP_BARS;
    const isVeryFirstCycle = globalBar < LOOP_BARS;
    const root = BAR_BASS[bar];
    const chord = BAR_CHORDS[bar];

    // Haunting stadium choir breathes beneath every bar
    playChoirPad(barStart, chord, BAR_SEC, bar >= 4 ? 1.25 : 0.92);

    // First-time tunnel entrance (Bars 0–1): instant boom + fast adrenaline build into drop on Bar 2!
    if (isVeryFirstCycle && bar === 0) {
      playImpactBoom(barStart, N.D2);
      playBrassBraam(barStart, chord, BAR_SEC * 0.9, 1.15, false);
      playAuraBell(barStart, N.D5, BEAT_SEC * 2.2, 0.85);
      playAuraBell(barStart + 6 * SIXTEENTH_SEC, N.F5, BEAT_SEC * 1.6, 0.72);
      playAuraBell(barStart + 12 * SIXTEENTH_SEC, N.A4, BEAT_SEC * 1.8, 0.78);
      return;
    }

    if (isVeryFirstCycle && bar === 1) {
      playRiser(barStart, BAR_SEC - 0.03);
      play808(barStart, root, BAR_SEC * 0.65, undefined, 0.9);
      playAuraLead(barStart + 0 * SIXTEENTH_SEC, N.D5, BEAT_SEC * 1.0, 0.82, undefined, false);
      playAuraLead(barStart + 6 * SIXTEENTH_SEC, N.Eb5, BEAT_SEC * 0.9, 0.88, N.D5, false);
      playAuraLead(barStart + 12 * SIXTEENTH_SEC, N.Cs5, BEAT_SEC * 0.8, 0.96, N.D5, true);
      // Fast accelerating snare roll announcing the drop
      [8, 10, 11, 12, 13, 14, 15].forEach((step, idx) => {
        playSnare(barStart + step * SIXTEENTH_SEC, 0.32 + idx * 0.12);
      });
      return;
    }

    // Drop impact accent on start of section (bar 2 on cycle 1, bar 0 & bar 4 on subsequent cycles)
    if (bar === 0 || bar === 2 || bar === 4) {
      playImpactBoom(barStart, root);
    }

    // Brass Braam stabs on key heroic chords (gives unmistakable anime / final walkout power)
    if (bar === 0 || bar === 2 || bar === 4 || bar === 6) {
      playBrassBraam(barStart, chord, SIXTEENTH_SEC * 7.5, bar >= 4 ? 1.1 : 0.95, bar >= 4);
    }
    if (bar === 3 || bar === 7) {
      playBrassBraam(barStart + 10 * SIXTEENTH_SEC, chord, SIXTEENTH_SEC * 5.8, 0.88, true);
    }

    // Driving Kick Pattern (syncopated bounce with hard downbeat)
    const kickSteps =
      bar % 2 === 0 ? [0, 3, 6, 10] : [0, 3, 10, 13];
    kickSteps.forEach((step, idx) => {
      playKick(barStart + step * SIXTEENTH_SEC, idx === 0 ? 1.08 : 0.88);
    });

    // Saturated Gliding 808 Bassline
    play808(barStart, root, SIXTEENTH_SEC * 5.6);
    play808(barStart + 6 * SIXTEENTH_SEC, root, SIXTEENTH_SEC * 3.8);
    if (bar === 3 || bar === 7) {
      // Menacing octave/Phrygian glide into next section
      play808(
        barStart + 10 * SIXTEENTH_SEC,
        bar === 7 ? N.D2 : root * 1.5,
        SIXTEENTH_SEC * 5.8,
        root
      );
    } else {
      play808(
        barStart + 10 * SIXTEENTH_SEC,
        bar === 5 ? N.F2 : root,
        SIXTEENTH_SEC * 5.6
      );
    }

    // Layered Stadium Snare + Clap on beats 2 & 4
    playSnare(barStart + 4 * SIXTEENTH_SEC, 1.0);
    playSnare(barStart + 12 * SIXTEENTH_SEC, 1.06);

    // Crisp Hi-Hat Groove + Rapid Trap Rolls
    for (let s = 0; s < 16; s += 2) {
      const open = s === 6 || s === 14;
      playHat(barStart + s * SIXTEENTH_SEC, s % 4 === 0 ? 0.96 : 0.68, open);
    }
    if (bar % 2 === 1) {
      const rollBase = barStart + 12 * SIXTEENTH_SEC;
      for (let r = 0; r < 6; r++) {
        playHat(
          rollBase + r * (SIXTEENTH_SEC * 0.66),
          0.42 + r * 0.09,
          false
        );
      }
    } else {
      playHat(barStart + 3 * SIXTEENTH_SEC, 0.56, false);
      playHat(barStart + 11 * SIXTEENTH_SEC, 0.62, false);
    }

    // Hypnotic Gliding Aura Lead Riff
    const motif =
      bar === 7
        ? HOOK_TURNAROUND
        : bar >= 4
        ? HOOK_CLIMAX
        : bar % 2 === 0
        ? HOOK_A
        : HOOK_B;

    motif.forEach(([step, freq, lenSteps, accent, glideFrom]) => {
      playAuraLead(
        barStart + step * SIXTEENTH_SEC,
        freq,
        SIXTEENTH_SEC * lenSteps * 1.18,
        0.92 * accent,
        glideFrom,
        bar >= 4
      );
    });

    // Heroic upper-octave bell counter-melody during elevation & climax bars
    if (bar >= 4) {
      playAuraBell(barStart + 0 * SIXTEENTH_SEC, chord[chord.length - 1] * 2, BEAT_SEC * 1.4, 0.68);
      playAuraBell(barStart + 8 * SIXTEENTH_SEC, N.A5, BEAT_SEC * 1.2, 0.62);
      if (bar === 6 || bar === 7) {
        playAuraBell(barStart + 14 * SIXTEENTH_SEC, N.D6, BEAT_SEC * 1.1, 0.58);
      }
    }

    // Subtle rising sweep at bar 7 leading smoothly back into the climax/loop downbeat
    if (bar === 7) {
      playRiser(barStart + BEAT_SEC * 2, BEAT_SEC * 2 - 0.03);
    }
  };

  // Sample-accurate lookahead scheduler (loops seamlessly without leaking nodes)
  let nextBarIndex = 0;
  let nextBarTime = startBase;
  const LOOKAHEAD_MS = 200;
  const SCHEDULE_AHEAD_SEC = 1.6;

  const tick = () => {
    if (closed) return;
    while (nextBarTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      scheduleBar(nextBarIndex, nextBarTime);
      nextBarIndex += 1;
      nextBarTime += BAR_SEC;
    }
  };

  tick();
  schedulerTimer = window.setInterval(tick, LOOKAHEAD_MS);

  // Resume immediately if suspended by autoplay policies
  ctx.resume().catch(() => {});

  const stop = () => {
    if (closed) return;
    closed = true;
    if (schedulerTimer !== null) {
      window.clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    try {
      const t = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(t);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), t);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      window.setTimeout(() => {
        ctx.close().catch(() => {});
      }, 280);
    } catch {
      ctx.close().catch(() => {});
    }
  };

  const setMuted = (muted: boolean) => {
    if (closed) return;
    isMuted = muted;
    try {
      const t = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(t);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), t);
      if (muted) {
        masterGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      } else {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        masterGain.gain.linearRampToValueAtTime(TARGET_GAIN, t + 0.16);
      }
    } catch {
      // Ignore Web Audio ramp race conditions
    }
  };

  const resume = () => {
    if (closed || isMuted) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  return { stop, resume, setMuted };
}
