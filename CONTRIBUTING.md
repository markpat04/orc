# Contributing

Install Node.js 24 and Git. Fork and clone the repository, create a focused branch, then run:

```sh
npm ci
npm run assets
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run format:check
```

Use `npm run dev` for local development. Run `npm run format` before submitting. No secrets or API keys are needed. Do not commit generated builds, model binaries, node_modules, or personal camera footage.

Open an issue for substantial changes, then a focused PR describing the problem, behavior, and validation. Add meaningful tests for changed behavior. Camera/audio changes require lifecycle and browser checks. Follow the [code of conduct](CODE_OF_CONDUCT.md).

Keep frames outside React render state and stop camera tracks and audio nodes on exit. Do not upload frames. Document gestures as app conventions and distinguish measured results from targets. New music/model assets need provenance and redistributable licenses. Contributions are provided under the project's MIT license; preserve third-party notices.

The [Thai user guide](docs/USER_GUIDE.th.md), [architecture](docs/ARCHITECTURE.md), and [deployment guide](docs/DEPLOYMENT.md) are useful starting points. Report vulnerabilities using [SECURITY.md](SECURITY.md).
