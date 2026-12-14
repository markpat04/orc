import type { HandFrame, Point } from "./conductor";
import type { BodyPoint } from "./body-wrists";
export interface VisionResult {
  lockStatus?: "waiting" | "locked" | "multiple" | "restart" | "unavailable";
  imageAspectRatio?: number;
  frame: HandFrame;
  hands: Point[][];
  inferenceMs: number;
  bodyWrists?: { left?: Point; right?: Point };
  bodyLandmarks?: BodyPoint[];
  bodyLandmarksTime?: number;
}

export class CameraTracker {
  constructor(private heavy = false) {}
  private stream?: MediaStream;
  private worker?: Worker;
  private video?: HTMLVideoElement;
  private raf = 0;
  private generation = 0;
  private cancelStart?: () => void;
  private initTimer?: number;
  private frameTimer?: number;
  private busy = false;
  private lastFrame = -1;

  async start(
    video: HTMLVideoElement,
    onResult: (result: VisionResult) => void,
    onStatus: (message: string) => void,
    onError?: (error: Error) => void,
  ): Promise<void> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error(
        "Camera access needs HTTPS or localhost and a supported browser.",
      );
    const generation = this.generation;
    const active = () => generation === this.generation;
    const cancelled = new Promise<null>((resolve) => {
      this.cancelStart = () => resolve(null);
    });
    this.video = video;
    let ready = false;
    let rejectInitialization: ((error: Error) => void) | undefined;
    const fail = (error: Error) => {
      if (!active()) return;
      rejectInitialization?.(error);
      this.stop();
      onStatus(error.message);
      if (ready) onError?.(error);
    };
    try {
      const requested = navigator.mediaDevices
        .getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        })
        .then((stream) => {
          if (!active()) {
            stream.getTracks().forEach((track) => track.stop());
            return null;
          }
          return stream;
        });
      const stream = await Promise.race([requested, cancelled]);
      if (!stream || !active()) return;
      this.stream = stream;
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error("The selected camera has no video track.");
      track.onended = () =>
        fail(new Error("Camera disconnected. Reconnect and enable it again."));
      video.srcObject = stream;
      const played = await Promise.race([
        video.play().then(() => true),
        cancelled,
      ]);
      if (!played || !active()) return;
      onStatus("Loading hand tracking…");
      const worker = new Worker(
        new URL("./vision.worker.ts", import.meta.url),
        { type: "module" },
      );
      this.worker = worker;
      const initialized = new Promise<boolean>((resolve, reject) => {
        rejectInitialization = reject;
        this.initTimer = window.setTimeout(
          () =>
            fail(
              new Error(
                "Tracking took too long to load. Run npm run assets and retry.",
              ),
            ),
          45000,
        );
        worker.onerror = () =>
          fail(new Error("Hand tracking worker failed. Reload and retry."));
        worker.onmessageerror = () =>
          fail(
            new Error(
              "Hand tracking returned an unreadable message. Reload and retry.",
            ),
          );
        worker.onmessage = (event) => {
          if (!active()) return;
          const data = event.data;
          if (data.type === "ready") {
            clearTimeout(this.initTimer);
            this.initTimer = undefined;
            ready = true;
            rejectInitialization = undefined;
            onStatus(`Camera ready · ${data.delegate}`);
            resolve(true);
          } else if (data.type === "error") {
            fail(new Error(`Tracking error: ${String(data.message)}`));
          } else if (data.type === "result") {
            clearTimeout(this.frameTimer);
            this.frameTimer = undefined;
            this.busy = false;
            const frame: HandFrame = { time: data.time };
            (data.landmarks as Point[][]).forEach((hand, index) => {
              const label = data.handedness[index]?.[0]?.categoryName;
              // Tasks Vision labels refer to the subject's hands for unmirrored input.
              // CSS mirroring of the preview does not alter inference pixels.
              if (label === "Left") frame.left = hand;
              if (label === "Right") frame.right = hand;
            });
            onResult({
              lockStatus: data.lockStatus,
              imageAspectRatio:
                video.videoWidth > 0 && video.videoHeight > 0
                  ? video.videoWidth / video.videoHeight
                  : 4 / 3,
              frame,
              hands: data.landmarks,
              inferenceMs: data.inferenceMs,
              bodyWrists: data.bodyWrists,
              bodyLandmarks: data.bodyLandmarks,
              bodyLandmarksTime: data.bodyLandmarksTime,
            });
          }
        };
        worker.postMessage({
          type: "init",
          heavy: this.heavy,
          base: new URL(import.meta.env.BASE_URL, location.href).href,
        });
      });
      const initializedResult = await Promise.race([initialized, cancelled]);
      if (!initializedResult || !active()) return;
      this.cancelStart = undefined;
      const tick = () => {
        if (!active()) return;
        this.raf = requestAnimationFrame(tick);
        if (
          this.busy ||
          video.readyState < 2 ||
          video.currentTime === this.lastFrame
        )
          return;
        this.lastFrame = video.currentTime;
        this.busy = true;
        const time = performance.now();
        this.frameTimer = window.setTimeout(
          () =>
            fail(
              new Error(
                "Hand tracking stopped responding. Reconnect the camera.",
              ),
            ),
          5000,
        );
        void createImageBitmap(video)
          .then((bitmap) => {
            if (!active()) {
              bitmap.close();
              return;
            }
            try {
              worker.postMessage({ type: "frame", bitmap, time }, [bitmap]);
            } catch {
              bitmap.close();
              fail(
                new Error("Could not send the camera frame to hand tracking."),
              );
            }
          })
          .catch(() =>
            fail(
              new Error(
                "Could not read the camera frame. Reconnect the camera.",
              ),
            ),
          );
      };
      tick();
    } catch (error) {
      if (active()) this.stop();
      throw error;
    }
  }

  stop(video?: HTMLVideoElement): void {
    this.generation++;
    this.cancelStart?.();
    this.cancelStart = undefined;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.initTimer);
    clearTimeout(this.frameTimer);
    this.initTimer = undefined;
    this.frameTimer = undefined;
    this.stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    this.stream = undefined;
    this.worker?.terminate();
    this.worker = undefined;
    this.busy = false;
    this.lastFrame = -1;
    if (this.video) this.video.srcObject = null;
    if (video && video !== this.video) video.srcObject = null;
    this.video = undefined;
  }
}
