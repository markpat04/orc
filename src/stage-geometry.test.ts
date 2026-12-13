import { describe, expect, it } from "vitest";
import { projectConductorPoint, stagePlacements } from "./stage-geometry";

describe("upstream stage geometry", () => {
  it("retains all23 upstream instrument sprites and keeps source data immutable across layouts", () => {
    const american = stagePlacements("american");
    expect(american).toHaveLength(23);
    expect(
      american.filter((player) => player.section === "violin"),
    ).toHaveLength(14);
    const german = stagePlacements("german");
    expect(
      german.filter((player) => player.name === "string ensemble 1")[0].x,
    ).toBeGreaterThan(
      american.filter((player) => player.name === "string ensemble 1")[0].x,
    );
    expect(stagePlacements("american")).toEqual(american);
  });
  it("mirrors actual on-frame landmarks and rejects missing image coordinates", () => {
    expect(projectConductorPoint({ x: 0.25, y: 0.5 })).toEqual({
      x: 860,
      y: 495,
    });
    expect(projectConductorPoint({ x: 0.75, y: 0.5 })).toEqual({
      x: 540,
      y: 495,
    });
    expect(projectConductorPoint({ x: Number.NaN, y: 0.5 })).toBeUndefined();
    expect(projectConductorPoint({ x: 1.1, y: 0.5 })).toBeUndefined();
  });
});
