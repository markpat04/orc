import { extractBodyWrists, type BodyPoint } from "./body-wrists";

type Anchor = { x: number; y: number; width: number; time: number };

export class PodiumLock {
  private previous?: Anchor;
  private samples = 0;
  private expired = false;
  observe(poses: BodyPoint[][], time: number) {
    const old = this.previous;
    if (old && this.samples >= 3 && time - old.time > 1600) this.expired = true;
    if (this.expired) return "restart";
    const points = poses[0];
    if (poses.length > 1) return "multiple";
    if (
      !points ||
      points.length !== 33 ||
      ![points[11], points[12]].every(
        (p) =>
          p &&
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          (p.visibility ?? 0) >= 0.65 &&
          (p.presence ?? 1) >= 0.6,
      )
    )
      return "waiting";
    const [a, b] = [points[11], points[12]];
    const next = {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      width: Math.hypot(a.x - b.x, a.y - b.y),
      time,
    };
    if (
      next.width < 0.09 ||
      next.width > 0.9 ||
      Math.abs(next.x - 0.5) > (this.samples >= 3 ? 0.4 : 0.23)
    )
      return "waiting";
    if (
      old &&
      (time <= old.time ||
        time - old.time > 600 ||
        Math.hypot(next.x - old.x, next.y - old.y) > old.width * 0.48 ||
        Math.abs(Math.log(next.width / old.width)) > 0.4)
    ) {
      if (this.samples >= 3) {
        this.expired = true;
        return "restart";
      }
      this.samples = 0;
    }
    this.previous = next;
    this.samples = Math.min(3, this.samples + 1);
    return this.samples === 3 ? "locked" : "waiting";
  }
}

export function matchedHands(
  hands: BodyPoint[][],
  body: BodyPoint[],
  age: number,
) {
  const wrists = Object.values(extractBodyWrists(body));
  const width = Math.hypot(body[11].x - body[12].x, body[11].y - body[12].y);
  return hands.filter(
    (hand) =>
      hand[0] &&
      wrists.some(
        (w) =>
          Math.hypot(w.x - hand[0].x, w.y - hand[0].y) <
          width * (0.35 + Math.min(age, 180) / 500),
      ),
  );
}
