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

async function launch(extraArgs, attempt) {
  const puppeteer = loadPuppeteer();
  const options = {
    headless: 'shell',
    args: ['--no-sandbox', '--disable-dev-shm-usage'].concat(extraArgs || []),
    // A cold runner can take longer than Puppeteer's 30-second default to print its
    // WebSocket endpoint — the browser itself is fine, the launch is just slow. This
    // failure looked like a test failure in CI and was not.
    timeout: 120000,
    protocolTimeout: 180000
  };
  const path = executablePath();
  if (path) options.executablePath = path;

  const tries = attempt || 0;
  try {
    return await puppeteer.launch(options);
  } catch (error) {
    if (tries >= 2) throw error;
    console.error('browser launch failed (' + error.message.split('\n')[0] + '), retrying');
    await new Promise(resolve => setTimeout(resolve, 5000));
    return launch(extraArgs, tries + 1);
  }
}

module.exports = { loadPuppeteer, launch, executablePath };
