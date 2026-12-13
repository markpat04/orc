# Semi-Conductor functional migration

Reviewed 2026-12-13. The user now explicitly requests reuse/porting of useful Google Creative Lab Semi-Conductor functions with a modern implementation and new presentation. This supersedes the earlier plan to use only its interaction concept. Earlier independent-implementation statements must be updated when the first adapted code is committed; do not silently describe copied/adapted code as wholly original.

## Exact reference and provenance

- Repository: <https://github.com/googlecreativelab/semi-conductor>
- Inspected local clone: `.local/semi-conductor`, remote `origin` is the repository above.
- Exact commit: **`c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36`**.
- Local Git commit date/subject: **2025-08-18 — Update README.md**. This is the inspected commit date, not a claim about archive date or the publication date of the original experiment.
- [Pinned source tree](https://github.com/googlecreativelab/semi-conductor/tree/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36).
- Keep the local inspection clone ignored; it is a reference, not an application dependency, submodule or bundled deployment payload.

## What the original actually does

Source inspection confirms an interactive musical toy rather than a professional conducting evaluator:

1. PoseNet estimates body keypoints; calibration checks a T-shaped pose and measures wrist-to-wrist armspan.
2. Tempo is estimated from changes in each wrist's **distance from the image origin**, not actual beat identification. The implementation samples five values 50 ms apart, selects the hand with the largest radial-distance range, computes mean absolute adjacent differences, converts to pixels/minute, and divides by `armspan × 0.4`.
3. A smoothed BPM changes Tone.Transport. Height of the highest wrist changes velocity. Horizontal midpoint of both wrists selects one of three configured instrument groups.
4. Small wrist displacement over a tempo-related interval pauses playback; subsequent movement resumes it.
5. Per-note scheduled playback scales note duration to tempo and triggers instrument/bow animation.

The three zones select groups, not four professional section cues. Center activates the whole configured ensemble, left activates upper strings and right activates lower strings. These interactions should be labeled a **Semi-Conductor-inspired play mode**, not universal conducting knowledge. Real training stays separate and source-linked.

## Module migration map

“Port” means adapting actual useful source/formula with provenance and tests. “Replace” means preserving the responsibility/experience while using the existing modern implementation. The exact delivered files/functions must be entered in the implementation ledger below; this plan alone is not proof that a port exists.

| Upstream module                                                                                                                                          | Keep / port / replace                                                                                                | Modern boundary and rationale                                                                                                                                                                                                                                                                                                                               | Required parity / correction evidence                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`main.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/main.js)                       | Keep orchestration concept; replace lifecycle/DOM wiring                                                             | React `App.tsx` plus explicit camera/audio/transport owners. Preserve enable → readiness/calibration → play → finish/reset flow, but no Babel polyfill, module-global app construction or unmanaged delay chain.                                                                                                                                            | Repeated enable/start/reset is idempotent; permissions, cancellation and teardown tested. Do not fabricate loading percentages.                                                                                                               |
| [`renderer.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/renderer.js)               | Replace presentation                                                                                                 | React components, accessible dialogs, responsive CSS, hidden camera capture, full-viewport stage and session view. No copied Google branding, roses, logo or applause required.                                                                                                                                                                             | Keyboard focus, small screens, reduced motion, errors and actual readiness tested.                                                                                                                                                            |
| [`orchestra.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/orchestra.js)             | Port placement/art and note-activity contract; replace Pixi renderer                                                 | `Stage.tsx` draws the original atlas and typed placements with Canvas2D, plus actual mirrored MediaPipe body/hand landmarks. It consumes per-section score activity; future GLB actors fit this contract. Original triggers bow/body motion per note; modern stage should follow audible note events rather than animate all enabled sections continuously. | Muted/resting sections do not act as if a note is sounding; activity stops/reset clears it. Audio-clock timing replaces `Date.now()` and timeout-based animation where practical.                                                             |
| [`pose-controller.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/pose-controller.js) | Port useful tempo/height/zone formulas into isolated play-mode core; replace PoseNet acquisition                     | Existing MediaPipe camera worker supplies a documented normalized coordinate adapter. A separate controller contains the adapted radial-speed estimator, group selection and height mapping. TrainingEngine remains a different code path.                                                                                                                  | Unit parity fixtures for formulas; explicit normalized armspan/reference-scale calibration; left/right mirror tests; lost hands and stationary behavior tested. Hand-only inference cannot claim to retain T-pose shoulder/elbow calibration. |
| [`audio-player.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/audio-player.js)       | Port score/group/duration/velocity behavior; replace old Tone API                                                    | Existing `transport.ts` + `audio.ts` preserve note-onset scheduling, per-section activation, tempo-relative durations and activity notification. Keep generated timbres until independently licensed samples are deliberately added.                                                                                                                        | Duration/velocity bounds, mutes, reset/pause cancellation, loop and tempo changes tested. Never assume the absent production recordings can be loaded from the upstream manifest.                                                             |
| [`smoothing.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/smoothing.js)             | Port numerical smoothing intent/formula with corrections; replace global mutable storage/timers                      | Instance-local resettable smoother, optionally timestamp-aware. Upstream numeric formula is `previous × factor + current × (1-factor)`. Do not reuse one module-global previous number across unrelated sessions/quantities.                                                                                                                                | Zero is a valid previous value; empty/uninitialized input and reset covered. Remove diagnostic log. If smoothing becomes time-based, document it as intentional adaptation rather than exact parity.                                          |
| [`helpers.js`](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/helpers.js)                 | Port only required mathematical functions; replace DOM/PoseNet coupling                                              | Typed clamp, distance, midpoint, average difference, variation selection and BPM-unit helpers with safe inputs.                                                                                                                                                                                                                                             | Empty/singleton arrays, NaN/Infinity, zero tempo and deterministic ties covered. Do not port broken unused `easeInOutQuart(x)` verbatim: it references undeclared `t`.                                                                        |
| `posenet-renderer.js`                                                                                                                                    | Replace                                                                                                              | Actual MediaPipe body/hand skeleton composited into the orchestra stage; raw camera imagery stays hidden.                                                                                                                                                                                                                                                   | Coordinates align with the actual mirrored video and selected hand.                                                                                                                                                                           |
| `config.js`, `config.prod.js`                                                                                                                            | Port relevant tuning values as named configurable defaults; replace hard-coded pixel dimensions and deployment paths | Modern typed play-mode config and asset base handling.                                                                                                                                                                                                                                                                                                      | Exact original defaults versus adapted normalized values documented. Zone boundaries include a defined equality behavior; unknown zones cannot crash audio.                                                                                   |

