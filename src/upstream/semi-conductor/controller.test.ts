import { describe, expect, it } from "vitest";
import type { HandFrame } from "../../conductor";
import {
  SemiConductorController,
  getBpmFromDistances,
  getHandZone,
  getNormalisedHeight,
} from "./controller";
import {
  arrayWithLargestVariation,
  getAverageDifference,
  NumberSmoother,
  PositionSmoother,
} from "./math";

function frame(time: number, y = 0.5, x = 0.5): HandFrame {
  return { time, left: [{ x: x - 0.15, y }], right: [{ x: x + 0.15, y }] };
}

describe("Semi-Conductor upstream math parity", () => {
  it("preserves average absolute radial differences and the upstream tempo formula", () => {
    const distances = [0.1, 0.12, 0.11, 0.13, 0.12];
    expect(getAverageDifference(distances)).toBeCloseTo(0.015);
    expect(getBpmFromDistances(distances, 50, 0.5)).toBeCloseTo(90);
    expect(getBpmFromDistances(distances, 100, 0.5)).toBeCloseTo(45);
    expect(getBpmFromDistances(distances, 50, 1)).toBeCloseTo(45);
  });

  it("selects the hand with largest radial variation, preserving the first on ties", () => {
    const first = [0.2, 0.3, 0.2];
    const second = [0.1, 0.4, 0.2];
    expect(arrayWithLargestVariation([first, second])).toBe(second);
    expect(arrayWithLargestVariation([first, first])).toBe(first);
    expect(arrayWithLargestVariation([])).toEqual([]);
  });

  it("preserves position .67 and tempo .8 smoothing without sharing state", () => {
    const positions = new PositionSmoother();
    positions.smooth({ x: 0.2, y: 0.4 });
    const result = positions.smooth({ x: 0.8, y: 0.1 });
    expect(result.x).toBeCloseTo(0.398);
    expect(result.y).toBeCloseTo(0.301);
    const tempo = new NumberSmoother();
    expect(tempo.smooth(100, 0.8)).toBe(100);
    expect(tempo.smooth(200, 0.8)).toBe(120);
    expect(new NumberSmoother().smooth(200, 0.8)).toBe(200);
    expect(new PositionSmoother().smooth({ x: 0.8, y: 0.1 })).toEqual({
      x: 0.8,
      y: 0.1,
    });
  });

  it("handles empty, zero and nonfinite inputs without NaN", () => {
    expect(getAverageDifference([])).toBe(0);
    expect(getAverageDifference([1])).toBe(0);
    expect(getAverageDifference([1, NaN])).toBe(0);
    expect(getBpmFromDistances([1, 2], 0, 0.5)).toBe(0);
    expect(getBpmFromDistances([1, 2], 50, 0)).toBe(0);
    const smoother = new NumberSmoother();
    expect(smoother.smooth(0, 0.8)).toBe(0);
    expect(smoother.smooth(100, 0.8)).toBe(20);
    expect(smoother.smooth(NaN, 0.8)).toBe(20);
  });

  it("mirrors midpoint zones and explicitly resolves both original boundary gaps", () => {
    const zone = (mirrored: number) =>
      getHandZone({ x: 1 - mirrored, y: 0.5 }, { x: 1 - mirrored, y: 0.5 });
    expect(zone(0)).toBe("left");
    expect(zone(0.3)).toBe("left");
    expect(zone(260 / 600)).toBe("center");
    expect(zone(0.5)).toBe("center");
    expect(zone(340 / 600)).toBe("center");
    expect(zone(0.7)).toBe("right");
    expect(zone(1)).toBe("right");
  });

  it("uses the highest wrist for normalized height and bounds output", () => {
    expect(getNormalisedHeight({ x: 0.2, y: 0.7 }, { x: 0.8, y: 0.25 })).toBe(
      0.75,
    );
    expect(getNormalisedHeight({ x: 0.2, y: -1 }, { x: 0.8, y: 2 })).toBe(1);
    expect(getNormalisedHeight({ x: 0.2, y: 2 }, { x: 0.8, y: 2 })).toBe(0);
  });
});

