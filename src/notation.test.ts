import { describe, expect, it } from "vitest";
import { pieceToMusicXML } from "./notation";
import { PIECES } from "./score";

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

  it("quantizes short audio gate lengths into whole, half and quarter notation", () => {
    const xml = pieceToMusicXML(PIECES[0]);
    expect(xml).toContain("<duration>4</duration><type>quarter</type>");
    expect(xml).toContain("<duration>8</duration><type>half</type>");
    expect(xml).toContain("<duration>16</duration><type>whole</type>");
    expect(xml).not.toContain("<duration>0</duration>");
  });

  it("fills each measure to exactly four quarter beats", () => {
    for (const piece of PIECES) {
      const measures = pieceToMusicXML(piece).matchAll(
        /<measure number="\d+">([\s\S]*?)<\/measure>/g,
      );
      for (const measure of measures) {
        const sum = [
          ...measure[1].matchAll(/<duration>(\d+)<\/duration>/g),
        ].reduce((n, match) => n + Number(match[1]), 0);
        expect(sum).toBe(16);
      }
    }
  });
});
