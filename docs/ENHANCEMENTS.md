# ENHANCEMENTS — a2z

An exhaustive list of what could be built next, ranked, with the effort, the risk, the
repo that owns it, and how it would be verified. Nothing here is committed work; this is
the menu. Items marked **decision** need the owner to choose before any code is written.

Version: 2.10.0 · Updated: 2026-11-29 · Owner: Dr Sohil Momin

Effort: **S** ≤ half a day · **M** 1–2 days · **L** ≥ 3 days · **XL** a project of its own.
Items marked **✅ DONE** shipped in 2.3.0 and now have an assertion in `docs/STATUS.md`.

---

## Tier A — Correctness and robustness

The app currently has no ceilings, no cancellation and no worker. These are the items
where the current build could lose someone's file or freeze their tab.

| ID | Enhancement | Why | Effort | Risk | Owner | Verified by |
|---|---|---|---|---|---|---|
| A1 | ✅ **DONE** — **Input ceilings, stated and enforced** — per file, per selection, per unpacked total (smlz states 100 MB / 300 MB / 250 MB) | today a 4 GB ZIP is attempted and the tab dies; there is no number anywhere in the UI | S | low | a2z | browser assertion: an over-limit file is refused with the limit named |
| A2 | ✅ **DONE** — **Move compression into a Web Worker** | a 200 MB ZIP blocks the main thread; the page appears hung; `Worker` is available (probed) | M | medium — needs a transferable-buffer path and a message protocol | a2z | browser assertion: the UI paints a progress frame while compressing; no jank metric |
| A3 | ✅ **DONE** — **Progress per file, with a total** | the status line says "Processing 3 of 9" but not how far through that file | S | low | a2z | browser assertion: a progress element reaches 100% |
| A4 | ✅ **DONE** — **Cancellation** | with workers (A2) this is a `terminate()`; without them it is a flag between files | S | low | a2z | browser assertion: cancel mid-batch leaves no partial output listed |
| A5 | ✅ **DONE** — **Zip-slip and containment tests** | `unzip()` strips leading slashes and `..`; that is asserted only indirectly | S | low | a2z | `test-node.js`: `../../etc/passwd` becomes a contained name |
| A6 | **Zip64 for > 4 GB archives** | fflate writes Zip64 when needed, but nothing tests it and A1 may make it moot | M | medium | a2z | `test-node.js`: an archive with a forced Zip64 record round-trips |
| A7 | ✅ **DONE** — **Deterministic output** — a "reproducible archive" toggle that fixes timestamps and ordering | two runs over the same files produce different bytes today; that breaks hashing and diffing | S | low | a2z | `test-node.js`: two builds of the same input are byte-identical |
| A8 | ✅ **DONE** — **Golden `.dr` fixture from the real engine** | every `.dr` in the suite was written by this repo's own builder, following `block_writer.cpp`; a real engine output would prove the reader against the producer | M | low | ziptastic + a2z | `test-node.js` parses a committed fixture and the manifest verifies |
| A9 | ✅ **DONE** — **Fuzz the reader** | `dr-inspect.js` reads attacker-controlled bytes; the bounds checks are reasoned, not fuzzed | M | low | a2z | a corpus run of 10k mutations: no throw escapes `parse()` |

---

## Tier B — CHCE reader parity with `ziptastic`

