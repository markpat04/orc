# Wrist timing and written orchestra

The default **Conduct** mode follows observed wrist timing. It does not derive tempo from movement distance, map hand height to loudness, invent notes from gestures, or stop simply because a hand is still. Source-linked **Study** and the attributed Google **Semi-Conductor remix** remain separate interaction modes.

## Controller contract

`WristConductor` in `src/wrist-conductor.ts` exposes:

```ts
new WristConductor({ handedness, meter, initialBpm, aspectRatio });
controller.configure(partialConfiguration);
controller.reset();
const observation = controller.process(visionResult);
```

`process` consumes actual normalized camera coordinates and monotonic timestamps. It returns `tracking`, `bpm`, `tempoReady`, `label`, `events`, `confidence`, `dynamics`, `beatIndex`, `reference`, `pulseStyle`, `referenceAgeMs`, and `referenceFresh`. Confidence is a source-availability heuristic, not a calibrated probability of musical correctness. The constant dynamics field is compatibility data; Conduct mode preserves manual expression.

- The selected Hand Landmarker wrist (`hand[0]`) is primary. No finger shape or complete 21-point skeleton is required by the timing algorithm.
- Pose wrist 15/16 may substitute only with sufficient visibility and an observation age of **150 ms or less**. Cached calibration geometry never supplies a wrist position.
- Confident shoulders 11/12 and the selected elbow 13/14 establish a translated, rotated and scale-normalized reference. Horizontal coordinates are corrected using the actual image aspect ratio, with 4:3 as the configured fallback.
- A previously observed shoulder basis may be retained for **750 ms maximum** when pose inference is slower than hand inference. This is a held coordinate reference, not a newly observed body pose. `referenceFresh=false`, `referenceAgeMs`, and the live label identify its age. After expiry, a safe rebase to wrist-only coordinates preserves musical count without treating the coordinate change as a beat. Tracking loss clears this context.
- Changing between Hand and Pose wrist centers also rebases the trajectory, preventing model offset from becoming an ictus.

Filtering is causal, with an approximately 12–20 ms engineering time constant. Relative displacement thresholds, corner candidates, a 260 ms refractory interval, finite-coordinate guards and jump rejection suppress jitter and duplicate rebound events. These constants are implementation choices requiring real-user evaluation, not rules of conducting.

## Preparation, pulse and tempo

The implemented entrance exercise begins on beat one: relative upward preparation followed by a downward stroke and rebound can emit `start` and the first `beat`. It does not require a fixed hand height or an open palm. The corner timestamp belongs to the preceding camera sample; the following frame confirms the rebound. Tracking reacquisition alone cannot restart playback without a new preparation.

In three and four, repeated vertical pulses can control tempo without following a drawn template. Meaningful lateral movement enables the corresponding basic-pattern convention. Two follows the selected down/up two-beat convention. A two-beat figure and one-beat vertical pulses can be geometrically ambiguous; the system cannot infer every intended conducting unit from the same path.

Tempo uses a trimmed mean of recent accepted **ictus time intervals** (discarding extreme values once enough intervals are available), bounded to the supported 40–180 BPM range. Larger and smaller gestures with the same period must retain the same tempo. The first entrance uses the reference tempo; measured tempo becomes ready after successive observations. The transport uses `AudioContext.currentTime` for sound scheduling and applies bounded phase correction with observed latency. This does not constitute a measured guarantee of end-to-end latency or exact ensemble response.

The conducting patterns are based on [ConductIT basic beat patterns](https://conductit.eu/study-room/technique/technique-1/basic-beat-patterns/); its [starting on other beats](https://conductit.eu/study-room/technique/technique-2/starting-on-beats-other-than-1/) material explains why preparation depends on the entry. [Stopping the Sound](https://conductit.eu/study-room/technique/technique-1/stopping-the-sound/) describes varied releases, so Conduct does not impose a fist cutoff. The application's trajectory detector is an experimental engineering implementation, not an automated substitute for a teacher.

## Written sound and visual performers

The original Festival Overture study contains sixteen written sections: two violin groups, viola, cello, bass, flute, oboe, clarinet, bassoon, horn, trumpet, trombone, tuba, timpani, percussion and harp. The selected score determines every note and instrument. Muting, solo, section level, articulation and expression modify that written playback. The four-part string studies keep their own instrumentation; selecting one must not silently expand it to sixteen parts.

MusicXML export includes the actual written parts, appropriate clefs, durations and explicit concert-pitch labels where necessary. Sound is synthesized by the local audio engine; a full set of realistic commercial orchestral samples is not bundled. Stage animation follows musical activity and playback state.

The 3D revision loads `public/models/orchestra.glb`, generated in Blender by `scripts/blender/build_orchestra.py`. The generator and [asset documentation](../scripts/blender/README.md) describe original CC0 geometry: a floating castle terrace, a silver-haired fantasy conductor and 34 seated musicians across sixteen sections. The editable source is `assets/blender/orchestra.blend`. The browser renders the exported GLB, not a live Blender connection. Avatar retargeting uses a separate shoulder-relative pose adapter and fixed-length two-bone arm IK; its presentation smoothing does not feed back into beat detection. Loading a human model and posing its arms are separate from reproducing correct bowing, fingering or professional instrumental technique. Those details are not validated by the gesture or audio tests.

The camera pipeline uses [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) and [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker). Pose Full is the intended current model, with the actual downloaded model recorded by the asset manifest. Pose and hand estimates have different failure modes; neither supplies guaranteed motion-capture accuracy. Skeletal overlays must retain source timestamps and must not display held calibration geometry as a fresh detected skeleton.

## Verification and remaining limits

Unit regressions cover basic 2/3/4 figures with both hands, vertical pulse flexibility, equal-period large/small gesture tempo, aspect ratio, body translation/scale/roll, jitter, jumps, tracking loss, model-source changes, and 30 FPS hands with 180/350 ms body cadence plus one missed pose. The slow-pose regression first reproduced zero accepted beats before the bounded reference fix.

`e2e/wrist-orchestra.spec.ts` explicitly selects Festival Overture, requires the actual GLB renderer to load with 34 players, starts from a 140 BPM reference and feeds 100 BPM synthetic wrist intervals. It checks that playback starts, output waveform is nonzero, measured tempo changes, the retargeted avatar wrist moves, hidden video remains mounted, tracking loss pauses safely, and a new preparation is required after recovery. A second test checks sixteen-part controls and downloaded MusicXML, then returns to four-part strings. These tests verify browser plumbing and deterministic synthetic inputs; they do not validate a real person's conducting, realistic orchestral timbre, anatomical retargeting accuracy, or an unmeasured production frame-rate claim. Passing unit tests alone does not establish that these browser tests passed; keep the recorded browser run outcome with the final validation evidence.

Held shoulder context cannot compensate for body motion that happens after the most recent pose measurement. Perspective, occlusion, another person in frame, diagonal gestures, unusual rebounds, mixed/subdivided meters, expressive releases and articulation interpretation remain limitations. No 100% recognition or universal gesture vocabulary is claimed.
