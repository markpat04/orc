import { OrchestraAudio } from "./audio";
import type { Piece, SectionId } from "./score";
export interface TransportState {
  playing: boolean;
  beat: number;
  bpm: number;
  dynamics: number;
  loops: number;
}
export class Transport {
  private timer?: number;
  private anchorTime = 0;
  private anchorBeat = 0;
  private nextStep = 0;
  private absoluteBeat = 0;
  private rangeStart = 0;
  private rangeEnd: number;
  private loop = true;
  readonly state: TransportState;
  sections: Record<SectionId, boolean> = {
    violin: true,
    viola: true,
    cello: true,
    bass: true,
  };
  constructor(
    private audio: OrchestraAudio,
    public piece: Piece,
    private notify: (state: TransportState) => void,
  ) {
    this.rangeEnd = piece.totalBeats;
    this.state = {
      playing: false,
      beat: 0,
      bpm: piece.bpm,
      dynamics: 0.65,
      loops: 0,
    };
  }
  setPiece(piece: Piece) {
    this.stop();
    this.piece = piece;
    this.rangeStart = 0;
    this.rangeEnd = piece.totalBeats;
    this.state.beat = 0;
    this.state.bpm = piece.bpm;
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
      Math.min(start, Math.max(0, this.piece.totalBeats - 4)),
    );
    this.rangeEnd = Math.min(
      this.piece.totalBeats,
      Math.max(this.rangeStart + 4, end),
    );
    this.state.beat = this.rangeStart;
    this.notify({ ...this.state });
  }
  setTempo(value: number) {
    if (!Number.isFinite(value)) return;
    if (this.state.playing) {
      this.anchorBeat = Math.max(0, this.getAbsoluteBeat());
      this.anchorTime = Math.max(this.anchorTime, this.audio.currentTime);
    }
    this.state.bpm = Math.max(40, Math.min(180, value));
    this.notify({ ...this.state });
  }
  setDynamics(value: number) {
    if (Number.isFinite(value)) {
      this.state.dynamics = Math.max(0.1, Math.min(1, value));
      this.notify({ ...this.state });
    }
  }
  /** Pull phase gently toward the nearest quarter-note beat without replaying scheduled notes. */
  syncBeat() {
    if (!this.state.playing || this.audio.currentTime < this.anchorTime) return;
    const absolute = Math.max(0, this.getAbsoluteBeat());
    const correction = Math.max(
      -0.12,
      Math.min(0.12, Math.round(absolute) - absolute),
    );
    this.anchorBeat = Math.max(0, absolute + correction);
    this.anchorTime = this.audio.currentTime;
    // Keep nextStep monotonic: already queued onsets must never play twice.
    this.tick();
  }
  start() {
    if (this.state.playing) return;
    this.state.playing = true;
    this.anchorTime = this.audio.currentTime + 0.04;
    this.anchorBeat = this.absoluteBeat;
    this.nextStep = Math.ceil(this.absoluteBeat * 2 - 0.0001) / 2;
    this.timer = window.setInterval(() => this.tick(), 20);
    this.tick();
  }
  pause() {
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
    return (
      this.anchorBeat +
      ((this.audio.currentTime - this.anchorTime) * this.state.bpm) / 60
    );
  }
  private tick() {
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
    if (this.nextStep < absolute - (0.1 * this.state.bpm) / 60)
      this.nextStep = Math.ceil(absolute * 2) / 2;
    while (this.nextStep <= horizon) {
      if (!this.loop && this.nextStep >= length) break;
      const beat = this.rangeStart + (this.nextStep % length);
      const at =
        this.anchorTime +
        ((this.nextStep - this.anchorBeat) * 60) / this.state.bpm;
      for (const note of this.piece.notes) {
        if (Math.abs(note.beat - beat) < 0.001 && this.sections[note.section]) {
          const duration =
            (Math.min(note.duration, this.rangeEnd - note.beat) * 60) /
            this.state.bpm;
          this.audio.playNote(
            note.midi,
            duration,
            note.section,
            this.state.dynamics,
            Math.max(0, at - this.audio.currentTime),
          );
        }
      }
      this.nextStep += 0.5;
    }
    this.notify({ ...this.state });
  }
}