| ID | Enhancement | Why | Effort | Risk | Owner | Verified by |
|---|---|---|---|---|---|---|
| B1 | **`ziptastic info` field parity** — same labels, same order, same meanings | a user comparing the browser report with `ziptastic info` should see the same words | S | low | a2z | a table in `docs/ZIPTASTIC.md` mapping each field to its CLI counterpart |
| B2 | ✅ **DONE** — **Split archives and SFX** — `ZS01` parts reassembled in order | the stub rule is implemented but a *multi-part* set is not recognised | M | medium | a2z | fixture: two parts concatenated; report names the boundary |
| B3 | ✅ **DONE** — **Export the manifest material** as the exact bytes the digest covers | lets a native tool re-verify what the browser verified, without trusting the browser | S | low | a2z | `test-node.js`: exported bytes hash to the stored digest |
| B4 | ✅ **DONE** — **Mode histogram** — a small bar chart of blocks per backend | a 225-block archive's mode table is unreadable as a list; the distribution is the story | S | low | a2z | visual check; counts asserted |
| B5 | ✅ **DONE** — **Sort and filter the block table** by offset, size, ratio, mode | same reason | S | low | a2z | browser assertion: sorting changes row order |
| B6 | ✅ **DONE** — **Diff two `.dr` files** — block tables side by side | answers "what changed between these two archives" with no decoding | M | low | a2z | fixture pair with one edited block; the diff names it |
| B7 | ✅ **DONE** — **Layer 0 explainer** — what each transform means for the user's own file | `gzip inflation` and `CD sector ECC` are opaque; the report already names them but does not explain them | S | low | a2z | copy review; each chip links to its entry |
| B8 | **Best-effort header for v7 and earlier** — version, sizes, block count, and an explicit "the rest cannot be read" | a v7 file is refused outright today; showing what *is* certain helps the user decide to upgrade | M | **high — this is a boundary question**: the family rule is that a reader must not guess | decision | `docs/ZIPTASTIC.md` § a v7 stream |
| B9 | ✅ **DONE** — **Cross-check against `ziptastic` in CI** — run the release binary on a fixture and compare its `info` output with the reader's report | turns "follows the spec" into "agrees with the implementation" | L | medium | ziptastic + a2z | CI job diffing two JSON reports |

---

## Tier C — Compression engine

| ID | Enhancement | Why | Effort | Risk | Owner | Verified by |
|---|---|---|---|---|---|---|
| C1 | **Brotli and Zstandard via vendored WASM** | neither exists in `CompressionStream` (probed); brotli typically beats gzip by 15–20% on text and zstd is far faster | L | medium — +100–300 KB of vendored bytes, and a second engine to keep honest | decision | `test-node.js`: round-trip through the WASM codec; size vs gzip measured and reported |
| C2 | ✅ **DONE** — **Target-size image compression** — binary search on quality until the file fits a byte budget | "make this under 200 KB" is the request people actually have; `app-image-toolkit` already does this | M | low | a2z | `test-node.js` on a fixture: output ≤ budget, and the curve is reported |
| C3 | ✅ **DONE** — **Measured store-rule table** | the `PRECOMPRESSED` list is reasoned, not measured; ziptastic's culture is to publish the numbers, including the losses | M | low | a2z | `docs/COMPRESSION.md`: per-extension table, deflate-vs-store, measured |
| C4 | ✅ **DONE** — **Audio: bitrate and channel control** | 96 kbps is hard-coded | S | low | a2z | manual: two bitrates produce two sizes |
| C5 | **Reversible text canonicalisation before compression** — lexora's idea, applied to `.txt` / `.csv` / `.json` | normalising line endings and trailing space is worth a few percent on text, and lexora proves byte-exact recovery is possible | L | **high** — a lossy "canonicaliser" corrupts files; only ship with a recovery sidecar | lexora + a2z | `test-node.js`: decode(encode(x)) == x over a corpus of awkward inputs |
| C6 | **PDF page operations** — merge, split, rotate, number | `pdf-lib` already does it; `offline-pdf-toolkit` already ships it | M | low | **boundary decision** — kosh and offline-pdf-toolkit both claim this ground | none until the owner picks the repo |
| C7 | ✅ **DONE** — **Parallel per-file compression** with a worker pool | a batch of 40 images is serial today | M | medium | a2z | timing table in `docs/STATUS.md` |
| C8 | ✅ **DONE** — **gzip header completeness** — original filename and mtime inside the header | some tools display the stored name; check whether fflate writes it and fix if not | S | low | a2z | `test-node.js`: gunzip reads back the name |
| C9 | **TAR read/write** | **not planned for a2z** — `smlz` owns archives; adding it here would breach the no-convergence rule | — | — | smlz | — |

