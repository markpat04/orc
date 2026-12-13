import { UPSTREAM_PIECE } from "./upstream/semi-conductor/song";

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
  beatsPerBar = 4,
): Piece {
  const notes: ScoreNote[] = [];
  melody.forEach((bar, measure) => {
    const beat = measure * beatsPerBar;
    const root = roots[measure % roots.length];
    bar.forEach((midi, index) => {
      if (midi > 0)
        notes.push({
          midi,
          beat: beat + (index * beatsPerBar) / bar.length,
          duration: (beatsPerBar / bar.length) * 0.88,
          section: "violin",
        });
    });
    notes.push({
      midi: root + 19,
      beat,
      duration: beatsPerBar / 2 - 0.15,
      section: "viola",
    });
    notes.push({
      midi: root + 19,
      beat: beat + beatsPerBar / 2,
      duration: beatsPerBar / 2 - 0.15,
      section: "viola",
    });
    notes.push({
      midi: root + 12,
      beat,
      duration: beatsPerBar - 0.2,
      section: "cello",
    });
    notes.push({
      midi: root,
      beat,
      duration: beatsPerBar / 2 - 0.2,
      section: "bass",
    });
    notes.push({
      midi: root + 7,
      beat: beat + beatsPerBar / 2,
      duration: beatsPerBar / 2 - 0.2,
      section: "bass",
    });
  });
  return {
    id,
    title,
    composer: "Original study · ORC · CC0",
    bpm,
    beatsPerBar,
    totalBeats: melody.length * beatsPerBar,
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
  arrange(
    "waltz-study",
    "Three in Motion",
    96,
    [
      [72, 76, 79],
      [77, 76, 74],
      [69, 72, 77],
      [74, 71, 67],
      [72, 76, 79],
      [81, 79, 77],
      [74, 71, 67],
      [72],
    ],
    [36, 43, 41, 43, 36, 41, 43, 36],
    3,
  ),
  arrange(
    "duple-study",
    "Two Together",
    104,
    [
      [67, 71],
      [74, 72],
      [69, 72],
      [71, 69],
      [67, 74],
      [76, 72],
      [69, 66],
      [67],
    ],
    [43, 43, 48, 38, 43, 48, 38, 43],
    2,
  ),
  UPSTREAM_PIECE,
];
