import type { BodyPoint } from "./body-wrists";

export type AvatarVector = { x: number; y: number; z: number };
export type AvatarArm = {
  shoulder: AvatarVector;
  elbow: AvatarVector;
  wrist: AvatarVector;
  valid: boolean;
};
export type AvatarPose = {
  left: AvatarArm;
  right: AvatarArm;
  tracking: boolean;
};

export const AVATAR_UPPER_ARM = 0.34;
export const AVATAR_FOREARM = 0.32;
const MIN_VISIBILITY = 0.55;
const EPSILON = 1e-7;
const add = (a: AvatarVector, b: AvatarVector): AvatarVector => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});
const subtract = (a: AvatarVector, b: AvatarVector): AvatarVector => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});
const multiply = (a: AvatarVector, factor: number): AvatarVector => ({
  x: a.x * factor,
  y: a.y * factor,
  z: a.z * factor,
});
const dot = (a: AvatarVector, b: AvatarVector) =>
  a.x * b.x + a.y * b.y + a.z * b.z;
const length = (a: AvatarVector) => Math.hypot(a.x, a.y, a.z);
const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));
const finite = (p: AvatarVector) =>
  Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const interpolate = (a: AvatarVector, b: AvatarVector, alpha: number) =>
  add(a, multiply(subtract(b, a), alpha));

function observed(point?: BodyPoint): point is BodyPoint {
  return (
    !!point &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    point.x >= 0 &&
    point.x <= 1 &&
    point.y >= 0 &&
    point.y <= 1 &&
    Number.isFinite(point.visibility) &&
    point.visibility! >= MIN_VISIBILITY &&
    (point.z === undefined || Number.isFinite(point.z))
  );
}

/** Reach-constrained two-bone geometry. Segment lengths are preserved, never scaled to reach. */
export function solveAvatarArm(
  shoulder: AvatarVector,
  elbowHint: AvatarVector,
  wristTarget: AvatarVector,
  side: "left" | "right",
): Omit<AvatarArm, "valid"> {
  const sign = side === "left" ? 1 : -1;
  const safeShoulder = finite(shoulder)
    ? { ...shoulder }
    : { x: sign * 0.25, y: 1.55, z: 0 };
  const target = finite(wristTarget)
    ? wristTarget
    : add(safeShoulder, { x: sign * 0.08, y: -0.6, z: 0.08 });
  let offset = subtract(target, safeShoulder);
  const rawDistance = length(offset);
  if (rawDistance < EPSILON) offset = { x: sign * 0.08, y: -0.6, z: 0.08 };
  const axis = multiply(offset, 1 / length(offset));
  const distance = clamp(
    rawDistance,
    Math.abs(AVATAR_UPPER_ARM - AVATAR_FOREARM) + 0.001,
    AVATAR_UPPER_ARM + AVATAR_FOREARM - 0.001,
  );
  const hint = finite(elbowHint)
    ? subtract(elbowHint, safeShoulder)
    : { x: sign * 0.12, y: -0.2, z: 0.2 };
  let perpendicular = subtract(hint, multiply(axis, dot(hint, axis)));
  if (length(perpendicular) < EPSILON) {
    const pole =
      Math.abs(axis.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: sign, y: 0, z: 0 };
    perpendicular = subtract(pole, multiply(axis, dot(pole, axis)));
  }
  const bend = multiply(perpendicular, 1 / length(perpendicular));
  const along =
    (AVATAR_UPPER_ARM ** 2 - AVATAR_FOREARM ** 2 + distance ** 2) /
    (2 * distance);
  const height = Math.sqrt(Math.max(0, AVATAR_UPPER_ARM ** 2 - along ** 2));
  return {
    shoulder: safeShoulder,
    elbow: add(
      add(safeShoulder, multiply(axis, along)),
      multiply(bend, height),
    ),
    wrist: add(safeShoulder, multiply(axis, distance)),
  };
}

function restArm(side: "left" | "right"): AvatarArm {
  const sign = side === "left" ? 1 : -1;
  const shoulder = { x: sign * 0.25, y: 1.55, z: 0 };
  return {
    ...solveAvatarArm(
      shoulder,
      { x: sign * 0.43, y: 1.27, z: 0.1 },
      { x: sign * 0.38, y: 0.96, z: 0.06 },
      side,
    ),
    valid: false,
  };
}

