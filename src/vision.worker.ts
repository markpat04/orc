import { hasHardwareRenderer } from "./vision-device";
import { PodiumLock, matchedHands } from "./podium-lock";
let lock = new PodiumLock();
let status = "waiting";
import { HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  BodyInferenceCadence,
  extractBodyWrists,
  needsBodyFallback,
} from "./body-wrists";
import type { BodyPoint, BodyWrists } from "./body-wrists";

let detector: HandLandmarker | undefined;
let poseDetector: PoseLandmarker | undefined;
let poseDelegate: "GPU" | "CPU" | "unavailable" = "unavailable";
let createPoseCpu: (() => Promise<PoseLandmarker>) | undefined;
let poseFailures = 0;
const bodyCadence = new BodyInferenceCadence();
let recentBody: { points: BodyPoint[]; time: number } | undefined;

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
      lock = new PodiumLock();
      status = "waiting";
      bodyCadence.reset();
      recentBody = undefined;
      createPoseCpu = undefined;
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
      let preferred: "GPU" | "CPU" = "CPU";
      try {
        const probe = new OffscreenCanvas(1, 1).getContext("webgl2");
        const extension = probe?.getExtension("WEBGL_debug_renderer_info");
        if (
          probe &&
          extension &&
          hasHardwareRenderer(
            String(probe.getParameter(extension.UNMASKED_RENDERER_WEBGL)),
          )
        )
          preferred = "GPU";
        probe?.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
        /* The CPU delegate remains available without WebGL. */
      }
      let delegate: "GPU" | "CPU" = preferred;
      try {
        restoreFactory();
        detector = await HandLandmarker.createFromOptions(files, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: preferred },
        });
      } catch (error) {
        if (preferred === "CPU") throw error;
        delegate = "CPU";
        restoreFactory();
        detector = await HandLandmarker.createFromOptions(files, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: "CPU" },
        });
      }
      const poseOptions = {
        baseOptions: {
          modelAssetPath: `${message.base}vision/pose_landmarker_${message.heavy ? "heavy" : "full"}.task`,
        },
        runningMode: "VIDEO" as const,
        numPoses: 2,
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
          if (preferred === "CPU") {
            poseDetector = await createPoseCpu();
            poseDelegate = "CPU";
          } else {
            restoreFactory();
            poseDetector = await PoseLandmarker.createFromOptions(files, {
              ...poseOptions,
              baseOptions: { ...poseOptions.baseOptions, delegate: "GPU" },
            });
            poseDelegate = "GPU";
          }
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
      let poseWarning: string | undefined;
      const missingHand = needsBodyFallback(
        result.handedness.map((hand) => hand[0]?.categoryName),
      );
      if (
        poseDetector &&
        bodyCadence.shouldRun(message.time, missingHand, poseDelegate)
      ) {
        const bodyStarted = performance.now();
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
          status = lock.observe(body.landmarks, message.time);
          const points = status === "locked" ? body.landmarks[0] : undefined;
          if (
            points?.length === 33 &&
            points.every(
              (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
            )
          ) {
            recentBody = { points, time: message.time };
            bodyWrists = extractBodyWrists(points);
          } else recentBody = undefined;
          poseFailures = 0;
        } catch (error) {
          recentBody = undefined;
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
        } finally {
          bodyCadence.record(message.time, performance.now() - bodyStarted);
        }
      }
      // Cached skeletons remain actual model observations, with their own source timestamp.
      // Wrist fallback is only forwarded for the current image, never from this cache.
      const visibleBody =
        recentBody &&
        message.time >= recentBody.time &&
        message.time - recentBody.time <= 220
          ? recentBody
          : undefined;
      const matched = visibleBody
        ? matchedHands(
            result.landmarks,
            visibleBody.points,
            message.time - visibleBody.time,
          )
        : [];
      self.postMessage({
        type: "result",
        time: message.time,
        lockStatus: !poseDetector
          ? "unavailable"
          : visibleBody
            ? "locked"
            : status === "locked"
              ? "waiting"
              : status,
        landmarks: result.landmarks.filter((hand) => matched.includes(hand)),
        handedness: result.handedness.filter((_, i) =>
          matched.includes(result.landmarks[i]),
        ),
        bodyWrists,
        bodyLandmarks: visibleBody?.points,
        bodyLandmarksTime: visibleBody?.time,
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
