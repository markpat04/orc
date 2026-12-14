# Editable ORC orchestra asset

`build_orchestra.py` authors the scene procedurally in Blender. It uses original
geometry and materials, with no downloaded characters, textures, logos or paid
services. The authored geometry and scene are offered under CC0. The silver-haired
conductor is an original fantasy musician rather than a reproduction of a licensed
character.

## Build

From an installed Blender executable:

```text
blender --background --factory-startup --python scripts/blender/build_orchestra.py -- --outdir /absolute/path/to/orc
```

On this Windows machine the Microsoft Store launcher is available at
`C:/Users/mark/AppData/Local/Microsoft/WindowsApps/blender-launcher.exe`.
That launcher can return before its background Blender process finishes. Check
`.local/blender-build-result.json` for `success: true` and the matching build time;
the progress/error log is `.local/blender-build.log`.

Generated files:

- `assets/blender/orchestra.blend`: editable geometry, linked primitive meshes,
  materials, player pivots, conductor handles and joint anchors.
- `public/models/orchestra.glb`: portable browser asset with node names and section
  metadata preserved by `export_extras=True`.

The generator recreates these two generated outputs. To preserve manual art
changes, keep an edited copy of the `.blend`, then export that scene using
Blender's **File → Export → glTF 2.0 → GLB**, with **Y Up** and **Custom Properties**
enabled. The website loads the exported file; it does not connect to a running
Blender editor.

## Scene

The floating masonry terrace has gold rails, cream castle towers, mint turret
roofs, arched windows, a central open gateway, cloud islands and a small distant
castle. The foreground conductor has an ivory shirt, high-waisted navy trousers,
a teal coat with gold trim, magenta lining and long silver hair.

There are **34 seated human musicians** across all **16 instrument sections**:

| Section                         | Players |
| ------------------------------- | ------: |
| Violin I / violin               |       4 |
| Violin II / violin2             |       4 |
| Viola                           |       3 |
| Cello                           |       3 |
| Double bass                     |       2 |
| Flute, oboe, clarinet, bassoon  |  2 each |
| Horn, trumpet, trombone         |  2 each |
| Tuba, timpani, percussion, harp |  1 each |

Players have actual chairs and stands, skin/hair/clothing variations, faces,
seated legs, arms and modeled instruments. The families use different geometry:
bowed strings, keyed woodwinds, brass loops/open bells, copper timpani, snare and
cymbal, and a strung harp. This is stylized geometry, not a claim of anatomically
or instrumentally exact performance technique.

## Runtime rig contract

Blender uses **X right, Y depth, Z up**. Native character front is **−Y**, which
exports to **glTF +Z**. The conductor's anatomical left is **+X**. The browser can
rotate the conductor root by π around glTF Y to face the orchestra.

- Root: `Conductor`, positioned at Blender `(0, -4.3, 0.83)` on the podium.
- Direct mesh children:
  `Conductor_UpperArm_L`, `Conductor_Forearm_L`, `Conductor_Hand_L`, and `_R`.
- Each limb mesh has a **unit length of 1 centered at its origin**, along Blender
  local Z; its exported vertex axis is **glTF local Y**. Cross-section radius is
  baked into the mesh data. The browser sets midpoint, quaternion, and
  `scale = (1, jointDistance, 1)`.
- Upper-arm radius is 0.075 m, forearm 0.058 m, hand 0.048 m.
- `Conductor_Rig` contains editable shoulder, elbow and wrist anchor empties.
- `Conductor_Head` and `Conductor_Hair` are named separately.
- The baton is attached to `Conductor_Hand_R`.

This is a **rigid articulated rig with explicit joint handles**. It does not have
skin weights, deforming coat cloth or a motion-capture armature. These can be added
in Blender without changing the live limb node contract.

Musician roots are `Player_00` through `Player_33`, each with `section` custom
property matching the TypeScript instrument ID. `Player_00_Action` and equivalents
contain arms, hands and instrument geometry around an upper-body pivot. Runtime
note animation can rotate this group without displacing the seated torso. Body
sway is applied to the player root; the independent furniture remains static.

## Performance and verification

Primitive mesh data is linked and reused by shape/material. Static architecture
and furniture are joined by material. No texture images are embedded. The initial
export is approximately 2.3 MiB GLB and 0.8 MiB Blender source. Exact sizes and build
metadata are recorded in the local result JSON.

Verify imported GLB nodes, all 16 section properties and 34 roots before shipping.
For one conductor limb, exported POSITION bounds must have Y from −0.5 to +0.5;
otherwise a renderer that applies only segment length would distort the avatar.
The browser still needs measured performance and live-camera retargeting checks.
