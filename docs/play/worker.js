/* worker.js — the compression engine, off the main thread.
 *
 * A2/A3/A4 in docs/ENHANCEMENTS.md. A 200 MB ZIP blocks the page for seconds and the
 * browser paints nothing while it runs; the user sees a frozen tab and assumes it broke.
 * This worker does the same work through the same `compression.js`, reports progress per
 * entry, and can be told to stop.
 *
 * Protocol (one message per request, one or more replies):
 *
 *   in   { id, op, ...args }
 *   out  { id, type: 'progress', done, total, label }
 *        { id, type: 'result', bytes }            // transferable
 *        { id, type: 'error', message }
 *
 * `op` is one of gzip, deflate, zip, unzip, repack. Cancellation is a separate message
 * with the same id; the worker checks the flag between entries, which is the finest
 * granularity a single fflate call allows.
 */
'use strict';

importScripts('vendor/fflate.min.js', 'compression.js');

const cancelled = new Set();

self.onmessage = async event => {
  const message = event.data || {};
  const id = message.id;

  if (message.op === 'cancel') {
    cancelled.add(id);
    return;
  }

  const progress = (done, total, label) => {
    self.postMessage({ id: id, type: 'progress', done: done, total: total, label: label || '' });
  };

  try {
    let bytes;
    switch (message.op) {
      case 'gzip':
        progress(0, 1, 'compressing');
        bytes = await Compression.gzip(message.bytes, { level: message.level });
        break;
      case 'deflate':
        progress(0, 1, 'compressing');
        bytes = await Compression.deflate(message.bytes, { level: message.level });
        break;
      case 'zip':
        bytes = await zipWithProgress(message, id, progress);
        break;
      case 'unzip':
        progress(0, 1, 'reading the archive');
        bytes = await Compression.unzip(message.bytes);
        break;
      case 'repack':
        bytes = await repackWithProgress(message, id, progress);
        break;
      default:
        throw new Error('unknown operation: ' + message.op);
    }
    if (cancelled.has(id)) {
      cancelled.delete(id);
      self.postMessage({ id: id, type: 'cancelled' });
      return;
    }
    if (message.op === 'unzip') {
      // An unzip result is a list of entries, not one buffer.
      const entries = bytes.map(entry => ({ name: entry.name, bytes: entry.data }));
      self.postMessage({ id: id, type: 'result', entries: entries });
      return;
    }
    self.postMessage({ id: id, type: 'result', bytes: bytes }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ id: id, type: 'error', message: (error && error.message) || String(error) });
  } finally {
    cancelled.delete(id);
  }
};

// The worker carries bytes as `bytes` so they can be transferred; compression.js takes
// entries as `data`. One place does the translation.
function toEntry(entry) {
  return { name: entry.name, data: entry.bytes, date: entry.date ? new Date(entry.date) : undefined };
}

async function zipWithProgress(message, id, progress) {
  const entries = message.entries;
  const total = entries.length;
  // Building the archive in one fflate call is what makes it fast; the progress is
  // reported per entry as they are staged, which is honest about where the time goes:
  // the single call at the end is the part that cannot be interrupted.
  const staged = [];
  for (let i = 0; i < entries.length; i++) {
    if (cancelled.has(id)) throw new Error('cancelled');
    staged.push(entries[i]);
    progress(i + 1, total + 1, entries[i].name);
    await Promise.resolve();
  }
  const archive = await Compression.zip(staged.map(toEntry), { level: message.level, smart: message.smart !== false });
  progress(total + 1, total + 1, 'writing the archive');
  return archive;
}

async function repackWithProgress(message, id, progress) {
  // Delegate to Compression.repack(), which owns the rules for this job — including the
  // OCF rule that `mimetype` must stay first and stored. Doing the unzip/zip here as well
  // meant two implementations, and this one passed `entry.bytes` where the data lives in
  // `entry.data`: every repack in the worker failed with "Expected bytes, a string or an
  // ArrayBuffer", which no test covered because no test ran the office action.
  progress(0, 2, 'unpacking');
  if (cancelled.has(id)) throw new Error('cancelled');
  progress(1, 2, 'recompressing');
  const archive = await Compression.repack(message.bytes, { level: message.level, smart: message.smart !== false });
  progress(2, 2, 'done');
  return archive;
}