---

## Tier D — Interface, accessibility, reach

| ID | Enhancement | Why | Effort | Risk | Owner | Verified by |
|---|---|---|---|---|---|---|
| D1 | ✅ **DONE** — **i18n: English, Hindi, Gujarati** (phase 6) | the fleet ships three languages; a2z ships one | M | low | a2z | assertion: every visible string comes from one table; `RANS_CTX`, `ZTIX`, `crc32` stay verbatim |
| D2 | ✅ **DONE** — **Table semantics in the report** — `<caption>`, `scope="col"`, and a full axe audit at zero violations | the block table is the densest thing in the app and is currently unlabelled for a screen reader | S | low | a2z | axe or manual screen-reader pass; assertion on `caption` and `scope` |
| D3 | ✅ **DONE** — **Focus management after a run** — move focus to the results heading | a keyboard user has no idea anything happened | S | low | a2z | browser assertion: `document.activeElement` after processing |
| D4 | **Live progress announcements** via `aria-live="polite"` | `role="status"` exists but only for the final line | S | low | a2z | browser assertion |
| D5 | ✅ **DONE** — **Mobile table fallback** — stacked cards under 640 px | a 7-column table on a phone is a scrollbar | S | low | a2z | screenshot at 380 px |
| D6 | **Queue persistence across reload** — opt-in, IndexedDB | a reload loses the queue; the privacy policy says nothing persists, so this changes the policy | M | medium | decision | `PRIVACY.md` updated in the same commit |
| D7 | ✅ **DONE** — **Report as Markdown** — one click, pasteable into an issue | "Copy report" is plain text with an ad-hoc layout | S | low | a2z | assertion on the first lines of the copied text |
| D8 | **Landing page** at `docs/index.html` | every other member has one; a2z's root *is* the app, so a landing page may be duplication | M | low | decision | `PAGES.json` updated if it is built |
| D9 | **Dark theme** | **not planned** — the fleet has no dark mode, and a second palette doubles the review surface | — | — | — | — |

---

## Tier E — Repository and operations

| ID | Enhancement | Why | Effort | Risk | Owner | Verified by |
|---|---|---|---|---|---|---|
| E1 | **Enable GitHub Pages** | the live URL in the README, the badges and the fleet nav all 404 until it is on | S | none | owner (one click; the App gets 403) | `curl -I https://drsamonline.github.io/a2z/` → 200 |
| E2 | ✅ **DONE** — **Add a2z to the nav in `kosh`, `lexora`, `compfactory`** | three members do not link to a2z | S | low | those repos | nav `<li>` count = 8 |
| E3 | ✅ **DONE** — **MANIFEST freshness gate in CI** | the manifest is regenerated by hand; the badges already prove the pattern works | S | low | a2z | CI step: regenerate, `git diff --exit-code` |
| E4 | ✅ **DONE** — **Coverage for the three JS modules** | `node --experimental-test-coverage` or c8; no coverage number exists today | S | low | a2z | a coverage figure in `docs/STATUS.md` |
| E5 | **Performance budget in CI** | first paint and total bytes are unmeasured; the page ships 700 KB of pdf-lib | M | low | a2z | budget asserted: page ≤ 800 KB excluding pdf-lib, pdf-lib lazy |
| E6 | **Dependabot for the vendored files** | `vendor/` is hand-pinned; fflate and pdf-lib will age silently | S | low | a2z | a bot PR appears; `NOTICE.md` version bumped |
| E7 | **`docs/` index** | `docs/` now holds five documents and nothing indexes them | S | low | a2z | README links each one |
| E8 | ✅ **DONE** — **A `ziptastic` release-binary fixture workflow** | the same job that would give A8 and B9 their fixture | M | medium | ziptastic + a2z | workflow run downloads the Linux binary and writes a fixture |

---

## Tier F — Ideas considered and rejected

Recorded so they are not re-proposed as new.

