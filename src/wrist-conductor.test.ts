import { describe, expect, it } from "vitest";
import type { VisionResult } from "./camera";
import type { BodyPoint } from "./body-wrists";
import { BASIC_PATTERN_POINTS } from "./pedagogy";
import { WristConductor } from "./wrist-conductor";

type XY = { x: number; y: number };
function result(
  time: number,
  point: XY,
  hand: "left" | "right" = "right",
  transform = (p: XY) => p,
): VisionResult {
  const body: BodyPoint[] = Array.from({ length: 33 }, () => ({
    ...transform({ x: 0.5, y: 0.5 }),
    visibility: 0.95,
  }));
  body[11] = { ...transform({ x: 0.7, y: 0.4 }), visibility: 0.95 };
  body[12] = { ...transform({ x: 0.3, y: 0.4 }), visibility: 0.95 };
  const raw = transform({
    x: hand === "right" ? 1 - point.x : point.x,
    y: point.y,
  });
  body[hand === "right" ? 16 : 15] = { ...raw, visibility: 0.95 };
  return {
    frame: { time, [hand]: [raw] },
    hands: [[raw]],
    inferenceMs: 10,
    bodyLandmarks: body,
    bodyLandmarksTime: time,
  };
}

function run(
  meter: 2 | 3 | 4,
  hand: "left" | "right" = "right",
  amplitude = 1,
  transform = (p: XY) => p,
) {
  const engine = new WristConductor({ meter, handedness: hand });
  const points = BASIC_PATTERN_POINTS[meter].map(([x, y]) => ({
    x: 0.5 + (x / 210 - 0.5) * amplitude,
    y: 0.5 + (y / 165 - 0.5) * amplitude,
  }));
  const positions = [
    points[0],
    points.at(-1)!,
    ...points,
    ...points,
    ...points,
    points[0],
  ];
  let time = 0;
  const snapshots = [
    engine.process(result(time, positions[0], hand, transform)),
  ];
  for (let i = 1; i < positions.length; i++)
    for (let step = 1; step <= 12; step++) {
      time += 40;
      const a = positions[i - 1],
        b = positions[i];
      snapshots.push(
        engine.process(
          result(
            time,
            {
              x: a.x + ((b.x - a.x) * step) / 12,
              y: a.y + ((b.y - a.y) * step) / 12,
            },
            hand,
            transform,
          ),
        ),
      );
    }
  return { snapshots, engine, time, point: positions.at(-1)! };
}

