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

// Modified 2026 ORC: typed, finite-input guards, instance-local smoothing.
// Derived from helpers.js and smoothing.js at googlecreativelab/semi-conductor
// commit c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36.
import type { Point } from "../../conductor";

export function constrain(
  value: number,
  constraints: { min: number; max: number },
): number {
  return Math.max(
    Math.min(Number.isFinite(value) ? value : constraints.min, constraints.max),
    constraints.min,
  );
}

export function getDistance(a: Point, b: Point): number {
  const distX = a.x - b.x;
  const distY = a.y - b.y;
  return Math.sqrt(distX ** 2 + distY ** 2);
}

export function getMidpoint(a: Point, b: Point): number {
  return (a.x + b.x) / 2;
}

export function getAverageDifference(items: readonly number[]): number {
  if (items.length < 2 || items.some((item) => !Number.isFinite(item)))
    return 0;
  let total = 0;
  for (let i = 0; i < items.length - 1; i++)
    total += Math.abs(items[i] - items[i + 1]);
  return total / (items.length - 1);
}

export function getDistanceFromOrigin(position: Point): number {
  return getDistance({ x: 0, y: 0 }, position);
}

export function getBeatLengthFromTempo(tempo: number): number {
  return Number.isFinite(tempo) && tempo > 0 ? (60 / tempo) * 1000 : 1500;
}

export function arrayWithLargestVariation(
  arrays: readonly (readonly number[])[],
): readonly number[] {
  if (!arrays.length) return [];
  const variations = arrays.map((array) =>
    array.length && array.every(Number.isFinite)
      ? Math.max(...array) - Math.min(...array)
      : 0,
  );
  const arrayIndex = variations.indexOf(Math.max(...variations));
  return arrays[arrayIndex];
}

export class NumberSmoother {
  private previous?: number;
  reset() {
    this.previous = undefined;
  }
  smooth(num: number, smoothing: number): number {
    if (!Number.isFinite(num)) return this.previous ?? 0;
    if (this.previous === undefined) {
      this.previous = num;
      return num;
    }
    const finalNum = (this.previous - num) * smoothing + num;
    this.previous = finalNum;
    return finalNum;
  }
}

export class PositionSmoother {
  private previous?: Point;
  reset() {
    this.previous = undefined;
  }
  smooth(position: Point, smoothing = 0.67): Point {
    if (!this.previous) {
      this.previous = { ...position };
      return { ...position };
    }
    const result = {
      x: (this.previous.x - position.x) * smoothing + position.x,
      y: (this.previous.y - position.y) * smoothing + position.y,
    };
    this.previous = result;
    return { ...result };
  }
}
