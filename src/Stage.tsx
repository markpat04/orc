/*
 * Stage graphics, placements and bow-motion formulas adapted from Semi-Conductor.
 * Copyright 2019 Google LLC. Licensed under Apache License 2.0.
 * https://www.apache.org/licenses/LICENSE-2.0
 * Modified for ORC: Canvas2D renderer, responsive controls, alternative seating,
 * resource cleanup, reduced-motion support and actual camera-landmark overlay.
 * Full upstream license: public/upstream/semi-conductor/LICENSE.
 */
import { useEffect, useRef, useState } from "react";
import type { Point } from "./conductor";
import type { SectionId } from "./score";
import atlas from "./upstream/semi-conductor/stage-atlas.json";
import {
  projectConductorPoint,
  stagePlacements,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from "./stage-geometry";
import "./stage.css";

interface StageProps {
  playing: boolean;
  beat: number;
  dynamics: number;
  activeSections: Record<SectionId, boolean>;
  soundingSections?: Record<SectionId, boolean>;
  selectedSection: SectionId | null;
  onSelect: (id: SectionId) => void;
  layout: "american" | "german";
  bodyLandmarks?: Point[];
  hands?: Point[][];
}

const SECTIONS: { id: SectionId; name: string; count: number }[] = [
  { id: "violin", name: "Violins", count: 14 },
  { id: "viola", name: "Violas", count: 5 },
  { id: "cello", name: "Cellos", count: 2 },
  { id: "bass", name: "Double basses", count: 2 },
];
const BODY_LINKS = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];
const HAND_LINKS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];
type Frame = { x: number; y: number; w: number; h: number };
const FRAMES = atlas.frames as Record<string, { frame: Frame }>;

function drawSprite(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  name: string,
  centered = true,
) {
  const frame = FRAMES[name]?.frame;
  if (!frame) return;
  context.drawImage(
    image,
    frame.x,
    frame.y,
    frame.w,
    frame.h,
    centered ? -frame.w / 2 : 0,
    centered ? -frame.h / 2 : 0,
    frame.w,
    frame.h,
  );
}

