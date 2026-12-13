import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrchestraAudio } from "../../audio";
import { Transport } from "../../transport";
import source from "./upstream-song.json";
import { UPSTREAM_PIECE } from "./song";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the actual Semi-Conductor score adaptation", () => {
  it("retains every selected source event with exact pitch and musical time", () => {
    expect(
      source.tracks.reduce((sum, track) => sum + track.notes.length, 0),
    ).toBe(701);
    expect(UPSTREAM_PIECE.notes).toHaveLength(701);
    expect(UPSTREAM_PIECE.totalBeats).toBe(92);
    const sectionMap = {
      violin: "violin",
      "string ensemble 1": "violin",
      viola: "viola",
      cello: "cello",
      contrabass: "bass",
    } as Record<string, string>;
    const expected = source.tracks
      .flatMap((track) =>
        sectionMap[track.instrument]
          ? track.notes.map((note) => ({
              midi: note.midi,
              section: sectionMap[track.instrument],
              beat: (note.time * source.header.bpm) / 60,
              duration: (note.duration * source.header.bpm) / 60,
            }))
          : [],
      )
      .sort((a, b) => a.beat - b.beat);
    expect(UPSTREAM_PIECE.notes).toHaveLength(expected.length);
    expected.forEach((note, i) => {
      expect(UPSTREAM_PIECE.notes[i]).toMatchObject({
        midi: note.midi,
        section: note.section,
      });
      expect(UPSTREAM_PIECE.notes[i].beat).toBeCloseTo(note.beat, 10);
      expect(UPSTREAM_PIECE.notes[i].duration).toBeCloseTo(note.duration, 10);
    });
    expect(
      expected.some(
        (note) => Math.abs(note.beat * 2 - Math.round(note.beat * 2)) > 0.4,
      ),
    ).toBe(true);
  });

  it("schedules all 701 events including sixteenths and simultaneous chords on the audio clock", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { setInterval: globalThis.setInterval });
    const scheduled: Array<{ midi: number; section: string; time: number }> =
      [];
    const audio = {
      currentTime: 10,
      stop: vi.fn(),
      playNote: (
        midi: number,
        _duration: number,
        section: string,
        _velocity: number,
        delay: number,
      ) => scheduled.push({ midi, section, time: audio.currentTime + delay }),
    };
    const transport = new Transport(
      audio as unknown as OrchestraAudio,
      UPSTREAM_PIECE,
      () => undefined,
    );
    transport.setLoop(false);
    transport.start();
    const duration = (UPSTREAM_PIECE.totalBeats * 60) / UPSTREAM_PIECE.bpm;
    for (let seconds = 0.02; seconds <= duration + 0.1; seconds += 0.02) {
      audio.currentTime = 10 + seconds;
      vi.advanceTimersByTime(20);
    }
    expect(scheduled).toHaveLength(701);
    UPSTREAM_PIECE.notes.forEach((note, i) => {
      expect(scheduled[i].midi).toBe(note.midi);
      expect(scheduled[i].section).toBe(note.section);
      expect(scheduled[i].time).toBeCloseTo(
        10.04 + (note.beat * 60) / UPSTREAM_PIECE.bpm,
        8,
      );
    });
    expect(transport.state.playing).toBe(false);
    transport.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
