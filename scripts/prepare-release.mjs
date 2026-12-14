import { mkdir, readFile, writeFile, cp, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const pkg = JSON.parse(await readFile("package.json", "utf8"));
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
await mkdir("public/licenses/dependencies", { recursive: true });
await writeFile(
  "public/version.json",
  JSON.stringify({ version: pkg.version, revision }, null, 2) + "\n",
);
for (const file of ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md"]) {
  await cp(file, join("public/licenses", file));
}
const visited = new Set();
await cp("assets/blender/LICENSE", "public/licenses/orc-blender-CC0.txt");
async function licenses(name) {
  if (visited.has(name)) return;
  visited.add(name);
  const dir = join("node_modules", name);
  const manifest = JSON.parse(
    await readFile(join(dir, "package.json"), "utf8"),
  );
  const target = join(
    "public/licenses/dependencies",
    name.replaceAll("/", "__"),
  );
  await mkdir(target, { recursive: true });
  const files = await readdir(dir);
  for (const file of files.filter((f) =>
    /^(license|licence|copying|notice|ofl)(\.|$|-)/i.test(f),
  )) {
    await cp(join(dir, file), join(target, file), { recursive: true });
  }
  await writeFile(
    join(target, "package.json"),
    JSON.stringify(
      { name, version: manifest.version, license: manifest.license },
      null,
      2,
    ),
  );
  for (const child of Object.keys(manifest.dependencies || {}))
    await licenses(child);
}
for (const name of Object.keys(pkg.dependencies)) await licenses(name);
console.log(
  `Prepared version ${pkg.version} and license records for ${visited.size} runtime packages`,
);
