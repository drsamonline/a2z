# NOTICE

## a2z

Copyright (c) 2026 Sohil Anwarbhai Momin. PolyForm Noncommercial 1.0.0 — see `LICENSE`.
Free for personal, hobby, educational and other non-commercial use; commercial use
requires a paid licence.

## Vendored libraries

Everything the page loads is in this repository. Nothing is fetched at runtime.

| Path | Project | Licence | What it does here |
|---|---|---|---|
| `vendor/export-kit.js` | [export-kit](https://github.com/drsamonline/export-kit) (own work) | PolyForm Noncommercial 1.0.0 | Saving a blob to the user's device, and the fleet's store-only ZIP fallback |
| `vendor/fflate.min.js` | [fflate](https://github.com/101arrowz/fflate) 0.8.2 | MIT | ZIP with per-entry levels, ZIP reading, gzip and zlib at a chosen level |
| `vendor/pdf-lib.min.js` | [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 | MIT (bundles parts of the TypeScript runtime, Apache-2.0) | Re-saving a PDF with object streams |
| `styles/app.css` | [Tailwind CSS](https://tailwindcss.com) 3.4.17 | MIT | Built once by `scripts/build-styles.sh`; the build tool is not shipped |
| `assets/fonts/dm-sans-var.woff2` | [DM Sans](https://fonts.google.com/specimen/DM+Sans) | SIL Open Font License 1.1 | Body text |
| `assets/fonts/manrope-var.woff2` | [Manrope](https://fonts.google.com/specimen/Manrope) | SIL Open Font License 1.1 | Headings |

## The compression engine

`compression.js` is written for this app and carries the project licence. It does not
implement DEFLATE: it calls the platform's `CompressionStream` where that exists, and
`fflate` where a level has to be chosen or an archive has to be read back.

## The CHCE reader

`dr-inspect.js` is written for this app from the published format — `ziptastic`'s
`include/chimera/block.hpp`, `include/chimera/format.hpp` and `docs/FORMAT_V8.md`.
No code from ziptastic is copied into it, and no part of the engine is bundled: the
reader parses bytes and verifies digests, and does not decode a payload.

## Updating a vendored library

Dependabot cannot see these — they are pinned files, not a manifest. To bump one:

1. download the new build to `vendor/`, keeping the same filename;
2. update the version in the table above;
3. run `node test-node.js` and `node browser-check.js`;
4. run `python3 scripts/manifest.py` (CI fails if the manifest is stale).

`pdf-lib` is the one to watch: it is the largest file in the repository and the only one
loaded on demand.

## Fonts, and the subset

Only the latin subset of each family is included, as a single variable `woff2`. That is
what the Open Font License permits, and it is 61 KB instead of 282 KB.

## ziptastic WebAssembly module

`vendor/ziptastic.wasm` and `vendor/ziptastic.js` are the CHCE engine compiled to WebAssembly,
from [ziptastic](https://github.com/drsamonline/ziptastic) v1.5.0
(`ziptastic-1.5.0-wasm.zip`). Copyright 2026 Dr Sohil Momin, MIT licence. It is a derivative
of the engine, not a reimplementation: the bytes it decodes are checked by the engine's own
per-block SHA-256 and manifest digest.

The serial flavour is the one vendored, because it needs no `SharedArrayBuffer` and therefore
runs on GitHub Pages.
