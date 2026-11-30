# The decoder module

Status: **shipped.** `vendor/ziptastic.wasm` (2.1 MB) + `vendor/ziptastic.js` (58 KB), taken
from `ziptastic` v1.5.0's `ziptastic-1.5.0-wasm.zip`. `tests/fixtures/prose.dr` decodes to its
original 113,812 bytes, byte-identical.

`ziptastic` v1.5.0 added `src/wasm_api.cpp`, `scripts/build-wasm.sh` and a `wasm/` directory
with a demo page and a Node CLI. This page records the interface a2z must code against —
which is not the interface I guessed before the source existed, and is why guessing was a
bad idea.

## The real interface

A C ABI over the engine, built with Emscripten and `MODULARIZE`, so the glue exports a
factory:

```js
const M = await createZiptastic();   // the default export of vendor/ziptastic.js
```

| Export | Signature | Meaning |
|---|---|---|
| `zt_compress` | `(ptr, len, level) -> i32` | 0 on success; `level` 0 = defaults, 1 = `-9`, 2 = `--max-ratio` |
| `zt_decompress` | `(ptr, len) -> i32` | 0 on success. Checks every per-block SHA-256 and the manifest digest, exactly as the CLI does |
| `zt_is_stream` | `(ptr, len) -> i32` | 1 if the bytes carry the `CHCE` magic |
| `zt_out_ptr` / `zt_out_len` | `() -> ptr` / `() -> size` | the result buffer; **reused by the next call**, so copy it out |
| `zt_out_release` | `()` | free the result buffer |
| `malloc` / `free` | standard | allocate the input |

Two flavours ship: `ziptastic.js` + `ziptastic.wasm` (serial — no `SharedArrayBuffer`, so
it runs on GitHub Pages) and `ziptastic-mt.*` (pthreads, needs COOP/COEP). **a2z takes the
serial one**, because the app is served from Pages without those headers.

## What a2z will do with it

Only `zt_decompress`. The boundary in `PROJECT_OVERVIEW.md` §4 says a2z reads and never
writes a `.dr`, and the encoder stays in `ziptastic` — the module exposes `zt_compress`
because it is the engine's own ABI, not because a2z needs it.

With the module present:

- the report gains a **Decode** action;
- decoding verifies every per-block SHA-256 and the manifest digest, which is the one thing
  the reader alone cannot prove;
- a failure names the engine's error code.

Without it, the verdict line says *"no decoder module is loaded"*, which is true today.

## What was learned wiring it up

| finding | consequence |
|---|---|
| the glue is an **ES module** (it uses `import.meta`) | it is loaded with a dynamic `import()`, not a `<script>` tag. The first attempt failed with *"Cannot use 'import.meta' outside a module"* |
| the serial module is **2.1 MB**, not the ~500 KB I guessed | recorded, and the on-demand budget in the probe is now 3 MB rather than a wish |
| the serial build needs no `SharedArrayBuffer` | it works on Pages, which cannot send COOP/COEP — the pthread flavour would not |
| a `file://` page cannot `import()` a sibling file | decode is unavailable from a USB stick, and the error says so rather than failing silently |

## Cost, and when it is paid

The module is fetched **only when someone asks to decode** — the same class as `pdf-lib`
(517 KB, fetched only when a PDF is optimised). First paint stays at 284 KB of the 320 KB
budget; `scripts/perf-budget.js` counts the module as on-demand, and the browser suite
asserts it is not fetched on load.

## Licence

The module is a derivative of the engine, so it ships under the engine's licence (MIT), and
`NOTICE.md` must say so. The app's own code stays PolyForm Noncommercial.

## Verifying

`node scripts/wasm-probe.js` — absent, it exits 0 and says so; present, it checks the magic,
the wasm version, the size budget and the glue's exports, and fails on any mismatch. It is
in CI, so the day the binary appears it is checked rather than assumed.
