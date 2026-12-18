# STATUS — a2z

What is done, what is left, and the evidence for each. Every claim in this file is
checkable from the repository; the command that checks it is in the last column.

Version: 2.33.0 · Updated: 2026-12-18 · Owner: Dr Sohil Momin

---

## 1. Done

### 1.1 The app

| # | Capability | Where | Evidence |
|---|---|---|---|
| 1 | CHCE v8 reader: header, flags, 3 Layer 0 bytes, block headers, trailer, offset table | `dr-inspect.js` | `node test-node.js` — 24 CHCE assertions |
| 2 | Manifest digest recomputed with WebCrypto and compared to the trailer | `dr-inspect.js` `verify()` | browser suite: *the manifest digest is verified in the browser* |
| 3 | 14 structural checks, each with its own verdict and reason | `dr-inspect.js` `parse()` | browser suite: *every integrity check passes* |
| 4 | SFX stub rule — offsets counted from the `C` of `CHCE` | `dr-inspect.js` `findStreamStart()` | `test-node.js`: *offsets stay relative to the stream* |
| 5 | Refuses a non-CHCE file, a v7 stream, a reserved flag bit, a truncated trailer | `dr-inspect.js` | `test-node.js`: 5 refusal assertions |
| 6 | Report UI: verdict, header grid, Layer 0 chips, flag chips, block table, integrity list | `app.js` `renderDrReport()` | `docs/shot-dr.png` |
| 7 | Copy report as text, save report as JSON | `app.js` | browser suite: report renders, buttons present |
| 8 | gzip (.gz) and deflate (.zz) output, and decompression for both | `compression.js` | `test-node.js`: round-trips byte for byte |
| 9 | Format detection from header bytes, not the file name | `compression.js` `gunzipFile()` | `test-node.js`: *a zlib stream is recognised by its header* |
| 10 | ZIP with per-entry DEFLATE at Fast / Balanced / Maximum | `compression.js` `zip()` | `test-node.js`: ZIP round-trip, 3 entries |
| 11 | Store rule — already-compressed entries at method 0 | `compression.js` `PRECOMPRESSED` | `test-node.js`: *a `.jpg` lands in `storedNames`* |
| 12 | Duplicate entry names suffixed, never overwritten | `compression.js` `zip()` | `test-node.js`: *`same (2).txt`* |
| 13 | A batch becomes one archive | `app.js` runner | browser suite: *one archive is produced for the batch* |
| 14 | ZIP extraction with path sanitisation | `compression.js` `unzip()` | `test-node.js`: 3 entries restored |
| 15 | Office / OpenDocument repacked entry by entry, returned unchanged if it grew | `compression.js` `repack()`, `app.js` `repackOffice()` | `test-node.js`: repack keeps every entry |
| 16 | Image conversion (JPEG / PNG / WebP, 3 qualities) | `app.js` `convertImage()` | browser suite: page loads, tools wired |
| 17 | Audio → Opus via WebAudio + MediaRecorder | `app.js` `transcodeAudio()` | browser suite: *a WAV becomes an Opus recording* |
| 18 | Minifier: HTML, XML, SVG, CSS, JS, JSON, JSONL, notebooks | `app.js` `minifyText()` | code path present; no automated assertion |
| 19 | PDF re-save with object streams | `app.js` `optimizePdf()` + `pdf-lib` | code path present; no automated assertion |
| 20 | Every result labelled smaller / same / larger against its input | `app.js` `resultRow()` | browser suite: *the saving is reported as a percentage* |
| 21 | Block access reported the way `ziptastic info` reports it | `dr-inspect.js`, `app.js` | `test-node.js`: *block access matches ziptastic info* |
| 22 | Input ceilings — 250 MB per file, 750 MB per selection, 500 MB unpacked — stated and enforced | `app.js` `LIMITS` | browser suite: *an over-limit file is refused* |
| 23 | Reproducible archive toggle: one fixed timestamp, byte-identical rebuilds | `app.js`, `compression.js` | `test-node.js`: *two builds with a fixed timestamp are byte-identical* |
| 24 | Entry-name sanitiser, tested directly | `compression.js` `safeEntryName()` | `test-node.js`: 7 containment assertions |
| 25 | Block table labelled for a screen reader (`caption`, `scope`) | `app.js` | browser suite: *the block table is labelled for a screen reader* |
| 26 | Focus moves to the results after a run; `aria-busy` during it | `app.js` | code path; heading carries `tabindex="-1"` |
| 27 | Compression runs in a worker; the page keeps painting | `worker.js`, `engine.js` | browser suite: *a worker can be created on this origin* |
| 28 | Worker output is byte-identical to the main thread | `engine.js` | browser suite: *byte-identical output to the main thread* |
| 29 | Progress per entry, with a bar and a Stop button | `app.js`, `worker.js` | browser suite: *progress ends at 100%* |
| 30 | Cancellation rejects instead of resolving | `engine.js` | browser suite: *a cancelled job rejects* |
| 31 | gzip carries the original name and mtime | `compression.js` | `test-node.js`: *the original name is stored* |
| 32 | Report as Markdown | `app.js` | browser suite: *the Markdown report starts with a heading* |
| 33 | Layer 0 chips explain themselves | `app.js` | tooltip carries the format's own sentence |
| 34 | Backend histogram, sized by payload share | `app.js` | browser suite: *a backend histogram is drawn* |
| 35 | Sortable block table, both directions | `app.js` | browser suite: *sorting re-orders the block table* |
| 36 | Compare two `.dr` archives by plaintext digest | `app.js` | browser suite: *the comparison names the shared block* |
| 37 | Manifest material exportable for native re-verification | `app.js` | browser suite: *the manifest material can be saved* |
| 38 | Audio bitrate 64 / 96 / 128 kbps | `app.js` | code path; note reports the chosen rate |
| 39 | Block table becomes stacked cards under 640 px | `theme.css` | CSS media query; same markup |
| 40 | **Store decision measured per entry** for anything ≤ 4 MiB | `compression.js` `storeDecision()` | `test-node.js`: 5 assertions, incl. a PNG that must be stored |
| 41 | Target-size image compression, with the quality it settled on | `app.js` `convertImage()` | browser suite: *a target size is honoured or honestly missed* |
| 42 | Minify and PDF paths have assertions | — | browser suite: *minified JSON is smaller than the source* |
| 43 | **Interface in English, Hindi and Gujarati** — one string table, 146 keys, covering the whole page | `i18n.js` | `test-node.js`: *every visible string is translated or on the allowlist* |
| 44 | Technical identifiers stay verbatim across a language switch | `i18n.js` | browser suite: *backend identifiers stay verbatim* |
| 45 | **Two workers**, jobs round-robined; two files in flight | `engine.js`, `app.js` | browser suite: *four jobs all complete across the pool* |
| 46 | **Coverage measured**: 95.2% statements over the three modules | c8, CI step | table below |
| 47 | **Service worker**: a first visit is enough to reload offline | `sw.js` | browser suite: *the page reloads with the network off* |
| 48 | The cache holds the app's bytes and nothing of the user's | `sw.js`, `PRIVACY.md` | `PRIVACY.md` § *What is stored on your device* |
| 49 | A v7 stream's header is read and shown; the table is not invented | `dr-inspect.js`, `app.js` | `test-node.js`: *its header is still read*; browser: *the v7 header values are still shown* |
| 50 | **pdf-lib is fetched only when a PDF is optimised** | `app.js` `waitForPdfLib()` | browser suite: *pdf-lib is not fetched on load* |
| 51 | Queue memory is opt-in and stores names, not bytes | `app.js`, `PRIVACY.md` | browser suite: 4 assertions |
| 52 | **Split archives reassembled from their `ZS01` parts** | `dr-inspect.js` `reassemble()` | `test-node.js`: *reassembly reproduces the whole archive byte for byte* |
| 53 | A lone part says which part it is, and warns against `cat` | `dr-inspect.js`, `app.js` | browser suite: *a lone part warns against cat* |
| 54 | **ZIP ceilings enforced** — 65,535 entries, 4 GiB − 1 — instead of silent corruption | `compression.js` | `test-node.js`: *65,536 entries are refused, not silently corrupted* |
| 55 | An SFX stub is measured on a real stream, and both offsets are reported | `dr-inspect.js`, `tests/fixtures/sfx.dr` | `test-node.js`: *the file position includes it* |
| 56 | A 400-block stream parses and verifies in under 100 ms each | — | `test-node.js`: 2 timing assertions |
| 57 | **Zero axe violations across three states** — empty, report loaded, run finished | `scripts/a11y-check.js`, CI | `node scripts/a11y-check.js` |
| 57b | The deployed URL serves this app, checked on every push and weekly | `.github/workflows/live.yml` | HTTP 200, title, seven files |
| 58 | Drop zones are `<label for>`, not nested interactives | `index.html` | browser suite: 3 assertions |
| 59 | The fixtures regenerate byte-identically; CI fails if they drift | `scripts/make-fixtures.sh`, CI | `git diff --exit-code tests/fixtures` |
| 60 | **Works from a `file://` URL**, with the main-thread fallback | `engine.js`, `app.js` | browser suite: *a file compresses from a file:// page* |
| 61 | `VERSION`, the service-worker cache name and the badge agree; the counts are generated in README, AGENT_PROMPT and here | `test-node.js`, `scripts/badges.py` | `node test-node.js` consistency section |
| 62 | **500 files is the queue ceiling**, stated beside the size limits | `app.js` `LIMITS` | browser suite: *the queue stops at 500 files* |
| 63 | The service worker's cache is inspected: versioned, and holding the precache list | `sw.js` | browser suite: 4 cache assertions |
| 64 | A failed **asset** returns an error, not the HTML page; a failed navigation falls back | `sw.js` | `test-node.js`: 5 handler assertions |
| 65 | A worker that cannot load falls back to the main thread instead of failing the file | `app.js` | browser suite: *the page still works when worker.js is unreachable* |
| 66 | A **clamped canvas** is refused, not silently cropped; 100 MP ceiling; empty output refused | `app.js` `convertImage()` | browser suite: *a clamped canvas is refused, not silently cropped* |
| 67 | **Minification never changes meaning**: strings, `url()`, template literals and `<pre>` survive | `app.js` `minifyCss` / `minifyHtml` / `minifyJs` | browser suite: 8 assertions |
| 68 | **Output names are unique per run**, and so are archive entries | `app.js` `uniqueName()` | browser suite: 4 assertions |
| 69 | **The Office/EPUB action works** — and keeps `mimetype` first and stored (OCF/ODF rule) | `worker.js`, `compression.js` `repack()` | browser suite: 3 EPUB assertions; `test-node.js`: 4 |
| 70 | A repack that would grow the file returns the original **intact** | `app.js` `repackOffice()` | the size is read before the buffer is transferred |
| 71 | **Smart optimize runs** without a format or quality, and an undecodable image is preserved | `app.js` `updateProcessAvailability()`, `loadImage()` | browser suite: 4 assertions |
| 72 | An image that never decodes fails in ~36 ms instead of hanging | `app.js` `loadImage()` | `onerror` plus a 20 s timeout |
| 73 | A **corrupt PDF is refused**, never replaced by an empty document | `app.js` `optimizePdf()` | browser suite: *a corrupt PDF is refused, not saved as an empty document* |
| 74 | Corrupt PDF, audio and image all fail quickly, with a reason | — | browser suite: 5 assertions |
| 75 | **A file name cannot run script** — it is escaped everywhere it is rendered | `app.js` `escapeHtml()` | browser suite: 3 assertions |
| 76 | Every action in the app is exercised by the suite at least once | — | empty ZIP, Download all, unzip, gunzip, deflate |
| 77 | The report states whether a decoder module is loaded | `app.js` `decoderIsLoaded()` | browser suite: *the report says no decoder module is loaded* |
| 78 | `docs/WASM.md` — the contract a decoder build must meet; `scripts/wasm-probe.js` checks it in CI | `docs/WASM.md` | `node scripts/wasm-probe.js` |
| 79 | **Decode and verify payloads** — the engine checks every block digest and the manifest | `chce-wasm.js`, `app.js` | browser suite: *decoding a real stream succeeds and the digests match* |
| 80 | A stream with fabricated digests is **refused** (error code 6) | `chce-wasm.js` | browser suite: *a stream with fabricated digests is refused by the engine* |
| 81 | The 2.1 MB module is fetched only when decoding is asked for | `app.js` | browser suite: *not fetched on load* · perf budget counts it as on demand |
| 60 | **Works from a `file://` URL**, with the main-thread fallback | `engine.js`, `app.js` | browser suite: *a file compresses from a file:// page* |
| 61 | `VERSION`, the service-worker cache name and the badge agree | `test-node.js` consistency section | `node test-node.js` |

