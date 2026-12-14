# Changelog

## 0.2.0 — 2026-12-14

- Play a 16-bar Beethoven theme with contrasting middle and reprise.
- Require consistent shoulders, filter detached hands and pause on ambiguous tracking. Restart the camera after large discontinuities.
- Select Full or Heavy pose inference in ensemble settings. Live accuracy and latency remain device-dependent and unvalidated with human conductors.

## 0.1.2 — 2026-12-14

- Track playback within the selected practice range. Opening instructions clear while the orchestra plays.
- Fit section controls across wide screens, improve label contrast and show the actual number of written parts in the mixer.
- Update Vite to 8.4.3 and Prettier to 3.10.3. The captioned walkthrough shows the original 0.1.0 interface.

## 0.1.1 (unreleased)

Browser checks found ambiguous control labels. Version 0.1.2 includes the corrected labels.

## 0.1.0 — 2026-12-14

First public product release (prototype maturity).

- Browser conducting studio with wrist-timed Conduct mode, experimental Study exercises, and an attributed Semi-Conductor remix.
- Blender-authored 3D scene: 34 seated musicians, 16 sections, conductor, editable source and reproducible exports; lightweight 2D fallback.
- Written studies, simplified Beethoven theme, attributed Mozart arrangement, synthesized audio, section mixing, notation and MusicXML export.
- Camera inference on-device, local session review and JSON export.
- Public HTTPS deployment, current walkthrough, Thai user guide, versioned web package, checksums, source archives, and license notices.

Known limits: no teacher or held-out-user accuracy validation; synthesized timbres; decorative instrument animation; desktop Chromium is the tested browser target; no persistent sessions or offline installation.
