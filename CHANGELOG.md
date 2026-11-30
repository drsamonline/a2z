# Changelog

Every entry names what changed and the assertion count at that tag. The count is the
number `node test-node.js` printed, not an estimate.

## 2.33.0 — 2026-11-30

A resumable snapshot, and the version drift that made one necessary.

**`VERSION` said 2.18.0.** It had said 2.18.0 through fourteen releases, and `sw.js`'s cache
name agreed with it — because the consistency test compared those two to *each other*. Two
numbers that agree with nothing else are still wrong. The test now also compares `VERSION` to
the newest heading in `CHANGELOG.md`, which is the record of what actually shipped.

**`docs/STATE.md`** is the snapshot: where the repository is, what it does, how it is verified
(every count with the command that produces it), what is left, how to pick it up cold, and the
two rules the work is built on. It is written for someone with no memory of this session,
which is what a saved state has to be.

362 assertions: 216 in `test-node.js`, 146 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.32.0 — 2026-11-30

The WebAssembly module landed, and a2z can now prove the payloads.

**P8 is done.** `ziptastic` v1.5.0 shipped `ziptastic-1.5.0-wasm.zip`; the serial flavour is
vendored as `vendor/ziptastic.wasm` (2.1 MB) + `vendor/ziptastic.js` (58 KB). A `.dr` report
now offers **Decode and verify payloads**, and decoding runs the engine's own
`zt_decompress` — which checks every per-block SHA-256 and the manifest digest, the one thing
the reader alone could never prove.

`tests/fixtures/prose.dr` decodes to its original **113,812 bytes, byte-identical**. In the
browser it takes 794 ms including the fetch.

**What wiring it up taught, all of it now written down:**

| finding | consequence |
|---|---|
| the glue is an **ES module** (`import.meta`) | loaded with a dynamic `import()`, not a `<script>` tag. My first attempt failed with *"Cannot use 'import.meta' outside a module"* |
| the module is **2.1 MB**, not the ~500 KB I guessed | the probe's budget is now 3 MB, measured rather than wished |
| the serial build needs no `SharedArrayBuffer` | it works on Pages; the pthread flavour would not, because Pages cannot send COOP/COEP |
| a `file://` page cannot `import()` a sibling | decode is unavailable from a USB stick, and the error says so |

**Two assertions worth their weight.** The synthetic stream the suite builds has *fabricated*
digests, and the engine refuses it with error code 6 — proving the reader's "structurally
sound" and the engine's "the bytes are right" are different claims, and that a2z does not
pretend otherwise. And the module is asserted **not fetched on load**: first paint stays at
306 KB of the 320 KB budget, and the 2.1 MB arrives only when someone asks to decode.

360 assertions: 214 in `test-node.js`, 146 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.31.0 — 2026-11-30

Asked to wire up the ziptastic WebAssembly build. There isn't one — so this is the contract
for it, and the app now states which side of it it is on.

**The check, and what it found.** No `.wasm` file exists in any of the eight repositories; the
ziptastic release assets are `linux-x86_64` and `windows-x86_64.exe`; its CI artefacts are the
same two; there is no wasm branch, no wasm repository, and no emscripten build script. The
HCS vault's nineteen `emscripten` references are zstd's own vendor examples.

| looked at | result |
|---|---|
| release assets, `v1.4.5` | linux + windows only |
| CI artefacts | `ziptastic-windows`, `ziptastic-1.4.5-linux-x86_64` |
| branches | `main`, two fix branches |
| code search, whole account | **0** `.wasm` files |

**`docs/WASM.md`** is the contract for the day it lands: the exports a2z needs
(`chce_version`, `chce_decode`, `chce_decode_block`, `chce_last_error`), no network or
filesystem, a stated memory ceiling, ~500 KB as the on-demand budget, deterministic error
codes rather than traps, and the licence note. It says plainly what a2z can and cannot prove
today.

**`scripts/wasm-probe.js`** checks for `vendor/chce.wasm`. Absent — the current, documented
state — it exits 0 and says so. Present, it validates the magic, the version, the size
budget and the glue's exports, and fails on any mismatch. It is in CI, so the day a build
appears it is checked rather than assumed.

**The report says which case it is.** The verdict line now reads *"no decoder module is
loaded (docs/WASM.md)"*, and switches to *"a decoder module is loaded"* the moment
`window.CHCEWasm` exists. Checked by global, so the "makes no network request" property is
untouched. One assertion holds it.

355 assertions: 214 in `test-node.js`, 141 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.30.0 — 2026-11-29

Six behaviours that worked were never asserted — and one that mattered was security.

**A file name is data, not markup.** Every place a name is rendered goes through
`escapeHtml`, and a file called `<img src=x onerror="window.__xss=1">.txt` produces no
element, runs no script, and shows verbatim. That was already true; it is asserted now,
because the day someone adds an `innerHTML` without it is the day this app becomes an
injection vector.

**Also asserted, all previously working and untested:**

| behaviour | assertion |
|---|---|
| an empty ZIP | refused with the file name and a reason |
| **Download all** with two outputs | offered, and covers both |
| `unzip` of a folder tree | both entries, traversal name contained |
| `gunzip` | the `.gz` suffix stripped from the output name |
| `deflate` | `.zz`, round-trippable |

Six assertions, and the suite now runs every action the app offers at least once.

354 assertions: 214 in `test-node.js`, 140 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.29.0 — 2026-11-29

A corrupt PDF was replaced by an empty one, and three corrupt inputs are now tested.

**The PDF case.** `pdf-lib` is lenient enough to "load" a file that is not a PDF and hand
back a document with **no pages**. Saving that produces a small, valid, empty PDF — and the
app reported it as a result. The user's document would be gone, replaced by nothing, with a
green tick beside it.

Two guards: a load that throws is reported as *"could not be read as a PDF … choose ZIP to
keep the original"*, and a document whose page count is zero (or whose page count cannot be
read at all — `getPageCount()` throws on the garbage case) is refused the same way.

**Three corrupt inputs, asserted.** PDF, audio and image each now have to fail as corrupt,
quickly, and with a reason:

| input | outcome |
|---|---|
| a 12-byte "PDF" | refused in 0.6 s — *no readable pages* |
| an ID3 header with nothing after it | refused in 0.7 s — *unable to decode audio data* |
| a PNG signature and three bytes | refused — *could not be decoded as an image* |