describe("wrist-timed conducting", () => {
  it("labels held shoulder context and safely rebases after its bounded lease expires", () => {
    const { engine, time, point } = run(4);
    let observation = engine.process(result(time + 33, point));
    const lastBodyTime = time + 33;
    for (let i = 1; i <= 25; i++) {
      const input = result(lastBodyTime + i * 33, point);
      delete input.bodyLandmarks;
      delete input.bodyLandmarksTime;
      observation = engine.process(input);
      expect(observation.events).toEqual([]);
      if (i === 7) {
        expect(observation.reference).toBe("shoulders");
        expect(observation.referenceFresh).toBe(false);
        expect(observation.referenceAgeMs).toBe(231);
        expect(observation.label).toContain("cached shoulder reference");
      }
    }
    expect(observation.reference).toBe("wrist-only");
    expect(observation.referenceAgeMs).toBeNull();
    expect(observation.beatIndex).toBe(4);
    expect(observation.tempoReady).toBe(true);
    const refreshed = engine.process(result(lastBodyTime + 26 * 33, point));
    expect(refreshed.reference).toBe("shoulders");
    expect(refreshed.referenceFresh).toBe(true);
    expect(refreshed.events).toEqual([]);
    expect(refreshed.beatIndex).toBe(4);
  });

  it.each([180, 350])(
    "keeps hand timing continuous with %i ms body refresh and one missed pose",
    (cadence) => {
      const engine = new WristConductor({ meter: 4 });
      const points = BASIC_PATTERN_POINTS[4].map(([x, y]) => ({
        x: x / 210,
        y: y / 165,
      }));
      const route = [
        points[0],
        points[3],
        ...points,
        ...points,
        ...points,
        points[0],
      ];
      let time = 0,
        nextPose = 0,
        attempt = 0;
      let latestBody: Pick<
        VisionResult,
        "bodyLandmarks" | "bodyLandmarksTime"
      > = {};
      const snapshots: ReturnType<WristConductor["process"]>[] = [];
      function observe(point: XY) {
        const input = result(time, point);
        if (time >= nextPose) {
          attempt++;
          if (attempt !== 3)
            latestBody = {
              bodyLandmarks: input.bodyLandmarks,
              bodyLandmarksTime: time,
            };
          nextPose = time + cadence;
        }
        input.bodyLandmarks = latestBody.bodyLandmarks;
        input.bodyLandmarksTime = latestBody.bodyLandmarksTime;
        if (time - (latestBody.bodyLandmarksTime ?? -Infinity) > 600) {
          delete input.bodyLandmarks;
          delete input.bodyLandmarksTime;
        }
        snapshots.push(engine.process(input));
      }
      observe(route[0]);
      for (let i = 1; i < route.length; i++)
        for (let step = 1; step <= 15; step++) {
          time += 1000 / 30;
          const a = route[i - 1],
            b = route[i];
          observe({
            x: a.x + ((b.x - a.x) * step) / 15,
            y: a.y + ((b.y - a.y) * step) / 15,
          });
        }
      const beats = snapshots.filter((snapshot) =>
        snapshot.events.some((event) => event.type === "beat"),
      );
      expect(beats.map((snapshot) => snapshot.beatIndex)).toEqual([
        1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4,
      ]);
      expect(beats.at(-1)?.bpm).toBe(120);
      expect(
        snapshots
          .flatMap((snapshot) => snapshot.events)
          .filter((event) => event.type === "start"),
      ).toHaveLength(1);
    },
  );

  it("follows repeated vertical pulses in four without counting their upper rebounds", () => {
    const engine = new WristConductor({ meter: 4 });
    const bottom = { x: 0.5, y: 0.7 },
      top = { x: 0.5, y: 0.3 };
    const route = [
      bottom,
      top,
      ...Array.from({ length: 10 }, () => [bottom, top]).flat(),
    ];
    let time = 0;
    const snapshots = [engine.process(result(time, route[0]))];
    for (let index = 1; index < route.length; index++)
      for (let step = 1; step <= 6; step++) {
        time += 40;
        const a = route[index - 1],
          b = route[index];
        snapshots.push(
          engine.process(
            result(time, { x: 0.5, y: a.y + ((b.y - a.y) * step) / 6 }),
          ),
        );
      }
    const beats = snapshots.filter((snapshot) =>
      snapshot.events.some((event) => event.type === "beat"),
    );
    expect(beats).toHaveLength(10);
    expect(beats.map((snapshot) => snapshot.beatIndex)).toEqual([
      1, 2, 3, 4, 1, 2, 3, 4, 1, 2,
    ]);
    expect(beats.at(-1)?.bpm).toBe(125);
    expect(beats.every((snapshot) => snapshot.pulseStyle === "pulse")).toBe(
      true,
    );
    expect(
      snapshots
        .flatMap((snapshot) => snapshot.events)
        .filter((event) => event.type === "start"),
    ).toHaveLength(1);
  });

  it.each([2, 3, 4] as const)(
    "recognizes preparation and the canonical %i pattern with either hand",
    (meter) => {
      for (const hand of ["left", "right"] as const) {
        const { snapshots } = run(meter, hand);
        expect(
          snapshots.flatMap((s) => s.events).filter((e) => e.type === "start"),
        ).toHaveLength(1);
        const beats = snapshots.filter((s) =>
          s.events.some((e) => e.type === "beat"),
        );
        expect(beats.map((s) => s.beatIndex)).toEqual(
          Array.from({ length: meter * 3 }, (_, i) => (i % meter) + 1),
        );
        expect(beats.at(-1)?.bpm).toBeCloseTo(125, 0);
      }
    },
  );

  it("measures beat intervals rather than gesture distance", () => {
    const large = run(4, "right", 1).snapshots.filter((s) =>
      s.events.some((e) => e.type === "beat"),
    );
    const small = run(4, "right", 0.25).snapshots.filter((s) =>
      s.events.some((e) => e.type === "beat"),
    );
    expect(small).toHaveLength(large.length);
    expect(Math.abs(small.at(-1)!.bpm - large.at(-1)!.bpm)).toBeLessThanOrEqual(
      3,
    );
  });

  it("starts only at the downward-to-rebound ictus after preparation", () => {
    const snapshots = run(4).snapshots;
    const start = snapshots
      .flatMap((snapshot) => snapshot.events)
      .find((event) => event.type === "start");
    expect(start?.time).toBeGreaterThanOrEqual(960);
    expect(start?.time).toBeLessThanOrEqual(1040);
    expect(
      snapshots
        .flatMap((snapshot) => snapshot.events)
        .filter((event) => event.type === "beat" && event.time < 960),
    ).toEqual([]);
  });

  it("compensates aspect-correct shoulder rotation rather than counting camera roll", () => {
    const angle = 0.16,
      ratio = 4 / 3;
    const rotated = run(4, "right", 1, (p) => {
      const x = (p.x - 0.5) * ratio,
        y = p.y - 0.5;
      return {
        x: 0.5 + (x * Math.cos(angle) - y * Math.sin(angle)) / ratio,
        y: 0.5 + x * Math.sin(angle) + y * Math.cos(angle),
      };
    }).snapshots.filter((snapshot) =>
      snapshot.events.some((event) => event.type === "beat"),
    );
    expect(rotated.map((snapshot) => snapshot.beatIndex)).toEqual([
      1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4,
    ]);
    expect(rotated.at(-1)?.bpm).toBe(125);
  });

  it("uses the actual source aspect ratio ahead of the configured fallback", () => {
    const ordinary = new WristConductor({ aspectRatio: 4 / 3 });
    const overridden = new WristConductor({ aspectRatio: 2 });
    const points = BASIC_PATTERN_POINTS[4].map(([x, y]) => ({
      x: x / 210,
      y: y / 165,
    }));
    const route = [points[0], points[3], ...points, ...points, points[0]];
    let time = 0;
    const a: number[] = [],
      b: number[] = [];
    for (let i = 1; i < route.length; i++)
      for (let step = 0; step <= 12; step++) {
        const p = {
          x: route[i - 1].x + ((route[i].x - route[i - 1].x) * step) / 12,
          y: route[i - 1].y + ((route[i].y - route[i - 1].y) * step) / 12,
        };
        const input = { ...result(time, p), imageAspectRatio: 4 / 3 };
        if (
          ordinary.process(input).events.some((event) => event.type === "beat")
        )
          a.push(time);
        if (
          overridden
            .process(input)
            .events.some((event) => event.type === "beat")
        )
          b.push(time);
        time += 40;
      }
    expect(b).toEqual(a);
    expect(a.length).toBeGreaterThanOrEqual(8);
  });

  it("is invariant to whole-body translation and scale with fresh shoulder context", () => {
    const ordinary = run(4).snapshots.filter((s) =>
      s.events.some((e) => e.type === "beat"),
    );
    const moved = run(4, "right", 1, (p) => ({
      x: 0.2 + p.x * 0.6,
      y: 0.1 + p.y * 0.6,
    })).snapshots.filter((s) => s.events.some((e) => e.type === "beat"));
    expect(moved.map((s) => s.beatIndex)).toEqual(
      ordinary.map((s) => s.beatIndex),
    );
    expect(moved.at(-1)?.bpm).toBe(ordinary.at(-1)?.bpm);
  });

  it("does not create beats from a stationary wrist moving with the upper body", () => {
    const engine = new WristConductor();
    const events = Array.from(
      { length: 120 },
      (_, i) =>
        engine.process(
          result(i * 33, { x: 0.5, y: 0.5 }, "right", (p) => ({
            x: p.x + Math.sin(i * 0.1) * 0.08,
            y: p.y + Math.cos(i * 0.1) * 0.06,
          })),
        ).events,
    ).flat();
    expect(events).toEqual([]);
  });

  it("rejects whole-body roll and changing body scale as musical beats", () => {
    const engine = new WristConductor();
    const events = Array.from({ length: 120 }, (_, i) => {
      const angle = Math.sin(i * 0.08) * 0.18,
        scale = 0.8 + Math.cos(i * 0.06) * 0.08,
        ratio = 4 / 3;
      return engine.process(
        result(i * 33, { x: 0.5, y: 0.55 }, "right", (p) => {
          const x = (p.x - 0.5) * ratio * scale,
            y = (p.y - 0.5) * scale;
          return {
            x: 0.5 + (x * Math.cos(angle) - y * Math.sin(angle)) / ratio,
            y: 0.5 + x * Math.sin(angle) + y * Math.cos(angle),
          };
        }),
      ).events;
    }).flat();
    expect(events).toEqual([]);
  });

  it("rejects a discontinuous wrist jump and requires a new preparation", () => {
    const engine = new WristConductor();
    engine.process(result(0, { x: 0.5, y: 0.2 }));
    const jumped = engine.process(result(33, { x: 0.5, y: 0.85 }));
    expect(jumped.events).toEqual([]);
    expect(jumped.label).toContain("jump");
    expect(engine.process(result(66, { x: 0.5, y: 0.85 })).events).toEqual([]);
  });

  it("rejects stationary jitter and does not stop merely because hands become still", () => {
    const { engine, time, point } = run(4);
    const events = Array.from(
      { length: 120 },
      (_, i) =>
        engine.process(
          result(time + (i + 1) * 33, {
            x: point.x + Math.sin(i) * 0.0008,
            y: point.y + Math.cos(i) * 0.0008,
          }),
        ).events,
    ).flat();
    expect(events.some((e) => e.type === "stop")).toBe(false);
    expect(events.filter((e) => e.type === "beat")).toHaveLength(0);
  });

  it("requires new preparation after tracking loss, never a reacquisition jump", () => {
    const { engine, time } = run(4);
    expect(
      engine.process({ frame: { time: time + 40 }, hands: [], inferenceMs: 5 })
        .tracking,
    ).toBe(false);
    const recovered = engine.process(result(time + 80, { x: 0.5, y: 0.8 }));
    expect(recovered.events).toEqual([]);
    expect(recovered.tempoReady).toBe(false);
    expect(recovered.tracking).toBe(true);
    expect(recovered.label).not.toContain("unavailable");
  });

  it("only accepts fresh confident body-wrist fallback without fabricating fingers", () => {
    const engine = new WristConductor();
    const fresh = result(100, { x: 0.5, y: 0.5 });
    fresh.frame = { time: 100 };
    fresh.hands = [];
    expect(engine.process(fresh).tracking).toBe(true);
    const stale = { ...fresh, frame: { time: 300 } };
    expect(engine.process(stale).tracking).toBe(false);
    const weak = result(400, { x: 0.5, y: 0.5 });
    weak.frame = { time: 400 };
    weak.hands = [];
    weak.bodyLandmarks![16].visibility = 0.2;
    expect(engine.process(weak).tracking).toBe(false);
  });

  it("does not interpret switching between hand and body wrist centers as a beat", () => {
    const { engine, time } = run(4);
    const fallback = result(time + 40, { x: 0.5, y: 0.3 });
    fallback.frame = { time: time + 40 };
    fallback.hands = [];
    expect(engine.process(fallback).events).toEqual([]);
    expect(
      engine.process(result(time + 80, { x: 0.5, y: 0.65 })).events,
    ).toEqual([]);
  });

  it("falls back to actual single-wrist observations without requiring body or fingers", () => {
    const engine = new WristConductor();
    const observed = result(0, { x: 0.5, y: 0.5 });
    delete observed.bodyLandmarks;
    delete observed.bodyLandmarksTime;
    const snapshot = engine.process(observed);
    expect(snapshot.tracking).toBe(true);
    expect(snapshot.reference).toBe("wrist-only");
  });
});

describe("live video cadence", () => {
  it.each([33, 67, 100, 150, 200, 250])(
    "keeps a600ms pulse near100BPM at%s-ms sampling",
    (step) => {
      const engine = new WristConductor({ meter: 4, initialBpm: 140 });
      const snapshots = [];
      for (let time = 0; time < 12000; time += step) {
        const phase = (time % 600) / 600;
        snapshots.push(
          engine.process(
            result(time, {
              x: 0.68,
              y: 0.65 - 0.28 * (phase < 0.5 ? phase * 2 : (1 - phase) * 2),
            }),
          ),
        );
      }
      const ready = snapshots.filter((snapshot) => snapshot.tempoReady);
      expect(ready.length).toBeGreaterThan(4);
      expect(ready.at(-1)!.bpm).toBeGreaterThanOrEqual(90);
      expect(ready.at(-1)!.bpm).toBeLessThanOrEqual(110);
    },
  );
});
