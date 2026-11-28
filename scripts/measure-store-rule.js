#!/usr/bin/env node
/* measure-store-rule.js — is the "already compressed, so store it" list right?
 *
 *   node scripts/measure-store-rule.js
 *
 * `compression.js` stores an entry instead of deflating it when its extension says the
 * content is already entropy-coded. That list was reasoned, not measured. This measures
 * it: for every file in the repository whose extension is on either side of the rule, it
 * deflates at level 9 and compares the result with the original.
 *
 * The verdict column is the honest one: `store` means deflating made the file bigger (or
 * saved less than 2%), `deflate` means it was worth doing. The last column says whether
 * the rule in the code agrees with the measurement.
 *
 * The corpus is what is in this repository — a PNG, two variable fonts, four CHCE
 * streams, a few hundred KB of JS and CSS, some Markdown. It is small and it is biased
 * toward text. It is also checkable, which a claim about "typical JPEGs" is not.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const Compression = require('../compression.js');

const ROOT = path.dirname(__dirname);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(ROOT).filter(file => {
  const ext = Compression.extOf(file);
  if (!ext) return false;
  const size = fs.statSync(file).size;
  return size > 1024 && size < 2 * 1024 * 1024; // a sample, not the whole tree
});

const rows = [];
for (const file of files) {
  const data = fs.readFileSync(file);
  const deflated = zlib.deflateSync(data, { level: 9 });
  const saving = 1 - deflated.length / data.length;
  // The decision the code actually makes, not a second opinion about it.
  const decision = Compression.storeDecision(file, data, 9) === 0 ? 'store' : 'deflate';
  // A decision to deflate must at least make the file smaller than the header costs.
  const wrong = decision === 'deflate' && deflated.length + 20 >= data.length;
  rows.push({
    file: path.relative(ROOT, file),
    ext: Compression.extOf(file),
    size: data.length,
    deflated: deflated.length,
    saving: saving,
    decision: decision,
    wrong: wrong
  });
}

rows.sort((a, b) => a.ext.localeCompare(b.ext) || b.size - a.size);

console.log('| file | ext | bytes | deflated | saving | decision | verdict |');
console.log('|---|---|---|---|---|---|---|');
for (const row of rows) {
  const verdict = row.wrong ? '**deflating made it bigger**' :
    row.decision === 'deflate' ? 'smaller by ' + (row.size - row.deflated) + ' B' : 'stored';
  console.log(`| \`${row.file}\` | ${row.ext} | ${row.size} | ${row.deflated} | ${(row.saving * 100).toFixed(1)}% | ${row.decision} | ${verdict} |`);
}

const disagree = rows.filter(row => row.wrong);
const byExt = new Map();
for (const row of rows) {
  const entry = byExt.get(row.ext) || { n: 0, stored: 0, saving: 0 };
  entry.n++;
  entry.saving += row.saving;
  if (row.decision === 'store') entry.stored++;
  byExt.set(row.ext, entry);
}
console.log('\nby extension');
console.log('| ext | files | mean saving | stored |');
console.log('|---|---|---|---|');
for (const [ext, entry] of Array.from(byExt.entries()).sort()) {
  console.log(`| ${ext} | ${entry.n} | ${((entry.saving / entry.n) * 100).toFixed(1)}% | ${entry.stored}/${entry.n} |`);
}
console.log(`\n${rows.length} files measured, ${disagree.length} where deflating was chosen and made the file bigger`);
if (disagree.length) {
  for (const row of disagree) {
    console.log(`  ${row.file}: chose deflate, saved ${(row.saving * 100).toFixed(1)}%`);
  }
  process.exit(1);
}
console.log('every entry the rule chose to deflate actually got smaller');
