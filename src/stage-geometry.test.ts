import { describe, expect, it } from "vitest";
import { projectConductorPoint, stagePlacements } from "./stage-geometry";
import { orchestraBackRows } from "./stage-geometry";

describe("upstream stage geometry", () => {
  it("preserves the 4:3 camera aspect for equal normalized horizontal and vertical distances", () => {
    const origin = projectConductorPoint({ x: 0.5, y: 0.5 })!;
    const horizontal = projectConductorPoint({ x: 0.6, y: 0.5 })!;
    const vertical = projectConductorPoint({ x: 0.5, y: 0.6 })!;
    expect(
      Math.abs(horizontal.x - origin.x) / Math.abs(vertical.y - origin.y),
    ).toBeCloseTo(4 / 3);
  });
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
  it("uses the actual image aspect equally for body and hand projection without per-joint distortion", () => {
    for (const ratio of [4 / 3, 16 / 9, 3 / 4]) {
      const center = projectConductorPoint({ x: 0.5, y: 0.5 }, ratio)!;
      const horizontal = projectConductorPoint({ x: 0.6, y: 0.5 }, ratio)!;
      const vertical = projectConductorPoint({ x: 0.5, y: 0.6 }, ratio)!;
      expect(center).toEqual({ x: 700, y: 495 });
      expect(
        Math.abs(horizontal.x - center.x) / Math.abs(vertical.y - center.y),
      ).toBeCloseTo(ratio);
    }
    expect(projectConductorPoint({ x: 0.5, y: 0.8 }, Number.NaN)).toEqual(
      projectConductorPoint({ x: 0.5, y: 0.8 }),
    );
  });
  it("adds distinct back-row families without changing or relabeling the23 original string sprites", () => {
    expect(
      new Set(orchestraBackRows.map((player) => player.section)).size,
    ).toBe(11);
    expect(orchestraBackRows.map((player) => player.section)).toEqual(
      expect.arrayContaining([
        "flute",
        "oboe",
        "clarinet",
        "bassoon",
        "horn",
        "trumpet",
        "trombone",
        "tuba",
        "timpani",
        "percussion",
        "harp",
      ]),
    );
    expect(stagePlacements("american")).toHaveLength(23);
    expect(
      orchestraBackRows.every(
        ({ x, y }) => x > 0 && x < 1400 && y > 0 && y < 760,
      ),
    ).toBe(true);
  });
  it("splits source violin sections independently only for full orchestras", () => {
    const full = stagePlacements("american", true);
    expect(full).toHaveLength(23);
    expect(full.filter((player) => player.section === "violin2")).toHaveLength(
      7,
    );
    expect(full.filter((player) => player.section === "violin")).toHaveLength(
      7,
    );
    expect(
      full
        .filter((player) => player.name === "string ensemble 1")
        .every((player) => player.section === "violin2"),
    ).toBe(true);
    expect(
      stagePlacements("american").filter(
        (player) => player.section === "violin",
      ),
    ).toHaveLength(14);
  });
});
