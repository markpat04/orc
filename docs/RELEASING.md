# Releasing ORC

Versions follow SemVer. The 0.x series is public prototype software; patch releases fix compatible behavior, minor releases can change experimental controls. A tag and changelog identify every product release.

1. Update package.json version and package-lock.json, CHANGELOG, README links and user-facing guide version.
2. Run formatting, unit tests, model verification, production build and browser tests. Inspect the walkthrough and perform real-hand checks separately; never claim synthetic input validates people.
3. Merge to main only after checks pass. Main deploys through Deploy Pages and the deployment URL is recorded in its job.
4. Push an annotated `vX.Y.Z` tag for the verified main commit. The Release workflow checks tag/package agreement, verifies the build, packages a root-hostable ZIP with licenses and build metadata, computes SHA-256 checksums, then publishes GitHub Releases. GitHub also supplies source ZIP/tar archives.
5. Open the deployed studio, check its version.json commit and version, camera model URLs, 3D model, audio, notation and export. Attach the walkthrough to the release. Real camera recognition still needs a human rehearsal.

Do not overwrite released tags. Fix with a new version. Roll back the website by reverting the faulty source change and redeploying; keep old releases available unless they contain sensitive material. See DEPLOYMENT.md.
