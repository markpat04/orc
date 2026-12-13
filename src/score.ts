export type SectionId = "violin" | "viola" | "cello" | "bass";

export interface ScoreNote {
  midi: number;
  duration: number;
  section: SectionId;
  beat: number;
}

export interface Piece {
  id: string;
  title: string;
  composer: string;
  bpm: number;
  beatsPerBar: number;
  totalBeats: number;
  notes: ScoreNote[];
}

function arrange(
  id: string,
  title: string,
  bpm: number,
  melody: number[][],
  roots: number[],
): Piece {
  const notes: ScoreNote[] = [];
  melody.forEach((bar, measure) => {
    const beat = measure * 4;
    const root = roots[measure % roots.length];
    bar.forEach((midi, index) => {
      if (midi > 0)
        notes.push({
          midi,
          beat: beat + (index * 4) / bar.length,
          duration: (4 / bar.length) * 0.88,
          section: "violin",
        });
    });
    notes.push({ midi: root + 19, beat, duration: 1.85, section: "viola" });
    notes.push({
      midi: root + 19,
      beat: beat + 2,
      duration: 1.85,
      section: "viola",
    });
    notes.push({ midi: root + 12, beat, duration: 3.8, section: "cello" });
    notes.push({ midi: root, beat, duration: 1.8, section: "bass" });
    notes.push({
      midi: root + 7,
      beat: beat + 2,
      duration: 1.8,
      section: "bass",
    });
  });
  return {
    id,
    title,
    composer: "Original study · ORC · CC0",
    bpm,
    beatsPerBar: 4,
    totalBeats: melody.length * 4,
    notes: notes.sort((a, b) => a.beat - b.beat),
  };
}

/** Original, deliberately simple studies. Durations and positions are in quarter-note beats. */
export const PIECES: Piece[] = [
  arrange(
    "first-light",
    "First Light",
    88,
    [
      [67, 69, 71, 74],
      [72, 71, 69, 67],
      [64, 67, 69, 71],
      [69, 67],
      [67, 71, 74, 76],
      [74, 72, 71, 69],
      [67, 69, 71, 66],
      [67],
    ],
    [43, 48, 40, 43, 43, 48, 38, 43],
  ),
  arrange(
    "velvet-steps",
    "Velvet Steps",
    72,
    [
      [69, 72],
      [71, 69, 67, 64],
      [65, 69],
      [68, 71, 74, 71],
      [72, 76, 74, 72],
      [71, 69],
      [68, 71, 69, 68],
      [69],
    ],
    [45, 40, 41, 40, 45, 38, 40, 45],
  ),
  arrange(
    "open-sky",
    "Open Sky",
    112,
    [
      [72, 72, 76, 79],
      [77, 76, 74, 72],
      [69, 72, 77, 76],
      [74, 71, 67, 71],
      [72, 76, 79, 84],
      [81, 79, 77, 76],
      [74, 76, 77, 71],
      [72],
    ],
    [36, 43, 41, 43, 36, 41, 43, 36],
  ),
];
