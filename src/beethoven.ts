import type { Piece, ScoreNote, SectionId } from "./score";

// Beethoven's public-domain theme, transposed to C, with contrasting middle and reprise.
// Melodic reference: Mutopia528 (Peter Chubb, public-domain typesetting).
// All accompaniment/orchestration here is ORC's own simplified study, not the Ninth's full score.
export function beethovenTheme(template: Piece): Piece {
  const bars: readonly (readonly [number, number][])[] = [
    [
      [64, 1],
      [64, 1],
      [65, 1],
      [67, 1],
    ],
    [
      [67, 1],
      [65, 1],
      [64, 1],
      [62, 1],
    ],
    [
      [60, 1],
      [60, 1],
      [62, 1],
      [64, 1],
    ],
    [
      [64, 1.5],
      [62, 0.5],
      [62, 2],
    ],
    [
      [64, 1],
      [64, 1],
      [65, 1],
      [67, 1],
    ],
    [
      [67, 1],
      [65, 1],
      [64, 1],
      [62, 1],
    ],
    [
      [60, 1],
      [60, 1],
      [62, 1],
      [64, 1],
    ],
    [
      [62, 1.5],
      [60, 0.5],
      [60, 2],
    ],
  ];
  const originalRoots = [
    48, 43, 45, 41, 48, 43, 45, 43, 48, 43, 45, 41, 48, 43, 41, 48,
  ];
  const middle: typeof bars = [
    [
      [62, 1],
      [62, 1],
      [64, 1],
      [60, 1],
    ],
    [
      [62, 1],
      [64, 0.5],
      [65, 0.5],
      [64, 1],
      [60, 1],
    ],
    [
      [62, 1],
      [64, 0.5],
      [65, 0.5],
      [64, 1],
      [62, 1],
    ],
    [
      [60, 1],
      [62, 1],
      [55, 2],
    ],
  ];
  const melody = [...bars, ...middle, ...bars.slice(4)];
  const roots = [
    48, 43, 48, 43, 48, 43, 43, 48, 43, 48, 43, 43, 48, 43, 43, 48,
  ];
  const melodic = new Set<SectionId>(["violin", "flute", "oboe", "trumpet"]);
  const notes: ScoreNote[] = template.notes
    .filter((note) => !melodic.has(note.section))
    .map((note) => {
      const bar = Math.floor(note.beat / 4);
      return {
        ...note,
        midi:
          note.section === "percussion" || note.section === "timpani"
            ? note.midi
            : note.midi +
              roots[bar] -
              originalRoots[bar] +
              (originalRoots[bar] % 12 === 9 &&
              (note.midi - originalRoots[bar]) % 12 === 3
                ? 1
                : 0),
      };
    });
  for (let bar = 0; bar < 16; bar++) {
    const phrase = melody[bar];
    let offset = 0;
    for (const [pitch, duration] of phrase) {
      notes.push({
        section: "violin",
        midi: pitch + 12,
        beat: bar * 4 + offset,
        duration: duration * 0.94,
      });
      if (bar < 4 || bar >= 8)
        notes.push({
          section: "flute",
          midi: pitch + 24,
          beat: bar * 4 + offset,
          duration: duration * 0.9,
        });
      if ((bar === 2 || bar === 3 || bar >= 12) && offset === 0)
        notes.push({
          section: "oboe",
          midi: pitch + 12,
          beat: bar * 4,
          duration: 3.7,
        });
      if (
        (bar === 6 || bar === 7 || bar >= 12) &&
        (offset === 0 || offset === 2)
      )
        notes.push({
          section: "trumpet",
          midi: pitch + 12,
          beat: bar * 4 + offset,
          duration: duration * 0.85,
        });
      offset += duration;
    }
  }
  return {
    id: "ode-to-joy",
    title: "Beethoven · Ode to Joy",
    composer: "L. van Beethoven · simplified ORC arrangement · 16-bar theme",
    bpm: 100,
    beatsPerBar: 4,
    totalBeats: 64,
    notes: notes.sort((a, b) => a.beat - b.beat),
  };
}
