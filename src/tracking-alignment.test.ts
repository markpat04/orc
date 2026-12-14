import { expect, it } from "vitest";
import { TrackingAlignment } from "./tracking-alignment";
import type { VisionResult } from "./camera";

function fixture(time = 100): VisionResult {
  const right = Array.from({ length: 21 }, () => ({ x: 0.21, y: 0.6 }));
  const body = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.9,
  }));
  body[11] = { x: 0.65, y: 0.3, visibility: 0.9 };
  body[12] = { x: 0.35, y: 0.3, visibility: 0.9 };
  body[16] = { x: 0.2, y: 0.65, visibility: 0.9 };
  return {
    frame: { time, right },
    hands: [right],
    bodyLandmarks: body,
    bodyLandmarksTime: time,
    inferenceMs: 8,
  };
}

it("joins the drawn forearm exactly to the current hand wrist without mutating model output", () => {
  const input = fixture();
  const rendered = new TrackingAlignment().process(input);
  expect(rendered.bodyLandmarks?.[16].x).toBe(rendered.hands[0][0].x);
  expect(rendered.bodyLandmarks?.[16].y).toBe(rendered.hands[0][0].y);
  expect(input.bodyLandmarks?.[16].y).toBe(0.65);
});

it("does not display a cached shoulder skeleton older than150ms", () => {
  const input = fixture(500);
  input.bodyLandmarksTime = 100;
  expect(new TrackingAlignment().process(input).bodyLandmarks).toBeUndefined();
});
