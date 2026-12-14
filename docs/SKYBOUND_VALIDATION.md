# Skybound integration review and validation

## Delivered scope

Default Conduct uses timestamped wrist intervals with a shoulder/arm reference. The same written score drives audio, notation and decorative instrumental activity. The fantasy 3D stage is generated with installed Blender 5.3.1 and exported as GLB: 34 seated musicians,16 independent sections, a silver-haired articulated conductor and a castle terrace. The editable .blend accompanies the export.

## Verified locally

- 141 unit tests in 16 files passed; strict TypeScript, production build and formatting passed.
- `npm run models:build` successfully executed the installed Microsoft Store Blender launcher and waited for a fresh completion manifest.
- `npm run models:verify` checks34 players,16 sections, unit-Y limb geometry, shared primitive bounds,180748 triangles and a2420800-byte GLB.
- The first complete16-scenario production browser run passed14 and exposed two GPU-context teardown timeouts. Both scenario bodies had progressed; explicit pagehide cleanup/normal-navigation teardown were added. The two failing scenarios then passed together in55.0 seconds.
- Four final production scenarios passed together in54.1 seconds: actual MediaPipe initialization on synthetic camera frames, a loaded Blender scene with bounded draw calls, wrist-triggered real audio/tempo/3D-arm motion, and16-part notation/export.
- The wrist scenario starts with a140BPM reference and requires convergence near100BPM from the600ms input pulse. It also verifies nonzero Web Audio output, actual avatar wrist-height variation, tracking loss and new preparation on recovery. This prevents a default-tempo or static-model false positive.
- Desktop1440×1000 and mobile390×844 browser screenshots were inspected and saved in `docs/images/skybound-*.png`. A separate Blender delivery-camera render was inspected after the geometry correction.

CI runs the full suite from committed sources; individual checks and any subsequent results are visible on the pull request. Test fixtures validate the declared software path, not physical-person accuracy or professional conducting judgment.

## Findings corrected

1. The previous skeleton projected equal normalized camera movements with unequal display scales. Projection now uses the actual camera aspect; avatar motion uses shoulder-relative geometry and fixed-length two-bone arms.
2. A slow pose update could repeatedly switch coordinate references and erase beat history. A bounded750ms shoulder calibration lease now preserves musical continuity while actual body wrists still require fresh observations. Model-source changes rebase without generating phantom beats.
3. Movement amplitude previously controlled tempo. Conduct now uses ictus intervals; a trimmed interval mean handles coarse sampling without selecting one quantized interval repeatedly.2/3/4 patterns, vertical pulses, jitter, translation, scale, roll, gaps and source changes have regressions.
4. Blender's static join mutated mesh data shared with unjoined instruments, producing floating furniture. Copying the active mesh before joining fixes this. Both generator assertions and exported-model verification guard the regression.
5. Main-thread rendering and unrestricted visual GPU submissions could starve input/audio. Rendering now runs in its own OffscreenCanvas worker; GPU fences keep only one visual frame in flight, with software-renderer cooldown. Linked primitives become GPU instances. Emulated WebGL is not selected as an inference accelerator; MediaPipe uses its CPU delegate there.
6. Page teardown now explicitly disposes the scene worker/context. Browser fixtures navigate away normally before closing their GPU-backed context. This catches real page lifecycle behavior and prevents one scenario's resources from obstructing the next.
   7.3D seating is authored with the furniture in Blender. The UI explicitly offers2D rendering for lightweight use and alternate learning seating, rather than pretending a2D arrangement dropdown moves the3D chairs.

## Remaining limits

The model is a first art prototype with rigid limb handles, not film-grade skinned animation or cloth. Seated playing motion is decorative and is not validated fingering/bow contact. Audio remains synthesized. Physical webcam ground truth, hardware motion-to-sound latency, expressive cue/cutoff interpretation and teacher validation remain outside the automated evidence. No100% conducting accuracy or universal pose-to-musical-intent mapping is claimed.
