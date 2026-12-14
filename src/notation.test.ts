import { describe, expect, it } from "vitest";
import { pieceToMusicXML } from "./notation";
import { PIECES } from "./score";

const measureBodies = (xml: string) =>
  [...xml.matchAll(/<measure number="\d+">([\s\S]*?)<\/measure>/g)].map(
    (match) => match[1],
  );
const noteBodies = (measure: string) =>
  [...measure.matchAll(/<note>([\s\S]*?)<\/note>/g)].map((match) => match[1]);
const advancingTicks = (measure: string) =>
  noteBodies(measure)
    .filter((note) => !note.includes("<chord/>"))
    .reduce(
      (sum, note) =>
        sum + Number(note.match(/<duration>(\d+)<\/duration>/)?.[1] ?? 0),
      0,
    );

describe("MusicXML export", () => {
  it("exports all eight bars for four parts with instrument-appropriate clefs", () => {
    const xml = pieceToMusicXML(PIECES[0]);
    expect(xml.match(/<part id=/g)).toHaveLength(4);
    expect(xml.match(/<measure number=/g)).toHaveLength(32);
    expect(xml).toContain("<sign>C</sign><line>3</line>");
    expect(xml.match(/<sign>F<\/sign>/g)).toHaveLength(2);
  });

  it("escapes user-facing title and composer metadata", () => {
    const xml = pieceToMusicXML({
      ...PIECES[0],
      title: '<First & "Light">',
      composer: "A & B's",
    });
    expect(xml).toContain("&lt;First &amp; &quot;Light&quot;&gt;");
    expect(xml).toContain("A &amp; B&apos;s");
  });

  it("exports16 concert-pitch staves for the full orchestra and an unpitched percussion staff", () => {
    const piece = PIECES.find((entry) => entry.id === "festival-overture")!;
    const xml = pieceToMusicXML(piece);
    expect(xml.match(/<part id=/g)).toHaveLength(16);
    expect(xml.match(/<measure number=/g)).toHaveLength(16 * 16);
    expect(xml).toContain("<part-name>Violin II</part-name>");
    expect(xml).toContain("Clarinet (concert pitch)");
    expect(xml).toContain("Horn (concert pitch)");
    expect(xml).toContain("<sign>percussion</sign>");
    expect(xml).toContain("<unpitched>");
    expect(xml).not.toContain("<transpose>");
  });

  it("quantizes short audio gate lengths into whole, half and quarter notation", () => {
    const xml = pieceToMusicXML(PIECES[0]);
    expect(xml).toContain("<duration>4</duration><type>quarter</type>");
    expect(xml).toContain("<duration>8</duration><type>half</type>");
    expect(xml).toContain("<duration>16</duration><type>whole</type>");
    expect(xml).not.toContain("<duration>0</duration>");
  });

  it("fills each measure to the selected meter", () => {
    for (const piece of PIECES) {
      for (const measure of measureBodies(pieceToMusicXML(piece))) {
        expect(advancingTicks(measure)).toBe(piece.beatsPerBar * 4);
      }
    }
  });

  it.each([2, 3, 4])(
    "preserves simultaneous pitches as one chord without extending a %i/4 measure",
    (beatsPerBar) => {
      const piece = {
        ...PIECES[0],
        beatsPerBar,
        totalBeats: beatsPerBar,
        notes: [
          { section: "violin" as const, midi: 60, beat: 0, duration: 1.8 },
          { section: "violin" as const, midi: 64, beat: 0, duration: 0.48 },
          { section: "violin" as const, midi: 67, beat: 0, duration: 0.9 },
          { section: "violin" as const, midi: 62, beat: 0.5, duration: 0.22 },
          { section: "violin" as const, midi: 65, beat: 0.75, duration: 0.24 },
        ],
      };
      const xml = pieceToMusicXML(piece);
      const measures = measureBodies(xml);
      const notes = noteBodies(measures[0]);
      const pitched = notes.filter((note) => note.includes("<pitch>"));
      expect(pitched).toHaveLength(piece.notes.length);
      expect(
        pitched.slice(0, 3).map((note) => note.includes("<chord/>")),
      ).toEqual([false, true, true]);
      expect(
        pitched
          .slice(0, 3)
          .every((note) => note.includes("<duration>2</duration>")),
      ).toBe(true);
      expect(
        pitched
          .slice(0, 3)
          .map((note) => note.match(/<step>([A-G])<\/step>/)?.[1]),
      ).toEqual(["C", "E", "G"]);
      expect(
        pitched
          .slice(3)
          .every((note) =>
            note.includes("<duration>1</duration><type>16th</type>"),
          ),
      ).toBe(true);
      expect(
        measures.every(
          (measure) => advancingTicks(measure) === beatsPerBar * 4,
        ),
      ).toBe(true);
      // Export changes display durations only; the audio event data stays intact.
      expect(piece.notes[0].duration).toBe(1.8);
      expect(piece.notes[1].duration).toBe(0.48);
    },
  );

  it.each([2, 3, 4])(
    "does not drop any sixteenth-note onset in a %i/4 measure",
    (beatsPerBar) => {
      const piece = {
        ...PIECES[0],
        beatsPerBar,
        totalBeats: beatsPerBar,
        notes: Array.from({ length: beatsPerBar * 4 }, (_, index) => ({
          section: "violin" as const,
          midi: 60 + (index % 12),
          beat: index * 0.25,
          duration: 0.22,
        })),
      };
      const measure = measureBodies(pieceToMusicXML(piece))[0];
      expect(noteBodies(measure)).toHaveLength(beatsPerBar * 4);
      expect(measure.match(/<type>16th<\/type>/g)).toHaveLength(
        beatsPerBar * 4,
      );
      expect(advancingTicks(measure)).toBe(beatsPerBar * 4);
      expect(measure).not.toContain("<duration>0</duration>");
    },
  );
});
