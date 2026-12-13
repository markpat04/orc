import { describe, expect, it } from "vitest";
import type { HandFrame, Point } from "./conductor";
import { TrainingEngine, type ConductingLesson } from "./training";
import { BASIC_PATTERN_POINTS } from "./pedagogy";

function landmarks(
  x: number,
  y: number,
  handedness: "left" | "right",
): Point[] {
  const rawX = handedness === "right" ? 1 - x : x;
  const points = Array.from({ length: 21 }, () => ({ x: rawX, y }));
  // Fingers need not be open. The middle metacarpal only supplies a relative hand-size reference.
  points[9] = { x: rawX, y: y - 0.1 };
  return points;
}

function path(
  engine: TrainingEngine,
  positions: Point[],
  handedness: "left" | "right" = "right",
  start = 0,
) {
  const frames: HandFrame[] = [
    {
      time: start,
      [handedness]: landmarks(positions[0].x, positions[0].y, handedness),
    },
  ];
  let time = start;
  for (let index = 1; index < positions.length; index++) {
    const a = positions[index - 1],
      b = positions[index];
    for (let step = 1; step <= 6; step++) {
      time += 60;
      frames.push({
        time,
        [handedness]: landmarks(
          a.x + ((b.x - a.x) * step) / 6,
          a.y + ((b.y - a.y) * step) / 6,
          handedness,
        ),
      });
    }
  }
  return frames.map((frame) => engine.process(frame));
}

const four: Point[] = [
  { x: 0.5, y: 0.25 },
  { x: 0.5, y: 0.65 },
  { x: 0.25, y: 0.65 },
  { x: 0.75, y: 0.65 },
  { x: 0.5, y: 0.25 },
  { x: 0.5, y: 0.65 },
];

