import type { VisionResult } from "./camera";
import type { BodyPoint } from "./body-wrists";
import type { Point } from "./conductor";

export type LiveTracking = {
  time: number;
  imageAspectRatio: number;
  hands: Point[][];
  bodyLandmarks?: BodyPoint[];
};

/** Rendering adapter only: the beat detector always receives the raw timestamped observations. */
export class TrackingAlignment {
  private previousBody?: BodyPoint[];
  private bodyTime?: number;
  reset() {
    this.previousBody = undefined;
    this.bodyTime = undefined;
  }
  process(result: VisionResult): LiveTracking {
    const time = result.frame.time;
    const sourceTime = result.bodyLandmarksTime;
    const age = sourceTime === undefined ? Infinity : time - sourceTime;
    let body: BodyPoint[] | undefined;
    if (result.bodyLandmarks?.length === 33 && age >= 0 && age <= 150) {
      if (sourceTime !== this.bodyTime) {
        const dt =
          this.bodyTime === undefined
            ? 0
            : (sourceTime! - this.bodyTime) / 1000;
        body = result.bodyLandmarks.map((point, i) => {
          const old = this.previousBody?.[i];
          if (
            !old ||
            dt <= 0 ||
            dt > 0.15 ||
            (point.visibility ?? 0) < 0.55 ||
            (old.visibility ?? 0) < 0.55
          )
            return { ...point };
          const speed = Math.hypot(point.x - old.x, point.y - old.y) / dt;
          const alpha = 1 - Math.exp(-2 * Math.PI * (3 + 3 * speed) * dt);
          return {
            ...point,
            x: old.x + (point.x - old.x) * alpha,
            y: old.y + (point.y - old.y) * alpha,
          };
        });
        this.previousBody = body;
        this.bodyTime = sourceTime;
      } else body = this.previousBody;
      body = body?.map((point) => ({
        ...point,
        visibility: (point.visibility ?? 0) >= 0.55 ? point.visibility : 0,
      }));
      if (body) {
        const span = Math.hypot(
          body[11].x - body[12].x,
          body[11].y - body[12].y,
        );
        for (const [side, index] of [
          ["left", 15],
          ["right", 16],
        ] as const) {
          const hand = result.frame[side];
          const wrist = hand?.[0];
          if (
            hand?.length === 21 &&
            wrist &&
            Number.isFinite(wrist.x) &&
            Number.isFinite(wrist.y) &&
            Math.hypot(wrist.x - body[index].x, wrist.y - body[index].y) <=
              Math.max(0.06, span * 0.65)
          ) {
            body[index] = {
              ...body[index],
              ...wrist,
              visibility: 1,
              presence: 1,
            };
          }
        }
      }
    } else this.reset();
    return {
      time,
      imageAspectRatio: result.imageAspectRatio ?? 4 / 3,
      hands: result.hands,
      bodyLandmarks: body,
    };
  }
}
