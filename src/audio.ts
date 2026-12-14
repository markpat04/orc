/** Local synthesized orchestral approximations, not sampled or recorded instruments. */
import type { SectionId } from "./instruments";

interface Voice {
  section: string;
  oscillators: (OscillatorNode | AudioBufferSourceNode)[];
  partialGains: GainNode[];
  envelope: GainNode;
  filter: BiquadFilterNode;
  end: number;
  stopped: boolean;
  start: number;
  noteEnd: number;
  release: number;
  sustain: number;
  heldRemaining?: number;
  sustainAllowed: boolean;
}

export type Articulation = "legato" | "staccato" | "neutral";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

interface Timbre {
  attack: number;
  release: number;
  cutoff: number;
  level: number;
  detune: number;
  partials?: { type: OscillatorType; ratio: number; gain: number }[];
  percussive?: boolean;
  noise?: boolean;
  pitchDrop?: boolean;
}

const TIMBRES: Record<SectionId, Timbre> = {
  violin: {
    attack: 0.045,
    release: 0.17,
    cutoff: 5800,
    level: 0.19,
    detune: 5,
  },
  violin2: {
    attack: 0.045,
    release: 0.17,
    cutoff: 5800,
    level: 0.19,
    detune: 5,
  },
  viola: { attack: 0.065, release: 0.2, cutoff: 3900, level: 0.17, detune: 4 },
  cello: { attack: 0.085, release: 0.25, cutoff: 2600, level: 0.21, detune: 3 },
  bass: { attack: 0.06, release: 0.2, cutoff: 1350, level: 0.24, detune: 2 },
  flute: {
    attack: 0.055,
    release: 0.12,
    cutoff: 7000,
    level: 0.2,
    detune: 0,
    partials: [
      { type: "sine", ratio: 1, gain: 1 },
      { type: "sine", ratio: 2, gain: 0.08 },
    ],
  },
  oboe: {
    attack: 0.035,
    release: 0.12,
    cutoff: 4200,
    level: 0.13,
    detune: 0,
    partials: [
      { type: "triangle", ratio: 1, gain: 1 },
      { type: "sawtooth", ratio: 2, gain: 0.2 },
    ],
  },
  clarinet: {
    attack: 0.045,
    release: 0.15,
    cutoff: 3200,
    level: 0.13,
    detune: 0,
    partials: [
      { type: "square", ratio: 1, gain: 0.7 },
      { type: "sine", ratio: 3, gain: 0.12 },
    ],
  },
  bassoon: {
    attack: 0.055,
    release: 0.16,
    cutoff: 2100,
    level: 0.15,
    detune: 0,
    partials: [
      { type: "triangle", ratio: 1, gain: 1 },
      { type: "sawtooth", ratio: 1, gain: 0.28 },
    ],
  },
  horn: {
    attack: 0.095,
    release: 0.2,
    cutoff: 2600,
    level: 0.15,
    detune: 0,
    partials: [
      { type: "triangle", ratio: 1, gain: 1 },
      { type: "sawtooth", ratio: 1, gain: 0.28 },
      { type: "sine", ratio: 2, gain: 0.2 },
    ],
  },
  trumpet: {
    attack: 0.025,
    release: 0.11,
    cutoff: 6500,
    level: 0.13,
    detune: 0,
    partials: [
      { type: "sawtooth", ratio: 1, gain: 1 },
      { type: "square", ratio: 1, gain: 0.12 },
    ],
  },
  trombone: {
    attack: 0.055,
    release: 0.16,
    cutoff: 3500,
    level: 0.16,
    detune: 0,
    partials: [
      { type: "sawtooth", ratio: 1, gain: 1 },
      { type: "triangle", ratio: 1, gain: 0.4 },
    ],
  },
  tuba: {
    attack: 0.075,
    release: 0.2,
    cutoff: 1200,
    level: 0.2,
    detune: 0,
    partials: [
      { type: "sine", ratio: 1, gain: 1 },
      { type: "triangle", ratio: 1, gain: 0.55 },
    ],
  },
  timpani: {
    attack: 0.004,
    release: 0.4,
    cutoff: 900,
    level: 0.25,
    detune: 0,
    percussive: true,
    pitchDrop: true,
    partials: [
      { type: "sine", ratio: 1, gain: 1 },
      { type: "sine", ratio: 1.5, gain: 0.25 },
    ],
  },
  percussion: {
    attack: 0.002,
    release: 0.12,
    cutoff: 10000,
    level: 0.18,
    detune: 0,
    percussive: true,
    noise: true,
  },
  harp: {
    attack: 0.004,
    release: 0.5,
    cutoff: 6500,
    level: 0.17,
    detune: 0,
    percussive: true,
    partials: [
      { type: "sine", ratio: 1, gain: 1 },
      { type: "sine", ratio: 2, gain: 0.3 },
      { type: "sine", ratio: 3, gain: 0.12 },
    ],
  },
};