### 1.2 Offline

| # | Capability | Evidence |
|---|---|---|
| 21 | No CDN: Tailwind built to `styles/app.css` (25 KB) and committed | browser suite: *nothing loads from a CDN* |
| 22 | JSZip replaced by vendored fflate; pdf-lib vendored; export-kit vendored | `vendor/`, `NOTICE.md` |
| 23 | Google Fonts replaced by two variable `woff2` latin subsets (61 KB) | browser suite: *the vendored font loads* |
| 24 | Zero network requests at runtime | browser suite: *every request was served locally* |
| 25 | Badge `runtime deps: 0 CDN`, generated by parsing what the page fetches | `scripts/badges.py` |

### 1.3 Family

| # | Capability | Evidence |
|---|---|---|
| 26 | `PROJECT_OVERVIEW.md` shared byte for byte with `HCS`, `ziptastic`, `heavenzip` | `md5sum` identical: `d86c3c5f…` |
| 27 | Eight members named, with kosh and lexora given rows | `PROJECT_OVERVIEW.md` §2 |
| 28 | a2z's boundary stated in the same terms as the engines' | `PROJECT_OVERVIEW.md` §4 |
| 29 | `smlz` / `a2z` overlap written down as a table, plus a no-convergence rule | `PROJECT_OVERVIEW.md` §4 |
| 30 | Licence exception recorded, with reasoning | `PROJECT_OVERVIEW.md` §6 |
| 31 | `AGENT_PROMPT.md` with phases 0–8 and an exit test per phase | `AGENT_PROMPT.md` §4 |
| 32 | Fleet nav on the app page: all 8 members, `aria-current` on a2z | browser suite: 3 nav assertions |
| 33 | a2z added to the fleet nav in `HCS`, `ziptastic`, `heavenzip`, `smlz` | commits `c48a3c5`, `b7dd20a`, `16d5fd4`, `34496fb` |

