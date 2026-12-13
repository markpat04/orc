import { describe, expect, it } from "vitest";
import {
  extractBodyWrists,
  needsBodyFallback,
  type BodyPoint,
} from "./body-wrists";

function pose(): BodyPoint[] {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
}

describe("actual body wrist fallback", () => {
  it("requires distinct subject hand labels, not merely two detections", () => {
    expect(needsBodyFallback(["Left", "Right"])).toBe(false);
    expect(needsBodyFallback(["Right", "Right"])).toBe(true);
    expect(needsBodyFallback(["Left"])).toBe(true);
    expect(needsBodyFallback([])).toBe(true);
  });
  it("preserves subject-relative wrists 15/16 and visibility boundary", () => {
    const points = pose();
    points[15] = { x: 0.8, y: 0.4, z: -0.1, visibility: 0.55 };
    points[16] = { x: 0.2, y: 0.6, z: 0.1, visibility: 0.9 };
    expect(extractBodyWrists(points)).toEqual({
      left: { x: 0.8, y: 0.4, z: -0.1 },
      right: { x: 0.2, y: 0.6, z: 0.1 },
    });
  });
  it("rejects missing, malformed, low-confidence and off-frame observations", () => {
    expect(extractBodyWrists()).toEqual({});
    expect(extractBodyWrists(pose().slice(0, 32))).toEqual({});
    for (const point of [
      { x: -0.1, y: 0.5, visibility: 0.9 },
      { x: 0.5, y: 1.1, visibility: 0.9 },
      { x: 0.5, y: 0.5, visibility: 0.54 },
      { x: 0.5, y: 0.5 },
      { x: Number.NaN, y: 0.5, visibility: 0.9 },
      { x: 0.5, y: 0.5, z: Infinity, visibility: 0.9 },
    ]) {
      const points = pose();
      points[15] = point;
      expect(extractBodyWrists(points).left).toBeUndefined();
      expect(extractBodyWrists(points).right).toBeDefined();
    }
  });
});
