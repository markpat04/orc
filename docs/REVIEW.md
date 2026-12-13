# Independent integration review

Reviewed 2026-12-13. This review covers source and specification consistency, not a claim of physical-camera or professional musical validation. Implementation may change after this review; rerun checks against the final commit.

## Findings and disposition

| Severity | Finding                                                                                                                                                                     | Disposition                                                                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | Switching from studio to review unmounts the video/canvas while CameraTracker retains the old video element. Returning can show a blank preview with camera state still on. | Reported to integration owner: stop camera before leaving studio or preserve the same mounted video element. Requires regression coverage.                                                         |
| Medium   | Space on a selectable SVG section bubbles to the application-wide playback shortcut because only native input/button targets are excluded.                                  | Reported: respect defaultPrevented and interactive ancestors, so section selection cannot unexpectedly start sound.                                                                                |
| Medium   | Stage German-inspired ordering originally disagreed with the cue remapping in App.                                                                                          | Fixed in Stage: violin, cello, viola, bass from left to right. Bass stays behind the right-side strings. This is a four-section learning arrangement, not a complete traditional German orchestra. |
| Medium   | Modal autoFocus alone does not trap focus, and the document key handler ignores dialog Escape.                                                                              | Reported: add focus containment, Escape dismissal and focus restoration.                                                                                                                           |
| Low      | Event notebook/export was called replay in planning, but source currently provides a descriptive event history and JSON report.                                             | Clarify delivery wording; no recorded video, deterministic sound replay or persistent history should be claimed.                                                                                   |
| Low      | Small-viewBox section labels shrink substantially on phones.                                                                                                                | Increased mobile SVG label sizing. Full text remains available through button names and the mixer. Screenshot validation remains necessary.                                                        |

## Positive checks from source

- MediaPipe inference is isolated in a worker with one in-flight frame; transferred bitmaps are closed.
- Camera cancellation checks ownership and releases tracks after delayed permission completion.
- Transport uses AudioContext time, a bounded scheduler horizon, explicit pause/reset and missed-note backlog protection.
- Original short score data and generated timbres avoid assuming Google production recordings are licensed for reuse.
- Stage is procedural SVG with independent section selection, muted states, keyboard activation and reduced-motion support; no authored Blender assets or live Blender process is implied.
- Handedness, sensitivity and app-defined gesture controls are exposed to users. The guide distinguishes these from universal conducting correctness.
- Session events are bounded and local. Export excludes camera video.

## Remaining evidence to collect

- Run final typecheck/build/unit tests after all concurrent changes land.
- Browser test playback, pause/reset, all section controls, score/range changes, dialog keyboard behavior and stage keyboard selection.
- Check 1440, 1024, 768 and 390 widths for clipping/overflow and readable controls.
- Test denied permission, model initialization failure, camera cancellation, hand loss/reacquisition and studio/review switching.
- Distinguish fake-camera tests from actual physical webcam/hand detection. Synthetic frames alone cannot establish gesture accuracy.
- Real audible output, end-to-end motion latency and extended rehearsal require named hardware and recorded measurements. Do not turn target FPS/latency into measured claims.
- The gesture engine does not phase-lock every musical beat to the user's hand or validate a full 4/4 trajectory. It estimates tempo from down/up movement within the documented app vocabulary. State that limitation in release notes.

## Final disposition

All source findings above were corrected before the release commit: navigation stops camera resources, keyboard events respect interactive targets, modal focus is trapped/restored, async camera starts and calibration cancel safely, and transport applies bounded phase correction. Physical-user/teacher validation remains tracked in issue #8. See VALIDATION.md for actual test evidence.
