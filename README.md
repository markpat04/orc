# ORC · Skybound

A local-first orchestra rehearsal prototype with wrist-timed conducting, a Blender-authored3D castle stage and a written sixteen-section orchestra. No account, database or camera upload.

![ORC Skybound3D orchestra](docs/images/skybound-desktop.png)

## Run locally

```sh
npm ci
npm run assets
npm run dev
```

Open the localhost URL. Use **Enable camera**, keep the conducting wrist, elbow and shoulders visible, prepare upward, then give the first downward beat and rebound. Default **Conduct** follows wrist timing; **Study** contains sourced exercises and **Semi-Conductor remix** retains the earlier playful speed/height/zone mapping separately.

The selected score determines the notes, entrances and rests. Choose the simplified Beethoven **Ode to Joy** theme, the original **Festival Overture**, string studies or the retained Mozart source arrangement. Open **Show score** for notation/ranges and **Rehearsal tools** for mixing, solo/mute, articulation and manual hold/resume.

## Edit the3D scene

Open [orchestra.blend](assets/blender/orchestra.blend) in Blender, or rebuild the original scene:

```sh
npm run models:build
npm run models:verify
```

The scene includes34 seated human musicians, sixteen independent sections and a silver-haired articulated conductor. The website loads the exported GLB; Blender does not need to stay open. See [the authoring pipeline](docs/BLENDER_PIPELINE.md) and [node/rig contract](scripts/blender/README.md). Settings also provide a lightweight2D stage and its alternate learning seating.

## Verification

```sh
npm test
npm run build
npm run test:e2e
```

The suite includes141 unit tests and sixteen browser scenarios covering real MediaPipe on synthetic camera frames, actual audio, wrist interval tempo, avatar arm motion, full-score export, recovery and fallback. [Integration evidence and review](docs/SKYBOUND_VALIDATION.md) records the failures corrected and the limits of those checks.

## Scope and licenses

This is a functional prototype, not a validated professional conducting assessment. The avatar uses rigid joint handles; seated playing animation is decorative. Sounds are synthesized approximations. The Beethoven study repeats its opening theme with an original simplified accompaniment, not the complete Ninth Symphony. Physical webcam accuracy, end-to-end latency and teacher validation remain open.

ORC-authored code: MIT. Original3D scene geometry: CC0, see assets/blender/LICENSE. Google Creative Lab [Semi-Conductor](https://github.com/googlecreativelab/semi-conductor) controller/score portions and2D fallback art: Apache-2.0 with retained notices. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
