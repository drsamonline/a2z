# STATE — a resumable snapshot

Written to be read cold, by someone (or something) with no memory of how this got here.
Updated whenever the work stops.

Snapshot: **2026-11-30**, a2z **2.33.0**, commit `613f329` + this file.

## Where it is

| | |
|---|---|
| Repository | https://github.com/drsamonline/a2z |
| Live | https://drsamonline.github.io/a2z/ — GitHub Pages, branch `main`, folder `/`, no build step |
| CI | `.github/workflows/test.yml` — three jobs, green on `main` |
| Liveness | `.github/workflows/live.yml` — HTTP 200 from the deployed URL, every push and weekly |
| Licence | PolyForm Noncommercial 1.0.0, except the vendored libraries (MIT/OFL) and the wasm module (MIT) |
| Family | the CHCE fleet — eight repos, `PROJECT_OVERVIEW.md` shared byte-for-byte with `HCS`, `ziptastic`, `heavenzip` |

## What it does

Reads a ziptastic `.dr` archive (header, block table, offsets, manifest digest) and **decodes**
it with the engine's own WebAssembly module; converts and compresses files with the platform's
codecs. No upload, no account, no server, no telemetry, no CDN — every library is vendored.

| Action | State |
|---|---|
| Smart optimize, Image (format/quality/target size), Audio → Opus (bitrate) | working, asserted |
| Minify (CSS/HTML/JS/JSON), PDF re-save, Office/EPUB repack | working, asserted |
| ZIP (batch, level, reproducible), gzip, deflate, unzip, gunzip | working, asserted |
| `.dr` inspect, split-set reassembly, compare, manifest export, **decode + verify** | working, asserted |

## Verification, as it stands

| Suite | Count | Command |
|---|---|---|
| Node | 216 | `node test-node.js` |
| Headless Chromium | 146 | `node browser-check.js` |
| Engine cross-check | 116 fields | `node scripts/cross-check.js <ziptastic binary>` |
| Fuzzing | 3,000 mutations | `node scripts/fuzz.js 3000` |
| Accessibility | 0 violations × 3 states | `node scripts/a11y-check.js` (needs `axe-core`) |
| Weight | 306 KB of 320 KB first paint | `node scripts/perf-budget.js` |
| Coverage | 95.2% stmts / 75.6% branches | `npx c8 node test-node.js` |

Fixtures are engine-written and regenerate byte-identically: `tests/fixtures/`, produced by
`scripts/make-fixtures.sh` from a ziptastic release binary. CI fails if they drift.

## What is left

| Item | State |
|---|---|
| Nothing in the plan | phases 0–8 complete |
| Speculative enhancements | `docs/ENHANCEMENTS.md` — the menu, each with effort, risk and owner |
| Decisions not taken | Brotli/Zstd WASM; text canonicalisation; PDF page operations (they belong to `kosh`); a landing page |

## How to resume

```bash
git clone https://github.com/drsamonline/a2z.git && cd a2z
node test-node.js          # 216 assertions, no install needed
node browser-check.js      # needs puppeteer-core and a Chromium
node scripts/wasm-probe.js # the decoder module matches docs/WASM.md
```

Read in this order: `README.md` (what it is) → `docs/STATUS.md` (what is done, with the command
that proves each) → `docs/ENHANCEMENTS.md` (what is next) → `PROJECT_OVERVIEW.md` (the family
and its boundaries) → `AGENT_PROMPT.md` (the build plan and its phases).

## The two rules this repository is built on

1. **Never report a wrong result as a right one.** Every failure found in the last two days was
   a version of this: a clamped canvas reported as a conversion, an empty PDF reported as a
   success, an archive with duplicate names reported as complete, a dead Run button with no
   message.
2. **A claim without a command is a wish.** Every number in `README.md`, `docs/STATUS.md` and the
   badges is produced by a script, and CI diffs it. `VERSION` sat at 2.3.0 through fifteen
   releases precisely because one number was typed by hand.