### 1.4 Repository hygiene

| # | Capability | Evidence |
|---|---|---|
| 34 | `LICENSE` (PolyForm NC 1.0.0), `PRIVACY`, `SECURITY`, `NOTICE`, `CHANGELOG`, `VERSION` | files present |
| 35 | `MANIFEST.json` — 41 files, git blob SHAs | `MANIFEST.json` |
| 36 | `PAGES.json` — app at root, no landing page, by hand | `PAGES.json` |
| 36b | No deploy configuration in the repository: GitHub Pages only, no Netlify, no build hook | `ls netlify.toml` → none; no CI deploy step |
| 37 | CI: node suite, cross-check against the engine, headless-browser suite, axe, badge gate | `.github/workflows/test.yml` | **green on `main`** — four sandbox-only paths fixed to get there |
| 38 | Badges generated from the numbers they claim | `scripts/badges.py` |
| 39 | Screenshots captured from the running page, not mocked up | `scripts/shot.js` |
| 40 | `.nojekyll`, `404.html`, `.gitignore` | files present |

### 1.4b Proven against the engine

| # | Capability | Evidence |
|---|---|---|
| 41 | Four `.dr` fixtures written by ziptastic 1.4.5, not by this repo | `tests/fixtures/`, `scripts/make-fixtures.sh` |
| 42 | All four parse clean and their manifest digest verifies | `test-node.js` — 36 fixture assertions |
| 43 | A `--parallel` stream (flag `0x10`) is accepted, not failed | `test-node.js`: *a `--parallel` stream is not reported as failing* |
| 44 | A shrinking Layer 0 is reported as a fact | `test-node.js`: *a shrinking Layer 0 is reported as a fact, not a failure* |
| 45 | The manifest is checked even when another check failed | `test-node.js`: *and it catches the edit* |
| 46 | **116 fields cross-checked against `ziptastic info`**, including a reassembled split set and an SFX stub | `scripts/cross-check.js`, CI job | `node scripts/cross-check.js <binary>` |
| 46b | Six engine fixtures, including a two-flag stream and a real PNG | `tests/fixtures/` | `test-node.js`: 44 fixture assertions |
| 47 | **Fuzzed**: 3,000 mutations, no throw, no false verification | `scripts/fuzz.js`, CI step | `node scripts/fuzz.js 3000` |
| 48 | Only the CSV numeric Layer 0 transform has been observed in a real stream | `tests/fixtures/` | nested-ZIP and PNG inputs came back `RAW`, 0% ratio |

