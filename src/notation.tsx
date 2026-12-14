import { useEffect, useRef, useState } from "react";
import type { Piece, SectionId } from "./score";

const PARTS: { id: SectionId; name: string; sign: string; line: number }[] = [
  { id: "flute", name: "Flute", sign: "G", line: 2 },
  { id: "oboe", name: "Oboe", sign: "G", line: 2 },
  { id: "clarinet", name: "Clarinet (concert pitch)", sign: "G", line: 2 },
  { id: "bassoon", name: "Bassoon", sign: "F", line: 4 },
  { id: "horn", name: "Horn (concert pitch)", sign: "G", line: 2 },
  { id: "trumpet", name: "Trumpet (concert pitch)", sign: "G", line: 2 },
  { id: "trombone", name: "Trombone", sign: "F", line: 4 },
  { id: "tuba", name: "Tuba", sign: "F", line: 4 },
  { id: "timpani", name: "Timpani", sign: "F", line: 4 },
  { id: "percussion", name: "Percussion", sign: "percussion", line: 2 },
  { id: "harp", name: "Harp", sign: "G", line: 2 },
  { id: "violin", name: "Violin", sign: "G", line: 2 },
  { id: "violin2", name: "Violin II", sign: "G", line: 2 },
  { id: "viola", name: "Viola", sign: "C", line: 3 },
  { id: "cello", name: "Cello", sign: "F", line: 4 },
  { id: "bass", name: "Double bass (concert pitch)", sign: "F", line: 4 },
];
const escapeXML = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );

function pitchXML(midi: number): string {
  const pitch = Math.round(midi);
  const steps = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"];
  const index = ((pitch % 12) + 12) % 12;
  const alter = [1, 3, 6, 8, 10].includes(index) ? "<alter>1</alter>" : "";
  return `<pitch><step>${steps[index]}</step>${alter}<octave>${Math.floor(pitch / 12) - 1}</octave></pitch>`;
}

function noteXML(
  ticks: number,
  midi?: number,
  chord = false,
  unpitched = false,
): string {
  const types: Record<number, string> = {
    1: "16th",
    2: "eighth",
    4: "quarter",
    6: "quarter",
    8: "half",
    12: "half",
    16: "whole",
  };
  const type = types[ticks];
  const dot = ticks === 6 || ticks === 12 ? "<dot/>" : "";
  return `<note>${chord && midi !== undefined ? "<chord/>" : ""}${midi === undefined ? "<rest/>" : unpitched ? "<unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>" : pitchXML(midi)}<duration>${ticks}</duration>${type ? `<type>${type}</type>${dot}` : ""}</note>`;
}

/**
 * Quantizes onsets to sixteenths and audio gates to nominal notation values.
 * Simultaneous pitches form a single-onset chord with the shortest quantized
 * duration, bounded by the next onset/bar. Audio keeps its original durations;
 * this single-voice display does not invent independent voices or cross-bar ties.
 */
