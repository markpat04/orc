# ORC

An open-source, local-first orchestra rehearsal studio. Conduct with your webcam, shape tempo and dynamics, and review your practice. No account, database, or video upload.

![ORC rehearsal studio](docs/images/studio.png)

## Development

```sh
npm ci
npm run assets
npm run dev
```

Open the localhost URL. Camera access requires localhost or HTTPS. Model/WASM assets are downloaded once by `npm run assets` and then served locally. Use a desktop webcam and wired headphones for the lowest device latency.

## Scope

This is a functional prototype, not a validated conducting assessment or photorealistic orchestra. Sounds are synthesized approximations, not recorded orchestral samples. The stage is animated SVG; Blender musicians are deferred. Gesture controls are explicitly defined by the app rather than claimed to be universal conducting conventions. See `docs/` for research, specification, architecture, tickets, and verification.

Inspired by Google Creative Lab's [Semi-Conductor](https://github.com/googlecreativelab/semi-conductor). Independently implemented; no Google code or recordings copied.

## Checks

```sh
npm test
npm run build
npm run test:e2e
```

## License

MIT. Third-party model and dependency notices are documented separately. No proprietary samples are bundled.