## Modernization corrections must be deliberate

- Original radial-distance tempo estimation can undercount motion tangential to the image origin. Preserve it for parity only with this limitation documented; Euclidean trajectory-speed estimation would be a deliberate alternative, not the original algorithm.
- Original delayed sampling reads shared `this.pose` repeatedly and can overlap with lifecycle changes. Replace with bounded timestamped observation history and invalidate a generation on stop/reset.
- Original numeric smoothing treats zero as “not initialized”; use an explicit undefined/null sentinel.
- Original `getHandZone()` uses strict inequalities, leaving exact boundaries without a result. Define stable inclusive boundaries and handle absent observations.
- Original stopping code checks two endpoint positions: a complete movement cycle can return to the same endpoint and be mistaken for stillness. Measure variation over the window or document any compatibility mode; do not teach stillness as a real cutoff.
- Original joint smoothing mutates pose objects and uses module-global state. Own immutable observations and per-instance state in modern code; avoid independent intervals that outlive the camera.
- PoseNet/TensorFlow.js 2018-era package versions, Pixi 4, Tone 13 and Parcel 1 are not prerequisites for reusing the underlying functions. Keep the current pinned Vite/React/TypeScript/MediaPipe/Web Audio stack.

## Licensing and copied headers

The inspected root `LICENSE` is the full **Apache License, Version 2.0**. The README's License & Notes section independently states Apache 2.0. `package.json` says MIT, but that conflicting metadata should not be used to strip the explicit source-file Apache notices.

