import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrchestraAudio } from "./audio";
import type { Piece } from "./score";
import { Transport } from "./transport";

const piece: Piece = {
  id: "timing-test",
  title: "Timing test",
  composer: "Test",
  bpm: 120,
  beatsPerBar: 4,
  totalBeats: 8,
  notes: Array.from({ length: 8 }, (_, beat) => ({
    beat,
    midi: 60 + beat,
    duration: 0.8,
    section: "violin" as const,
  })),
};

function setup() {
  const audio = {
    currentTime: 10,
    playNote: vi.fn(),
    stop: vi.fn(),
    hold: vi.fn(),
    resumeHeld: vi.fn(),
    retimeActive: vi.fn(),
  };
  const notify = vi.fn();
  const transport = new Transport(
    audio as unknown as OrchestraAudio,
    piece,
    notify,
  );
  const tickAt = (seconds: number) => {
    audio.currentTime = seconds;
    vi.advanceTimersByTime(20);
  };
  return { audio, notify, transport, tickAt };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { setInterval: globalThis.setInterval });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("audio clock transport", () => {
  it("starts manually once and schedules the initial beat ahead on the audio clock", () => {
    const { audio, transport } = setup();
    transport.start();
    transport.start();
    expect(audio.playNote).toHaveBeenCalledTimes(1);
    const [midi, duration, section, dynamics, delay] =
      audio.playNote.mock.calls[0];
    expect([midi, duration, section, dynamics]).toEqual([
      60,
      0.4,
      "violin",
      0.65,
    ]);
    expect(delay).toBeCloseTo(0.04);
    expect(vi.getTimerCount()).toBe(1);
    transport.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves the current beat across tempo changes and pause/resume", () => {
    const { audio, transport, tickAt } = setup();
    transport.start();
    tickAt(10.54);
    expect(transport.state.beat).toBeCloseTo(1);
    transport.setTempo(60);
    expect(audio.retimeActive).toHaveBeenCalledWith(2);
    tickAt(10.79);
    expect(transport.state.beat).toBeCloseTo(1.25);
    transport.pause();
    expect(audio.stop).toHaveBeenCalledTimes(1);
    tickAt(40);
    expect(transport.state.beat).toBeCloseTo(1.25);
    transport.start();
    tickAt(40.54);
    expect(transport.state.beat).toBeCloseTo(1.75);
    transport.dispose();
  });

  it("loops only the selected range, mutes sections and resets range on piece change", () => {
    const { audio, transport, tickAt } = setup();
    transport.setRange(4, 8);
    transport.start();
    expect(audio.playNote.mock.calls[0][0]).toBe(64);
    tickAt(12.04);
    expect(transport.state.loops).toBe(1);
    expect(transport.state.beat).toBeCloseTo(4);
    transport.sections.violin = false;
    audio.playNote.mockClear();
    tickAt(12.54);
    expect(audio.playNote).not.toHaveBeenCalled();
    transport.setPiece({ ...piece, id: "new", bpm: 80 });
    expect(transport.state).toMatchObject({
      beat: 0,
      bpm: 80,
      loops: 0,
      playing: false,
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("finishes a nonlooping range and skips expired notes after a stalled tab", () => {
    const { audio, transport, tickAt } = setup();
    transport.setRange(0, 4);
    transport.setLoop(false);
    transport.start();
    audio.playNote.mockClear();
    tickAt(11.54);
    expect(audio.playNote.mock.calls.map((call) => call[0])).toEqual([63]);
    tickAt(12.04);
    expect(transport.state.playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(audio.stop).toHaveBeenCalled();
  });

  it("rejects nonfinite configuration values without corrupting playback", () => {
    const { transport } = setup();
    transport.setRange(Number.NaN, Infinity);
    transport.setTempo(Number.NaN);
    transport.setDynamics(Number.NaN);
    expect(transport.state).toMatchObject({
      beat: 0,
      bpm: 120,
      dynamics: 0.65,
    });
    transport.setTempo(999);
    expect(transport.state.bpm).toBe(180);
    transport.dispose();
  });

  it("gently corrects gesture phase without duplicating queued onsets", () => {
    const { audio, transport, tickAt } = setup();
    transport.start();
    tickAt(10.49);
    expect(transport.state.beat).toBeCloseTo(0.9);
    const alreadyQueued = audio.playNote.mock.calls.filter(
      (call) => call[0] === 61,
    ).length;
    expect(alreadyQueued).toBe(1);
    transport.syncBeat();
    expect(transport.state.beat).toBeCloseTo(1);
    transport.syncBeat();
    expect(
      audio.playNote.mock.calls.filter((call) => call[0] === 61),
    ).toHaveLength(1);
    tickAt(10.69);
    const before = transport.state.beat;
    transport.syncBeat();
    expect(transport.state.beat).toBeCloseTo(before - 0.12);
    expect(transport.state.beat).toBeGreaterThanOrEqual(0);
    transport.dispose();
  });

  it("ignores beat correction while paused or before the initial audible start", () => {
    const { audio, transport } = setup();
    transport.syncBeat();
    expect(audio.playNote).not.toHaveBeenCalled();
    transport.start();
    transport.syncBeat();
    expect(transport.state.beat).toBe(0);
    transport.pause();
    audio.currentTime = 20;
    transport.syncBeat();
    expect(transport.state.beat).toBe(0);
  });

  it("freezes the musical position while sustaining and resumes with the changed tempo", () => {
    const { audio, transport, tickAt } = setup();
    transport.start();
    tickAt(10.29);
    transport.hold();
    expect(transport.state).toMatchObject({ held: true, playing: false });
    expect(transport.state.beat).toBeCloseTo(0.5);
    expect(audio.hold).toHaveBeenCalledOnce();
    expect(audio.stop).not.toHaveBeenCalled();
    tickAt(20);
    expect(transport.state.beat).toBeCloseTo(0.5);
    expect(vi.getTimerCount()).toBe(0);
    transport.setTempo(60);
    transport.syncBeat();
    transport.hold();
    tickAt(30);
    expect(transport.state.beat).toBeCloseTo(0.5);
    expect(transport.state.held).toBe(true);
    expect(audio.retimeActive).not.toHaveBeenCalled();
    transport.resume();
    expect(audio.resumeHeld).toHaveBeenCalledWith(2);
    expect(vi.getTimerCount()).toBe(1);
    transport.resume();
    expect(vi.getTimerCount()).toBe(1);
    tickAt(30.25);
    expect(transport.state.beat).toBeCloseTo(0.75);
    transport.hold();
    transport.stop();
    expect(transport.state).toMatchObject({
      held: false,
      playing: false,
      beat: 0,
    });
    expect(audio.stop).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("makes explicit staccato and legato selections affect upcoming section notes", () => {
    const { audio, transport } = setup();
    transport.setArticulation("violin", "staccato");
    transport.start();
    expect(audio.playNote.mock.calls[0][1]).toBeCloseTo(0.18);
    expect(audio.playNote.mock.calls[0][5]).toBe("staccato");
    transport.stop();
    audio.playNote.mockClear();
    transport.setArticulation("violin", "legato");
    transport.start();
    expect(audio.playNote.mock.calls[0][1]).toBeCloseTo(0.432);
    transport.dispose();
  });

  it("rejects invalid study timing and ignores invalid note durations", () => {
    const { audio, transport } = setup();
    expect(() => transport.setPiece({ ...piece, totalBeats: 0 })).toThrow(
      RangeError,
    );
    expect(transport.piece).toBe(piece);
    transport.setPiece({
      ...piece,
      notes: [
        { beat: 0, midi: 60, duration: -1, section: "violin" },
        { beat: 0, midi: 60, duration: Number.NaN, section: "violin" },
        { beat: 0, midi: 60, duration: 1, section: "violin" },
      ],
    });
    transport.start();
    expect(audio.playNote).toHaveBeenCalledOnce();
    transport.dispose();
  });
});
