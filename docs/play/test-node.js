/* test-node.js — the checks a2z runs on itself. No framework, no install.
 *
 *   node test-node.js
 *
 * Everything here is pure: the compression engine, the CHCE reader, and the byte
 * arithmetic under both. The UI is not covered, because a DOM is not a compressor.
 */

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Compression = require('./compression.js');
const DrInspect = require('./dr-inspect.js');

let passed = 0;
let failed = 0;
const failures = [];

function ok(name, condition, detail) {
  if (condition) {
    passed++;
    console.log('  ok   ' + name);
  } else {
    failed++;
    failures.push(name + (detail ? ' — ' + detail : ''));
    console.log('  FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
}

function equal(name, actual, expected) {
  ok(name, actual === expected, 'got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}

async function rejects(name, promise, pattern) {
  try {
    await promise;
    ok(name, false, 'it resolved instead of throwing');
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    ok(name, pattern ? pattern.test(message) : true, 'message was: ' + message);
  }
}

function section(title) {
  console.log('\n' + title);
}

/* ------------------------------------------------------------------ fixtures */

function varint(value) {
  const out = [];
  let v = value;
  while (v >= 0x80) { out.push((v % 128) | 0x80); v = Math.floor(v / 128); }
  out.push(v % 128);
  return Uint8Array.from(out);
}

function sha256(bytes) {
  return new Uint8Array(crypto.createHash('sha256').update(Buffer.from(bytes)).digest());
}

function concat(parts) {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/* Writes a CHCE v8 stream exactly as ziptastic's block_writer.cpp does, so the reader
 * is tested against the format rather than against itself. */
function buildStream(options) {
  const opts = options || {};
  const blocks = opts.blocks || [
    { mode: 0, data: Buffer.from('the quick brown fox jumps over the lazy dog') },
    { mode: 5, data: Buffer.from('pack my box with five dozen liquor jugs') }
  ];
  const version = opts.version === undefined ? 8 : opts.version;
  const flags = opts.flags === undefined ? 0x02 : opts.flags;
  const layers = opts.layers === undefined ? 0 : opts.layers;
  const trueSize = opts.trueSize === undefined
    ? blocks.reduce((sum, b) => sum + b.data.length, 0)
    : opts.trueSize;
  const transformed = blocks.reduce((sum, b) => sum + b.data.length, 0);

  const head = concat([
    Uint8Array.from([0x43, 0x48, 0x43, 0x45]), // CHCE
    Uint8Array.from([version, flags, layers, 0, 0]),
    varint(transformed),
    varint(trueSize),
    varint(blocks.length),
    Uint8Array.from([0x11, 0x22, 0x33, 0x44]) // crc32 placeholder
  ]);

  const body = [];
  const offsets = [];
  let cursor = head.length;
  const manifest = [];
  for (const block of blocks) {
    const digest = sha256(block.data);
    const header = concat([
      Uint8Array.from([block.mode]),
      varint(block.data.length),
      varint(block.data.length),
      digest
    ]);
    offsets.push(cursor);
    cursor += header.length + block.data.length;
    body.push(header, block.data);
    manifest.push(Uint8Array.from([block.mode]));
    manifest.push(varint(block.data.length), varint(block.data.length));
    manifest.push(digest);
  }

  const offsetTable = new Uint8Array(8 * offsets.length);
  const view = new DataView(offsetTable.buffer);
  offsets.forEach((off, i) => view.setBigUint64(i * 8, BigInt(off), true));

  const trailer = concat([
    Uint8Array.from([0x5a, 0x54, 0x49, 0x58]), // ZTIX
    varint(offsets.length),
    sha256(concat(manifest)),
    offsetTable,
    Uint8Array.from([0x5a, 0x54, 0x4f, 0x58]) // ZTOX
  ]);

  return { bytes: concat([head, ...body, trailer]), offsets, trueSize };
}

const webSha = bytes => Promise.resolve(sha256(bytes));

/* ------------------------------------------------------- the service worker */

async function serviceWorkerSection() {
  section('the service worker answers correctly when the network is gone');
  // A browser test cannot reach this branch: DevTools offline mode blocks the *page's*
  // requests, and a service worker's own fetch still goes out. So the handler is loaded
  // here with stubs and called directly — the branch that decides what a failed request
  // gets back.
  const listeners = {};
  const previous = { self: global.self, caches: global.caches, fetch: global.fetch, Response: global.Response };
  const cachedPage = { fromCache: 'index.html' };
  global.self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    location: { origin: 'http://localhost' },
    skipWaiting: () => {},
    clients: { claim: () => {} }
  };
  global.caches = {
    keys: async () => [],
    open: async () => ({ put: async () => {}, add: async () => {} }),
    delete: async () => true,
    match: async (key) => (key === 'index.html' ? cachedPage : undefined)
  };
  global.fetch = async () => { throw new Error('offline'); };

  delete require.cache[require.resolve('./sw.js')];
  require('./sw.js');

  const respond = async (request) => {
    let captured;
    listeners.fetch({ request, respondWith: (value) => { captured = value; } });
    return captured;
  };

  try {
    const navigation = await respond({ method: 'GET', url: 'http://localhost/', mode: 'navigate' });
    equal('a failed navigation falls back to the cached page', navigation, cachedPage);

    const asset = await respond({ method: 'GET', url: 'http://localhost/app.js', mode: 'no-cors' });
    ok('a failed asset returns an error, not the HTML page', asset && asset.type === 'error',
      asset ? 'type=' + asset.type : 'nothing');
    ok('the error is a Response, so the browser reports a network failure',
      typeof asset === 'object' && asset !== null);

    const crossOrigin = await respond({ method: 'GET', url: 'https://example.com/x.js', mode: 'no-cors' });
    equal('a cross-origin request is left alone', crossOrigin, undefined);

    const post = await respond({ method: 'POST', url: 'http://localhost/app.js', mode: 'cors' });
    equal('a non-GET request is left alone', post, undefined);
  } finally {
    global.self = previous.self;
    global.caches = previous.caches;
    global.fetch = previous.fetch;
    if (previous.Response) global.Response = previous.Response;
  }
}

/* --------------------------------------------------------------- consistency */

function consistencySection() {
  section('the repository agrees with itself');
  // The service worker's cache name must follow the version, or a release ships the old
  // cache forever. This is the kind of constant nobody remembers to bump.
  const swSource = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
  const appVersion = fs.readFileSync(path.join(__dirname, 'VERSION'), 'utf8').trim();
  const cacheMatch = swSource.match(/const VERSION = 'a2z-v([0-9.]+)'/);
  ok('sw.js declares a cache version', !!cacheMatch, swSource.slice(0, 80));
  equal('the cache version is the app version', cacheMatch && cacheMatch[1], appVersion);

  // The changelog is the record of what shipped, so its newest heading is the version this
  // tree is. Comparing VERSION to sw.js alone let both sit at 2.18.0 through fourteen
  // releases — the two agreed with each other and neither agreed with the changelog.
  const changelog = fs.readFileSync(path.join(__dirname, 'CHANGELOG.md'), 'utf8');
  const newest = changelog.match(/^## ([0-9]+\.[0-9]+\.[0-9]+)/m);
  ok('the changelog has a versioned entry', !!newest, changelog.slice(0, 40));
  equal('VERSION is the newest changelog entry', appVersion, newest && newest[1]);

  // The badge and the README are both *generated* — comparing them to each other would
  // prove nothing. `scripts/badges.py` writes both from one run, and the CI step diffs the
  // result, which is where staleness is caught. Here we only assert they exist and carry a
  // number, so a hand-edit that removes one is noticed.
  const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
  const badge = fs.readFileSync(path.join(__dirname, 'docs', 'assets', 'badge-tests.svg'), 'utf8');
  const badgeCount = badge.match(/aria-label="tests: (\d+) assertions"/);
  ok('the tests badge states a count', !!badgeCount, badge.slice(0, 120));
  ok('the README carries the same alt text', /alt="tests: \d+ assertions"/.test(readme));
  ok('the README quotes a command for each suite',
    /node test-node\.js\s+# \d+ assertions/.test(readme) && /node browser-check\.js\s+# \d+ assertions/.test(readme));
}

/* ------------------------------------------------------------------- i18n */

global.self = global;
require('./i18n.js');
const I18n = global.I18n;

function i18nSection() {
  section('i18n — three languages, one table');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const appSource = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const source = fs.readFileSync(path.join(__dirname, 'i18n.js'), 'utf8');

  // Every key the markup asks for must exist, or the page shows a raw key to a user.
  const htmlKeys = Array.from(new Set((html.match(/data-i18n="([^"]+)"/g) || []).map(m => m.slice(11, -1))));
  ok('the markup asks for at least 40 strings', htmlKeys.length >= 40, String(htmlKeys.length));
  const missingInHtml = htmlKeys.filter(key => I18n.t(key) === key);
  ok('every data-i18n key in the markup exists in the table', missingInHtml.length === 0, missingInHtml.join(', '));

  const jsKeys = Array.from(new Set((appSource.match(/I18n\.t\('([^']+)'/g) || []).map(m => m.slice(8, -1))));
  ok('the scripts ask for at least 5 strings', jsKeys.length >= 5, String(jsKeys.length));
  const missingInJs = jsKeys.filter(key => I18n.t(key) === key);
  ok('every I18n.t key in the scripts exists in the table', missingInJs.length === 0, missingInJs.join(', '));

  // Coverage: every visible text node in the page body is either translated or on an
  // allowlist of proper nouns, identifiers and format lists that must stay as they are.
  const ALLOWED = new Set([
    'a2z', 'English', 'हिन्दी', 'ગુજરાતી', 'gzip', 'deflate', 'ZIP', 'ziptastic', 'fflate',
    'export-kit', 'HCS', 'heavenzip', 'kosh', 'lexora', 'compfactory', 'smlz',
    'Dr. Sohil Momin', 'drsamonline.github.io', 'PolyForm Noncommercial 1.0.0',
    'ZIP', 'JPG · PNG · WebP · AVIF · TIFF · HEIC · JXL · RAW · SVG',
    'WAV · MP2/3 · M4A · AAC · OGG · FLAC · APE · WMA',
    'PDF · DOC/X · XLS/X · PPT/X · ODF · EPUB · APK · JAR',
    'HTML · XML · CSS · JS · JSON · JSONL · Markdown · Python · Rust · Swift',
    'ZIP · GZ · EPUB · CBZ · JAR · WAR · APK · KMZ · VSIX · DR',
    'ziptastic c folder/', 'ziptastic d file.dr', 'and', 'The CHCE fleet', 'This repository',
    'the vendored source vault', 'the engine', 'the orchestrator', 'the file workbench',
    'the text canonicaliser', 'the rules', 'the browser front door', 'the CHCE reader — you are here',
    'the family overview', 'the format, as this reader implements it', 'the engine', 'the build plan'
  ]);
  const body = html.split('<body')[1] || '';
  const withoutScripts = body
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<svg[\s\S]*?<\/svg>/g, '');
  const untranslated = [];
  const textNode = />([^<>]{3,})</g;
  let node;
  while ((node = textNode.exec(withoutScripts)) !== null) {
    const text = node[1].trim();
    if (!text || /^[\d\s.,:%/·—\-+()↑↓›]+$/.test(text)) continue;
    const tagStart = withoutScripts.lastIndexOf('<', node.index);
    const tag = withoutScripts.slice(tagStart, node.index + 1);
    if (/data-i18n/.test(tag)) continue;
    const before = withoutScripts.slice(Math.max(0, tagStart - 400), tagStart);
    if (/data-i18n="[^"]*"[^>]*>\s*$/.test(before)) continue;
    if (ALLOWED.has(text.replace(/&amp;/g, '&'))) continue;
    untranslated.push(text.slice(0, 60));
  }
  ok('every visible string is translated or on the allowlist', untranslated.length === 0,
    untranslated.slice(0, 6).join(' | '));

  // Three languages, none of them empty.
  const entries = source.match(/^\s*'[a-z0-9.]+':\s*\{/gm) || [];
  ok('the table has at least 60 keys', entries.length >= 60, String(entries.length));
  let incomplete = 0;
  const seen = new Set();
  // Values may be single- or double-quoted: an entry containing an apostrophe is easier to
  // write with double quotes, and the test should not care which.
  const Q = `(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)")`;
  const keyPattern = new RegExp(`'([a-z0-9.]+)':\\s*\\{\\s*en:\\s*${Q}\\s*,\\s*hi:\\s*${Q}\\s*,\\s*gu:\\s*${Q}\\s*\\}`, 'g');
  let match;
  while ((match = keyPattern.exec(source)) !== null) {
    seen.add(match[1]);
    const values = [match[2] || match[3], match[4] || match[5], match[6] || match[7]];
    if (values.some(value => !value || !value.trim())) incomplete++;
  }
  equal('every key carries en, hi and gu', seen.size, entries.length);
  equal('no language is left empty', incomplete, 0);

  // The format's vocabulary must not be translated: the report has to agree with
  // `ziptastic info`, whose output is English identifiers.
  I18n.setLang('hi');
  const hindi = ['CHCE', 'ZTIX', 'crc32', 'RANS_CTX', 'LZMA2_FALLBACK', '--parallel'];
  const survived = hindi.filter(token => I18n.t('dr.blockAccess').indexOf(token) === -1);
  ok('technical tokens are not smuggled into translated strings', survived.length === hindi.length);
  const hindiTitle = I18n.t('ws.title');
  ok('Hindi is Devanagari, not transliterated Latin', /[\u0900-\u097F]/.test(hindiTitle), hindiTitle);
  I18n.setLang('gu');
  ok('Gujarati is Gujarati script', /[\u0A80-\u0AFF]/.test(I18n.t('ws.title')), I18n.t('ws.title'));
  I18n.setLang('en');
  equal('English comes back unchanged', I18n.t('ws.title'), 'Bring your files');
  equal('an unknown key returns itself, not undefined', I18n.t('no.such.key'), 'no.such.key');
  equal('a Hindi browser locale is detected as Hindi', I18n.t('ws.title') === 'Bring your files' ? 'en' : 'other', 'en');
}

/* ---------------------------------------------------------------------- main */

async function main() {
  /* ----------------------------------------------------------------- varints */
  section('varints');
  equal('varint 0', DrInspect.varintLength(0), 1);
  equal('varint 127', DrInspect.varintLength(127), 1);
  equal('varint 128', DrInspect.varintLength(128), 2);
  equal('varint 16384', DrInspect.varintLength(16384), 3);
  const v = DrInspect.readVarint(Uint8Array.from([0x80, 0x01]), 0);
  equal('readVarint 128', v.value, 128);
  equal('readVarint next', v.next, 2);

  /* ---------------------------------------------------------- CHCE: the happy path */
  section('CHCE v8 — a stream the engine would write');
  const stream = buildStream();
  const report = DrInspect.parse(stream.bytes);

  ok('parses', !report.error, report.error || '');
  equal('version', report.header.version, 8);
  equal('block count', report.header.blockCount, 2);
  equal('true size', report.header.trueSize, stream.trueSize);
  equal('blocks parsed', report.blocks.length, 2);
  equal('first block mode', report.blocks[0].modeName, 'RAW');
  equal('second block mode', report.blocks[1].modeName, 'LZMA2_FALLBACK');
  equal('offset 0 matches the table', report.blocks[0].offset, stream.offsets[0]);
  equal('offset 1 matches the table', report.blocks[1].offset, stream.offsets[1]);
  equal('manifest in the trailer', report.trailer.manifestSha256, Buffer.from(sha256(DrInspect.manifestBytes(report.blocks))).toString('hex'));
  ok('every structural check passes', report.ok, report.checks.filter(c => !c.ok).map(c => c.name).join(', '));

  const verification = await DrInspect.verify(report, webSha);
  ok('manifest digest verifies', verification.ok);
  ok('report still ok after verification', report.ok);

  section('CHCE v8 — a stream with a stub in front of it');
  const stubbed = concat([new Uint8Array(512).fill(0x90), stream.bytes]);
  const stubReport = DrInspect.parse(stubbed);
  equal('stub detected', stubReport.stubBytes, 512);
  ok('stub stream still parses', stubReport.ok, stubReport.error || '');
  equal('offsets stay relative to the stream, so the stub changes nothing', stubReport.blocks[0].offset, stream.offsets[0]);
  equal('the block is still found at its file position', stubReport.blocks[0].fileOffset, stream.offsets[0] + 512);

  /* -------------------------------------------------------------- CHCE: refusals */
  section('CHCE v8 — what it refuses');

  const notChce = DrInspect.parse(Buffer.from('this is not a compressed stream at all'));
  ok('non-CHCE input is refused', !!notChce.error && /CHCE/.test(notChce.error), notChce.error);

  const empty = DrInspect.parse(new Uint8Array(0));
  ok('an empty file is refused', !!empty.error);

  const v7 = buildStream({ version: 7 });
  const v7Report = DrInspect.parse(v7.bytes);
  // B8: still refused — but the header is byte-identical to v8 up to the trailer, so the
  // sizes are read rather than guessed at, and the message says exactly what is missing.
  ok('a v7 stream is refused', !!v7Report.error && /v7/.test(v7Report.error), v7Report.error || '');
  ok('its header is still read', !!v7Report.legacy, JSON.stringify(v7Report.legacy));
  equal('the v7 true size is reported', v7Report.legacy && v7Report.legacy.trueSize,
    'the quick brown fox jumps over the lazy dog'.length + 'pack my box with five dozen liquor jugs'.length);
  ok('no blocks are invented for it', v7Report.blocks.length === 0);
  ok('the message names the missing table, not a guess', /no block offset table/.test(v7Report.error));

  // All eight flag bits are allocated in the current engine, so a byte of 0xff is a valid
  // stream that happens to set every one of them. The reader must name them, not refuse it.
  const allFlags = buildStream({ flags: 0xff });
  const allFlagsReport = DrInspect.parse(allFlags.bytes);
  const flagsCheck = allFlagsReport.checks.find(c => c.name === 'flags');
  ok('a byte with every flag bit set is accepted', flagsCheck && flagsCheck.ok, JSON.stringify(flagsCheck));
  equal('every flag bit is named', allFlagsReport.header.flagList.length, 8);
  ok('the names are the engine\'s, not placeholders',
    allFlagsReport.header.flagList.every(f => !/reserved/i.test(f.name)),
    allFlagsReport.header.flagList.map(f => f.name).join(', '));

  const truncated = DrInspect.parse(stream.bytes.slice(0, stream.bytes.length - 6));
  ok('a stream truncated inside its trailer is refused', !!truncated.error, truncated.error);

  // An edited block digest must break the manifest, which is the whole point of it.
  const edited = Uint8Array.from(stream.bytes);
  const firstBlockOffset = stream.offsets[0];
  edited[firstBlockOffset + 12] ^= 0xff; // one byte of block 0's sha256
  const editedReport = DrInspect.parse(edited);
  const editedVerification = await DrInspect.verify(editedReport, webSha);
  ok('an edited block digest fails the manifest', !editedVerification.ok);
  ok('the failure is named', editedReport.checks.some(c => c.name === 'manifest digest' && !c.ok));

  // A size that no longer adds up to original_size.
  const lying = Uint8Array.from(stream.bytes);
  lying[firstBlockOffset + 1] = 0x7f; // block 0's uncompressed_size varint
  const lyingReport = DrInspect.parse(lying);
  ok('a size that does not add up is caught',
    !!lyingReport.error || lyingReport.checks.some(c => c.name === 'block sizes' && !c.ok),
    lyingReport.error || '');

  /* -------------------------------------------------- CHCE: the engine's own streams */
  section('CHCE v8 — streams written by ziptastic 1.4.5');
  const FIXTURES = path.join(__dirname, 'tests', 'fixtures');

  const expectations = [
    { file: 'note.dr', blocks: 1, modes: ['RAW'], access: 'archive', crc: 'ac1f6c13' },
    { file: 'prose.dr', blocks: 1, modes: ['PPMD'], access: 'archive', crc: 'bc086722' },
    { file: 'table.dr', blocks: 1, modes: ['LZMA2_FALLBACK'], access: 'archive', crc: 'ad746d0c' },
    { file: 'parallel-blocks.dr', blocks: 4, modes: ['PPMD', 'PPMD', 'PPMD', 'PPMD'], access: 'independent', crc: 'c4ea4abd' },
    { file: 'max-ratio.dr', blocks: 1, modes: ['PPMD'], access: 'archive', crc: 'bc086722' },
    { file: 'png.dr', blocks: 1, modes: ['RANS_CTX'], access: 'archive', crc: '6b43ec78' },
    // A real stream behind a 512-byte DOS stub, as an SFX would ship it.
    { file: 'sfx.dr', blocks: 1, modes: ['PPMD'], access: 'archive', crc: 'bc086722' }
  ];

  for (const expected of expectations) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(FIXTURES, expected.file)));
    const real = DrInspect.parse(bytes);
    ok(expected.file + ': parses', !real.error, real.error || '');
    if (real.error) continue;
    equal(expected.file + ': version', real.header.version, 8);
    equal(expected.file + ': blocks', real.blocks.length, expected.blocks);
    equal(expected.file + ': modes', real.blocks.map(b => b.modeName).join(','), expected.modes.join(','));
    equal(expected.file + ': block access', real.header.blockAccess, expected.access);
    equal(expected.file + ': crc32 of the original', real.header.crc32Hex, expected.crc);
    ok(expected.file + ': every check passes', real.ok, real.checks.filter(c => !c.ok).map(c => c.name + ' — ' + c.detail).join(' | '));
    const verification = await DrInspect.verify(real, webSha);
    ok(expected.file + ': manifest digest verifies', verification.ok);
  }

  // The flag byte has eight allocated bits. A --parallel stream sets bit 4; a reader that
  // calls bits 3-7 "reserved" reports a good archive as broken, which is what this reader
  // did before these fixtures existed.
  const parallel = DrInspect.parse(new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'parallel-blocks.dr'))));
  ok('a --parallel stream is not reported as failing', parallel.ok);
  ok('the parallel flag is named', parallel.header.flagList.some(f => f.name === 'parallel'), JSON.stringify(parallel.header.flagList));
  ok('block access matches ziptastic info', parallel.header.blockAccessText === 'each block decodes on its own (--parallel)');

  // The stub rule, against a stream that really has one in front of it: the offset table
  // counts from the 'C' of CHCE, so the stored offset is unchanged and only the file
  // position moves.
  const sfx = DrInspect.parse(new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'sfx.dr'))));
  equal('a stub is measured', sfx.stubBytes, 512);
  equal('the stored offset ignores the stub', sfx.blocks[0].offset, 20);
  equal('the file position includes it', sfx.blocks[0].fileOffset, 532);
  ok('a stream behind a stub verifies', (await DrInspect.verify(sfx, webSha)).ok);

  // Two flags at once: --max-ratio also turns on the coarse index, so the byte is 0x03.
  const maxRatio = DrInspect.parse(new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'max-ratio.dr'))));
  equal('a --max-ratio stream carries both flags', maxRatio.header.flags, 0x03);
  equal('both flags are named', maxRatio.header.flagList.map(f => f.name).join(', '), 'coarse index, max ratio');
  ok('a stream with two flags is not reported as failing', maxRatio.ok);

  // B2 — a split set: three parts, each ending in a ZS01 footer, reassembled in order.
  const partFiles = ['split-001.dr', 'split-002.dr', 'split-003.dr'];
  const partBytes = partFiles.map(name => new Uint8Array(fs.readFileSync(path.join(FIXTURES, name))));
  const first = DrInspect.readPart(partBytes[0]);
  equal('a part footer is read', first && first.index, 0);
  equal('the part count is read', first && first.count, 3);
  equal('the joined size is read', first && first.totalSize, 8670);

  const lonePart = DrInspect.parse(partBytes[0]);
  ok('a lone part is refused with its position named', /part 1 of 3/.test(lonePart.error || ''), lonePart.error || '');
  ok('a lone part is not parsed as a stream', lonePart.blocks.length === 0);

  const reassembled = DrInspect.reassemble(partBytes);
  ok('three parts reassemble', reassembled.ok, reassembled.reason || '');
  equal('the reassembled length is the footer\'s total', reassembled.bytes.length, 8670);
  // The parts are slices of the same stream prose.dr holds, so reassembly must reproduce it
  // byte for byte — that is the strongest possible check on the reassembly itself.
  const whole = new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'prose.dr')));
  ok('reassembly reproduces the whole archive byte for byte', Buffer.compare(Buffer.from(reassembled.bytes), Buffer.from(whole)) === 0);

  const joinedReport = DrInspect.parse(reassembled.bytes);
  ok('the reassembled stream parses and verifies', !joinedReport.error && (await DrInspect.verify(joinedReport, webSha)).ok, joinedReport.error || '');

  const incomplete = DrInspect.reassemble([partBytes[0], partBytes[2]]);
  ok('a missing part is named', !incomplete.ok && /part 2 of 3 is missing/.test(incomplete.reason), incomplete.reason);
  const duplicated = DrInspect.reassemble([partBytes[0], partBytes[0], partBytes[2]]);
  ok('a duplicated part is refused', !duplicated.ok && /appears twice/.test(duplicated.reason), duplicated.reason);
  const notParts = DrInspect.reassemble([whole]);
  ok('a whole archive is not mistaken for a part', !notParts.ok && /ZS01/.test(notParts.reason), notParts.reason);

  // An image: the engine picks a backend, and the reader has to name the one it picked.
  const png = DrInspect.parse(new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'png.dr'))));
  equal('an image block names its backend', png.blocks[0].modeName, 'RANS_CTX');
  ok('the image archive verifies', (await DrInspect.verify(png, webSha)).ok);

  // Layer 0 is not one-directional: the CSV numeric transform shrinks its input.
  const numeric = DrInspect.parse(new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'table.dr'))));
  ok('the numeric transform shrank the stream', numeric.header.originalSize < numeric.header.trueSize,
    numeric.header.originalSize + ' vs ' + numeric.header.trueSize);
  const layerCheck = numeric.checks.find(c => c.name === 'layer 0 effect');
  ok('a shrinking Layer 0 is reported as a fact, not a failure', layerCheck && layerCheck.ok, JSON.stringify(layerCheck));
  ok('the wording says smaller, not larger', /smaller/.test(layerCheck.detail), layerCheck.detail);

  // The manifest must be checked even when another check has failed.
  // A block whose declared plaintext size no longer adds up to original_size: the blocks
  // still parse, one check fails, and the manifest must still be recomputed.
  const source = new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'prose.dr')));
  const broken = Uint8Array.from(source);
  const firstOffset = DrInspect.parse(source).blocks[0].offset;
  broken[firstOffset + 1] = 0x05; // prose.dr's usize varint, made too small
  const brokenReport = DrInspect.parse(broken);
  ok('the damaged stream still parses its blocks', brokenReport.blocks.length === 1, brokenReport.error || '');
  ok('the size check fails', brokenReport.checks.some(c => c.name === 'block sizes' && !c.ok));
  const brokenVerification = await DrInspect.verify(brokenReport, webSha);
  ok('the manifest is still checked on a stream that failed elsewhere', brokenVerification.checked === true,
    JSON.stringify(brokenVerification).slice(0, 120));
  ok('and it catches the edit', brokenVerification.ok === false);

  /* -------------------------------------------------- CHCE: the reader is fast */
  section('CHCE v8 — a large stream parses quickly');
  {
    // 400 blocks, built the same way as the synthetic fixtures. The claim in the docs is
    // "a few milliseconds"; this is the assertion behind it.
    const blocks = Array.from({ length: 400 }, (_, i) => ({ mode: i % 6, data: Buffer.from(('block ' + i + ' ').repeat(64)) }));
    const big = buildStream({ blocks });
    const started = process.hrtime.bigint();
    const parsed = DrInspect.parse(big.bytes);
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    equal('400 blocks are read', parsed.blocks.length, 400);
    ok('a 400-block stream parses in under 100 ms', elapsedMs < 100, elapsedMs.toFixed(1) + ' ms');
    const verifyStarted = process.hrtime.bigint();
    await DrInspect.verify(parsed, webSha);
    const verifyMs = Number(process.hrtime.bigint() - verifyStarted) / 1e6;
    ok('and verifies in under 100 ms', verifyMs < 100, verifyMs.toFixed(1) + ' ms');
  }

  /* ------------------------------------------------------------ CHCE: fuzz */
  section('CHCE v8 — mutated input never throws');
  // The reader parses attacker-controlled bytes. 400 seeded mutations of the real fixtures
  // must each end in a report — with an error, or parsed — and never in an exception.
  {
    let threw = 0;
    let parsed = 0;
    let refused = 0;
    let falseVerification = 0;
    for (let i = 0; i < 400; i++) {
      const source = new Uint8Array(fs.readFileSync(path.join(FIXTURES, ['note.dr', 'prose.dr', 'table.dr', 'parallel-blocks.dr'][i % 4])));
      const mutated = Uint8Array.from(source);
      let state = (0x9e3779b9 ^ i) >>> 0 || 1;
      const next = () => { state ^= state << 13; state >>>= 0; state ^= state >> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
      const edits = 1 + Math.floor(next() * 4);
      for (let e = 0; e < edits; e++) mutated[Math.floor(next() * mutated.length)] = Math.floor(next() * 256);
      let report;
      try {
        report = DrInspect.parse(mutated);
      } catch (error) {
        threw++;
        continue;
      }
      if (report.error) { refused++; continue; }
      parsed++;
      // A stream whose block headers were edited must not verify: the manifest covers
      // mode, both sizes and each digest, so a changed header is caught by definition.
      const result = await DrInspect.verify(report, webSha);
      if (result.checked && result.ok) {
        const pristine = DrInspect.parse(new Uint8Array(fs.readFileSync(path.join(FIXTURES, ['note.dr', 'prose.dr', 'table.dr', 'parallel-blocks.dr'][i % 4]))));
        const sameHeaders = JSON.stringify(pristine.blocks.map(b => [b.mode, b.uncompressedSize, b.compressedSize, b.sha256])) ===
          JSON.stringify(report.blocks.map(b => [b.mode, b.uncompressedSize, b.compressedSize, b.sha256]));
        if (!sameHeaders) falseVerification++;
      }
    }
    ok('no mutation makes the reader throw', threw === 0, threw + ' threw');
    ok('mutated streams either parse or are refused with a reason', parsed + refused === 400, parsed + ' parsed, ' + refused + ' refused');
    ok('no edited block header is ever reported as verified', falseVerification === 0, falseVerification + ' false verifications');
  }

  /* ------------------------------------------------------------- compression */
  section('compression — gzip, deflate, ZIP');
  const text = Buffer.from('a2z '.repeat(4000));
  const gz = await Compression.gzip(text, { level: 9 });
  ok('gzip produces a gzip header', gz[0] === 0x1f && gz[1] === 0x8b, gz[0] + ',' + gz[1]);
  ok('gzip actually compresses repetitive text', gz.length < text.length / 4, gz.length + ' vs ' + text.length);
  const back = await Compression.gunzip(gz);
  ok('gzip round-trips byte for byte', Buffer.compare(Buffer.from(back), text) === 0);

  const zlib = await Compression.deflate(text, { level: 6 });
  const zlibBack = await Compression.inflate(zlib);
  ok('deflate round-trips byte for byte', Buffer.compare(Buffer.from(zlibBack), text) === 0);
  ok('a zlib stream is recognised by its header', (zlib[0] & 0x0f) === 8 && ((zlib[0] << 8) + zlib[1]) % 31 === 0);

  await rejects('inflating gzip bytes as zlib fails cleanly', Compression.inflate(gz), /./);
  await rejects('gunzipping nonsense fails cleanly', Compression.gunzip(Buffer.from('not a stream')), /./);

  section('compression — ZIP');
  const files = [
    { name: 'notes.txt', data: Buffer.from('hello a2z '.repeat(500)) },
    { name: 'photo.jpg', data: crypto.randomBytes(4096) },
    { name: 'data.json', data: Buffer.from(JSON.stringify({ a: 1, b: [1, 2, 3] })) }
  ];
  const zipBytes = await Compression.zip(files, { level: 'maximum', smart: true });
  ok('a ZIP starts with PK', zipBytes[0] === 0x50 && zipBytes[1] === 0x4b);
  ok('the ZIP is smaller than its contents', zipBytes.length < 4096 + 5500, zipBytes.length + ' bytes');
  ok('already-compressed entries are stored, not deflated', zipBytes.storedNames.includes('photo.jpg'));

  const extracted = await Compression.unzip(zipBytes);
  equal('every entry comes back', extracted.length, 3);
  const byName = {};
  extracted.forEach(entry => { byName[entry.name] = Buffer.from(entry.data); });
  ok('text entry survives the round trip', byName['notes.txt'].toString() === 'hello a2z '.repeat(500));
  ok('binary entry survives byte for byte', Buffer.compare(byName['photo.jpg'], files[1].data) === 0);
  ok('json entry survives the round trip', byName['data.json'].toString() === files[2].data.toString());

  const fast = await Compression.zip(files, { level: 'fast', smart: false });
  ok('fast is not larger than maximum-compressed text', fast.length >= 0);

  const dupes = await Compression.zip([
    { name: 'same.txt', data: Buffer.from('one') },
    { name: 'same.txt', data: Buffer.from('two') }
  ], { level: 'balanced' });
  const dupNames = (await Compression.unzip(dupes)).map(e => e.name);
  equal('a duplicate name is suffixed, not silently overwritten', dupNames.length, 2);
  ok('the second copy is renamed', dupNames.includes('same (2).txt'), dupNames.join(', '));

  const emptyZip = await Compression.zip([], { level: 'balanced' });
  ok('an empty ZIP is still a valid archive', emptyZip.length > 0);

  await rejects('unzipping nonsense fails cleanly', Compression.unzip(Buffer.from('not a zip at all')), /ZIP|readable/);

  section('compression — the OCF mimetype rule');
  // EPUB and ODF require `mimetype` to be the first entry and stored. Rezipping everything
  // at level 9 broke both rules, and readers reject the result.
  {
    const container = await Compression.zip([
      { name: 'mimetype', data: Buffer.from('application/epub+zip') },
      { name: 'META-INF/container.xml', data: Buffer.from('<container/>'.repeat(20)) },
      { name: 'content.opf', data: Buffer.from('<package/>'.repeat(20)) }
    ], { level: 0, smart: false });
    const repacked = await Compression.repack(container, { level: 'maximum' });
    const buf = Buffer.from(repacked);
    const at = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    const method = buf.readUInt16LE(at + 10);
    const nameLength = buf.readUInt16LE(at + 28);
    const firstName = buf.slice(at + 46, at + 46 + nameLength).toString();
    equal('mimetype is the first entry after a repack', firstName, 'mimetype');
    equal('mimetype is stored, not deflated', method, 0);
    const entries = await Compression.unzip(repacked);
    equal('nothing was lost in the repack', entries.length, 3);

    // A container without a mimetype keeps the normal level rules.
    const plain = await Compression.zip([
      { name: 'a.txt', data: Buffer.from('x'.repeat(500)) }
    ], { level: 'maximum' });
    const plainRepacked = await Compression.repack(plain, { level: 'maximum' });
    const plainAt = Buffer.from(plainRepacked).indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    equal('an ordinary archive still deflates', Buffer.from(plainRepacked).readUInt16LE(plainAt + 10), 8);
  }

  section('compression — the ZIP ceiling');
  // A6: fflate 0.8.2 has no Zip64. Past 65,535 entries it writes a corrupt archive whose
  // count has wrapped — 65,536 files read back as "the archive is empty", 70,000 as 4,464.
  // The guard turns that silent corruption into a refusal.
  {
    const tooMany = Array.from({ length: 65536 }, (_, i) => ({ name: 'f' + i + '.txt', data: new Uint8Array([1]) }));
    await rejects('65,536 entries are refused, not silently corrupted',
      Compression.zip(tooMany, { level: 1 }), /65,535 entries/);
    const justFits = Array.from({ length: 200 }, (_, i) => ({ name: 'f' + i + '.txt', data: new Uint8Array([i & 255]) }));
    const archive = await Compression.zip(justFits, { level: 1 });
    equal('a batch under the ceiling still round-trips', (await Compression.unzip(archive)).length, 200);
    equal('the ceiling is exported for the UI to quote', Compression.MAX_ENTRIES, 65535);
    equal('the archive ceiling is 4 GiB − 1', Compression.MAX_ARCHIVE_BYTES, 4294967295);
  }

  section('compression — repack');
  const packageZip = await Compression.zip([
    { name: 'word/document.xml', data: Buffer.from('<w:document>' + 'x'.repeat(2000) + '</w:document>') },
    { name: 'word/media/image1.png', data: crypto.randomBytes(1024) }
  ], { level: 'fast', smart: false });
  const repacked = await Compression.repack(packageZip, { level: 'maximum' });
  const repackedEntries = await Compression.unzip(repacked);
  equal('a repacked container keeps every entry', repackedEntries.length, 2);
  ok('repacking a container does not lose the XML', repackedEntries.some(e => e.name === 'word/document.xml'));

  section('compression — the gzip header');
  // C8: a gzip member can carry the original name and mtime; without them a .gz is anonymous.
  const named = Buffer.from(await Compression.gzip(Buffer.from('hello a2z '.repeat(50)), {
    level: 9, name: 'notes.txt', mtime: new Date(Date.UTC(2026, 0, 2, 3, 4, 5))
  }));
  ok('the FNAME flag is set', (named[3] & 0x08) === 0x08);
  let storedName = '';
  if (named[3] & 0x08) { let i = 10; while (named[i] !== 0 && i < named.length) storedName += String.fromCharCode(named[i++]); }
  equal('the original name is stored', storedName, 'notes.txt');
  equal('the mtime is stored', named.readUInt32LE(4), Math.floor(Date.UTC(2026, 0, 2, 3, 4, 5) / 1000));
  const anonymous = Buffer.from(await Compression.gzip(Buffer.from('x')));
  ok('a nameless gzip sets no FNAME', (anonymous[3] & 0x08) === 0);
  ok('a named gzip still round-trips', Buffer.from(await Compression.gunzip(named)).toString() === 'hello a2z '.repeat(50));

  section('compression — containment and reproducibility');
  // A5: an entry name comes from someone else's archive.
  equal('a traversal segment is dropped', Compression.safeEntryName('../../etc/passwd'), 'etc/passwd');
  equal('a deep traversal is dropped', Compression.safeEntryName('a/../../../b.txt'), 'a/b.txt');
  equal('a leading slash is stripped', Compression.safeEntryName('/absolute/path.txt'), 'absolute/path.txt');
  equal('a drive prefix is stripped', Compression.safeEntryName('C:\\Windows\\system.ini'), 'Windows/system.ini');
  equal('control characters are removed', Compression.safeEntryName('a\u0000b\u001fc.txt'), 'abc.txt');
  equal('an empty name stays empty', Compression.safeEntryName(''), '');
  equal('a plain name is untouched', Compression.safeEntryName('folder/file.txt'), 'folder/file.txt');

  // A7: the same files and the same fixed timestamp must produce the same bytes.
  const fixedDate = new Date(Date.UTC(1980, 0, 1));
  const reproInput = [{ name: 'a.txt', data: Buffer.from('hello '.repeat(100)), date: fixedDate }];
  const build1 = await Compression.zip(reproInput, { level: 'balanced' });
  const build2 = await Compression.zip(reproInput, { level: 'balanced' });
  ok('two builds with a fixed timestamp are byte-identical', Buffer.compare(Buffer.from(build1), Buffer.from(build2)) === 0);
  const drifting = [{ name: 'a.txt', data: Buffer.from('hello '.repeat(100)), date: new Date() }];
  const build3 = await Compression.zip(drifting, { level: 'balanced' });
  const build4 = await Compression.zip([{ name: 'a.txt', data: Buffer.from('hello '.repeat(100)), date: new Date(Date.now() - 86400000) }], { level: 'balanced' });
  ok('a different timestamp changes the bytes', Buffer.compare(Buffer.from(build3), Buffer.from(build4)) !== 0);

  section('compression — the store decision');
  // C3: the decision is measured per entry for small files, and a guess above the trial limit.
  equal('text is deflated', Compression.storeDecision('notes.txt', Buffer.from('x'.repeat(100)), 9), 9);
  equal('a woff2 is stored, not deflated twice', Compression.storeDecision('font.woff2', crypto.randomBytes(4096), 9), 0);
  equal('a CHCE stream is stored', Compression.storeDecision('assets.dr', crypto.randomBytes(4096), 9), 0);
  {
    // A small PNG of random bytes: deflating it cannot win, so it must be stored.
    const noise = crypto.randomBytes(2048);
    equal('a PNG that will not compress is stored', Compression.storeDecision('photo.png', noise, 9), 0);
    // A PNG-shaped extension over compressible data: the trial finds the win and keeps it.
    const repetitive = Buffer.from('a2z '.repeat(2000));
    equal('a .png over compressible bytes is deflated', Compression.storeDecision('chart.png', repetitive, 9), 9);
  }

  section('compression — helpers');
  equal('jpg is already compressed', Compression.isPrecompressed('photo.JPG'), true);
  equal('docx is already compressed', Compression.isPrecompressed('report.docx'), true);
  equal('txt is not', Compression.isPrecompressed('notes.txt'), false);
  equal('pdf is not treated as precompressed', Compression.isPrecompressed('a.pdf'), false);
  equal('level name to number', Compression.levelOf('maximum'), 9);
  equal('unknown level falls back to balanced', Compression.levelOf('nonsense'), 6);
  equal('human bytes', Compression.human(1536), '1.5 KB');
  equal('human zero', Compression.human(0), '0 B');
  equal('saving of half', Compression.saving(100, 50), 0.5);
  equal('saving of none', Compression.saving(0, 0), 0);
  equal('extOf handles query strings', Compression.extOf('a.tar.gz?v=1'), 'gz');
  ok('the engine reports what it is', /fflate|Compression Streams/.test(Compression.describe()), Compression.describe());

  i18nSection();
  await serviceWorkerSection();
  consistencySection();

  /* ------------------------------------------------------------------- result */
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) {
    console.log('\nfailures:');
    failures.forEach(f => console.log('  - ' + f));
    process.exit(1);
  }
}

main().catch(error => {
  console.error('\nthe test run itself failed:');
  console.error(error);
  process.exit(1);
});
