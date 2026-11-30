#!/usr/bin/env node
/* wasm-probe.js — is a decoder module present, and is it the shape a2z expects?
 *
 *   node scripts/wasm-probe.js
 *
 * Exits 0 when the module is absent (that is the current, documented state) and 1 only when
 * a module is present but unusable — wrong magic, wrong version export, over the size
 * budget. That way the day a build lands, CI starts checking it instead of shrugging.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.dirname(__dirname);
const MODULE = path.join(ROOT, 'vendor', 'chce.wasm');
const GLUE = path.join(ROOT, 'vendor', 'chce.js');
const BUDGET_BYTES = 1024 * 1024; // 1 MB compressed; first paint budget is separate

function main() {
  if (!fs.existsSync(MODULE)) {
    console.log('no decoder module: vendor/chce.wasm is absent (documented in docs/WASM.md)');
    console.log('the report says payloads need the native engine, which is true');
    process.exit(0);
  }

  const bytes = fs.readFileSync(MODULE);
  const problems = [];

  // \0asm, version 1 — every WebAssembly module starts with these eight bytes.
  const magic = bytes.subarray(0, 4).toString('binary');
  const version = bytes.readUInt32LE(4);
  if (magic !== '\0asm') problems.push('not a WebAssembly module (bad magic)');
  if (version !== 1) problems.push('unexpected wasm version ' + version);

  if (bytes.length > BUDGET_BYTES) {
    problems.push('module is ' + (bytes.length / 1024).toFixed(0) + ' KB, over the ' +
      (BUDGET_BYTES / 1024) + ' KB budget in docs/WASM.md');
  }
  if (!fs.existsSync(GLUE)) problems.push('vendor/chce.js (the glue) is missing');

  const exports = [];
  if (fs.existsSync(GLUE)) {
    const glue = fs.readFileSync(GLUE, 'utf8');
    for (const name of ['chce_version', 'chce_decode', 'chce_last_error']) {
      if (glue.includes(name)) exports.push(name);
    }
    const missing = ['chce_version', 'chce_decode', 'chce_last_error'].filter(name => !exports.includes(name));
    if (missing.length) problems.push('glue does not mention: ' + missing.join(', '));
  }

  console.log('module: vendor/chce.wasm, ' + (bytes.length / 1024).toFixed(0) + ' KB');
  console.log('exports found in the glue: ' + (exports.join(', ') || 'none'));

  if (problems.length) {
    for (const problem of problems) console.error('FAIL ' + problem);
    process.exit(1);
  }
  console.log('the module matches the contract in docs/WASM.md');
}

main();
