# Deployment

Live studio: https://markpat04.github.io/orchestrator/

ORC is a static client. No backend, database, credentials or API keys are required. Camera access outside localhost requires HTTPS.

## GitHub Pages

Pages uses **GitHub Actions** as its publishing source. Pushes to main automatically run Deploy Pages, with format, unit, model, production-build, and Chromium checks before publishing. The workflow can also be run manually. It derives the subpath from the repository name; forks must enable Pages/Actions in their own settings.

The job records the deployment URL. `version.json` identifies the version and source commit used to build the running app. `vision/manifest.json` identifies downloaded model hashes. A failed verification prevents deployment.

## Self-host a release

Download the web ZIP and SHA256SUMS.txt from GitHub Releases, verify the checksum, extract it, and serve the contents over HTTPS or localhost. The ZIP uses `/` as its base path; do not simply open index.html from disk. The ZIP includes runtime models, the 3D scene, license records, and version metadata. It needs no Node.js on an existing static host.

To preview a downloaded ZIP locally with Node.js installed: `npx --yes http-server . -a 127.0.0.1 -p 8080` from its extracted folder, then open http://127.0.0.1:8080.

## Build your own

Use Node.js 24. Run `npm ci`, `npm run assets`, `npm run build`, then upload `dist/`. Blender is not required because editable source and browser exports are both committed.

For a subdirectory, build in PowerShell:

```powershell
$env:ORC_BASE_PATH = '/orchestrator/'
npm run build
Remove-Item Env:ORC_BASE_PATH
```

POSIX: `ORC_BASE_PATH=/orchestrator/ npm run build`. Keep the trailing slash. Serve `.wasm` as `application/wasm`. Do not rewrite missing model files to index.html. Retain the included licenses and notices.

## Verification and rollback

Run production browser tests with `ORC_E2E_PRODUCTION=1` and the same base path used to build. Check model, worker, WASM and GLB URLs return actual files, then check playback, notation and export. Test real-hand behavior separately; synthetic fixtures do not establish human recognition accuracy.

Roll back by reverting a faulty main commit through a PR and allowing Pages to redeploy, or restoring a previously verified build on another host. Keep existing version tags immutable and publish fixes as a new release.
