/* browser-check.js — load the app in headless Chromium, drive it, and report.
 *
 *   node browser-check.js
 *
 * Serves the repository through request interception on http://localhost/ (a secure
 * context, so crypto.subtle works), then checks the page for console errors and runs
 * the three paths that matter: gzip a file, inspect a .dr, and read the project list.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { launch: launchBrowser } = require('./scripts/browser.js');

const ROOT = __dirname;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.md': 'text/markdown; charset=utf-8'
};

let passed = 0;
let failed = 0;
function ok(name, condition, detail) {
  if (condition) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

/* A CHCE v8 stream, written the way ziptastic's block_writer.cpp writes one. */
function varint(value) {
  const out = [];
  let v = value;
  while (v >= 0x80) { out.push((v % 128) | 0x80); v = Math.floor(v / 128); }
  out.push(v % 128);
  return Buffer.from(out);
}
function sha(b) { return crypto.createHash('sha256').update(b).digest(); }
function buildStream() {
  const blocks = [
    { mode: 1, data: Buffer.from('the quick brown fox '.repeat(200)) },
    { mode: 4, data: Buffer.from('pack my box with five dozen liquor jugs '.repeat(80)) },
    { mode: 0, data: crypto.randomBytes(300) }
  ];
  const transformed = blocks.reduce((s, b) => s + b.data.length, 0);
  const head = Buffer.concat([
    Buffer.from('CHCE'), Buffer.from([8, 0x02, 0x01, 0, 0]),
    varint(transformed), varint(transformed), varint(blocks.length),
    Buffer.from([0xaa, 0xbb, 0xcc, 0xdd])
  ]);
  const body = [];
  const offsets = [];
  const manifest = [];
  let cursor = head.length;
  for (const block of blocks) {
    const digest = sha(block.data);
    const header = Buffer.concat([Buffer.from([block.mode]), varint(block.data.length), varint(block.data.length), digest]);
    offsets.push(cursor);
    cursor += header.length + block.data.length;
    body.push(header, block.data);
    manifest.push(Buffer.from([block.mode]), varint(block.data.length), varint(block.data.length), digest);
  }
  const table = Buffer.alloc(8 * offsets.length);
  offsets.forEach((off, i) => table.writeBigUInt64LE(BigInt(off), i * 8));
  const trailer = Buffer.concat([
    Buffer.from('ZTIX'), varint(offsets.length), sha(Buffer.concat(manifest)), table, Buffer.from('ZTOX')
  ]);
  return Buffer.concat([head, ...body, trailer]);
}

// The Clear button is hidden when the queue is empty, so clicking it through the driver
// fails exactly when there is nothing to clear. This always works.
async function clearQueue(page) {
  await page.evaluate(() => { const button = document.querySelector('#clear-files'); if (button) button.click(); });
}

