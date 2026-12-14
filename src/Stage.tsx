/*
 * Stage graphics, placements and bow-motion formulas adapted from Semi-Conductor.
 * Copyright 2019 Google LLC. Licensed under Apache License 2.0.
 * https://www.apache.org/licenses/LICENSE-2.0
 * Modified for ORC: Canvas2D renderer, responsive controls, alternative seating,
 * resource cleanup, reduced-motion support and actual camera-landmark overlay.
 * Full upstream license: public/upstream/semi-conductor/LICENSE.
 */
import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
class SceneBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
const Stage3D = lazy(() => import("./Stage3D"));
import type { Point } from "./conductor";
import type { SectionId } from "./score";
import { SECTION_IDS, SECTION_LABELS } from "./instruments";
import type { LiveTracking } from "./tracking-alignment";
import atlas from "./upstream/semi-conductor/stage-atlas.json";
import {
  projectConductorPoint,
  stagePlacements,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  orchestraBackRows,
} from "./stage-geometry";
import "./stage.css";

export interface StageProps {
  presentation?: "3d" | "2d";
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
  imageAspectRatio?: number;
  fullOrchestra?: boolean;
  liveTracking?: { current: LiveTracking };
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

/** Original ORC section illustrations; no string atlas is reused for wind/brass/percussion. */
function drawOrchestralInstrument(
  context: CanvasRenderingContext2D,
  section: SectionId,
  x: number,
  y: number,
  active: boolean,
  moving: boolean,
  selected: boolean,
  phase: number,
) {
  context.save();
  context.translate(x, y);
  context.globalAlpha = active ? 1 : 0.24;
  context.fillStyle = selected ? "#a4d2a54a" : "#031c1855";
  context.beginPath();
  context.ellipse(0, 25, 69, 14, 0, 0, Math.PI * 2);
  context.fill();
  const wave = moving ? Math.sin(phase) : 0;
  context.rotate(wave * 0.025);
  context.lineCap = "round";
  context.lineJoin = "round";
  const line = (points: [number, number][], color: string, width = 3) => {
    context.beginPath();
    points.forEach(([xx, yy], index) => {
      if (index) context.lineTo(xx, yy);
      else context.moveTo(xx, yy);
    });
    context.strokeStyle = color;
    context.lineWidth = width;
    context.stroke();
  };
  const ellipse = (
    xx: number,
    yy: number,
    rx: number,
    ry: number,
    fill: string,
    stroke?: string,
  ) => {
    context.beginPath();
    context.ellipse(xx, yy, rx, ry, 0, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = 2;
      context.stroke();
    }
  };
  const gold = "#e0b873",
    bright = "#f9daa0",
    silver = "#c6ded7",
    dark = "#16342e";
  if (section === "flute") {
    line(
      [
        [-53, -10],
        [48, -10],
      ],
      silver,
      7,
    );
    line(
      [
        [-48, -13],
        [44, -13],
      ],
      "#eff7e5",
      1,
    );
    for (let i = 0; i < 8; i++)
      ellipse(-25 + i * 9, -13, 3, 3, "#e4f1df", "#63877d");
    ellipse(-44, -10, 3, 2, "#476d64");
  } else if (section === "oboe" || section === "clarinet") {
    const clarinet = section === "clarinet";
    line(
      [
        [0, -52],
        [-3, -35],
        [-3, 13],
      ],
      "#0a1615",
      clarinet ? 11 : 8,
    );
    line(
      [
        [-2, -51],
        [1, -59],
      ],
      clarinet ? "#a9c7ba" : "#d6ba83",
      3,
    );
    context.beginPath();
    context.moveTo(-7, 10);
    context.lineTo(-15, 26);
    context.quadraticCurveTo(0, 33, 10, 26);
    context.lineTo(3, 10);
    context.fillStyle = "#101f1b";
    context.fill();
    for (let i = 0; i < 7; i++) {
      ellipse(-3, -32 + i * 6, 2.5, 2, silver);
    }
    line(
      [
        [3, -30],
        [3, 14],
      ],
      "#9aafa3",
      1.2,
    );
  } else if (section === "bassoon") {
    context.rotate(-0.25);
    line(
      [
        [-9, 20],
        [-9, -48],
        [0, -50],
        [1, 21],
      ],
      "#a75c3e",
      10,
    );
    line(
      [
        [1, 21],
        [9, 20],
        [9, -27],
      ],
      "#c18a55",
      7,
    );
    line(
      [
        [9, -27],
        [17, -35],
        [25, -34],
        [28, -42],
      ],
      silver,
      2,
    );
    line(
      [
        [-9, -46],
        [-9, -55],
      ],
      "#f2d2ac",
      9,
    );
    for (let i = 0; i < 7; i++) ellipse(-7, -31 + i * 7, 2.3, 2, silver);
  } else if (section === "horn") {
    ellipse(2, -4, 27, 26, dark, gold);
    ellipse(2, -4, 18, 18, dark, bright);
    line(
      [
        [7, -19],
        [31, -26],
        [40, -43],
      ],
      gold,
      5,
    );
    context.beginPath();
    context.moveTo(-21, -16);
    context.lineTo(-49, -25);
    context.quadraticCurveTo(-63, -11, -49, 4);
    context.lineTo(-20, -4);
    context.fillStyle = gold;
    context.fill();
    ellipse(-50, -10, 6, 15, "#927441", bright);
    for (let i = 0; i < 3; i++)
      line(
        [
          [-6 + i * 8, -24],
          [-6 + i * 8, -33],
        ],
        silver,
        3,
      );
  } else if (section === "trumpet") {
    line(
      [
        [-47, -14],
        [26, -14],
      ],
      bright,
      7,
    );
    line(
      [
        [-19, -14],
        [-19, 7],
        [21, 7],
        [21, -14],
      ],
      gold,
      6,
    );
    context.beginPath();
    context.moveTo(19, -20);
    context.quadraticCurveTo(36, -21, 51, -35);
    context.lineTo(51, -1);
    context.quadraticCurveTo(34, -10, 19, -9);
    context.fillStyle = gold;
    context.fill();
    ellipse(51, -18, 5, 17, "#8f6b3a", bright);
    for (let i = 0; i < 3; i++)
      line(
        [
          [-13 + i * 10, -10],
          [-13 + i * 10, -27],
        ],
        silver,
        3,
      );
    line(
      [
        [-52, -14],
        [-43, -14],
      ],
      silver,
      3,
    );
  } else if (section === "trombone") {
    const reach = wave * 8;
    line(
      [
        [-50, -18],
        [40 + reach, -18],
        [44 + reach, -11],
        [40 + reach, -5],
        [-29, -5],
      ],
      gold,
      4,
    );
    line(
      [
        [-28, -5],
        [-28, -30],
        [10, -30],
      ],
      bright,
      5,
    );
    context.beginPath();
    context.moveTo(10, -35);
    context.lineTo(44, -46);
    context.lineTo(44, -16);
    context.lineTo(10, -25);
    context.fillStyle = gold;
    context.fill();
    ellipse(44, -31, 4, 15, "#92713b", bright);
    line(
      [
        [4, -21],
        [4, -2],
      ],
      silver,
      2,
    );
  } else if (section === "tuba") {
    ellipse(0, -1, 25, 30, dark, gold);
    line(
      [
        [-13, 10],
        [-13, -25],
        [12, -25],
        [12, 11],
        [0, 15],
        [0, -20],
      ],
      bright,
      7,
    );
    context.beginPath();
    context.moveTo(-19, -22);
    context.quadraticCurveTo(-18, -44, -38, -55);
    context.lineTo(8, -55);
    context.quadraticCurveTo(-10, -43, -8, -22);
    context.fillStyle = gold;
    context.fill();
    ellipse(-15, -55, 23, 6, "#89683b", bright);
    for (let i = 0; i < 3; i++)
      line(
        [
          [4 + i * 7, -8],
          [4 + i * 7, -20],
        ],
        silver,
        3,
      );
  } else if (section === "timpani") {
    for (const [xx, yy, r] of [
      [-24, 0, 23],
      [29, -6, 27],
    ]) {
      context.beginPath();
      context.moveTo(xx - r, yy);
      context.quadraticCurveTo(xx - r, yy + 38, xx, yy + 38);
      context.quadraticCurveTo(xx + r, yy + 38, xx + r, yy);
      context.fillStyle = "#b2784a";
      context.fill();
      ellipse(xx, yy, r, 9, "#efe5c9", "#a9a58a");
      line(
        [
          [xx - 12, yy + 29],
          [xx - 15, yy + 45],
        ],
        silver,
        2,
      );
      line(
        [
          [xx + 12, yy + 29],
          [xx + 15, yy + 45],
        ],
        silver,
        2,
      );
    }
    line(
      [
        [-37, -34 - wave * 7],
        [-13, -6],
      ],
      "#e4c898",
      3,
    );
    line(
      [
        [39, -40 + wave * 7],
        [17, -15],
      ],
      "#e4c898",
      3,
    );
    ellipse(-13, -6, 4, 4, "#f4ecd7");
    ellipse(17, -15, 4, 4, "#f4ecd7");
  } else if (section === "percussion") {
    line(
      [
        [-40, 12],
        [-45, 32],
      ],
      silver,
      2,
    );
    line(
      [
        [19, 12],
        [24, 32],
      ],
      silver,
      2,
    );
    for (let i = 0; i < 8; i++) {
      context.fillStyle = i % 2 ? "#a76e40" : "#d4ad6a";
      context.fillRect(-48 + i * 9, -10 - i, 7, 25 + i * 2);
    }
    line(
      [
        [52, -17],
        [52, 31],
      ],
      silver,
      2,
    );
    ellipse(52, -19, 22, 6, gold, bright);
    line(
      [
        [-30, -37 - wave * 6],
        [-10, -8],
      ],
      "#ebd6a5",
      2,
    );
    ellipse(-10, -8, 3, 3, "#f2e7ca");
  } else if (section === "harp") {
    context.beginPath();
    context.moveTo(-33, 36);
    context.lineTo(22, 36);
    context.lineTo(32, -57);
    context.quadraticCurveTo(-7, -70, -42, -33);
    context.lineTo(-33, 36);
    context.strokeStyle = gold;
    context.lineWidth = 7;
    context.stroke();
    for (let i = 0; i < 11; i++)
      line(
        [
          [-34 + i * 5.5, -30 - Math.sin(((i / 10) * Math.PI) / 2) * 25],
          [-24 + i * 4, 29],
        ],
        i % 3 === 0 ? "#dc9775" : "#dce1bc",
        1,
      );
    line(
      [
        [-38, 38],
        [30, 38],
      ],
      bright,
      6,
    );
  }
  context.restore();
  context.save();
  context.translate(x, y);
  context.textAlign = "center";
  context.fillStyle = active ? "#d8e5c9" : "#7e9687";
  context.font = "500 12px system-ui";
  context.fillText(
    SECTION_LABELS[section],
    0,
    section === "harp" ? 62 : section === "timpani" ? 65 : 47,
  );
  context.restore();
}

function drawLandmarks(
  context: CanvasRenderingContext2D,
  body: Point[] | undefined,
  hands: Point[][] | undefined,
  aspectRatio: number | undefined,
) {
  const project = (point?: Point) => {
    if (
      !point ||
      ((point as Point & { visibility?: number }).visibility ?? 1) < 0.55
    )
      return undefined;
    return projectConductorPoint(point, aspectRatio);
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
  const [sceneMode, setSceneMode] = useState<"3d" | "2d">(
    props.presentation ?? "3d",
  );
  useEffect(() => {
    setReady(false);
    setSceneMode(props.presentation ?? "3d");
  }, [props.presentation]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const dirty = useRef(true);
  const [ready, setReady] = useState(false);
  const [modelCounts, setModelCounts] = useState<
    Partial<Record<SectionId, number>>
  >({});
  const [failed, setFailed] = useState(false);
  latest.current = props;
  dirty.current = true;

  useEffect(() => {
    if (sceneMode !== "2d") return;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !context) {
      setFailed(true);
      return;
    }
    let disposed = false;
    let raf = 0;
    let lastTrackingTime: number | undefined;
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
      const live = state.liveTracking?.current;
      if (live?.time !== lastTrackingTime) {
        lastTrackingTime = live?.time;
        dirty.current = true;
      }
      if (!dirty.current && (!state.playing || reducedMotion.matches)) return;
      dirty.current = false;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = "#091e1d";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const sectionControls = canvas.parentElement?.querySelector<HTMLElement>(
        ".orc-stage-sections",
      );
      const controlsSpace =
        ((sectionControls?.offsetHeight ?? 48) + 30) *
        (canvas.width / canvas.clientWidth);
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
        if (state.fullOrchestra) {
          context.translate(224, 280);
          context.scale(0.68, 0.68);
        }
        context.translate(27.5, 65);
        drawSprite(context, image, "stage", false);
        context.restore();
        const strength = Number.isFinite(state.dynamics)
          ? Math.max(0, Math.min(1, state.dynamics))
          : 0.5;
        const phase = Number.isFinite(state.beat)
          ? state.beat * Math.PI * 2
          : 0;
        if (state.fullOrchestra) {
          for (const [label, yy] of [
            ["PERCUSSION", 57],
            ["BRASS", 135],
            ["WOODWINDS", 228],
          ] as const) {
            context.fillStyle = "#244a3c";
            context.strokeStyle = "#799b7740";
            context.lineWidth = 1;
            context.beginPath();
            context.ellipse(700, yy + 38, 440, 37, 0, 0, Math.PI * 2);
            context.fill();
            context.stroke();
            context.font = "600 10px system-ui";
            context.textAlign = "center";
            context.fillStyle = "#a1b896";
            context.fillText(label, 700, yy - 13);
          }
          for (const player of orchestraBackRows) {
            const active = !!state.activeSections[player.section];
            drawOrchestralInstrument(
              context,
              player.section,
              player.x,
              player.y,
              active,
              state.playing &&
                active &&
                (state.soundingSections?.[player.section] ?? true) &&
                !reducedMotion.matches,
              state.selectedSection === player.section,
              phase,
            );
          }
          context.fillStyle = "#a5bea0";
          context.font = "600 10px system-ui";
          context.textAlign = "left";
          context.fillText("STRINGS", 225, 405);
        }
        context.save();
        if (state.fullOrchestra) {
          context.translate(224, 280);
          context.scale(0.68, 0.68);
        }
        for (const player of stagePlacements(
          state.layout,
          state.fullOrchestra,
        )) {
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
        context.restore();
      }
      // A podium anchors the actual camera skeleton in the foreground.
      context.fillStyle = "#102e29";
      context.strokeStyle = "#608674";
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(700, 680, 112, 31, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      const body = live ? live.bodyLandmarks : state.bodyLandmarks;
      const hands = live ? live.hands : state.hands;
      if (!body?.length && !hands?.length) {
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
      drawLandmarks(
        context,
        body,
        hands,
        live?.imageAspectRatio ?? state.imageAspectRatio,
      );
      context.fillStyle = "#acc6b6";
      context.font = "500 13px system-ui";
      context.textAlign = "center";
      context.fillText(
        body?.length || hands?.length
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
  }, [sceneMode]);

  const sectionCounts = new Map<SectionId, number>();
  if (props.fullOrchestra) {
    for (const player of stagePlacements(props.layout, true)) {
      sectionCounts.set(
        player.section,
        (sectionCounts.get(player.section) ?? 0) + 1,
      );
    }
  }
  return (
    <div
      className="orc-stage"
      data-renderer={sceneMode}
      data-playing={props.playing}
      data-ready={ready}
      data-body-tracked={props.bodyLandmarks?.length === 33}
      data-full-orchestra={!!props.fullOrchestra}
    >
      <div className="orc-stage-heading">
        <span>YOUR ORCHESTRA</span>
        <span className="orc-stage-live">
          <i />
          {props.playing ? "PERFORMING" : "READY TO FOLLOW"}
        </span>
      </div>
      {sceneMode === "3d" ? (
        <SceneBoundary onError={() => setSceneMode("2d")}>
          <Suspense
            fallback={
              <p className="scene-loading" role="status">
                Preparing your skybound orchestra…
              </p>
            }
          >
            <Stage3D
              {...props}
              onReady={(counts) => {
                setReady(true);
                setModelCounts(counts ?? {});
              }}
              onError={() => {
                setReady(false);
                setSceneMode("2d");
              }}
            />
          </Suspense>
        </SceneBoundary>
      ) : (
        <canvas
          ref={canvasRef}
          className="orc-stage-canvas"
          role="img"
          aria-label={
            props.fullOrchestra
              ? "Full orchestra: strings, woodwinds, brass, percussion and harp, with live mirrored conducting movement."
              : "Semi-Conductor orchestra graphics with animated bows and your live mirrored movement on the podium."
          }
        />
      )}
      {failed && (
        <p className="orc-stage-error" role="status">
          Stage graphics could not load. Sound and section controls remain
          available.
        </p>
      )}
      {sceneMode === "2d" && !failed && (
        <p className="stage-fallback" role="status">
          3D unavailable · lightweight stage active
        </p>
      )}
      <div
        className="orc-stage-sections"
        role="group"
        aria-label="Orchestra sections"
      >
        {(props.fullOrchestra
          ? SECTION_IDS.map((id) => ({
              id,
              name: SECTION_LABELS[id],
              count:
                sceneMode === "3d" ? modelCounts[id] : sectionCounts.get(id),
            }))
          : SECTIONS.map((section) => ({
              ...section,
              count:
                sceneMode === "3d"
                  ? section.id === "violin"
                    ? (modelCounts.violin ?? 0) + (modelCounts.violin2 ?? 0)
                    : (modelCounts[section.id] ?? 0)
                  : section.count,
            }))
        ).map(({ id, name, count }) => (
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
              {props.activeSections[id]
                ? count
                  ? `${count} INSTRUMENTS`
                  : "SECTION"
                : "MUTED"}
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
