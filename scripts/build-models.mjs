import { access, readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const script = path.join(root, "scripts", "blender", "build_orchestra.py");
let executable = process.env.ORC_BLENDER_EXE;
if (!executable && process.platform === "win32" && process.env.LOCALAPPDATA) {
  const alias = path.join(
    process.env.LOCALAPPDATA,
    "Microsoft",
    "WindowsApps",
    "blender-launcher.exe",
  );
  try {
    await access(alias);
    executable = alias;
  } catch {
    /* Try a standard PATH installation below. */
  }
}
executable ??= "blender";
const started = Date.now();
console.log("Building the editable orchestra with installed Blender…");
const child = spawn(
  executable,
  [
    "--background",
    "--factory-startup",
    "--python",
    script,
    "--",
    "--outdir",
    root,
  ],
  { windowsHide: true, stdio: "ignore" },
);
let launchError;
child.on("error", (error) => {
  launchError = error;
});
// Microsoft Store's launcher exits before Blender; require a fresh completed manifest.
for (;;) {
  if (launchError)
    throw new Error(
      `Could not launch Blender. Set ORC_BLENDER_EXE to your executable. ${launchError.message}`,
    );
  let result;
  try {
    result = JSON.parse(
      await readFile(
        path.join(root, ".local", "blender-build-result.json"),
        "utf8",
      ),
    );
  } catch {
    /* The generator may be replacing its result file. */
  }
  if (
    result &&
    Date.parse(result.started_at) >= started - 1000 &&
    result.success !== null
  ) {
    if (!result.success)
      throw new Error(
        result.error ??
          "Blender build failed; inspect .local/blender-build.log",
      );
    console.log(
      `Blender ${result.blender}: ${result.players} players, ${(result.glb_bytes / 1024 / 1024).toFixed(2)} MiB GLB. Editable source: assets/blender/orchestra.blend`,
    );
    break;
  }
  if (Date.now() - started > 180000)
    throw new Error(
      "Blender build did not finish within180seconds. Inspect .local/blender-build.log; do not overwrite an active build.",
    );
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
