// Stage placement adapted from Google Creative Lab Semi-Conductor (2019), Apache-2.0.
// Original data and copyright retained in upstream/semi-conductor/gui-instruments.ts.
import instruments from "./upstream/semi-conductor/gui-instruments";
import type { Point } from "./conductor";
import type { SectionId } from "./score";

export const STAGE_WIDTH = 1400;
export const STAGE_HEIGHT = 760;
export type SpriteName = keyof typeof instruments;

const sections: Record<SpriteName, SectionId> = {
  violin: "violin",
  "string ensemble 1": "violin",
  viola: "viola",
  cello: "cello",
  contrabass: "bass",
};

export function stagePlacements(layout: "american" | "german") {
  return Object.entries(instruments).flatMap(([name, group]) =>
    group.objects.map((player, index) => {
      let x = player.x0 - 30 + 27.5;
      let y = player.y0 - 160 + 65;
      let rotation = player.rotation0;
      if (layout === "german") {
        if (name === "string ensemble 1") {
          x += 480;
          y += 160;
          rotation -= 1.1;
        }
        if (name === "viola") x -= 190;
        if (name === "cello") x -= 400;
      }
      return {
        name: name as SpriteName,
        section: sections[name as SpriteName],
        index,
        x,
        y,
        rotation,
        bow: player.bow,
      };
    }),
  );
}

/** Mirror camera coordinates only for display. No inference coordinates are modified. */
export function projectConductorPoint(point: Point): Point | undefined {
  if (
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    point.x < 0 ||
    point.x > 1 ||
    point.y < 0 ||
    point.y > 1
  )
    return undefined;
  return { x: 700 + (0.5 - point.x) * 640, y: 300 + point.y * 390 };
}