The third one had already been fixed in 2.28.0; it is asserted now so it stays fixed.

**A probe that lied.** My first version of this test reported the image case as "hung" — it
had picked the explicit Image action without choosing a format and quality, so the Run
button was correctly disabled and nothing happened. The probe now sets them, which is also
what a person does.

343 assertions: 214 in `test-node.js`, 129 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.28.0 — 2026-11-29

"Smart optimize" could not be run.

**The dead end.** Choosing it left the Run button **disabled**, and the controls that would
have satisfied it were hidden: the availability check required a format and a quality for
`auto` as well as for `image`, while the image options only appear once a quality is chosen.
A person picked the most obvious option, got a grey button, and no message explaining it.

| fault | fix |
|---|---|
| `auto` required image options it never shows | only the explicit Image action requires them |
| `convertImage()` read the empty selects directly, so `auto` produced `image/` as a MIME type and failed | one resolved `chosenFormat` / `chosenQuality` with defaults (`jpeg`, 0.82) |
| an undecodable image left the promise pending — `image.decode()` does not always reject | `loadImage()` wires `onerror` **and** a 20-second timeout, so a broken file fails as a broken file |

**The last one is why the earlier probe hung for 90 seconds.** A three-byte PNG is not an
image, and `decode()` simply never settled: the run stopped with the button disabled and no
error row. It now rejects in 36 ms with a sentence that says the original is untouched.

Four assertions: `auto` runs without a format, the image options stay hidden, a real image
converts, and an undecodable one is **preserved in a ZIP** with the reason attached rather
than lost.

338 assertions: 214 in `test-node.js`, 124 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.27.0 — 2026-11-29

The Office and EPUB action had never worked, and no test noticed.

**Three faults, stacked.** The first two hid the third.

| # | fault | what a user saw |
|---|---|---|
| 1 | the worker's repack passed `entry.bytes` where `Compression.unzip` puts the data in `entry.data` | "Expected bytes, a string or an ArrayBuffer" — **every** Office/EPUB/ODT file failed |
| 2 | the worker took ownership of the buffer it was given (transferables), detaching the caller's view; `repackOffice` then compared `repacked.length >= bytes.length` against a **detached** array, which reads 0 | "already at its smallest — returned unchanged", i.e. an **empty file** reported as success |
| 3 | repack was implemented twice — in the worker and in `compression.js` — so the OCF rule I had just added (EPUB/ODF require `mimetype` **first and stored**) applied to neither path the app used | a repacked EPUB that readers reject |

**Fixed at the root.** `repackWithProgress` delegates to `Compression.repack()`, which owns
the rules; the worker gets a copy so the caller's bytes survive; the size is recorded before
the call. The Office action now works, and a repacked EPUB keeps `mimetype` first and stored
— asserted in the suite, which now runs the action at all.

**Why it survived.** Every test I had written ran images, audio, text, ZIP and `.dr` — the
office path was the one action with no assertion. It had been broken since the worker was
introduced in 2.4.0, through twenty-three releases.

334 assertions: 214 in `test-node.js`, 120 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.26.0 — 2026-11-29

Two files with the same name produced two outputs with the same name.

**The ordinary case.** A photo called `photo.jpg` in two folders is what a person actually
drops. Both converted to `photo.jpg`, so the second download overwrote the first — and the
batch archive held two entries called `photo.jpg`, which loses one on extraction. The app
reported success in both cases.

**Names are now unique per run:** `photo.txt.gz` and `photo-2.txt.gz`. The number goes
before the *first* extension, so `photo.txt.gz` becomes `photo-2.txt.gz`, not
`photo.txt-2.gz` — it belongs to the name, not to the last suffix. The same rule applies to
the entries inside a batch archive, so nothing in a ZIP is ever dropped for sharing a name.

Four assertions: the outputs differ, the numbering lands before the extensions, the archive
keeps both files, and its entries are named apart too.

**A test-hook gap found on the way:** `window.__lastOutput` was set only in the per-file
path, so the batch archive was invisible to the suite — it read the previous action's blob
and failed with "invalid zip data". The batch branch sets it now.

325 assertions: 210 in `test-node.js`, 117 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.25.0 — 2026-11-29

The minifier was corrupting files.

**It collapsed whitespace across the whole file.** That is right for JSON and wrong for
everything else, and the damage is silent:

| input | what the old minifier did |
|---|---|
| `content: "two  spaces"` | became `content:"two spaces"` — a different string |
| `url("data:…,<svg  />")` | the data URI was rewritten |
| `<pre>  keep   this` | the preformatted block was reflowed |
| `` `keep   ${x}` `` | the template literal lost its spacing |

**Rewritten with a scanner.** `protectRegions()` finds the places where whitespace carries
meaning — quoted strings, `url(…)`, template literals, `<pre>`, `<textarea>`, `<script>`,
`<style>` — and whitespace is collapsed only between them. Comments are removed from the
unprotected chunks, so a `//` inside a string survives and a real comment does not.

**A bug in my own first attempt, caught by the output.** The first version protected the
comments along with the strings, so they were never removed — the minifier stopped minifying.
Protecting a region and deleting it are opposites, and I had written both.

Eight assertions now hold the behaviour: two for CSS, two for HTML, three for JS, and one
that comments still go.

321 assertions: 210 in `test-node.js`, 113 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.24.0 — 2026-11-29

An image that would have come out cropped, reported as a success.

**The canvas clamps, and the assignment does not fail.** Safari caps a canvas around 16.7 MP;
assigning a larger size silently yields a smaller canvas, so a 50 MP photo became a cropped
JPEG and the app reported "smaller" — a wrong result presented as a right one, which is the
one thing this family does not do. Three guards now:

| guard | when |
|---|---|
| a stated **100 MP ceiling** | above that every browser is on its own |
| the canvas **size is checked after assignment** | if it was clamped, the conversion is refused and says so |
| a **zero-byte output** is refused | an empty blob is not a smaller file |

Each refusal ends "Nothing was written", so the original is never in doubt.