export function pieceToMusicXML(piece: Piece): string {
  const divisions = 4;
  const barTicks = piece.beatsPerBar * divisions;
  const totalBars = Math.ceil(piece.totalBeats / piece.beatsPerBar);
  const nominalDurations = [0.25, 0.5, 1, 1.5, 2, 3, 4];
  const included = new Set(piece.notes.map((note) => note.section));
  const scoreParts = PARTS.filter(
    (part) =>
      included.has(part.id) || (included.size === 0 && part.id === "violin"),
  );
  const parts = scoreParts
    .map((part, partIndex) => {
      const notes = piece.notes
        .filter(
          (n) =>
            n.section === part.id &&
            Number.isFinite(n.beat) &&
            Number.isFinite(n.midi) &&
            Number.isFinite(n.duration) &&
            n.duration > 0,
        )
        .sort((a, b) => a.beat - b.beat);
      const measures = Array.from({ length: totalBars }, (_, bar) => {
        const start = bar * piece.beatsPerBar;
        const inBar = notes.filter(
          (n) => n.beat >= start && n.beat < start + piece.beatsPerBar,
        );
        const groups = new Map<number, typeof inBar>();
        for (const note of inBar) {
          const onset = Math.min(
            barTicks - 1,
            Math.max(0, Math.round((note.beat - start) * divisions)),
          );
          const group = groups.get(onset);
          if (group) group.push(note);
          else groups.set(onset, [note]);
        }
        const onsets = [...groups.keys()].sort((a, b) => a - b);
        let cursor = 0;
        let body = "";
        onsets.forEach((onset, index) => {
          const group = groups.get(onset)!;
          if (onset > cursor) body += noteXML(onset - cursor);
          const available = (onsets[index + 1] ?? barTicks) - onset;
          const nominalTicks = group.map((note) => {
            const nominal = nominalDurations.reduce((best, value) =>
              Math.abs(value - note.duration) < Math.abs(best - note.duration)
                ? value
                : best,
            );
            return Math.max(1, Math.round(nominal * divisions));
          });
          const duration = Math.min(
            available,
            ...nominalTicks,
            barTicks - onset,
          );
          if (duration > 0)
            group.forEach((note, chordIndex) => {
              body += noteXML(
                duration,
                note.midi,
                chordIndex > 0,
                part.id === "percussion",
              );
            });
          cursor = onset + duration;
        });
        if (cursor < barTicks) body += noteXML(barTicks - cursor);
        const attributes =
          bar === 0
            ? `<attributes><divisions>${divisions}</divisions><key><fifths>0</fifths></key><time><beats>${piece.beatsPerBar}</beats><beat-type>4</beat-type></time><clef><sign>${part.sign}</sign><line>${part.line}</line></clef></attributes>`
            : "";
        const tempo =
          bar === 0 && partIndex === 0
            ? `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(piece.bpm)}</per-minute></metronome></direction-type><sound tempo="${Math.round(piece.bpm)}"/></direction>`
            : "";
        return `<measure number="${bar + 1}">${attributes}${tempo}${body}</measure>`;
      }).join("");
      return `<part id="P${partIndex + 1}">${measures}</part>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${escapeXML(piece.title)}</work-title></work><identification><creator type="composer">${escapeXML(piece.composer)}</creator></identification><part-list>${scoreParts.map((part, index) => `<score-part id="P${index + 1}"><part-name>${part.name}</part-name><part-abbreviation>${part.id}</part-abbreviation></score-part>`).join("")}</part-list>${parts}</score-partwise>`;
}

type Display = import("opensheetmusicdisplay").OpenSheetMusicDisplay;

function positionCursor(
  osmd: Display,
  beat: number,
  viewport: HTMLDivElement | null,
) {
  if (!osmd.cursor) return;
  const target = Math.max(0, beat) / 4;
  const cursor = osmd.cursor;
  if (
    cursor.Iterator.EndReached ||
    cursor.Iterator.CurrentSourceTimestamp.RealValue > target
  )
    cursor.reset();
  for (
    let steps = 0;
    steps < 512 &&
    !cursor.Iterator.EndReached &&
    cursor.Iterator.CurrentSourceTimestamp.RealValue < target - 0.0001;
    steps++
  ) {
    cursor.next();
    if (
      cursor.Iterator.EndReached ||
      cursor.Iterator.CurrentSourceTimestamp.RealValue > target + 0.0001
    ) {
      cursor.previous();
      break;
    }
  }
  cursor.show();
  if (viewport) {
    const bounds = viewport.getBoundingClientRect();
    const marker = cursor.cursorElement.getBoundingClientRect();
    if (marker.right > bounds.right - 32)
      viewport.scrollLeft += marker.right - bounds.right + 64;
    else if (marker.left < bounds.left + 16)
      viewport.scrollLeft -= bounds.left - marker.left + 32;
  }
}

export function Notation({ piece, beat }: { piece: Piece; beat: number }) {
  const element = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const display = useRef<Display | null>(null);
  const latestBeat = useRef(beat);
  latestBeat.current = beat;
  const [status, setStatus] = useState("Loading sheet music…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = element.current;
    if (!host) return;
    let cancelled = false;
    let owned: Display | undefined;
    let observer: ResizeObserver | undefined;
    let resizeFrame = 0;
    setStatus("Loading sheet music…");
    setFailed(false);
    void (async () => {
      try {
        const { OpenSheetMusicDisplay } = await import("opensheetmusicdisplay");
        if (cancelled) return;
        host.replaceChildren();
        owned = new OpenSheetMusicDisplay(host, {
          backend: "svg",
          autoResize: false,
          drawTitle: false,
          drawComposer: false,
          drawPartNames: true,
          followCursor: false,
          drawingParameters: "compacttight",
          renderSingleHorizontalStaffline: true,
        });
        owned.Zoom = 0.7;
        owned.EngravingRules.PageTopMargin = 1;
        owned.EngravingRules.PageTopMarginNarrow = 1;
        owned.EngravingRules.PageBottomMargin = 1;
        owned.EngravingRules.StaffDistance = 4;
        owned.EngravingRules.BetweenStaffDistance = 3;
        await owned.load(pieceToMusicXML(piece));
        if (cancelled) return;
        owned.render();
        positionCursor(owned, latestBeat.current, viewport.current);
        display.current = owned;
        setStatus("");
        let lastWidth = host.getBoundingClientRect().width;
        observer = new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width;
          if (!width || Math.abs(width - lastWidth) < 1) return;
          lastWidth = width;
          cancelAnimationFrame(resizeFrame);
          resizeFrame = requestAnimationFrame(() => {
            if (!cancelled && owned?.IsReadyToRender()) {
              try {
                owned.render();
                positionCursor(owned, latestBeat.current, viewport.current);
              } catch {
                /* Keep the last valid rendering. */
              }
            }
          });
        });
        observer.observe(host);
      } catch {
        if (!cancelled) {
          setFailed(true);
          setStatus(
            "Sheet music could not load. Audio and conducting remain available.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      cancelAnimationFrame(resizeFrame);
      if (display.current === owned) display.current = null;
      owned?.clear();
      host.replaceChildren();
    };
  }, [piece]);

  useEffect(() => {
    const osmd = display.current;
    if (!osmd?.cursor) return;
    try {
      positionCursor(osmd, beat, viewport.current);
    } catch {
      /* Cursor errors must never interrupt audio. */
    }
  }, [beat, status]);

  return (
    <div className="notation-panel">
      {status && <p role={failed ? "alert" : "status"}>{status}</p>}
      <div
        ref={viewport}
        style={{
          maxHeight: 340,
          overflow: "auto",
          background: "#fffdf5",
          borderRadius: 12,
          color: "#181818",
        }}
        aria-label={`${piece.title}, ${new Set(piece.notes.map((note) => note.section)).size}-part musical score, concert pitch`}
        tabIndex={0}
      >
        <div ref={element} style={{ minWidth: 480, padding: "8px" }} />
      </div>
    </div>
  );
}

export default Notation;
