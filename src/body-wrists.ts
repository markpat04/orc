import type { Point } from "./conductor";

export interface BodyPoint extends Point {
  visibility?: number;
  presence?: number;
}

export interface BodyWrists {
  left?: Point;
  right?: Point;
}

export function needsBodyFallback(
  labels: readonly (string | undefined)[],
): boolean {
  return !labels.includes("Left") || !labels.includes("Right");
}

/** Actual Pose Landmarker subject-relative wrists, never synthesized finger landmarks. */
export function extractBodyWrists(landmarks?: BodyPoint[]): BodyWrists {
  if (!landmarks || landmarks.length !== 33) return {};
  const wrist = (index: number): Point | undefined => {
    const point = landmarks[index];
    if (
      !point ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < 0 ||
      point.x > 1 ||
      point.y < 0 ||
      point.y > 1 ||
      !Number.isFinite(point.visibility) ||
      point.visibility! < 0.55 ||
      (point.z !== undefined && !Number.isFinite(point.z))
    )
      return undefined;
    return point.z === undefined
      ? { x: point.x, y: point.y }
      : { x: point.x, y: point.y, z: point.z };
  };
  return { left: wrist(15), right: wrist(16) };
}
