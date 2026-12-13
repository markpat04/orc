# Client architecture

## Boundaries

The prototype is a static browser application. Camera inference, gesture rules, transport, synthesis and visualization run locally. Network requests deliver code/model assets only. No camera frames, recordings or calibration data are sent to an application server.

```mermaid
flowchart TD
    Camera[Camera stream] --> Frame[Newest frame only]
    Frame --> Vision[MediaPipe inference worker]
    Vision --> Rules[Temporal rules and calibration]
    Rules --> Control[Transport commands]
    Manual[Keyboard and manual controls] --> Control
    Score[Built-in score] --> Audio[Audio engine and musical clock]
    Control --> Audio
    Audio --> Stage[Procedural stage]
    Audio --> Cursor[Score cursor]
    Rules --> Review[Local session log]
    Audio --> Review
```

## Responsibilities

Implemented module boundaries: `src/conductor.ts` (pure rules), `src/audio.ts` (Web Audio synthesis), `src/score.ts` (three short arrangements), a MediaPipe inference worker, and the React rehearsal interface with an animated SVG stage. Model/WASM assets are prepared locally by the asset preparation script. Session replay/download uses browser-local JSON. See the source and validation report for the current supported controls.

- **UI:** permission prompts, tutorial, controls, selection, diagnostics and local review. It subscribes to snapshots at a display-appropriate rate.
- **Vision:** owns model lifecycle, bounded frame processing, landmarks, timestamps and inference timing. It emits observations, not musical decisions.
- **Rules:** pure temporal state with configurable handedness/thresholds and explicit tracking-loss policy. No React or audio-node dependencies.
- **Score:** musical events in beat units with section IDs, exercise metadata and loop boundaries.
- **Audio:** owns a single AudioContext, active voices, section mix and scheduled note lifecycle. Musical time does not depend on React rerenders.
- **Stage:** maps section IDs to positions and consumes actual playing/beat/dynamic snapshots. Procedural graphics are replaceable by GLB actors later.
- **Review:** bounded local events and summary statistics. Avoid collecting every camera frame or unbounded landmarks in a long session.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Loading: Enable camera
    Loading --> Ready: Model and stream ready
    Loading --> Error: Permission or model failure
    Error --> Loading: Retry
    Ready --> Calibrating: Calibrate
    Calibrating --> Armed: Valid observations
    Armed --> Playing: Start/preparation rule
    Playing --> Holding: Supported hold or tracking loss
    Holding --> Playing: Explicit valid continuation
    Playing --> Paused: Pause/cutoff
    Paused --> Armed: Re-arm
    Playing --> Complete: End of score
    Complete --> Armed: Reset
    Ready --> Idle: Disable camera
```

This is the conceptual state model; names in implementation may differ. Audio readiness and camera readiness are independent: manual playback works when camera access fails. Turning the camera off must not leak tracks or workers. Repeated enable/start calls must be idempotent or disabled while pending.

## Timing and ownership

Use monotonic timestamps for observations. At most one inference request is in flight; close transferred image resources after processing and ignore late results after shutdown. Preserve left/right identity independently of mirrored preview.

Convert gesture beat estimates into transport commands. The audio engine owns beat-to-AudioContext mapping and bounded future scheduling. Pause/reset cancels queued sources and releases sustained voices. UI and stage read the same transport position. Long stalls do not replay a backlog of missed notes.

## Technology choices

React, Vite and strict TypeScript make UI and engine interfaces reviewable. A lightweight static build is sufficient; an SSR server adds no value to the camera/audio loop. MediaPipe supplies maintained browser-facing hand inference. Browser-native Web Audio synthesizes orchestral approximations without a mandatory custom worklet or downloaded sample library. These are not recordings or professional sample-library instruments. Move DSP to AudioWorklet/Rust-WASM only after profiling identifies a need; Rust is not required to run or build this prototype.

No database or cloud file service is required. Dependency versions and model asset origins must be pinned/documented. A shipped model's license must be recorded separately from the surrounding application license.

## Future Blender handoff

Keep actor state in musical terms: idle, prepare, attack, sustain, release, articulation and normalized phase. Later replace procedural actors with GLB assets using Three.js animation mixing and instrument-specific IK as necessary. GLB is loaded by the web runtime; Blender itself is never a runtime dependency. Authored timing metadata, rather than indiscriminate full-body playback-rate scaling, should align contact moments with note onset.

## Validation layers

1. Pure engine tests: debouncing, tempo bounds, reacquisition, state transitions and layout mappings.
2. Audio tests: scheduling/cancellation/section routing, plus offline rendering or measured output when feasible.
3. Browser integration: permission denial, simulated landmarks, all controls, viewport sizes and cleanup.
4. Real equipment: physical webcam, actual hands, audible output and extended rehearsal. Mark this pending if unavailable.
5. Independent code review before opening the implementation PR; repeat after material corrections.

## Upstream modernization revision

MediaPipe wrist frames now feed either SemiConductorController (the default typed Apache-2.0 port) or TrainingEngine (bounded pedagogical observations). Source-ported radial-speed control emits start/stop and continuous tempo/expression, not beat events. Study beat observations drive bounded pulse correction. Transport uses an event cursor for arbitrary onsets/chords; manual hold sustains voices while score time freezes. Source MIDI arrangement keeps all701 events mapped into four section buses. SVG activity reads the same score position and articulation windows. See UPSTREAM_MIGRATION.md for exact provenance and departures.
