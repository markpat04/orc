/*
Copyright 2019 Google LLC

Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
*/

// Modified 2026 ORC: MediaPipe wrist adapter, normalized coordinates, monotonic
// timestamps instead of timers, guarded rolling samples, session-local state,
// explicit calibration and a 180 BPM transport cap (upstream maximum: 200).
// Derived from pose-controller.js and config.js at googlecreativelab/semi-conductor
// commit c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36.
import type {
  ConductorSnapshot,
  GestureEvent,
  HandFrame,
  Point,
} from "../../conductor";
import {
  arrayWithLargestVariation,
  constrain,
  getAverageDifference,
  getBeatLengthFromTempo,
  getDistance,
  getDistanceFromOrigin,
  getMidpoint,
  NumberSmoother,
  PositionSmoother,
} from "./math";

export type HandZone = "left" | "center" | "right";
export type SemiConductorSnapshot = ConductorSnapshot & {
  zone: HandZone | null;
  calibrated: boolean;
};

/** Upstream speed proxy, not a beat detector: radial travel / assumed beat distance. */
export function getBpmFromDistances(
  distances: readonly number[],
  interval: number,
  armspan: number,
): number {
  if (
    !Number.isFinite(interval) ||
    interval <= 0 ||
    !Number.isFinite(armspan) ||
    armspan <= 0
  )
    return 0;
  const avg = getAverageDifference(distances);
  const pxPerMs = avg / interval;
  const pxPerMinute = pxPerMs * 1000 * 60;
  const beatDistance = armspan * 0.4;
  return pxPerMinute / beatDistance;
}

export function getHandZone(left: Point, right: Point): HandZone {
  const midpoint = constrain(1 - getMidpoint(left, right), { min: 0, max: 1 });
  // Upstream uses strict bounds; ORC defines boundary points rather than returning undefined.
  if (midpoint < 260 / 600) return "left";
  if (midpoint > 340 / 600) return "right";
  return "center";
}

export function getNormalisedHeight(left: Point, right: Point): number {
  const highestY = Math.min(left.y, right.y);
  return constrain(1 - highestY, { min: 0, max: 1 });
}

const validWrist = (hand?: Point[]): hand is Point[] =>
  !!hand?.length &&
  Number.isFinite(hand[0].x) &&
  Number.isFinite(hand[0].y) &&
  hand[0].x >= 0 &&
  hand[0].x <= 1 &&
  hand[0].y >= 0 &&
  hand[0].y <= 1;

/** A modern port of Semi-Conductor's interaction vocabulary, not conducting pedagogy. */
export class SemiConductorController {
  private armspan?: number;
  private leftSmoother = new PositionSmoother();
  private rightSmoother = new PositionSmoother();
  private tempoSmoother = new NumberSmoother();
  private samples: { time: number; left: number; right: number }[] = [];
  private previousTime?: number;
  private lastTempoTime?: number;
  private movementReference?: { left: Point; right: Point; end: number };
  private playing = false;
  private bpm = 90;
  private tempoReady = false;

  reset() {
    this.armspan = undefined;
    this.clearContinuity();
    this.bpm = 90;
  }

  /** Discard movement history without requiring a fresh arm-span calibration. */
  resetMotion() {
    this.clearContinuity();
  }

  calibrate(armspan: number) {
    this.clearContinuity();
    this.bpm = 90;
    this.armspan =
      Number.isFinite(armspan) && armspan >= 0.1 && armspan <= 1
        ? armspan
        : undefined;
  }

  private clearContinuity() {
    this.leftSmoother.reset();
    this.rightSmoother.reset();
    this.tempoSmoother.reset();
    this.samples = [];
    this.previousTime = undefined;
    this.lastTempoTime = undefined;
    this.movementReference = undefined;
    this.playing = false;
    this.tempoReady = false;
  }

  process(frame: HandFrame): SemiConductorSnapshot {
    const events: GestureEvent[] = [];
    const snapshot = (
      tracking: boolean,
      label: string,
      zone: HandZone | null = null,
      dynamics = 0.65,
    ): SemiConductorSnapshot => ({
      bpm: this.bpm,
      tempoReady: this.tempoReady,
      dynamics,
      confidence: tracking ? 0.9 : 0,
      label,
      tracking,
      events,
      zone,
      calibrated: this.armspan !== undefined,
    });
    if (
      !Number.isFinite(frame.time) ||
      !validWrist(frame.left) ||
      !validWrist(frame.right)
    ) {
      this.clearContinuity();
      return snapshot(false, "Keep both hands visible");
    }
    if (this.previousTime !== undefined && frame.time <= this.previousTime)
      return snapshot(true, "Waiting for a new camera frame");
    if (
      this.previousTime !== undefined &&
      frame.time - this.previousTime > 1800
    )
      this.clearContinuity();
    this.previousTime = frame.time;
    if (this.armspan === undefined)
      return snapshot(true, "Calibrate your arm span before conducting");

    const left = this.leftSmoother.smooth(frame.left[0]);
    const right = this.rightSmoother.smooth(frame.right[0]);
    const zone = getHandZone(left, right);
    const dynamics = getNormalisedHeight(left, right);
    let label = this.playing
      ? "Movement controls the orchestra"
      : "Move your hands to begin";
    const lastSample = this.samples.at(-1);
    if (!lastSample || frame.time - lastSample.time >= 50) {
      this.samples.push({
        time: frame.time,
        // PoseNet upstream ran flipHorizontal:true; normalize the modern raw frame
        // into that same mirrored plane before measuring distance from its origin.
        left: getDistanceFromOrigin({ x: 1 - left.x, y: left.y }),
        right: getDistanceFromOrigin({ x: 1 - right.x, y: right.y }),
      });
      this.samples = this.samples.slice(-5);
      // Original async measurements completed every 5 × 50 ms; retain that update cadence.
      if (
        this.samples.length === 5 &&
        (this.lastTempoTime === undefined ||
          frame.time - this.lastTempoTime >= 250)
      ) {
        const distances = arrayWithLargestVariation([
          this.samples.map((sample) => sample.left),
          this.samples.map((sample) => sample.right),
        ]);
        const interval = (this.samples[4].time - this.samples[0].time) / 4;
        const speed = getBpmFromDistances(distances, interval, this.armspan);
        this.bpm = constrain(this.tempoSmoother.smooth(speed, 0.8), {
          min: 40,
          max: 180,
        });
        this.tempoReady = true;
        this.lastTempoTime = frame.time;
      }
    }

    if (!this.movementReference) {
      this.movementReference = {
        left,
        right,
        end: frame.time + getBeatLengthFromTempo(this.bpm) * 0.4,
      };
    } else if (frame.time >= this.movementReference.end) {
      const max = this.armspan * 0.08;
      const diff1 = getDistance(this.movementReference.left, left);
      const diff2 = getDistance(this.movementReference.right, right);
      const moving = !(diff1 < max && diff2 < max);
      if (moving && !this.playing) {
        events.push({ type: "start", time: frame.time });
        this.playing = true;
        label = "Movement started the orchestra";
      } else if (!moving && this.playing) {
        events.push({ type: "stop", time: frame.time });
        this.playing = false;
        label = "Still hands paused the orchestra";
      }
      this.movementReference = {
        left,
        right,
        end: frame.time + getBeatLengthFromTempo(this.bpm) * 0.4,
      };
    }
    return snapshot(true, label, zone, dynamics);
  }
}