describe("conservative conducting-study observations", () => {
  it.each([2, 3, 4] as const)(
    "follows the displayed canonical %i-beat reference over three cycles with either hand",
    (meter) => {
      const points = BASIC_PATTERN_POINTS[meter].map(([x, y]) => ({
        x: x / 210,
        y: y / 165,
      }));
      const route = [
        points.at(-1)!,
        ...points,
        ...points,
        ...points,
        points[0],
      ];
      for (const handedness of ["right", "left"] as const) {
        const frames = path(
          new TrainingEngine({ meter, handedness }),
          route,
          handedness,
        );
        const observed = frames
          .filter((frame) =>
            frame.events.some((event) => event.type === "beat"),
          )
          .map((frame) => frame.beatIndex);
        expect(observed).toEqual(
          Array.from({ length: meter * 3 }, (_, index) => (index % meter) + 1),
        );
        expect(
          frames.some(
            (frame) => frame.patternStatus === "Pattern needs review",
          ),
        ).toBe(false);
        expect(frames.at(-1)?.tempoReady).toBe(true);
      }
    },
  );

  it("observes down–in–out–up, including horizontal beats in four", () => {
    const frames = path(new TrainingEngine({ meter: 4 }), four);
    const observed = frames.filter((frame) =>
      frame.events.some((event) => event.type === "beat"),
    );
    expect(observed.map((frame) => frame.beatIndex)).toEqual([1, 2, 3, 4]);
    expect(observed.some((frame) => frame.tempoReady)).toBe(true);
    expect(
      frames
        .flatMap((frame) => frame.events)
        .some((event) => event.type === "start"),
    ).toBe(false);
  });

  it("mirrors the pattern for the left conducting hand", () => {
    const frames = path(
      new TrainingEngine({ meter: 4, handedness: "left" }),
      four,
      "left",
    );
    expect(
      frames
        .filter((frame) => frame.events.some((event) => event.type === "beat"))
        .map((frame) => frame.beatIndex),
    ).toEqual([1, 2, 3, 4]);
  });

  it("observes the three-beat down–out–up pattern", () => {
    const positions = [four[0], four[1], four[3], four[4], four[5]];
    const frames = path(new TrainingEngine({ meter: 3 }), positions);
    expect(
      frames
        .filter((frame) => frame.events.some((event) => event.type === "beat"))
        .map((frame) => frame.beatIndex),
    ).toEqual([1, 2, 3]);
  });

  it("observes two-beat down–up without a horizontal beat", () => {
    const frames = path(new TrainingEngine({ meter: 2 }), [
      four[0],
      four[1],
      four[0],
      four[1],
    ]);
    expect(
      frames
        .filter((frame) => frame.events.some((event) => event.type === "beat"))
        .map((frame) => frame.beatIndex),
    ).toEqual([1, 2]);
  });

  it("requires explicit arming and relative upward preparation for the beat-one entry exercise", () => {
    const engine = new TrainingEngine({ lesson: "preparation" });
    engine.arm();
    const frames = path(engine, [four[1], ...four]);
    expect(
      frames
        .flatMap((frame) => frame.events)
        .filter((event) => event.type === "start"),
    ).toHaveLength(1);
  });

  it("does not start from a downbeat alone even when armed", () => {
    const engine = new TrainingEngine({ lesson: "preparation" });
    engine.arm();
    const frames = path(engine, four.slice(0, 3));
    expect(
      frames
        .flatMap((frame) => frame.events)
        .filter((event) => event.type === "start"),
    ).toHaveLength(0);
  });

  it("does not require a fixed high-hand position or open palm", () => {
    const engine = new TrainingEngine({ lesson: "preparation" });
    engine.arm();
    const shifted = [four[1], ...four].map((point) => ({
      x: point.x,
      y: point.y + 0.15,
    }));
    expect(
      path(engine, shifted)
        .flatMap((frame) => frame.events)
        .some((event) => event.type === "start"),
    ).toBe(true);
  });

  it("clears preparation and partial motion after tracking loss", () => {
    const engine = new TrainingEngine();
    engine.arm();
    engine.process({ time: 0, right: landmarks(0.5, 0.65, "right") });
    engine.process({ time: 100, right: landmarks(0.5, 0.3, "right") });
    const lost = engine.process({ time: 150 });
    expect(lost.tracking).toBe(false);
    expect(lost.armed).toBe(false);
    expect(
      engine.process({ time: 200, right: landmarks(0.5, 0.7, "right") }).events,
    ).toEqual([]);
  });

  it("does not infer a beat after a stalled camera or out-of-order timestamp", () => {
    const engine = new TrainingEngine();
    engine.process({ time: 0, right: landmarks(0.5, 0.2, "right") });
    engine.process({ time: 100, right: landmarks(0.5, 0.7, "right") });
    expect(
      engine.process({ time: 700, right: landmarks(0.2, 0.7, "right") }).events,
    ).toEqual([]);
    expect(
      engine.process({ time: 650, right: landmarks(0.8, 0.7, "right") }).events,
    ).toEqual([]);
  });

  it("does not emit performance commands or gain changes in observational lessons", () => {
    const lessons: ConductingLesson[] = [
      "release",
      "dynamics",
      "fermata",
      "cue",
      "articulation",
    ];
    for (const lesson of lessons) {
      const engine = new TrainingEngine({ lesson });
      engine.arm();
      const frames = path(engine, [four[1], ...four]);
      expect(frames.flatMap((frame) => frame.events)).toEqual([]);
      expect(frames.every((frame) => frame.dynamics === 0.65)).toBe(true);
      expect(frames.at(-1)?.patternStatus).toBe("Observation only");
    }
  });

  it("reports ambiguity instead of approving a different direction as correct", () => {
    const engine = new TrainingEngine({ meter: 4 });
    const frames = path(engine, [four[0], four[1], four[3], four[4]]);
    expect(
      frames.some((frame) => frame.patternStatus === "Pattern needs review"),
    ).toBe(true);
  });

  it("does not count stationary tracking jitter as beats", () => {
    const engine = new TrainingEngine();
    const frames = Array.from({ length: 100 }, (_, i) =>
      engine.process({
        time: i * 33,
        right: landmarks(
          0.5 + Math.sin(i) * 0.001,
          0.5 + Math.cos(i) * 0.001,
          "right",
        ),
      }),
    );
    expect(frames.flatMap((frame) => frame.events)).toEqual([]);
  });
});
