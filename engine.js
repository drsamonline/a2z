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

  var worker = null;
  var broken = false;
  var sequence = 0;
  var jobs = new Map();
  var chain = Promise.resolve();

  function spawn() {
    if (worker || broken) return worker;
    if (typeof Worker !== 'function') {
      broken = true;
      return null;
    }
    try {
      worker = new Worker('worker.js');
    } catch (_) {
      broken = true;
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
      // A worker that dies takes its job with it; fail everything waiting rather than hang.
      broken = true;
      jobs.forEach(function (job) { job.reject(new Error(event.message || 'the worker crashed')); });
      jobs.clear();
      worker = null;
    };
    return worker;
  }

  function available() {
    return spawn() !== null;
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
    var promise = new Promise(function (resolve, reject) {
      jobs.set(id, { resolve: resolve, reject: reject, onProgress: handlers.onProgress });
      // Jobs run in submission order: the worker handles one message at a time anyway,
      // and serialising here keeps the progress reporting honest.
      chain = chain.then(function () {
        return new Promise(function (settle) {
          var job = jobs.get(id);
          if (!job) return settle();
          var originalResolve = job.resolve;
          var originalReject = job.reject;
          job.resolve = function (value) { originalResolve(value); settle(); };
          job.reject = function (error) { originalReject(error); settle(); };
          try {
            w.postMessage(Object.assign({ id: id, op: op }, payload), transfersFor(op, payload));
          } catch (error) {
            originalReject(error);
            settle();
          }
        });
      });
    });
    return {
      id: id,
      promise: promise,
      cancel: function () {
        var job = jobs.get(id);
        if (!job) return;
        jobs.delete(id);
        job.reject(new Error('cancelled'));
        try { w.postMessage({ id: id, op: 'cancel' }); } catch (_) { /* the job is already gone */ }
      }
    };
  }

  root.Engine = {
    available: available,
    submit: submit,
    describe: function () {
      if (!available()) return 'main thread only (no worker on this origin)';
      var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 1;
      return 'worker thread · ' + cores + ' core' + (cores === 1 ? '' : 's') + ' reported';
    }
  };
})(typeof self !== 'undefined' ? self : this);
