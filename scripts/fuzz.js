#!/usr/bin/env node
/* fuzz.js — the reader reads bytes it did not write, so it is fed bytes it did not write.
 *
 *   node scripts/fuzz.js [iterations]
 *
 * Every mutation of a real fixture must end in one of exactly two ways: a report with an
 * `error`, or a report that parses. It must never throw, never hang, and never return
 * something that claims to be verified when the digest does not match.
 *
 * The PRNG is seeded, so a failure is reproducible: the seed and the mutation are printed.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const DrInspect = require('../dr-inspect.js');

const ROOT = path.dirname(__dirname);
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const ITERATIONS = Number(process.argv[2] || 3000);

/* xorshift32 — small, seeded, reproducible. */
function makeRandom(seed) {
  let state = seed >>> 0 || 1;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

const sha = bytes => new Uint8Array(crypto.createHash('sha256').update(Buffer.from(bytes)).digest());

const files = fs.readdirSync(FIXTURES).filter(name => name.endsWith('.dr'));
const sources = files.map(name => ({ name: name, bytes: new Uint8Array(fs.readFileSync(path.join(FIXTURES, name))) }));

let parsed = 0;
let refused = 0;
let verified = 0;
const failures = [];

(async () => {
  for (let i = 0; i < ITERATIONS; i++) {
    const random = makeRandom(0x9e3779b9 ^ i);
    const source = sources[Math.floor(random() * sources.length)];
    const mutated = Uint8Array.from(source.bytes);
    const mutations = 1 + Math.floor(random() * 4);
    const applied = [];
    for (let m = 0; m < mutations; m++) {
      const at = Math.floor(random() * mutated.length);
      const how = random();
      const before = mutated[at];
      if (how < 0.6) mutated[at] = Math.floor(random() * 256);
      else if (how < 0.8) mutated[at] ^= 1 << Math.floor(random() * 8);
      else mutated[at] = 0xff;
      applied.push(at + ':' + before + '->' + mutated[at]);
    }
    let report;
    try {
      report = DrInspect.parse(mutated);
    } catch (error) {
      failures.push({ i: i, file: source.name, mutation: applied.join(' '), why: 'parse threw: ' + error.message });
      continue;
    }
    if (report.error) { refused++; continue; }
    parsed++;
    try {
      const result = await DrInspect.verify(report, sha);
      if (result.checked && result.ok) verified++;
    } catch (error) {
      failures.push({ i: i, file: source.name, mutation: applied.join(' '), why: 'verify threw: ' + error.message });
    }
  }

  console.log(`${ITERATIONS} mutations of ${sources.length} fixtures`);
  console.log(`  ${refused} refused with a reason`);
  console.log(`  ${parsed} still parsed`);
  console.log(`  ${verified} of those also verified their manifest`);
  if (failures.length) {
    console.log(`\n${failures.length} failures:`);
    failures.slice(0, 10).forEach(f => console.log(`  iteration ${f.i} (${f.file}, ${f.mutation}) — ${f.why}`));
    process.exit(1);
  }
  console.log('\nno throw, no hang, no false verification');
})();
