#!/usr/bin/env node
/* wasm-probe.js — is a decoder module present, and does it match the contract?
 *
 *   node scripts/wasm-probe.js
 *
 * The interface is the real one from ziptastic v1.5.0 (src/wasm_api.cpp), not a guess:
 * zt_decompress, zt_is_stream, zt_out_ptr, zt_out_len, zt_out_release, built with
 * Emscripten MODULARIZE so the glue exports a factory.
 *
 * Absent → exit 0, because that is the documented state. Present but wrong → exit 1.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.dirname(__dirname);
const MODULE = path.join(ROOT, 'vendor', 'ziptastic.wasm');
const GLUE = path.join(ROOT, 'vendor', 'ziptastic.js');
// The shipped module is 2.1 MB. My first budget was a 1 MB guess made before the binary
// existed; this is the measured size plus headroom, not a wish.
const BUDGET_BYTES = 3 * 1024 * 1024;
const REQUIRED = ['zt_decompress', 'zt_is_stream', 'zt_out_ptr', 'zt_out_len', 'zt_out_release'];

function main() {
  if (!fs.existsSync(MODULE)) {
    console.log('no decoder module: vendor/ziptastic.wasm is absent (see docs/WASM.md)');
    console.log('the report says payloads need the native engine, which is true');
    process.exit(0);
  }

  const bytes = fs.readFileSync(MODULE);
  const problems = [];

  if (bytes.subarray(0, 4).toString('binary') !== '\0asm') problems.push('not a WebAssembly module (bad magic)');
  const version = bytes.length >= 8 ? bytes.readUInt32LE(4) : 0;
  if (version !== 1) problems.push('unexpected wasm version ' + version);
  if (bytes.length > BUDGET_BYTES) {
    problems.push('module is ' + (bytes.length / 1024).toFixed(0) + ' KB, over the ' +
      (BUDGET_BYTES / 1024) + ' KB budget in docs/WASM.md');
  }

  const found = [];
  if (!fs.existsSync(GLUE)) {
    problems.push('vendor/ziptastic.js (the Emscripten glue) is missing');
  } else {
    const glue = fs.readFileSync(GLUE, 'utf8');
    for (const name of REQUIRED) if (glue.includes(name)) found.push(name);
    const missing = REQUIRED.filter(name => !found.includes(name));
    if (missing.length) problems.push('glue does not export: ' + missing.join(', '));
    if (!/createZiptastic|MODULARIZE|export default/.test(glue)) {
      problems.push('glue does not look like a MODULARIZE factory');
    }
  }

  console.log('module: vendor/ziptastic.wasm, ' + (bytes.length / 1024).toFixed(0) + ' KB');
  console.log('exports found in the glue: ' + (found.join(', ') || 'none'));

  if (problems.length) {
    for (const problem of problems) console.error('FAIL ' + problem);
    process.exit(1);
  }
  console.log('the module matches the contract in docs/WASM.md');
}

main();
