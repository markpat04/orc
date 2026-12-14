export const SECTION_IDS = [
  "violin",
  "violin2",
  "viola",
  "cello",
  "bass",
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
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

export const SECTION_LABELS: Record<SectionId, string> = {
  violin: "Violins",
  violin2: "Second violins",
  viola: "Violas",
  cello: "Cellos",
  bass: "Double basses",
  flute: "Flutes",
  oboe: "Oboes",
  clarinet: "Clarinets",
  bassoon: "Bassoons",
  horn: "French horns",
  trumpet: "Trumpets",
  trombone: "Trombones",
  tuba: "Tuba",
  timpani: "Timpani",
  percussion: "Percussion",
  harp: "Harp",
};

/** For scalar defaults; objects passed as value intentionally share their reference. */
export function sectionRecord<T>(value: T): Record<SectionId, T> {
  return Object.fromEntries(SECTION_IDS.map((id) => [id, value])) as Record<
    SectionId,
    T
  >;
}