export class OrchestraAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private input: GainNode | null = null;
  private meter: AnalyserNode | null = null;
  private voices = new Set<Voice>();
  private volume = 0.7;
  private expression = 1;
  private initializing: Promise<void> | null = null;
  private generation = 0;
  private sectionLevels = new Map<string, number>();
  private sectionBuses = new Map<string, GainNode>();
  private noiseBuffer: AudioBuffer | null = null;

  get currentTime(): number {
    return this.context?.currentTime ?? 0;
  }

  get analyser(): AnalyserNode | null {
    return this.meter;
  }

  async init(): Promise<void> {
    if (this.context?.state === "running") return;
    if (this.initializing) return this.initializing;
    const generation = this.generation;
    const operation = this.initialize(generation);
    this.initializing = operation;
    try {
      await operation;
    } finally {
      if (this.initializing === operation) this.initializing = null;
    }
  }

  private async initialize(generation: number): Promise<void> {
    if (!this.context || this.context.state === "closed") {
      const context = new AudioContext({ latencyHint: "interactive" });
      this.context = context;
      const input = context.createGain();
      input.gain.value = 0.48 * this.expression;
      this.input = input;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -17;
      compressor.knee.value = 12;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;
      const saturator = context.createWaveShaper();
      const curve = new Float32Array(4096);
      for (let i = 0; i < curve.length; i++) {
        const value = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.tanh(value);
      }
      saturator.curve = curve;
      saturator.oversample = "2x";
      const master = context.createGain();
      master.gain.value = this.volume;
      this.master = master;
      input.connect(compressor);
      compressor.connect(saturator);
      saturator.connect(master);
      const meter = context.createAnalyser();
      meter.fftSize = 256;
      this.meter = meter;
      master.connect(meter);
      meter.connect(context.destination);

      const reverb = context.createConvolver();
      const length = Math.floor(context.sampleRate * 1.4);
      const impulse = context.createBuffer(2, length, context.sampleRate);
      let seed = 21347;
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          const noise = ((seed >>> 0) / 4294967296) * 2 - 1;
          data[i] = noise * Math.pow(1 - i / length, 3) * 0.35;
        }
      }
      reverb.buffer = impulse;
      const wet = context.createGain();
      wet.gain.value = 0.16;
      input.connect(reverb);
      reverb.connect(wet);
      wet.connect(compressor);
    }
    const context = this.context;
    await context.resume();
    if (generation !== this.generation || this.context !== context) return;
  }

  /** Duration is seconds. Call after init() completes in a user interaction. */
  playNote(
    midi: number,
    duration: number,
    section: string,
    velocity = 0.7,
    delaySeconds = 0,
    articulation: Articulation = "neutral",
  ): void {
    const context = this.context;
    if (!context || context.state !== "running" || !this.input) return;
    if (
      ![midi, duration, velocity, delaySeconds].every(Number.isFinite) ||
      duration <= 0
    )
      return;
    const timbre = TIMBRES[section as SectionId] ?? TIMBRES.violin;
    const actualNow = context.currentTime;
    const now = actualNow + clamp(delaySeconds, 0, 2);
    for (const voice of this.voices) {
      if (voice.end <= actualNow) this.releaseVoice(voice);
    }
    while (this.voices.size >= 48) {
      const oldest = this.voices.values().next().value as Voice | undefined;
      if (!oldest) break;
      this.fadeVoice(oldest, actualNow);
      this.voices.delete(oldest);
    }
    const noteDuration = clamp(
      timbre.noise ? Math.min(duration, 0.22) : duration,
      0.035,
      16,
    );
    const frequency = 440 * 2 ** ((clamp(midi, 21, 108) - 69) / 12);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(
      timbre.cutoff * (0.55 + clamp(velocity, 0, 1) * 0.45),
      now,
    );
    filter.Q.value = 0.45;
    const envelope = context.createGain();
    const attack = Math.min(
      articulation === "staccato" ? 0.012 : timbre.attack,
      noteDuration * 0.3,
    );
    const release = articulation === "staccato" ? 0.055 : timbre.release;
    const peak = timbre.level * clamp(velocity, 0, 1);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(peak, now + attack);
    if (timbre.percussive) {
      envelope.gain.exponentialRampToValueAtTime(
        0.0001,
        now + noteDuration + release,
      );
    } else {
      envelope.gain.linearRampToValueAtTime(
        peak * 0.78,
        now + Math.min(attack + 0.09, noteDuration),
      );
      envelope.gain.setValueAtTime(peak * 0.78, now + noteDuration);
      envelope.gain.exponentialRampToValueAtTime(
        0.0001,
        now + noteDuration + release,
      );
    }
    filter.connect(envelope);
    let sectionBus = this.sectionBuses.get(section);
    if (!sectionBus) {
      sectionBus = context.createGain();
      sectionBus.gain.value = this.sectionLevels.get(section) ?? 1;
      sectionBus.connect(this.input);
      this.sectionBuses.set(section, sectionBus);
    }
    envelope.connect(sectionBus);
    const partialGains: GainNode[] = [];
    const oscillators: (OscillatorNode | AudioBufferSourceNode)[] = [];
    if (timbre.noise) {
      if (!this.noiseBuffer) {
        this.noiseBuffer = context.createBuffer(
          1,
          context.sampleRate,
          context.sampleRate,
        );
        const data = this.noiseBuffer.getChannelData(0);
        let seed = 53125;
        for (let i = 0; i < data.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          data[i] = ((seed >>> 0) / 4294967296) * 2 - 1;
        }
      }
      const noise = context.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      noise.connect(filter);
      oscillators.push(noise);
    } else if (timbre.partials) {
      for (const partial of timbre.partials) {
        const oscillator = context.createOscillator();
        oscillator.type = partial.type;
        oscillator.frequency.setValueAtTime(
          frequency * partial.ratio * (timbre.pitchDrop ? 1.4 : 1),
          now,
        );
        if (timbre.pitchDrop)
          oscillator.frequency.exponentialRampToValueAtTime(
            frequency * partial.ratio,
            now + 0.09,
          );
        const gain = context.createGain();
        gain.gain.value = partial.gain;
        oscillator.connect(gain);
        gain.connect(filter);
        partialGains.push(gain);
        oscillators.push(oscillator);
      }
    } else {
      for (const detune of [-timbre.detune, timbre.detune]) {
        const oscillator = context.createOscillator();
        oscillator.type = "sawtooth";
        oscillator.frequency.value = frequency;
        oscillator.detune.value = detune;
        oscillator.connect(filter);
        oscillators.push(oscillator);
      }
      const body = context.createOscillator();
      body.type = "triangle";
      body.frequency.value = frequency;
      body.connect(filter);
      oscillators.push(body);
    }
    const voice: Voice = {
      section,
      oscillators,
      envelope,
      filter,
      end: now + noteDuration + release + 0.025,
      stopped: false,
      partialGains,
      sustainAllowed: !timbre.percussive,
      start: now,
      noteEnd: now + noteDuration,
      release,
      sustain: peak * 0.78,
    };
    this.voices.add(voice);
    let ended = 0;
    for (const oscillator of oscillators) {
      oscillator.onended = () => {
        ended++;
        if (ended === oscillators.length) this.releaseVoice(voice);
      };
      oscillator.start(now);
      oscillator.stop(voice.end);
    }
  }

  setVolume(value: number): void {
    if (!Number.isFinite(value)) return;
    this.volume = clamp(value, 0, 1);
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(
        this.volume,
        this.context.currentTime,
        0.025,
      );
  }

  /** Live dynamics, separate from the user's master volume. Also affects sustained voices. */
  setExpression(value: number): void {
    if (!Number.isFinite(value)) return;
    this.expression = clamp(value, 0, 1);
    if (this.input && this.context)
      this.input.gain.setTargetAtTime(
        0.48 * this.expression,
        this.context.currentTime,
        0.045,
      );
  }

  setSectionLevel(section: string, value: number): void {
    if (!Number.isFinite(value)) return;
    const level = clamp(value, 0, 1);
    this.sectionLevels.set(section, level);
    const bus = this.sectionBuses.get(section);
    if (bus && this.context)
      bus.gain.setTargetAtTime(level, this.context.currentTime, 0.035);
  }

  /** Explicit rehearsal fermata: preserve sounding notes; cancel upcoming attacks. */
  hold(): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      if (voice.stopped || voice.heldRemaining !== undefined) continue;
      if (!voice.sustainAllowed) continue;
      if (voice.start > now || voice.noteEnd <= now) {
        this.fadeVoice(voice, now);
        this.voices.delete(voice);
        continue;
      }
      voice.heldRemaining = Math.max(0.035, voice.noteEnd - now);
      voice.envelope.gain.cancelAndHoldAtTime(now);
      // A bounded fail-safe avoids orphaned tones if a tab never resumes.
      voice.end = now + 300;
      voice.oscillators.forEach((oscillator) => oscillator.stop(voice.end));
    }
  }

  resumeHeld(durationScale = 1): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      if (voice.stopped || voice.heldRemaining === undefined) continue;
      const remaining =
        voice.heldRemaining *
        clamp(Number.isFinite(durationScale) ? durationScale : 1, 0.1, 10);
      voice.heldRemaining = undefined;
      voice.noteEnd = now + remaining;
      voice.end = voice.noteEnd + voice.release + 0.025;
      voice.envelope.gain.setTargetAtTime(voice.sustain, now, 0.025);
      voice.envelope.gain.setValueAtTime(voice.sustain, voice.noteEnd);
      voice.envelope.gain.exponentialRampToValueAtTime(
        0.0001,
        voice.noteEnd + voice.release,
      );
      voice.oscillators.forEach((oscillator) => oscillator.stop(voice.end));
    }
  }

  /** Follow tempo changes for notes already sounding, preserving their remaining musical length. */
  retimeActive(durationScale: number): void {
    if (!this.context || !Number.isFinite(durationScale) || durationScale <= 0)
      return;
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      if (
        voice.stopped ||
        !voice.sustainAllowed ||
        voice.heldRemaining !== undefined ||
        voice.start > now ||
        voice.noteEnd <= now
      )
        continue;
      const remaining = clamp((voice.noteEnd - now) * durationScale, 0.01, 60);
      voice.noteEnd = now + remaining;
      voice.end = voice.noteEnd + voice.release + 0.025;
      voice.envelope.gain.cancelAndHoldAtTime(now);
      voice.envelope.gain.setTargetAtTime(voice.sustain, now, 0.025);
      voice.envelope.gain.setValueAtTime(voice.sustain, voice.noteEnd);
      voice.envelope.gain.exponentialRampToValueAtTime(
        0.0001,
        voice.noteEnd + voice.release,
      );
      voice.oscillators.forEach((oscillator) => oscillator.stop(voice.end));
    }
  }

  stop(): void {
    if (!this.context) return;
    for (const voice of this.voices)
      this.fadeVoice(voice, this.context.currentTime);
    this.voices.clear();
  }

  stopSection(section: string): void {
    if (!this.context) return;
    for (const voice of this.voices) {
      if (voice.section !== section) continue;
      this.fadeVoice(voice, this.context.currentTime);
      this.voices.delete(voice);
    }
  }

  private fadeVoice(voice: Voice, now: number): void {
    if (voice.stopped) return;
    voice.stopped = true;
    voice.envelope.gain.cancelAndHoldAtTime(now);
    voice.envelope.gain.linearRampToValueAtTime(0, now + 0.025);
    voice.oscillators.forEach((oscillator) => oscillator.stop(now + 0.03));
  }

  private releaseVoice(voice: Voice): void {
    voice.oscillators.forEach((oscillator) => oscillator.disconnect());
    voice.filter.disconnect();
    voice.partialGains.forEach((gain) => gain.disconnect());
    voice.envelope.disconnect();
    this.voices.delete(voice);
  }

  dispose(): void {
    this.generation++;
    this.stop();
    const context = this.context;
    this.context = null;
    this.master = null;
    this.input = null;
    this.meter = null;
    this.sectionBuses.clear();
    this.noiseBuffer = null;
    this.initializing = null;
    if (context && context.state !== "closed")
      void context.close().catch(() => undefined);
  }
}