### 1.4c Three bugs the engine's own output found

| # | Bug | Consequence before the fix |
|---|---|---|
| B1 | Flag bits 3–7 treated as reserved | every `--parallel` archive reported as **failing** |
| B2 | Layer 0 assumed to expand | every CSV with the numeric transform reported as **failing** |
| B3 | Manifest checked only if all other checks passed | the strongest signal skipped exactly when it mattered |

### 1.5 Test counts

| Suite | Assertions | Command |
|---|---|---|
| Node | 216 | `node test-node.js` |
| Headless Chromium | 146 | `node browser-check.js` |
| Cross-check vs engine | 116 fields | `node scripts/cross-check.js <binary>` |
| Fuzz | 3,000 mutations | `node scripts/fuzz.js 3000` |
| Accessibility | 0 violations | `node scripts/a11y-check.js` |
| **Total assertions** | **362** | plus 116 fields, 3,000 mutations and an axe audit |

Coverage, `npx c8` over the three modules: `compression.js` 91.7% statements / 69.2%
branches, `dr-inspect.js` 98.5% / 81.4%, `i18n.js` 92.9% / 66.7% — **95.2% overall**.

---

## 2. Left

### 2.1 Phases not started

| Phase | What | Blocked by | Exit test defined |
|---|---|---|---|
| ~~6~~ | ~~i18n — English, Hindi, Gujarati~~ | **done in 2.7.0 for the workspace, and finished in 2.18.0 for the whole page** | `test-node.js`: coverage assertion over every text node |
| ~~7~~ | ~~Service worker, so one visit is enough to run offline~~ | **done** in 2.9.0 | browser suite: offline reload |
| ~~8~~ | ~~Payload verification (per-block SHA-256)~~ | **done in 2.32.0** — the wasm module decodes and the engine verifies every digest; `prose.dr` round-trips byte-identical | `node scripts/wasm-probe.js`, browser suite |
| — | Everything else the plan listed is done; the remaining items are decisions, recorded in `docs/ENHANCEMENTS.md` | — | — |