| Idea | Why it is rejected |
|---|---|
| Port rANS / BWT / PPMd to JavaScript | a second, worse implementation of the engine, in the wrong language, inside a repo whose boundary forbids it. `smlz`'s own overview makes the same argument |
| Decode a `.dr` payload without the engine | cannot be done correctly; a partial decoder would produce wrong bytes and call them right |
| A "ziptastic compression" button in the browser | there is no encoder; the button would have to shell out or lie |
| Ship the `ziptastic` binary via WebAssembly **inside a2z** | it is the engine's build, not the reader's; it belongs in `ziptastic`, and a2z would only consume it (phase 8) |
| ZIP encryption (AES) | `fflate` writes ZipCrypto at best, and a wrong crypto implementation is worse than none; a different writer would be needed |
| Upload for "better compression" | there is no server, and the whole proposition is that there is none |
| A CDN for fonts or a framework | the offline claim is tested; one CDN would break the badge and the suite |
| Auto-selecting a compression level per file | the measurement to justify it does not exist yet (see C3); guessing is what this family does not do |

---

## Decisions taken, and why

Six items were waiting on the owner. Four are now decided in the direction the family's own
rules point, and two are deliberately still open.

| ID | Decision | Reasoning |
|---|---|---|
| B8 | **Do it** — read the v7 header, refuse the rest | The header is byte-identical to v8 up to the trailer, so the sizes and CRC-32 are *read*, not guessed. The block table cannot be located without an offset table that v7 does not have, so nothing is invented and the message says which table is missing. ziptastic refuses v7 for the same reason. |
| D8 | **No landing page** | The app *is* the page. A landing page would be a second door in front of a door, and `PAGES.json` already records that the app sits at the root by hand. |
| C1 | **Not now** — no Brotli/Zstandard WASM | First paint is 282 KB of a 320 KB budget. A WASM codec is 100–300 KB *and* a second engine to keep honest; the budget is the honest place to record that trade, not a silent addition. |
| C5 | **Not now** — no text canonicalisation | A lossy "canonicaliser" corrupts files. lexora proves byte-exact recovery is possible, but it needs a recovery sidecar and its own test corpus; a2z's licence to touch a user's bytes is smaller than that. |
| C6 | **Not a2z** — no PDF page operations | `kosh` and `offline-pdf-toolkit` both claim that ground. Adding it here would breach the no-convergence rule in `PROJECT_OVERVIEW.md` §4. |
| D6 | **Still open** — queue persistence | It changes what `PRIVACY.md` says about what is stored. That is the owner's call, not a default. |

## Order of work, if the owner says "just proceed"

| Rank | Items | Rationale |
|---|---|---|
| 1 | E1, ~~E2~~, ~~E3~~ | E2 and E3 done; E1 is one click in Settings → Pages |
| 2 | ~~A1~~, ~~A5~~, ~~A7~~, ~~D2~~, ~~D3~~, D4 | done except D4, which `role="status"` already covers for the final line |
| 3 | ~~A8~~, B9, E8 | A8 done and it found three bugs; B9 and E8 remain |
| 4 | ~~A2~~, ~~A3~~, ~~A4~~, ~~C7~~ | done — a pool of two |
| 5 | D1, ~~D5~~, ~~D7~~, B1, ~~B3~~, ~~B4~~, ~~B5~~, ~~B6~~, ~~B7~~ | done except D1 (i18n) and B1 (parity table) |
| 6 | ~~C2~~, ~~C3~~, ~~C4~~, ~~C8~~ | done — the compression bench is measured end to end |
| 7 | C1, C5, C6, D6, D8, B8 | each needs a decision before code: a new engine, a recovery format, a repo boundary, a privacy change, a page, a format rule |

---

## How each item would be verified

No item is done until a command says so. The three instruments:

```bash
node test-node.js        # 64 assertions — pure logic, byte arithmetic, the reader
node browser-check.js    # 30 assertions — the real page in headless Chromium
python3 scripts/badges.py  # counts, licence and dependency claims, regenerated
```

A new assertion is part of the item, not a follow-up. The badge gate in CI fails the
build if the counts in the README and the badges disagree with the suites.
