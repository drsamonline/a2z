# a2z

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-blue)](LICENSE)
![offline: no network](https://img.shields.io/badge/offline-no%20network-22c55e)
![deps: vendored](https://img.shields.io/badge/runtime%20deps-0%20CDN-blueviolet)

**Convert, compress, minify, unpack and inspect files on your own device.** No upload, no account, no server, no telemetry — and no CDN: every library is vendored in this repository, so the page makes no network request at all.

**[Open the app →](https://drsamonline.github.io/a2z/)**

The file tools are the ordinary half. The half worth explaining is the compression: a2z runs on the platform's own `CompressionStream` where it can, picks a real level where one is asked for, stores what is already compressed instead of deflating it twice, and reports the ratio it actually got — including when the result grew. And it reads **ziptastic**'s `.dr` archives: header, block table, every integrity field, without decoding a byte.

## What it does

| Action | What happens |
|---|---|
| **Smart optimize** | Picks per file from the extension: images convert, audio goes to Opus, text minifies, PDFs re-save, ZIP-based packages recompress, everything else is gzipped. A file a codec cannot handle is preserved in a ZIP, never dropped. |
| **Compress to ZIP** | One archive from a batch, DEFLATE per entry at Fast / Balanced / Maximum. Entries that are already compressed — a JPEG, an `.xz`, a `.docx` — are stored, not deflated for nothing. Duplicate names are suffixed rather than silently overwritten. |
| **Compress to gzip (.gz)** | The format a web server or a log pipeline expects. |
| **Compress to deflate (.zz)** | The raw zlib stream an HTTP body carries. |
| **Extract a ZIP** | Every entry written back out, folder structure kept, names sanitised. |
| **Decompress .gz / .zz** | Detected from the first bytes (gzip `1f 8b`, zlib header check), not from the file name. |
| **Inspect a ziptastic .dr** | Header, flags, Layer 0 transforms, block table from the v8 offset table, and the manifest digest verified in the browser with WebCrypto. |
| **Convert / compress image** | JPEG, PNG, WebP out, at three qualities, on a canvas. |
| **Convert audio to Opus** | Decoded with WebAudio, recorded as Opus. |
| **Minify code or text** | HTML, XML, SVG, CSS, JS, JSON, JSONL, notebooks. Conservative on scripts. |
| **Optimize PDF** | Re-saved with object streams. May not shrink a file; it says so instead of pretending. |
| **Repack Office / OpenDocument** | A `.docx` or `.epub` is unpacked and recompressed entry by entry — and handed back untouched if the result grew. |

## Ziptastic

[ziptastic](https://github.com/drsamonline/ziptastic) is a native C++20 engine that writes a `.dr` file — format `CHCE`, v8 — with per-block backends (rANS, libbsc BWT, PPMd, LZMA2, context mixing) and eighteen Layer 0 transforms under them.

**The encoder cannot run in a browser, and this app does not pretend otherwise.** There is no WebAssembly build of the engine, its codecs are native code, and compiling the stack (liblzma, libbsc, PPMd, the context mixer) is a project of its own. So a2z does the half that is exact in JavaScript:

- it parses the stream header, the per-block headers and the v8 trailer;
- it locates the trailer by arithmetic — `end − 4 − 8 × blockCount − 32 − varintLen − 4` — without walking a single block;
- it checks that the sizes add up, that the offsets strictly increase and stay inside the stream, that every payload fits between its header and the next block, and that the header and trailer agree on the block count;
- it recomputes the **manifest digest** — SHA-256 over every block header in order: mode byte, both sizes as varints, the block's own digest — and compares it with the trailer. A dropped, duplicated, reordered or edited block fails there, before any payload is decoded;
- it decodes the flag bits and all three Layer 0 bytes into the transform names they stand for.

What it cannot prove is that a payload decodes to the right bytes. That needs `ziptastic d`, and the app says so where it reports.

To encode or decode, use the engine:

```bash
ziptastic c assets/          # → assets.dr
ziptastic d assets.dr        # → byte-identical
ziptastic info assets.dr     # → header, block table, offsets
```

`docs/ZIPTASTIC.md` has the full account: the field order, the manifest, the stub-offset rule, and the checks this reader performs and why.

## What it refuses to do

- It does not upload, and it cannot: there is no server and no network request in the page.
- It does not call a conversion successful because it finished. Every result is measured against its input and labelled smaller, same, or larger.
- It does not convert a script, an executable, a PDF or an Office document into an unrelated format. Unsupported types are packaged unchanged.
- It does not decode a `.dr`. It reads the container and verifies its integrity, and says which of the two it did.
- It does not treat "compressed" as "smaller": a package that grows is returned as it came in.

## Verified

Two suites, no framework, no install:

```bash
node test-node.js        # 64 assertions: the CHCE reader, the compression engine, byte arithmetic
node browser-check.js    # 27 assertions: the page in headless Chromium, driven for real
```

`test-node.js` writes CHCE streams the way `block_writer.cpp` writes them — header, blocks, offset table, `ZTIX`/`ZTOX`, manifest — then reads them back and breaks them on purpose: a v7 stream, a reserved flag bit, an edited block digest, a size that no longer adds up, a stream truncated inside its trailer. It also round-trips gzip, deflate and ZIP byte for byte, proves a `.jpg` is stored rather than deflated, and proves a duplicate entry name is suffixed instead of overwritten.

`browser-check.js` serves the repository through request interception on `http://localhost/` (a secure context, so `crypto.subtle` exists), then checks that no request leaves the origin, that the vendored stylesheet and font apply, and that gzip, a batch ZIP and the `.dr` report all work through the real controls.

## Layout

```
index.html          the page
theme.css           design tokens and the two vendored fonts
styles/app.css      Tailwind, built once and committed (scripts/build-styles.sh)
app.js              the UI
compression.js      the engine: gzip, deflate, ZIP, unzip, repack
dr-inspect.js       the CHCE v8 reader
vendor/             export-kit, fflate, pdf-lib — all vendored
assets/fonts/       DM Sans and Manrope, variable woff2
docs/               ZIPTASTIC.md, COMPRESSION.md
test-node.js        the node suite
browser-check.js    the headless-browser suite
```

Nothing is built at runtime. `index.html` plus its files is the app; open it from a web server, or from a USB stick.

## Licence

PolyForm Noncommercial 1.0.0 — free for personal, hobby, educational and other non-commercial use; commercial use needs a paid licence. The vendored libraries carry their own MIT and Apache-2.0 terms; see `NOTICE.md`.

Made by [Dr. Sohil Momin](https://drsamonline.github.io).
