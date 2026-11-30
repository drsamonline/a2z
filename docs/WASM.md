# The decoder module a2z is waiting for

Status: **not present**. As of 2026-11-30 there is no WebAssembly build of `ziptastic`
anywhere in the family — no release asset, no CI artefact, no branch, no repository, and no
`.wasm` file in any of the eight repos. `docs/STATUS.md` records this as phase 8, the one
phase that cannot be finished from inside a2z.

This page is the contract for the day it exists, so that wiring it up is a file drop rather
than a redesign.

## What a2z cannot do today

It reads a `.dr` stream — header, block table, offsets, manifest digest — and proves the
*structure*. It cannot prove the *payloads*, because every backend (rANS, BWT/libbsc, PPMd,
LZMA2, the context mixer) is native code and the boundary in `PROJECT_OVERVIEW.md` §4
forbids implementing one here.

## What the module must provide

One module, one export surface. Names are proposals; the shape is what matters.

| Export | Signature | Notes |
|---|---|---|
| `chce_version` | `() -> i32` | the CHCE format version this build writes and reads; a2z refuses to decode with a build that disagrees |
| `chce_decode` | `(ptr_in, len_in, ptr_out, len_out) -> i32` | decode one whole stream; returns bytes written, or a negative error code |
| `chce_decode_block` | `(ptr_in, len_in, block_index, ptr_out, len_out) -> i32` | decode one block, so a2z can report per-block progress and stop early |
| `chce_last_error` | `() -> ptr` | a NUL-terminated ASCII message for the last failure |
| `malloc` / `free` | standard | or `--export-all` with a documented heap |

Requirements that are not optional:

1. **No network, no filesystem, no threads.** The app runs from `file://` on a USB stick.
2. **A stated memory ceiling.** A 250 MB archive needs its plaintext in memory; the module
   must fail cleanly at the ceiling rather than trap.
3. **A size budget.** First paint is 284 KB of 320 KB. A decoder belongs to the same
   "on demand" class as `pdf-lib` (517 KB, fetched only when a PDF is optimised), so
   ~500 KB compressed is the ceiling before the budget has to be renegotiated.
4. **Deterministic errors, not traps.** A corrupt block must return an error code a2z can
   print; a trap kills the whole tab.
5. **Licence clarity.** The module is a derivative of the engine, so it ships under the
   engine's licence (MIT), and `NOTICE.md` must say so.

## How a2z would use it

```
vendor/chce.wasm        the module
vendor/chce.js          the glue (emscripten or hand-written)
```

`app.js` checks `typeof CHCEWasm !== 'undefined'` — no request is made to find out, so the
"makes no network request" property survives. When it is present:

- the report's verdict gains a **Decode** action and a per-block progress bar;
- the "cannot prove" line changes from *"that a payload decodes to the right bytes"* to
  *"verified: 1,204 of 1,204 blocks decoded and their SHA-256 matched"*;
- a failed decode says which block, and why, from `chce_last_error`.

When it is absent — as it is now — the line says the payloads need the native engine, which
is true and is what the app already says.

## Verifying it

`node scripts/wasm-probe.js` reports whether the module is present and, if so, its size and
declared version. It is in CI as an informational step: it does not fail while the module is
missing, and it starts asserting the moment one appears.
