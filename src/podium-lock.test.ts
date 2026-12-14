import { expect, it } from "vitest";
import { PodiumLock, matchedHands } from "./podium-lock";
function person(x: number) {
  const p = Array.from({ length: 33 }, () => ({ x, y: 0.4, visibility: 1 }));
  p[11].x += 0.14;
  p[12].x -= 0.14;
  p[15].x += 0.24;
  p[16].x -= 0.24;
  return p;
}
it("requires stable shoulders and refuses to follow a replacement", () => {
  const lock = new PodiumLock();
  expect([0, 50, 100].map((t) => lock.observe([person(0.5)], t))).toEqual([
    "waiting",
    "waiting",
    "locked",
  ]);
  expect(lock.observe([person(0.5), person(0.75)], 150)).toBe("multiple");
  expect(lock.observe([person(0.73)], 200)).toBe("restart");
  expect(lock.observe([person(0.5)], 250)).toBe("restart");
});
it("tolerates a brief occlusion but expires stale tracks", () => {
  const lock = new PodiumLock();
  for (const t of [0, 60, 120]) lock.observe([person(0.5)], t);
  expect(lock.observe([], 180)).toBe("waiting");
  expect(lock.observe([person(0.52)], 240)).toBe("locked");
  expect(lock.observe([person(0.52)], 2100)).toBe("restart");
});
it("rejects detached hands", () => {
  const body = person(0.5);
  expect(matchedHands([[body[15]], [{ x: 0, y: 0 }]], body, 0)).toEqual([
    [body[15]],
  ]);
});