/**
 * Local actor faces +Z. +X is anatomical LEFT, +Y up, +Z toward a front viewer.
 * Runtime may rotate the whole actor by PI around Y to face the orchestra.
 * Normalized image x is aspect-corrected before shoulder-frame roll removal.
 * This rendering-only adapter never modifies observations used by the beat engine.
 */
export function getAvatarPose(
  body?: readonly BodyPoint[],
  aspectRatio = 4 / 3,
): AvatarPose {
  const rest: AvatarPose = {
    left: restArm("left"),
    right: restArm("right"),
    tracking: false,
  };
  if (body?.length !== 33 || !observed(body[11]) || !observed(body[12]))
    return rest;
  const ratio =
    Number.isFinite(aspectRatio) && aspectRatio >= 0.2 && aspectRatio <= 5
      ? aspectRatio
      : 4 / 3;
  const left = body[11],
    right = body[12];
  const across = { x: (left.x - right.x) * ratio, y: left.y - right.y };
  const span = Math.hypot(across.x, across.y);
  if (span < 0.05) return rest;
  const axis = { x: across.x / span, y: across.y / span };
  const center = {
    x: ((left.x + right.x) * ratio) / 2,
    y: (left.y + right.y) / 2,
  };
  const centerDepth = ((left.z ?? 0) + (right.z ?? 0)) / 2;
  const scale = 0.5 / span;
  const project = (point: BodyPoint): AvatarVector => {
    const x = point.x * ratio - center.x,
      y = point.y - center.y;
    return {
      x: (x * axis.x + y * axis.y) * scale,
      y: 1.55 - (-x * axis.y + y * axis.x) * scale,
      z: clamp(
        -((point.z ?? centerDepth) - centerDepth) * ratio * scale,
        -0.25,
        0.25,
      ),
    };
  };
  const arm = (
    side: "left" | "right",
    shoulderIndex: number,
    elbowIndex: number,
    wristIndex: number,
  ): AvatarArm => {
    if (!observed(body[elbowIndex]) || !observed(body[wristIndex]))
      return rest[side];
    const shoulder = { x: side === "left" ? 0.25 : -0.25, y: 1.55, z: 0 };
    const projectedShoulder = project(body[shoulderIndex]);
    const relativeTarget = (point: BodyPoint) =>
      add(shoulder, subtract(project(point), projectedShoulder));
    return {
      ...solveAvatarArm(
        shoulder,
        relativeTarget(body[elbowIndex]),
        relativeTarget(body[wristIndex]),
        side,
      ),
      valid: true,
    };
  };
  const result = {
    left: arm("left", 11, 13, 15),
    right: arm("right", 12, 14, 16),
    tracking: false,
  };
  result.tracking = result.left.valid || result.right.valid;
  return result;
}

/** Optional causal rendering smoother; low confidence fades to rest with valid=false immediately. */
export class AvatarRetargeter {
  private previous?: AvatarPose;
  private previousTime?: number;
  reset() {
    this.previous = undefined;
    this.previousTime = undefined;
  }
  update(
    body: readonly BodyPoint[] | undefined,
    timeMs: number,
    aspectRatio = 4 / 3,
  ): AvatarPose {
    const target = getAvatarPose(body, aspectRatio);
    if (!Number.isFinite(timeMs)) return target;
    if (
      this.previous &&
      this.previousTime !== undefined &&
      timeMs <= this.previousTime
    )
      return this.previous;
    const dt =
      this.previousTime === undefined ? Infinity : timeMs - this.previousTime;
    const previous = this.previous;
    const smoothArm = (side: "left" | "right"): AvatarArm => {
      const next = target[side];
      if (!previous || dt > 250) return next;
      const alpha = 1 - Math.exp(-dt / (next.valid ? 20 : 120));
      const old = previous[side];
      const shoulder = interpolate(old.shoulder, next.shoulder, alpha);
      return {
        ...solveAvatarArm(
          shoulder,
          interpolate(old.elbow, next.elbow, alpha),
          interpolate(old.wrist, next.wrist, alpha),
          side,
        ),
        valid: next.valid,
      };
    };
    const result = {
      left: smoothArm("left"),
      right: smoothArm("right"),
      tracking: target.tracking,
    };
    this.previous = result;
    this.previousTime = timeMs;
    return result;
  }
}
