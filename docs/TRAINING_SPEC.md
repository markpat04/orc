# Training-mode specification and issue plan

Revision 2026-12-13. This extends the existing prototype toward authentic conducting education. It defines intended work, not a declaration that the work is implemented. Evidence keys refer to [CONDUCTING_EVIDENCE.md](CONDUCTING_EVIDENCE.md).

## Product contract

Keep **Explore** for explicit app controls and add **Training** for source-linked lessons, score-aware observations and review. Training must never require the current high-palm dwell, fist dwell or screen-quarter pointing as universal technique. It must never claim all conducting is captured or 100% correctly assessed.

Every lesson shows:

1. Musical objective and score context.
2. Source link and accepted alternatives.
3. What the camera observes and what remains unassessed.
4. Demonstration/diagram, named conductor perspective and handedness.
5. Practice with sound and optional visual guide.
6. A descriptive result: observed, partly observed, insufficient tracking, or teacher review needed.

Exact thresholds are engineering defaults, not quotations from pedagogy. They remain configurable and visible in a developer rubric.

## Curriculum coverage matrix

| Strand                 | Required lessons                                                                                          | Camera-ready bounded exercises                                    | Needs broader sensing or expert review                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Foundations            | Posture, baton/bare hand, beat plane, ictus/rebound, hand independence                                    | Handedness, calibrated movement frame, timing-hand consistency    | Grip pressure, tension, side-view visibility, ergonomic judgment            |
| Pulse and pattern      | In 1; simple 2/3/4; compound 6/8, 9/8, 12/8; five/six; irregular/mixed grouping                           | Selected pattern order, pulse intervals and declared subdivisions | Best pattern/grouping for a real ensemble and musical interpretation        |
| Entries                | Preparation, starts on each beat, pickups, offbeat entries, passive/active preparation                    | Selected entry-beat trajectory and anticipation window            | Breath/gaze quality, instrument-specific preparation and ensemble readiness |
| Releases               | Prepared cutoff, short-note ending, either/both hands, sectional release                                  | Score-window closing-motion observation and cessation timing      | Character and effect on actual players                                      |
| Sustaining             | Fermata with gap, simultaneous preparation, no-cutoff continuation, held rests                            | Annotated hold state and selected re-entry method                 | Tasteful duration and acoustic response                                     |
| Expression             | Legato/staccato, tenuto/marcato, accents/sforzando, dynamics/subito/balance                               | Relative continuity/impulse/size metrics in assigned excerpts     | Tone, balance and stylistic effectiveness                                   |
| Time flexibility       | Accelerando/ritardando, rubato, new-tempo preparation, meter transitions                                  | Trend of beat intervals and declared transition target            | Appropriate amount and location of expressive time                          |
| Ensemble communication | Cues, attention, gaze/breath, successive cues, soloist accompaniment                                      | Declared hand-cue target and timing proxy                         | Actual gaze, listening, trust, soloist responsiveness                       |
| Musicianship           | Score reading, transposition, aural image, error detection, rehearsal planning, historical interpretation | Reading/listening/self-reflection tasks independent of camera     | Rehearsal leadership, artistic judgment and live ensemble results           |

Only mark a row or lesson implemented when the lesson data, response path and verification exist. Exposing an article link is curriculum reference coverage, not an interactive skill implementation.

## Lesson and score data

```ts
type AssessmentMode = "observable-metric" | "self-review" | "teacher-review";
type Lesson = {
  id: string;
  title: string;
  sources: { url: string; principle: string }[];
  prerequisites: string[];
  meter: { numerator: number; denominator: number; grouping: number[] };
  pulseUnitQuarterBeats: number;
  entryQuarterBeat: number;
  preparationQuarterBeats: number[];
  hand: "left" | "right" | "either";
  style: "legato" | "staccato" | "selected-other";
  assessmentMode: AssessmentMode;
  observableMetrics: string[];
  unassessedAspects: string[];
  acceptedAlternatives: string[];
};
```

Extend score events with meter changes, pulse/subdivision groupings, entry offsets, cue target/entry, release windows, dynamics/articulation, phrase boundaries and fermata policies. Preserve quarter-note beat units internally and explicitly convert the chosen conducting pulse; dotted-quarter BPM and quarter-note BPM are not interchangeable.

Do not add unsupported options to a menu: every exercise needs matching notation, sound events and evaluator configuration. Use original exercises or separately licensed score/recording material; citations do not grant redistribution rights.

## Deterministic evaluation algorithms

These are engineering designs inferred from the principles, not algorithms prescribed by the teaching sources.

### A. Coordinate and quality layer

- Keep camera, selfie-preview and conductor-centric coordinates distinct. Mirror horizontal tests for a left-hand lesson, not by accidentally mirroring twice.
- Calibrate comfortable origin, horizontal reach, beat plane and scale from a deliberate setup sequence. With body landmarks, normalize to shoulder span; with hand-only input, disclose the narrower reference.
- Estimate position/velocity with timestamp-aware smoothing. Detect occlusion, identity changes and insufficient displacement. Suspend evaluation rather than invent missing beats.
- Preserve raw metrics separately from calibrated classifications. Confidence must describe evidence quality; do not assign a constant 0.9 merely because 21 points exist.

### B. Pattern and pulse layer

- Selected meter chooses an ordered FSM. In right-hand simple three, observe down → outward → return/up; in four, down → inward → outward → return/up. Two must distinguish its gestures rather than count both halves of one rebound as separate cycles (C2/C12).
- Detect ictus candidates through direction change, local impulse or trajectory progression depending on selected style. Accept a lateral continuation for legato (C13); avoid a mandatory vertical bounce detector.
- Use spatial hysteresis, minimum intervals, cycle completion and plausible time windows to reject tremor/rebound duplicates. Tune tolerances with annotated examples.
- Report pattern-sequence agreement and interval variation separately. A circular or incorrect trajectory at the right BPM does not earn a pattern pass.
- Subdivision maps identify big beats and subbeats. Changing grouping must not silently double musical BPM.

