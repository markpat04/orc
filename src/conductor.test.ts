import { describe, expect, it } from "vitest";
import { ConductorEngine, type Point } from "./conductor";

function hand(y: number, open = true): Point[] {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: y - 0.05 }));
  points[0] = { x: 0.5, y };
  points[9] = { x: 0.5, y: y - 0.1 };
  for (const [tip, pip] of [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ]) {
    points[pip] = { x: 0.5, y: y - 0.08 };
    points[tip] = { x: 0.5, y: y - (open ? 0.17 : 0.04) };
  }
  return points;
}

function stroke(engine: ConductorEngine, start: number, raised = false) {
  const preparation = raised
    ? Array.from(
        { length: 6 },
        (_, i) =>
          engine.process({ time: start + i * 40, right: hand(0.28) }).events,
      ).flat()
    : [];
  const motionStart = raised ? start + 240 : start;
  const y = raised
    ? [0.28, 0.32, 0.42, 0.54, 0.6, 0.54, 0.44]
    : [0.44, 0.46, 0.53, 0.62, 0.66, 0.59, 0.48];
  return [
    ...preparation,
    ...y.flatMap(
      (position, i) =>
        engine.process({ time: motionStart + i * 40, right: hand(position) })
          .events,
    ),
  ];
}

describe("ConductorEngine", () => {
  it("detects one beat on a downward stroke and upward reversal", () => {
    const engine = new ConductorEngine();
    expect(
      stroke(engine, 0).filter((event) => event.type === "beat"),
    ).toHaveLength(1);
  });

  it("requires a preparatory raised open hand before emitting start", () => {
    expect(
      stroke(new ConductorEngine(), 0).some((event) => event.type === "start"),
    ).toBe(false);
    expect(
      stroke(new ConductorEngine(), 0, true).some(
        (event) => event.type === "start",
      ),
    ).toBe(true);
  });

  it("does not restart the music on every raised stroke", () => {
    const engine = new ConductorEngine();
    const first = stroke(engine, 0, true);
    engine.process({ time: 600, right: hand(0.28) });
    const second = stroke(engine, 800, true);
    expect(first.filter((event) => event.type === "start")).toHaveLength(1);
    expect(second.filter((event) => event.type === "start")).toHaveLength(0);
  });

  it("estimates tempo from repeated strokes", () => {
    const engine = new ConductorEngine();
    for (let i = 0; i < 5; i++) {
      stroke(engine, i * 600);
      // Supply intermediate frames: a camera gap must not masquerade as a beat.
      engine.process({ time: i * 600 + 400, right: hand(0.44) });
    }
    expect(
      engine.process({ time: 2900, right: hand(0.44) }).bpm,
    ).toBeGreaterThanOrEqual(95);
    expect(
      engine.process({ time: 2901, right: hand(0.44) }).bpm,
    ).toBeLessThanOrEqual(105);
  });

  it("does not advertise a measured tempo until two beats exist", () => {
    const engine = new ConductorEngine();
    stroke(engine, 0);
    expect(engine.process({ time: 400, right: hand(0.44) }).tempoReady).toBe(
      false,
    );
    stroke(engine, 600);
    expect(engine.process({ time: 1000, right: hand(0.44) }).tempoReady).toBe(
      true,
    );
  });

  it("does not arm from a fleeting raised open hand", () => {
    const engine = new ConductorEngine();
    const events = [0.28, 0.32, 0.42, 0.54, 0.6, 0.54, 0.44].flatMap(
      (y, i) => engine.process({ time: i * 40, right: hand(y) }).events,
    );
    expect(events.some((event) => event.type === "start")).toBe(false);
  });

  it("does not count small stationary camera jitter as beats", () => {
    const engine = new ConductorEngine();
    const events = Array.from(
      { length: 100 },
      (_, i) =>
        engine.process({
          time: i * 33,
          right: hand(0.5 + Math.sin(i) * 0.003),
        }).events,
    ).flat();
    expect(events).toEqual([]);
  });

  it("emits a single stop after a sustained fist", () => {
    const engine = new ConductorEngine();
    const events = Array.from(
      { length: 35 },
      (_, i) =>
        engine.process({ time: i * 33, right: hand(0.5, false) }).events,
    ).flat();
    expect(events.filter((event) => event.type === "stop")).toHaveLength(1);
    expect(events.filter((event) => event.type === "beat")).toHaveLength(0);
  });

  it("clears partial motion after tracking loss", () => {
    const engine = new ConductorEngine();
    engine.process({ time: 0, right: hand(0.4) });
    engine.process({ time: 80, right: hand(0.7) });
    expect(engine.process({ time: 100 }).tracking).toBe(false);
    expect(engine.process({ time: 150, right: hand(0.3) }).events).toEqual([]);
  });

  it("clears partial motion after a long camera gap", () => {
    const engine = new ConductorEngine();
    engine.process({ time: 0, right: hand(0.4) });
    engine.process({ time: 80, right: hand(0.7) });
    expect(engine.process({ time: 700, right: hand(0.3) }).events).toEqual([]);
  });

  it("supports a left conducting hand and rejects malformed landmarks", () => {
    const engine = new ConductorEngine({ handedness: "left" });
    expect(engine.process({ time: 0, right: hand(0.5) }).tracking).toBe(false);
    expect(engine.process({ time: 33, left: hand(0.5) }).tracking).toBe(true);
    const invalid = hand(0.5);
    invalid[8].x = NaN;
    expect(engine.process({ time: 66, left: invalid }).tracking).toBe(false);
  });

  it("changes dynamics smoothly from the independent hand height", () => {
    const engine = new ConductorEngine();
    const soft = engine.process({
      time: 0,
      right: hand(0.5),
      left: hand(0.85),
    });
    const louder = engine.process({
      time: 33,
      right: hand(0.5),
      left: hand(0.2),
    });
    expect(louder.dynamics).toBeGreaterThan(soft.dynamics);
    expect(louder.dynamics - soft.dynamics).toBeLessThan(0.2);
  });

  it("cues a mirrored section zone only after a sustained index point", () => {
    const engine = new ConductorEngine();
    const pointer = hand(0.5, false);
    pointer[8] = { x: 0.9, y: 0.33 };
    const frames = Array.from({ length: 9 }, (_, i) =>
      engine.process({ time: i * 100, right: hand(0.5), left: pointer }),
    );
    expect(frames.slice(0, 4).flatMap((frame) => frame.events)).toEqual([]);
    const cues = frames
      .flatMap((frame) => frame.events)
      .filter((event) => event.type === "cue");
    expect(cues).toEqual([{ type: "cue", time: 400, section: "violin" }]);
  });

  it("cancels a partial cue when the conducting hand becomes a fist", () => {
    const engine = new ConductorEngine();
    const pointer = hand(0.5, false);
    pointer[8] = { x: 0.9, y: 0.33 };
    for (let i = 0; i < 4; i++)
      engine.process({ time: i * 100, right: hand(0.5), left: pointer });
    engine.process({ time: 400, right: hand(0.5, false), left: pointer });
    expect(
      engine.process({ time: 500, right: hand(0.5), left: pointer }).events,
    ).toEqual([]);
  });
});
