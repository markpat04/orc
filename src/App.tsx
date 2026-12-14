import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  AudioLines,
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  Hand,
  Headphones,
  Maximize2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat2,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { OrchestraAudio } from "./audio";
import { CameraTracker } from "./camera";
import { WristConductor } from "./wrist-conductor";
import { TrackingAlignment } from "./tracking-alignment";
import type { LiveTracking } from "./tracking-alignment";
import { SECTION_IDS, SECTION_LABELS, sectionRecord } from "./instruments";
import type { VisionResult } from "./camera";
import { SemiConductorController } from "./upstream/semi-conductor/controller";
import { TrainingEngine } from "./training";
import { AutoCalibration } from "./auto-calibration";
import TrainingPanel from "./TrainingPanel";
import { LESSONS } from "./pedagogy";
import type { LessonId } from "./pedagogy";
import { PIECES } from "./score";
import type { SectionId } from "./score";
import { Transport } from "./transport";
import type { TransportState } from "./transport";
import Stage from "./Stage";
import { Notation, pieceToMusicXML } from "./notation";

const SECTIONS = SECTION_IDS;
const LABELS = SECTION_LABELS;
const DEFAULT_PIECE =
  PIECES.find((piece) => piece.id === "ode-to-joy") ?? PIECES[0];
type Entry = { time: number; event: string; bpm: number; dynamics: number };
const initialState: TransportState = {
  playing: false,
  beat: 0,
  bpm: DEFAULT_PIECE.bpm,
  dynamics: 0.65,
  loops: 0,
};

