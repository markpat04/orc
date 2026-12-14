import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { SECTION_IDS } from "../src/instruments.ts";

const bytes = await readFile(
  new URL("../public/models/orchestra.glb", import.meta.url),
);
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
assert(
  bytes.readUInt32LE(0) === 0x46546c67 && bytes.readUInt32LE(4) === 2,
  "Expected GLB2 model",
);
assert(bytes.readUInt32LE(8) === bytes.length, "Truncated model");
const json = JSON.parse(
  bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"),
);
const nodes = json.nodes ?? [];
const players = nodes.filter((node) => /^Player_\d+$/.test(node.name));
assert(players.length === 34, "Missing seated musicians");
assert(
  new Set(players.map((node) => node.extras?.section)).size ===
    SECTION_IDS.length &&
    SECTION_IDS.every((id) =>
      players.some((node) => node.extras?.section === id),
    ),
  "Missing orchestra section",
);
assert(
  nodes.some((node) => node.name === "Conductor"),
  "Missing conductor",
);
for (const side of ["L", "R"])
  for (const part of ["UpperArm", "Forearm", "Hand"]) {
    const node = nodes.find(
      (node) => node.name === `Conductor_${part}_${side}`,
    );
    assert(node?.mesh !== undefined, "Missing retargetable limb");
    const primitive = json.meshes[node.mesh].primitives[0];
    const accessor = json.accessors[primitive.attributes.POSITION];
    assert(
      Math.abs(accessor.max[1] - accessor.min[1] - 1) < 0.001,
      "Limb must retain unit-length localY bind geometry",
    );
  }
const parents = new Map();
nodes.forEach((node, index) =>
  (node.children ?? []).forEach((child) => parents.set(child, index)),
);
let triangles = 0;
nodes.forEach((node, index) => {
  if (node.mesh === undefined) return;
  let parent = index,
    actor = false;
  while (parent !== undefined) {
    actor ||=
      /^Player_\d+$/.test(nodes[parent].name) ||
      nodes[parent].name === "Conductor";
    parent = parents.get(parent);
  }
  for (const primitive of json.meshes[node.mesh].primitives) {
    const position = json.accessors[primitive.attributes.POSITION];
    triangles +=
      (primitive.indices === undefined
        ? position.count
        : json.accessors[primitive.indices].count) / 3;
    // Joining linked static meshes must never mutate the primitives used by character/instrument nodes.
    if (actor)
      assert(
        position.max.every((value, axis) => value - position.min[axis] < 4),
        `Exploded shared geometry in ${node.name}`,
      );
  }
});
assert(triangles < 1_000_000, `Scene exceeds triangle budget: ${triangles}`);
assert(bytes.length < 5 * 1024 * 1024, "Model exceeds5MiB delivery budget");
console.log(
  JSON.stringify(
    {
      players: players.length,
      sections: SECTION_IDS.length,
      triangles: Math.round(triangles),
      bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    },
    null,
    2,
  ),
);
