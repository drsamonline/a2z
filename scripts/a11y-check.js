#!/usr/bin/env node
/* a11y-check.js — run axe-core against the real page, and fail on what it finds.
 *
 *   node scripts/a11y-check.js
 *
 * The page is served from an in-process http server, loaded in headless Chromium, and
 * audited with axe-core. Violations of `serious` or `critical` impact fail the run;
 * `moderate` and `minor` are printed and do not.
 *
 * axe-core is not vendored — it is a test instrument, not something the page loads.
 * Install it where CI does:
 *
 *   npm install --no-save --no-fund --no-audit axe-core@4
 *
 * The first run of this found three real problems: the primary blue was 4.33:1 against the
 * page (needs 4.5), eleven-pixel hints were 2.45:1, the drop zones were role="button"
 * wrappers around a focusable input (nested-interactive), and the fleet nav's descriptions
 * were 2.5:1. All four are fixed; the check is here so they stay fixed.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = path.dirname(__dirname);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};

function findAxe() {
  const candidates = [
    path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'),
    '/tmp/axedeps/node_modules/axe-core/axe.min.js'
  ];
  for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate;
  return null;
}

async function main() {
  const axePath = findAxe();
  if (!axePath) {
    console.error('axe-core not found. Run: npm install --no-save --no-fund --no-audit axe-core@4');
    process.exit(2);
  }
  const puppeteer = require('/usr/lib/node_modules/puppeteer-core');
  const axeSource = fs.readFileSync(axePath, 'utf8');

  const server = http.createServer((request, response) => {
    const rel = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404);
      response.end('not found');
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://localhost:' + server.address().port + '/';

  const browser = await puppeteer.launch({
    executablePath: '/usr/local/bin/chromium',
    headless: 'shell',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(origin, { waitUntil: 'load' });
  await new Promise(resolve => setTimeout(resolve, 500));

  await page.evaluate(axeSource);
  const results = await page.evaluate(async () => await window.axe.run(document, {
    resultTypes: ['violations'],
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }
  }));

  await browser.close();
  await new Promise(resolve => server.close(resolve));

  const blocking = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  const advisory = results.violations.filter(v => !blocking.includes(v));

  for (const violation of results.violations) {
    const marker = violation.impact === 'serious' || violation.impact === 'critical' ? 'FAIL' : 'note';
    console.log(marker + ' [' + violation.impact + '] ' + violation.id + ' — ' + violation.help +
      ' (' + violation.nodes.length + ' node' + (violation.nodes.length === 1 ? '' : 's') + ')');
    violation.nodes.slice(0, 3).forEach(node => {
      console.log('       ' + node.target.join(' '));
      const summary = (node.failureSummary || '').split('\n').filter(Boolean)[1];
      if (summary) console.log('       ' + summary.trim());
    });
  }

  console.log('\n' + blocking.length + ' blocking, ' + advisory.length + ' advisory');
  if (blocking.length) process.exit(1);
  console.log('axe: no serious or critical violations');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
