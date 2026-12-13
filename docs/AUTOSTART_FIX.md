# Visible movement did not start playback

The user reported visible hand skeletons but no musical response. Inspection found two independently blocking conditions: Remix required an explicit successful calibration, and every input gap above300ms cleared all movement windows. A400ms/frame camera could therefore never accumulate a start or tempo estimate. The failing low-FPS regression was observed before the fix.

## Changes

- Remix estimates interaction scale automatically after at least three continuous two-wrist observations over600ms. This is an interaction-scale estimate, not anatomical T-pose calibration. No calibration click, high-palm dwell, or fist password is required.
- Continuity tolerates up to1800ms between valid observations, matching the application's tracking-loss grace. Explicit loss still clears stale motion and recovery never invents a start on its first frame.
- MediaPipe Pose Lite supplies real body wrists when hand detections omit a side or duplicate handedness labels. Only finite, visible, on-screen wrists are accepted. Study still uses actual21-point hand landmarks; fingers are never fabricated.
- The UI reports left/right detection explicitly and shows actual fallback wrist circles. The manual-calibration requirement and button are removed from the Remix start path.
- Optional pose initialization/fallback failure leaves hand tracking available. Model assets and SHA-256 are pinned in the preparation script.

## Evidence

Unit regression originally failed because a2.5-FPS sequence never emitted start; it now detects movement and tempo. Tests cover automatic scale estimation with few frames, missing wrists, frame loss and body-wrist validation. Browser integration starts from injected wrists without any manual calibration and continues through body-only observations. Real Hand+Pose WASM/GPU initialization on synthetic camera video succeeds on the local dev server; it is not a claim of physical-person accuracy.

Run `npm run assets` when updating an existing checkout so the local Pose Lite asset is available. Reload a previously open tab to load the changed worker and UI.