### 2.2 Operational items

| # | Item | Blocked by | Notes |
|---|---|---|---|
| ~~O1~~ | ~~GitHub Pages is not enabled~~ | **live** — `status: built`, source `main` / `/`, HTTPS enforced | <https://drsamonline.github.io/a2z/> |
| ~~O2~~ | ~~`a2z` missing from the fleet nav in `kosh`, `lexora`, `compfactory`~~ | **done** — the nav in all three links to a2z | checked in each repo's `docs/index.html` on 2026-12-18 |
| ~~O3~~ | ~~`MANIFEST.json` freshness is manual~~ | **done** — `scripts/manifest.py --check` runs in CI | — |
| ~~O4~~ | ~~No golden `.dr` fixture~~ | **done** — four fixtures from ziptastic 1.4.5 | `tests/fixtures/` |
| ~~O5~~ | ~~No assertion for minify, PDF or audio~~ | **done** — all three have one | — |
| ~~O8~~ | ~~Audio has no automated assertion~~ | **done** — the suite builds its own WAV | browser suite: 3 audio assertions |
| O7 | ~~The worker pool is one worker~~ | **done** — two, capped by `hardwareConcurrency` | — |
| O9 | ~~`VERSION` drifted~~ | **done** — 2.3.0 for fifteen releases, now asserted against `sw.js` and the badge | — |
| ~~O6~~ | ~~No stated input ceilings~~ | **done** — 250 MB / 750 MB / 500 MB, stated and enforced | `LIMITS` in `app.js` |

### 2.3 Browser capability, measured not assumed

Probed in the CI Chromium (158.0.8127.18) via `CompressionStream` / `DecompressionStream`:

| Format | Compress | Decompress | Consequence |
|---|---|---|---|
| gzip | yes | yes | used |
| deflate | yes | yes | used |
| deflate-raw | yes | yes | used by ZIP |
| brotli | no | no | needs a vendored WASM codec; not shipped |
| zstd | no | no | same |
| lzma / xz | no | no | same |

`crypto.subtle` is absent on an insecure origin and present on `http://localhost` and
`https://` — which is why the manifest verification needs a served page, and why the
error message says so.

---

## 3. Known limits, stated

| Limit | Why | Where it is said |
|---|---|---|
| A `.dr` payload is never decoded | no WASM build of the engine exists; the codecs are native | README, `docs/ZIPTASTIC.md`, the report UI |
| v7 and earlier are refused, not read | v7 has no offset table; a reader that guessed would read the manifest as offsets | `dr-inspect.js` check *version* |
| A PDF re-save may not shrink a file | `pdf-lib` re-serialises, it does not recompress scans | the notice above the PDF action |
| The page holds 250 MB per file in memory | it is a tab, not a workstation; the ceiling is stated in the drop zone and enforced on add | `LIMITS` in `app.js` |
| A repacked package may be returned unchanged | images inside are already compressed | `repackOffice()` note |
| `-25.2% saved` is displayed as `25.2% larger` | a negative saving is not a saving | `renderDrReport()` ratio row |
