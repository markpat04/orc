<h1 align="center">ORC</h1>
<p align="center"><strong>Your hands. A whole orchestra.</strong></p>
<p align="center">A local-first, open-source conducting studio with an editable Blender orchestra.</p>
<p align="center">
  <a href="https://markpat04.github.io/orchestrator/">Open the studio</a> ·
  <a href="https://github.com/markpat04/orchestrator/releases/latest">Download latest</a> ·
  <a href="docs/demo/walkthrough.mp4">Watch the walkthrough</a> ·
  <a href="docs/USER_GUIDE.th.md">คู่มือภาษาไทย</a>
</p>
<p align="center">
  <a href="https://github.com/markpat04/orchestrator/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/markpat04/orchestrator/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/markpat04/orchestrator/releases"><img alt="Release" src="https://img.shields.io/github/v/release/markpat04/orchestrator"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/ORC-MIT-93b48a"></a>
</p>

[![Watch the ORC studio walkthrough](docs/demo/preview.gif)](docs/demo/walkthrough.mp4)

![ORC's Blender-authored orchestra](docs/images/skybound-desktop.png)

Conduct a 16-section orchestra, follow written music, shape the ensemble, and review your rehearsal. No account, API key, database, or camera upload. Open the HTTPS studio above, or build and host the entire app yourself.

**[New in v0.2.0](CHANGELOG.md)** · Conduct the 16-bar Ode to Joy theme with shoulder tracking and optional Heavy pose inference. The web deployment is a usable product build; conducting accuracy has not been validated by teachers or a real-user study. Instrument sounds are synthesized. The animated players illustrate the score rather than validated fingering.

## See what you can do

| Feature                | In the studio                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Wrist-timed conducting | Prepare the entry and give beats. The intervals between beats control tempo; movement size does not set BPM.       |
| A real 3D scene        | 34 seated musicians, 16 sections, and a conductor. Orbit the stage; use the lightweight 2D fallback if needed.     |
| Written music          | Play original studies, an attributed Mozart source arrangement, and a simplified Beethoven theme. Export MusicXML. |
| Rehearsal tools        | Adjust section levels, mute/solo, articulation, tempo, and manual hold/resume.                                     |
| Study and remix        | Explore source-based exercises or a separate Semi-Conductor remix with its playful speed/height mappings.          |
| Session notebook       | Review local events and export JSON. Reloading clears the session; ORC does not record camera video.               |
| Editable art           | The original `.blend`, reproducible scene generator, and browser-ready `.glb` are included.                        |

The [captioned v0.1.0 walkthrough](docs/demo/walkthrough.mp4) shows playback, notation and mixing without audio. It is not a demonstration of recognition from a real person's webcam. See [demo details](docs/demo/README.md).

## Your first rehearsal

1. [Open ORC](https://markpat04.github.io/orchestrator/) on desktop Chromium. Use headphones.
2. Choose **Ode to Joy** or **Festival Overture** and press **Play orchestra** to listen without a camera.
3. Enable the camera with your shoulders, elbow, and conducting wrist visible. It does not request a microphone.
4. Prepare upward, then give a downward first-beat rebound. Continue the selected basic meter or steady vertical pulses.
5. Open **Rehearsal tools** for mode, section mix, articulation, and manual hold/resume. **Show score** opens notation and practice range.
6. Open **Session review** and export JSON before reloading.

Conduct, Study, and Remix have different control rules; follow their on-screen guidance. See the [Thai guide](docs/USER_GUIDE.th.md), [wrist/score guide](docs/WRIST_AND_ORCHESTRA.md), and [validation limits](docs/SKYBOUND_VALIDATION.md).

## Run locally

Install **Node.js 24 LTS** and Git:

```sh
git clone https://github.com/markpat04/orchestrator.git
cd orchestrator
npm ci
npm run assets
npm run dev
```

Open **http://127.0.0.1:5173**. Camera needs localhost or HTTPS. Desktop Chromium is the tested target; support for other browsers and physical devices needs further validation.

Installation needs internet. Asset preparation downloads SHA-256-verified MediaPipe models and copies the pinned WASM runtime into `public/vision/`. Inference then uses your own served assets. No paid service or secret configuration is needed. Offline app installation/service-worker caching is not included.

## Releases and self-hosting

[GitHub Releases](https://github.com/markpat04/orchestrator/releases) contains versioned source archives, a ready-built web ZIP, and SHA-256 checksums. Extract the web ZIP and serve it over HTTPS (or localhost), rather than opening `index.html` as a file. The ZIP is built for a host's root path; the live Pages build uses `/orchestrator/`.

```sh
npm run assets
npm run build
npm run preview
```

Publish `dist/` to an HTTPS static host. For subdirectory hosting, set `ORC_BASE_PATH` to a trailing-slash path before building. See [deployment and rollback](docs/DEPLOYMENT.md), [release process](docs/RELEASING.md), and [changelog](CHANGELOG.md).

## Build the art and contribute

The editable scene is [assets/blender/orchestra.blend](assets/blender/orchestra.blend). Browser exports are committed, so users do not need Blender to run or build the web app. To regenerate with Blender installed:

```sh
npm run models:build
npm run models:verify
```

See the [Blender pipeline](docs/BLENDER_PIPELINE.md) for export contracts and limitations. The rig uses articulated handles, with score-driven decorative instrumental movement.

```sh
npm test
npm run models:verify
npm run build
npx playwright install chromium
npm run test:e2e
npm run format:check
```

Built with React, TypeScript, Vite, Three.js, Web Audio, MediaPipe, and OpenSheetMusicDisplay. CI verifies unit tests, models, production builds, and browser flows. Synthetic camera tests verify the declared data path; they do not establish physical-person accuracy.

Read [contributing](CONTRIBUTING.md), [architecture](docs/ARCHITECTURE.md), [roadmap](ROADMAP.md), [code of conduct](CODE_OF_CONDUCT.md), [privacy](docs/PRIVACY.md), and [security](SECURITY.md). Report [bugs](https://github.com/markpat04/orchestrator/issues/new?template=bug_report.md) or [feature requests](https://github.com/markpat04/orchestrator/issues/new?template=feature_request.md).

## License and provenance

ORC-authored source is [MIT licensed](LICENSE). Adapted Semi-Conductor core/score modules and the 2D sprite fallback retain Apache-2.0 notices. Original ORC Blender art is CC0. Dependencies, fonts, and model assets retain their own licenses. See [NOTICE](NOTICE), [third-party notices](THIRD_PARTY_NOTICES.md), and [asset license](assets/blender/LICENSE).

[Google Creative Lab's Semi-Conductor](https://github.com/googlecreativelab/semi-conductor) is an attributed upstream source. Its production instrument recordings are not included. [ArtCraft](https://github.com/storytold/artcraft) inspired this repository's presentation. ORC is not affiliated with either project.

## 0.2.0 · Beethoven and camera tracking (updated)

Start with Beethoven’s Ode to Joy, a simplified 16-bar arrangement in C. Bars 9–12 introduce the contrasting phrase before the reprise. The arrangement is not the full symphony.

Stand alone near the center with shoulders and wrists visible. Three consistent shoulder observations establish the track. A second detected body or lost pose interrupts control. Restart the camera after a large jump or extended loss. Tracking uses spatial continuity, not facial recognition. Similar bodies at the same position, overlap, crossed arms and missed detections can still cause mistakes.

Choose Rehearsal tools → Arrange ensemble → Pose model while the camera is off. Full is the default. Heavy requires more compute and may increase latency. Both run locally. No comparative accuracy claim is made. See [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js) and [ConductIT](https://conductit.eu/study-room/technique/technique-1/basic-beat-patterns/).
