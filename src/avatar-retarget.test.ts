import { describe, expect, it } from "vitest";
import {
  AVATAR_FOREARM,
  AVATAR_UPPER_ARM,
  AvatarRetargeter,
  getAvatarPose,
  solveAvatarArm,
} from "./avatar-retarget";
import type { AvatarArm, AvatarVector } from "./avatar-retarget";
import type { BodyPoint } from "./body-wrists";

const distance = (a: AvatarVector, b: AvatarVector) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function fixture(): BodyPoint[] {
  const body = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
  body[11] = { x: 0.65, y: 0.3, z: 0, visibility: 0.9 };
  body[12] = { x: 0.35, y: 0.3, z: 0, visibility: 0.9 };
  body[13] = { x: 0.77, y: 0.44, z: -0.05, visibility: 0.9 };
  body[15] = { x: 0.82, y: 0.62, z: -0.08, visibility: 0.9 };
  body[14] = { x: 0.23, y: 0.44, z: -0.05, visibility: 0.9 };
  body[16] = { x: 0.18, y: 0.62, z: -0.08, visibility: 0.9 };
  return body;
}
function fixedBones(arm: AvatarArm | ReturnType<typeof solveAvatarArm>) {
  expect(distance(arm.shoulder, arm.elbow)).toBeCloseTo(AVATAR_UPPER_ARM, 8);
  expect(distance(arm.elbow, arm.wrist)).toBeCloseTo(AVATAR_FOREARM, 8);
  for (const point of [arm.shoulder, arm.elbow, arm.wrist])
    expect(Object.values(point).every(Number.isFinite)).toBe(true);
}

describe("rendering-only avatar retargeting", () => {
  it("uses anatomical left/right and the agreed local actor coordinate contract", () => {
    const pose = getAvatarPose(fixture());
    expect(pose.tracking).toBe(true);
    expect(pose.left.shoulder).toEqual({ x: 0.25, y: 1.55, z: 0 });
    expect(pose.right.shoulder).toEqual({ x: -0.25, y: 1.55, z: 0 });
    expect(pose.left.wrist.x).toBeGreaterThan(0.25);
    expect(pose.right.wrist.x).toBeLessThan(-0.25);
    expect(pose.left.wrist.z).toBeGreaterThan(0);
    fixedBones(pose.left);
    fixedBones(pose.right);
  });
  it("is invariant to image translation, scale, and camera-plane body roll", () => {
    const original = fixture();
    const transformed = original.map((point) => {
      const x = ((point.x - 0.5) * 4) / 3,
        y = point.y - 0.3;
      const angle = 0.2,
        factor = 0.65;
      return {
        ...point,
        x:
          0.51 +
          (factor * (x * Math.cos(angle) - y * Math.sin(angle))) / (4 / 3),
        y: 0.38 + factor * (x * Math.sin(angle) + y * Math.cos(angle)),
        z: (point.z ?? 0) * factor,
      };
    });
    const a = getAvatarPose(original),
      b = getAvatarPose(transformed);
    for (const side of ["left", "right"] as const)
      for (const joint of ["shoulder", "elbow", "wrist"] as const) {
        expect(distance(a[side][joint], b[side][joint])).toBeLessThan(1e-7);
      }
  });
  it("corrects image aspect before estimating the shoulder-relative pose", () => {
    const normal = fixture();
    const wide = normal.map((point) => ({
      ...point,
      x: 0.5 + ((point.x - 0.5) * (4 / 3)) / (16 / 9),
      z: ((point.z ?? 0) * (4 / 3)) / (16 / 9),
    }));
    const a = getAvatarPose(normal, 4 / 3),
      b = getAvatarPose(wide, 16 / 9);
    expect(distance(a.left.wrist, b.left.wrist)).toBeLessThan(1e-7);
  });
  it("clamps unreachable targets while retaining finite fixed-length arms", () => {
    const shoulder = { x: 0.25, y: 1.55, z: 0 };
    for (const target of [
      { x: 100, y: -100, z: 100 },
      shoulder,
      { x: Number.NaN, y: 0, z: 0 },
    ]) {
      const arm = solveAvatarArm(shoulder, shoulder, target, "left");
      fixedBones(arm);
      expect(distance(arm.shoulder, arm.wrist)).toBeLessThan(
        AVATAR_UPPER_ARM + AVATAR_FOREARM,
      );
    }
  });
  it("falls back explicitly for missing or uncertain joints without fabricating tracking", () => {
    expect(getAvatarPose().tracking).toBe(false);
    const body = fixture();
    body[15].visibility = 0.2;
    const pose = getAvatarPose(body);
    expect(pose.left.valid).toBe(false);
    expect(pose.right.valid).toBe(true);
    body[11].visibility = 0.1;
    expect(getAvatarPose(body).tracking).toBe(false);
    fixedBones(getAvatarPose(body).left);
    body[11].visibility = 0.9;
    body[12].x = body[11].x;
    expect(getAvatarPose(body).tracking).toBe(false);
  });
  it("does not mutate camera data or retarget the beat engine inputs", () => {
    const body = fixture(),
      original = structuredClone(body);
    getAvatarPose(body);
    expect(body).toEqual(original);
  });
  it("smooths causally and fades toward rest while clearing validity immediately", () => {
    const retarget = new AvatarRetargeter();
    const a = retarget.update(fixture(), 0);
    const b = retarget.update(undefined, 16);
    const rest = getAvatarPose();
    expect(b.tracking).toBe(false);
    expect(b.left.valid).toBe(false);
    expect(distance(b.left.wrist, rest.left.wrist)).toBeLessThan(
      distance(a.left.wrist, rest.left.wrist),
    );
    expect(distance(b.left.wrist, rest.left.wrist)).toBeGreaterThan(0);
    fixedBones(b.left);
    expect(retarget.update(fixture(), 15)).toBe(b);
    retarget.reset();
    expect(retarget.update(undefined, 20).tracking).toBe(false);
  });
});
