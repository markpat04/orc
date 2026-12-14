import type { VisionResult } from "./camera";
import type { BodyPoint } from "./body-wrists";
import type { GestureEvent, Point } from "./conductor";

export interface WristConductorConfig {
  handedness: "left" | "right";
  meter: 2 | 3 | 4;
  initialBpm: number;
  aspectRatio: number;
}
export interface WristConductorSnapshot {
  tracking: boolean;
  bpm: number;
  tempoReady: boolean;
  label: string;
  events: GestureEvent[];
  confidence: number;
  dynamics: number;
  beatIndex: number | null;
  reference: "shoulders" | "wrist-only";
  pulseStyle: "pulse" | "pattern";
  referenceAgeMs: number | null;
  referenceFresh: boolean;
}
type Direction = "down" | "in" | "out" | "up";
type Reference = WristConductorSnapshot["reference"];
const PATTERNS: Record<2 | 3 | 4, Direction[]> = {
  2: ["down", "up"],
  3: ["down", "out", "up"],
  4: ["down", "in", "out", "up"],
};
const length = (p: Point) => Math.hypot(p.x, p.y);
const difference = (a: Point, b: Point): Point => ({
  x: a.x - b.x,
  y: a.y - b.y,
});
const finitePoint = (p?: Point): p is Point =>
  !!p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  p.x >= 0 &&
  p.x <= 1 &&
  p.y >= 0 &&
  p.y <= 1;
const confident = (p?: BodyPoint): p is BodyPoint =>
  finitePoint(p) && Number.isFinite(p.visibility) && p.visibility! >= 0.6;
const clampBpm = (n: number) =>
  Number.isFinite(n) ? Math.max(40, Math.min(180, n)) : 90;
const direction = (p: Point): Direction =>
  Math.abs(p.y) >= Math.abs(p.x)
    ? p.y > 0
      ? "down"
      : "up"
    : p.x > 0
      ? "out"
      : "in";

/** Experimental causal wrist-trajectory detector, not a validated technique assessor.
 * Patterns follow ConductIT's basic 2/3/4 reference. Distance thresholds, filtering
 * and corner detection below are engineering heuristics, not pedagogical rules.
 * Tempo comes exclusively from elapsed time between observed ictus candidates.
 */
export class WristConductor {
  private config: WristConductorConfig;
  private previous?: { point: Point; raw: Point; time: number };
  private anchor?: Point;
  private reference?: Reference;
  private source?: "hand" | "body";
  private shoulderReference?: {
    center: Point;
    axis: Point;
    span: number;
    time: number;
    ratio: number;
  };
  private expected = 0;
  private beatIndex: number | null = null;
  private preparation = 0;
  private prepared = false;
  private started = false;
  private lastBeat?: number;
  private intervals: number[] = [];
  private bpm: number;
  private pulseStyle: "pulse" | "pattern";
  private label = "Show your conducting wrist and prepare the entry.";

