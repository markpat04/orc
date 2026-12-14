# Third-party notices

ORC-authored source is MIT licensed. The adapted Semi-Conductor modules under `src/upstream/semi-conductor/` retain their Google copyright and Apache-2.0 notices. Full license and exact revision are in `third_party/semi-conductor/LICENSE` and `NOTICE`. The immersive Canvas stage also adapts the original instrument/bow spritesheet and placement data from Google Creative Lab Semi-Conductor commit `c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36`, distributed in that repository under Apache-2.0. Original source paths are `static/textures/spritesheet.png`, `static/textures/spritesheet.json` and `src/assets/gui-instruments.js`; rendering, responsive sizing, lighting and interaction integration are modified for ORC. No upstream production audio recordings are bundled. ORC is not a Google product.

- [Google MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe): Apache-2.0. Runtime copied from the pinned npm dependency during asset preparation. Hand Landmarker and Pose Landmarker Lite float16 models version 1 is downloaded from Google's published model bucket; source URL and checksum are recorded in `public/vision/manifest.json`. See Google's [model documentation](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) and upstream distribution notices.
- React: MIT. Vite: MIT. Lucide icons: ISC. OpenSheetMusicDisplay: BSD-3-Clause. Each dependency retains its upstream license in the npm distribution.
- DM Sans, Manrope and Noto Sans Thai fonts are self-hosted through Fontsource; SIL Open Font License 1.1. License files are included in the installed font packages.
- Original ORC studies are dedicated to the public domain under CC0-1.0. The separately attributed Mozart arrangement imported from Semi-Conductor retains its upstream provenance and Apache-2.0 distribution notices; it is not an original ORC composition. Synthesized timbres use no recorded third-party samples.

Research links are attribution and design references, not a claim that paper code or model weights were incorporated. Future research weights, MANO assets, recorded instrument samples and Blender assets require separate license review before distribution.

## Skybound revision

- Three.js and its GLTFLoader/OrbitControls addons: MIT; pinned package version in package.json.
- MediaPipe Pose Landmarker Full: Google model bundle, float16 version1, served locally and SHA-256 verified by scripts/prepare-assets.mjs. This accompanies the existing Hand and Lite models.
- Beethoven Ode to Joy theme: public-domain composition; melodic/typesetting reference [Mutopia528](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=528), maintained by Peter Chubb with a public-domain designation. ORC adds its own simplified16-part accompaniment, not a copied modern orchestral arrangement or recording.
- New fantasy3D scene: original procedural geometry/materials authored for ORC; assets/blender/LICENSE records the CC0 dedication. The prior Google sprite atlas remains only for the2D fallback.
  MediaPipe Pose Landmarker Heavy float16 v1 is downloaded from the Google model bucket with its SHA-256 recorded in the runtime manifest.