### C. Preparation and entry

- Score specifies upcoming entry and preparatory region. Detect departure, directed impulse and return toward the expected ictus/entry plane, rather than a stationary high hand.
- Estimate entry from the time structure of preparation, then compare with the selected exercise. Support entrances other than beat one and declared extra passive preparation where needed (C1/C11).
- Distinguish prepare, predicted entry and observed ictus. Sound scheduling may require bounded prediction; expose estimated timing error and do not pretend inference/speaker delay is absent.

### D. Release and fermata

- Enable release recognition only in a declared exercise/window or an explicit free-performance mode. A selected circular closing exercise can use accumulated turning angle plus terminal settling; its threshold is configurable and not “the only correct cutoff.”
- Transport represents sustained sound independently from advancing score time. A fermata freezes musical progression while designated voices sustain; ordinary pause/cutoff releases them.
- Model `approaching → holding → optional-release → preparation → continuing`. Support separate release/preparation, simultaneous actions and continuation without cutoff (C6). Repeated preparatory beats must not duplicate score notes.
- Stillness outside a fermata can mean other things. Tracking loss is a technical pause and must be labeled separately.

### E. Expression and cues

- Relative trajectory expansion/energy and smoothness can be measured over a phrase, compared against a user/exercise baseline. It does not imply a universal loudness value (C7).
- Articulation exercises compare continuity, deceleration and impulse at the expected location. Do not turn every energetic motion into a tempo or dynamic change.
- Cue data contains intended section and onset. Evaluate anticipatory directed motion, not index-finger shape or screen quarters. With hand-only sensing, present a hand-cue proxy and leave gaze/breath ungraded (P1).
- Phase, sound, notation and animation must share one score timeline. Tempo-only playback is insufficient for claims that the ensemble follows each observed beat.

## Feedback and human validation

Use messages such as “second beat moved inward in the selected three-pattern exercise” or “tracking was insufficient around the release.” Avoid “you conducted incorrectly” when another interpretation may be valid. Let users view accepted variants and request self/teacher review.

Validation requires consented recordings from multiple teachers and learners, annotation agreement, held-out people, both hands, different tempos/styles, variable lighting and realistic occlusion. Report per-technique precision/recall, false triggers per minute, beat/entry error in milliseconds and pattern confusion. Publish unassessed aspects. Automated tests cover algorithm mechanics, not pedagogical validity.

## New issue bodies

### TRN-01 — Separate Explore shortcuts from authentic training

**Problem:** app-specific high-palm, fist and pointing shortcuts could be mistaken for conducting rules.

**Deliver:** explicit modes; source-linked lesson panel; limitations and alternative techniques; no artistic correctness score.

**Acceptance:** Training descriptions and evaluator contain no mandatory high-palm dwell/fist/camera-quarter convention. Explore remains usable and clearly labeled. Every lesson declares assessment mode and implementation status.

### TRN-02 — Introduce meter-aware original exercises and metadata

**Deliver:** typed meter/grouping/pulse/entry/fermata/articulation data; original studies for two, three and four before expanding compound/irregular meters.

**Acceptance:** notation, transport and evaluator agree on numerator/denominator and pulse unit; tests cover pickup and dotted-quarter conversion; unsupported lessons are marked reference/teacher review rather than interactive.

### TRN-03 — Implement calibrated, style-aware pattern observations

**Deliver:** timestamp-normalized coordinates; 2/3/4 directional FSM; handedness mirror; legato/staccato variants; evidence-quality result.

**Acceptance:** synthetic trajectories distinguish wrong sequence from correct BPM, reject rebound duplicates, tolerate translated/scaled motion and recover safely after loss. Teacher-video validation remains separately tracked.

### TRN-04 — Replace password preparation with score-aware entry

**Deliver:** preparation/entry phases, selected entry beat, anticipation metrics and bounded scheduling prediction.

**Acceptance:** starts on beats other than one and pickups work; no absolute camera-height requirement; movement onset is not immediately treated as sound onset; prediction latency is measured.

### TRN-05 — Implement prepared release and genuine fermata sustain

**Deliver:** release observation exercise; sustain voices while score is held; the three declared fermata methods.

**Acceptance:** stopping transport and sustaining a fermata have different audible behavior; preparation does not consume/duplicate score notes; no-cutoff continuation is possible; tracking loss is a labeled technical event.

### TRN-06 — Add expressive and cue exercises without universal mappings

**Deliver:** relative dynamics, articulation and anticipated cue metrics tied to score targets; source explanations and teacher-review paths.

**Acceptance:** no arbitrary left/right quarter maps are taught as real cueing; gaze/breath remain unassessed with hand-only tracking; large quiet and small loud examples are not automatically declared wrong.

### TRN-07 — Expand curriculum and expert validation

**Deliver:** reference/self-review lessons for subdivisions, irregular/mixed meters, transitions, phrasing, score study, listening, posture and baton; named validation rubric and consent/data policy.

**Acceptance:** curriculum coverage distinguishes reading, interactive metrics and teacher assessment; independent annotations and held-out participants used before accuracy claims; release documents no 100% guarantee.

### TRN-08 — Review integration, accessibility and evidence reporting

**Deliver:** source-to-feature audit; unit/browser tests; responsive lesson diagrams; keyboard controls; session report with lesson/rubric/version and uncertainty.

**Acceptance:** all implemented controls have correct explanation and manual recovery; raw metrics are not mislabeled as professional correctness; final PR includes actual automated and physical-test evidence plus unvalidated limits.
