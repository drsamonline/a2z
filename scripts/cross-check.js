/* cross-check.js — does the browser reader agree with `ziptastic info`?
 *
 *   node scripts/cross-check.js <path-to-ziptastic> [fixtures-dir]
 *
 * `test-node.js` proves the reader is self-consistent, and the fixtures prove it accepts
 * what the engine writes. Neither proves the two agree on what the bytes *mean*. This does:
 * it runs the engine's own `info` command on each fixture and compares every field the two
 * can both report — version, sizes, CRC-32, block count, block access, and each block's
 * offset, sizes and backend name.
 *
 * Exit 1 on any disagreement. CI runs it with a release binary.
 */

'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const DrInspect = require('../dr-inspect.js');

const ROOT = path.dirname(__dirname);
const binary = process.argv[2];
const fixtureDir = process.argv[3] || path.join(ROOT, 'tests', 'fixtures');

if (!binary) {
  console.error('usage: node scripts/cross-check.js <path-to-ziptastic> [fixtures-dir]');
  process.exit(2);
}

let passed = 0;
let failed = 0;
const failures = [];

function compare(label, mine, theirs) {
  if (mine === theirs) {
    passed++;
    console.log('  ok   ' + label + ': ' + mine);
  } else {
    failed++;
    failures.push(label + ' — reader ' + JSON.stringify(mine) + ', engine ' + JSON.stringify(theirs));
    console.log('  FAIL ' + label + ' — reader ' + JSON.stringify(mine) + ', engine ' + JSON.stringify(theirs));
  }
}

/* `ziptastic info` prints label columns, then a block table. Two spaces or more separate
 * the label from the value, which is how the engine formats it. */
function parseInfo(text) {
  const fields = {};
  const blocks = [];
  let inTable = false;
  for (const line of text.split('\n')) {
    if (/^\s*#\s+offset\s+csize\s+usize\s+mode\s*$/.test(line)) { inTable = true; continue; }
    if (inTable) {
      const row = line.trim().match(/^(\d+)\s+0x([0-9a-fA-F]+)\s+(\d+)\s+(\d+)\s+([A-Z0-9_]+)$/);
      if (row) blocks.push({
        index: Number(row[1]),
        offset: parseInt(row[2], 16),
        csize: Number(row[3]),
        usize: Number(row[4]),
        mode: row[5]
      });
      continue;
    }
    const match = line.match(/^([a-z][a-z0-9 _-]*?)\s{2,}(.*)$/);
    if (match) fields[match[1].trim()] = match[2].trim();
  }
  return { fields, blocks };
}

const files = fs.readdirSync(fixtureDir).filter(name => name.endsWith('.dr')).sort();
if (!files.length) {
  console.error('no .dr fixtures in ' + fixtureDir);
  process.exit(2);
}

for (const file of files) {
  const full = path.join(fixtureDir, file);
  console.log('\n' + file);
  const info = parseInfo(execFileSync(binary, ['info', full], { encoding: 'utf8' }));
  const report = DrInspect.parse(new Uint8Array(fs.readFileSync(full)));

  if (report.error) {
    failed++;
    failures.push(file + ' — the reader refused a stream the engine wrote: ' + report.error);
    console.log('  FAIL the reader refused the engine\'s own output: ' + report.error);
    continue;
  }

  compare('format version', report.header.version, Number((info.fields.format.match(/v(\d+)/) || [])[1]));
  compare('original size', report.header.originalSize, Number(info.fields['original size']));
  compare('true size', report.header.trueSize, Number(info.fields['true size']));
  compare('crc32', report.header.crc32Hex, (info.fields.crc32 || '').replace(/^0x/, '').toLowerCase());
  compare('blocks', report.blocks.length, Number(info.fields.blocks));
  compare('block access', report.header.blockAccessText, info.fields['block access']);
  compare('layer bytes', report.header.layers.map(b => '0x' + b.toString(16).padStart(2, '0')).join(' '),
    (info.fields.layers || '').split(' ').slice(0, 3).join(' '));

  const theirs = info.blocks;
  compare('block count in the table', report.blocks.length, theirs.length);
  for (let i = 0; i < Math.min(report.blocks.length, theirs.length); i++) {
    const mine = report.blocks[i];
    const engine = theirs[i];
    compare('block ' + i + ' offset', mine.offset, engine.offset);
    compare('block ' + i + ' csize', mine.compressedSize, engine.csize);
    compare('block ' + i + ' usize', mine.uncompressedSize, engine.usize);
    compare('block ' + i + ' mode', mine.modeName, engine.mode);
  }
}

console.log('\n' + passed + ' fields agree, ' + failed + ' disagree');
if (failed) {
  console.log('\ndisagreements:');
  failures.forEach(entry => console.log('  - ' + entry));
  process.exit(1);
}
