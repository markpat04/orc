import { beethovenTheme } from "./beethoven";
import { UPSTREAM_PIECE } from "./upstream/semi-conductor/song";
import type { SectionId } from "./instruments";

export type { SectionId } from "./instruments";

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

/** A fixed 16-bar C-major study: strings/harp opening, wind answer, brass cadence, tutti. */
function festivalOverture(): Piece {
  const melody = [
    [72, 76, 79, 76],
    [74, 71, 67, 71],
    [72, 76, 81, 79],
    [77, 76, 74, 72],
    [76, 79, 84, 79],
    [83, 79, 74, 71],
    [81, 79, 76, 72],
    [77, 74, 71, 67],
    [79, 76, 72, 76],
    [77, 74, 71, 74],
    [76, 72, 69, 72],
    [77, 81, 79, 77],
    [84, 79, 76, 79],
    [83, 79, 74, 79],
    [81, 76, 72, 69],
    [72, 76, 79, 72],
  ];
  const roots = [
    48, 43, 45, 41, 48, 43, 45, 43, 48, 43, 45, 41, 48, 43, 41, 48,
  ];
  const notes: ScoreNote[] = [];
  const add = (
    section: SectionId,
    midi: number,
    beat: number,
    duration: number,
  ) => notes.push({ section, midi, beat, duration });
  melody.forEach((line, bar) => {
    const beat = bar * 4;
    const root = roots[bar];
    const third = root % 12 === 9 ? 3 : 4;
    line.forEach((pitch, offset) =>
      add(
        "violin",
        pitch,
        beat + offset,
        bar === 15 && offset === 3 ? 0.98 : 0.88,
      ),
    );
    add("violin2", root + 12, beat, 1.8);
    add("violin2", root + third + 12, beat + 2, 1.8);
    add("viola", root + 7, beat, 1.8);
    add("viola", root + third, beat + 2, 1.8);
    add("cello", root, beat, 3.8);
    add("bass", root - 12, beat, 1.8);
    add("bass", root - 5, beat + 2, 1.8);
    const arpeggio = [root + 12, root + third + 12, root + 19, root + 24];
    for (let index = 0; index < 8; index++)
      add("harp", arpeggio[index % 4], beat + index * 0.5, 0.45);
    if (bar < 4 || bar >= 8)
      line.forEach((pitch, offset) =>
        add("flute", pitch + 12, beat + offset, 0.85),
      );
    if (bar === 2 || bar === 3 || bar === 8 || bar === 9 || bar >= 12) {
      add("oboe", line[0], beat, 1.8);
      add("oboe", line[2], beat + 2, 1.8);
    }
    if (bar >= 2 && (bar < 6 || bar >= 8)) {
      add("clarinet", root + 12, beat + 1, 0.85);
      add("clarinet", root + 19, beat + 3, 0.85);
    }
    if (bar > 0) {
      add("bassoon", root, beat, 1.8);
      add("bassoon", root + 7, beat + 2, 1.8);
    }
    if ((bar >= 4 && bar < 8) || bar >= 12) {
      add("horn", root + 12, beat, 3.6);
      add("horn", root + 7, beat, 3.6);
    }
    if (bar === 6 || bar === 7 || bar >= 12) {
      add("trumpet", line[0], beat, 0.85);
      add("trumpet", line[2], beat + 2, 0.85);
      add("trombone", root, beat, 1.8);
      add("trombone", root + 7, beat + 2, 1.8);
      add("tuba", root - 12, beat, 3.6);
    }
    if (bar === 4 || bar === 6 || bar === 7 || bar >= 12) {
      add("timpani", root < 43 ? 41 : 43, beat, 0.8);
      if (bar >= 12) add("timpani", 48, beat + 2, 0.8);
    }
    if (bar === 7 || bar === 11 || bar >= 12) {
      add("percussion", 38, beat + 1, 0.2);
      add("percussion", 38, beat + 3, 0.2);
    }
  });
  return {
    id: "festival-overture",
    title: "Festival Overture",
    composer: "ORC original · fixed full-orchestra study · CC0",
    bpm: 104,
    beatsPerBar: 4,
    totalBeats: 64,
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
  festivalOverture(),
];

PIECES.push(
  beethovenTheme(PIECES.find((piece) => piece.id === "festival-overture")!),
);