describe("SemiConductorController session state", () => {
  it("can start and pause with valid wrist frames spaced 400 ms apart", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    const moving = Array.from({ length: 10 }, (_, i) =>
      controller.process(frame(i * 400, 0.2 + i * 0.04)),
    );
    expect(
      moving
        .flatMap((snapshot) => snapshot.events)
        .some((event) => event.type === "start"),
    ).toBe(true);
    expect(moving.at(-1)?.tempoReady).toBe(true);
    const still = Array.from({ length: 16 }, (_, i) =>
      controller.process(frame(4000 + i * 400, 0.56)),
    );
    expect(
      still
        .flatMap((snapshot) => snapshot.events)
        .some((event) => event.type === "stop"),
    ).toBe(true);
  });

  it("continues recognizing movement on a 2.5 FPS camera instead of resetting each frame", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    const snapshots = Array.from({ length: 8 }, (_, i) =>
      controller.process(frame(i * 400, 0.2 + (i % 4) * 0.12)),
    );
    expect(
      snapshots.some((s) => s.events.some((event) => event.type === "start")),
    ).toBe(true);
    expect(snapshots.at(-1)?.tempoReady).toBe(true);
  });
  it("resets movement while preserving arm-span calibration and last tempo", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    let before = controller.process(frame(0, 0.2));
    for (let i = 1; i < 12; i++)
      before = controller.process(frame(i * 50, 0.2 + i * 0.025));
    expect(before.tempoReady).toBe(true);
    controller.resetMotion();
    const after = controller.process(frame(1000, 0.8));
    expect(after.calibrated).toBe(true);
    expect(after.bpm).toBe(before.bpm);
    expect(after.tempoReady).toBe(false);
    expect(after.events).toEqual([]);
    expect(controller.process(frame(1050, 0.8)).events).toEqual([]);
  });

  it("never plays or estimates tempo before explicit valid calibration", () => {
    const controller = new SemiConductorController();
    const observations = Array.from({ length: 12 }, (_, i) =>
      controller.process(frame(i * 50, 0.2 + i * 0.03)),
    );
    expect(
      observations.every(
        (snapshot) =>
          !snapshot.calibrated &&
          !snapshot.tempoReady &&
          snapshot.events.length === 0,
      ),
    ).toBe(true);
    for (const span of [0, 0.09, 1.01, NaN, Infinity]) {
      controller.calibrate(span);
      expect(controller.process(frame(1000)).calibrated).toBe(false);
    }
  });

  it("requires five sampled observations and returns bounded finite tempo", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    for (let i = 0; i < 4; i++)
      expect(controller.process(frame(i * 50, 0.2 + i * 0.05)).tempoReady).toBe(
        false,
      );
    const result = controller.process(frame(200, 0.4));
    expect(result.tempoReady).toBe(true);
    expect(result.bpm).toBeGreaterThanOrEqual(40);
    expect(result.bpm).toBeLessThanOrEqual(180);
    expect(Number.isFinite(result.bpm)).toBe(true);
  });

  it("starts on movement, stops on stillness, and restarts without a hand-shape command", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    const moving = Array.from({ length: 12 }, (_, i) =>
      controller.process(frame(i * 50, 0.2 + i * 0.025)),
    );
    expect(
      moving
        .flatMap((snapshot) => snapshot.events)
        .filter((event) => event.type === "start"),
    ).toHaveLength(1);
    const still = Array.from({ length: 40 }, (_, i) =>
      controller.process(frame(600 + i * 50, 0.475)),
    );
    expect(
      still
        .flatMap((snapshot) => snapshot.events)
        .filter((event) => event.type === "stop"),
    ).toHaveLength(1);
    const restart = Array.from({ length: 16 }, (_, i) =>
      controller.process(frame(2600 + i * 50, 0.475 - i * 0.02)),
    );
    expect(
      restart
        .flatMap((snapshot) => snapshot.events)
        .some((event) => event.type === "start"),
    ).toBe(true);
    expect(
      [...moving, ...still, ...restart]
        .flatMap((snapshot) => snapshot.events)
        .some((event) => event.type === "beat"),
    ).toBe(false);
  });

  it("clears tracking continuity on loss and retains calibration without phantom recovery start", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    controller.process(frame(0, 0.2));
    controller.process(frame(50, 0.6));
    const lost = controller.process({ time: 100 });
    expect(lost.tracking).toBe(false);
    expect(lost.calibrated).toBe(true);
    const recovery = controller.process(frame(150, 0.8));
    expect(recovery.events).toEqual([]);
    expect(recovery.tempoReady).toBe(false);
  });

  it("drops stale windows after a gap and ignores out-of-order samples", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    controller.process(frame(0, 0.2));
    controller.process(frame(50, 0.6));
    expect(controller.process(frame(2000, 0.8)).events).toEqual([]);
    expect(controller.process(frame(1900, 0.1)).events).toEqual([]);
    expect(controller.process(frame(2050, 0.8)).tempoReady).toBe(false);
  });

  it("never shares smoothing, samples or calibration between sessions", () => {
    const first = new SemiConductorController();
    const second = new SemiConductorController();
    first.calibrate(0.4);
    for (let i = 0; i < 10; i++) first.process(frame(i * 50, 0.2 + i * 0.04));
    expect(second.process(frame(0)).calibrated).toBe(false);
    second.calibrate(0.6);
    expect(second.process(frame(50, 0.5)).tempoReady).toBe(false);
    first.reset();
    expect(first.process(frame(1000)).calibrated).toBe(false);
    expect(second.process(frame(100, 0.5)).calibrated).toBe(true);
  });

  it("rejects missing or nonfinite wrists and requires both hands", () => {
    const controller = new SemiConductorController();
    controller.calibrate(0.4);
    for (const invalid of [
      { time: 0, left: [{ x: 0.2, y: 0.5 }] },
      { time: 10, left: [{ x: NaN, y: 0.5 }], right: [{ x: 0.8, y: 0.5 }] },
      { time: 20, left: [{ x: -1, y: 0.5 }], right: [{ x: 0.8, y: 0.5 }] },
    ]) {
      expect(controller.process(invalid).tracking).toBe(false);
    }
  });
});
