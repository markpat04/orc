import { OrchestraAudio } from "./audio";
import type { Articulation } from "./audio";
import type { Piece, ScoreNote, SectionId } from "./score";
import { sectionRecord } from "./instruments";

function validatePiece(piece: Piece): void {
  if (
    !Number.isFinite(piece.totalBeats) ||
    piece.totalBeats <= 0 ||
    !Number.isFinite(piece.beatsPerBar) ||
    piece.beatsPerBar <= 0 ||
    !Number.isFinite(piece.bpm) ||
    piece.bpm <= 0
  ) {
    throw new RangeError(
      "A study needs a positive finite length, meter and tempo.",
    );
  }
}
export interface TransportState {
  playing: boolean;
  beat: number;
  bpm: number;
  dynamics: number;
  loops: number;
  held?: boolean;
}
export class Transport {
  private timer?: number;
  private anchorTime = 0;
  private anchorBeat = 0;
  private schedule: ScoreNote[] = [];
  private nextEventIndex = 0;
  private nextCycle = 0;
  private absoluteBeat = 0;
  private rangeStart = 0;
  private rangeEnd: number;
  private loop = true;
  private heldBpm = 0;
  private articulations: Record<SectionId, Articulation> =
    sectionRecord<Articulation>("neutral");
  readonly state: TransportState;
  sections: Record<SectionId, boolean> = sectionRecord(true);
  constructor(
    private audio: OrchestraAudio,
    public piece: Piece,
    private notify: (state: TransportState) => void,
  ) {
    validatePiece(piece);
    this.rangeEnd = piece.totalBeats;
    this.state = {
      playing: false,
      beat: 0,
      bpm: piece.bpm,
      dynamics: 0.65,
      loops: 0,
    };
    this.rebuildSchedule();
  }
  setPiece(piece: Piece) {
    validatePiece(piece);
    this.stop();
    this.piece = piece;
    this.rangeStart = 0;
    this.rangeEnd = piece.totalBeats;
    this.state.beat = 0;
    this.state.bpm = piece.bpm;
    this.rebuildSchedule();
    this.notify({ ...this.state });
  }
  setLoop(loop: boolean) {
    this.loop = loop;
  }
  setRange(start: number, end: number) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    this.stop();
    this.rangeStart = Math.max(
      0,
      Math.min(
        start,
        Math.max(0, this.piece.totalBeats - this.piece.beatsPerBar),
      ),
    );
    this.rangeEnd = Math.min(
      this.piece.totalBeats,
      Math.max(this.rangeStart + this.piece.beatsPerBar, end),
    );
    this.state.beat = this.rangeStart;
    this.rebuildSchedule();
    this.notify({ ...this.state });
  }
  setTempo(value: number) {
    if (!Number.isFinite(value)) return;
    const bpm = Math.max(40, Math.min(180, value));
    if (this.state.playing) {
      this.anchorBeat = Math.max(0, this.getAbsoluteBeat());
      this.anchorTime = Math.max(this.anchorTime, this.audio.currentTime);
      if (bpm !== this.state.bpm) this.audio.retimeActive(this.state.bpm / bpm);
    }
    this.state.bpm = bpm;
    this.notify({ ...this.state });
  }
  setDynamics(value: number) {
    if (Number.isFinite(value)) {
      this.state.dynamics = Math.max(0.1, Math.min(1, value));
      this.notify({ ...this.state });
    }
  }
  setArticulation(section: SectionId, value: Articulation) {
    if (value === "legato" || value === "staccato" || value === "neutral")
      this.articulations[section] = value;
  }
  hold() {
    if (!this.state.playing || this.audio.currentTime < this.anchorTime) return;
    this.absoluteBeat = Math.max(0, this.getAbsoluteBeat());
    this.state.beat =
      this.rangeStart + (this.absoluteBeat % (this.rangeEnd - this.rangeStart));
    this.state.loops = Math.floor(
      this.absoluteBeat / (this.rangeEnd - this.rangeStart),
    );
    this.state.playing = false;
    this.state.held = true;
    this.heldBpm = this.state.bpm;
    clearInterval(this.timer);
    this.timer = undefined;
    this.audio.hold();
    this.notify({ ...this.state });
  }
  resume() {
    if (!this.state.held) {
      this.start();
      return;
    }
    this.state.held = false;
    this.state.playing = true;
    this.anchorBeat = this.absoluteBeat;
    this.anchorTime = this.audio.currentTime;
    this.resetCursor(this.absoluteBeat, false);
    this.audio.resumeHeld(this.heldBpm / this.state.bpm);
    this.timer = window.setInterval(() => this.tick(), 20);
    this.tick();
  }
  /** Pull phase gently toward the nearest quarter-note beat without replaying scheduled notes. */
  syncBeat(ageSeconds = 0) {
    if (
      !Number.isFinite(ageSeconds) ||
      !this.state.playing ||
      this.audio.currentTime < this.anchorTime
    )
      return;
    const absolute = Math.max(0, this.getAbsoluteBeat());
    const ageBeats =
      (Math.max(0, Math.min(0.2, ageSeconds)) * this.state.bpm) / 60;
    const target = Math.round(absolute - ageBeats) + ageBeats;
    const correction = Math.max(-0.12, Math.min(0.12, target - absolute));
    this.anchorBeat = Math.max(0, absolute + correction);
    this.anchorTime = this.audio.currentTime;
    // Keep the event cursor monotonic: already queued onsets must never play twice.
    this.tick();
  }
  start(delaySeconds = 0.04) {
    if (this.state.held) {
      this.resume();
      return;
    }
    if (this.state.playing) return;
    this.state.playing = true;
    const delay = Number.isFinite(delaySeconds)
      ? Math.max(0, Math.min(0.1, delaySeconds))
      : 0.04;
    this.anchorTime = this.audio.currentTime + delay;
    this.anchorBeat = this.absoluteBeat;
    this.resetCursor(this.absoluteBeat, true);
    this.timer = window.setInterval(() => this.tick(), 20);
    this.tick();
  }
  pause() {
    if (this.state.held) {
      this.state.held = false;
      this.audio.stop();
      this.notify({ ...this.state });
      return;
    }
    if (!this.state.playing) return;
    this.absoluteBeat = Math.max(0, this.getAbsoluteBeat());
    this.state.beat =
      this.rangeStart + (this.absoluteBeat % (this.rangeEnd - this.rangeStart));
    this.state.loops = Math.floor(
      this.absoluteBeat / (this.rangeEnd - this.rangeStart),
    );
    this.state.playing = false;
    clearInterval(this.timer);
    this.timer = undefined;
    this.audio.stop();
    this.notify({ ...this.state });
  }
  stop() {
    this.pause();
    this.absoluteBeat = 0;
    this.state.beat = this.rangeStart;
    this.state.loops = 0;
    this.notify({ ...this.state });
  }
  dispose() {
    this.pause();
  }
  private getAbsoluteBeat() {
    if (!this.state.playing) return this.absoluteBeat;
    return (
      this.anchorBeat +
      ((this.audio.currentTime - this.anchorTime) * this.state.bpm) / 60
    );
  }
  private rebuildSchedule() {
    this.schedule = this.piece.notes
      .filter(
        (note) =>
          Number.isFinite(note.beat) &&
          Number.isFinite(note.duration) &&
          Number.isFinite(note.midi) &&
          note.duration > 0 &&
          note.beat >= this.rangeStart - 0.000001 &&
          note.beat < this.rangeEnd - 0.000001,
      )
      .sort((a, b) => a.beat - b.beat);
  }
  private resetCursor(absolute: number, includeCurrent: boolean) {
    const length = this.rangeEnd - this.rangeStart;
    this.nextCycle = Math.floor(absolute / length);
    const local = absolute - this.nextCycle * length;
    this.nextEventIndex = this.schedule.findIndex((note) => {
      const offset = note.beat - this.rangeStart;
      return includeCurrent
        ? offset >= local - 0.000001
        : offset > local + 0.000001;
    });
    if (this.nextEventIndex < 0) {
      this.nextEventIndex = 0;
      this.nextCycle++;
    }
  }
  private nextEventBeat() {
    const note = this.schedule[this.nextEventIndex];
    return note
      ? this.nextCycle * (this.rangeEnd - this.rangeStart) +
          note.beat -
          this.rangeStart
      : Infinity;
  }
  private advanceCursor() {
    this.nextEventIndex++;
    if (this.nextEventIndex >= this.schedule.length) {
      this.nextEventIndex = 0;
      this.nextCycle++;
    }
  }
  private tick() {
    if (!this.state.playing) return;
    const absolute = Math.max(0, this.getAbsoluteBeat());
    const length = this.rangeEnd - this.rangeStart;
    if (!this.loop && absolute >= length) {
      this.stop();
      return;
    }
    this.state.beat = this.rangeStart + (absolute % length);
    this.state.loops = Math.floor(absolute / length);
    const horizon = absolute + (0.07 * this.state.bpm) / 60;
    // A backgrounded tab must not replay a backlog of expired notes in a burst.
    if (this.nextEventBeat() < absolute - (0.1 * this.state.bpm) / 60)
      this.resetCursor(absolute, true);
    while (this.nextEventBeat() <= horizon) {
      const eventBeat = this.nextEventBeat();
      if (!this.loop && eventBeat >= length - 0.000001) break;
      const note = this.schedule[this.nextEventIndex];
      const at =
        this.anchorTime + ((eventBeat - this.anchorBeat) * 60) / this.state.bpm;
      if (this.sections[note.section]) {
        const articulation = this.articulations[note.section];
        const durationFactor =
          articulation === "staccato"
            ? 0.45
            : articulation === "legato"
              ? 1.08
              : 1;
        const duration =
          (Math.min(note.duration * durationFactor, this.rangeEnd - note.beat) *
            60) /
          this.state.bpm;
        this.audio.playNote(
          note.midi,
          duration,
          note.section,
          this.state.dynamics,
          Math.max(0, at - this.audio.currentTime),
          articulation,
        );
      }
      this.advanceCursor();
    }
    this.notify({ ...this.state });
  }
}
