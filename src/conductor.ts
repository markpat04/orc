export type Point = { x: number; y: number; z?: number };
export type HandFrame = { time: number; left?: Point[]; right?: Point[] };
export type ConductorConfig = {
  handedness: "left" | "right";
  sensitivity: number;
};
export type GestureEvent = {
  type: "beat" | "start" | "stop" | "hold" | "resume" | "cue";
  time: number;
  section?: "violin" | "viola" | "cello" | "bass";
};
export type ConductorSnapshot = {
  bpm: number;
  dynamics: number;
  confidence: number;
  label: string;
  events: GestureEvent[];
  tracking: boolean;
  tempoReady: boolean;
};

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const fingers = [
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
] as const;

function valid(hand?: Point[]): hand is Point[] {
  return (
    !!hand &&
    hand.length >= 21 &&
    hand.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  );
}

function extended(hand: Point[]): boolean[] {
  const scale = Math.max(distance(hand[0], hand[9]), 0.025);
  return fingers.map(
    ([tip, pip]) =>
      distance(hand[tip], hand[0]) >
      distance(hand[pip], hand[0]) + scale * 0.12,
  );
}

/** Times are monotonic milliseconds; x/y are unmirrored camera coordinates. */
export class ConductorEngine {
  private config: ConductorConfig;
  private previous?: { y: number; time: number };
  private top = 0;
  private bottom = 0;
  private descending = false;
  private lastBeat?: number;
  private intervals: number[] = [];
  private fistSince?: number;
  private stopLatched = false;
  private armed = false;
  private prepareSince?: number;
  private started = false;
  private cueSince?: number;
  private cueTarget?: GestureEvent["section"];
  private cueLatched = false;
  private bpm = 90;
  private dynamics = 0.65;

  constructor(config: Partial<ConductorConfig> = {}) {
    this.config = { handedness: "right", sensitivity: 1 };
    this.updateConfig(config);
  }

  updateConfig(config: Partial<ConductorConfig>) {
    if (config.handedness && config.handedness !== this.config.handedness) {
      this.clearMotion();
      this.config.handedness = config.handedness;
    }
    if (
      config.sensitivity !== undefined &&
      Number.isFinite(config.sensitivity)
    ) {
      this.config.sensitivity = clamp(config.sensitivity, 0.5, 2);
    }
  }

  reset() {
    this.clearMotion();
    this.bpm = 90;
    this.dynamics = 0.65;
  }

  private clearMotion() {
    this.previous = undefined;
    this.descending = false;
    this.lastBeat = undefined;
    this.intervals = [];
    this.fistSince = undefined;
    this.stopLatched = false;
    this.armed = false;
    this.prepareSince = undefined;
    this.started = false;
    this.cueSince = undefined;
    this.cueTarget = undefined;
    this.cueLatched = false;
  }

