import { HandLandmarker } from "@mediapipe/tasks-vision";
let detector: HandLandmarker | undefined;
self.onmessage = async (event: MessageEvent) => {
  const message = event.data;
  if (message.type === "init") {
    try {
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
      self.postMessage({ type: "ready", delegate });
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
      if (!detector) return;
      const before = performance.now();
      const result = detector.detectForVideo(bitmap, message.time);
      self.postMessage({
        type: "result",
        time: message.time,
        landmarks: result.landmarks,
        handedness: result.handedness,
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
