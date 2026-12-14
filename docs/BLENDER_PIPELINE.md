# Skybound orchestra: Blender to the web

The website renders an actual exported 3D scene using Three.js. Blender is the authoring tool; it does not need to stay open during a rehearsal. The same wrist detector and written-score audio transport work independently of the visual scene.

## Editable source and exports

- `assets/blender/orchestra.blend`: editable castle terrace, 34 seated musicians, 16 instrument sections, conductor, materials and joint handles.
- `public/models/orchestra.glb`: portable browser scene, approximately2.31MiB, with named nodes and instrument IDs.
- `scripts/blender/build_orchestra.py`: reproducible scene generator, executed successfully with the installed Microsoft Store **Blender5.3.1**.
- `scripts/blender/README.md`: model/coordinate contract and art-editing instructions.

```sh
npm run models:build
npm run models:verify
npm run dev
```

The builder discovers the Microsoft Store `blender-launcher.exe` alias on Windows or `blender` on PATH. Set `ORC_BLENDER_EXE` for another installed executable. It runs a separate background scene, uses factory startup, and waits for a fresh completion manifest because the Store launcher returns early. Generated outputs are replaced; preserve a separately named copy for manual art edits.

An artist can instead edit the `.blend` and export GLB to the existing model path with Y-up and custom properties enabled. Keep the named conductor limb nodes and player section metadata, or update the retarget mapping for a different rig.

## Live animation

`TrackingAlignment` corrects the image aspect contract and joins the hand wrist to the drawn forearm. Fresh camera body landmarks feed `AvatarRetargeter`; shoulder-relative coordinates are converted into fixed-length two-bone arms. Low-confidence observations return toward a resting pose. The 3D rig displays this result; it never manufactures beat events. Wrist timing uses the original timestamped observations, separately.

This first model uses **rigid articulated limb handles**, not skin weights, cloth simulation or film-quality facial animation. Its long silver hair, teal coat, warm stone, mint roofs and gold details are original storybook fantasy geometry. It is a working art prototype that can be refined in Blender.

Seated musicians move their instrument/arm action pivots only while their written part is sounding. This is score-driven decorative animation, not validated fingering, breathing or bow-contact simulation. Drag the scene to orbit; click a player or section button to open its mixer controls. Cameras remain visually hidden.

## Rendering and failure behavior

Three.js loads lazily. Linked Blender primitive meshes become GPU instances; the inspected full scene uses approximately160 draw calls and180748 triangles. Rendering runs in a separate OffscreenCanvas worker, with GPU-frame fences preventing a queue of visual frames from starving vision. Hardware rendering is capped at30FPS; software rendering has a lower frame/resolution budget and a measured GPU cooldown. Software-rendered WebGL uses a lower resolution and disables real-time shadows; this is a deliberate compatibility mode, not a benchmark of physical user hardware. Reduced motion disables decorative musician movement while keeping live control feedback.

If WebGL, context recovery or the GLB is unavailable, the application uses its existing lightweight 2D stage and preserves audio/manual controls. `models:verify` checks the GLB header, all34 players/16 sections, named unit-length limb geometry, file/triangle budgets and the shared-mesh corruption regression.

Source review found and corrected a Blender join bug: joining static furniture into an actively shared mesh mutated the primitive still used by instrument and body instances, making furniture appear throughout the scene. The generator now copies the active mesh before joining. Both the Blender delivery-camera render and the browser scene were visually inspected after correction.

## Music

The added **Ode to Joy** study uses Beethoven's public-domain opening theme in C, with a contrasting middle and reprise and an original simplified16-part accompaniment. It is not Beethoven's complete Ninth Symphony or the film soundtrack. [Mutopia528](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=528) is the public-domain melodic/typesetting reference. Festival Overture remains a separately selectable original study. Notes, entries, rests and harmony are written data, not random responses to movement. Sounds remain local synthesized approximations.

Actual-person tracking accuracy, end-to-end motion latency, artistic interpretation and professional teaching validity still require real-user testing. Automated fixtures prove the declared data path and regressions, not universal conducting correctness.
