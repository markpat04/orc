# Upstream port and training review

The previous prototype remains the baseline. This revision responds to the request for actual Semi-Conductor code reuse while keeping evidence-based conducting study separate.

## Implementation

- Ported actual Apache-2.0 helper/smoothing/motion-control functions into typed, per-session modules under `src/upstream/semi-conductor/`.
- Imported all 701 original score events; five source tracks share four section buses. Event-driven scheduling preserves sixteenth-note onsets and simultaneous notes.
- Modern camera acquisition remains in a worker. Both wrists feed the ported controller. Explicit arm-span calibration replaces the original shoulder/elbow T-pose test, which hand-only tracking cannot perform.
- Added meter-specific 2/4 and 3/4 studies, chord-safe MusicXML, manual section gain/articulation, and actual sustained hold/resume with score-time freeze.
- Default Remix mode uses original speed/zone/height/stillness mappings. Study has seven sourced lessons, with only preparation/pattern receiving experimental 2D observations. It does not infer expression or classify all real conducting gestures.

## Review corrections

- Shared diagram coordinates and trajectory tests prevent a diagram/evaluator direction mismatch.
- Resume remains enabled while held. Held time stays fixed through tempo changes and stale callbacks.
- Missing-hand input cannot arm a study. Calibration is cancelled when modes/reset change, and a camera-off clears calibration.
- Motion-only reset preserves arm span and tempo, avoiding unnecessary recalibration after manual pause/reset.
- Original's speed proxy is never advertised as real beat recognition. No artificial fist/high-palm controls remain in the default controller.
- Sources, Google copyright, modification notices, exact revision and full Apache license are retained. Original production sound recordings are absent and not claimed.

## Verification

Final local runs: 78 unit tests passed; nine production Chromium browser scenarios passed; TypeScript/build passed. A real Web Audio analyser confirmed sustained sound beyond the original note duration during hold, and resume advanced the score again. Separate injected-wrist tests verified actual application calibration/start/zone/stop integration without fist or high-palm passwords. These fixtures are explicitly synthetic. Unit tests cover original formula parity, boundary corrections, calibration and recovery, diagram trajectories, audio lifecycle/hold/retiming, all upstream score events and exact event scheduling. Browser tests exercise real MediaPipe on synthetic camera frames, separate injected-wrist integration, sustained real audio through hold, meter/section controls and error recovery.

Synthetic input does not validate a person's technique. Current hardware/teacher-validation limits in `VALIDATION.md` and issue #8 remain applicable. Original speed normalization is adapted from 600×500 pixels to camera-normalized coordinates, and the BPM cap is 180 rather than upstream 200; this is a documented modernization, not bit-identical reproduction.

Continuous stable-production playback: 62.392 seconds, twelve nonzero output samples, zero output after pause/reverb decay, no page errors, and no document overflow at 320/390/768/1024/1440px. Coarse Chromium heap samples stayed at23.1MB; this is not long-duration memory certification. See remix-browser-verification.json and images/remix.png.