  constructor(config: Partial<WristConductorConfig> = {}) {
    this.config = {
      handedness: "right",
      meter: 4,
      initialBpm: 90,
      aspectRatio: 4 / 3,
      ...config,
    };
    this.config.initialBpm = clampBpm(this.config.initialBpm);
    this.bpm = this.config.initialBpm;
    this.pulseStyle = this.config.meter === 2 ? "pattern" : "pulse";
  }
  configure(config: Partial<WristConductorConfig>) {
    const next = { ...this.config, ...config };
    next.initialBpm = clampBpm(next.initialBpm);
    if (![2, 3, 4].includes(next.meter)) next.meter = this.config.meter;
    if (!Number.isFinite(next.aspectRatio) || next.aspectRatio <= 0)
      next.aspectRatio = 4 / 3;
    const changed = Object.keys(next).some(
      (key) =>
        next[key as keyof WristConductorConfig] !==
        this.config[key as keyof WristConductorConfig],
    );
    this.config = next;
    if (changed) this.reset();
  }
  reset() {
    this.clearMotion();
    this.reference = undefined;
    this.shoulderReference = undefined;
    this.bpm = this.config.initialBpm;
    this.label = "Prepare the beat-one entry; hand shape is unrestricted.";
  }
  private clearMotion() {
    this.previous = undefined;
    this.anchor = undefined;
    this.expected = 0;
    this.beatIndex = null;
    this.preparation = 0;
    this.prepared = false;
    this.started = false;
    this.lastBeat = undefined;
    this.intervals = [];
    this.pulseStyle = this.config.meter === 2 ? "pattern" : "pulse";
    this.source = undefined;
  }
  process(result: VisionResult): WristConductorSnapshot {
    const events: GestureEvent[] = [];
    const time = result.frame.time;
    const body = result.bodyLandmarks;
    const bodyFresh =
      Number.isFinite(result.bodyLandmarksTime) &&
      time - result.bodyLandmarksTime! >= 0 &&
      time - result.bodyLandmarksTime! <= 150;
    const hand = result.frame[this.config.handedness];
    const fallback = bodyFresh
      ? body?.[this.config.handedness === "right" ? 16 : 15]
      : undefined;
    const wrist = finitePoint(hand?.[0])
      ? hand[0]
      : confident(fallback)
        ? fallback
        : undefined;
    const snapshot = (tracking: boolean): WristConductorSnapshot => ({
      tracking,
      bpm: this.bpm,
      tempoReady: this.intervals.length > 0,
      label:
        this.label +
        (this.reference === "shoulders" &&
        this.shoulderReference &&
        time - this.shoulderReference.time > 150
          ? ` Using a cached shoulder reference (${Math.round(time - this.shoulderReference.time)} ms old).`
          : ""),
      events,
      confidence: tracking ? (finitePoint(hand?.[0]) ? 0.85 : 0.65) : 0,
      dynamics: 0.65,
      beatIndex: this.beatIndex,
      reference: this.reference ?? "wrist-only",
      pulseStyle: this.pulseStyle,
      referenceAgeMs:
        this.reference === "shoulders" && this.shoulderReference
          ? Math.max(0, time - this.shoulderReference.time)
          : null,
      referenceFresh:
        this.reference === "shoulders" &&
        !!this.shoulderReference &&
        time - this.shoulderReference.time <= 150,
    });
    if (!Number.isFinite(time) || !wrist) {
      this.clearMotion();
      this.reference = undefined;
      this.shoulderReference = undefined;
      this.label =
        "Tracking unavailable. Make a new preparation when your wrist returns.";
      return snapshot(false);
    }
    if (this.previous && time <= this.previous.time) return snapshot(true);
    if (this.previous && time - this.previous.time > 750) {
      this.clearMotion();
      this.shoulderReference = undefined;
      this.label = "Tracking interrupted. Prepare a new entry.";
    }

    const ratio =
      Number.isFinite(result.imageAspectRatio) && result.imageAspectRatio! > 0
        ? result.imageAspectRatio!
        : this.config.aspectRatio;
    const physical = { x: wrist.x * ratio, y: wrist.y };
    if (this.shoulderReference && this.shoulderReference.ratio !== ratio)
      this.shoulderReference = undefined;
    const shoulderLeft = bodyFresh ? body?.[11] : undefined;
    const shoulderRight = bodyFresh ? body?.[12] : undefined;
    const elbow = bodyFresh
      ? body?.[this.config.handedness === "right" ? 14 : 13]
      : undefined;
    let point: Point = {
      x: this.config.handedness === "right" ? -physical.x : physical.x,
      y: physical.y,
    };
    let reference: Reference = "wrist-only";
    if (
      confident(shoulderLeft) &&
      confident(shoulderRight) &&
      confident(elbow)
    ) {
      const across = {
        x: (shoulderLeft.x - shoulderRight.x) * ratio,
        y: shoulderLeft.y - shoulderRight.y,
      };
      const span = length(across);
      if (span >= 0.08) {
        const axis = { x: across.x / span, y: across.y / span };
        const center = {
          x: ((shoulderLeft.x + shoulderRight.x) * ratio) / 2,
          y: (shoulderLeft.y + shoulderRight.y) / 2,
        };
        if (
          !this.shoulderReference ||
          result.bodyLandmarksTime! >= this.shoulderReference.time
        )
          this.shoulderReference = {
            center,
            axis,
            span,
            time: result.bodyLandmarksTime!,
            ratio,
          };
      }
    }
    // Retain an actual previously measured coordinate basis for a bounded lease.
    // This is calibration context, NOT a new pose observation or wrist fallback.
    // Slow/adaptive pose cadence must not reset the faster hand timing every 150 ms.
    const basis = this.shoulderReference;
    if (basis && time >= basis.time && time - basis.time <= 750) {
      const relative = difference(physical, basis.center);
      point = {
        x:
          ((relative.x * basis.axis.x + relative.y * basis.axis.y) /
            basis.span) *
          (this.config.handedness === "right" ? -1 : 1),
        y:
          (-relative.x * basis.axis.y + relative.y * basis.axis.x) / basis.span,
      };
      reference = "shoulders";
    }
    if (this.reference && reference !== this.reference) {
      this.previous = undefined;
      this.anchor = undefined;
      this.label = "Reference re-based; musical pulse state retained.";
    }
    this.reference = reference;
    const source = finitePoint(hand?.[0]) ? "hand" : "body";
    if (this.source && source !== this.source) {
      // The two models can disagree slightly about the wrist center. Never treat
      // that adapter offset as an ictus, while retaining the musical pulse state.
      this.previous = undefined;
      this.anchor = undefined;
    }
    this.source = source;
    const previous = this.previous;
    if (!previous) {
      this.previous = { point, raw: point, time };
      this.anchor = point;
      if (!this.started && !this.prepared)
        this.label = "Wrist tracked. Prepare the beat-one entry.";
      return snapshot(true);
    }
    const dt = (time - previous.time) / 1000;
    const rawStep = difference(point, previous.raw);
    const scale = reference === "shoulders" ? 1 : 0.3;
    if (length(rawStep) > Math.max(0.8 * scale, dt * 10 * scale)) {
      this.clearMotion();
      this.previous = { point, raw: point, time };
      this.anchor = point;
      this.label = "Abrupt tracking jump ignored. Prepare again.";
      return snapshot(true);
    }
    const velocity = length(rawStep) / dt;
    const tau = velocity > 1 * scale ? 0.012 : 0.02;
    const alpha = 1 - Math.exp(-dt / tau);
    const smooth = {
      x: previous.point.x + (point.x - previous.point.x) * alpha,
      y: previous.point.y + (point.y - previous.point.y) * alpha,
    };
    const step = difference(smooth, previous.point);
    const minimumTravel = 0.055 * scale;
    if (!this.started && !this.prepared) {
      this.preparation = Math.max(0, this.preparation - step.y);
      if (this.preparation >= minimumTravel) {
        this.prepared = true;
        this.label = "Preparation observed. Continue into the first downbeat.";
      }
    }
    const segment = difference(previous.point, this.anchor!);
    const travel = length(segment),
      stepLength = length(step);
    const cosine =
      travel > 0 && stepLength > 0
        ? (segment.x * step.x + segment.y * step.y) / (travel * stepLength)
        : 1;
    if (
      travel >= minimumTravel &&
      stepLength >= 0.004 * scale &&
      cosine < 0.5
    ) {
      const incoming = direction(segment);
      // The corner was at the preceding sample; this frame confirms its rebound.
      const ictusTime = previous.time;
      const elapsed =
        this.lastBeat === undefined ? Infinity : ictusTime - this.lastBeat;
      if (elapsed >= 260 && this.prepared) {
        // In three/four, vertical pulses remain usable without obeying a template.
        // A meaningful lateral beat enables the selected basic-pattern convention.
        // Two's standard down/up diagram is vertically ambiguous with pulse mode;
        // the selected two-beat exercise convention counts both turns explicitly.
        if (
          this.started &&
          this.config.meter > 2 &&
          (incoming === "in" || incoming === "out")
        )
          this.pulseStyle = "pattern";
        if (
          this.pulseStyle === "pattern" &&
          incoming === "down" &&
          this.expected !== 0 &&
          this.config.meter > 2
        )
          this.pulseStyle = "pulse";
        const accepted =
          this.pulseStyle === "pulse"
            ? incoming === "down"
            : incoming === PATTERNS[this.config.meter][this.expected];
        if (accepted) {
          this.beatIndex = this.expected + 1;
          this.expected = (this.expected + 1) % this.config.meter;
          if (
            this.lastBeat !== undefined &&
            elapsed >= 60000 / 180 &&
            elapsed <= 1500
          ) {
            this.intervals = [...this.intervals.slice(-4), elapsed];
            const sorted = [...this.intervals].sort((a, b) => a - b);
            this.bpm = Math.round(
              clampBpm(
                60000 /
                  ((sorted.length >= 4 ? sorted.slice(1, -1) : sorted).reduce(
                    (sum, value) => sum + value,
                    0,
                  ) /
                    (sorted.length >= 4 ? sorted.length - 2 : sorted.length)),
              ),
            );
          } else this.intervals = [];
          this.lastBeat = ictusTime;
          if (!this.started) {
            events.push({ type: "start", time: ictusTime });
            this.started = true;
          }
          events.push({ type: "beat", time: ictusTime });
          this.label = `Observed beat ${this.beatIndex}/${this.config.meter} from wrist timing (${this.pulseStyle}).`;
        } else if (incoming !== "up" || this.started) {
          this.label = `Observed ${incoming}; waiting for ${PATTERNS[this.config.meter][this.expected]}. This detector is experimental.`;
        }
      }
      this.anchor = previous.point;
    }
    this.previous = { point: smooth, raw: point, time };
    return snapshot(true);
  }
}