All seven inspected core JS files begin **`Copyright 2019 Google LLC`**, followed by an Apache-2.0 boilerplate that happens to mention the Apache Software Foundation/contributor agreements. Preserve the original header on copied/adapted code rather than silently rewriting that attribution. A recursive tracked-tree check found **no `NOTICE` file** at the pinned commit, despite the header's generic reference to one.

Implementation recommendations consistent with [Apache-2.0 section 4](https://www.apache.org/licenses/LICENSE-2.0):

1. Keep an exact copy of upstream `LICENSE` in a clearly named third-party license location, e.g. `third_party/semi-conductor/LICENSE`.
2. Retain applicable copyright and license notices in adapted files. Add a prominent separate notice identifying ORC modifications, upstream commit, source paths and the nature of changes.
3. Keep ORC-authored files under the project license as intended; identify Apache-derived portions explicitly. Do not describe all distributed code as exclusively MIT after adapting Apache source.
4. Add a third-party provenance entry linking the pinned source and license, including any adapted formulas/functions. A project-created attribution file is useful even though no upstream NOTICE was found.
5. Attribute the project/contributors as stated upstream without implying Google endorsement or reusing its trademark as our product identity.

Suggested addition **after the retained original header** in an adapted TypeScript module:

```text
Modified for ORC, 2026.
Adapted from Google Creative Lab Semi-Conductor commit
c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36:
src/scripts/pose-controller.js, smoothing.js and helpers.js.
Changes: strict types, normalized MediaPipe adapter, bounded timestamped
history, instance-local smoothing, input validation and reset/cleanup.
Original portions remain licensed under Apache-2.0.
```

The clone's `static/samples` contains only `.DS_Store`; the README explicitly excludes original production instrument samples. `samples.json` is a map of expected paths, not a sound library. The immersive revision now bundles the original `static/textures` atlas and adapts its layout/bow rendering through Canvas2D; license and modification notices accompany those assets.

## Implementation ledger

Updated after implementation and source/browser review. See REMIX_VALIDATION.md for measured evidence.

| Port item                                       | Implementation status | Evidence required                                                                                                       |
| ----------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Numeric smoother and mathematical helpers       | Implemented           | math.ts; retained headers and numerical parity tests                                                                    |
| Motion-speed BPM estimator                      | Implemented           | controller.ts; timestamp samples and documented geometry adaptation                                                     |
| Three-zone instrument-group and height controls | Implemented           | Live camera masks and expression; synthetic wrist browser regression                                                    |
| Per-note audio-to-stage activity                | Adapted               | Canvas reads score position/articulation windows; original atlas and bow formulas reused; authored bow realism deferred |
| License/provenance packaging                    | Implemented           | Full Apache license, NOTICE, retained headers and attributed score                                                      |

## Issue-ready requirement: UP-01 — Port Semi-Conductor's functional core

**Problem:** the current prototype was independently implemented, while the revised user request explicitly asks to reuse useful upstream functionality with a current stack and improved UX.

**Scope:** inspect the pinned commit above; port the numerical smoothing, motion-speed tempo, group/height controls and note-activity contract into isolated typed modules. Replace obsolete acquisition/rendering dependencies with existing MediaPipe, React/Canvas and Web Audio boundaries. Keep authentic Study mode separate from playful motion mappings. Retain original training research and unrelated user/deploy edits.

**Acceptance:**

- Adapted source names its exact upstream paths/commit and retains original notices plus a modification notice.
- Full upstream Apache-2.0 text is distributed; original project license and third-party portions are distinguished.
- Tests prove selected original numerical behavior and explicitly document corrections for invalid inputs, zero state, timestamp windows and zone boundaries.
- Camera input drives the actual ported core; merely copying an unused file does not satisfy the migration.
- Zone changes affect the intended section groups; height affects playback expression only in the labeled play mode; stillness behavior is not advertised as professional release recognition.
- Visual activity is connected to actual note events, with safe mute/reset/cleanup and no stale animation after stopping.
- Build/tests/browser checks run after integration; review reports real-camera and teacher-validation limits without claiming universal accuracy.
- Provenance ledger and README accurately report what was ported, replaced, deferred or untested. No production recordings, Google branding or old dependency lockfile are silently bundled.
