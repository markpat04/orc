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
    },
    null,
    2,
  ),
);
console.log(
  `Prepared local MediaPipe ${pkg.version}, model ${(bytes.length / 1024 / 1024).toFixed(1)} MiB`,
);