**Tested by simulating the clamp.** The suite patches `HTMLCanvasElement`'s width and height
setters to cap at 4096, draws a 5000×4000 image *before* patching so it is genuinely larger
than the cap, then converts it — and expects a refusal rather than a crop. Chromium does not
clamp, so without the simulation this path would never run here.

**One more hidden-button click.** The Clear button is hidden when the queue is empty, so
`page.click('#clear-files')` failed whenever there was nothing to clear. Six call sites now
go through one helper that clicks through the DOM.

313 assertions: 210 in `test-node.js`, 103 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.23.0 — 2026-11-29

Two failure paths that were wrong, found by asking what happens when the thing that is
supposed to work does not.

**The service worker answered a failed asset with the HTML page.** Its catch branch returned
`cached || caches.match('index.html')` for *every* request, so a script that could not be
fetched came back as `text/html` — a MIME error that points at the wrong thing entirely.
Only a navigation may fall back to the page now; an asset that is neither cached nor
fetchable returns `Response.error()`, and the browser reports a network failure, which is
what happened.

**A worker that failed to load failed the file.** `inWorkerOrHere()` awaited the worker's
promise and let any rejection become an error row — so a missing `worker.js` meant "could
not process" instead of the main-thread fallback that exists for exactly this. Anything
except a user cancellation is now retried on the main thread. The test serves `worker.js`
as a 500 and asserts the file still compresses.

