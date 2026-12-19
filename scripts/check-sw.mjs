/* check-sw.mjs — every file the page loads is cached, and every cached file exists.
 *
 *   node scripts/check-sw.mjs
 *
 * The failure this guards against is the quiet one: somebody adds a <script> to index.html, the
 * app works online, and it fails offline. That is exactly how `chce-wasm.js` was found — loaded at
 * index.html:400 and absent from the worker's list.
 *
 * It does NOT require every file in the repository to be cached. A README, a test fixture and a
 * screenshot are not the offline shell, and a check that demands otherwise would be satisfied by
 * caching a changelog.
 *
 * Exit 0 the page and the list agree, 1 they do not.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

const source = read("sw.js");
const m = /const APP = \[([\s\S]*?)\];/.exec(source);
if (!m) { console.error("check-sw: sw.js has no APP array"); process.exit(1); }
const listed = [...m[1].matchAll(/"([^"]*)"|'([^']*)'/g)].map((x) => x[1] ?? x[2]).map((p) => p.replace(/^\.\//, ""));

/* Every local file the page references. Off-origin, data: and # links are not ours to cache. */
const html = read("index.html");
const refs = new Set();
for (const hit of html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
  const url = hit[1];
  if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(url)) continue;
  if (!/\.(?:js|css|woff2?|svg|png|jpe?g|webp|json|wasm)$/i.test(url)) continue;
  refs.add(url.replace(/^\.\//, ""));
}

const uncached = [...refs].filter((r) => !listed.includes(r));
const absent = listed.filter((p) => p && !existsSync(join(ROOT, p)));

for (const f of uncached) console.error(`check-sw: index.html loads ${f} and the worker does not cache it — the app fails offline`);
for (const f of absent) console.error(`check-sw: the worker caches ${f} and there is no such file`);
if (uncached.length || absent.length) {
  console.error(`\n${uncached.length} loaded-but-uncached, ${absent.length} cached-but-absent.`);
  process.exit(1);
}
console.log(`check-sw: ${refs.size} file(s) loaded by the page, all cached; ${listed.length} cached, all present`);
