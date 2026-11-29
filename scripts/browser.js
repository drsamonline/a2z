/* browser.js — find a Puppeteer and a Chromium, wherever this is running.
 *
 * The sandbox that built this app has puppeteer-core at a fixed system path and Chromium
 * at /usr/local/bin/chromium. GitHub's runner installs puppeteer as a normal dependency and
 * downloads its own Chrome. Both are legitimate; a script that hard-codes the first one is
 * a script that has never run in CI — which is exactly what happened here for three runs.
 *
 * Resolution order:
 *   puppeteer        the full package, when it is installed (CI installs this)
 *   puppeteer-core   when only the library is present
 *   /usr/lib/node_modules/puppeteer-core   the sandbox's system copy
 *
 * For the browser: PUPPETEER_EXECUTABLE_PATH, then the sandbox's Chromium, then whatever
 * Puppeteer downloaded.
 */

'use strict';

const fs = require('node:fs');

function loadPuppeteer() {
  const candidates = [
    'puppeteer',
    'puppeteer-core',
    '/usr/lib/node_modules/puppeteer-core'
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (_) {
      continue;
    }
  }
  throw new Error('No Puppeteer found. Install one: npm install --no-save puppeteer@24');
}

function executablePath() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) return process.env.PUPPETEER_EXECUTABLE_PATH;
  for (const candidate of ['/usr/local/bin/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome']) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined; // let Puppeteer use the browser it downloaded
}

async function launch(extraArgs) {
  const puppeteer = loadPuppeteer();
  const options = {
    headless: 'shell',
    args: ['--no-sandbox', '--disable-dev-shm-usage'].concat(extraArgs || [])
  };
  const path = executablePath();
  if (path) options.executablePath = path;
  return puppeteer.launch(options);
}

module.exports = { loadPuppeteer, launch, executablePath };
