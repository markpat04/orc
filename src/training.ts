import type { GestureEvent, HandFrame, Point } from "./conductor";

export type ConductingLesson =
  | "preparation"
  | "pattern"
  | "release"
  | "dynamics"
  | "fermata"
  | "cue"
  | "articulation";
export type TrainingConfig = {
  meter: 2 | 3 | 4;
  handedness: "left" | "right";
  lesson: ConductingLesson;
};
export type TrainingSnapshot = {
  tracking: boolean;
  bpm: number;
  tempoReady: boolean;
  dynamics: number;
  beatIndex: number | null;
  patternStatus: string;
  feedback: string;
  events: GestureEvent[];
  armed: boolean;
  lesson: ConductingLesson;
};

type Direction = "down" | "in" | "out" | "up";
const patterns: Record<2 | 3 | 4, Direction[]> = {
  2: ["down", "up"],
  3: ["down", "out", "up"],
  4: ["down", "in", "out", "up"],
};

/** Teaching references describe practice principles, not the detector's validated accuracy. */
export const TRAINING_METHODS: Record<
  ConductingLesson,
  { title: string; instruction: string; scope: string; source: string }
> = {
  preparation: {
    title: "Preparation and entry",
    instruction:
      "Prepare the pulse and character before the first sound. This exercise starts on beat one: arm the exercise, lift into a preparation, then give the downbeat.",
    scope:
      "Observes relative upward preparation followed by a downward direction change. Does not assess breathing, character, clarity to musicians or pickups.",
    source:
      "https://conductit.eu/study-room/technique/technique-2/starting-on-beats-other-than-1/",
  },
  pattern: {
    title: "Basic beat patterns",
    instruction:
      "Practise two as down–up, three as down–out–up, or four as down–in–out–up. Directions are relative to the conducting hand, not the screen.",
    scope:
      "Compares coarse 2D direction changes with the selected basic pattern. It is not a conducting-technique grade and does not cover every legato, rebound or subdivided variant.",
    source:
      "https://conductit.eu/study-room/technique/technique-1/basic-beat-patterns/",
  },
  release: {
    title: "Release and ending",
    instruction:
      "Prepare when and how the sound ends. Study circular release motions and how their character changes with the music; a short final note may need no separate cutoff.",
    scope:
      "Observation exercise. Use manual Pause for sound; automatic release recognition is not implemented.",
    source:
      "https://conductit.eu/study-room/technique/technique-1/stopping-the-sound/",
  },
  dynamics: {
    title: "Gesture size and dynamics",
    instruction:
      "Explore a slightly larger gesture for a crescendo while preserving the pulse. Compare it with a smaller gesture and listen to the intended phrase.",
    scope:
      "Observation exercise. Hand height is not mapped to loudness. Set the intended sound with the manual Expression control.",
    source:
      "https://conductit.eu/study-room/technique/technique-1/workbook-exercises/",
  },
  fermata: {
    title: "Fermata and restart",
    instruction:
      "Study the notated duration, hold, release and preparation for restart. ConductIT proposes dividing stopping and restarting between the two hands.",
    scope:
      "Observation exercise. Use manual playback controls; stillness alone is not interpreted as a fermata.",
    source:
      "https://conductit.eu/study-room/technique/technique-3/3-2-fermatas/",
  },
  cue: {
    title: "Section entry cues",
    instruction:
      "Study an entry in the score and prepare the relevant players before their entrance. The non-baton hand can work independently for cueing.",
    scope:
      "Observation exercise. Pointing into a screen zone does not trigger a professional-study cue.",
    source:
      "https://conductit.eu/study-room/technique/technique-1/1-8-the-non-baton-hand/",
  },
  articulation: {
    title: "Legato and staccato",
    instruction:
      "Compare flowing elbow-led legato with smaller wrist-led staccato. Keep musical character in mind rather than copying one fixed path.",
    scope:
      "Observation exercise. Wrist position alone cannot establish which joint drives a gesture, so articulation is not graded automatically.",
    source:
      "https://conductit.eu/study-room/technique/technique-1/basic-beat-patterns/",
  },
};

const validHand = (hand?: Point[]): hand is Point[] =>
  !!hand &&
  hand.length >= 21 &&
  hand.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
const magnitude = (p: Point) => Math.hypot(p.x, p.y);
const subtract = (a: Point, b: Point): Point => ({
  x: a.x - b.x,
  y: a.y - b.y,
});

function direction(vector: Point): Direction {
  if (Math.abs(vector.y) >= Math.abs(vector.x))
    return vector.y > 0 ? "down" : "up";
  return vector.x > 0 ? "out" : "in";
}

/** Experimental wrist-trajectory heuristic. Thresholds are engineering choices, not conducting rules. */
export class TrainingEngine {
  private config: TrainingConfig;
  private previous?: { point: Point; time: number };
  private anchor?: Point;
  private lastBeat?: number;
  private intervals: number[] = [];
  private expected = 0;
  private observed: number | null = null;
  private armed = false;
  private prepared = false;
  private preparationTravel = 0;
  private bpm = 90;
  private feedback =
    "Choose an exercise. Camera observations are descriptive, not a technique grade.";
  private status = "Waiting for movement";

  constructor(config: Partial<TrainingConfig> = {}) {
    this.config = {
      meter: 4,
      handedness: "right",
      lesson: "pattern",
      ...config,
    };
  }

  configure(config: Partial<TrainingConfig>) {
    const changed =
      (config.meter !== undefined && config.meter !== this.config.meter) ||
      (config.handedness !== undefined &&
        config.handedness !== this.config.handedness) ||
      (config.lesson !== undefined && config.lesson !== this.config.lesson);
    this.config = { ...this.config, ...config };
    if (changed) this.reset();
  }

