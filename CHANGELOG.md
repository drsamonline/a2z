# Changelog

Every entry names what changed and the assertion count at that tag. The count is the
number `node test-node.js` printed, not an estimate.

## 2.0.0 — 2026-11-29

The compression function is now a compression function, and the app reads ziptastic's
own archive format.

**The engine.** There was no gzip, no level, and a ZIP that stored rather than
compressed. `compression.js` replaces that:

- **gzip (.gz), deflate (.zz) and decompression for both**, detected from the first
  bytes — `1f 8b`, or a zlib header that passes its own modulo-31 check — not from the
  file name. A file that is neither is reported, not guessed at.
- **A ZIP that actually deflates.** Per-entry DEFLATE at Fast / Balanced / Maximum,
  through `fflate`, which is the only way to choose a level: `CompressionStream` takes
  none.
- **Already-compressed entries are stored.** A JPEG, an `.xz`, a `.docx`, an `.mp3`
  goes in at method 0. Deflating them again costs time and returns the input plus a few
  bytes. `test-node.js` asserts that a `.jpg` lands in `storedNames`.
- **A batch becomes one archive.** "Compress to ZIP" with six files used to produce six
  ZIPs, which the download-all button then zipped again.
- **Extraction.** ZIP entries come back out, folder structure kept, names stripped of
  leading slashes and `..` segments.
- **Office and OpenDocument packages are repacked entry by entry**, and handed back
  unchanged when the repack is not smaller. The old path recompressed with JSZip and
  reported whatever came out, growth included, as a result.
- **Every result is labelled against its input** — smaller by n%, same size, or larger
  by n%. A result that grew is not presented as a win.

**Ziptastic.** `dr-inspect.js` reads a `.dr` file — format `CHCE`, v8 — and the page
gained a panel for it:

- header, flag bits and all three Layer 0 bytes decoded into the transform names they
  stand for;
- the trailer located by arithmetic from the end of the file, then the v8 block offset
  table, then a block header at each offset;
- fourteen structural checks — magic, version, reserved bits, block count, sizes, offset
  ordering and range, payload bounds, header/trailer agreement, `ZTOX` presence;
- the **manifest digest** recomputed with WebCrypto and compared with the trailer, which
  is what catches a dropped, duplicated, reordered or edited block;
- a stub in front of the stream is detected, and the offset rule that makes it harmless
  is honoured: entries count from the `C` of `CHCE`, not from byte 0 of the file.

The encoder is **not** in this app, and the README says why: ziptastic is native C++20
with no WebAssembly build, and its codecs are not available in a browser. The panel
states what it can and cannot prove, and points at `ziptastic c` / `ziptastic d` for the
rest.

**Offline.** Every CDN is gone.

- Tailwind Play CDN (≈400 KB of runtime JIT) → a 25 KB stylesheet, built once by
  `scripts/build-styles.sh` and committed.
- JSZip 3.10.1 → `fflate` 0.8.2, vendored.
- pdf-lib 1.17.1 → vendored, and loaded with `defer` so it no longer blocks the page.
- Google Fonts → two variable `woff2` files, latin subset, 61 KB instead of 282 KB.

The page now makes **no request to any origin**. `browser-check.js` fails if one appears.

**Bugs fixed in the original app.js**

- `textExt` contained `' erb'` with a leading space, so `.erb` files were never
  recognised.
- `minifyText` had a second `json` branch after the first, so `map` files fell through to
  the first test and the branch was dead.
- `getAction` sent every `zipContainerExt` member to `office`, including the legacy
  `doc`/`xls`/`ppt`/`rtf` formats that `repackOffice` then had to special-case. The two
  sets are now separate and the legacy path is explicit.
- `convertImage` passed `Number(qualitySelect.value)` with no guard; an empty value became
  quality 0.
- The drop zone was a `div` with a click handler — no keyboard, no role, no label. It is
  now a `button` role with `Enter`/`Space`, and there is a skip link.
- `downloadAllButton` re-zipped already-zipped output with the store-only path.
- The project ZIP fetched absolute `/index.html` paths, which 404s on a GitHub Pages
  project site served from a subdirectory. It now fetches relative paths and includes the
  vendored files, the fonts and the stylesheet.

**Repository.** Brought up to the fleet standard: `LICENSE` (PolyForm Noncommercial
1.0.0), `PRIVACY.md`, `SECURITY.md`, `NOTICE.md`, `MANIFEST.json`, `PAGES.json`,
`VERSION`, `.nojekyll`, `404.html`, `docs/`, a stylesheet build script, and a CI workflow
that runs both suites.

64 assertions in `test-node.js`, 27 in `browser-check.js`.

## 1.0.0 — 2026-11-28

The first commit: the three static files as they were written — image conversion, audio
to Opus, minification, PDF re-save, Office repack, and a store-only ZIP — with Tailwind,
JSZip and pdf-lib loaded from public CDNs.
