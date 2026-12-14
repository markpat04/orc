# ORC v0.1.0 walkthrough

[Watch the current 3D studio walkthrough](walkthrough.mp4). The recording shows actual production-browser playback, tempo entry, 16-part notation and the rehearsal tools/solo controls. English captions are burned into the video; [SRT captions](walkthrough.srt) are also available. Playback is sped up 1.5×. It is silent: synthesized app audio is not captured in this screen recording. No real-person hand recognition is claimed.

## Rehearse with your webcam

Open the public studio, try manual playback, then enable the camera with shoulders, elbow and wrist visible. Follow Conduct's on-screen preparation/beat guidance. Study and Semi-Conductor remix have separate mappings. Export the session report before reload. See the Thai guide and wrist/score guide for details.

Record human validation separately with consent. Check lighting, handedness, hardware and recognition failures. Synthetic test fixtures are not human accuracy evidence.

## Re-record

Use Playwright CLI against a production preview, resize to 1440×1000, run `video-start output/playwright/demo.webm --size 1440x1000 --cursor`, perform the flow, and `video-stop`. Convert with FFmpeg; keep captions and guide aligned with the released UI. A 720px animated preview is included on the README, with the full MP4 in both the repository and GitHub Release.
