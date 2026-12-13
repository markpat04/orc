# Prototype delivery tickets

These entries are source bodies for GitHub issues. They define work and acceptance; they are not claims that remote issues already exist. Add issue URLs after successful creation and record validation separately.

| ID     | Title                                                  | Depends on     | Acceptance                                                                                                                                   |
| ------ | ------------------------------------------------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| ORC-01 | Establish research, scope and license provenance       | —              | RESEARCH/SPEC/ARCHITECTURE present; Semi-Conductor assets not assumed redistributable; no universal SOTA assertion                           |
| ORC-02 | Scaffold typed static client and CI                    | ORC-01         | One-command dev server; clean install, typecheck, tests and production build documented and reproducible                                     |
| ORC-03 | Implement deterministic gesture engine                 | ORC-01         | Temporal beats, calibration/handedness, dynamics and published stop/hold rules; tests cover noise and tracking loss                          |
| ORC-04 | Integrate real MediaPipe camera lifecycle              | ORC-02, ORC-03 | Camera permission/retry/cleanup; actual landmarks; bounded inference; user-facing diagnostics                                                |
| ORC-05 | Implement ensemble score and audible transport         | ORC-02         | Four independent string parts; explicit audio enable; play/pause/reset; tempo, dynamics, mute/solo; scheduled voices cancel correctly        |
| ORC-06 | Build procedural stage and synchronized score UI       | ORC-02, ORC-05 | Animated sections follow actual activity; arrangement controls and cursor agree with audio; Blender not required                             |
| ORC-07 | Complete rehearsal flow and local review               | ORC-03–06      | Exercise selection, tutorial, calibration, camera/manual modes, repeat/reset, bounded session summary and local export where supplied        |
| ORC-08 | Verify browser recovery, accessibility and performance | ORC-04–07      | Test camera denial/loss, audio suspension, responsive/keyboard/reduced-motion behavior; report measured vs untested claims                   |
| ORC-09 | Review and publish open-source prototype PR            | ORC-08         | Independent review, corrected findings, README/MIT license/contribution docs, public repo/issues, CI and reviewable PR; actual URLs recorded |

## Parallel work plan

- Research/spec/license work can run alongside scaffold setup.
- Gesture engine and audio/score engine can proceed independently once their boundary is agreed.
- Stage/UI consumes snapshots and commands instead of modifying either engine.
- Integration and independent review follow each meaningful increment; browser/end-to-end validation follows integration.
- Do not let concurrent workers edit the same files. Integration owner resolves API contracts and runs the complete build.

## Review checklist

- [ ] Camera frames stay local and all media/worker resources are released.
- [ ] There is no per-frame React render dependency in musical timing.
- [ ] Repeated starts do not create duplicate voices/transports.
- [ ] Pause/reset/mute suppress already scheduled output as intended.
- [ ] Lost/reacquired hands do not create a beat or unexpectedly resume playback.
- [ ] Handedness and mirrored preview do not invert section targets.
- [ ] Every visible action works or is explicitly disabled with a reason.
- [ ] Sound/score/model licenses and dependency pins are documented.
- [ ] Automated, synthetic and physical-hardware evidence are distinguished.
- [ ] Real camera accuracy or professional teaching quality is not claimed without a corresponding test.
