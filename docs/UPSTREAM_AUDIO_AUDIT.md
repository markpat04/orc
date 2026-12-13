# Semi-Conductor: source audit and reuse plan

Audit date: 2026-12-13. Read the actual checkout at `.local/semi-conductor`, commit
`c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36`.

Primary source: [Google Creative Lab / semi-conductor](https://github.com/googlecreativelab/semi-conductor/tree/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36).
This document describes source behavior and concrete porting decisions. It does not infer
how professional conductors should communicate.

## What the original really does

| Module               | Actual behavior                                                                                                                                                                                | Reuse recommendation                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pose-controller.js` | PoseNet body skeleton → five timed wrist measurements → movement-derived tempo; wrist midpoint selects instrument group; highest wrist height sets velocity; stationary wrists pause transport | Port the numerical rules into a stateful TypeScript compatibility controller fed by current landmarks. Keep these mappings named as the upstream interaction mode.              |
| `smoothing.js`       | Pose-coordinate exponential smoothing, optional jump rejection, scalar exponential smoothing                                                                                                   | Port the formulas, but make memory per controller/per signal and reset on camera/session changes.                                                                               |
| `audio-player.js`    | One Tone Sampler and Tone Part per score track; scheduled note playback with tempo-scaled duration, global gesture velocity and instrument-group gating                                        | Reuse the score-driven architecture and its explicit duration rule. Modernize the API/lifecycle and supply a separately licensed sound bank or the existing synthesis fallback. |
| `helpers.js`         | Geometry, mean absolute successive differences, largest-range hand selection, tempo ↔ beat duration, miscellaneous DOM helpers                                                                 | Port small pure numerical functions actually used by the compatibility controller. Avoid importing all legacy helpers.                                                          |
| `config.js`          | Numerical interaction settings, audio effects, zones, PoseNet options                                                                                                                          | Preserve the interaction defaults in a named compatibility preset; normalize pixel dimensions. Replace obsolete runtime options.                                                |
| `assets/song.json`   | The included custom Mozart arrangement in five tracks                                                                                                                                          | Reuse the actual score with provenance. Preserve all simultaneous and sixteenth-note attacks.                                                                                   |
| `orchestra.js`       | PIXI sprites; a note callback triggers sinusoidal bow/body movement for that instrument                                                                                                        | Reuse the note-event-to-animation contract. Port sprite assets/rendering separately if desired; no Blender runtime is involved.                                                 |

## Exact control formulas and settings

Sources: [pose-controller.js](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/pose-controller.js),
[helpers.js](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/helpers.js),
[config.js](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/config.js).

1. Calibration looks for wrists approximately level with shoulders and elbows (50-pixel
   tolerance), inside a 600-pixel-wide frame. It records wrist-to-wrist distance as `armspan`.
2. `detectTempo()` collects five samples at 50 ms spacing and resolves just after 250 ms.
   Each value is the wrist's **distance from image origin**, not the full traveled path.
3. Of the two sampled arrays, `arrayWithLargestVariation()` chooses the hand with the larger
   `max - min` range. This is not a handedness/dominance classifier.
4. `averageDifference = sum(abs(d[i + 1] - d[i])) / (count - 1)`.
5. `bpm = averageDifference / intervalMs * 60000 / (armspan * 0.4)`.
6. Tempo scalar smoothing is `previous * 0.8 + current * 0.2`; capped at 200 BPM.
   This measures movement speed mapped onto BPM; it does not identify individual beat ictuses.
7. `getHandZone()` averages the wrists' horizontal positions. On the 600-pixel reference:
   - x between 0 and 260: violin + string ensemble 1;
   - x between 260 and 340: all five tracks;
   - x between 340 and 600: viola + cello + contrabass.
8. `getNormalisedHeight()` returns `1 - min(leftWristY, rightWristY) / 500`.
   This is an explicit original interaction mapping; it should not be described as a universal
   rule of conducting.
9. Motion checks run every `beatLengthMs * 0.4`. Both wrists moving less than `armspan * 0.08`
   between checks calls pause; motion resumes playback and sets `playedFirstNote`.
10. Low overall pose confidence calls stop/pause. The separate `handsVisible()` score check
    exists but is commented out in calibration and is not called by the main conducting loop.

The original applies `flipHorizontal: true` and includes its own note about inverted wrist
names. Do not carry this workaround into Tasks Vision blindly: adapt raw input coordinates,
the detector's current subject-relative labels, and CSS mirror display separately.

## Audio and score details

Source: [audio-player.js](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/scripts/audio-player.js).

- `Tone.Part((time, note) => ...)` supplies the scheduled audio time to
  `sampler.triggerAttackRelease(note.name, duration, time, velocity)`.
- Note duration is `note.durationSeconds * startingBpm / max(currentBpm, 40)`, clamped to
  0.05–6 seconds.
- Velocity uses the current global gesture value, clamped to 0.1–1. The per-note velocity in
  the supplied score is not used by that callback.
- Changing active groups affects subsequent note attacks. It does not immediately stop or
  remix voices already sounding.
- Effects: shared gain 0.3, JCReverb wet 0.2, Reverb decay 3 / wet 0.3.
- `stop()` pauses Tone Transport; `restart()` stops it and resets starting tempo.
- Existing note envelopes are not retimed by the original callback after their attack.
- Visual animation is triggered in the same callback, but does not receive the scheduled
  audio time. A modern port should carry the audio timestamp to visual rendering.

### The available arrangement

Source: [song.json](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/src/assets/song.json).

Measured directly from JSON:

| Track             | Note events |
| ----------------- | ----------: |
| violin            |         145 |
| string ensemble 1 |         198 |
| viola             |         120 |
| cello             |         122 |
| contrabass        |         116 |
| **Total**         |     **701** |

Header: `PPQ: 480`, `bpm: 130.00013000013`, meter `[4, 4]`, title _Eine Kleine Nachtmusik_.
Duration: 42.461496 seconds = approximately 92 quarter-note beats = 23 bars.

**Important porting constraint:** onsets include quarter-beat positions (sixteenth notes).
The maximum deviation from a half-beat grid is 0.25 beat; deviation from a quarter-beat grid
is below `2e-13` from floating point arithmetic. A scheduler that advances only in 0.5-beat
steps silently drops valid attacks from this arrangement.

Convert input seconds once using `beat = timeSeconds * sourceBpm / 60`, and convert durations
the same way. Use tolerance when comparing float-derived onsets. Prefer an event cursor over
grid scanning for future imported MIDI; a 0.25-beat grid is sufficient for this particular file.
Keep same-time chords as distinct events. If adapting five tracks into four UI sections,
explicitly map `string ensemble 1` into violin and `contrabass` into bass, without losing
events. Alternatively extend the section model to represent all five tracks.

Implemented adaptation: `src/upstream/semi-conductor/song.ts` retains all 701 events from
all five source tracks. `string ensemble 1` shares the violin section bus, so the five source
tracks play through four synthesized section buses. No notes are omitted; the absent original
samples mean the original timbres are not reproduced. The adjacent unmodified JSON preserves
source provenance. The transport now uses an event cursor rather than a half-beat grid;
regression tests verify every retained event, including sixteenths and simultaneous chords,
reaches the audio clock at the source time. The arrangement is selectable in `PIECES`.

### Why the original does not sound after cloning alone

The repository includes `samples.json`, which names sample paths. It does **not** include the
original orchestral note recordings. `static/samples` contains only a tracked `.DS_Store`.
`assets/applause.mp3` exists, but is not an instrument bank.

The [upstream README](https://github.com/googlecreativelab/semi-conductor/blob/c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36/README.md)
explicitly states that the original samples are not included and suggests Sonatina Symphonic
Orchestra or self-recorded replacements, subject to their licenses. The sound-library terms
must be reviewed separately before distributing sample files to browsers. Keeping the current
local synthesis fallback makes the port runnable without pretending these are original samples.

## Modernization work required, not blind dependency upgrades

The checkout pins PoseNet 0.2.3, TFJS 0.13.3, Tone 13.3.11, PIXI 4.8.2 and Parcel 1.x.
The README declares the project archived and not recently QA-tested.

Concrete issues in the inspected source:

- `config.posenet.algorigthm` is misspelled; controller reads `algorithm`, so the single-pose
  branch is not selected by that key.
- `getHandZone()` uses strict inequalities. Exactly-on-boundary/outside values can produce
  `undefined`, then `setInstrumentGroup()` dereferences `config.zones[undefined]`.
- Scalar `smoothNum()` holds module-global state and is used for both tempo and pose-renderer
  radius. A TypeScript port should isolate smoothing channels and instances.
- Coordinate smoothing also keeps module-global history. Reset history on tracking loss and
  recalibration rather than blending a new session with an old pose.
- Five delayed timers read mutable `this.pose`; replace them with a bounded timestamped window
  of actual detector results and test the intentional timing change.
- Stationarity based on two endpoint snapshots can miss intervening motion. If modernized to
  cumulative movement, record that as an intentional change from original behavior.
- `totalMeasures` divides by four even though `Tone.Transport.timeSignature` is configurable.
  Derive progress from actual meter and score position.
- Tone Parts, effects, scheduled timers, RAF loops and inference resources have no complete
  disposal path. Keep the current explicit session ownership/worker cancellation fixes.
- `easeInOutQuart(x)` references an undefined `t`; do not copy unused legacy helpers.

## Recommended concrete reuse order

1. Vendor the small relevant upstream files or derived functions with original copyright and
   Apache-2.0 notice. Record this exact upstream commit and modifications.
2. Implement a compatibility controller using the upstream formulas above, with typed data,
   per-instance smoothing, explicit calibration and bounded frame history.
3. Wire its outputs to tempo, velocity and active section groups. Keep compatibility mappings
   visibly distinct from pedagogical assessment rules.
4. Import the real supplied arrangement, retain every event and test event counts/timing.
5. Reuse the original note-event animation architecture. Keep the current local synth backend
   while instrument recordings are absent; add a licensed sampler backend independently.
6. Preserve the modern audio-clock scheduler, cancellation, live mixer and explicit hold
   controls. They solve lifecycle/rehearsal concerns absent from the inspected original.
7. Regression-test controller trajectories and the 701 imported note events; browser-test
   sound output, pause/resume, camera teardown, and visual/audio timestamp alignment.

## License/provenance observation

Repository `LICENSE`, README and individual JavaScript file headers specify Apache-2.0.
The old `package.json` says MIT, which conflicts with those primary license documents; do not
relabel copied upstream code as MIT on that basis. No upstream `NOTICE` file was present in
this checkout. Preserve the copyright/license text and document modifications in the derived
distribution. Replacement sound recordings need their own provenance and redistribution rights.
