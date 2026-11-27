# Local web fonts

These files are the Latin variable-font subsets used by the site. They are
vendored so production builds do not depend on resolving Google Fonts URLs.

Source packages (retrieved from the npm registry on 18 October 2026):

- `@fontsource-variable/figtree@5.3.0`
  - npm tarball SHA-256: `745eb850be26774948b5aa9342b7182660ed3a48ac40509c7babcfdcd90c39d7`
  - `figtree-latin-wght-normal.woff2` SHA-256: `4ba7d3d096695818fe0686be4f1e82c6b05134e18a22260336130335027462dd`
  - Figtree version: v9; copyright 2022 The Figtree Project Authors
- `@fontsource-variable/archivo@5.3.0`
  - npm tarball SHA-256: `20c4384ed6219fc792761ad56fd578a70ba8758374b307f2f8da3db2009924a9`
  - `archivo-latin-wght-normal.woff2` SHA-256: `8f704806dbedeaaeca334b11ec348bc3ac3a439d6431544b3afb54f534ee4967`
  - `archivo-latin-wght-italic.woff2` SHA-256: `3d109f97a71d3d3d04d16e5c4b95be8f89146a55ebbed239b90f5a8c5d4f437a`
  - Archivo version: v25; copyright 2020 The Archivo Project Authors

Both fonts are distributed under the SIL Open Font License 1.1. The license
texts are stored alongside the font files as `OFL-Figtree.txt` and
`OFL-Archivo.txt`.

`Allura-wordmark-latin.woff2` is the Google Fonts Allura regular face subset
for the characters in `by Noel Yaxley`, used only for the signature-style line
in the site wordmark. It is self-hosted with SHA-256
`43e98ab6b15128640d178bd36f985aa0f91e9a904db395351e17aa782f5158c4`.
Its SIL Open Font License 1.1 text is stored as `OFL-Allura.txt`.
