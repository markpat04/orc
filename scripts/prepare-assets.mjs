import { mkdir, cp, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
await mkdir("public/vision", { recursive: true });
await cp("node_modules/@mediapipe/tasks-vision/wasm", "public/vision/wasm", {
  recursive: true,
});
const modelUrl =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const response = await fetch(modelUrl);
if (!response.ok) throw new Error(`Model download failed: ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
const expectedHash =
  "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";
if (createHash("sha256").update(bytes).digest("hex") !== expectedHash)
  throw new Error(
    "Hand model checksum changed; review upstream provenance before updating.",
  );
await writeFile("public/vision/hand_landmarker.task", bytes);
const poseModelUrl =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const poseResponse = await fetch(poseModelUrl);
if (!poseResponse.ok)
  throw new Error(`Pose model download failed: ${poseResponse.status}`);
const poseBytes = Buffer.from(await poseResponse.arrayBuffer());
const poseHash =
  "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a";
if (createHash("sha256").update(poseBytes).digest("hex") !== poseHash)
  throw new Error(
    "Pose model checksum changed; review upstream provenance before updating.",
  );
await writeFile("public/vision/pose_landmarker_lite.task", poseBytes);
const fullPoseModelUrl =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
const fullPoseHash =
  "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1";
const fullResponse = await fetch(fullPoseModelUrl);
if (!fullResponse.ok)
  throw new Error(`Full pose model download failed: ${fullResponse.status}`);
const fullBytes = Buffer.from(await fullResponse.arrayBuffer());
if (createHash("sha256").update(fullBytes).digest("hex") !== fullPoseHash)
  throw new Error(
    "Full pose model checksum changed; review provenance before updating.",
  );
await writeFile("public/vision/pose_landmarker_full.task", fullBytes);
const heavyUrl = fullPoseModelUrl.replaceAll("_full", "_heavy");
const heavyHash =
  "64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b";
const heavyResponse = await fetch(heavyUrl);
if (!heavyResponse.ok) throw new Error("Heavy pose download failed");
const heavyBytes = Buffer.from(await heavyResponse.arrayBuffer());
if (createHash("sha256").update(heavyBytes).digest("hex") !== heavyHash)
  throw new Error("Heavy pose checksum mismatch");
await writeFile("public/vision/pose_landmarker_heavy.task", heavyBytes);
const pkg = JSON.parse(
  await readFile("node_modules/@mediapipe/tasks-vision/package.json", "utf8"),
);
await writeFile(
  "public/vision/manifest.json",
  JSON.stringify(
    {
      modelUrl,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      runtimeVersion: pkg.version,
      pose: { modelUrl: poseModelUrl, sha256: poseHash },
      fullPose: { modelUrl: fullPoseModelUrl, sha256: fullPoseHash },
      heavyPose: { modelUrl: heavyUrl, sha256: heavyHash },
    },
    null,
    2,
  ),
);
console.log(
  `Prepared local MediaPipe ${pkg.version}, hand ${(bytes.length / 1024 / 1024).toFixed(1)} MiB, pose ${(poseBytes.length / 1024 / 1024).toFixed(1)} MiB`,
);