function drawLandmarks(
  context: CanvasRenderingContext2D,
  body: Point[] | undefined,
  hands: Point[][] | undefined,
) {
  const project = (point?: Point) => {
    if (
      !point ||
      ((point as Point & { visibility?: number }).visibility ?? 1) < 0.4
    )
      return undefined;
    return projectConductorPoint(point);
  };
  const line = (a?: Point, b?: Point) => {
    const start = project(a),
      end = project(b);
    if (!start || !end) return;
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  };
  context.save();
  context.lineCap = "round";
  if (body?.length === 33) {
    context.strokeStyle = "#072a29";
    context.lineWidth = 14;
    for (const [a, b] of BODY_LINKS) line(body[a], body[b]);
    context.strokeStyle = "#a1f7d2";
    context.shadowColor = "#69e8bb";
    context.shadowBlur = 12;
    context.lineWidth = 5;
    for (const [a, b] of BODY_LINKS) line(body[a], body[b]);
    const head = project(body[0]);
    if (head) {
      context.fillStyle = "#0b2826";
      context.beginPath();
      context.arc(head.x, head.y, 19, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
    context.shadowBlur = 0;
    context.fillStyle = "#e3fff1";
    for (const index of [11, 12, 13, 14, 15, 16, 23, 24]) {
      const point = project(body[index]);
      if (point) {
        context.beginPath();
        context.arc(point.x, point.y, 5, 0, Math.PI * 2);
        context.fill();
      }
    }
  }
  context.shadowBlur = 0;
  context.strokeStyle = "#fff2bb";
  context.lineWidth = 2;
  for (const hand of hands ?? []) {
    if (hand.length !== 21) continue;
    for (const [a, b] of HAND_LINKS) line(hand[a], hand[b]);
    context.fillStyle = "#fff9e4";
    for (const landmark of hand) {
      const point = project(landmark);
      if (point) {
        context.beginPath();
        context.arc(point.x, point.y, 2.7, 0, Math.PI * 2);
        context.fill();
      }
    }
  }
  context.restore();
}

export default function Stage(props: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const dirty = useRef(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  latest.current = props;
  dirty.current = true;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !context) {
      setFailed(true);
      return;
    }
    let disposed = false;
    let raf = 0;
    const image = new Image();
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const markDirty = () => {
      dirty.current = true;
    };
    const resize = () => {
      const width = canvas.clientWidth || STAGE_WIDTH;
      const height =
        canvas.clientHeight || (width * STAGE_HEIGHT) / STAGE_WIDTH;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      dirty.current = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    reducedMotion.addEventListener("change", markDirty);
    resize();
    image.onload = () => {
      if (!disposed) {
        setReady(true);
        dirty.current = true;
      }
    };
    image.onerror = () => {
      if (!disposed) setFailed(true);
    };
    image.src = `${import.meta.env.BASE_URL}upstream/semi-conductor/spritesheet.png`;

    const draw = () => {
      if (disposed) return;
      raf = requestAnimationFrame(draw);
      const state = latest.current;
      if (!dirty.current && (!state.playing || reducedMotion.matches)) return;
      dirty.current = false;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = "#091e1d";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const controlsSpace = 68 * (canvas.width / canvas.clientWidth);
      const availableHeight = Math.max(1, canvas.height - controlsSpace);
      const scale = Math.min(
        canvas.width / STAGE_WIDTH,
        availableHeight / STAGE_HEIGHT,
      );
      context.setTransform(
        scale,
        0,
        0,
        scale,
        (canvas.width - STAGE_WIDTH * scale) / 2,
        Math.max(0, (availableHeight - STAGE_HEIGHT * scale) / 2),
      );
      const light = context.createRadialGradient(700, 170, 10, 700, 280, 700);
      light.addColorStop(0, "#204b40");
      light.addColorStop(1, "#091e1d");
      context.fillStyle = light;
      context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      context.strokeStyle = "#638b7340";
      context.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        context.beginPath();
        context.ellipse(700, 440, 650 - i * 36, 270 - i * 22, 0, Math.PI, 0);
        context.stroke();
      }
      if (image.complete && image.naturalWidth > 0) {
        context.save();
        context.translate(27.5, 65);
        drawSprite(context, image, "stage", false);
        context.restore();
        const strength = Number.isFinite(state.dynamics)
          ? Math.max(0, Math.min(1, state.dynamics))
          : 0.5;
        const phase = Number.isFinite(state.beat)
          ? state.beat * Math.PI * 2
          : 0;
        for (const player of stagePlacements(state.layout)) {
          const moving =
            state.playing &&
            state.activeSections[player.section] &&
            (state.soundingSections?.[player.section] ?? true) &&
            !reducedMotion.matches;
          const wave = moving ? Math.sin(phase + player.index * 0.12) : 0;
          const bob = moving
            ? -10 * strength * (1 + Math.sin(phase / 2 + player.index * 0.12))
            : 0;
          context.save();
          context.globalAlpha = state.activeSections[player.section] ? 1 : 0.2;
          context.translate(player.x, player.y + bob);
          if (state.selectedSection === player.section) {
            context.fillStyle = "#5a9d8c40";
            context.beginPath();
            context.ellipse(0, 28, 40, 17, 0, 0, Math.PI * 2);
            context.fill();
          }
          context.rotate(player.rotation + (moving ? 0.025 * wave : 0));
          drawSprite(context, image, player.name);
          context.translate(player.bow.x0 + 10 * wave, player.bow.y0);
          context.rotate(player.bow.rotation0);
          drawSprite(context, image, `${player.name}Bow`);
          context.restore();
        }
      }
      // A podium anchors the actual camera skeleton in the foreground.
      context.fillStyle = "#102e29";
      context.strokeStyle = "#608674";
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(700, 680, 112, 31, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      if (!state.bodyLandmarks?.length && !state.hands?.length) {
        context.save();
        context.strokeStyle = "#75a08b66";
        context.lineWidth = 3;
        context.setLineDash([5, 8]);
        context.beginPath();
        context.arc(700, 497, 19, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(700, 521);
        context.lineTo(700, 600);
        context.moveTo(650, 550);
        context.lineTo(700, 531);
        context.lineTo(750, 550);
        context.moveTo(672, 656);
        context.lineTo(700, 600);
        context.lineTo(728, 656);
        context.stroke();
        context.restore();
      }
      drawLandmarks(context, state.bodyLandmarks, state.hands);
      context.fillStyle = "#acc6b6";
      context.font = "500 13px system-ui";
      context.textAlign = "center";
      context.fillText(
        state.bodyLandmarks?.length || state.hands?.length
          ? "YOUR LIVE MOVEMENT"
          : "YOUR POSITION · WAITING FOR LIVE MOVEMENT",
        700,
        729,
      );
    };
    draw();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      reducedMotion.removeEventListener("change", markDirty);
      image.onload = null;
      image.onerror = null;
    };
  }, []);

  return (
    <div
      className="orc-stage"
      data-playing={props.playing}
      data-ready={ready}
      data-body-tracked={props.bodyLandmarks?.length === 33}
    >
      <div className="orc-stage-heading">
        <span>YOUR ORCHESTRA</span>
        <span className="orc-stage-live">
          <i />
          {props.playing ? "PERFORMING" : "READY TO FOLLOW"}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="orc-stage-canvas"
        role="img"
        aria-label="Semi-Conductor orchestra graphics with animated bows and your live mirrored movement on the podium."
      />
      {failed && (
        <p className="orc-stage-error" role="status">
          Stage graphics could not load. Sound and section controls remain
          available.
        </p>
      )}
      <div
        className="orc-stage-sections"
        role="group"
        aria-label="Orchestra sections"
      >
        {SECTIONS.map(({ id, name, count }) => (
          <button
            key={id}
            type="button"
            className={`orc-stage-section${props.selectedSection === id ? " is-selected" : ""}${props.activeSections[id] ? "" : " is-muted"}`}
            aria-label={`Select ${name}${props.activeSections[id] ? "" : ", muted"}`}
            aria-pressed={props.selectedSection === id}
            onClick={() => props.onSelect(id)}
          >
            <span>{name}</span>
            <small>
              {props.activeSections[id] ? `${count} INSTRUMENTS` : "MUTED"}
            </small>
          </button>
        ))}
      </div>
      <span className="orc-stage-layout">
        {props.layout === "american" ? "AMERICAN" : "GERMAN-INSPIRED"} SEATING
      </span>
    </div>
  );
}