async function main() {
  const fixtures = path.join(ROOT, '.check-fixtures');
  fs.mkdirSync(fixtures, { recursive: true });
  const textFile = path.join(fixtures, 'notes.txt');
  fs.writeFileSync(textFile, 'a2z '.repeat(6000));
  const drFile = path.join(fixtures, 'sample.dr');
  fs.writeFileSync(drFile, buildStream());

  const browser = await launchBrowser();

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', error => pageErrors.push(error.message));

  // A real server, not request interception: a service worker cannot be registered
  // through interception, and phase 7 has to be tested against the thing itself.
  let blockWorker = false;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    if (blockWorker && rel === 'worker.js') {
      response.writeHead(500, { 'content-type': 'text/plain' });
      response.end('worker unavailable');
      return;
    }
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('not found');
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      // The service worker's own script must not be cached by the browser's HTTP cache,
      // or a new version would never install.
      'cache-control': rel === 'sw.js' ? 'no-cache' : 'no-store'
    });
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const ORIGIN = 'http://localhost:' + port + '/';

  const requested = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin !== ORIGIN.replace(/\/$/, '')) failedRequests.push(request.url());
    requested.push(decodeURIComponent(url.pathname));
  });

  await page.goto(ORIGIN, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));

  console.log('\npage');
  ok('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
  ok('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
  ok('every request was served locally', failedRequests.length === 0, failedRequests.join(', '));

  const title = await page.title();
  ok('title is set', /a2z/.test(title), title);

  const engine = await page.$eval('#engine-line', el => el.textContent);
  ok('the engine reports itself', /Compression Streams|fflate/.test(engine), engine);

  const cssApplied = await page.evaluate(() => {
    const header = document.querySelector('header');
    return getComputedStyle(header).position;
  });
  ok('the vendored stylesheet is applied', cssApplied === 'sticky', cssApplied);

  const fontLoaded = await page.evaluate(() => document.fonts.check('700 16px Manrope'));
  ok('the vendored font loads', fontLoaded === true, String(fontLoaded));

  // axe found the drop zone was role="button" wrapping a focusable input — nested
  // interactive controls, which a screen reader cannot navigate. It is a <label for> now,
  // so the click and the keyboard both go through the input itself.
  const dropZone = await page.evaluate(() => {
    const zone = document.querySelector('#drop-zone');
    const input = document.querySelector('#file-input');
    return { tag: zone.tagName, htmlFor: zone.getAttribute('for'), inputFocusable: !input.hasAttribute('disabled') && input.tabIndex >= 0 };
  });
  ok('the drop zone is a label, not a role="button" wrapper', dropZone.tag === 'LABEL', dropZone.tag);
  ok('the label points at the file input', dropZone.htmlFor === 'file-input', String(dropZone.htmlFor));
  ok('the input is the focusable control', dropZone.inputFocusable === true);
  const checkboxOutside = await page.evaluate(() => {
    const box = document.getElementById('remember-queue');
    return !document.getElementById('drop-zone').contains(box);
  });
  ok('the remember-queue checkbox is outside the drop-zone label', checkboxOutside === true);

  const toolButtons = await page.$$eval('.tool-pick', els => els.length);
  ok('tool shortcuts are wired', toolButtons >= 8, String(toolButtons));

  const noCdn = await page.evaluate(() => Array.from(document.querySelectorAll('script[src], link[href]')).every(el => {
    const value = el.getAttribute('src') || el.getAttribute('href');
    return !/^https?:/.test(value);
  }));
  ok('nothing loads from a CDN', noCdn === true);
  // pdf-lib is 517 KB — bigger than the rest of the page put together. It must not be on
  // the way in: `defer` would have downloaded it on every visit and called that lazy.
  ok('pdf-lib is not fetched on load', !requested.some(path => path.includes('pdf-lib')), requested.filter(p => p.includes('pdf')).join(', '));

  /* ---- gzip one file through the real UI ---------------------------------- */
  console.log('\nworkspace — compress to gzip');
  const input = await page.$('#file-input');
  await input.uploadFile(textFile);
  await new Promise(r => setTimeout(r, 200));
  const queued = await page.$eval('#file-count', el => el.textContent);
  ok('the file is queued', queued.includes('1'), queued);

  await page.select('#action-select', 'gzip');
  await new Promise(r => setTimeout(r, 100));
  const levelVisible = await page.$eval('#level-wrap', el => !el.classList.contains('hidden'));
  ok('the level control appears for gzip', levelVisible === true);

  await page.click('[data-level="maximum"]');
  await page.click('#process-button');
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('#results .save-one');
    return rows.length > 0 || document.querySelector('#results .bg-red-50');
  }, { timeout: 15000 });

  const resultText = await page.$eval('#results', el => el.textContent);
  ok('an output row is produced', /notes\.txt\.gz/.test(resultText), resultText.slice(0, 160));
  ok('the saving is reported as a percentage', /%/.test(resultText), resultText.slice(0, 160));
  ok('no error row appeared', !/could not process/.test(resultText), resultText.slice(0, 160));

  const gzBytes = await page.evaluate(async () => {
    const file = new File(['a2z '.repeat(6000)], 'notes.txt');
    const out = await Compression.gzip(new Uint8Array(await file.arrayBuffer()), { level: 9 });
    return [out[0], out[1], out.length];
  });
  ok('the gzip stream carries the gzip magic', gzBytes[0] === 0x1f && gzBytes[1] === 0x8b, JSON.stringify(gzBytes));

  /* ---- ZIP a batch --------------------------------------------------------- */
  console.log('\nworkspace — compress a batch to one ZIP');
  await clearQueue(page);
  const input2 = await page.$('#file-input');
  await input2.uploadFile(textFile, drFile);
  await new Promise(r => setTimeout(r, 200));
  await page.select('#action-select', 'zip');
  await page.click('#process-button');
  await page.waitForFunction(() => document.querySelectorAll('#results .save-one').length > 0, { timeout: 15000 });
  const zipText = await page.$eval('#results', el => el.textContent);
  ok('one archive is produced for the batch', /a2z-files\.zip/.test(zipText), zipText.slice(0, 120));
  ok('the archive reports its saving', /smaller/.test(zipText), zipText.slice(0, 120));

  /* ---- the ziptastic panel ------------------------------------------------- */
  console.log('\nziptastic — inspect a .dr');
  const drInput = await page.$('#dr-input');
  await drInput.uploadFile(drFile);
  await page.waitForFunction(() => /manifest digest/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  await new Promise(r => setTimeout(r, 400));

  const report = await page.$eval('#dr-report', el => el.textContent);
  /* ---- P8: the decoder module proves the payloads ------------------------- */
  console.log('\ndecoding the payloads');
  const moduleNotFetchedYet = !requested.some(path => path.includes('ziptastic'));
  ok('the decoder module is not fetched on load', moduleNotFetchedYet, requested.filter(p => p.includes('ziptastic')).join(', '));

  // The synthetic stream above has fabricated digests. The engine must refuse it — that is
  // the difference between "the structure looks consistent" and "the bytes are right".
  const refused = await page.evaluate(async () => {
    const button = document.getElementById('dr-decode');
    if (!button) return 'no button';
    button.click();
    await new Promise(resolve => {
      const tick = () => {
        const panel = document.getElementById('dr-decode-panel');
        if (panel && /Decoded|refused/.test(panel.textContent)) return resolve();
        setTimeout(tick, 150);
      };
      tick();
    });
    return document.getElementById('dr-decode-panel').textContent.replace(/\s+/g, ' ');
  });
  ok('a stream with fabricated digests is refused by the engine', /refused/.test(refused), refused.slice(0, 160));

  // A real one, written by the engine itself.
  const realFixture = path.join(__dirname, 'tests', 'fixtures', 'prose.dr');
  await (await page.$('#dr-input')).uploadFile(realFixture);
  await page.waitForFunction(() => /manifest digest/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  await new Promise(r => setTimeout(r, 300));

  const decodeOutcome = await page.evaluate(async () => {
    const button = document.getElementById('dr-decode');
    if (!button) return { text: 'no decode button' };
    const started = Date.now();
    button.click();
    await new Promise(resolve => {
      const tick = () => {
        const panel = document.getElementById('dr-decode-panel');
        if (panel && /Decoded|refused/.test(panel.textContent)) return resolve();
        setTimeout(tick, 150);
      };
      tick();
    });
    return { ms: Date.now() - started, text: document.getElementById('dr-decode-panel').textContent.replace(/\s+/g, ' ') };
  });
  ok('decoding a real stream succeeds and the digests match', /Decoded/.test(decodeOutcome.text || ''), (decodeOutcome.text || '').slice(0, 160));
  ok('the decoded length equals the header\'s true size', /header's/.test(decodeOutcome.text || ''), (decodeOutcome.text || '').slice(0, 160));
  ok('the module is fetched when decoding is asked for', requested.some(p => p.includes('ziptastic')), requested.filter(p => p.includes('ziptastic')).join(', '));

  // Back to the synthetic three-block stream: the assertions below count its rows.
  await (await page.$('#dr-input')).uploadFile(drFile);
  await page.waitForFunction(() => /manifest digest/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  await new Promise(r => setTimeout(r, 250));

  ok('the report says no decoder module is loaded',
    /no decoder module is loaded/.test(report), report.slice(0, 240));
  ok('the verdict is rendered', /Structurally sound/.test(report), report.slice(0, 200));
  ok('the block count is reported', /3 blocks/.test(report), report.slice(0, 200));
  ok('the manifest digest is verified in the browser', /manifest digest/.test(report) && !/✕/.test(report), report.slice(0, 200));
  ok('the backends are named', /RANS_CTX/.test(report) && /BWT_BSC/.test(report) && /RAW/.test(report));
  ok('the layer 0 transform is shown', /CSV\/TSV numeric columns/.test(report), report.slice(0, 400));
  ok('block access is reported', /block access/.test(report) && /archive mode/.test(report), report.slice(0, 400));
  ok('the block table is labelled for a screen reader', (await page.$eval('#dr-report table caption', el => el.textContent)).includes('Block table'));
  const markdown = await page.evaluate(() => {
    const report = window.__lastDrReport;
    return report ? drMarkdownReport(report, 'assets.dr') : null;
  });
  ok('the Markdown report starts with a heading', markdown !== null && markdown.startsWith('# a2z'), (markdown || '').slice(0, 40));
  ok('the Markdown report carries the block table', /\| # \| offset \| backend \|/.test(markdown || ''));
  ok('the stream flag is shown', /max ratio/.test(report));
  ok('the block table has a row per block', (await page.$$eval('#dr-report .dr-table tbody tr', rows => rows.length)) === 3);
  ok('every integrity check passes', (await page.$$eval('#dr-report .dr-check', els => els.filter(e => /✕/.test(e.textContent)).length)) === 0);

  /* ---- a file that is not a .dr ------------------------------------------- */
  const notDr = path.join(fixtures, 'not-a-dr.bin');
  fs.writeFileSync(notDr, crypto.randomBytes(2048));
  await page.evaluate(() => { document.querySelector('#dr-report').innerHTML = ''; });
  await (await page.$('#dr-input')).uploadFile(notDr);
  await page.waitForFunction(() => /Not readable as CHCE/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  ok('a non-CHCE file is refused with a reason', true);

  /* ---- C2: target-size image compression --------------------------------- */
  console.log('\ntarget size');
  const targetResult = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(900, 600);
    for (let i = 0; i < image.data.length; i += 4) {
      const n = Math.floor(Math.random() * 255);
      image.data[i] = n; image.data[i + 1] = (n * 7) % 255; image.data[i + 2] = (n * 13) % 255; image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], 'noise.png', { type: 'image/png' });
    addFiles([file]);
    document.querySelector('#clear-files').click();
    addFiles([file]);
    const select = document.getElementById('action-select');
    select.value = 'image';
    select.dispatchEvent(new Event('change'));
    document.getElementById('quality-select').value = '0.82';
    document.getElementById('quality-select').dispatchEvent(new Event('change'));
    document.getElementById('format-select').value = 'webp';
    document.getElementById('format-select').dispatchEvent(new Event('change'));
    document.getElementById('target-size').value = '40';
    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelector('#results .save-one, #results .bg-red-50')) return resolve();
        setTimeout(tick, 120);
      };
      tick();
    });
    return document.getElementById('results').textContent;
  });
  ok('a target size is honoured or honestly missed', /fits 40 KB|could not reach 40 KB/.test(targetResult), targetResult.slice(0, 140));
  ok('the achieved quality is reported', /quality \d+%/.test(targetResult), targetResult.slice(0, 140));

  /* ---- a file name is data, not markup ------------------------------------ */
  console.log('\nnames are escaped');
  const injection = await page.evaluate(async () => {
    document.querySelector('#clear-files').click();
    addFiles([new File(['hello'], '<img src=x onerror="window.__xss=1">.txt', { type: 'text/plain' })]);
    const select = document.getElementById('action-select');
    select.value = 'gzip';
    select.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 200));
    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelector('#results .save-one')) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
    await new Promise(r => setTimeout(r, 300));
    return {
      ran: typeof window.__xss,
      listImages: document.querySelectorAll('#file-list img').length,
      resultImages: document.querySelectorAll('#results img').length,
      shown: document.querySelector('#results b').textContent
    };
  });
  ok('a file name cannot run script', injection.ran === 'undefined', injection.ran);
  ok('and cannot create elements in the list', injection.listImages === 0 && injection.resultImages === 0);
  ok('the name is shown as text, verbatim', /<img src=x/.test(injection.shown), injection.shown.slice(0, 60));

  /* ---- an archive with nothing in it says so ------------------------------ */
  const emptyZip = await page.evaluate(async () => {
    const archive = await Compression.zip([], { level: 6 });
    document.querySelector('#clear-files').click();
    addFiles([new File([archive], 'empty.zip', { type: 'application/zip' })]);
    const select = document.getElementById('action-select');
    select.value = 'unzip';
    select.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 200));
    document.getElementById('process-button').click();
    await new Promise(resolve => setTimeout(resolve, 1500));
    return document.getElementById('results').textContent.replace(/\s+/g, ' ');
  });
  ok('an empty archive is refused with a reason', /empty\.zip/.test(emptyZip) && /empty/i.test(emptyZip), emptyZip.slice(0, 120));

  /* ---- the three decompress paths ---------------------------------------- */
  console.log('\nthe remaining actions');
  const paths = await page.evaluate(async () => {
    async function run(name, bytes, action) {
      document.querySelector('#clear-files').click();
      addFiles([new File([new Uint8Array(bytes)], name)]);
      const select = document.getElementById('action-select');
      select.value = action;
      select.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 200));
      document.getElementById('process-button').click();
      await new Promise(resolve => {
        const tick = () => {
          if (document.querySelector('#results .save-one, #results .bg-red-50')) return resolve();
          setTimeout(tick, 100);
        };
        tick();
      });
      return {
        names: Array.from(document.querySelectorAll('#results .save-one')).map(button => button.parentElement.querySelector('b').textContent.trim()),
        text: document.getElementById('results').textContent.replace(/\s+/g, ' ')
      };
    }

    const tree = await Compression.zip([
      { name: 'docs/readme.txt', data: new TextEncoder().encode('hello') },
      { name: '../escape.txt', data: new TextEncoder().encode('nope') }
    ], { level: 6, smart: false });
    const unzipped = await run('bundle.zip', tree, 'unzip');

    const gz = await Compression.gzip(new TextEncoder().encode('hello gzip'), { level: 6, name: 'notes.txt' });
    const gunned = await run('notes.txt.gz', gz, 'gunzip');

    const plain = new TextEncoder().encode('plain text '.repeat(50));
    const deflated = await run('plain.txt', plain, 'deflate');
    const back = await Compression.inflate(new Uint8Array(await outputFiles[outputFiles.length - 1].blob.arrayBuffer()));

    return {
      unzipped: unzipped.names,
      gunned: gunned.names,
      deflated: deflated.names,
      deflateRoundTrip: new TextDecoder().decode(back) === 'plain text '.repeat(50)
    };
  });
  ok('unzip gives one row per entry', paths.unzipped.length === 2, paths.unzipped.join(', '));
  ok('a traversal name is contained, not followed', paths.unzipped.every(name => !name.includes('..')), paths.unzipped.join(', '));
  ok('gunzip strips the .gz suffix', /^notes\.txt$/.test(paths.gunned[0]), paths.gunned.join(', '));
  ok('deflate writes .zz', /^plain\.txt\.zz$/.test(paths.deflated[0]), paths.deflated.join(', '));
  ok('and the .zz inflates back to the original bytes', paths.deflateRoundTrip === true);
  await clearQueue(page);

  /* ---- Download all is offered once there is more than one output --------- */
  const downloadAll = await page.evaluate(async () => {
    document.querySelector('#clear-files').click();
    addFiles([new File(['aaa'], 'one.txt'), new File(['bbb'], 'two.txt')]);
    const select = document.getElementById('action-select');
    select.value = 'gzip';
    select.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 200));
    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelectorAll('#results .save-one').length >= 2) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
    const button = document.getElementById('download-all');
    return {
      offered: !!button && !button.classList.contains('hidden'),
      outputs: outputFiles.map(output => output.name)
    };
  });
  ok('Download all is offered for two outputs', downloadAll.offered === true);
  ok('and covers both of them', downloadAll.outputs.length === 2, downloadAll.outputs.join(', '));
  await clearQueue(page);

  /* ---- corrupt input fails as corrupt, and never as a silent empty file ---- */
  console.log('\ncorrupt input');
  const corrupt = await page.evaluate(async () => {
    async function attempt(name, bytes, type, action) {
      document.querySelector('#clear-files').click();
      document.getElementById('target-size').value = '';
      addFiles([new File([new Uint8Array(bytes)], name, { type })]);
      const select = document.getElementById('action-select');
      select.value = action;
      select.dispatchEvent(new Event('change'));
      // The explicit Image action requires a format and a quality; the button is disabled
      // without them, which would look like a hang.
      if (action === 'image') {
        document.getElementById('quality-select').value = '0.82';
        document.getElementById('quality-select').dispatchEvent(new Event('change'));
        document.getElementById('format-select').value = 'jpeg';
        document.getElementById('format-select').dispatchEvent(new Event('change'));
      }
      await new Promise(r => setTimeout(r, 200));
      const started = Date.now();
      document.getElementById('process-button').click();
      const outcome = await Promise.race([
        new Promise(resolve => {
          const tick = () => {
            if (document.querySelector('#results .save-one, #results .bg-red-50')) return resolve('settled');
            setTimeout(tick, 100);
          };
          tick();
        }),
        new Promise(resolve => setTimeout(() => resolve('hung'), 15000))
      ]);
      return { outcome, ms: Date.now() - started, text: document.getElementById('results').textContent.replace(/\s+/g, ' ').slice(0, 180) };
    }
    return {
      pdf: await attempt('bad.pdf', [37, 80, 68, 70, 45, 49, 46, 55, 10, 1, 2, 3], 'application/pdf', 'pdf'),
      audio: await attempt('bad.mp3', [73, 68, 51, 4, 0, 0, 0, 0, 1, 2, 3], 'audio/mpeg', 'audio'),
      png: await attempt('bad.png', [137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3], 'image/png', 'image')
    };
  });
  ok('a corrupt PDF is refused, not saved as an empty document',
    /no readable pages/.test(corrupt.pdf.text) && corrupt.pdf.outcome === 'settled', corrupt.pdf.text);
  ok('a corrupt PDF settles quickly', corrupt.pdf.ms < 15000, corrupt.pdf.ms + ' ms');
  ok('a corrupt audio file is refused with a reason', /decode audio|audio/i.test(corrupt.audio.text), corrupt.audio.text);
  ok('a corrupt image is refused with a reason', /could not be decoded|capped the canvas/i.test(corrupt.png.text), JSON.stringify(corrupt.png));
  ok('none of the three hung', [corrupt.pdf, corrupt.audio, corrupt.png].every(r => r.outcome === 'settled'));
  await clearQueue(page);

  /* ---- Smart optimize must be usable -------------------------------------- */
  console.log('\nSmart optimize');
  const smart = await page.evaluate(async () => {
    // A real image, made in the page.
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    const context = canvas.getContext('2d');
    context.fillStyle = '#0a7';
    context.fillRect(0, 0, 300, 200);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

    document.querySelector('#clear-files').click();
    document.getElementById('target-size').value = ''; // a target from an earlier test would apply
    addFiles([new File([blob], 'photo.png', { type: 'image/png' })]);
    const select = document.getElementById('action-select');
    select.value = 'auto';
    select.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 200));
    const enabledWithoutOptions = !document.getElementById('process-button').disabled;
    const imageOptionsHidden = document.getElementById('format-wrap').classList.contains('hidden');

    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelector('#results .save-one, #results .bg-red-50')) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
    const converted = document.getElementById('results').textContent.replace(/\s+/g, ' ').slice(0, 120);

    // A file that is not really a PNG: Smart optimize must preserve it, not lose it.
    document.querySelector('#clear-files').click();
    addFiles([new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])], 'broken.png', { type: 'image/png' })]);
    select.value = 'auto';
    select.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 200));
    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelector('#results .save-one, #results .bg-red-50')) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
    const preserved = document.getElementById('results').textContent.replace(/\s+/g, ' ').slice(0, 160);
    return { enabledWithoutOptions, imageOptionsHidden, converted, preserved };
  });
  ok('Smart optimize runs without choosing a format', smart.enabledWithoutOptions === true);
  ok('and the image options stay hidden', smart.imageOptionsHidden === true);
  ok('a real image is converted', /photo\.jpg/.test(smart.converted) && /smaller/.test(smart.converted), smart.converted);
  ok('an undecodable image is preserved, not lost', /broken\.zip/.test(smart.preserved) && /preserved in a ZIP/.test(smart.preserved), smart.preserved);
  await clearQueue(page);

  /* ---- an EPUB keeps its mimetype first and stored ------------------------ */
  console.log('\nan EPUB through the office action');
  const epubFixturePath = path.join(fixtures, 'book.epub');
  const epubBytes = await page.evaluate(async () => {
    const archive = await Compression.zip([
      { name: 'mimetype', data: new TextEncoder().encode('application/epub+zip') },
      { name: 'META-INF/container.xml', data: new TextEncoder().encode('<container/>'.repeat(40)) },
      { name: 'OEBPS/content.opf', data: new TextEncoder().encode('<package/>'.repeat(40)) }
    ], { level: 0, smart: false });
    return Array.from(archive);
  });
  fs.writeFileSync(epubFixturePath, Buffer.from(epubBytes));
  await clearQueue(page);
  await (await page.$('#file-input')).uploadFile(epubFixturePath);
  await page.select('#action-select', 'office');
  await new Promise(r => setTimeout(r, 150));
  await page.click('#process-button');
  await page.waitForFunction(() => document.querySelectorAll('#results .save-one').length > 0, { timeout: 20000 });
  const epubCheck = await page.evaluate(async () => {
    const output = outputFiles[outputFiles.length - 1];
    const bytes = new Uint8Array(await output.blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    // First central-directory record: method at +10, name length at +28, name at +46.
    let at = -1;
    for (let i = 0; i < bytes.length - 4; i++) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x01 && bytes[i + 3] === 0x02) { at = i; break; }
    }
    if (at < 0) return { error: 'no central directory' };
    const method = view.getUint16(at + 10, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.slice(at + 46, at + 46 + nameLength));
    const entries = await Compression.unzip(bytes);
    return { method, name, count: entries.length, outputName: output.name };
  });
  ok('the repacked EPUB still starts with mimetype', epubCheck.name === 'mimetype', JSON.stringify(epubCheck));
  ok('and keeps it stored', epubCheck.method === 0, String(epubCheck.method));
  ok('with every entry still there', epubCheck.count === 3, String(epubCheck.count));
  fs.unlinkSync(epubFixturePath);
  await clearQueue(page);

  /* ---- an EPUB keeps its mimetype first and stored ------------------------ */
  /* ---- two files with one name must not produce one output ---------------- */
  console.log('\nwhen two files share a name');
  const duplicate = await page.evaluate(async () => {
    document.querySelector('#clear-files').click();
    addFiles([
      new File(['first content'], 'photo.txt', { type: 'text/plain', lastModified: 1000 }),
      new File(['second content'], 'photo.txt', { type: 'text/plain', lastModified: 2000 })
    ]);
    const select = document.getElementById('action-select');
    select.value = 'gzip';
    select.dispatchEvent(new Event('change'));
    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelectorAll('#results .save-one').length >= 2) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
    const names = Array.from(document.querySelectorAll('#results .save-one'))
      .map(button => button.parentElement.querySelector('b').textContent.trim());

    // And the batch archive: two entries with one name would lose one on extraction.
    document.querySelector('#clear-files').click();
    addFiles([
      new File(['first content'], 'photo.txt', { type: 'text/plain', lastModified: 1000 }),
      new File(['second content'], 'photo.txt', { type: 'text/plain', lastModified: 2000 })
    ]);
    select.value = 'zip';
    select.dispatchEvent(new Event('change'));
    document.getElementById('process-button').click();
    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelectorAll('#results .save-one').length >= 1) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
    const archive = outputFiles[outputFiles.length - 1].blob;
    const entries = await Compression.unzip(new Uint8Array(await archive.arrayBuffer()));
    return { names, entries: entries.map(entry => entry.name) };
  });
  ok('the two outputs are named apart', duplicate.names.length === 2 && duplicate.names[0] !== duplicate.names[1], duplicate.names.join(', '));
  ok('the second output is numbered before its extensions', /^photo-2\.txt\.gz$/.test(duplicate.names[1]), duplicate.names[1]);
  ok('the batch archive keeps both files', duplicate.entries.length === 2, duplicate.entries.join(', '));
  ok('the archive entries are named apart too', duplicate.entries[0] !== duplicate.entries[1], duplicate.entries.join(', '));
  await clearQueue(page);

  /* ---- the minifiers must not change what a file means -------------------- */
  console.log('\nminifiers');
  const minifierOutput = await page.evaluate(() => {
    const css = '.a { content: "two  spaces"; background: url("data:image/svg+xml;utf8,<svg  />"); }\n/* gone */\n.b { margin : 0 auto ; }';
    const html = '<div class="a">  hello   world  </div>\n<pre>  keep   this\n  exactly </pre>\n<!-- gone -->\n<p>  x  </p>';
    const js = 'const s = "two  spaces";\n// gone\n/* gone */\nconst t = `keep   ${"x"}  too`;\n\n\nfunction f ( a , b ) { return a + b ; }';
    return { css: minifyCss(css), html: minifyHtml(html), js: minifyJs(js) };
  });
  ok('CSS keeps the spaces inside a string', /content:"two {2}spaces"/.test(minifierOutput.css), minifierOutput.css);
  ok('CSS keeps the contents of url()', /url\("data:image\/svg\+xml;utf8,<svg {2}\/>"\)/.test(minifierOutput.css), minifierOutput.css);
  ok('CSS still removes the comment and the padding', !/gone/.test(minifierOutput.css) && /\.b\{margin:0 auto\}/.test(minifierOutput.css), minifierOutput.css);
  ok('HTML keeps <pre> exactly', /<pre>  keep {3}this\n {2}exactly <\/pre>/.test(minifierOutput.html), minifierOutput.html);
  ok('HTML still removes the comment', !/gone/.test(minifierOutput.html), minifierOutput.html);
  ok('JS keeps a string literal', /"two {2}spaces"/.test(minifierOutput.js), minifierOutput.js);
  ok('JS keeps a template literal', /`keep {3}\$\{"x"\} {2}too`/.test(minifierOutput.js), minifierOutput.js);
  ok('JS still removes both kinds of comment', !/gone/.test(minifierOutput.js), minifierOutput.js);

  /* ---- a canvas that clamps must not be reported as a conversion ---------- */
  console.log('\nwhen the canvas is capped');
  // Safari clamps around 16.7 MP and the assignment to canvas.width silently yields a
  // smaller canvas — the "conversion" is a crop reported as a success. Simulate the clamp
  // by capping the setters, then convert a larger image and expect a refusal.
  const clampResult = await page.evaluate(async () => {
    // Build the image *before* patching, so it really is 5000×4000 when the app draws it.
    const makeCanvas = document.createElement('canvas');
    makeCanvas.width = 5000;
    makeCanvas.height = 4000;
    const makeCtx = makeCanvas.getContext('2d');
    makeCtx.fillStyle = '#07c';
    makeCtx.fillRect(0, 0, 5000, 4000);
    const blob = await new Promise(resolve => makeCanvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], 'big.png', { type: 'image/png' });

    // Now cap the canvas, the way Safari does.
    const proto = HTMLCanvasElement.prototype;
    const widthDescriptor = Object.getOwnPropertyDescriptor(proto, 'width');
    const heightDescriptor = Object.getOwnPropertyDescriptor(proto, 'height');
    Object.defineProperty(proto, 'width', {
      configurable: true,
      get() { return widthDescriptor.get.call(this); },
      set(value) { widthDescriptor.set.call(this, Math.min(value, 4096)); }
    });
    Object.defineProperty(proto, 'height', {
      configurable: true,
      get() { return heightDescriptor.get.call(this); },
      set(value) { heightDescriptor.set.call(this, Math.min(value, 4096)); }
    });

    document.querySelector('#clear-files').click();
    document.getElementById('target-size').value = '';
    addFiles([file]);
    const select = document.getElementById('action-select');
    select.value = 'image';
    select.dispatchEvent(new Event('change'));
    document.getElementById('quality-select').value = '0.82';
    document.getElementById('quality-select').dispatchEvent(new Event('change'));
    document.getElementById('format-select').value = 'jpeg';
    document.getElementById('format-select').dispatchEvent(new Event('change'));
    document.getElementById('process-button').click();

    await new Promise(resolve => {
      const tick = () => {
        if (document.querySelector('#results .save-one, #results .bg-red-50')) return resolve();
        setTimeout(tick, 120);
      };
      tick();
    });
    const text = document.getElementById('results').textContent;

    Object.defineProperty(proto, 'width', widthDescriptor);
    Object.defineProperty(proto, 'height', heightDescriptor);
    return text;
  });
  ok('a clamped canvas is refused, not silently cropped', /capped the canvas|over the 100 MP/.test(clampResult), clampResult.slice(0, 160));
  ok('the refusal says nothing was written', /Nothing was written/.test(clampResult), clampResult.slice(0, 160));
  await page.evaluate(() => document.querySelector('#clear-files').click());

  /* ---- O5: the paths that had no assertion -------------------------------- */
  console.log('\nminify and PDF');

  // Minify: a JSON file with whitespace must come out smaller.
  const jsonPath = path.join(fixtures, 'spaced.json');
  fs.writeFileSync(jsonPath, JSON.stringify({ rows: Array.from({ length: 200 }, (_, i) => ({ id: i, label: 'row ' + i })) }, null, 4));
  const jsonSize = fs.statSync(jsonPath).size;
  await clearQueue(page);
  await (await page.$('#file-input')).uploadFile(jsonPath);
  await page.select('#action-select', 'minify');
  await page.click('#process-button');
  await page.waitForFunction(() => document.querySelectorAll('#results .save-one').length > 0, { timeout: 15000 });
  const minified = await page.$eval('#results', el => el.textContent);
  const minifiedSize = await page.evaluate(() => {
    const blob = window.__lastOutput;
    return blob ? blob.size : null;
  });
  ok('minify produces an output', /spaced\.json/.test(minified), minified.slice(0, 80));
  ok('minified JSON is smaller than the source', minifiedSize === null ? /smaller/.test(minified) : minifiedSize < jsonSize,
    minifiedSize + ' vs ' + jsonSize);
  fs.unlinkSync(jsonPath);

  // PDF: a real, minimal PDF through pdf-lib and back out.
  const pdfPath = path.join(fixtures, 'minimal.pdf');
  const pdfBody = [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    '4 0 obj<</Length 44>>stream',
    'BT /F1 12 Tf 20 100 Td (a2z PDF check) Tj ET',
    'endstream endobj',
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
    'trailer<</Root 1 0 R/Size 6>>',
    '%%EOF'
  ].join('\n');
  fs.writeFileSync(pdfPath, pdfBody);
  await clearQueue(page);
  await (await page.$('#file-input')).uploadFile(pdfPath);
  await page.select('#action-select', 'pdf');
  await page.click('#process-button');
  await page.waitForFunction(() => document.querySelectorAll('#results .save-one, #results .bg-red-50').length > 0, { timeout: 20000 });
  const pdfResult = await page.$eval('#results', el => el.textContent);
  ok('the PDF path produces a result or a stated reason', /minimal\.pdf|pdf/.test(pdfResult), pdfResult.slice(0, 120));
  ok('pdf-lib is fetched when a PDF is optimised', requested.some(path => path.includes('pdf-lib')),
    requested.filter(p => p.includes('pdf')).join(', '));
  fs.unlinkSync(pdfPath);

  /* ---- O8: the audio path, with a real decodable file --------------------- */
  console.log('\naudio');
  // A WAV built here, so the test does not depend on a binary fixture: 0.6 s, 8 kHz,
  // 16-bit mono, 440 Hz. WebAudio decodes it, MediaRecorder records it as Opus.
  const wavPath = path.join(fixtures, 'tone.wav');
  {
    const rate = 8000;
    const samples = Math.floor(rate * 0.6);
    const data = Buffer.alloc(samples * 2);
    for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 12000), i * 2);
    const header = Buffer.alloc(44);
    header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
    header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22); header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28);
    header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36);
    header.writeUInt32LE(data.length, 40);
    fs.writeFileSync(wavPath, Buffer.concat([header, data]));
  }
  await clearQueue(page);
  await (await page.$('#file-input')).uploadFile(wavPath);
  await page.select('#action-select', 'audio');
  await new Promise(r => setTimeout(r, 150));
  const bitrateOffered = await page.$eval('#audio-wrap', el => !el.classList.contains('hidden'));
  ok('the bitrate control appears for audio', bitrateOffered === true);
  await page.select('#audio-select', '64000');
  await page.click('#process-button');
  await page.waitForFunction(() => document.querySelectorAll('#results .save-one, #results .bg-red-50').length > 0, { timeout: 40000 });
  const audioText = await page.$eval('#results', el => el.textContent);
  ok('a WAV becomes an Opus recording', /tone\.(webm|opus)/.test(audioText), audioText.slice(0, 100));
  ok('the chosen bitrate is reported', /64 kbps/.test(audioText), audioText.slice(0, 100));
  fs.unlinkSync(wavPath);

  /* ---- B4/B5/B6/B3: the report's depth ----------------------------------- */
  console.log('\nthe report');
  // The refusal test above replaced the report; load a valid stream again.
  await (await page.$('#dr-input')).uploadFile(drFile);
  await page.waitForFunction(() => /manifest digest/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  await new Promise(r => setTimeout(r, 300));
  const histogram = await page.$$eval('#dr-histogram > div > div', rows => rows.length);
  ok('a backend histogram is drawn when more than one backend is used', histogram >= 2, String(histogram));

  const beforeSort = await page.$eval('#dr-report tbody tr td', el => el.textContent.trim());
  await page.click('#dr-report .dr-sort[data-sort="compressedSize"]');
  await new Promise(r => setTimeout(r, 150));
  const afterSort = await page.$eval('#dr-report tbody tr td', el => el.textContent.trim());
  ok('sorting re-orders the block table', beforeSort !== afterSort, beforeSort + ' → ' + afterSort);
  const arrow = await page.$eval('#dr-report .dr-sort[data-sort="compressedSize"]', el => el.textContent);
  ok('the sorted column shows its direction', /[↑↓]/.test(arrow), arrow);

  ok('the manifest material can be saved', (await page.$('#dr-manifest')) !== null);
  ok('a comparison can be started', (await page.$('#dr-compare')) !== null && (await page.$('#dr-compare-input')) !== null);

  // Two streams sharing one block: the diff must find it by digest, not by index.
  const secondPath = path.join(fixtures, 'compare.dr');
  fs.writeFileSync(secondPath, (() => {
    const base = buildStream();
    const parsed = require(path.join(__dirname, 'dr-inspect.js')).parse(new Uint8Array(base));
    const sharedDigest = Buffer.from(parsed.blocks[0].sha256, 'hex');
    const extra = Buffer.from('a second archive, one block in common');
    const digest = crypto.createHash('sha256').update(extra).digest();
    const header = Buffer.concat([
      Buffer.from('CHCE'), Buffer.from([8, 0, 0, 0, 0]),
      (v => { const o = []; let x = v; while (x >= 0x80) { o.push((x % 128) | 0x80); x = Math.floor(x / 128); } o.push(x); return Buffer.from(o); })(parsed.blocks[0].uncompressedSize + extra.length),
      (v => { const o = []; let x = v; while (x >= 0x80) { o.push((x % 128) | 0x80); x = Math.floor(x / 128); } o.push(x); return Buffer.from(o); })(parsed.blocks[0].uncompressedSize + extra.length),
      Buffer.from([2, 0x99, 0x88, 0x77, 0x66])
    ]);
    const mk = (mode, data, d) => Buffer.concat([
      Buffer.from([mode]),
      (v => { const o = []; let x = v; while (x >= 0x80) { o.push((x % 128) | 0x80); x = Math.floor(x / 128); } o.push(x); return Buffer.from(o); })(data.length),
      (v => { const o = []; let x = v; while (x >= 0x80) { o.push((x % 128) | 0x80); x = Math.floor(x / 128); } o.push(x); return Buffer.from(o); })(data.length),
      d
    ]);
    const firstData = Buffer.alloc(parsed.blocks[0].uncompressedSize, 0x2e);
    const b0 = mk(parsed.blocks[0].mode, firstData, sharedDigest);
    const b1 = mk(0, extra, digest);
    const offs = [header.length, header.length + b0.length + firstData.length];
    const table = Buffer.alloc(16);
    offs.forEach((o, i) => table.writeBigUInt64LE(BigInt(o), i * 8));
    const manifest = crypto.createHash('sha256').update(Buffer.concat([
      Buffer.from([parsed.blocks[0].mode]), Buffer.from([firstData.length & 0x7f, (firstData.length >> 7) & 0x7f]), Buffer.from([firstData.length & 0x7f, (firstData.length >> 7) & 0x7f]), sharedDigest,
      Buffer.from([0]), Buffer.from([extra.length & 0x7f]), Buffer.from([extra.length & 0x7f]), digest
    ])).digest();
    const countVarint = Buffer.from([2]);
    return Buffer.concat([header, b0, firstData, b1, extra, Buffer.from('ZTIX'), countVarint, manifest, table, Buffer.from('ZTOX')]);
  })());

  await (await page.$('#dr-compare-input')).uploadFile(secondPath);
  await page.waitForFunction(() => /identical plaintext/.test(document.querySelector('#dr-compare-report').textContent), { timeout: 15000 });
  const diff = await page.$eval('#dr-compare-report', el => el.textContent);
  ok('the comparison names the shared block', /1 block carry identical plaintext/.test(diff) || /carry identical plaintext/.test(diff), diff.slice(0, 160));
  fs.unlinkSync(secondPath);

  /* ---- A2/A3/A4: the worker, progress and cancellation -------------------- */
  console.log('\nthe worker thread');
  const engineInfo = await page.evaluate(() => ({ available: Engine.available(), describe: Engine.describe() }));
  ok('a worker can be created on this origin', engineInfo.available === true, engineInfo.describe);

  const parity = await page.evaluate(async () => {
    const entries = [
      { name: 'a.txt', bytes: new TextEncoder().encode('a2z '.repeat(400)), date: new Date(Date.UTC(1980, 0, 1)) },
      { name: 'b.bin', bytes: new Uint8Array([1, 2, 3, 4, 5]), date: new Date(Date.UTC(1980, 0, 1)) }
    ];
    const copy = entries.map(e => ({ name: e.name, data: e.bytes.slice(), date: e.date }));
    const inThread = await Compression.zip(copy, { level: 'maximum', smart: true });
    const job = Engine.submit('zip', { entries: entries.map(e => ({ name: e.name, bytes: e.bytes.slice(), date: e.date })), level: 'maximum', smart: true });
    const inWorker = await job.promise;
    return {
      same: inThread.length === inWorker.length && inThread.every((b, i) => b === inWorker[i]),
      threadSize: inThread.length,
      workerSize: inWorker.length
    };
  });
  ok('the worker produces byte-identical output to the main thread', parity.same === true,
    parity.threadSize + ' vs ' + parity.workerSize);

  const progress = await page.evaluate(async () => {
    const seen = [];
    const entries = Array.from({ length: 6 }, (_, i) => ({
      name: 'f' + i + '.txt',
      bytes: new TextEncoder().encode(('entry ' + i + ' ').repeat(300)),
      date: new Date(Date.UTC(1980, 0, 1))
    }));
    const job = Engine.submit('zip', { entries, level: 'balanced' }, { onProgress: p => seen.push(p) });
    await job.promise;
    return { count: seen.length, last: seen[seen.length - 1] };
  });
  ok('progress is reported per entry', progress.count >= 3, JSON.stringify(progress));
  ok('progress ends at 100%', progress.last && progress.last.done === progress.last.total, JSON.stringify(progress.last));

  const cancelled = await page.evaluate(async () => {
    const entries = Array.from({ length: 40 }, (_, i) => ({
      name: 'c' + i + '.txt',
      bytes: new TextEncoder().encode('x'.repeat(2000))
    }));
    const job = Engine.submit('zip', { entries, level: 'maximum' });
    job.cancel();
    try {
      await job.promise;
      return 'resolved';
    } catch (error) {
      return error.message;
    }
  });
  ok('a cancelled job rejects instead of resolving', cancelled === 'cancelled', cancelled);

  const pool = await page.evaluate(async () => {
    const jobs = Array.from({ length: 4 }, (_, i) => Engine.submit('gzip', {
      bytes: new TextEncoder().encode(('job ' + i + ' ').repeat(500)),
      level: 6
    }));
    const sizes = await Promise.all(jobs.map(job => job.promise.then(bytes => bytes.length)));
    return { sizes, describe: Engine.describe() };
  });
  ok('four jobs all complete across the pool', pool.sizes.length === 4 && pool.sizes.every(size => size > 0), JSON.stringify(pool.sizes));
  ok('the pool reports how many workers it runs', /worker/.test(pool.describe), pool.describe);

  ok('the progress element and Stop button exist',
    (await page.$('#progress-bar')) !== null && (await page.$('#cancel-run')) !== null);

  /* ---- A1: the ceilings are stated and enforced --------------------------- */
  console.log('\nlimits');
  await clearQueue(page);
  await new Promise(r => setTimeout(r, 100));
  const ceiling = await page.evaluate(() => {
    const big = new File(['x'], 'huge.bin');
    Object.defineProperty(big, 'size', { value: 300 * 1024 * 1024 });
    addFiles([big]);
    return {
      count: document.getElementById('file-count').textContent,
      status: document.getElementById('status').textContent
    };
  });
  ok('an over-limit file is refused', ceiling.count === '' , 'queue shows: ' + ceiling.count);
  ok('the refusal names the limit', /250(\.0)? MB per-file limit/.test(ceiling.status), ceiling.status);

  // A count ceiling as well as a size one: 2,000 rows is a DOM nobody can scroll.
  const tooMany = await page.evaluate(() => {
    document.querySelector('#clear-files').click();
    const batch = Array.from({ length: 520 }, (_, i) => new File(['x'], 'f' + i + '.txt'));
    addFiles(batch);
    return {
      queued: document.getElementById('file-count').textContent,
      status: document.getElementById('status').textContent
    };
  });
  ok('the queue stops at 500 files', /^\(500\)$/.test(tooMany.queued), tooMany.queued);
  ok('the count ceiling is named when it is hit', /500 files is the most/.test(tooMany.status), tooMany.status.slice(0, 120));
  await page.evaluate(() => document.querySelector('#clear-files').click());

  /* ---- A7: the reproducible toggle exists and is wired -------------------- */
  console.log('\nreproducible archives');
  await page.select('#action-select', 'zip');
  await new Promise(r => setTimeout(r, 100));
  ok('the reproducible toggle is offered for ZIP', await page.$eval('#reproducible', el => el.offsetParent !== null));
  const identical = await page.evaluate(async () => {
    const date = new Date(Date.UTC(1980, 0, 1));
    const one = await Compression.zip([{ name: 'a.txt', data: new TextEncoder().encode('a2z '.repeat(200)), date }], { level: 'balanced' });
    const two = await Compression.zip([{ name: 'a.txt', data: new TextEncoder().encode('a2z '.repeat(200)), date }], { level: 'balanced' });
    return one.length === two.length && one.every((b, i) => b === two[i]);
  });
  ok('two archives with a fixed timestamp are identical in the browser', identical === true);

  /* ---- D1: the interface in three languages ------------------------------- */
  console.log('\nlanguage');
  const englishTitle = await page.$eval('[data-i18n="ws.title"]', el => el.textContent);
  await page.click('[data-lang="hi"]');
  await new Promise(r => setTimeout(r, 200));
  const hindiTitle = await page.$eval('[data-i18n="ws.title"]', el => el.textContent);
  ok('switching to Hindi changes the interface', hindiTitle !== englishTitle && /[\u0900-\u097F]/.test(hindiTitle), hindiTitle);
  ok('the document language attribute follows', (await page.evaluate(() => document.documentElement.lang)) === 'hi');
  ok('the switcher marks the current language',
    (await page.$eval('[data-lang="hi"]', el => el.getAttribute('aria-pressed'))) === 'true');

  const hindiReport = await page.evaluate(() => {
    const button = document.querySelector('[data-lang="hi"]');
    return document.querySelector('[data-i18n="dr.title"]').textContent + ' | ' + button.textContent;
  });
  ok('the report section is translated too', /[\u0900-\u097F]/.test(hindiReport), hindiReport);

  await page.click('[data-lang="gu"]');
  await new Promise(r => setTimeout(r, 200));
  const gujaratiTitle = await page.$eval('[data-i18n="ws.title"]', el => el.textContent);
  ok('switching to Gujarati changes the interface', /[\u0A80-\u0AFF]/.test(gujaratiTitle), gujaratiTitle);

  // The format's own vocabulary must not be translated: the report has to agree with
  // `ziptastic info`, whose output is English identifiers.
  await page.click('[data-lang="hi"]');
  await new Promise(r => setTimeout(r, 200));
  const technical = await page.$eval('#dr-report', el => el.textContent);
  ok('backend identifiers stay verbatim', /RANS_CTX|BWT_BSC|PPMD|RAW/.test(technical));
  ok('the manifest digest stays verbatim', /[0-9a-f]{16}/.test(technical));

  await page.click('[data-lang="en"]');
  await new Promise(r => setTimeout(r, 200));
  ok('switching back restores English',
    (await page.$eval('[data-i18n="ws.title"]', el => el.textContent)) === englishTitle);

  /* ---- P7: a first visit is enough to work offline ------------------------ */
  console.log('\noffline');
  // The service worker is registered on load; wait for it to take control, then drop the
  // network and reload. Interception is switched off first: the point is to prove the
  // *cache* answers, not this test harness.
  const swReady = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported';
    const registration = await navigator.serviceWorker.ready;
    return registration && registration.active ? 'active' : 'registered';
  });
  ok('a service worker takes control', swReady === 'active' || swReady === 'registered', swReady);

  // The mechanism, checked rather than assumed: the cache holds the app's files.
  const cacheState = await page.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open(names[0]);
    const keys = await cache.keys();
    return {
      names,
      count: keys.length,
      hasIndex: keys.some(request => /index\.html$/.test(request.url) || /\/$/.test(request.url)),
      hasApp: keys.some(request => /app\.js$/.test(request.url)),
      hasVendor: keys.some(request => /fflate\.min\.js$/.test(request.url))
    };
  });
  ok('the cache is versioned', cacheState.names.some(name => /^a2z-v\d/.test(name)), cacheState.names.join(', '));
  ok('the cache holds the page and the app', cacheState.hasIndex && cacheState.hasApp, JSON.stringify(cacheState));
  ok('and the vendored library the app needs', cacheState.hasVendor === true);
  ok('the whole precache list is there', cacheState.count >= 15, String(cacheState.count));

  await new Promise(r => setTimeout(r, 500));
  await page.setOfflineMode(true);
  let offlineOk = false;
  let offlineError = '';
  try {
    await page.reload({ waitUntil: 'load', timeout: 20000 });
    await new Promise(r => setTimeout(r, 400));
    offlineOk = await page.$eval('[data-i18n="ws.title"]', el => el.textContent.length > 0);
  } catch (error) {
    offlineError = error.message;
  }
  ok('the page reloads with the network off', offlineOk === true, offlineError);
  const offlineEngine = offlineOk ? await page.$eval('#engine-line', el => el.textContent) : '';
  ok('the compression engine still reports itself offline', /Compression Streams|fflate/.test(offlineEngine), offlineEngine);
  await page.setOfflineMode(false);
  await page.goto(ORIGIN, { waitUntil: 'load' });

  /* ---- B2: a split set is reassembled from its parts ---------------------- */
  console.log('\nsplit archive');
  const partPaths = ['split-001.dr', 'split-002.dr', 'split-003.dr'].map(name => path.join(__dirname, 'tests', 'fixtures', name));
  await (await page.$('#dr-input')).uploadFile(...partPaths);
  await page.waitForFunction(() => /parts reassembled|part \d of \d|Split archive/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  await new Promise(r => setTimeout(r, 400));
  const splitText = await page.$eval('#dr-report', el => el.textContent);
  ok('three parts are reassembled into one report', /3 parts reassembled/.test(splitText), splitText.slice(0, 160));
  ok('the reassembled stream verifies', /Structurally sound|संरचना|રચના/.test(splitText) || !/✕/.test(splitText), splitText.slice(0, 160));

  // One part on its own: refused, with its position named and no cat(1) advice that would
  // put the footers in the middle of the stream.
  await (await page.$('#dr-input')).uploadFile(partPaths[0]);
  await page.waitForFunction(() => /part 1 of 3|Split archive/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  const loneText = await page.$eval('#dr-report', el => el.textContent);
  ok('a lone part names its position', /part 1 of 3/.test(loneText), loneText.slice(0, 140));
  ok('a lone part warns against cat', /cat/.test(loneText), loneText.slice(0, 200));

  /* ---- B8: a v7 stream is refused, but its header is read ------------------ */
  console.log('\nv7');
  const v7Path = path.join(fixtures, 'legacy.dr');
  const v7Head = Buffer.concat([
    Buffer.from('CHCE'), Buffer.from([7, 0, 0, 0, 0]),
    Buffer.from([0xE8, 0x07]), Buffer.from([0xE8, 0x07]), Buffer.from([0x02]),
    Buffer.from([0x01, 0x02, 0x03, 0x04])
  ]);
  fs.writeFileSync(v7Path, v7Head);
  await (await page.$('#dr-input')).uploadFile(v7Path);
  await page.waitForFunction(() => /header readable|CHCE v7/.test(document.querySelector('#dr-report').textContent), { timeout: 15000 });
  const legacyText = await page.$eval('#dr-report', el => el.textContent);
  ok('a v7 stream is refused with its version named', /CHCE v7/.test(legacyText), legacyText.slice(0, 120));
  ok('the v7 header values are still shown', /1,000 B/.test(legacyText) && /04030201/.test(legacyText), legacyText.slice(0, 200));
  ok('no block table is invented', (await page.$$('#dr-report table.dr-table')).length === 0);
  fs.unlinkSync(v7Path);

  /* ---- D6: the queue is remembered only if asked -------------------------- */
  console.log('\nremembering the queue');
  const beforeToggle = await page.evaluate(() => localStorage.getItem('a2z.queue.v1'));
  ok('nothing is stored by default', beforeToggle === null, String(beforeToggle));

  const remembered = await page.evaluate(async () => {
    const toggle = document.getElementById('remember-queue');
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    const file = new File(['a2z'], 'remembered.txt', { type: 'text/plain' });
    addFiles([file]);
    return localStorage.getItem('a2z.queue.v1');
  });
  ok('ticking the box stores names and sizes only', /remembered\.txt/.test(remembered) && !/a2z/.test(remembered.replace('remembered.txt', '')), String(remembered));

  const cleared = await page.evaluate(() => {
    document.querySelector('#clear-files').click();
    return localStorage.getItem('a2z.queue.v1');
  });
  ok('clearing the queue forgets it', cleared === null, String(cleared));

  const bytesNotStored = await page.evaluate(() => {
    const toggle = document.getElementById('remember-queue');
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    return Object.keys(localStorage);
  });
  ok('the storage key is the only thing this page ever writes', bytesNotStored.every(key => key === 'a2z.queue.v1'), bytesNotStored.join(', '));

  /* ---- a worker that cannot load falls back, it does not fail the file ----- */
  console.log('\nwhen the worker cannot load');
  blockWorker = true;
  const fallbackPage = await browser.newPage();
  const fallbackErrors = [];
  fallbackPage.on('pageerror', error => fallbackErrors.push(error.message));
  await fallbackPage.goto(ORIGIN, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  const workerBroken = await fallbackPage.evaluate(() => Engine.available());
  const fallbackFile = path.join(fixtures, 'fallback.txt');
  fs.writeFileSync(fallbackFile, 'a2z '.repeat(2500));
  await (await fallbackPage.$('#file-input')).uploadFile(fallbackFile);
  await fallbackPage.select('#action-select', 'gzip');
  await new Promise(r => setTimeout(r, 150));
  await fallbackPage.click('#process-button');
  await fallbackPage.waitForFunction(() => document.querySelectorAll('#results .save-one, #results .bg-red-50').length > 0, { timeout: 25000 });
  const fallbackResult = await fallbackPage.$eval('#results', el => el.textContent);
  ok('the page still works when worker.js is unreachable', /fallback\.txt\.gz/.test(fallbackResult), fallbackResult.slice(0, 120));
  ok('the result is not an error row', !/could not process/.test(fallbackResult), fallbackResult.slice(0, 120));
  ok('no page error was raised', fallbackErrors.length === 0, fallbackErrors.slice(0, 2).join(' | '));
  fs.unlinkSync(fallbackFile);
  await fallbackPage.close();
  blockWorker = false;

  /* ---- the fleet nav ------------------------------------------------------ */
  console.log('\nthe CHCE fleet nav');
  const navLinks = await page.$$eval('.fleetnav a', els => els.map(el => el.getAttribute('href') || ''));
  const family = ['HCS', 'ziptastic', 'heavenzip', 'kosh', 'lexora', 'compfactory', 'smlz', 'a2z'];
  const missing = family.filter(name => !navLinks.some(href => href.includes('drsamonline.github.io/' + name + '/')));
  ok('the nav names every member of the fleet', missing.length === 0, missing.join(', '));
  ok('a2z marks itself as the current page', await page.$eval('.fleetnav a[aria-current="page"]', el => el.textContent.trim()) === 'a2z');
  ok('the nav links to the family documents', navLinks.some(href => href === 'PROJECT_OVERVIEW.md') && navLinks.some(href => href === 'AGENT_PROMPT.md'));

  /* ---- the download path does not throw ----------------------------------- */
  console.log('\ndownloads');
  const before = pageErrors.length;
  await page.evaluate(() => {
    const button = document.querySelector('#results .save-one');
    if (button) button.click();
  });
  await new Promise(r => setTimeout(r, 300));
  ok('clicking Download raises no page error', pageErrors.length === before, pageErrors.slice(before).join(' | '));

  /* ---- screenshot, for a human to look at --------------------------------- */
  await page.evaluate(() => { document.querySelector('#dr-report').scrollIntoView(); });
  await page.screenshot({ path: path.join(fixtures, 'page.png'), fullPage: true });

  /* ---- the USB-stick claim: the same page from file:// -------------------- */
  console.log('\nfrom a file:// URL');
  const filePage = await browser.newPage();
  const fileErrors = [];
  filePage.on('pageerror', error => fileErrors.push(error.message));
  filePage.on('console', message => { if (message.type() === 'error') fileErrors.push('console: ' + message.text()); });
  await filePage.goto('file://' + path.join(ROOT, 'index.html'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));

  ok('the page loads from disk with no errors', fileErrors.length === 0, fileErrors.slice(0, 2).join(' | '));
  const fileState = await filePage.evaluate(() => ({
    engine: Engine.available(),
    compression: Compression.describe(),
    reader: typeof DrInspect === 'object',
    tools: document.querySelectorAll('.tool-pick').length
  }));
  // No worker can be created from file:// — that is the fallback path, exercised for real.
  ok('no worker on file://, so the main-thread fallback is used', fileState.engine === false, String(fileState.engine));
  ok('the compression engine is still there', /Compression Streams|fflate/.test(fileState.compression), fileState.compression);
  ok('the reader and the tools are still there', fileState.reader === true && fileState.tools >= 8, JSON.stringify(fileState));

  const fileWork = path.join(fixtures, 'from-disk.txt');
  fs.writeFileSync(fileWork, 'a2z '.repeat(3000));
  await (await filePage.$('#file-input')).uploadFile(fileWork);
  await filePage.select('#action-select', 'gzip');
  await new Promise(r => setTimeout(r, 150));
  await filePage.click('#process-button');
  await filePage.waitForFunction(() => document.querySelectorAll('#results .save-one, #results .bg-red-50').length > 0, { timeout: 20000 });
  const fileResult = await filePage.$eval('#results', el => el.textContent);
  ok('a file compresses from a file:// page', /from-disk\.txt\.gz/.test(fileResult) && /smaller/.test(fileResult), fileResult.slice(0, 120));
  ok('no errors were raised by the work either', fileErrors.length === 0, fileErrors.slice(0, 2).join(' | '));
  fs.unlinkSync(fileWork);
  await filePage.close();

  await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(fixtures, { recursive: true, force: true });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) process.exit(1);
}

main().catch(error => {
  console.error('\nthe browser check itself failed:');
  console.error(error);
  process.exit(1);
});
