/* engine.js — the main-thread side of worker.js.
 *
 * One worker, jobs in order, progress and cancellation per job. The point is that the
 * page keeps painting while a large archive is built: everything expensive happens in
 * worker.js, and this file only moves bytes and messages.
 *
 * If a worker cannot be created — `file://` origins refuse to construct one — `available()`
 * returns false and the caller falls back to running `compression.js` on the main thread,
 * which is exactly what this app did before. A fallback that is slower beats a page that
 * does not work at all.
 */
(function (root) {
  'use strict';

  var workers = [];
  var broken = false;
  var sequence = 0;
  var jobs = new Map();
  var next = 0;

  /* C7 — more than one worker, because a batch is more than one file. Two is the useful
   * number: a third does not make a laptop's tab faster, and each worker costs a copy of
   * the engine in memory. `navigator.hardwareConcurrency` decides when it is honest to. */
  function poolSize() {
    var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 1;
    return Math.max(1, Math.min(2, cores - 1 || 1));
  }

  function spawnOne() {
    if (typeof Worker !== 'function') return null;
    var worker;
    try {
      worker = new Worker('worker.js');
    } catch (_) {
      return null;
    }
    worker.onmessage = function (event) {
      var message = event.data || {};
      var job = jobs.get(message.id);
      if (!job) return;
      if (message.type === 'progress') {
        if (job.onProgress) job.onProgress({ done: message.done, total: message.total, label: message.label });
        return;
      }
      jobs.delete(message.id);
      if (message.type === 'result') {
        job.resolve(message.entries ? message.entries.map(function (entry) {
          return { name: entry.name, data: new Uint8Array(entry.bytes) };
        }) : new Uint8Array(message.bytes));
      } else if (message.type === 'cancelled') {
        job.reject(new Error('cancelled'));
      } else {
        job.reject(new Error(message.message || 'the worker failed'));
      }
    };
    worker.onerror = function (event) {
      // A worker that dies takes its jobs with it; fail everything waiting rather than hang.
      jobs.forEach(function (job) { if (job.worker === worker) job.reject(new Error(event.message || 'the worker crashed')); });
      workers = workers.filter(function (candidate) { return candidate !== worker; });
    };
    return worker;
  }

  function spawn() {
    if (broken) return null;
    if (workers.length) return workers[0];
    var first = spawnOne();
    if (!first) {
      broken = true;
      return null;
    }
    workers.push(first);
    var wanted = poolSize();
    while (workers.length < wanted) {
      var extra = spawnOne();
      if (!extra) break;
      workers.push(extra);
    }
    return workers[0];
  }

  function available() {
    return spawn() !== null;
  }

  function pickWorker() {
    // Round-robin: each worker handles its messages in order, so the jobs on one worker
    // stay serial and the progress reporting stays honest.
    var worker = workers[next % workers.length];
    next++;
    return worker;
  }

  function transfersFor(op, payload) {
    if (op === 'zip') return payload.entries.map(function (entry) { return entry.bytes.buffer; });
    return payload.bytes ? [payload.bytes.buffer] : [];
  }

  /* submit('zip', {entries, level, smart}, {onProgress}) → { id, promise, cancel } */
  function submit(op, payload, handlers) {
    handlers = handlers || {};
    var w = spawn();
    if (!w) return null;
    var id = ++sequence;
    var worker = pickWorker();
    var promise = new Promise(function (resolve, reject) {
      jobs.set(id, { resolve: resolve, reject: reject, onProgress: handlers.onProgress, worker: worker });
      try {
        worker.postMessage(Object.assign({ id: id, op: op }, payload), transfersFor(op, payload));
      } catch (error) {
        jobs.delete(id);
        reject(error);
      }
    });
    return {
      id: id,
      promise: promise,
      cancel: function () {
        var job = jobs.get(id);
        if (!job) return;
        jobs.delete(id);
        job.reject(new Error('cancelled'));
        try { job.worker.postMessage({ id: id, op: 'cancel' }); } catch (_) { /* the job is already gone */ }
      }
    };
  }

  root.Engine = {
    available: available,
    submit: submit,
    describe: function () {
      if (!available()) return 'main thread only (no worker on this origin)';
      var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 1;
      return workers.length + ' worker' + (workers.length === 1 ? '' : 's') + ' · ' + cores +
        ' core' + (cores === 1 ? '' : 's') + ' reported';
    }
  };
})(typeof self !== 'undefined' ? self : this);
