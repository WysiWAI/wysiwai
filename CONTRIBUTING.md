# Contributing

Use Node 24, the committed lockfile and the Chromium setup in `tests/README`. Start with a failing case, then run the public suite. Keep the browser core dependency-free and pair English and Chinese UI labels. Include cropped, non-sensitive screenshots for UI changes. Use invented sample data.

`npm run pack:preview` builds a private tarball with the locked build tools. `npm run pack:release` builds the publishable one. The repository's plain npm pack is the unoptimized comparison build. Compare the generated credits in `.evidence/THIRD_PARTY_NOTICES` with the checked-in copy whenever dependencies change. Never publish the preview tarball.
