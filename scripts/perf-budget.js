#!/usr/bin/env node
/* perf-budget.js — what the page costs before it can be used.
 *
 *   node scripts/perf-budget.js [--update]
 *
 * The budget is on the first paint: everything `index.html` loads. pdf-lib is injected
 * only when a PDF is optimised — not `defer`red, which would download it on every visit —
 * so it is counted separately. The browser suite asserts that it is not fetched at load.
 *
 * Exit 1 if the budget is exceeded. The numbers in docs/STATUS.md come from this script.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.dirname(__dirname);

// What index.html pulls in before the user can do anything, plus the two fonts the
// stylesheet references.
const FIRST_PAINT = [
  'index.html', 'styles/app.css', 'theme.css',
  'app.js', 'compression.js', 'dr-inspect.js', 'engine.js',
  'vendor/fflate.min.js', 'vendor/export-kit.js',
  'assets/fonts/dm-sans-var.woff2', 'assets/fonts/manrope-var.woff2'
];

const DEFERRED = ['vendor/pdf-lib.min.js', 'vendor/ziptastic.js', 'vendor/ziptastic.wasm', 'worker.js', 'sw.js'];

const BUDGET_KB = 320;

const rows = [];
let total = 0;
for (const file of FIRST_PAINT) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) {
    console.error('missing: ' + file);
    process.exit(2);
  }
  const size = fs.statSync(full).size;
  total += size;
  rows.push({ file, size, deferred: false });
}
let deferredTotal = 0;
for (const file of DEFERRED) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) continue;
  const size = fs.statSync(full).size;
  deferredTotal += size;
  rows.push({ file, size, deferred: true });
}

rows.sort((a, b) => b.size - a.size);
console.log('| file | bytes | when |');
console.log('|---|---|---|');
for (const row of rows) {
  console.log(`| \`${row.file}\` | ${row.size.toLocaleString('en-IN')} | ${row.deferred ? 'on demand' : 'first paint'} |`);
}

const kb = total / 1024;
console.log(`\nfirst paint: ${kb.toFixed(1)} KB of ${BUDGET_KB} KB budget`);
console.log(`on demand:   ${(deferredTotal / 1024).toFixed(1)} KB (pdf-lib, the worker)`);

if (kb > BUDGET_KB) {
  console.error(`\nover budget by ${(kb - BUDGET_KB).toFixed(1)} KB`);
  process.exit(1);
}
console.log('within budget');