  reset() {
    this.clearMotion();
    this.bpm = 90;
    this.feedback =
      "Begin with a clear preparation. Review artistic choices with a teacher.";
    this.status = "Waiting for movement";
  }

  /** Explicit user intent primes an entry, never an arbitrary palm shape or absolute height. */
  arm() {
    this.clearMotion();
    this.armed = true;
    this.feedback =
      "Prepare upward, then give a downward first beat. Hand shape is unrestricted.";
    this.status = "Preparation armed";
  }

  private clearMotion() {
    this.previous = undefined;
    this.anchor = undefined;
    this.lastBeat = undefined;
    this.intervals = [];
    this.expected = 0;
    this.observed = null;
    this.armed = false;
    this.prepared = false;
    this.preparationTravel = 0;
  }

  process(frame: HandFrame): TrainingSnapshot {
    const events: GestureEvent[] = [];
    const hand = frame[this.config.handedness];
    const snapshot = (tracking: boolean): TrainingSnapshot => ({
      tracking,
      bpm: this.bpm,
      tempoReady: this.intervals.length > 0,
      dynamics: 0.65,
      beatIndex: this.observed,
      patternStatus: this.status,
      feedback: this.feedback,
      events,
      armed: this.armed,
      lesson: this.config.lesson,
    });
    if (!Number.isFinite(frame.time) || !validHand(hand)) {
      this.clearMotion();
      this.status = "Tracking unavailable";
      this.feedback =
        "Keep the conducting hand visible. Re-arm an entry after tracking returns.";
      return snapshot(false);
    }
    const point = {
      x: this.config.handedness === "right" ? 1 - hand[0].x : hand[0].x,
      y: hand[0].y,
    };
    if (this.previous && frame.time <= this.previous.time)
      return snapshot(true);
    if (this.previous && frame.time - this.previous.time > 250) {
      this.clearMotion();
      this.status = "Tracking interrupted";
      this.feedback = "Movement was interrupted. Re-arm before a new entry.";
    }
    const previous = this.previous;
    if (!previous) {
      this.previous = { point, time: frame.time };
      this.anchor = point;
      return snapshot(true);
    }
    const dt = frame.time - previous.time;
    const alpha = 1 - Math.exp(-dt / 20);
    const smooth = {
      x: previous.point.x + (point.x - previous.point.x) * alpha,
      y: previous.point.y + (point.y - previous.point.y) * alpha,
    };
    const step = subtract(smooth, previous.point);
    const palmSize = Math.max(
      0.02,
      Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y),
    );
    const minTravel = palmSize * 0.45;
    if (this.armed && !this.prepared) {
      this.preparationTravel = Math.max(0, this.preparationTravel - step.y);
      if (this.preparationTravel >= minTravel) {
        this.prepared = true;
        this.status = "Preparation observed";
        this.feedback =
          "An upward preparation was observed. Continue into the first downbeat.";
      }
    }
    const automated =
      this.config.lesson === "pattern" || this.config.lesson === "preparation";
    if (!automated) {
      this.feedback = TRAINING_METHODS[this.config.lesson].scope;
      this.status = "Observation only";
      this.previous = { point: smooth, time: frame.time };
      this.anchor = smooth;
      return snapshot(true);
    }
    const segment = subtract(previous.point, this.anchor!);
    const travel = magnitude(segment);
    const stepLength = magnitude(step);
    const cosine =
      travel > 0 && stepLength > 0
        ? (segment.x * step.x + segment.y * step.y) / (travel * stepLength)
        : 1;
    // A substantial change of trajectory is an ictus candidate, including horizontal beats.
    if (travel >= minTravel && stepLength >= palmSize * 0.018 && cosine < 0.5) {
      const incoming = direction(segment);
      const expected = patterns[this.config.meter][this.expected];
      const elapsed =
        this.lastBeat === undefined ? Infinity : frame.time - this.lastBeat;
      if (elapsed >= 240) {
        if (incoming === expected) {
          this.observed = this.expected + 1;
          this.expected = (this.expected + 1) % this.config.meter;
          this.status = `Observed beat ${this.observed} of ${this.config.meter}`;
          this.feedback = `Observed ${incoming}; next basic direction: ${patterns[this.config.meter][this.expected]}. This is a coarse trajectory observation.`;
          if (this.lastBeat !== undefined && elapsed <= 1500) {
            this.intervals = [...this.intervals.slice(-4), elapsed];
            const sorted = [...this.intervals].sort((a, b) => a - b);
            this.bpm = Math.round(
              Math.max(
                40,
                Math.min(180, 60000 / sorted[Math.floor(sorted.length / 2)]),
              ),
            );
          } else this.intervals = [];
          this.lastBeat = frame.time;
          if (this.armed && this.prepared && incoming === "down") {
            events.push({ type: "start", time: frame.time });
            this.armed = false;
          }
          events.push({ type: "beat", time: frame.time });
        } else if (
          this.armed &&
          incoming === "up" &&
          this.lastBeat === undefined
        ) {
          this.feedback =
            "Preparation observed. Give the first downbeat when ready.";
        } else {
          this.status = "Pattern needs review";
          this.feedback = `Observed ${incoming}; the selected basic pattern expects ${expected}. Rebound and legato variants can confuse this experimental detector.`;
          this.expected = 0;
          this.observed = null;
          this.lastBeat = undefined;
          this.intervals = [];
        }
      }
      this.anchor = previous.point;
    }
    this.previous = { point: smooth, time: frame.time };
    return snapshot(true);
  }
}
