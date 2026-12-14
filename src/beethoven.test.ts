import { expect, it } from "vitest";
import { PIECES } from "./score";
import { SECTION_IDS } from "./instruments";

it("preserves Beethoven's fixed opening melody/rhythm across all16 orchestrated parts", () => {
  const piece = PIECES.find((piece) => piece.id === "ode-to-joy")!;
  expect(piece).toBeDefined();
  expect(new Set(piece.notes.map((note) => note.section))).toEqual(
    new Set(SECTION_IDS),
  );
  const theme = piece.notes.filter((note) => note.section === "violin");
  expect(theme.slice(0, 12).map((note) => note.midi)).toEqual([
    76, 76, 77, 79, 79, 77, 76, 74, 72, 72, 74, 76,
  ]);
  expect(
    theme
      .filter((note) => note.beat >= 12 && note.beat < 16)
      .map((note) => note.beat),
  ).toEqual([12, 13.5, 14]);
  expect(theme.slice(0, 30).map((note) => note.midi)).toEqual(
    theme.slice(30).map((note) => note.midi),
  );
  expect(
    piece.notes.every(
      (note) =>
        note.duration > 0 && note.beat >= 0 && note.beat + note.duration <= 64,
    ),
  ).toBe(true);
});
