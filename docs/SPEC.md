# Prototype specification

**Scope update:** Default interaction is now the actual Semi-Conductor-derived Remix controller (two-wrist calibration, speed/zone/height/stillness). A separate sourced Study mode covers bounded preparation/pattern observations and reference-only expressive lessons. Five original studies plus all 701 note events from the upstream Mozart arrangement are selectable. See TRAINING_SPEC.md and UPSTREAM_MIGRATION.md; historical game-gesture descriptions below are superseded.

Version 0.1. Scope agreed 2026-12-13. This document defines acceptance targets; completion evidence belongs in the validation/review report, not in unchecked claims here.

## Outcome

A free, open-source, browser-local rehearsal room inspired by the interaction concept of Semi-Conductor. Users can hear a multi-part score, enable a webcam, conduct with a documented rule set, adjust sections and inspect their session. No account, backend database, cloud storage, Blender asset production or trained custom gesture model.

Implementation selection: Vite + React + TypeScript; MediaPipe worker with locally prepared model/WASM assets; Web Audio synthesized orchestral approximations; three short built-in arrangements; animated SVG instrument sections; browser-local session replay and JSON download. No recorded sample-library realism or authored 3D performers is claimed.

## User flow

1. Open the room with a visible score, stage and permission explanation.
2. Select a built-in exercise and stage arrangement.
3. Enable audio from a button; hear a test note or use manual playback.
4. Enable camera; see loading, permission, failure and tracking states.
5. Select dominant hand and calibrate in frame; tutorial explains every supported app gesture.
6. Start, conduct, change tempo/dynamics, pause/hold/cut off using supported controls.
7. Mute/solo sections and repeat a phrase or reset the score.
8. End the session; view local event/tempo summary and optionally export a local report.

Manual/pointer/keyboard mode is an explicit alternative, never silently represented as real camera tracking.

## Functional acceptance

| ID  | Requirement            | Acceptance evidence                                                                                                           |
| --- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| F01 | Runnable static client | Documented install/dev/build commands; production build opens without a backend                                               |
| F02 | Real camera path       | MediaPipe landmarks from actual video; errors shown; all tracks released when camera turns off                                |
| F03 | Predictable rules      | Documented gesture semantics, calibration and handedness; debouncing; uncertain input does not generate arbitrary commands    |
| F04 | Audible ensemble       | At least violin, viola, cello and double bass independently audible from a built-in score; no sound before user enables audio |
| F05 | Transport              | Play/pause/reset, visible bar/beat, tempo and dynamics changes; no duplicate transports on repeated clicks                    |
| F06 | Section controls       | Mute/solo/level changes affect sound and stage state consistently                                                             |
| F07 | Stage layout           | At least preset arrangements; displayed positions and cue targets share the same mapping                                      |
| F08 | Animated stage         | Procedural actors or section graphics react to actual transport activity; no requirement for Blender characters               |
| F09 | Score                  | Visible musical position synchronized to transport; built-in score data has stable IDs and section mapping                    |
| F10 | Review                 | Local event/tempo summary; clearly state whether data survives reload; no video recording/upload by default                   |
| F11 | Recovery               | Denied camera, unsupported inference backend, lost hands, hidden tab and suspended audio have defined outcomes                |
| F12 | Accessibility          | Named controls, keyboard access, visible focus, responsive layout and reduced-motion support                                  |
| F13 | Open source            | License, attribution, contributor/run instructions, issue templates, CI, review notes and no secrets                          |

## Gesture contract

The interface must publish the exact rules implemented. Suggested bounded vocabulary: dominant-hand beat motion, secondary-hand dynamic level, deliberate sustained stop/hold gesture and section targeting when sufficiently distinct. These are configurable application controls, not an exhaustive certification of conducting technique.

Use ordered observations, velocities, hysteresis, minimum time between beats and plausible tempo bounds. A hand reversal is not automatically a downbeat; meter, preparation and current transport state supply context. Tracking loss transitions to a safe, visible hold/pause policy after a grace interval. Reacquisition must not create a phantom beat or resume sound unexpectedly.

Changing exercises or seeking clears incompatible beat/gesture history. Calibration references user scale where available; mirror rendering must not reverse musical targets. Every action has a manual equivalent.

## Audio and visual contract

AudioContext time is authoritative. Tempo updates affect future scheduling with a bounded lookahead; reset/pause cancel pending sources. Dynamics are smoothly ramped to avoid discontinuities. Voice count and output gain are bounded. Generated/synthesized timbres are acceptable for the prototype if labeled honestly; realistic sample libraries require redistribution permission and attribution.

The stage consumes transport/section activity; it does not produce a second independent beat clock. End-of-piece and looping behavior are explicit. Visual rendering may reduce quality without changing musical timing.

## Performance targets, not promises

- Aim for approximately 30 tracking observations per second on the named reference laptop; keep only the newest frame when busy.
- Aim for 60 visual FPS with graceful reduction to 30.
- Investigate a sub-100-ms motion-to-output target on wired/local audio, reporting p50/p95 and the hardware used.
- Run a continuous rehearsal check; report actual duration and memory/audio behavior.

Professional teacher validation, broad browser certification and a universal best-model claim are outside an automated test run. Record them as pending when not performed.

## Deferred

Blender characters/rigs, photorealistic animation, custom trained temporal models, authentication, Supabase, cloud persistence, collaborative network performance, arbitrary PDF score recognition and Rust DSP without a measured need.
