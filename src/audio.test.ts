import { afterEach, describe, expect, it, vi } from "vitest";
import { OrchestraAudio } from "./audio";
import { PIECES } from "./score";

describe("playable original studies", () => {
  it("keeps all section notes within complete 2/4, 3/4 and 4/4 loops", () => {
    expect(new Set(PIECES.map((piece) => piece.id)).size).toBe(6);
    expect(new Set(PIECES.map((piece) => piece.beatsPerBar))).toEqual(
      new Set([2, 3, 4]),
    );
    for (const piece of PIECES) {
      expect(piece.totalBeats % piece.beatsPerBar).toBe(0);
      expect(new Set(piece.notes.map((note) => note.section)).size).toBe(4);
      for (const note of piece.notes) {
        expect(note.beat).toBeGreaterThanOrEqual(0);
        expect(note.duration).toBeGreaterThan(0);
        expect(note.beat + note.duration).toBeLessThanOrEqual(
          piece.totalBeats + 0.000001,
        );
        expect(note.midi).toBeGreaterThanOrEqual(21);
        expect(note.midi).toBeLessThanOrEqual(108);
      }
      expect(piece.notes.map((note) => note.beat)).toEqual(
        piece.notes.map((note) => note.beat).sort((a, b) => a - b),
      );
    }
  });
});

