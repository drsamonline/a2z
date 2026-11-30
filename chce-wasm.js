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

  /* Fetch the glue and instantiate it. Resolves to the Emscripten module.
   *
   * The glue is an **ES module** — it uses `import.meta` — so it is loaded with a dynamic
   * import, not a <script> tag. Injecting it as a classic script fails with "Cannot use
   * 'import.meta' outside a module", which is exactly what the first attempt did. */
  function load() {
    if (loaded) return Promise.resolve(loaded);
    if (modulePromise) return modulePromise;

    var base = typeof document !== 'undefined' ? document.baseURI : 'file:///';
    var url = new URL('vendor/ziptastic.js', base).href;

    modulePromise = Promise.resolve()
      .then(function () {
        if (available()) return { default: root.createZiptastic };
        return import(/* webpackIgnore: true */ url);
      })
      .then(function (mod) {
        var factory = mod && (mod.default || mod.createZiptastic);
        if (typeof factory !== 'function') {
          throw new Error('vendor/ziptastic.js did not export a factory.');
        }
        return factory();
      })
      .then(function (module) {
        loaded = module;
        return module;
      })
      .catch(function (error) {
        modulePromise = null;
        throw new Error('No decoder module: ' + (error && error.message ? error.message : 'vendor/ziptastic.js could not be loaded') +
          '. On a file:// page the module cannot be imported — serve the folder over http, or decode with ziptastic d.');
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
