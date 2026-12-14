// Stage placement adapted from Google Creative Lab Semi-Conductor (2019), Apache-2.0.
// Original data and copyright retained in upstream/semi-conductor/gui-instruments.ts.
import instruments from "./upstream/semi-conductor/gui-instruments";
import type { Point } from "./conductor";
import type { SectionId } from "./score";

export type OrchestraFamily = "woodwinds" | "brass" | "percussion" | "harp";
export const orchestraBackRows: {
  section: SectionId;
  family: OrchestraFamily;
  x: number;
  y: number;
}[] = [
  { section: "timpani", family: "percussion", x: 400, y: 105 },
  { section: "percussion", family: "percussion", x: 700, y: 95 },
  { section: "horn", family: "brass", x: 425, y: 185 },
  { section: "trumpet", family: "brass", x: 610, y: 185 },
  { section: "trombone", family: "brass", x: 795, y: 185 },
  { section: "tuba", family: "brass", x: 980, y: 185 },
  { section: "flute", family: "woodwinds", x: 425, y: 278 },
  { section: "oboe", family: "woodwinds", x: 610, y: 278 },
  { section: "clarinet", family: "woodwinds", x: 795, y: 278 },
  { section: "bassoon", family: "woodwinds", x: 980, y: 278 },
  { section: "harp", family: "harp", x: 1155, y: 260 },
];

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

export function stagePlacements(
  layout: "american" | "german",
  fullOrchestra = false,
) {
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
        section:
          fullOrchestra && name === "string ensemble 1"
            ? ("violin2" as const)
            : sections[name as SpriteName],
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
export function projectConductorPoint(
  point: Point,
  aspectRatio = 4 / 3,
): Point | undefined {
  if (
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    point.x < 0 ||
    point.x > 1 ||
    point.y < 0 ||
    point.y > 1
  )
    return undefined;
  const ratio =
    Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 4 / 3;
  const width = 640;
  const height = width / ratio;
  return {
    x: 700 + (0.5 - point.x) * width,
    y: 495 + (point.y - 0.5) * height,
  };
}