**The service worker is now tested where it can be.** A browser test cannot reach that
branch: DevTools offline mode blocks the *page's* requests, and a worker's own `fetch` still
goes out — the first attempt at this test passed for the wrong reason (it read `status 200`
because the worker's fetch reached the network). The handler is loaded in `test-node.js`
with stubs and called directly: navigation falls back to the page, an asset gets an error, a
cross-origin request and a `POST` are left alone.

313 assertions: 210 in `test-node.js`, 103 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.22.0 — 2026-11-29

A ceiling on how many files, a cache checked rather than assumed, and the last hand-typed
numbers generated.

**A count ceiling, not just a size one.** The queue refused 250 MB files and 750 MB
selections but accepted any *number* of them: two thousand tiny files rendered two thousand
rows, and a ZIP cannot hold more than 65,535 entries anyway. `LIMITS.files = 500`, stated in
the drop zone beside the other limits, and refused with the number in the message.

**The service worker's cache is now inspected, not trusted.** The offline test proved a
reload works; it never proved *why*. It now reads the cache directly: one versioned name
(`a2z-v…`), the page and `app.js` present, the vendored `fflate` present, and at least
fifteen entries — the whole precache list.

**The last hand-typed counts are generated.** `docs/STATUS.md` was the one file still
carrying numbers I updated by hand each release, which is exactly the class of bug that left
`VERSION` at 2.3.0 for fifteen releases. `scripts/badges.py` writes its Node, Chromium and
total rows now, and CI diffs the file.

305 assertions: 205 in `test-node.js`, 100 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.21.0 — 2026-11-29

The accessibility audit now checks the states that matter, and the live site has a gate.

**axe was auditing the empty page.** That is the easy half: the report panel, the results
list and the disabled controls only exist after work is done. The audit now loads a real
`.dr`, then runs a real compression, and audits each state in turn. It found three more
failures that the empty page could not:

| state | what | measured |
|---|---|---|
| a loaded report | the 15 header labels and the section captions at 10 px in `slate-400` | **2.56:1** |
| a loaded report | `#file-count` in `slate-400` | **2.56:1** |
| a finished run | the **disabled Run button** — `opacity: .45` washed its own white label | **2:1** |

The labels are `slate-500` now (4.8:1), and the disabled button carries real colours
instead of a translucent copy of the enabled one. All three states audit clean.

**`live.yml`** checks the deployed URL, which nothing did before: the Pages build job proves
files were uploaded, not that a person opening the link sees anything. It waits up to five
minutes for the deploy, then asserts HTTP 200, the app's title, and that the seven files the
page loads are all served. It runs on every push to `main`, and weekly — a deploy that rots
is a deploy that broke.

299 assertions: 205 in `test-node.js`, 94 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations across three states.

## 2.20.1 — 2026-11-29

CI is green on `main`, and the two Dependabot pull requests were failing for a real reason.

**The four failures, in the order they surfaced.** Each one was hidden behind the last, so
fixing the first simply revealed the second:

| # | job | failure | cause |
|---|---|---|---|
| 1 | browser | `Cannot find module '/usr/lib/node_modules/puppeteer-core'` | the sandbox's absolute path, baked into the script |
| 2 | cross-check | `not executable: ./ziptastic-*-linux-x86_64` | `ZT=./ziptastic-*` does not glob — an assignment is not word-split |
| 3 | browser | `Cannot find module '/scratch/work/repo/dr-inspect.js'` | another absolute path, inside the fixture builder |
| 4 | cross-check | `ziptastic-1.4.5-linux-x86_64: command not found` | a relative `ZT` without `./` — the shell does not search the current directory |

All four are the same mistake in different clothes: **a script that only runs where it was
written.** `scripts/browser.js` now resolves Puppeteer and Chromium wherever they are;
`make-fixtures.sh` makes a relative `ZT` absolute; the fixture builder requires its module
by path, not by the sandbox's.

**Dependabot was right to fail.** Both PRs edit `.github/workflows/test.yml`, which was in
`MANIFEST.json` — so the manifest went stale the moment an action version changed. The
manifest describes what *ships*, not how the repository is built; the workflow is out of it
now, and a version bump no longer reads as a stale app.

205 assertions in `test-node.js`, 94 in `browser-check.js` — both green on a runner, for the
first time.

## 2.20.0 — 2026-11-29

The CI workflow had never passed, and Pages was already live.

**CI was failing on every push, three runs in a row.** I had been writing "in CI" about
gates that had never gone green. Two causes, both mine:

| job | failure | cause |
|---|---|---|
| `browser` | `Cannot find module '/usr/lib/node_modules/puppeteer-core'` | the sandbox's absolute path was baked into `browser-check.js` — a script that only runs where it was written |
| `cross-check` | `not executable: ./ziptastic-*-linux-x86_64` | `ZT=./ziptastic-*` does not glob: a variable assignment is not word-split |

**Fixed properly.** `scripts/browser.js` resolves Puppeteer and Chromium in order — the
full `puppeteer` package (what CI installs), `puppeteer-core`, then the sandbox's system
copy — and takes the browser from `PUPPETEER_EXECUTABLE_PATH`, then `/usr/local/bin/chromium`,
then whatever Puppeteer downloaded. All three browser scripts use it, so the same file runs
on a runner and here. The workflow resolves the engine binary once and passes the path.

**Pages is live.** `https://drsamonline.github.io/a2z/` — status `built`, source `main` / `/`,
HTTPS enforced. The Pages deployment has succeeded on every push; the earlier "needs your
click" was wrong, because the sandbox cannot reach `github.io` to check, and I read the
API's 404 from before it was enabled as if it were still current. It is not.

299 assertions: 205 in `test-node.js`, 94 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations.

## 2.19.0 — 2026-11-29

Two constants that had drifted, and the USB-stick claim turned into a test.

**`VERSION` said 2.3.0.** It has said 2.3.0 since the release that set it — fifteen releases
ago. Every changelog entry since named a version the file did not. The new consistency
section in `test-node.js` compares the file against `sw.js`'s cache name and against the
tests badge in the README, so a release that forgets to bump it now fails.

**`sw.js` cached as `a2z-v2.9.0`.** A cache name that never changes is a cache that never
invalidates on a version bump. It is `a2z-v2.18.0` now — and the assertion is what keeps the
two together, because neither is something anyone remembers to update.

**"Works from a USB stick" is now a test.** The browser suite opens the same page from
`file://`, which is the one path where a worker cannot be created:

| check | result |
|---|---|
| the page loads from disk | 0 errors |
| a worker can be created | **no** — the main-thread fallback is used, as designed |
| the compression engine is still there | yes |
| a file compresses from a `file://` page | `from-disk.txt.gz`, smaller |
| errors raised by the work | 0 |

That is the difference between a claim in a README and a claim with a command behind it.

**And the counts are now generated, not typed.** `scripts/badges.py` writes the badge, the
README's alt text and both command comments in `README.md` and `AGENT_PROMPT.md` from one
run, and CI diffs all of them. Hand-syncing those numbers every release is what let `VERSION`
sit at 2.3.0 for fifteen of them.

299 assertions: 205 in `test-node.js`, 94 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations.

## 2.18.0 — 2026-11-29

Phase 6 was declared done while half the page was still English. Now it is not.

**The gap, measured.** A script that walks every visible text node in the page body and
asks whether it has a `data-i18n` ancestor found **96 strings** with none: the whole
Compression section, the whole Ziptastic panel, the Formats grid, the three steps, the
footer, the audio bitrates, the queue checkbox. The assertion for phase 6 only checked the
keys it already had, which is exactly the shape of test that cannot find this.

**What is translated now** — 61 more keys, three languages: the compression cards and their
body text, the Ziptastic panel (label, intro, can/cannot, the engine command, the empty
state, the split-part hint), the formats grid with its five card bodies, the three steps and
their bodies, the footer, the conversion note, and the queue checkbox.

**What is deliberately not**, and now written down as an allowlist in the test: proper nouns
(`a2z`, `ziptastic`, `fflate`, `export-kit`, the seven fleet members), language names in
their own script, the licence name, the domain, the format lists
(`JPG · PNG · WebP · …`), the two shell commands, and the fleet nav — that nav is the same
English block in every repository of the family, and translating it in one of them would
make the family's own pages disagree.

**The assertion is now the real one:** every visible string is either translated or on that
allowlist, and the test fails on the 97th. That is the difference between "we translated the
strings we had" and "the page is translated".

288 assertions: 200 in `test-node.js`, 88 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations.

## 2.17.0 — 2026-11-29

An accessibility audit found four real problems, and the fixtures were proved reproducible.

**axe-core, on the real page.** The first run found 21 contrast failures and two structural
ones:

| what | measured | fix |
|---|---|---|
| primary blue on the page's own `#fafafa` | **4.33:1** (needs 4.5) | `#0064b1` — same hue, **5.0:1**, and 6.4:1 for white on it |
| 11 px hint lines in `slate-400` | **2.45:1** | `slate-500`, 4.8:1 |
| fleet nav descriptions (`opacity: .6`) | **2.5:1** | a solid `#555`, same weight, 6.9:1 |
| footer licence line in `slate-400` | **2.56:1** | `slate-500` |
| the two drop zones | `role="button"` wrapping a focusable `<input>` — **nested-interactive** | they are `<label for>` now, so click and keyboard go through the input itself |
| the logo link and the drop zone | visible text not in the accessible name | the `aria-label` that contradicted it is gone |

**One bug the fix introduced, and the assertion that caught it.** Making the drop zone a
`<label for>` put the "Remember this queue" checkbox *inside* it — so ticking the box would
also have opened the file picker. The checkbox is outside the label now, and an assertion
checks it stays there.

**`scripts/a11y-check.js`** serves the page, runs axe with the WCAG 2.1 AA and
best-practice rules, and fails on `serious` or `critical`. It is in CI. Current state:
**0 blocking, 0 advisory**.

**The fixtures are reproducible, and CI checks it.** Running `scripts/make-fixtures.sh`
twice produces byte-identical files, so the cross-check job now regenerates all ten and
fails if the committed ones differ. Getting there found two bugs in the script itself: it
wrote a different `note.txt` than the committed fixture came from, and it asked the engine
for `info` on a split part, which is not a stream — the engine refused it, correctly, and
the script treated that as its own failure.

288 assertions: 199 in `test-node.js`, 88 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations, 0 axe violations.

## 2.16.0 — 2026-11-29

A corrupt archive that reported success, and a fixture that made the offset rules explicit.

**A6 — the ZIP ceiling was not untested, it was unsupported.** fflate 0.8.2 has no Zip64 —
the string does not occur in the build at all. Past 65,535 entries it does not fail, it
writes an archive whose entry count has wrapped:

| entries | what came back |
|---|---|
| 65,535 | 65,535 — correct |
| 65,536 | **"the archive is empty"** |
| 70,000 | **4,464** (70,000 − 65,536) |

A corrupt archive that reports success is worse than a refusal, so `Compression.zip()` now
refuses above 65,535 entries or 4 GiB − 1 of input, with the numbers in the message. Both
ceilings are exported so the UI can quote them, and three assertions hold the guard.

**SFX, with a real stub.** `sfx.dr` is `prose.dr` behind a 512-byte DOS stub, written by
the engine and then prefixed. It proves the offset rule on a real file: the table stores
**20**, the file position is **532**, and both are reported.

**And that fixture found a parity mistake.** `ziptastic info` prints a block's position in
the *file*; the offset table stores it relative to the stream. They agree on every
unstubbed archive, which is why nobody noticed — on `sfx.dr` they differ by the stub. The
cross-check now compares the file position, `docs/ZIPTASTIC.md` records which is which, and
the comparison reads **116 fields agree, 0 disagree** over nine fixtures.

**The reader is fast, asserted.** A 400-block stream parses and verifies in under 100 ms
each — the claim the README makes, now a test rather than a hope.

281 assertions: 199 in `test-node.js`, 84 in `browser-check.js`, 116 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.15.0 — 2026-11-29

A split archive is now read as what it is: several parts of one stream.

**B2 — split sets.** `ziptastic c --split-size N` writes `out.001`, `out.002`, … Each part
is a slice of one already-compressed stream followed by a 16-byte footer —
`u32 index | u32 count | u32 total stream length | "ZS01"`. The footer is what tells a part
apart from a download that stopped early, so the reader reads it instead of guessing.

Drop all the parts on the `.dr` panel and they are reassembled by payload, in index order,
with the total checked against the footer. **The reassembly reproduces `prose.dr` byte for
byte** — asserted in `test-node.js`, which is the strongest check available on it.

**What a lone part says now.** Before this, dropping `out.001` produced *"block header at
byte 37237366456323 runs past the trailer"* — accurate arithmetic on bytes that are not an
offset table, and useless to a person. It now says which part it is, how many there are, and
that `cat` is the wrong way to join them: each part ends with a footer that would land in
the middle of the stream.

**Also handled:** a missing part is named (`part 2 of 3 is missing`), a duplicated part is
refused, parts that disagree about their count are refused, and a whole archive is not
mistaken for a part.

264 assertions: 180 in `test-node.js`, 84 in `browser-check.js`, 96 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.14.0 — 2026-11-29

The "Download project ZIP" button is gone, and this repository is deployed on GitHub Pages
only.

**Removed: the project ZIP button.** It sat in the header, fetched sixteen files back from
the server it was served from, and zipped them — a download button for the page you are
already looking at. The repository is the source: `git clone`, or the green Code button.
The handler, its file list and the `nav.download` string all went with it.

**Deployment is GitHub Pages and nothing else.** There is no `netlify.toml`, no
`_redirects`, no build hook and no deploy configuration of any kind in this repository, and
nothing has ever been deployed from here to Netlify. `PAGES.json` records that the app sits
at the root of `main` by hand, which is the whole deployment story.

**To enable it:** the owner flips one switch —
`https://github.com/drsamonline/a2z/settings/pages` → *Source: Deploy from a branch* →
branch `main`, folder `/` → Save. The API refuses this to the app's token (403), which is
why it is a click rather than a commit.

248 assertions: 168 in `test-node.js`, 80 in `browser-check.js`, 84 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.13.0 — 2026-11-29

A 517 KB download that should never have happened, and the last open decision taken the
only way that keeps a promise.

**pdf-lib was not lazy.** It was loaded with `defer`, which downloads the script on every
visit — 517 KB, more than the entire rest of the page — while the performance notes called
it "on demand". It is now injected only when a PDF is actually optimised. Measured: the
first visit was 285 KB of app plus 517 KB of pdf-lib; it is now 285 KB, and the 517 KB
arrives if and only if someone optimises a PDF. Two assertions hold that: not fetched on
load, fetched when a PDF is optimised.

**D6 — the queue can be remembered, off by default.** This was the last decision waiting on
the owner, and the honest way to take it was not to change the default. A checkbox, off,
labelled "Remember this queue on this device (names and sizes only)". Ticking it writes one
`localStorage` key holding a name, a size and a last-modified stamp per file; the bytes are
never stored, and the browser would not let the page read them back. Untick it, or press
Clear all, and the key is removed. On the next visit the app says which files were queued
and asks you to add them again.

`PRIVACY.md` says exactly that, and the four new assertions check it: nothing stored by
default, only names and sizes when asked, forgotten on clear, and no other key ever written.

248 assertions: 168 in `test-node.js`, 80 in `browser-check.js`, 84 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.12.0 — 2026-11-29

Two more fixtures, and the cross-check now covers 84 fields instead of 60.

**`max-ratio.dr`** — `--max-ratio` also turns on the coarse index, so the flag byte is
`0x03`: **two flags at once**, which the old reader would have called one flag and two
reserved bits. The assertion checks the byte, both names, and that the stream is not
reported as failing.

**`png.dr`** — a real 200×200 PNG, so the engine chooses a backend for an image rather
than for prose. It chose `RANS_CTX`; the reader names it and verifies the manifest.

**The cross-check grew with them.** `scripts/cross-check.js` compares every field both
sides report, and now runs over six fixtures: **84 fields agree, 0 disagree** (was 60 over
four).

**A finding worth recording: Layer 0 did not fire.** The nested-ZIP and PNG inputs were
built to trigger the container transforms and the 1.4.5 release did not apply them — the
ZIP came back `RAW` at a 0% ratio. That is the engine declining, not a reader problem, and
`docs/STATUS.md` records that only the CSV numeric transform has been observed in a real
stream so far. Guessing at a transform that never fired would have been the worse outcome.

235 assertions: 168 in `test-node.js`, 74 in `browser-check.js`, 84 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.11.0 — 2026-11-29

The last untested path has a test, and the plan is complete.

**O8 — audio.** It was the one action with no assertion, because it needed a decodable
file. The suite now builds one: 0.6 s of 440 Hz, 8 kHz, 16-bit mono, written as a WAV in
the test itself — no binary fixture, nothing to go stale. WebAudio decodes it,
MediaRecorder records it as Opus, and the assertion checks the output name and that the
bitrate the user chose is the bitrate reported back.

That closes the list: every action in the app now has an automated assertion behind it.

221 assertions: 147 in `test-node.js`, 74 in `browser-check.js`, 60 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.10.0 — 2026-11-29

A v7 archive is still refused — but its header is read rather than ignored, and four of the
six open decisions are now decided.

**B8 — the legacy header.** The CHCE header is byte-identical to v8 up to the trailer, so a
v7 stream's sizes, block count, CRC-32 and flags can be *read*, not guessed. The block table
cannot be located without an offset table that v7 does not have, so nothing is invented: the
report shows the header values and says which table is missing, and the browser shows it as
an amber "header readable, table not" card rather than a red refusal. ziptastic refuses v7
for the same reason, and the message says so.

**Four decisions, written down.** `docs/ENHANCEMENTS.md` now has a *Decisions taken* table:
B8 done; no landing page (the app is the page); no Brotli/Zstandard WASM for now (first paint
is 282 KB of a 320 KB budget, and a second engine is not a silent addition); no text
canonicalisation (a lossy canonicaliser corrupts files, and byte-exact recovery needs its own
corpus); PDF page operations stay in `kosh` and `offline-pdf-toolkit`, because the
no-convergence rule in `PROJECT_OVERVIEW.md` §4 exists for exactly this. Queue persistence is
still open: it changes what `PRIVACY.md` promises, which is the owner's call.

218 assertions: 147 in `test-node.js`, 71 in `browser-check.js`, 60 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.9.0 — 2026-11-29

Phase 7: a first visit is enough to run offline — and the test harness now proves it.

**The service worker.** `sw.js` precaches the app's own files and serves them cache-first,
refreshing in the background so an update lands on the next visit rather than the next
release. It is scoped to this origin, refuses anything cross-origin, and caches **not one
byte of the user's files** — there is no fetch in the app for them to reach. `PRIVACY.md`
now says exactly that, in its own section: your files are still nothing, the app's own
bytes are a cache.

**The exit test the plan asked for.** "Load once, kill the network, reload" is now an
assertion: the browser suite registers the worker, waits for it to activate, sets the
browser offline, reloads, and checks that the workspace heading and the engine line are
there. It is the difference between a claim and a test.

**The harness had to change to test it.** A service worker cannot register through
puppeteer's request interception — the script fetch fails with an unknown error. So
`browser-check.js` now serves the repository from an in-process `http.createServer` on a
random port instead of intercepting requests. That is closer to the real thing anyway: the
"every request was served locally" assertion now watches a genuine server's traffic rather
than a handler that answers everything.

**What the cache does not do.** It does not make the app work from a `file://` URL — no
service worker can — and the fallback to the main thread for compression is unchanged.

211 assertions: 143 in `test-node.js`, 68 in `browser-check.js`, 60 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.8.0 — 2026-11-29

Two workers instead of one, and the first coverage number this repository has.

**C7 — the pool.** `engine.js` now runs up to two workers (capped by
`hardwareConcurrency`), round-robins jobs across them, and the runner keeps two files in
flight. Four jobs submitted at once all complete; each worker still handles its own
messages in order, so progress reporting stays honest. The batch ZIP is still one job.

**A dead loop removed.** The concurrency change left the old sequential loop behind a
`const legacyLoop = false`. It is gone — dead code behind a constant is still dead code.

**E4 — coverage.** `npx c8` over the three modules, in CI:

| module | statements | branches | functions |
|---|---|---|---|
| `compression.js` | 91.7% | 69.2% | 91.3% |
| `dr-inspect.js` | 98.5% | 81.4% | 94.1% |
| `i18n.js` | 92.9% | 66.7% | 57.1% |
| **all three** | **95.2%** | **75.6%** | **87.2%** |

**The language table has tests of its own.** Thirteen assertions in `test-node.js`:
every `data-i18n` key in the markup exists, every `I18n.t()` key in the scripts exists,
every entry carries all three languages with none empty, no translated string smuggles in
a technical token, Hindi is Devanagari and Gujarati is Gujarati script, and an unknown key
returns itself rather than `undefined`. That last one is the difference between a visible
bug and a page that silently says `undefined`.

208 assertions: 143 in `test-node.js`, 65 in `browser-check.js`, 60 cross-checked fields
against the engine, 3,000 fuzz iterations.

## 2.7.0 — 2026-11-29

Phase 6: the interface in English, Hindi and Gujarati.

**One table, no framework.** `i18n.js` holds every string the interface says in its own
voice — navigation, hero, the workspace labels, all twelve actions, buttons, statuses, the
report's labels, and the quick-tool list — in three languages. The markup carries
`data-i18n` attributes; a switch re-applies them and re-renders the action list and any
report on screen. No fetch, no loader, no build step, which is the same shape the rest of
the fleet uses.

**What is deliberately not translated.** `CHCE`, `ZTIX`, `crc32`, `RANS_CTX`,
`LZMA2_FALLBACK`, `--parallel` are identifiers, not prose. Translating them would make the
report disagree with `ziptastic info`, whose output is English identifiers — and the whole
point of the parity table in `docs/ZIPTASTIC.md` is that the two can be read side by side.
The long diagnostic sentences under each integrity check stay English for the same reason.
An assertion checks that a backend name and a manifest digest survive a language switch.

**Language selection.** A switcher in the header, `?lang=hi` in the URL, or the browser's
own `navigator.language`. Nothing is stored: the privacy policy still says the page keeps
nothing between visits.

**Fonts.** The two vendored fonts are latin-subset, so Devanagari and Gujarati fall back to
the system font — the same arrangement the fleet's other Hindi pages use. Nothing is fetched
to render them.

193 assertions: 130 in `test-node.js`, 63 in `browser-check.js`, 60
cross-checked fields against the engine, 3,000 fuzz iterations.

## 2.6.0 — 2026-11-29

The store rule was measured, and it was wrong in both directions.

**C3 — the "already compressed, so store it" list.** `scripts/measure-store-rule.js`
deflates every file in the repository at level 9 and reports the decision the code makes
against the result. Two findings: a `.woff2` was being deflated for 0.1%, and a PNG was
being stored although the two PNGs here deflate by **2.1% and 8.5%** — a PNG's own deflate
is per scanline, not over the whole file.

The fix is not a better list. For an entry at or under 4 MiB, `storeDecision()` computes
both outcomes and keeps the smaller, with a 20-byte margin for the header a deflated entry
costs; above 4 MiB the list stands, because deflating 200 MB twice to save a percent is not
a trade a tab can make. `woff2` and `woff` joined the list; PNG is no longer trusted either
way. The measurement is in `docs/COMPRESSION.md`, with the corpus named and its bias stated.

**C2 — target size for images.** Give a budget in KB and the encoder searches for the
highest quality that fits: at most seven encoder calls, and the result says which quality it
settled on. When the budget cannot be reached, it says that too, with the smallest it got.

**O5 — the paths that had no assertion.** Minify now has one (a spaced JSON file must come
out smaller) and PDF has one (a real minimal PDF through `pdf-lib` and back out).

185 assertions: 130 in `test-node.js`, 55 in `browser-check.js`, 60 cross-checked fields
against the engine, and 3,000 fuzz iterations.

## 2.5.0 — 2026-11-29

The report learned to be read, and the reader was fuzzed.

**B4 — a backend histogram.** Nine backends in a 225-row table is a wall; the distribution
is the story. A bar per backend, sized by share of payload bytes, with the block count
beside it. Shown when more than one backend appears.

**B5 — a sortable block table.** Every column sorts, both directions, and the header shows
which. Sorting re-renders from the parsed report: no re-parse, no re-verify.

**B6 — compare two archives.** A second `.dr` and the two are compared by what the format
actually promises: per-block plaintext digests. A block whose SHA-256 appears in both
carries the same bytes, whatever the backends did with it. Header fields that differ are
highlighted.

**B3 — the manifest material, exportable.** One button writes the exact bytes the trailer's
digest covers, so a native tool can re-verify without trusting this page. The note under
the report says what the file's own SHA-256 should equal.

**A9 — the reader was fuzzed.** `scripts/fuzz.js` mutates the four real fixtures — 3,000
seeded iterations, one to four edits each — and asserts that every run ends in a report:
parsed or refused with a reason, never an exception, never a false verification. In CI, and
a 400-mutation version inside `test-node.js`. Measured: 18 refused, 2,982 parsed, 2,882 of
those verified their manifest; the 100 that parsed but did not verify are exactly the
streams whose block headers were edited, which is what the manifest is for.

**C4 — audio bitrate is a choice.** 64 / 96 / 128 kbps, instead of a hard-coded 96.

**D5 — the block table on a phone.** Under 640 px the seven-column table becomes stacked
cards, one per block, with the column names as labels.

175 assertions: 125 in `test-node.js`, 50 in `browser-check.js`, 60 cross-checked fields
against the engine, and 3,000 fuzz iterations.

## 2.4.0 — 2026-11-29

The engine moved off the main thread, and the reader was checked against the engine's own
`info` output — 60 fields, no disagreement.

**The worker (A2/A3/A4).** `worker.js` runs `compression.js` in a worker; `engine.js` is
the main-thread client: one job at a time, progress per entry, and a cancel that rejects
rather than resolving. A 200 MB archive no longer freezes the tab. The UI gained a
`<progress>` bar, a Stop button, and a line saying where the work happens. Where a worker
cannot be created — `file://` origins refuse — the app falls back to the main thread, which
is what it did before; a slower fallback beats a page that does not work.

Byte-for-byte parity is asserted: the same entries and level through the worker and on the
main thread produce identical archives.

**Cross-check against the engine (B9/E8).** `scripts/cross-check.js` runs
`ziptastic info` on each fixture and compares every field both sides can report — version,
sizes, CRC-32, block count, block access, layer bytes, and each block's offset, sizes and
backend name. **60 fields agree, 0 disagree.** It runs as its own CI job, which downloads
the v1.4.5 release binary first.

**gzip headers (C8).** A `.gz` now carries the original file name (`FNAME`) and mtime, so
the file is not anonymous to the tools that read it. Asserted by reading the header back.

**Report as Markdown (D7).** One button, a table, pasteable into an issue.

**Layer 0 chips explain themselves (B7).** Each transform chip carries the sentence from
the format table as its tooltip.

166 assertions: 122 in `test-node.js`, 44 in `browser-check.js`, plus 60 cross-checked
fields against the engine.

## 2.3.0 — 2026-11-29

Tested against the engine's own output for the first time — and it found three bugs in
this reader that no synthetic stream could.

**The fixtures.** `tests/fixtures/` now holds four `.dr` files written by **ziptastic
1.4.5**, downloaded from its release page and run here: one RAW block, one PPMd block, one
CSV that trips the numeric Layer 0 transform, and one `--parallel` stream with four
self-contained blocks. `scripts/make-fixtures.sh` regenerates them from a fixed-seed
corpus, and `tests/fixtures/README.md` records what each one exercises.

**What they caught.**

1. **The flag byte was read as three bits with five "reserved".** All eight are allocated
   (`docs/FORMAT.md` v1 was stale), and `--parallel` sets bit 4 — so every parallel archive
   was reported as **failing**. The reader now names all eight: coarse index, max ratio,
   precompression, x86 BCJ, parallel, dedup, JPEG, GIF.
2. **Layer 0 was assumed to expand.** The CSV numeric transform *shrinks* its input —
   `table.dr` goes 57,473 → 34,467 bytes before any backend runs — so a perfectly good
   archive was reported as failing. The check is now "layer 0 effect", reports both
   directions, and never fails.
3. **The manifest digest was checked only if every other check had already passed.** The
   strongest structural signal in the format was skipped exactly when something else was
   wrong. It now runs whenever the block set parsed.

**Block access**, derived from flag bit 4 the way `ziptastic info` derives it: "each block
decodes on its own (--parallel)" or "archive mode: a block may reference an earlier one".
The report and the copied text both show it.

**Ceilings, stated and enforced.** 250 MB per file, 750 MB per selection, 500 MB
unpacked. Shown in the drop zone, refused on add with the limit named, and the unpacked
total is checked before extraction — a small archive can expand enormously.

**Reproducible archives.** A toggle that gives every entry one fixed timestamp, so two runs
over the same files produce the same bytes. Without it a ZIP carries the build time and
nothing can be hashed or diffed.

**Containment, tested directly.** `Compression.safeEntryName()` strips drive prefixes,
`..` segments, control characters and leading slashes; seven assertions cover it, including
`../../etc/passwd` → `etc/passwd`.

**Accessibility.** The block table gained a `<caption>` and `scope="col"`; results carry
`aria-busy` during a run and focus moves to the results heading when it finishes.

**MANIFEST gate in CI.** `scripts/manifest.py --check` compares the committed manifest
against the tree, ignoring the timestamp — which is why the check has a `--check` mode
rather than a `git diff` (a regenerated file always differs by its own `updated` field).

153 assertions: 117 in `test-node.js` (36 of them against the engine's fixtures), 36 in
`browser-check.js`.

## 2.2.0 — 2026-11-29

Two documents that say what is done and what is not, and the fleet nav finished
everywhere.

**`docs/STATUS.md`** — what is done (40 numbered capabilities, each with the file it lives
in and the command that proves it), what is left (phases 6–8 and six operational items),
and a section on browser capability that is *measured, not assumed*: a probe in the CI
Chromium shows `CompressionStream` supports gzip, deflate and deflate-raw, and **not**
brotli, zstd, lzma or xz. That is why C1 in the enhancements list is a decision rather
than a task.

**`docs/ENHANCEMENTS.md`** — 44 items across six tiers, each with effort, risk, the repo
that owns it and how it would be verified. Includes a *rejected* table (porting rANS to
JavaScript, a fake encode button, ZIP encryption, a CDN, auto-levelling without
measurement) so they are not re-proposed, and an order-of-work table for "just proceed".

**The fleet nav is now complete.** `a2z` was missing from `kosh`, `lexora` and
`compfactory`; all three are fixed, so all eight members link each other. `lexora`'s nav
was also missing `smlz` — it had drifted a member behind — and its upstream gained `smlz`
while this was in flight, so the rebase conflict was resolved in favour of upstream's
entry and only `a2z` was added by hand.

**README** gained a Documents table, because `docs/` now holds five documents and nothing
indexed them.

94 assertions: 64 in `test-node.js`, 30 in `browser-check.js`.

## 2.1.1 — 2026-11-29

The family has eight members, not five — and the previous entry said five, so this
corrects it.

**What I missed, and how.** `PROJECT_OVERVIEW.md` was rebuilt from the copies in `HCS`,
`ziptastic` and `heavenzip`, which name four repos: HCS, ziptastic, heavenzip,
compfactory. Meanwhile the fleet nav in those same repos listed seven — adding `kosh`
(the file workbench), `lexora` (the text canonicaliser) and `smlz` (the browser front
door) — and `smlz` had been added to the nav during this work. The shared document and
the nav it sits under had drifted apart, and I rebuilt from the document.

The overview now names all eight, and the two browser members are given separate rows so
the next person cannot repeat the mistake:

| | `smlz` | `a2z` |
|---|---|---|
| The job | the front door for ordinary archives | the reader of the CHCE stream, and the conversion bench |
| A `.dr` | recognises it, names the member that reads it | reads it: header, block table, manifest |
| Images, audio, PDF, minify | not its job | its job |

**The overlap is written down, not hidden.** Both apps can produce a ZIP. The overview
now states where each job lives and adds a rule to the hard-rules list: if a feature
would make `smlz` read CHCE or `a2z` the archive front door, it belongs in neither until
someone writes down which repo owns it.

**The fleet nav.** The app page now carries the same `fleet-nav` block as the rest of the
family — all eight members, with `a2z` marked `aria-current="page"` — and links to
`PROJECT_OVERVIEW.md`, `docs/ZIPTASTIC.md`, `docs/COMPRESSION.md` and `AGENT_PROMPT.md`.
Three assertions in `browser-check.js` fail if a member is dropped from the nav or the
current-page mark is lost.

**Licence note corrected.** The exception in §6 is `smlz` *and* `a2z`, not a2z alone.

94 assertions: 64 in `test-node.js`, 30 in `browser-check.js`.

## 2.1.0 — 2026-11-29

a2z joins the CHCE family, and its docs say where its boundary is. *(Corrected in 2.1.1: the family has eight members, not five.)*

**The family.** `PROJECT_OVERVIEW.md` is now the shared family document, byte for byte
the same as in `ziptastic`, `heavenzip` and `HCS`. The three copies had drifted into a
file that began mid-sentence — sections 1 to 4, including the roles table and the
boundaries, were missing — so the document was rebuilt: what CHCE is, the five repos at a
glance, how the pieces fit, and what each repo may and may not do. a2z's boundary is
written down in the same terms as the engines': it reads a CHCE stream and compresses
ordinary files, it does not implement a backend, does not write a `.dr`, and does not
decode a payload and call that verification.

**`AGENT_PROMPT.md`.** The family's build plan convention, written for this repo: mission,
hard constraints, directory layout, phases 0–5 with the exit test each one passed, and
phases 6–8 as the work that has not started. Phase 8 is explicitly conditional: payload
verification only if a WebAssembly build of `ziptastic` ever ships.

**Badges are generated, not typed.** `scripts/badges.py` writes the six badges in
`docs/assets/` from the things they claim — the test counts come from running both
suites, the licence from reading `LICENSE`, the dependency count from parsing what the
page actually fetches. It counts `<script src>`, `<link href>`, `<img src>`, `url()` and
`@import`, and deliberately **not** `<a href>`: a link a person may follow is not a
request the page makes. That distinction is what makes the deps badge read `0 CDN`
instead of `3`.

**Screenshots are of the running page.** `scripts/shot.js` drives the real app over
`http://localhost/` with request interception, uploads a real CHCE stream, and captures
`docs/shot.png` and `docs/shot-dr.png`. There is no mock-up of a page that does not work.

**Licence, recorded as an exception.** `PROJECT_OVERVIEW.md` §6 recommends MIT for
`ziptastic`, `heavenzip` and `compfactory`, and names a2z as the one deliberate exception:
it links nothing from the family and nothing GPL — MIT and OFL only — so the
compatibility rule that forces MIT on the engines does not reach it, and the end-user
surface is deliberately noncommercial while the format and the engines stay free.

**README** now opens with the family, carries the role table and the flow diagram, links
`PROJECT_OVERVIEW.md` and `AGENT_PROMPT.md`, and has a phase table.

91 assertions: 64 in `test-node.js`, 27 in `browser-check.js`.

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
