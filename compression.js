/* compression.js — the compression engine a2z runs on.
 *
 * Three layers, chosen per job:
 *
 *   1. The platform's Compression Streams API (gzip, deflate, deflate-raw). Native code,
 *      no bytes of JavaScript to parse, and it is what export-kit already uses — so the
 *      output matches every other app in the fleet.
 *   2. fflate, vendored. Needed for anything Compression Streams cannot express: a ZIP
 *      archive with per-entry compression levels, and reading a ZIP back out again.
 *   3. Store (method 0) as the floor. A file that is already compressed — a JPEG, an
 *      .xz, a .docx — is stored, not deflated twice for nothing. That single rule is
 *      most of the difference between a ZIP that saves 40% and one that saves 0.4%.
 *
 * ziptastic's CHCE engine is not here: it is a native binary, it has no WebAssembly
 * build, and its codecs (rANS, libbsc, PPMd, LZMA2, context mixing) are not available in
 * a browser. dr-inspect.js reads the format it writes; see docs/ZIPTASTIC.md for why the
 * encoder cannot run in this app.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Compression = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEVELS = {
    fast: { level: 1, label: 'Fast' },
    balanced: { level: 6, label: 'Balanced' },
    maximum: { level: 9, label: 'Maximum' }
  };

  // Formats whose contents are already entropy-coded. Deflating them again costs time and
  // typically returns the input plus a few bytes; storing them keeps the archive honest.
  var PRECOMPRESSED = {
    zip: 1, gz: 1, tgz: 1, bz2: 1, xz: 1, zst: 1, br: 1, lz: 1, lzma: 1, lz4: 1, '7z': 1, rar: 1,
    jpg: 1, jpeg: 1, jpe: 1, jfif: 1, png: 1, apng: 1, webp: 1, avif: 1, heic: 1, heif: 1,
    jxl: 1, gif: 1, mp3: 1, mp4: 1, m4a: 1, m4v: 1, aac: 1, ogg: 1, oga: 1, opus: 1, webm: 1,
    flac: 1, wma: 1, mkv: 1, avi: 1, mov: 1, wmv: 1, dr: 1, jar: 1, war: 1, apk: 1, aab: 1,
    docx: 1, xlsx: 1, pptx: 1, odt: 1, ods: 1, odp: 1, epub: 1,
    woff2: 1, woff: 1, otf: 0, ttf: 0,
    pdf: 0 // PDF is only sometimes
  };

  /* C3 — the list above is a guess about content, and a guess can be checked cheaply.
   * For an entry on the list below TRIAL_LIMIT, both outcomes are computed and the smaller
   * is kept, so "already compressed" stops being an assumption. Above the limit the guess
   * stands, because deflating 200 MB twice to save a percent is not a trade a tab can make.
   * `scripts/measure-store-rule.js` reports what this actually decides on real files. */
  var TRIAL_LIMIT = 4 * 1024 * 1024;

  /* A6 — the ceiling the ZIP format itself imposes without Zip64, and the vendored writer
   * does not implement Zip64 (the string does not occur in fflate 0.8.2 at all). Past these
   * numbers fflate does not fail: it writes an archive whose entry count has wrapped, so
   * 65,536 files come back as "the archive is empty" and 70,000 come back as 4,464. A
   * corrupt archive that reports success is worse than a refusal, so the refusal is here. */
  var MAX_ENTRIES = 65535;
  var MAX_ARCHIVE_BYTES = 4294967295; // 4 GiB - 1, the largest a 32-bit ZIP record can describe

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    if (typeof input === 'string') return fflate_().strToU8(input);
    if (Array.isArray(input)) return Uint8Array.from(input);
    throw new TypeError('Expected bytes, a string or an ArrayBuffer.');
  }

  function fflate_() {
    if (typeof fflate !== 'undefined' && fflate && fflate.zipSync) return fflate;
    if (typeof require === 'function') {
      try { return require('./vendor/fflate.min.js'); } catch (_) { /* browser without the script tag */ }
    }
    return null;
  }

  function hasStreams() {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  }

  function extOf(name) {
    var clean = String(name).split(/[?#]/)[0];
    var dot = clean.lastIndexOf('.');
    return dot > -1 ? clean.slice(dot + 1).toLowerCase() : '';
  }

  function isPrecompressed(name) {
    return !!PRECOMPRESSED[extOf(name)];
  }

  /* What zip() will do with one entry: 0 (store) or the requested level. Exported so the
   * measurement script reports the decision the code makes, not a second opinion about it. */
  function storeDecision(name, bytes, level) {
    var f = fflate_();
    if (!isPrecompressed(name)) return level;
    if (!f || bytes.length > TRIAL_LIMIT) return 0;
    try {
      var deflated = f.deflateSync(bytes, { level: level });
      // The 20-byte margin is roughly the extra header a deflated entry costs; below it,
      // storing is the better answer even when deflate is nominally smaller.
      return deflated.length + 20 < bytes.length ? level : 0;
    } catch (_) {
      return 0;
    }
  }

  function levelOf(choice) {
    if (typeof choice === 'number') return Math.max(0, Math.min(9, choice | 0));
    var entry = LEVELS[choice];
    return entry ? entry.level : LEVELS.balanced.level;
  }

  // ---- Compression Streams path -------------------------------------------------
  function transform(bytes, format, kind) {
    if (!hasStreams()) return Promise.reject(new Error('This browser has no Compression Streams support.'));
    var Ctor = kind === 'compress' ? CompressionStream : DecompressionStream;
    var stream;
    try {
      stream = new Ctor(format);
    } catch (_) {
      return Promise.reject(new Error('This browser does not support the ' + format + ' format.'));
    }
    var writer = stream.writable.getWriter();
    var reader = stream.readable.getReader();
    var chunks = [];
    var total = 0;
    var pumped = (function pump() {
      return reader.read().then(function (result) {
        if (result.done) return undefined;
        chunks.push(result.value);
        total += result.value.length;
        return pump();
      });
    })();
    writer.write(bytes).then(function () { return writer.close(); }).catch(function () { /* surfaced by the read side */ });
    return pumped.then(function () {
      var out = new Uint8Array(total);
      var at = 0;
      chunks.forEach(function (chunk) { out.set(chunk, at); at += chunk.length; });
      return out;
    });
  }

  /* C8 — a gzip member can carry the original file name and modification time in its
   * header. Some tools display them; without them a `.gz` is anonymous. */
  function gzipOptions(level, opts) {
    var options = { level: level };
    if (opts && opts.name) options.filename = String(opts.name).slice(0, 255);
    if (opts && opts.mtime instanceof Date) options.mtime = opts.mtime;
    return options;
  }

  function gzip(bytes, opts) {
    bytes = toBytes(bytes);
    var f = fflate_();
    var level = opts && opts.level !== undefined ? levelOf(opts.level) : null;
    // A level is only meaningful to fflate; Compression Streams takes no level. So an
    // explicit level routes through fflate, and the default uses the native path.
    if (level !== null && f) return Promise.resolve(f.gzipSync(bytes, gzipOptions(level, opts)));
    if (hasStreams()) return transform(bytes, 'gzip', 'compress').catch(function () {
      if (!f) throw new Error('Compression is unavailable in this browser.');
      return f.gzipSync(bytes, gzipOptions(level === null ? 6 : level, opts));
    });
    if (!f) return Promise.reject(new Error('Compression is unavailable in this browser.'));
    return Promise.resolve(f.gzipSync(bytes, gzipOptions(level === null ? 6 : level, opts)));
  }

  function deflate(bytes, opts) {
    bytes = toBytes(bytes);
    var f = fflate_();
    var level = opts && opts.level !== undefined ? levelOf(opts.level) : null;
    if (level !== null && f) return Promise.resolve(f.zlibSync(bytes, { level: level }));
    if (hasStreams()) return transform(bytes, 'deflate', 'compress').catch(function () {
      if (!f) throw new Error('Compression is unavailable in this browser.');
      return f.zlibSync(bytes, { level: 6 });
    });
    if (!f) return Promise.reject(new Error('Compression is unavailable in this browser.'));
    return Promise.resolve(f.zlibSync(bytes, { level: 6 }));
  }

  function gunzip(bytes) {
    bytes = toBytes(bytes);
    var f = fflate_();
    if (hasStreams()) return transform(bytes, 'gzip', 'decompress').catch(function (error) {
      if (!f) throw error;
      return f.gunzipSync(bytes);
    });
    if (!f) return Promise.reject(new Error('Decompression is unavailable in this browser.'));
    return Promise.resolve(f.gunzipSync(bytes));
  }

  function inflate(bytes) {
    bytes = toBytes(bytes);
    var f = fflate_();
    if (hasStreams()) return transform(bytes, 'deflate', 'decompress').catch(function (error) {
      if (!f) throw error;
      return f.unzlibSync(bytes);
    });
    if (!f) return Promise.reject(new Error('Decompression is unavailable in this browser.'));
    return Promise.resolve(f.unzlibSync(bytes));
  }

  /* Build a ZIP. `files` is [{name, data, date?}]; `opts.level` is fast|balanced|maximum
   * (or 0-9), `opts.smart` stores entries that are already compressed instead of
   * deflating them twice. */
  function zip(files, opts) {
    opts = opts || {};
    var f = fflate_();
    if (files.length > MAX_ENTRIES) {
      return Promise.reject(new Error('A ZIP without Zip64 cannot hold more than ' + MAX_ENTRIES.toLocaleString('en-IN') +
        ' entries, and this writer does not implement Zip64. This batch has ' + files.length.toLocaleString('en-IN') +
        ' — split it into smaller archives.'));
    }
    var totalBytes = 0;
    for (var t = 0; t < files.length; t++) {
      var raw = files[t] && files[t].data;
      totalBytes += raw && raw.length ? raw.length : (raw && raw.byteLength ? raw.byteLength : 0);
    }
    if (totalBytes > MAX_ARCHIVE_BYTES) {
      return Promise.reject(new Error('A ZIP without Zip64 cannot describe an archive over 4 GB, and this writer does not implement Zip64. This batch is ' +
        human(totalBytes) + ' — split it into smaller archives.'));
    }
    var level = levelOf(opts.level);
    var smart = opts.smart !== false;
    var entries = {};
    var stored = [];
    files.forEach(function (file) {
      var name = String(file.name).replace(/^\/+/, '');
      if (!name) return;
      var data = toBytes(file.data);
      // An explicit store list wins: some formats require an entry to be uncompressed.
      var forcedStore = (opts.store || []).indexOf(name) !== -1;
      var entryLevel = forcedStore ? 0 : (smart ? storeDecision(name, data, level) : level);
      if (entryLevel === 0) stored.push(name);
      var meta = { level: entryLevel };
      if (file.date) meta.mtime = file.date instanceof Date ? file.date : new Date(file.date);
      // A duplicate name would silently overwrite in the archive, so it is suffixed.
      var unique = name;
      var n = 2;
      while (entries[unique]) {
        var dot = name.lastIndexOf('.');
        unique = dot > 0 ? name.slice(0, dot) + ' (' + n++ + ')' + name.slice(dot) : name + ' (' + n++ + ')';
      }
      entries[unique] = [data, meta];
    });
    if (!f) return Promise.reject(new Error('ZIP support is unavailable: fflate did not load.'));
    return Promise.resolve(f.zipSync(entries, { level: level })).then(function (bytes) {
      bytes.storedNames = stored;
      return bytes;
    });
  }

  function unzip(bytes) {
    var f = fflate_();
    if (!f) return Promise.reject(new Error('ZIP support is unavailable: fflate did not load.'));
    return new Promise(function (resolve, reject) {
      f.unzip(toBytes(bytes), function (error, files) {
        if (error) return reject(new Error('This is not a readable ZIP archive: ' + error.message));
        var out = [];
        Object.keys(files).forEach(function (name) {
          if (name.slice(-1) === '/') return; // directory entry
          out.push({ name: name, data: files[name] });
        });
        if (!out.length) return reject(new Error('The archive is empty.'));
        resolve(out);
      });
    });
  }

  /* Rewrite a ZIP-based container (docx, xlsx, epub, apk…) at a higher level. Entries
   * that are already compressed inside — the images in a docx, say — are left stored. */
  /* A package with a `mimetype` entry is an OCF/ODF container — EPUB, ODT, ODS, ODP. Both
   * specs require that entry to be the *first* in the archive and *stored*, not deflated.
   * Rezipping everything at level 9 breaks both rules and produces a file that readers
   * reject, so the entry is moved to the front and kept uncompressed. */
  function repack(container, opts) {
    var settings = opts || { level: 'maximum' };
    return unzip(container).then(function (entries) {
      var mimetype = null;
      var rest = [];
      entries.forEach(function (entry) {
        if (entry.name === 'mimetype' && !mimetype) mimetype = entry;
        else rest.push(entry);
      });
      if (!mimetype) return zip(entries, settings);
      var ordered = [mimetype].concat(rest);
      return zip(ordered, {
        level: settings.level,
        smart: settings.smart,
        store: ['mimetype']
      });
    });
  }

  /* A5 — an entry name comes from an archive someone else built, so it is untrusted.
   * Strips the drive prefix, every `..` segment, control characters and a leading slash,
   * so the name cannot escape the folder the files are saved into. */
  function safeEntryName(name) {
    var clean = String(name == null ? '' : name)
      .replace(/\\/g, '/')                 // Windows separators
      .replace(/^[a-zA-Z]:/, '')            // drive prefix
      .replace(/[\u0000-\u001f\u007f]/g, '') // control characters
      .replace(/^\/+/, '');                 // leading slashes
    var parts = [];
    clean.split('/').forEach(function (part) {
      if (!part || part === '.') return;
      if (part === '..') return;            // a traversal segment is dropped, not resolved
      parts.push(part);
    });
    return parts.join('/');
  }

  function ratio(original, compressed) {
    return original ? compressed / original : 0;
  }

  function human(n) {
    if (!n) return '0 B';
    var units = ['B', 'KB', 'MB', 'GB', 'TB'];
    var i = Math.min(Math.floor(Math.log(Math.abs(n)) / Math.log(1024)), units.length - 1);
    return (n / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + units[i];
  }

  function saving(original, compressed) {
    if (!original) return 0;
    return 1 - compressed / original;
  }

  function describe() {
    var parts = [];
    if (hasStreams()) parts.push('native Compression Streams');
    if (fflate_()) parts.push('fflate ' + (fflate_().__version || '0.8'));
    return parts.length ? parts.join(' + ') : 'no compressor available';
  }

  return {
    LEVELS: LEVELS,
    available: function () { return hasStreams() || !!fflate_(); },
    describe: describe,
    hasStreams: hasStreams,
    gzip: gzip,
    gunzip: gunzip,
    deflate: deflate,
    inflate: inflate,
    zip: zip,
    unzip: unzip,
    repack: repack,
    MAX_ENTRIES: MAX_ENTRIES,
    MAX_ARCHIVE_BYTES: MAX_ARCHIVE_BYTES,
    storeDecision: storeDecision,
    safeEntryName: safeEntryName,
    isPrecompressed: isPrecompressed,
    extOf: extOf,
    levelOf: levelOf,
    ratio: ratio,
    saving: saving,
    human: human
  };
});
