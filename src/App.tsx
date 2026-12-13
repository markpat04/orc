import { useEffect, useRef, useState } from "react";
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
import type { VisionResult } from "./camera";
import { ConductorEngine } from "./conductor";
import { PIECES } from "./score";
import type { SectionId } from "./score";
import { Transport } from "./transport";
import type { TransportState } from "./transport";
import Stage from "./Stage";
import { Notation, pieceToMusicXML } from "./notation";

const SECTIONS: SectionId[] = ["violin", "viola", "cello", "bass"];
const LABELS = {
  violin: "Violins",
  viola: "Violas",
  cello: "Cellos",
  bass: "Double basses",
};
type Entry = { time: number; event: string; bpm: number; dynamics: number };
const initialState: TransportState = {
  playing: false,
  beat: 0,
  bpm: PIECES[0].bpm,
  dynamics: 0.65,
  loops: 0,
};

export default function App() {
  const [pieceId, setPieceId] = useState(PIECES[0].id);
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
  const [sensitivity, setSensitivity] = useState(1);
  const [layout, setLayout] = useState<"american" | "german">("american");
  const [selected, setSelected] = useState<SectionId | null>(null);
  const [sections, setSections] = useState<Record<SectionId, boolean>>({
    violin: true,
    viola: true,
    cello: true,
    bass: true,
  });
  const [solo, setSolo] = useState<SectionId | null>(null);
  const [loop, setLoop] = useState(true);
  const [range, setRange] = useState("all");
  const [volume, setVolume] = useState(0.7);
  const [tracking, setTracking] = useState(false);
  const [gesture, setGesture] = useState("Ready when you are");
  const [inference, setInference] = useState(0);
  const [events, setEvents] = useState<Entry[]>([]);
  const [calibrating, setCalibrating] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audio = useRef<OrchestraAudio | null>(null);
  const player = useRef<Transport | null>(null);
  const engine = useRef(new ConductorEngine());
  const camera = useRef<CameraTracker | null>(null);
  const latest = useRef({
    audioReady,
    cameraState,
    handedness,
    layout,
    calibrating,
  });
  latest.current = { audioReady, cameraState, handedness, layout, calibrating };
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
    SECTIONS.map((id) => [id, sections[id] && (!solo || solo === id)]),
  ) as Record<SectionId, boolean>;

  function openDialog(value: "guide" | "settings") {
    dialogOpener.current = document.activeElement as HTMLElement;
    setDialog(value);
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
    player.current = new Transport(sound, PIECES[0], (state) => {
      if (mounted.current) setTransport(state);
    });
    const visibility = () => {
      if (document.hidden) {
        player.current?.pause();
        engine.current.reset();
        if (camera.current) setGesture("Paused while this tab is hidden");
      }
    };
    document.addEventListener("visibilitychange", visibility);
    const safety = window.setInterval(() => {
      if (
        latest.current.cameraState === "on" &&
        performance.now() - lastHand.current > 1800
      ) {
        if (player.current?.state.playing) {
          player.current.pause();
          record("Tracking lost — paused");
        }
        setTracking(false);
        setGesture("Show your conducting hand to continue");
      }
    }, 300);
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
    engine.current.updateConfig({ handedness, sensitivity });
  }, [handedness, sensitivity]);
  useEffect(() => {
    if (player.current) player.current.sections = activeSections;
    SECTIONS.forEach((id) => {
      if (!activeSections[id]) audio.current?.stopSection(id);
    });
  }, [sections, solo]);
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
        engine.current.reset();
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
      engine.current.reset();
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
    engine.current.reset();
    player.current?.pause();
    setCameraMessage("Camera off. Manual controls are available.");
    canvasRef.current?.getContext("2d")?.clearRect(0, 0, 640, 480);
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
    const tracker = new CameraTracker();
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
    const { frame } = result;
    const snapshot = engine.current.process(frame);
    const context = canvasRef.current?.getContext("2d");
    if (context) {
      context.clearRect(0, 0, 640, 480);
      const chains = [
        [0, 1, 2, 3, 4],
        [0, 5, 6, 7, 8],
        [0, 9, 10, 11, 12],
        [0, 13, 14, 15, 16],
        [0, 17, 18, 19, 20],
        [5, 9, 13, 17],
      ];
      for (const hand of result.hands) {
        context.strokeStyle = "#c9edb4";
        context.lineWidth = 3;
        for (const chain of chains) {
          context.beginPath();
          chain.forEach((index, i) => {
            const p = hand[index];
            if (i === 0) context.moveTo(p.x * 640, p.y * 480);
            else context.lineTo(p.x * 640, p.y * 480);
          });
          context.stroke();
        }
        for (const point of hand) {
          context.beginPath();
          context.arc(point.x * 640, point.y * 480, 3, 0, Math.PI * 2);
          context.fillStyle = "#fff5e4";
          context.fill();
        }
      }
    }
    if (snapshot.tracking) lastHand.current = performance.now();
    if (latest.current.calibrating) {
      const hand = frame[latest.current.handedness];
      if (hand)
        calibrationSamples.current.push(
          Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y),
        );
      if (performance.now() > calibrateUntil.current) {
        const samples = calibrationSamples.current;
        if (samples.length >= 20) {
          const scale = samples.reduce((a, b) => a + b, 0) / samples.length;
          setSensitivity(Math.max(0.5, Math.min(2, 0.12 / scale)));
          setGesture("Calibrated. Raise an open palm to prepare.");
          record("Calibrated");
        } else
          setError(
            "Not enough hand observations. Keep your conducting hand fully in frame and recalibrate.",
          );
        setCalibrating(false);
        engine.current.reset();
      }
      return;
    }
    if (snapshot.tracking) {
      player.current?.setDynamics(snapshot.dynamics);
      audio.current?.setExpression(snapshot.dynamics);
      for (const event of snapshot.events) {
        if (event.type === "start" && latest.current.audioReady) {
          player.current?.start();
          record("Gesture: start");
        }
        if (event.type === "stop") {
          player.current?.pause();
          record("Gesture: stop");
        }
        if (event.type === "beat") {
          if (snapshot.tempoReady) {
            player.current?.setTempo(snapshot.bpm);
            player.current?.syncBeat();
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
                )[event.section]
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
      setTracking(snapshot.tracking);
      setGesture(snapshot.label);
      setInference(Math.round(result.inferenceMs));
    }
  }
  function calibrate() {
    if (cameraState !== "on") return;
    player.current?.pause();
    calibrationSamples.current = [];
    calibrateUntil.current = performance.now() + 3000;
    setCalibrating(true);
    setGesture("Keep an open hand still in frame for 3 seconds");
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
    setPieceId(id);
    player.current?.setPiece(next);
    setRange("all");
    engine.current.reset();
    record(`Selected ${next.title}`);
  }
  function changeRange(value: string) {
    setRange(value);
    player.current?.setRange(
      value === "second" ? 16 : 0,
      value === "first" ? 16 : piece.totalBeats,
    );
    engine.current.reset();
  }
  function download() {
    const report = {
      version: 1,
      piece: piece.title,
      createdAt: new Date().toISOString(),
      hand: handedness,
      layout,
      events: history.current,
      note: "App-defined gesture rehearsal. No video or professional correctness assessment.",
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
  const beatNumber = Math.floor(transport.beat % 4) + 1;
  const barNumber = Math.floor(transport.beat / 4) + 1;
  const beatEntries = events.filter((entry) => entry.event === "Beat");

  return (
    <div className="app-shell">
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
          href="https://github.com/markpat04/orc"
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
            <div className="workspace-grid">
              <section className="ensemble-panel" aria-label="Orchestra stage">
                <div className="panel-toolbar">
                  <div>
                    <span className="live-dot" data-on={transport.playing} />
                    <strong>Your orchestra</strong>
                    <span className="muted">String ensemble · 4 sections</span>
                  </div>
                  <button
                    className="small-button"
                    onClick={() => openDialog("settings")}
                  >
                    <SlidersHorizontal size={14} /> Arrange ensemble
                  </button>
                </div>
                <Stage
                  playing={transport.playing}
                  beat={transport.beat}
                  dynamics={transport.dynamics}
                  activeSections={activeSections}
                  selectedSection={selected}
                  onSelect={setSelected}
                  layout={layout}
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
                <div
                  className={`camera-preview ${cameraState === "off" ? "camera-inactive" : ""}`}
                >
                  <video ref={videoRef} muted playsInline />
                  <canvas
                    ref={canvasRef}
                    width="640"
                    height="480"
                    aria-hidden="true"
                  />
                  {cameraState === "off" && (
                    <div className="camera-placeholder">
                      <div className="camera-symbol">
                        <Hand size={31} strokeWidth={1.2} />
                      </div>
                      <strong>The music follows you.</strong>
                      <span>
                        Enable your camera to conduct
                        <br />
                        with your hands.
                      </span>
                    </div>
                  )}
                  <div className="viewfinder tl" />
                  <div className="viewfinder tr" />
                  <div className="viewfinder bl" />
                  <div className="viewfinder br" />
                  {cameraState === "on" && (
                    <div className="camera-overlay">
                      {calibrating
                        ? "CALIBRATING…"
                        : `${inference} ms inference · ${handedness} hand`}
                    </div>
                  )}
                </div>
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
                <p className="camera-note" role="status">
                  {cameraMessage}
                </p>
                <div className="gesture-readout">
                  <span className="eyebrow">LIVE GESTURE</span>
                  <strong>
                    {calibrating ? "Hold your open palm still…" : gesture}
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
                      <span>Move your {handedness} hand down and rebound.</span>
                    </p>
                  </div>
                  <div>
                    <span className="guide-icon">
                      <Volume2 size={17} />
                    </span>
                    <p>
                      <strong>Shape the sound</strong>
                      <span>Raise your other hand to play louder.</span>
                    </p>
                  </div>
                </div>
                <button
                  className="text-button calibrate"
                  disabled={cameraState !== "on" || calibrating}
                  onClick={calibrate}
                >
                  <Maximize2 size={14} />
                  {calibrating ? "Calibrating…" : "Calibrate your hand"}
                </button>
              </aside>
            </div>
            <section className="transport-panel" aria-label="Playback controls">
              <div className="piece-picker">
                <span className="piece-art">
                  <Music2 size={24} strokeWidth={1.4} />
                </span>
                <div>
                  <label htmlFor="piece">PRACTICE SCORE</label>
                  <div className="select-wrap">
                    <select
                      id="piece"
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
                    ORC original · 8 bars · 4/4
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
                      engine.current.reset();
                      record("Reset");
                    }}
                  >
                    <RotateCcw size={18} />
                  </button>
                </div>
                <div className="position-display">
                  <span>
                    BAR <b>{String(barNumber).padStart(2, "0")}</b>
                    <span className="subtle"> / 08</span>
                  </span>
                  <span className="beat-dots">
                    {[1, 2, 3, 4].map((n) => (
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
              <section className="score-panel">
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
                      <option value="second">Bars 5–8</option>
                    </select>
                  </label>
                </div>
                <Notation piece={piece} beat={transport.beat} />
                <button
                  className="text-button score-download"
                  onClick={downloadScore}
                >
                  <Download size={12} /> Download MusicXML
                </button>
              </section>
              <section className="mixer-panel">
                <div className="section-heading">
                  <h2>
                    <AudioLines size={17} /> Ensemble mix
                  </h2>
                  <span>4 PARTS</span>
                </div>
                {SECTIONS.map((id, index) => (
                  <div className="mixer-row" key={id}>
                    <span className={`section-dot section-${id}`} />
                    <button
                      className="section-name"
                      onClick={() => setSelected(id)}
                    >
                      {LABELS[id]}
                    </button>
                    <div
                      className={`mini-level ${transport.playing && activeSections[id] ? "level-playing" : ""}`}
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
          </>
        ) : (
          <section className="review-panel">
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
        <span>Local-first. Free. Open source.</span>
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
              <>
                <p>
                  These are ORC’s explicit practice controls. They are not a
                  universal test of conducting technique.
                </p>
                <ol className="guide-list">
                  <li>
                    <Hand />
                    <div>
                      <strong>Prepare, then begin</strong>
                      <p>
                        Briefly hold an open conducting hand in the top third of
                        the camera. Move down and rebound to start.
                      </p>
                    </div>
                  </li>
                  <li>
                    <ArrowDown />
                    <div>
                      <strong>Set a steady beat</strong>
                      <p>
                        Repeat clear down-and-up motions. Tempo updates after
                        successive beats, between 40 and 180 BPM.
                      </p>
                    </div>
                  </li>
                  <li>
                    <Volume2 />
                    <div>
                      <strong>Shape expression</strong>
                      <p>
                        Raise your other hand for louder playing; lower it for
                        softer playing.
                      </p>
                    </div>
                  </li>
                  <li>
                    <Pause />
                    <div>
                      <strong>Stop deliberately</strong>
                      <p>
                        Hold your conducting hand in a fist for 0.65 seconds.
                        Still hands do not automatically mean stop.
                      </p>
                    </div>
                  </li>
                  <li>
                    <ArrowUpRight />
                    <div>
                      <strong>Cue a section</strong>
                      <p>
                        With your other hand, point one index finger into a
                        camera quarter for 0.4 seconds. Left to right follows
                        the selected stage layout. Cue unmutes that section; its
                        notes still follow the score.
                      </p>
                    </div>
                  </li>
                </ol>
                <p className="helper-note">
                  Keep your hands fully visible and use good front lighting.
                  Tracking loss pauses playback after 1.8 seconds; resume with a
                  new preparation and downbeat.
                </p>
              </>
            ) : (
              <div className="settings-content">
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
                  Stage arrangement
                  <select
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
                  Four-section learning layouts. Section cue zones update with
                  the displayed order.
                </p>
                <label>
                  Movement sensitivity <span>{sensitivity.toFixed(2)}×</span>
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.05"
                    value={sensitivity}
                    onChange={(event) =>
                      setSensitivity(Number(event.target.value))
                    }
                  />
                </label>
                <p>
                  Model inference runs in a worker. Frames and hand landmarks
                  never leave your device. This prototype uses synthesized sound
                  and procedural graphics; authored Blender musicians come
                  later.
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
