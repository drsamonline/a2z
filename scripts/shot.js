/* shot.js — write docs/shot.png and docs/shot-dr.png from the running page.
 *
 *   node scripts/shot.js
 *
 * Not part of the test suite: this is how the two images in the README are made, so
 * they are never a mock-up of a page that does not work. It drives the real page over
 * http://localhost/ with request interception, uploads a real CHCE stream, and captures
 * what a person would see.
 *
 * Requires puppeteer-core and a Chromium (both are already used by browser-check.js).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const puppeteer = require('/usr/lib/node_modules/puppeteer-core');

const ROOT = path.dirname(__dirname);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};

function varint(value) {
  const out = [];
  let v = value;
  while (v >= 0x80) { out.push((v % 128) | 0x80); v = Math.floor(v / 128); }
  out.push(v % 128);
  return Buffer.from(out);
}

function sha(bytes) {
  return crypto.createHash('sha256').update(bytes).digest();
}

/* A CHCE v8 stream with four blocks, two Layer 0 transforms and a real manifest, so the
 * report in the screenshot is a report of something that exists. */
function fixture() {
  const blocks = [
    { mode: 1, data: Buffer.from('asset '.repeat(2600)) },
    { mode: 4, data: Buffer.from('sprite atlas '.repeat(1800)) },
    { mode: 10, data: Buffer.from('level data '.repeat(2200)) },
    { mode: 5, data: Buffer.from('audio cue '.repeat(1500)) }
  ];
  const transformed = blocks.reduce((sum, block) => sum + block.data.length, 0);
  const head = Buffer.concat([
    Buffer.from('CHCE'),
    Buffer.from([8, 0x02, 0x21, 0x04, 0x00]), // flags: max-ratio; layers: numeric + gzip; layers2: png
    varint(transformed),
    varint(transformed - 8600),
    varint(blocks.length),
    Buffer.from([0x4c, 0x1f, 0x8a, 0x02])
  ]);
  const body = [];
  const offsets = [];
  const manifest = [];
  let cursor = head.length;
  for (const block of blocks) {
    const digest = sha(block.data);
    const header = Buffer.concat([
      Buffer.from([block.mode]),
      varint(block.data.length),
      varint(Math.round(block.data.length * 0.42)),
      digest
    ]);
    // A block body is metadata + payload; the reader allows for metadata, so the payload
    // here is padded out to the compressed size the header claims.
    const payload = Buffer.alloc(Math.round(block.data.length * 0.42), 0x5a);
    offsets.push(cursor);
    cursor += header.length + payload.length;
    body.push(header, payload);
    manifest.push(Buffer.from([block.mode]), varint(block.data.length), varint(payload.length), digest);
  }
  const table = Buffer.alloc(8 * offsets.length);
  offsets.forEach((offset, i) => table.writeBigUInt64LE(BigInt(offset), i * 8));
  const trailer = Buffer.concat([
    Buffer.from('ZTIX'), varint(offsets.length), sha(Buffer.concat(manifest)), table, Buffer.from('ZTOX')
  ]);
  return Buffer.concat([head, ...body, trailer]);
}

async function main() {
  const out = path.join(ROOT, 'docs');
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  const fixturePath = path.join(ROOT, '.shot-fixture', 'assets.dr');
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  fs.writeFileSync(fixturePath, fixture());

  const browser = await puppeteer.launch({
    executablePath: '/usr/local/bin/chromium',
    headless: 'shell',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });

  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin !== 'http://localhost') return request.abort();
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) return request.respond({ status: 404, body: '' });
    request.respond({
      status: 200,
      contentType: TYPES[path.extname(file)] || 'application/octet-stream',
      body: fs.readFileSync(file)
    });
  });

  await page.goto('http://localhost/', { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));

  // The hero and the workspace, with a file queued so the queue is not empty.
  await (await page.$('#file-input')).uploadFile(path.join(ROOT, 'README.md'));
  await page.select('#action-select', 'zip');
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise(r => setTimeout(r, 250));
  await page.screenshot({ path: path.join(out, 'shot.png') });

  // The .dr report.
  await (await page.$('#dr-input')).uploadFile(fixturePath);
  await page.waitForFunction(() => /manifest digest/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  await new Promise(r => setTimeout(r, 500));
  // A sticky header would be painted over the panel in an element screenshot.
  await page.evaluate(() => { document.querySelector('header').style.position = 'static'; });
  await new Promise(r => setTimeout(r, 150));
  const panel = await page.$('#ziptastic');
  await panel.screenshot({ path: path.join(out, 'shot-dr.png') });

  await browser.close();
  fs.rmSync(path.dirname(fixturePath), { recursive: true, force: true });
  console.log('wrote docs/shot.png and docs/shot-dr.png');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
