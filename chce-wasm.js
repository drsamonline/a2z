/* chce-wasm.js — the optional decoder.
 *
 * ziptastic v1.5.0 exposes a C ABI over the engine (src/wasm_api.cpp), built with
 * Emscripten MODULARIZE. This file is the only place a2z touches it.
 *
 * The module is fetched **only when someone asks to decode**, the same class as pdf-lib.
 * Until then nothing is requested, so the "makes no network request" property holds, and
 * `available()` answers without touching the network at all.
 *
 * The boundary still holds: a2z calls `zt_decompress` and nothing else. `zt_compress`
 * exists in the module because it is the engine's ABI, not because this app writes a `.dr`.
 */

(function (root, factory) {
  var globalObject = typeof self !== 'undefined' ? self : this;
  if (typeof module === 'object' && module.exports) module.exports = factory(globalObject);
  else globalObject.ChceWasm = factory(globalObject);
})(typeof self !== 'undefined' ? self : this, function (root) {
  var modulePromise = null;
  var loaded = null;

  /* Present already? A page that ships the glue sets window.createZiptastic; asking that
   * costs no request. Absent is the documented state today. */
  function available() {
    return typeof root.createZiptastic === 'function';
  }

  /* Fetch the glue and instantiate it. Resolves to the Emscripten module. */
  function load() {
    if (loaded) return Promise.resolve(loaded);
    if (modulePromise) return modulePromise;

    modulePromise = new Promise(function (resolve, reject) {
      var finish = function (factory) {
        Promise.resolve(factory()).then(function (module) {
          loaded = module;
          resolve(module);
        }).catch(reject);
      };
      if (available()) return finish(root.createZiptastic);
      if (typeof document === 'undefined') {
        return reject(new Error('No decoder module: vendor/ziptastic.js is not present (see docs/WASM.md).'));
      }
      var script = document.createElement('script');
      script.src = 'vendor/ziptastic.js';
      script.async = true;
      script.onload = function () {
        if (typeof root.createZiptastic !== 'function') {
          modulePromise = null;
          reject(new Error('vendor/ziptastic.js loaded but did not export a factory.'));
          return;
        }
        finish(root.createZiptastic);
      };
      script.onerror = function () {
        modulePromise = null;
        reject(new Error('No decoder module: vendor/ziptastic.js could not be loaded (see docs/WASM.md).'));
      };
      document.head.appendChild(script);
    });
    return modulePromise;
  }

  /* Copy the input into the module's heap, run one call, copy the result back out. */
  function call(module, exportName, bytes, extra) {
    var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var pointer = module._malloc(Math.max(input.length, 1));
    if (!pointer) throw new Error('The decoder module could not allocate ' + input.length + ' bytes.');
    try {
      module.HEAPU8.set(input, pointer);
      var args = [pointer, input.length].concat(extra || []);
      var code = module['_' + exportName].apply(null, args);
      if (code !== 0) {
        throw new Error('The engine refused this stream (error code ' + code + ').');
      }
      var outPointer = module._zt_out_ptr();
      var outLength = module._zt_out_len();
      // The result buffer is reused by the next call, so it is copied before returning.
      var result = new Uint8Array(module.HEAPU8.subarray(outPointer, outPointer + outLength)).slice();
      module._zt_out_release();
      return result;
    } finally {
      module._free(pointer);
    }
  }

  function isStream(bytes) {
    return load().then(function (module) {
      var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      var pointer = module._malloc(Math.max(input.length, 1));
      try {
        module.HEAPU8.set(input, pointer);
        return module._zt_is_stream(pointer, input.length) === 1;
      } finally {
        module._free(pointer);
      }
    });
  }

  /* Decode a whole .dr stream. Every per-block SHA-256 and the manifest digest are checked
   * by the engine itself, which is the one thing the reader alone cannot prove. */
  function decode(bytes) {
    return load().then(function (module) {
      return call(module, 'zt_decompress', bytes);
    });
  }

  return { available: available, load: load, isStream: isStream, decode: decode };
});
