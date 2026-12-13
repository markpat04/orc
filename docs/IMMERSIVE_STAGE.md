# Immersive rehearsal stage

Revision 2026-12-13. This change makes the orchestra the primary visual experience instead of opening on a dashboard of lesson, camera and mixer panels. It does not change the distinction between a playful Semi-Conductor remix and source-linked conducting study.

## Interaction contract

- Open directly in the immersive application shell, `.app-shell.immersive`.
- The orchestra occupies the viewport. Essential play/pause, camera and current-state controls float over or around it without requiring a dashboard exit.
- **Show score** opens/closes the score panel. **Rehearsal tools** opens/closes mode selection, study guidance and mixer controls. Both are real buttons with `aria-expanded` reflecting panel visibility.
- The shell's `data-panel` records the open panel. The actual `.score-panel` and `.tools-drawer` elements are tested for visibility. Hidden panels must not retain reachable invisible controls.
- The camera video remains mounted for inference but is visually hidden. Opening or closing score/tools must not replace the video element or duplicate its stream. Camera status, cancellation, failure and off controls remain visible without showing raw webcam imagery.
- The same audio engine, transport and stage instance serve the room. Opening panels must not restart sound, duplicate voices or silently change interaction mode.
- Keyboard activation and narrow viewports must retain access to the essential controls and panel toggles. Reduced motion disables decorative movement without hiding controls or changing the musical timeline.

This is a viewport-focused web interface; it does not require native browser Fullscreen API permission. An optional Toggle fullscreen control requests native fullscreen when available. A focused visual layout alone is not proof of improved hand tracking, latency or musical accuracy.

## Upstream rendering evidence

