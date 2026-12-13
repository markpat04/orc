# Research and implementation decisions

**Revision:** The user subsequently requested actual upstream code reuse. The earlier independent-only implementation choice below is historical. See UPSTREAM_MIGRATION.md, NOTICE and REMIX_USER_GUIDE.th.md for the implemented Apache-2.0 port, original score and separate Study mode.

Reviewed 2026-12-13 (Asia/Bangkok). This is a source-backed engineering selection, not a claim to have identified a universal state-of-the-art winner. Paper benchmark accuracy, native GPU throughput, browser throughput and gesture-to-sound latency are different measurements.

## Reference application

[Google Creative Lab Semi-Conductor](https://github.com/googlecreativelab/semi-conductor) establishes the interaction: a webcam controls an orchestra playing individual sampled notes from a score. Its [README](https://github.com/googlecreativelab/semi-conductor/blob/master/README.md) separates application state, pose, rendering, orchestra and audio modules. We adopt this separation and interaction concept, with an independently implemented interface and engines.

The repository was archived in August 2026 and explicitly warns that its dependencies and QA are outdated. Its [package manifest](https://github.com/googlecreativelab/semi-conductor/blob/master/package.json) uses PoseNet 0.2.3, TensorFlow.js 0.13.3, Pixi.js 4.8.2 and Tone.js 13.3.11. Copying this toolchain would not modernize the product.

Its root [LICENSE](https://github.com/googlecreativelab/semi-conductor/blob/master/LICENSE) is Apache-2.0, while package metadata says MIT. No code or artwork needs copying for this prototype. If copying is introduced later, audit file notices and retain the applicable attribution/license. The README explicitly says that original production audio samples are not included. They must not be assumed available for redistribution.

## Hand tracking and current research

| Source                                                                                                             | Verified contribution                                                                                        | Decision                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) | Browser package, 21 hand landmarks, handedness and video tracking                                            | Start here: a deployable landmark interface rather than full mesh reconstruction. Pin package/model assets and measure on target hardware. |
| [WiLoR, CVPR 2025](https://arxiv.org/abs/2409.12259)                                                               | Hand localization plus transformer-based 3D reconstruction                                                   | Research comparison if hand localization is the measured failure; not a proven faster browser drop-in.                                     |
| [Fast-HaMeR, March 2026 preprint](https://arxiv.org/abs/2603.16444)                                                | Distills HaMeR into lighter backbones                                                                        | Candidate for later evaluation. Reported native experiments are not browser FPS guarantees.                                                |
| [InfiniHand, revised November 2026 preprint](https://arxiv.org/abs/2609.35743)                                     | Streaming world-space hand reconstruction from egocentric video, jointly estimating camera motion            | Recent research, but different camera geometry from a fixed laptop webcam and unnecessary complexity for the initial app.                  |
| [Real-Time Control of a Virtual Orchestra, April 2026 preprint](https://arxiv.org/abs/2604.27957)                  | Skeleton trajectories and hierarchical LSTM estimate conducting phase to control recorded orchestra playback | Supports treating gestures as temporal signals. Its learned model is not required for our bounded rule-based exercise set.                 |

MediaPipe's landmark inference calls are synchronous. A worker and a single in-flight frame prevent inference from blocking controls and prevent stale frame queues. Try GPU execution and recover to CPU when initialization is unsupported. Do not promise the same acceleration backend on every browser.

No additional LSTM/LLM is required. MediaPipe supplies coordinates; deterministic temporal rules supply application commands. Current research informs the boundaries and measurements, rather than requiring the newest model irrespective of fit.

## Musical rules and their limits

[ConductIT basic patterns](https://conductit.eu/study-room/technique/technique-1/basic-beat-patterns/) teaches commonly understood patterns in two, three and four, including differing legato/staccato movement. [Its non-baton hand lesson](https://conductit.eu/study-room/technique/technique-1/1-8-the-non-baton-hand/) allows either baton hand and describes independent cue/dynamic uses. These are conventions, not a universal one-frame gesture dictionary.

[Research on rehearsal dynamics](https://www.frontiersin.org/journals/communication/articles/10.3389/fcomm.2022.986733/full) describes interpretation as contextual. Therefore the prototype distinguishes configured interaction controls from assertions of universally correct conducting technique. A closed hand used as a stop control must be labeled as an app convention, not taught as the only valid cutoff.

[Berliner Philharmoniker on seating](https://www.berliner-philharmoniker.de/en/stories/who-decides-the-seating-arrangement-of-the-musicians-on-stage/) explains that conductors choose layouts according to repertoire, acoustics, blend and visibility. American/German arrangements differ; cue targets must refer to the current stage configuration, never a hard-coded screen side.

## Browser timing and permissions

[Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) provides an audio clock and schedulable nodes. Use that clock for sound, beat indicators and stage activity. Avoid per-frame React updates or setTimeout as the musical clock. [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) supports dedicated-thread DSP when custom processing justifies it; it is not mandatory for ordinary scheduled oscillators or AudioBufferSource playback.

[getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) needs a secure context (localhost or HTTPS) and permission. Camera frames stay on-device; model downloads are network traffic but not camera uploads. Audio must be enabled from an explicit user gesture. Stop media tracks on disconnect/unmount and handle permission denial without breaking manual mode.

## Stack decisions

### ArtCraft and Rust

The likely reference is [storytold/artcraft](https://github.com/storytold/artcraft). Its [development setup](https://github.com/storytold/artcraft/blob/main/_docs/dev_setup.md) identifies a Rust/Tauri desktop application with a Vite/React/TypeScript frontend and native IPC; it is not evidence that every browser-facing feature is written in Rust. [FilmCraft](https://github.com/storytold/filmcraft) describes a native Rust video editor with a WebAssembly browser path. Native media processing and shared native/WASM code are valid reasons to select Rust in that class of product. These are architectural observations, not a verified statement of every author's motivation. Our first release has neither a native desktop shell nor a measured custom DSP bottleneck, so copying that deployment architecture would add a compiler/runtime boundary without proving a performance improvement.

Use Vite, React and TypeScript with a static build, deterministic engines and workers. Server rendering, database, accounts, object storage and Rust services do not solve an initial browser timing problem. Rust/WASM remains a future option for measured DSP bottlenecks. No claim is made that a framework is the most popular for this niche: there is no verified niche adoption survey.

The first prototype uses generated orchestral approximations rather than third-party recordings. Its three short built-in arrangements live in `src/score.ts`; the stage uses animated SVG instrument sections. This makes the complete camera-to-sound loop reviewable without waiting for sample licensing or Blender asset production. MediaPipe model/WASM preparation is local; document their upstream source/license independently of the original application code.

Blender is deferred. A procedural stage provides immediate visual feedback. Later, [GLB/glTF models loaded by React Three Fiber](https://r3f.docs.pmnd.rs/tutorials/loading-models) replace stage actors. Blender is an authoring/export tool; users do not install it and no live Blender connection is needed.

## Evaluation required before stronger claims

- Capture inference duration and tracking confidence separately from UI FPS.
- Measure motion-to-audible-output end to end; do not subtract device or Bluetooth latency from the user's experience.
- Test left/right handedness, mirrored preview, occlusion, camera removal and background-tab behavior.
- Separate deterministic synthetic landmark tests, fake-camera browser tests and real-person musical validation in reporting.
- A passing test suite does not establish professional conducting pedagogy or photorealistic orchestral sound.
