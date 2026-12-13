# Contributing

Use `npm ci`, `npm run assets`, `npm test`, and `npm run build`. Run browser checks before changing camera/audio lifecycle or transport. Keep frame data outside React render state; always stop camera tracks and dispose audio nodes on exit. Do not upload camera images. Document every gesture as an app convention, and distinguish measured results from targets. New music/model assets require provenance and redistributable licenses. Open an issue and a focused PR; never commit secrets, generated build output, or node_modules.
