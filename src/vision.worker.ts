import { HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { extractBodyWrists, needsBodyFallback } from "./body-wrists";
import type { BodyPoint, BodyWrists } from "./body-wrists";

let detector: HandLandmarker | undefined;
let poseDetector: PoseLandmarker | undefined;
let poseDelegate: "GPU" | "CPU" | "unavailable" = "unavailable";
let createPoseCpu: (() => Promise<PoseLandmarker>) | undefined;
let poseFailures = 0;

self.onmessage = async (event: MessageEvent) => {
  const message = event.data;
  if (message.type === "init") {
    try {
      detector?.close();
      poseDetector?.close();
      detector = undefined;
      poseDetector = undefined;
      poseDelegate = "unavailable";
      poseFailures = 0;
      const loaderPath = `${message.base}vision/wasm/vision_wasm_module_internal.js`;
      const runtime = await import(/* @vite-ignore */ loaderPath);
      const files = {
        wasmLoaderPath: loaderPath,
        wasmBinaryPath: `${message.base}vision/wasm/vision_wasm_module_internal.wasm`,
      };
      const restoreFactory = () => {
        (globalThis as unknown as { ModuleFactory: unknown }).ModuleFactory =
          runtime.default;
      };
      const options = {
        baseOptions: {
          modelAssetPath: `${message.base}vision/hand_landmarker.task`,
        },
        runningMode: "VIDEO" as const,
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      };
      let delegate = "GPU";
      try {
        restoreFactory();
        detector = await HandLandmarker.createFromOptions(files, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: "GPU" },
        });
      } catch {
        delegate = "CPU";
        restoreFactory();
        detector = await HandLandmarker.createFromOptions(files, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: "CPU" },
        });
      }
      const poseOptions = {
        baseOptions: {
          modelAssetPath: `${message.base}vision/pose_landmarker_lite.task`,
        },
        runningMode: "VIDEO" as const,
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputSegmentationMasks: false,
      };
      createPoseCpu = async () => {
        restoreFactory();
        return PoseLandmarker.createFromOptions(files, {
          ...poseOptions,
          baseOptions: { ...poseOptions.baseOptions, delegate: "CPU" },
        });
      };
      let poseWarning: string | undefined;
      try {
        try {
          restoreFactory();
          poseDetector = await PoseLandmarker.createFromOptions(files, {
            ...poseOptions,
            baseOptions: { ...poseOptions.baseOptions, delegate: "GPU" },
          });
          poseDelegate = "GPU";
        } catch {
          poseDetector = await createPoseCpu();
          poseDelegate = "CPU";
        }
      } catch (error) {
        poseWarning =
          error instanceof Error
            ? error.message
            : "Optional body tracking could not initialize.";
      }
      self.postMessage({
        type: "ready",
        delegate,
        poseDelegate,
        poseAvailable: !!poseDetector,
        poseWarning,
      });
    } catch (error) {
      self.postMessage({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Vision could not initialize.",
      });
    }
  }
  if (message.type === "frame") {
    const bitmap: ImageBitmap = message.bitmap;
    try {
      if (!detector) throw new Error("Hand tracking has not initialized.");
      const before = performance.now();
      const result = detector.detectForVideo(bitmap, message.time);
      let bodyWrists: BodyWrists = {};
      let bodyLandmarks: BodyPoint[] | undefined;
      let poseWarning: string | undefined;
      if (
        poseDetector &&
        needsBodyFallback(
          result.handedness.map((hand) => hand[0]?.categoryName),
        )
      ) {
        try {
          let body;
          try {
            body = poseDetector.detectForVideo(bitmap, message.time);
          } catch (error) {
            if (poseDelegate !== "GPU" || !createPoseCpu) throw error;
            try {
              poseDetector.close();
            } catch {
              /* A failed GPU graph may already be unusable. */
            }
            poseDetector = undefined;
            poseDelegate = "unavailable";
            poseDetector = await createPoseCpu();
            poseDelegate = "CPU";
            body = poseDetector.detectForVideo(bitmap, message.time);
          }
          const points = body.landmarks[0];
          if (
            points?.length === 33 &&
            points.every(
              (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
            )
          ) {
            bodyLandmarks = points;
            bodyWrists = extractBodyWrists(points);
          }
          poseFailures = 0;
        } catch (error) {
          poseFailures++;
          poseWarning =
            error instanceof Error
              ? error.message
              : "Optional body tracking failed.";
          if (poseFailures >= 3) {
            try {
              poseDetector?.close();
            } catch {
              /* Continue with hand tracking. */
            }
            poseDetector = undefined;
            poseDelegate = "unavailable";
          }
        }
      }
      self.postMessage({
        type: "result",
        time: message.time,
        landmarks: result.landmarks,
        handedness: result.handedness,
        bodyWrists,
        bodyLandmarks,
        poseDelegate,
        poseWarning,
        inferenceMs: performance.now() - before,
      });
    } catch (error) {
      self.postMessage({
        type: "error",
        message: error instanceof Error ? error.message : "Tracking failed.",
      });
    } finally {
      bitmap.close();
    }
  }
};