export default function App() {
  const [panel, setPanel] = useState<"score" | "tools" | null>(null);
  const [skeleton, setSkeleton] = useState<
    Pick<VisionResult, "hands" | "bodyLandmarks">
  >({ hands: [] });
  const [mode, setMode] = useState<"conduct" | "study" | "remix">("conduct");
  const [lesson, setLesson] = useState<LessonId>("pattern");
  const [studyObservation, setStudyObservation] = useState<{
    beatIndex: number | null;
    feedback: string;
    armed: boolean;
  }>({
    beatIndex: null,
    feedback: "เลือกบทฝึกและเปิดกล้อง จากนั้นกดเตรียมรับจังหวะเข้า",
    armed: false,
  });
  const [sectionLevels, setSectionLevels] = useState<Record<SectionId, number>>(
    sectionRecord(1),
  );
  const [articulations, setArticulations] = useState<
    Record<SectionId, "neutral" | "legato" | "staccato">
  >(sectionRecord<"neutral" | "legato" | "staccato">("neutral"));
  const [pieceId, setPieceId] = useState(DEFAULT_PIECE.id);
  const piece = PIECES.find((item) => item.id === pieceId)!;
  const [transport, setTransport] = useState(initialState);
  const [cameraState, setCameraState] = useState<"off" | "loading" | "on">(
    "off",
  );
  const [cameraMessage, setCameraMessage] = useState(
    "Your camera stays on your device.",
  );
  const [error, setError] = useState("");
  const [audioReady, setAudioReady] = useState(false);
  const [tab, setTab] = useState<"studio" | "review">("studio");
  const [dialog, setDialog] = useState<"guide" | "settings" | null>(null);
  const [handedness, setHandedness] = useState<"left" | "right">("right");
  const [heavy, setHeavy] = useState(false);
  const lockState = useRef<VisionResult["lockStatus"]>(undefined);
  const [zone, setZone] = useState<"left" | "center" | "right" | null>(null);
  const [remixCalibrated, setRemixCalibrated] = useState(false);
  const [presentation, setPresentation] = useState<"3d" | "2d">("3d");
  const [layout, setLayout] = useState<"american" | "german">("american");
  const [selected, setSelected] = useState<SectionId | null>(null);
  const [sections, setSections] = useState<Record<SectionId, boolean>>(
    sectionRecord(true),
  );
  const [solo, setSolo] = useState<SectionId | null>(null);
  const [loop, setLoop] = useState(true);
  const [range, setRange] = useState("all");
  const [volume, setVolume] = useState(0.7);
  const [tracking, setTracking] = useState(false);
  const [gesture, setGesture] = useState("Ready when you are");

  const [handsSeen, setHandsSeen] = useState({ left: false, right: false });
  const [events, setEvents] = useState<Entry[]>([]);
  const [calibrating, setCalibrating] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audio = useRef<OrchestraAudio | null>(null);
  const player = useRef<Transport | null>(null);
  const remix = useRef(new SemiConductorController());
  const autoCalibration = useRef(new AutoCalibration());
  const training = useRef(new TrainingEngine());
  const wristConductor = useRef(
    new WristConductor({ initialBpm: DEFAULT_PIECE.bpm }),
  );
  const alignment = useRef(new TrackingAlignment());
  const liveTracking = useRef<LiveTracking>({
    time: -1,
    imageAspectRatio: 4 / 3,
    hands: [],
  });
  const camera = useRef<CameraTracker | null>(null);
  const latest = useRef({
    audioReady,
    cameraState,
    handedness,
    layout,
    calibrating,
    mode,
    lesson,
  });
  latest.current = {
    audioReady,
    cameraState,
    handedness,
    layout,
    calibrating,
    mode,
    lesson,
  };
  const history = useRef<Entry[]>([]);
  const lastHand = useRef(0);
  const lastRender = useRef(0);
  const calibrateUntil = useRef(0);
  const calibrationSamples = useRef<number[]>([]);
  const mounted = useRef(true);
  const modalRef = useRef<HTMLElement>(null);
  const dialogOpener = useRef<HTMLElement | null>(null);
  const cameraRequest = useRef(0);
  const calibrationTimer = useRef<number | undefined>(undefined);
  const activeSections = Object.fromEntries(
    SECTIONS.map((id) => [
      id,
      sections[id] &&
        (!solo || solo === id) &&
        (mode !== "remix" ||
          cameraState !== "on" ||
          zone === null ||
          zone === "center" ||
          (zone === "left" ? id === "violin" : id !== "violin")),
    ]),
  ) as Record<SectionId, boolean>;

  const soundingSections = Object.fromEntries(
    SECTIONS.map((id) => [
      id,
      activeSections[id] &&
        sectionLevels[id] > 0 &&
        piece.notes.some(
          (note) =>
            note.section === id &&
            note.beat <= transport.beat + 0.001 &&
            note.beat +
              note.duration *
                (articulations[id] === "staccato"
                  ? 0.45
                  : articulations[id] === "legato"
                    ? 1.08
                    : 1) >
              transport.beat,
        ),
    ]),
  ) as Record<SectionId, boolean>;
  function closePanel() {
    const label = panel === "score" ? "Show score" : "Rehearsal tools";
    setPanel(null);
    document
      .querySelectorAll<HTMLButtonElement>(".stage-actions button")
      .forEach((button) => {
        if (button.textContent?.trim() === label) button.focus();
      });
  }
  function openDialog(value: "guide" | "settings") {
    dialogOpener.current = document.activeElement as HTMLElement;
    setDialog(value);
  }

  function resetEngines(clearCalibration = false) {
    wristConductor.current.reset();
    autoCalibration.current.reset();
    clearTimeout(calibrationTimer.current);
    calibrationSamples.current = [];
    setCalibrating(false);
    if (clearCalibration) {
      remix.current.reset();
      setRemixCalibrated(false);
    } else remix.current.resetMotion();
    setZone(null);
    training.current.reset();
    setStudyObservation({
      beatIndex: null,
      feedback: "สังเกตการเคลื่อนไหวใหม่ กดเตรียมรับจังหวะเมื่อต้องการเริ่มด้วยมือ",
      armed: false,
    });
  }

  function record(event: string) {
    const state = player.current?.state ?? initialState;
    const entry = {
      time: Math.round(performance.now()),
      event,
      bpm: state.bpm,
      dynamics: state.dynamics,
    };
    history.current = [...history.current.slice(-999), entry];
    setEvents([...history.current]);
  }

  useEffect(() => {
    mounted.current = true;
    const sound = new OrchestraAudio();
    audio.current = sound;
    player.current = new Transport(sound, DEFAULT_PIECE, (state) => {
      if (mounted.current) setTransport(state);
    });
    const visibility = () => {
      if (document.hidden) {
        player.current?.pause();
        resetEngines();
        if (camera.current) setGesture("Paused while this tab is hidden");
      }
    };
    document.addEventListener("visibilitychange", visibility);
    const safety = window.setInterval(() => {
      if (
        latest.current.cameraState === "on" &&
        performance.now() - lastHand.current >
          (latest.current.mode === "conduct" ? 400 : 1800)
      ) {
        if (player.current?.state.playing) {
          player.current.pause();
          record("Tracking lost — paused");
        }
        setTracking(false);
        setGesture("Show your conducting hand to continue");
      }
    }, 100);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", visibility);
      clearInterval(safety);
      cameraRequest.current++;
      clearTimeout(calibrationTimer.current);
      camera.current?.stop();
      player.current?.dispose();
      sound.dispose();
    };
  }, []);

  useEffect(() => {
    training.current.configure({
      handedness,
      meter: piece.beatsPerBar as 2 | 3 | 4,
      lesson,
    });
    wristConductor.current.configure({
      handedness,
      meter: piece.beatsPerBar as 2 | 3 | 4,
      initialBpm: piece.bpm,
    });
  }, [handedness, piece.beatsPerBar, piece.bpm, lesson, mode]);
  useEffect(() => {
    SECTIONS.forEach((id) =>
      audio.current?.setSectionLevel(id, sectionLevels[id]),
    );
  }, [sectionLevels]);
  useEffect(() => {
    SECTIONS.forEach((id) =>
      player.current?.setArticulation(id, articulations[id]),
    );
  }, [articulations]);
  useEffect(() => {
    if (player.current) player.current.sections = activeSections;
    SECTIONS.forEach((id) => {
      if (!activeSections[id]) audio.current?.stopSection(id);
    });
  }, [sections, solo, zone, mode, cameraState]);
  useEffect(() => {
    player.current?.setLoop(loop);
  }, [loop]);
  useEffect(() => {
    audio.current?.setVolume(volume);
  }, [volume]);
  useEffect(() => {
    if (!dialog) return;
    const previous = dialogOpener.current;
    function trap(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDialog(null);
        return;
      }
      if (event.key !== "Tab") return;
      const controls = modalRef.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), select, input, a[href]",
      );
      if (!controls?.length) return;
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [dialog]);
  useEffect(() => {
    if (
      tab === "review" &&
      (camera.current || latest.current.cameraState !== "off")
    )
      stopCamera();
  }, [tab]);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === "Escape" && panel && !dialog) {
        closePanel();
        return;
      }
      if (
        event.defaultPrevented ||
        (event.target as Element).closest(
          'input,select,textarea,button,a,[role="button"]',
        ) ||
        dialog
      )
        return;
      if (event.code === "Space") {
        event.preventDefault();
        void togglePlayback();
      }
      if (event.key.toLowerCase() === "r") {
        player.current?.stop();
        resetEngines();
        record("Reset");
      }
      if (event.key === "Escape") stopCamera();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  async function enableAudio() {
    try {
      await audio.current?.init();
      setAudioReady(true);
      setError("");
      return true;
    } catch {
      setError(
        "Audio could not start. Check your output device and try again.",
      );
      return false;
    }
  }
  async function togglePlayback() {
    if (player.current?.state.playing) {
      player.current.pause();
      resetEngines();
      record("Paused");
      return;
    }
    if (await enableAudio()) {
      player.current?.start();
      record("Started");
    }
  }
  function stopCamera() {
    cameraRequest.current++;
    clearTimeout(calibrationTimer.current);
    camera.current?.stop(videoRef.current ?? undefined);
    camera.current = null;
    setCameraState("off");
    setTracking(false);
    setCalibrating(false);
    resetEngines(true);
    player.current?.pause();
    setCameraMessage("Camera off. Manual controls are available.");
    alignment.current.reset();
    liveTracking.current = {
      time: performance.now(),
      imageAspectRatio: 4 / 3,
      hands: [],
    };
    setSkeleton({ hands: [] });
  }
  async function startCamera() {
    if (cameraState !== "off") {
      stopCamera();
      return;
    }
    const request = ++cameraRequest.current;
    setCameraState("loading");
    setError("");
    const enabled = await enableAudio();
    if (request !== cameraRequest.current || !videoRef.current) return;
    if (!enabled) {
      setCameraState("off");
      return;
    }
    player.current?.pause();
    lockState.current = undefined;
    const tracker = new CameraTracker(heavy);
    camera.current = tracker;
    try {
      await tracker.start(
        videoRef.current!,
        handleVision,
        (message) => {
          if (camera.current === tracker) setCameraMessage(message);
        },
        (reason) => {
          if (camera.current === tracker) {
            stopCamera();
            setError(reason.message);
          }
        },
      );
      if (camera.current !== tracker) return;
      lastHand.current = performance.now();
      setCameraState("on");
      record("Camera enabled");
    } catch (reason) {
      if (camera.current !== tracker) return;
      tracker.stop(videoRef.current!);
      camera.current = null;
      setCameraState("off");
      const denied =
        reason instanceof DOMException && reason.name === "NotAllowedError";
      const message = denied
        ? "Camera permission was denied. Allow camera access in your browser, then retry. You can still use manual playback."
        : reason instanceof Error
          ? reason.message
          : "Camera unavailable. Check that it is connected and not used by another app.";
      setError(message);
      setCameraMessage("Camera unavailable · manual mode works");
    }
  }
  function handleVision(result: VisionResult) {
    const status = result.lockStatus;
    if (status && status !== lockState.current) {
      const previous = lockState.current;
      lockState.current = status;
      setCameraMessage(
        "Camera ready · " +
          (heavy ? "Heavy" : "Full") +
          " · " +
          {
            waiting: "ยืนกลางภาพ ให้เห็นไหล่ทั้งสองข้าง",
            locked: "ติดตามผู้ควบคุมวงแล้ว",
            multiple: "พบหลายคน ให้เหลือผู้ควบคุมวงคนเดียว",
            restart: "ตำแหน่งเปลี่ยน กรุณาปิดแล้วเปิดกล้องใหม่",
            unavailable: "โหลดโมเดลไม่ได้ ปิดกล้องแล้วลอง Full",
          }[status],
      );
      if (previous === "locked" && status !== "locked") {
        player.current?.pause();
        resetEngines(true);
        setTracking(false);
        record("Podium tracking interrupted");
      }
    }
    liveTracking.current = alignment.current.process(result);
    const wrist =
      latest.current.mode === "conduct"
        ? wristConductor.current.process(result)
        : null;
    const frame = { ...result.frame };
    if (latest.current.mode === "remix" && result.bodyWrists) {
      if (!frame.left && result.bodyWrists.left)
        frame.left = [result.bodyWrists.left];
      if (!frame.right && result.bodyWrists.right)
        frame.right = [result.bodyWrists.right];
    }
    const observation =
      latest.current.mode === "study" ? training.current.process(frame) : null;
    let snapshot = wrist ?? observation ?? remix.current.process(frame);
    if (
      latest.current.mode === "remix" &&
      !observation &&
      !(snapshot as ReturnType<SemiConductorController["process"]>)
        .calibrated &&
      !latest.current.calibrating
    ) {
      const span = autoCalibration.current.observe(frame);
      if (span !== null) {
        remix.current.calibrate(span);
        snapshot = remix.current.process(frame);
        setRemixCalibrated(true);
        record("Automatic motion-scale calibration");
      }
    }
    if (snapshot.tracking) lastHand.current = performance.now();
    if (latest.current.calibrating) {
      const hand = frame[latest.current.handedness];
      if (latest.current.mode === "remix") {
        if (frame.left && frame.right)
          calibrationSamples.current.push(
            Math.hypot(
              frame.left[0].x - frame.right[0].x,
              frame.left[0].y - frame.right[0].y,
            ),
          );
      } else if (hand)
        calibrationSamples.current.push(
          Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y),
        );
      if (performance.now() > calibrateUntil.current) {
        const samples = calibrationSamples.current;
        if (samples.length >= 20) {
          const scale = samples.reduce((a, b) => a + b, 0) / samples.length;
          if (latest.current.mode === "remix") {
            if (scale < 0.1 || scale > 1) {
              setCalibrating(false);
              setError(
                "Spread both arms farther apart with both hands inside the camera, then recalibrate.",
              );
              return;
            }
            remix.current.calibrate(scale);
            setRemixCalibrated(scale >= 0.1 && scale <= 1);
            setZone(null);
            setGesture(
              "Calibrated · move both hands to play; stop moving to pause.",
            );
          } else {
            training.current.reset();
            setGesture("Hand visible. Use the beat-one study preparation.");
          }
          record("Calibrated");
        } else
          setError(
            "Not enough hand observations. Keep your conducting hand fully in frame and recalibrate.",
          );
        setCalibrating(false);
      }
      return;
    }
    if (snapshot.tracking) {
      if (latest.current.mode === "remix") {
        const current = snapshot as ReturnType<
          SemiConductorController["process"]
        >;
        setRemixCalibrated(current.calibrated);
        setZone(current.zone);
        if (current.tempoReady) player.current?.setTempo(current.bpm);
        player.current?.setDynamics(snapshot.dynamics);
        audio.current?.setExpression(snapshot.dynamics);
      }
      for (const event of snapshot.events) {
        if (event.type === "start" && latest.current.audioReady) {
          player.current?.start(
            latest.current.mode === "conduct" ? 0.005 : 0.04,
          );
          record("Gesture: start");
        }
        if (event.type === "stop") {
          player.current?.pause();
          record("Gesture: stop");
        }
        if (event.type === "beat") {
          if (snapshot.tempoReady) {
            player.current?.setTempo(snapshot.bpm);
            player.current?.syncBeat(
              latest.current.mode === "conduct"
                ? Math.max(0, (performance.now() - event.time) / 1000)
                : 0,
            );
          }
          record("Beat");
        }
        if (event.type === "cue" && event.section) {
          const target =
            latest.current.layout === "german"
              ? (
                  {
                    violin: "violin",
                    viola: "cello",
                    cello: "viola",
                    bass: "bass",
                  } as const
                )[event.section as "violin" | "viola" | "cello" | "bass"]
              : event.section;
          setSelected(target);
          setSections((current) => ({ ...current, [target]: true }));
          setSolo(null);
          record(`Cue: ${LABELS[target]}`);
        }
      }
    }
    if (performance.now() - lastRender.current > 100) {
      lastRender.current = performance.now();
      setSkeleton({
        hands: liveTracking.current.hands,
        bodyLandmarks: liveTracking.current.bodyLandmarks,
      });
      setTracking(snapshot.tracking);
      setHandsSeen({
        left: !!frame.left || !!result.bodyWrists?.left,
        right: !!frame.right || !!result.bodyWrists?.right,
      });
      setGesture(
        wrist
          ? `${wrist.label} · ${wrist.reference === "shoulders" ? "ข้อมือ + แนวไหล่" : "ข้อมือ (ยังไม่เห็นไหล่ชัด)"}`
          : observation
            ? observation.feedback
            : (snapshot as ReturnType<SemiConductorController["process"]>)
                .label,
      );
      if (observation)
        setStudyObservation({
          beatIndex: observation.beatIndex,
          feedback: observation.feedback,
          armed: observation.armed,
        });
    }
  }
  function calibrate() {
    if (cameraState !== "on") return;
    player.current?.pause();
    calibrationSamples.current = [];
    calibrateUntil.current = performance.now() + 3000;
    setCalibrating(true);
    setGesture(
      mode === "study"
        ? "Keep your conducting hand visible for 3 seconds; no palm pose is required"
        : "Stretch both arms outward with both hands visible for 3 seconds",
    );
    clearTimeout(calibrationTimer.current);
    calibrationTimer.current = window.setTimeout(() => {
      if (mounted.current && latest.current.calibrating) {
        setCalibrating(false);
        setError(
          "Calibration timed out. Keep your open hand visible and retry.",
        );
      }
    }, 5000);
  }
  function selectPiece(id: string) {
    const next = PIECES.find((item) => item.id === id)!;
    setSelected(null);
    setPieceId(id);
    player.current?.setPiece(next);
    setRange("all");
    resetEngines();
    record(`Selected ${next.title}`);
  }
  function changeRange(value: string) {
    setRange(value);
    player.current?.setRange(
      value === "second" ? piece.beatsPerBar * 4 : 0,
      value === "first" ? piece.beatsPerBar * 4 : piece.totalBeats,
    );
    resetEngines();
  }
  function download() {
    const report = {
      version: 1,
      piece: piece.title,
      createdAt: new Date().toISOString(),
      hand: handedness,
      layout,
      events: history.current,
      mode,
      lesson,
      sectionLevels,
      articulations,
      note: "Source-based study observations; not professional correctness assessment. No video.",
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "orc-session.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadScore() {
    const url = URL.createObjectURL(
      new Blob([pieceToMusicXML(piece)], {
        type: "application/vnd.recordare.musicxml+xml",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${piece.id}.musicxml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const beatNumber = Math.floor(transport.beat % piece.beatsPerBar) + 1;
  const barNumber = Math.floor(transport.beat / piece.beatsPerBar) + 1;
  const parts = useMemo(() => {
    const written = new Set(piece.notes.map((note) => note.section));
    return SECTIONS.filter((id) => written.has(id));
  }, [piece]);
  const firstBeat = range === "second" ? piece.beatsPerBar * 4 : 0;
  const lastBeat = range === "first" ? piece.beatsPerBar * 4 : piece.totalBeats;
  const beatEntries = events.filter((entry) => entry.event === "Beat");

  return (
    <div className="app-shell immersive fantasy" data-panel={panel ?? "none"}>
      <a className="skip" href="#studio">
        Skip to rehearsal
      </a>
      <header className="app-header">
        <a className="brand" href="./" aria-label="ORC home">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          orc<span className="brand-dot">.</span>
        </a>
        <div className="header-divider" />
        <span className="header-caption">
          A little movement. A whole orchestra.
        </span>
        <nav aria-label="Workspace">
          <button
            className={tab === "studio" ? "nav-active" : ""}
            onClick={() => setTab("studio")}
          >
            Rehearsal room
          </button>
          <button
            className={tab === "review" ? "nav-active" : ""}
            onClick={() => setTab("review")}
          >
            Session review
            {events.length > 0 && (
              <span className="nav-count">{events.length}</span>
            )}
          </button>
        </nav>
        <a
          className="source-link"
          href="https://github.com/markpat04/orchestrator"
          target="_blank"
          rel="noreferrer"
        >
          Open source <ArrowUpRight size={14} />
        </a>
        <button
          className="icon-button"
          aria-label="Open gesture guide"
          onClick={() => openDialog("guide")}
        >
          <CircleHelp size={19} />
        </button>
      </header>
      <main id="studio">
        <div
          className="stage-actions"
          hidden={tab !== "studio"}
          aria-label="Stage tools"
        >
          <button
            aria-expanded={panel === "score"}
            onClick={() => setPanel(panel === "score" ? null : "score")}
          >
            <Music2 size={17} /> Show score
          </button>
          <button
            aria-expanded={panel === "tools"}
            onClick={() => setPanel(panel === "tools" ? null : "tools")}
          >
            <SlidersHorizontal size={17} /> Rehearsal tools
          </button>
          <button
            aria-label="Toggle fullscreen"
            onClick={() => {
              if (document.fullscreenElement)
                void document.exitFullscreen().catch(() => {});
              else
                void document.documentElement
                  .requestFullscreen?.()
                  .catch(() => {});
            }}
          >
            <Maximize2 size={17} />
          </button>
        </div>
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <span /> YOUR PERSONAL ENSEMBLE
            </div>
            <h1>
              {tab === "studio" ? "Take the podium." : "Hear your progress."}
            </h1>
            <p>
              {tab === "studio"
                ? "Find your rhythm. Shape the sound. Make it yours."
                : "A record of this rehearsal, kept only in this tab."}
            </p>
          </div>
          <div className="privacy-chip">
            <span />
            <span>On-device & private</span>
            <span className="chip-divider" />
            No sign-up
          </div>
        </div>
        {error && (
          <div role="alert" className="error-banner">
            <span>{error}</span>
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {tab === "studio" ? (
          <>
            <div
              className="tools-drawer"
              data-panel="tools"
              role="region"
              aria-label="Rehearsal tools panel"
              hidden={panel !== "tools"}
            >
              <button
                className="drawer-close"
                aria-label="Close rehearsal tools"
                onClick={closePanel}
              >
                <X size={18} />
              </button>
              <button
                className="small-button"
                onClick={() => openDialog("settings")}
              >
                <SlidersHorizontal size={14} /> Arrange ensemble
              </button>
              <button
                className="small-button mobile-review"
                onClick={() => {
                  setTab("review");
                  setPanel(null);
                }}
              >
                Session review
              </button>
              <div className="mode-strip">
                <label>
                  Interaction mode
                  <select
                    aria-label="Interaction mode"
                    value={mode}
                    onChange={(event) => {
                      player.current?.pause();
                      resetEngines();
                      setMode(
                        event.target.value as "conduct" | "study" | "remix",
                      );
                    }}
                  >
                    <option value="conduct">
                      Conduct · ข้อมือจับจังหวะตามสกอร์
                    </option>
                    <option value="study">Study · อ้างอิงหลักการจริง</option>
                    <option value="remix">Semi-Conductor · modern remix</option>
                  </select>
                </label>
                <span>
                  {mode === "conduct"
                    ? "ข้อมือให้จังหวะ · ไหล่และแขนเป็นกรอบอ้างอิง · โน้ตตามเพลงที่เลือก ไม่สุ่มเสียง"
                    : mode === "study"
                      ? "ไม่มีท่ากำมือหยุดหรือยกมือสูงเท่ากับดังอัตโนมัติในโหมดฝึก"
                      : "Ported from Google Semi-Conductor · movement speed / three zones / hand height · ไม่ใช่เกณฑ์ตัดสินท่าวาทยกร"}
                </span>
              </div>
              {mode === "remix" && (
                <section
                  className="remix-intro"
                  aria-label="Semi-Conductor quick start"
                >
                  <div>
                    <span className="eyebrow">
                      GOOGLE CREATIVE LAB · PORTED INTERACTION
                    </span>
                    <h2>เริ่มจากต้นฉบับ แล้วปรับให้เป็นเว็บรุ่นใหม่</h2>
                  </div>
                  <ol>
                    <li>
                      <b>1</b>เปิดกล้อง ให้เห็นมือทั้งสองข้าง
                    </li>
                    <li>
                      <b>2</b>แยกมือออกเล็กน้อย รอวัดระยะอัตโนมัติ
                    </li>
                    <li>
                      <b>3</b>ขยับมือเพื่อเล่น หยุดขยับเพื่อพัก
                    </li>
                  </ol>
                  <p>
                    มือคู่ไปซ้าย: ไวโอลิน · ตรงกลาง: ทั้งวง · ขวา: เครื่องสายต่ำ ·
                    ความสูงมือปรับระดับเสียง — นี่คือ interaction ต้นฉบับ
                    ไม่ใช่เกณฑ์สอบวาทยกร
                  </p>
                </section>
              )}
              {mode === "study" && (
                <TrainingPanel
                  lesson={lesson}
                  onLesson={(value) => {
                    player.current?.pause();
                    resetEngines();
                    setLesson(value);
                  }}
                  meter={piece.beatsPerBar}
                  handedness={handedness}
                  beatIndex={studyObservation.beatIndex}
                  feedback={studyObservation.feedback}
                  cameraReady={cameraState === "on" && tracking && !calibrating}
                  armed={studyObservation.armed}
                  onArm={() => {
                    player.current?.stop();
                    training.current.arm();
                    setStudyObservation((current) => ({
                      ...current,
                      armed: true,
                      feedback:
                        "พร้อมรับการเตรียมเข้าจังหวะ 1 ตามบทฝึก ไม่ต้องแบมือหรือยกสูงตามตำแหน่งตายตัว",
                    }));
                    record("Study armed");
                  }}
                  onReset={() => {
                    player.current?.pause();
                    resetEngines();
                  }}
                />
              )}
              <section className="mixer-panel" hidden={panel !== "tools"}>
                <div className="section-heading">
                  <h2>
                    <AudioLines size={17} /> Ensemble mix
                  </h2>
                  <span>{parts.length} PARTS</span>
                </div>
                {parts.map((id, index) => (
                  <div className="mixer-row" key={id}>
                    <span className={`section-dot section-${id}`} />
                    <button
                      className="section-name"
                      onClick={() => setSelected(id)}
                    >
                      {LABELS[id]}
                    </button>
                    <div
                      className={`mini-level ${(transport.playing || transport.held) && soundingSections[id] ? "level-playing" : ""}`}
                      style={
                        {
                          "--level": transport.dynamics,
                          "--offset": `${index * -0.2}s`,
                        } as React.CSSProperties
                      }
                    >
                      {Array.from({ length: 12 }, (_, n) => (
                        <i key={n} />
                      ))}
                    </div>
                    <button
                      className={`mix-button ${solo === id ? "mix-active" : ""}`}
                      aria-label={`Solo ${LABELS[id]}`}
                      aria-pressed={solo === id}
                      onClick={() => setSolo(solo === id ? null : id)}
                    >
                      S
                    </button>
                    <button
                      className={`mix-button ${!sections[id] ? "mix-active" : ""}`}
                      aria-label={`Mute ${LABELS[id]}`}
                      aria-pressed={!sections[id]}
                      onClick={() =>
                        setSections((current) => ({
                          ...current,
                          [id]: !current[id],
                        }))
                      }
                    >
                      {sections[id] ? (
                        <Volume2 size={13} />
                      ) : (
                        <VolumeX size={13} />
                      )}
                    </button>
                  </div>
                ))}
                <div className="hold-controls">
                  <button
                    className="small-button"
                    disabled={!transport.playing && !transport.held}
                    onClick={() => {
                      if (transport.held) {
                        player.current?.resume();
                        record("Fermata: manual resume");
                      } else {
                        player.current?.hold();
                        record("Fermata: manual hold");
                      }
                    }}
                  >
                    {transport.held ? "Resume sound" : "Hold sound"}
                  </button>
                  <span>Manual rehearsal response</span>
                </div>
                {selected && (
                  <div className="section-detail">
                    <strong>{LABELS[selected]} · selected section</strong>
                    <label>
                      Section level{" "}
                      <span>{Math.round(sectionLevels[selected] * 100)}%</span>
                      <input
                        aria-label="Selected section level"
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={sectionLevels[selected]}
                        onChange={(event) =>
                          setSectionLevels((current) => ({
                            ...current,
                            [selected]: Number(event.target.value),
                          }))
                        }
                      />
                    </label>
                    <label>
                      Articulation
                      <select
                        aria-label="Selected articulation"
                        value={articulations[selected]}
                        onChange={(event) =>
                          setArticulations((current) => ({
                            ...current,
                            [selected]: event.target.value as
                              "neutral" | "legato" | "staccato",
                          }))
                        }
                      >
                        <option value="neutral">Neutral</option>
                        <option value="legato">Legato</option>
                        <option value="staccato">Staccato</option>
                      </select>
                    </label>
                    <small>
                      Manual interpretation controls · not inferred from a hand
                      pose
                    </small>
                  </div>
                )}
                <div className="dynamics-control">
                  <label htmlFor="dynamics">
                    Expression{" "}
                    <span>{Math.round(transport.dynamics * 100)}%</span>
                  </label>
                  <input
                    id="dynamics"
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.01"
                    value={transport.dynamics}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      player.current?.setDynamics(value);
                      audio.current?.setExpression(value);
                      setTransport((current) => ({
                        ...current,
                        dynamics: value,
                      }));
                    }}
                  />
                </div>
              </section>
            </div>
            <div
              className="stage-copy"
              hidden={
                cameraState !== "off" || panel !== null || transport.playing
              }
            >
              <span>YOUR MOVEMENT. THEIR MUSIC.</span>
              <h2>Take the podium.</h2>
              <p>เปิดกล้อง · ให้เห็นไหล่และข้อมือ · เตรียมมือขึ้น แล้วลงให้จังหวะ</p>
            </div>
            <div className="workspace-grid">
              <section className="ensemble-panel" aria-label="Orchestra stage">
                <div className="panel-toolbar">
                  <div>
                    <span className="live-dot" data-on={transport.playing} />
                    <strong>Your orchestra</strong>
                    <span className="muted">
                      Ensemble · {parts.length} sections
                    </span>
                  </div>
                  <button
                    className="small-button"
                    onClick={() => openDialog("settings")}
                  >
                    <SlidersHorizontal size={14} /> Arrange ensemble
                  </button>
                </div>
                <Stage
                  presentation={presentation}
                  playing={transport.playing || !!transport.held}
                  soundingSections={soundingSections}
                  beat={transport.beat}
                  dynamics={transport.dynamics}
                  activeSections={activeSections}
                  selectedSection={selected}
                  onSelect={(id) => {
                    setSelected(id);
                    setPanel("tools");
                  }}
                  layout={layout}
                  fullOrchestra={piece.notes.some(
                    (note) =>
                      !["violin", "viola", "cello", "bass"].includes(
                        note.section,
                      ),
                  )}
                  liveTracking={liveTracking}
                  imageAspectRatio={liveTracking.current.imageAspectRatio}
                  bodyLandmarks={skeleton.bodyLandmarks}
                  hands={skeleton.hands}
                />
                <div className="stage-footer">
                  <span>
                    <Headphones size={14} /> Synthesized strings · headphones
                    recommended
                  </span>
                  <button onClick={() => openDialog("guide")}>
                    How to conduct <ArrowUpRight size={13} />
                  </button>
                </div>
              </section>
              <aside className="conductor-panel">
                <div className="side-title">
                  <h2>Your podium</h2>
                  <span className={`status-pill ${tracking ? "green" : ""}`}>
                    <span />
                    {cameraState === "loading"
                      ? "Loading"
                      : tracking
                        ? "Tracking"
                        : cameraState === "on"
                          ? "Find hand"
                          : "Camera off"}
                  </span>
                </div>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="capture-video"
                  aria-hidden="true"
                />
                <button
                  className={`primary camera-button ${cameraState !== "off" ? "secondary" : ""}`}
                  onClick={() => void startCamera()}
                >
                  {cameraState === "off" ? (
                    <Camera size={17} />
                  ) : (
                    <CameraOff size={17} />
                  )}{" "}
                  {cameraState === "off"
                    ? "Enable camera"
                    : cameraState === "loading"
                      ? "Cancel loading"
                      : "Turn camera off"}
                </button>
                {cameraState === "on" && (
                  <p className="live-feedback" role="status">
                    {gesture}
                  </p>
                )}
                <p className="camera-note" role="status">
                  {cameraMessage}
                </p>
                {cameraState === "on" && (
                  <div
                    className="tracking-diagnostics"
                    role="status"
                    aria-label="Tracking diagnostics"
                  >
                    มือซ้าย {handsSeen.left ? "✓" : "ไม่พบ"} · มือขวา{" "}
                    {handsSeen.right ? "✓" : "ไม่พบ"}
                    <br />
                    {mode === "conduct"
                      ? "ใช้ข้อมือข้างหลัก และให้กล้องเห็นไหล่กับข้อศอก"
                      : !handsSeen.left || !handsSeen.right
                        ? "ให้เห็นมือทั้งสองข้างครบในภาพ"
                        : !remixCalibrated && mode === "remix"
                          ? "แยกมือออกเล็กน้อย ระบบกำลังวัดระยะอัตโนมัติ"
                          : "ขยับมือขึ้น–ลงต่อเนื่องเพื่อเล่น"}
                  </div>
                )}
                <div className="gesture-readout">
                  <span className="eyebrow">
                    {mode === "remix"
                      ? `SEMI-CONDUCTOR · ${remixCalibrated ? (zone ?? "TRACKING") : "AUTO SIZING"}`
                      : "STUDY OBSERVATION"}
                  </span>
                  <strong>
                    {calibrating
                      ? mode === "remix"
                        ? "กางแขนให้เห็นมือทั้งสองข้าง…"
                        : "ให้เห็นมือที่ใช้อำนวยเพลง…"
                      : gesture}
                  </strong>
                  <div className="gesture-meter">
                    {Array.from({ length: 24 }, (_, index) => (
                      <i
                        key={index}
                        style={{
                          opacity:
                            tracking && index < transport.dynamics * 24
                              ? 1
                              : 0.17,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div className="quick-guide">
                  <div>
                    <span className="guide-icon">
                      <ArrowDown size={17} />
                    </span>
                    <p>
                      <strong>Set the pace</strong>
                      <span>
                        {mode === "remix"
                          ? `Move both hands; faster movement makes faster playback.`
                          : `Use your ${handedness} hand with the ${piece.beatsPerBar}-beat study pattern.`}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="guide-icon">
                      <Volume2 size={17} />
                    </span>
                    <p>
                      <strong>Shape the sound</strong>
                      <span>
                        {mode === "remix"
                          ? "Higher hands shape volume; move the pair left/center/right for sections."
                          : "Set section balance in the mixer; gestures are contextual."}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  className="text-button calibrate"
                  hidden={mode !== "study"}
                  disabled={cameraState !== "on" || calibrating}
                  onClick={calibrate}
                >
                  <Maximize2 size={14} />
                  {calibrating
                    ? "Calibrating…"
                    : mode === "remix"
                      ? "Calibrate arm span"
                      : "Check hand visibility"}
                </button>
              </aside>
            </div>
            <section className="transport-panel" aria-label="Playback controls">
              <progress
                className="practice-progress"
                aria-label="Playback progress"
                max={lastBeat - firstBeat}
                value={Math.max(0, transport.beat - firstBeat)}
              />
              <div className="piece-picker">
                <span className="piece-art">
                  <Music2 size={24} strokeWidth={1.4} />
                </span>
                <div>
                  <label htmlFor="piece">PRACTICE SCORE</label>
                  <div className="select-wrap">
                    <select
                      id="piece"
                      title={piece.title}
                      value={pieceId}
                      onChange={(event) => selectPiece(event.target.value)}
                    >
                      {PIECES.map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={12} />
                  </div>
                  <span className="piece-subtitle">
                    {piece.id === "ode-to-joy"
                      ? "Beethoven · ORC arrangement"
                      : piece.id === "semi-conductor-mozart"
                        ? "Mozart · Semi-Conductor arrangement"
                        : "ORC original"}{" "}
                    · {piece.totalBeats / piece.beatsPerBar} bars ·{" "}
                    {piece.beatsPerBar}/4
                  </span>
                </div>
              </div>
              <div className="transport-center">
                <div className="playback-buttons">
                  <button
                    className={`icon-button ${loop ? "selected" : ""}`}
                    aria-label="Loop score"
                    aria-pressed={loop}
                    onClick={() => setLoop(!loop)}
                  >
                    <Repeat2 size={18} />
                  </button>
                  <button
                    className="play-button"
                    aria-label={
                      transport.playing ? "Pause orchestra" : "Play orchestra"
                    }
                    onClick={() => void togglePlayback()}
                  >
                    {transport.playing ? (
                      <Pause size={21} fill="currentColor" />
                    ) : (
                      <Play size={21} fill="currentColor" />
                    )}
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Reset score"
                    onClick={() => {
                      player.current?.stop();
                      resetEngines();
                      record("Reset");
                    }}
                  >
                    <RotateCcw size={18} />
                  </button>
                </div>
                <div className="position-display">
                  <span>
                    BAR <b>{String(barNumber).padStart(2, "0")}</b>
                    <span className="subtle">
                      {" "}
                      /{" "}
                      {Math.ceil(piece.totalBeats / piece.beatsPerBar)
                        .toString()
                        .padStart(2, "0")}
                    </span>
                  </span>
                  <span className="beat-dots">
                    {Array.from(
                      { length: piece.beatsPerBar },
                      (_, i) => i + 1,
                    ).map((n) => (
                      <i
                        className={n === beatNumber ? "beat-active" : ""}
                        key={n}
                      />
                    ))}
                  </span>
                </div>
              </div>
              <div className="tempo-control">
                <span className="control-caption">TEMPO</span>
                <div>
                  <button
                    className="icon-button"
                    aria-label="Decrease tempo"
                    onClick={() => player.current?.setTempo(transport.bpm - 4)}
                  >
                    <Minus size={13} />
                  </button>
                  <label>
                    <input
                      aria-label="Tempo BPM"
                      type="number"
                      min="40"
                      max="180"
                      value={transport.bpm}
                      onChange={(event) =>
                        player.current?.setTempo(Number(event.target.value))
                      }
                    />
                    <span>BPM</span>
                  </label>
                  <button
                    className="icon-button"
                    aria-label="Increase tempo"
                    onClick={() => player.current?.setTempo(transport.bpm + 4)}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
              <div className="master-control">
                <Volume2 size={16} />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                  aria-label="Master volume"
                />
                <span>{Math.round(volume * 100)}%</span>
              </div>
            </section>
            <div className="lower-grid">
              <section
                className="score-panel"
                data-panel="score"
                aria-label="Score panel"
                hidden={panel !== "score"}
              >
                <button
                  className="drawer-close"
                  aria-label="Close score"
                  onClick={closePanel}
                >
                  <X size={18} />
                </button>
                <div className="section-heading">
                  <h2>
                    <Music2 size={17} /> Follow the score
                  </h2>
                  <label className="range-select">
                    Practice range{" "}
                    <select
                      aria-label="Practice range"
                      value={range}
                      onChange={(event) => changeRange(event.target.value)}
                    >
                      <option value="all">Full piece</option>
                      <option value="first">Bars 1–4</option>
                      <option value="second">
                        Bars 5–{Math.ceil(piece.totalBeats / piece.beatsPerBar)}
                      </option>
                    </select>
                  </label>
                </div>
                {panel === "score" && (
                  <Notation piece={piece} beat={transport.beat} />
                )}
                <button
                  className="text-button score-download"
                  onClick={downloadScore}
                >
                  <Download size={12} /> Download MusicXML
                </button>
              </section>
            </div>
          </>
        ) : (
          <section className="review-panel">
            <button className="small-button" onClick={() => setTab("studio")}>
              Back to orchestra
            </button>
            <div className="section-heading">
              <h2>Session notebook</h2>
              <button
                className="small-button"
                disabled={!events.length}
                onClick={download}
              >
                <Download size={15} /> Export JSON
              </button>
            </div>
            <div className="review-stats">
              <div>
                <span>Recorded beats</span>
                <strong>{beatEntries.length}</strong>
              </div>
              <div>
                <span>Average tempo</span>
                <strong>
                  {beatEntries.length
                    ? Math.round(
                        beatEntries.reduce((sum, item) => sum + item.bpm, 0) /
                          beatEntries.length,
                      )
                    : "—"}{" "}
                  <small>BPM</small>
                </strong>
              </div>
              <div>
                <span>Playback loops</span>
                <strong>{transport.loops}</strong>
              </div>
              <div>
                <span>Video uploaded</span>
                <strong>None</strong>
              </div>
            </div>
            {events.length ? (
              <>
                <svg
                  className="tempo-chart"
                  viewBox="0 0 800 140"
                  role="img"
                  aria-label="Tempo history"
                >
                  <path
                    d="M0 35H800 M0 70H800 M0 105H800"
                    stroke="#ddd9d0"
                    fill="none"
                  />
                  <polyline
                    fill="none"
                    stroke="#55705b"
                    strokeWidth="3"
                    points={events
                      .slice(-120)
                      .map(
                        (entry, i, list) =>
                          `${(i / Math.max(1, list.length - 1)) * 800},${130 - ((entry.bpm - 40) / 140) * 120}`,
                      )
                      .join(" ")}
                  />
                </svg>
                <div className="event-list">
                  {events
                    .slice(-60)
                    .reverse()
                    .map((entry, i) => (
                      <div key={`${entry.time}-${i}`}>
                        <span>{entry.event}</span>
                        <span>{entry.bpm} BPM</span>
                        <span>
                          {Math.round(entry.dynamics * 100)}% expression
                        </span>
                      </div>
                    ))}
                </div>
              </>
            ) : (
              <div className="review-empty">
                <Music2 size={35} />
                <h3>Your next rehearsal starts here.</h3>
                <p>Play a score or enable the camera to start your notebook.</p>
                <button className="primary" onClick={() => setTab("studio")}>
                  Enter rehearsal room <ArrowUpRight size={16} />
                </button>
              </div>
            )}
            <p className="review-note">
              A descriptive event log, not a correctness grade. Data clears when
              you reload. Export to keep a copy.
            </p>
          </section>
        )}
      </main>
      <footer className="app-footer">
        <span>
          <span className="footer-logo">orc.</span> Made for the joy of making
          music.
        </span>
        <span>
          Space to play / pause <kbd>SPACE</kbd>
          <span className="footer-separator">·</span> Reset <kbd>R</kbd>
        </span>
        <span>
          <a
            href="https://github.com/googlecreativelab/semi-conductor"
            target="_blank"
            rel="noreferrer"
          >
            Based on Semi-Conductor
          </a>{" "}
          · Apache-2.0 / MIT
        </span>
      </footer>
      {dialog && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            ref={modalRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
          >
            <div className="section-heading">
              <h2 id="dialog-title">
                {dialog === "guide"
                  ? "Your hands, the controls."
                  : "Make the room yours."}
              </h2>
              <button
                className="icon-button"
                aria-label="Close dialog"
                autoFocus
                onClick={() => setDialog(null)}
              >
                <X size={20} />
              </button>
            </div>
            {dialog === "guide" ? (
              mode === "conduct" ? (
                <div className="study-guide">
                  <p>เพลงเล่นตามโน้ตที่เลือกไว้ ข้อมือควบคุมจังหวะ ไม่ได้สุ่มโน้ต</p>
                  <ol>
                    <li>ให้กล้องเห็นไหล่ ข้อศอก และข้อมือข้างที่ใช้ให้จังหวะ</li>
                    <li>เตรียมมือขึ้น จากนั้นลงและเปลี่ยนทิศเป็นจังหวะแรก</li>
                    <li>ใช้แบบจังหวะ 2, 3 หรือ 4 ตามเพลง ขนาดท่าไม่ใช่ตัวกำหนด BPM</li>
                    <li>
                      มืออีกข้างขยับได้อิสระ ไม่มีการผูกยกสูงเท่ากับเสียงดังหรือชี้โซนเท่ากับ cue
                    </li>
                    <li>
                      หยุดหรือค้างเสียงด้วย Pause / Hold sound ขณะยังไม่รองรับ cutoff
                      ทุกแบบ
                    </li>
                  </ol>
                  <p>
                    ระบบคาดการณ์ช่วงระหว่างจังหวะเพื่อเล่นโน้ตย่อยอย่างต่อเนื่อง
                    เป็นการตรวจจับเชิงทดลอง ไม่ใช่เกณฑ์ตัดสินวาทยกร
                  </p>
                  <a href="https://mooc.conductit.eu/module-1-technique/1-5-basic-beat-patterns/">
                    หลักการจังหวะจาก ConductIT ↗
                  </a>
                </div>
              ) : mode === "study" ? (
                <div className="study-guide">
                  <p>
                    โหมดฝึกอ้างอิงหลักการจาก ConductIT แต่การตรวจข้อมือยังเป็นการทดลอง
                    ไม่ให้คะแนนความถูกต้องทางศิลปะ
                  </p>
                  {LESSONS.map((item) => (
                    <article key={item.id}>
                      <h3>{item.title}</h3>
                      <p>{item.principle}</p>
                      <p>{item.observation}</p>
                      <a href={item.source} target="_blank" rel="noreferrer">
                        {item.sourceName} ↗
                      </a>
                    </article>
                  ))}
                  <p>
                    การเข้าเพลงด้วยมือ: เปิดกล้อง เลือกบท Preparation หรือ Beat
                    patterns กดเตรียมรับจังหวะเข้า แล้วให้ preparation สำหรับการเข้า
                    beat 1 ไม่ต้องกำมือเพื่อหยุด ใช้ Pause เมื่อยังไม่รองรับการอ่าน cutoff
                    ที่เชื่อถือได้
                  </p>
                </div>
              ) : (
                <div className="study-guide">
                  <p>
                    โหมดนี้ port วิธีควบคุมจาก Google Semi-Conductor โดยเปลี่ยน PoseNet
                    เป็น MediaPipe และย้าย logic มา TypeScript
                  </p>
                  <ol className="guide-list">
                    <li>
                      <Hand />
                      <div>
                        <strong>1. เปิดกล้องแล้วให้เห็นสองมือ</strong>
                        <p>
                          เปิดกล้อง ให้เห็นแขนและมือทั้งสองข้าง แยกมือออกเล็กน้อย
                          ระบบวัดระยะให้อัตโนมัติ ไม่ต้องกด Calibrate
                        </p>
                      </div>
                    </li>
                    <li>
                      <ArrowDown />
                      <div>
                        <strong>2. เคลื่อนไหวเพื่อเล่น</strong>
                        <p>
                          ขยับมือทั้งสองต่อเนื่อง เพลงจะเริ่มเมื่อพบการเคลื่อนไหวที่มากพอ
                          ขยับเร็วขึ้นเพื่อเร่งเพลง ไม่ต้องแบมือค้างสูงหรือกำมือเป็นรหัส
                        </p>
                      </div>
                    </li>
                    <li>
                      <Volume2 />
                      <div>
                        <strong>3. เลือกเสียงและกลุ่ม</strong>
                        <p>
                          ย้ายมือทั้งคู่ไปฝั่งซ้ายของภาพเพื่อไวโอลิน ตรงกลางเพื่อทั้งวง
                          ฝั่งขวาเพื่อวิโอลา เชลโล และดับเบิลเบส
                          ยกมือสูงขึ้นเพื่อเพิ่มระดับเสียงตาม mapping ของต้นฉบับ
                        </p>
                      </div>
                    </li>
                    <li>
                      <Pause />
                      <div>
                        <strong>4. หยุดเคลื่อนไหวเพื่อพัก</strong>
                        <p>
                          การเคลื่อนไหวน้อยจะพักเพลง เคลื่อนไหวใหม่เพื่อเล่นต่อ นี่เป็น
                          interaction ของต้นฉบับ ไม่ใช่การตรวจ cutoff หรือ fermata
                          ของวงจริง
                        </p>
                      </div>
                    </li>
                  </ol>
                  <p>
                    โหมด Study
                    แยกต่างหากสำหรับอ่านหลักการและฝึกรูปแบบจังหวะจริงอย่างมีขอบเขต
                    เสียงยังเป็นเสียงสังเคราะห์เพราะ upstream ไม่ได้แจก recordings
                    ที่ใช้ในเว็บจริง
                  </p>
                  <a
                    href="https://github.com/googlecreativelab/semi-conductor"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Semi-Conductor · Google Creative Lab ↗
                  </a>
                </div>
              )
            ) : (
              <div className="settings-content">
                <label>
                  Pose model · ปิดกล้องก่อนเปลี่ยน
                  <select
                    disabled={cameraState !== "off"}
                    value={heavy ? "heavy" : "full"}
                    onChange={(e) => setHeavy(e.target.value === "heavy")}
                  >
                    <option value="full">Full · balanced</option>
                    <option value="heavy">Heavy · higher compute</option>
                  </select>
                </label>
                <label>
                  Stage rendering
                  <select
                    aria-label="Stage rendering"
                    value={presentation}
                    onChange={(event) =>
                      setPresentation(event.target.value as "3d" | "2d")
                    }
                  >
                    <option value="3d">3D · Skybound castle</option>
                    <option value="2d">2D · Lightweight stage</option>
                  </select>
                </label>
                <label>
                  Conducting hand
                  <select
                    value={handedness}
                    onChange={(event) => {
                      setHandedness(event.target.value as "left" | "right");
                      player.current?.pause();
                    }}
                  >
                    <option value="right">Right hand</option>
                    <option value="left">Left hand</option>
                  </select>
                </label>
                <label>
                  2D stage arrangement
                  <select
                    disabled={presentation === "3d"}
                    value={layout}
                    onChange={(event) =>
                      setLayout(event.target.value as "american" | "german")
                    }
                  >
                    <option value="american">
                      American · violins together
                    </option>
                    <option value="german">
                      German-inspired · cellos inside
                    </option>
                  </select>
                </label>
                <p>
                  The3D terrace uses the seating authored in Blender. The2D
                  fallback offers learning layouts. Remix cue zones update with
                  the displayed order.
                </p>

                <p>
                  Model inference runs in a worker. Frames and hand landmarks
                  never leave your device. The3D scene is authored in Blender;
                  audio remains synthesized. Camera and visual rendering run in
                  separate workers.
                </p>
              </div>
            )}
            <button
              className="primary modal-done"
              onClick={() => setDialog(null)}
            >
              <Check size={16} /> Back to the podium
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
