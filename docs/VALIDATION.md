# Verification evidence

Date: 2026-12-13 (Asia/Bangkok). Environment: Windows, Node 24.12.0, Chromium 160 (Playwright). This is a functional prototype with bounded app-defined gestures, not certified conducting instruction.

## Passed

- `npm test`: 35 unit tests across gesture, notation, audio, transport, and camera lifecycle.
- `npm run build`: strict TypeScript and optimized static build.
- Production browser suite: 6 tests passed, including actual Web Audio analyser signal above 0.001, score/mixing/transport/export, real MediaPipe inference on fake camera frames, camera permission denial, runtime loading failure, cancellation during audio initialization, modal Escape, stage keyboard selection, and studio/review camera cleanup.
- Package audit: zero known vulnerabilities reported at execution time.
- Dependencies locked to exact versions; model SHA-256 checked during asset preparation.

Real model inference on synthetic camera frames verifies the executable camera/worker/WASM path. It does not verify positive hand recognition or conducting accuracy with a physical person.

## Review corrections

Independent review identified and integration corrected stale video ownership on navigation, Space bubbling from SVG controls, modal focus containment, camera async cancellation, runtime worker failure cleanup, Tasks Vision handedness convention, first-beat default tempo, cursor stepping ahead, immediate section muting, sustained-note expression, and bounded phase correction. Regression tests cover engine and browser paths where practical.

## Performance and limitations

Audio-clock scheduling uses a 70-ms lookahead and 20-ms timer. These are settings, not measured end-to-end motion latency. Hand/score phase correction is bounded to 0.12 beat; it does not predict preparation timing or cancel every already-scheduled onset. Long sustained note durations retain their scheduled duration when tempo changes; future notes follow the updated tempo.

The notation library is loaded separately (~386 KB gzip); Vite reports its large standalone chunk. Model/WASM assets are prepared locally and only requested for camera initialization. Fonts are self-hosted. No camera/video upload or cloud persistence is implemented.

Pending external validation: real physical webcam with varied users/lighting, wired and Bluetooth audio latency, teacher feedback, Safari/Firefox coverage, long-duration memory profiling, and listening quality. No universally fastest/smallest/best-model claim is made.

## Continuous playback / responsive check

Stable production playback ran for 62.425 seconds, with 12 samples showing active playback and nonzero audio output. Output peak after pause/reverb decay was 0. No page errors occurred. Widths 1440, 1024, 768, 390 and 320 had no horizontal document overflow. The coarse Chromium heap estimate stayed at 20.5 MB across samples; this is not a leak proof or long-duration profile. Machine-readable evidence is in `browser-verification.json`; screenshots are generated under ignored `output/playwright/`. Do not infer physical-camera accuracy from this report.
