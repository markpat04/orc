import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CameraTracker } from "./camera";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    FakeWorker.instances.push(this);
  }
  emit(data: unknown) {
    this.onmessage?.({ data });
  }
}

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

function setup() {
  const track = { stop: vi.fn(), onended: null as (() => void) | null };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const request = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: request } });
  const video = {
    srcObject: null,
    play: vi.fn().mockResolvedValue(undefined),
    readyState: 2,
    currentTime: 0,
  } as unknown as HTMLVideoElement;
  return {
    track,
    stream,
    request,
    video,
    tracker: new CameraTracker(),
    result: vi.fn(),
    status: vi.fn(),
    error: vi.fn(),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("window", { setTimeout: globalThis.setTimeout });
  vi.stubGlobal("location", { href: "http://localhost:5173/" });
  vi.stubGlobal("requestAnimationFrame", vi.fn().mockReturnValue(1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ close: vi.fn() }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("camera resource ownership", () => {
  it("settles a stopped permission request promptly and closes a late stream", async () => {
    const app = setup();
    const pending = deferred<typeof app.stream>();
    app.request.mockReturnValue(pending.promise);
    const started = app.tracker.start(
      app.video,
      app.result,
      app.status,
      app.error,
    );
    app.tracker.stop();
    await started;
    pending.resolve(app.stream);
    await flush();
    expect(app.track.stop).toHaveBeenCalledTimes(1);
    expect(app.video.srcObject).toBeNull();
    expect(FakeWorker.instances).toHaveLength(0);
  });

  it("does not let an old permission request replace a restarted camera", async () => {
    const app = setup();
    const old = deferred<typeof app.stream>();
    app.request.mockReturnValueOnce(old.promise);
    const first = app.tracker.start(app.video, app.result, app.status);
    const second = app.tracker.start(app.video, app.result, app.status);
    await flush();
    FakeWorker.instances[0].emit({ type: "ready", delegate: "CPU" });
    await second;
    const oldTrack = { stop: vi.fn() };
    old.resolve({
      getTracks: () => [oldTrack],
      getVideoTracks: () => [oldTrack],
    } as unknown as typeof app.stream);
    await first;
    await flush();
    expect(oldTrack.stop).toHaveBeenCalledTimes(1);
    expect(app.track.stop).not.toHaveBeenCalled();
    expect(app.video.srcObject).toBe(app.stream);
    app.tracker.stop();
  });

  it("cancels pending worker initialization without waiting for its timeout", async () => {
    const app = setup();
    const started = app.tracker.start(app.video, app.result, app.status);
    await flush();
    const worker = FakeWorker.instances[0];
    app.tracker.stop();
    await started;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(app.track.stop).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves Tasks Vision subject handedness and fails closed after worker runtime errors", async () => {
    const app = setup();
    const started = app.tracker.start(
      app.video,
      app.result,
      app.status,
      app.error,
    );
    await flush();
    const worker = FakeWorker.instances[0];
    worker.emit({ type: "ready", delegate: "CPU" });
    await started;
    await flush();
    const left = [{ x: 0.8, y: 0.4 }];
    const right = [{ x: 0.2, y: 0.4 }];
    const bodyLandmarks = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.5,
      visibility: 0.9,
    }));
    worker.emit({
      type: "result",
      time: 123,
      landmarks: [left, right],
      handedness: [[{ categoryName: "Left" }], [{ categoryName: "Right" }]],
      inferenceMs: 10,
      bodyLandmarks,
      bodyLandmarksTime: 120,
      bodyWrists: { left: { x: 0.8, y: 0.4 }, right: { x: 0.2, y: 0.4 } },
    });
    expect(app.result.mock.calls[0][0].frame).toEqual({
      time: 123,
      left,
      right,
    });
    expect(app.result.mock.calls[0][0].bodyLandmarks).toEqual(bodyLandmarks);
    expect(app.result.mock.calls[0][0].bodyLandmarksTime).toBe(120);
    expect(app.result.mock.calls[0][0].hands).toEqual([left, right]);
    worker.onerror?.();
    expect(app.track.stop).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(app.error).toHaveBeenCalledTimes(1);
    expect(app.video.srcObject).toBeNull();
    worker.emit({
      type: "result",
      time: 124,
      landmarks: [],
      handedness: [],
      inferenceMs: 1,
    });
    expect(app.result).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cleans up resources and rejects when model initialization times out", async () => {
    const app = setup();
    const started = app.tracker.start(
      app.video,
      app.result,
      app.status,
      app.error,
    );
    const rejected = expect(started).rejects.toThrow("Tracking took too long");
    await flush();
    vi.advanceTimersByTime(45000);
    await rejected;
    expect(app.track.stop).toHaveBeenCalledTimes(1);
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledTimes(1);
    expect(app.error).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
