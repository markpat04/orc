import type { HandFrame } from "./conductor";
/** Estimate interaction scale from visible wrists; this is not anatomical T-pose calibration. */
export class AutoCalibration {
  private samples: { time: number; span: number }[] = [];
  reset() {
    this.samples = [];
  }
  observe(frame: HandFrame): number | null {
    const left = frame.left?.[0],
      right = frame.right?.[0];
    if (
      !left ||
      !right ||
      ![frame.time, left.x, left.y, right.x, right.y].every(Number.isFinite)
    ) {
      this.reset();
      return null;
    }
    const span = Math.hypot(left.x - right.x, left.y - right.y);
    if (span < 0.18 || span > 1) {
      this.reset();
      return null;
    }
    const last = this.samples.at(-1);
    if (last && frame.time <= last.time) return null;
    if (last && frame.time - last.time > 1800) this.reset();
    this.samples.push({ time: frame.time, span });
    this.samples = this.samples.slice(-60);
    if (this.samples.length < 3 || frame.time - this.samples[0].time < 600)
      return null;
    const spans = this.samples.map((s) => s.span).sort((a, b) => a - b);
    const estimate = spans[Math.floor(spans.length / 2)];
    this.reset();
    return estimate;
  }
}