Inspected local reference: Google Creative Lab Semi-Conductor commit [`c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36`](https://github.com/googlecreativelab/semi-conductor/tree/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36).

| Source                                        | What actually exists                                                                                                   | Reuse implication                                                                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `static/textures/spritesheet.png` and `.json` | A 1347×824 texture atlas with a stage, cello, contrabass, viola, violin, string-ensemble instrument and separate bows. | These are 2D sprites, not rigged human performers or Blender scenes. Copying the atlas is artwork reuse and must be attributed accurately. |
| `src/assets/gui-instruments.js`               | Position/orientation data and bow offsets; Google 2019 copyright and Apache-2.0 header.                                | Retain notices if porting the authored layout data. Typed conversion or changed placement is an adaptation, not wholly original data.      |
| `src/scripts/orchestra.js`                    | Pixi renderer; audio-triggered instrument activity, sinusoidal bow/body motion and timeout-ended animation.            | Keep useful note-activity semantics, while using the modern rendering/timing boundary. Copying obsolete Pixi dependencies is unnecessary.  |
| Root `LICENSE` and README                     | Apache-2.0 distribution statement; code files carry Google copyright notices.                                          | Preserve upstream attribution and the complete license for adapted source/assets. Record modifications and exact revision.                 |
| `static/samples`                              | Only `.DS_Store`; production recordings are explicitly absent according to upstream README.                            | An immersive presentation does not make the original audio samples available. ORC sound sources remain separately documented.              |

The atlas metadata identifies TexturePacker, frame rectangles and PNG dimensions; no independent artwork-specific license text was found in those inspected files. Do not infer that texture-packing tool metadata gives additional rights. The upstream root license and attribution are the relevant distribution context. See [upstream migration](UPSTREAM_MIGRATION.md) and [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).

Before this immersive revision, ORC rendered original procedural SVG musicians, stands and instrument shapes. The immersive revision instead adapts the original Google instrument/bow spritesheet and placement data through a new Canvas renderer, with ORC presentation and integration. `THIRD_PARTY_NOTICES.md` now identifies that artwork reuse. The retained Apache license and source/modification notices must accompany it. This stage is 2D sprite-based, not 3D or photorealistic, and the artwork depicts instruments rather than rigged human performers.

## Presentation and sound limits

- Stage activity represents synthesized score playback and section state; it is not motion capture of actual musicians.
- Authored Blender humans, rigging, instrument-specific contact mechanics, realistic fingerings and physically correct bow changes remain separate work unless explicitly implemented.
- Camera imagery being hidden is a presentation decision. On-device processing and network behavior are separate privacy claims; verify them independently.
- The remix's movement-speed, zone and hand-height controls remain play mappings. A larger stage does not turn them into professional cue, dynamics or cutoff assessment.
- Study feedback remains experimental 2D observation with declared manual/self-review topics. No 100% recognition or complete conducting curriculum is implied.

## New browser regression coverage

`e2e/immersive.spec.ts` adds independent coverage without rewriting user-owned `e2e/studio.spec.ts`:

1. Immersive initial state, viewport-sized stage, hidden raw camera and secondary panels.
2. Score and tools buttons expose state, open real contents and close again.
3. Fake-camera lifecycle continues to work while video stays hidden and tracks clear on off.
4. A 390-pixel viewport retains keyboard-accessible toggles and playback with no page-level horizontal overflow.

The initial production-preview run passed all six targeted immersive/rehearsal tests (24.2 seconds), including a running fake camera, synthetic-wrist remix flow, and audible sustained hold/resume. A subsequent visual inspection of the 390-pixel screenshot found mobile stage composition and clipped section controls that the initial assertions did not cover. The mobile section-visibility assertion was strengthened; final verification must rerun after those layout corrections. Passing a fake-camera test confirms browser plumbing, not real-person tracking or professional musical quality. Screenshots and source inspection are required alongside DOM assertions to verify the intended immersive composition.

## Final source review of integration

Source inspected after the layout corrections, without launching concurrent browser tests:

- Mobile section controls now use absolute positioning inside the stage, removing the prior below-canvas clipping path. The Canvas reserves section-control space and vertically centers the scaled composition in the remaining area.
- Stage text uses light foreground colors over the dark scene. Camera controls were moved into the top control area rather than occupying the lower stage; the raw video remains mounted with `visibility: hidden` for inference.
- Score and tools remain one-at-a-time drawers. Score rendering mounts only when opened, deferring the OSMD dynamic import until needed. Opening a panel does not recreate the audio engine or camera stream.
- Both close buttons and Escape route through `closePanel()`, restoring focus to the corresponding stage toggle. Section buttons retain native keyboard activation and descriptive names rather than making the Canvas itself the only interactive surface.
- Mobile tools include a Session review action and review includes Back to orchestra, preserving access when the desktop navigation is hidden.
- The stage renderer loads the attributed local atlas, handles loading failure visibly, caps device-pixel-ratio scaling, cleans up its ResizeObserver/RAF/image listeners, and reduces decorative animation for reduced-motion users.
- The live podium is drawn from actual body/hand observations supplied by the camera pipeline, not a prerecorded animation or invented human rig. Body inference uses a bounded cadence; its lower-frequency or missing observations should not be described as perfect full-body motion capture.
- `NOTICE` and `THIRD_PARTY_NOTICES.md` identify the reused art/layout source and modifications. The notices distinguish original CC0 ORC studies from the separately attributed imported Mozart arrangement.

The new assertions additionally cover loaded atlas state, mobile section visibility and focus return. Final whole-suite production verification is owned by the integration run after these changes; the six-test result above predates the strengthened assertions and must not be presented as their final pass. Physical hand accuracy, real-device end-to-end latency, professional instruction quality and authored Blender performers remain unvalidated/deferred.

## Final integration verification

- 92 unit tests passed across 11 files.
- Production build and strict TypeScript passed.
- All 12 production Chromium browser scenarios passed in 32.7 seconds after layout corrections, including real MediaPipe workers on a synthetic camera, synthetic 33-point body delivery to the stage, automatic start and nonzero Web Audio output.
- Desktop 1440×900 and mobile 390×844 screenshots were inspected. Fixed clipped mobile section buttons, mobile scene centering, foreground text contrast, header interception of camera clicks and close-panel focus restoration.
- Independent source review covered rendering cleanup, responsive controls, reduced motion, atlas attribution and skeleton cadence.
- Physical-person tracking, end-to-end motion latency and professional teacher validation remain untested (#8).
