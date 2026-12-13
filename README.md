# ORC

An open-source, local-first orchestra rehearsal studio with a modernized Semi-Conductor core. Conduct with your webcam, shape tempo and dynamics, and review your practice. No account, database, or video upload.

![ORC rehearsal studio](docs/images/immersive-desktop.png)

## Development

```sh
npm ci
npm run assets
npm run dev
```

Open the localhost URL. Camera access requires localhost or HTTPS. Model/WASM assets are downloaded once by `npm run assets` and then served locally. Use a desktop webcam and wired headphones for the lowest device latency.

## Scope

Default Remix ports the upstream smoothing, speed, zones, height and stillness controls. Study mode separately provides source-linked teaching principles and bounded 2D observations. See [current Thai instructions](docs/REMIX_USER_GUIDE.th.md). This is a functional prototype, not a validated conducting assessment or photorealistic orchestra. Sounds are synthesized approximations, not recorded orchestral samples. The immersive Canvas stage reuses the attributed upstream instrument sprites and placements, with actual mirrored body/hand landmarks instead of raw camera video. Score and rehearsal tools open on demand; Blender musicians are deferred. Gesture controls are explicitly defined by the app rather than claimed to be universal conducting conventions. See `docs/` for research, specification, architecture, tickets, and verification.

Adapted from Google Creative Lab's [Semi-Conductor](https://github.com/googlecreativelab/semi-conductor). Its Apache-2.0 controller functions, stage artwork/placement data and full 701-event score are attributed in NOTICE and third_party/. Original production recordings are not included.

## Checks

```sh
npm test
npm run build
npm run test:e2e
```

## License

ORC-authored code: MIT. Adapted upstream portions: Apache-2.0, with retained copyright and modification notices. Third-party model and dependency notices are documented separately. No proprietary samples are bundled.

Immersive UI, rendering provenance and final browser verification: [docs/IMMERSIVE_STAGE.md](docs/IMMERSIVE_STAGE.md).
