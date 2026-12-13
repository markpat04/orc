import { describe, it, expect } from "vitest";
import { AutoCalibration } from "./auto-calibration";
const frame = (time: number) => ({
  time,
  left: [{ x: 0.8, y: 0.5 }],
  right: [{ x: 0.2, y: 0.5 }],
});
describe("automatic wrist-scale calibration", () => {
  it("works with a slow camera without requiring twenty frames", () => {
    const auto = new AutoCalibration();
    expect(auto.observe(frame(0))).toBeNull();
    expect(auto.observe(frame(400))).toBeNull();
    expect(auto.observe(frame(800))).toBeCloseTo(0.6);
  });
  it("does not join measurements across a missing hand", () => {
    const auto = new AutoCalibration();
    auto.observe(frame(0));
    auto.observe({ time: 400 });
    expect(auto.observe(frame(800))).toBeNull();
    expect(auto.observe(frame(1200))).toBeNull();
    expect(auto.observe(frame(1600))).toBeCloseTo(0.6);
  });
  it("rejects overlapping hands and discontinuous observations", () => {
    const auto = new AutoCalibration();
    auto.observe(frame(0));
    auto.observe(frame(400));
    expect(
      auto.observe({ ...frame(800), right: [{ x: 0.79, y: 0.5 }] }),
    ).toBeNull();
    expect(auto.observe(frame(3000))).toBeNull();
  });
});