function mockAudioContext() {
  const parameter = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelAndHoldAtTime: vi.fn(),
  });
  const oscillators: Array<ReturnType<typeof oscillator>> = [];
  function oscillator() {
    return {
      type: "",
      frequency: parameter(),
      detune: parameter(),
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null as (() => void) | null,
    };
  }
  const gainNodes: Array<ReturnType<typeof gain>> = [];
  function gain() {
    return { gain: parameter(), connect: vi.fn(), disconnect: vi.fn() };
  }
  const context = {
    state: "suspended",
    currentTime: 10,
    sampleRate: 100,
    destination: {},
    resume: vi.fn(async () => {
      context.state = "running";
    }),
    close: vi.fn(async () => {
      context.state = "closed";
    }),
    createGain: () => {
      const node = gain();
      gainNodes.push(node);
      return node;
    },
    createDynamicsCompressor: () => ({
      threshold: parameter(),
      knee: parameter(),
      ratio: parameter(),
      attack: parameter(),
      release: parameter(),
      connect: vi.fn(),
    }),
    createWaveShaper: () => ({ curve: null, oversample: "", connect: vi.fn() }),
    createAnalyser: () => ({ fftSize: 0, connect: vi.fn() }),
    createConvolver: () => ({ buffer: null, connect: vi.fn() }),
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    createBiquadFilter: () => ({
      type: "",
      frequency: parameter(),
      Q: parameter(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createOscillator: () => {
      const node = oscillator();
      oscillators.push(node);
      return node;
    },
  };
  vi.stubGlobal(
    "AudioContext",
    class {
      constructor() {
        return context;
      }
    },
  );
  return { context, oscillators, gainNodes };
}

afterEach(() => vi.unstubAllGlobals());

describe("browser audio lifecycle and timing", () => {
  it("uses the audio clock for scheduled notes and cancels future starts on stop", async () => {
    const { context, oscillators } = mockAudioContext();
    const audio = new OrchestraAudio();
    await Promise.all([audio.init(), audio.init()]);
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(10);
    expect(audio.analyser).not.toBeNull();
    audio.playNote(69, 0.5, "violin", 0.7, 0.1);
    expect(oscillators).toHaveLength(3);
    for (const oscillator of oscillators) {
      expect(oscillator.frequency.value).toBe(440);
      expect(oscillator.start).toHaveBeenCalledWith(10.1);
    }
    audio.stop();
    for (const oscillator of oscillators)
      expect(oscillator.stop).toHaveBeenLastCalledWith(10.03);
    audio.dispose();
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(audio.analyser).toBeNull();
    audio.playNote(69, 1, "violin");
    expect(oscillators).toHaveLength(3);
  });

  it("rejects invalid notes and steals old voices when polyphony is exhausted", async () => {
    const { oscillators } = mockAudioContext();
    const audio = new OrchestraAudio();
    await audio.init();
    audio.playNote(Number.NaN, 1, "violin");
    audio.playNote(69, -1, "violin");
    expect(oscillators).toHaveLength(0);
    for (let i = 0; i < 49; i++) audio.playNote(60, 1, "cello");
    expect(oscillators[0].stop).toHaveBeenLastCalledWith(10.03);
    expect(oscillators[3].stop).toHaveBeenCalledTimes(1);
    audio.dispose();
  });

  it("immediately fades only the muted section including scheduled voices", async () => {
    const { oscillators } = mockAudioContext();
    const audio = new OrchestraAudio();
    await audio.init();
    audio.playNote(60, 1, "violin", 0.7, 0.1);
    audio.playNote(48, 1, "cello");
    audio.stopSection("violin");
    expect(oscillators[0].stop).toHaveBeenLastCalledWith(10.03);
    expect(oscillators[3].stop).toHaveBeenCalledTimes(1);
    audio.dispose();
  });

  it("applies live expression independently from the master volume", async () => {
    const { gainNodes } = mockAudioContext();
    const audio = new OrchestraAudio();
    await audio.init();
    audio.setExpression(0.5);
    audio.setVolume(0.8);
    expect(gainNodes[0].gain.setTargetAtTime).toHaveBeenCalledWith(
      0.24,
      10,
      0.045,
    );
    expect(gainNodes[1].gain.setTargetAtTime).toHaveBeenCalledWith(
      0.8,
      10,
      0.025,
    );
    audio.dispose();
  });

  it("changes live section levels independently and retains pre-init settings", async () => {
    const { gainNodes } = mockAudioContext();
    const audio = new OrchestraAudio();
    audio.setSectionLevel("violin", 0.4);
    await audio.init();
    audio.playNote(60, 1, "violin");
    const violinBus = gainNodes.at(-1)!;
    expect(violinBus.gain.value).toBe(0.4);
    audio.playNote(48, 1, "cello");
    const celloBus = gainNodes.at(-1)!;
    audio.setSectionLevel("violin", 0.2);
    expect(violinBus.gain.setTargetAtTime).toHaveBeenCalledWith(0.2, 10, 0.035);
    expect(celloBus.gain.setTargetAtTime).not.toHaveBeenCalled();
    audio.dispose();
  });

  it("sustains sounding notes during a fermata, cancels upcoming notes and resumes remaining duration", async () => {
    const { context, oscillators, gainNodes } = mockAudioContext();
    const audio = new OrchestraAudio();
    await audio.init();
    audio.playNote(60, 1, "violin");
    const soundingEnvelope = gainNodes[3];
    audio.playNote(48, 1, "cello", 0.7, 0.5);
    context.currentTime = 10.2;
    audio.hold();
    expect(soundingEnvelope.gain.cancelAndHoldAtTime).toHaveBeenCalledWith(
      10.2,
    );
    expect(oscillators[0].stop).toHaveBeenLastCalledWith(310.2);
    expect(oscillators[3].stop.mock.lastCall![0]).toBeCloseTo(10.23);
    context.currentTime = 12;
    audio.resumeHeld();
    expect(oscillators[0].stop.mock.lastCall![0]).toBeCloseTo(12.995);
    audio.stop();
    expect(oscillators[0].stop).toHaveBeenLastCalledWith(12.03);
    audio.dispose();
  });

  it("retimes only sounding note lengths when the conductor changes tempo", async () => {
    const { context, oscillators } = mockAudioContext();
    const audio = new OrchestraAudio();
    await audio.init();
    audio.playNote(60, 1, "violin");
    audio.playNote(48, 1, "cello", 0.7, 0.5);
    context.currentTime = 10.2;
    audio.retimeActive(2);
    expect(oscillators[0].stop.mock.lastCall![0]).toBeCloseTo(11.995);
    expect(oscillators[3].stop).toHaveBeenCalledTimes(1);
    audio.dispose();
  });
});