  process(frame: HandFrame): ConductorSnapshot {
    const events: GestureEvent[] = [];
    const main = frame[this.config.handedness];
    const other = frame[this.config.handedness === "right" ? "left" : "right"];
    const snapshot = (tracking: boolean, label: string): ConductorSnapshot => ({
      bpm: this.bpm,
      dynamics: this.dynamics,
      confidence: tracking ? 0.9 : 0,
      label,
      events,
      tracking,
      tempoReady: this.intervals.length > 0,
    });
    if (!Number.isFinite(frame.time) || !valid(main)) {
      this.clearMotion();
      return snapshot(false, "Show your conducting hand");
    }
    if (this.previous && frame.time <= this.previous.time)
      return snapshot(true, "Tracking");
    if (this.previous && frame.time - this.previous.time > 250)
      this.clearMotion();

    const shape = extended(main);
    const fist = shape.every((finger) => !finger);
    const open = shape.every(Boolean);
    const wrist = main[0];
    let label = "Tracking";

    if (fist) {
      this.armed = false;
      this.prepareSince = undefined;
      this.cueSince = undefined;
      this.cueTarget = undefined;
      this.cueLatched = false;
      this.fistSince ??= frame.time;
      label = "Hold fist to stop";
      if (frame.time - this.fistSince >= 650 && !this.stopLatched) {
        events.push({ type: "stop", time: frame.time });
        this.stopLatched = true;
        this.started = false;
        this.lastBeat = undefined;
        this.intervals = [];
      }
      this.descending = false;
      this.previous = { y: wrist.y, time: frame.time };
      return snapshot(true, this.stopLatched ? "Stopped" : label);
    }
    this.fistSince = undefined;
    this.stopLatched = false;
    if (open && wrist.y < 0.36 && !this.started) {
      this.prepareSince ??= frame.time;
      if (frame.time - this.prepareSince >= 180) this.armed = true;
    } else this.prepareSince = undefined;

    if (valid(other)) {
      const desired = clamp((0.9 - other[0].y) / 0.7, 0.12, 1);
      this.dynamics += (desired - this.dynamics) * 0.15;
      const otherShape = extended(other);
      const pointing =
        otherShape[0] && otherShape.slice(1).every((finger) => !finger);
      if (pointing) {
        // Screen zones follow the configurable section order in the prototype UI.
        const sections = ["violin", "viola", "cello", "bass"] as const;
        const target = sections[clamp(Math.floor((1 - other[8].x) * 4), 0, 3)];
        if (target !== this.cueTarget) {
          this.cueTarget = target;
          this.cueSince = frame.time;
          this.cueLatched = false;
        }
        this.cueSince ??= frame.time;
        if (frame.time - this.cueSince >= 400 && !this.cueLatched) {
          events.push({ type: "cue", time: frame.time, section: target });
          this.cueLatched = true;
        }
      } else {
        this.cueTarget = undefined;
        this.cueSince = undefined;
        this.cueLatched = false;
      }
    } else {
      this.cueTarget = undefined;
      this.cueSince = undefined;
      this.cueLatched = false;
    }

    const previous = this.previous;
    if (!previous) {
      this.top = wrist.y;
      this.bottom = wrist.y;
      this.previous = { y: wrist.y, time: frame.time };
      return snapshot(true, this.armed ? "Ready — give a downbeat" : label);
    }
    const dt = (frame.time - previous.time) / 1000;
    const y = previous.y + (wrist.y - previous.y) * (1 - Math.exp(-dt / 0.035));
    const velocity = (y - previous.y) / dt;
    const scale = clamp(distance(main[0], main[9]), 0.035, 0.25);
    const travelRequired =
      Math.max(0.022, scale * 0.35) / this.config.sensitivity;
    const velocityRequired = 0.11 / this.config.sensitivity;

    if (!this.descending) {
      this.top = Math.min(this.top, y);
      if (velocity > velocityRequired && y - this.top >= travelRequired) {
        this.descending = true;
        this.bottom = y;
      }
    } else {
      this.bottom = Math.max(this.bottom, y);
      if (velocity < -velocityRequired && this.bottom - y >= 0.005) {
        const sinceBeat =
          this.lastBeat === undefined ? Infinity : frame.time - this.lastBeat;
        if (sinceBeat >= 280) {
          if (this.lastBeat !== undefined && sinceBeat <= 1500) {
            this.intervals.push(sinceBeat);
            this.intervals = this.intervals.slice(-5);
            const sorted = [...this.intervals].sort((a, b) => a - b);
            const median = sorted[Math.floor(sorted.length / 2)];
            this.bpm = Math.round(clamp(60000 / median, 40, 180));
          } else if (sinceBeat > 1500) this.intervals = [];
          this.lastBeat = frame.time;
          if (this.armed) {
            events.push({ type: "start", time: frame.time });
            this.armed = false;
            this.started = true;
          }
          events.push({ type: "beat", time: frame.time });
          label = "Beat";
        }
        this.descending = false;
        this.top = y;
      }
    }
    this.previous = { y, time: frame.time };
    return snapshot(true, this.armed ? "Ready — give a downbeat" : label);
  }
}
