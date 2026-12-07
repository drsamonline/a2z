/* dr-inspect.js — a reader for ziptastic's CHCE bitstream (format v8).
 *
 * ziptastic (https://github.com/drsamonline/ziptastic) is a native C++20 engine: it
 * writes .dr files whose payloads are rANS, BWT, PPMd, LZMA2 and context-mixing
 * streams. None of those decoders exist in a browser, and no WebAssembly build of the
 * engine ships. So this file does the half that can be done exactly in JavaScript:
 * it parses the stream, reads the block table, and checks every structural and
 * integrity field the format defines — without decoding a single payload byte.
 *
 * What it can prove: the file is a CHCE v8 stream, its header is self-consistent, its
 * blocks are reachable, its sizes add up, and its manifest digest matches the block
 * headers. What it cannot prove: that a payload decodes to the right bytes. That needs
 * `ziptastic d`.
 *
 * Layout, from ziptastic's include/chimera/block.hpp and docs/FORMAT_V8.md:
 *
 *   "CHCE" | version u8 | flags u8 | layers u8 | layers2 u8 | layers3 u8
 *          | original_size varint | true_size varint | block_count varint | crc32 u32
 *   per block: mode u8 | usize varint | csize varint | sha256[32] | metadata | payload
 *   trailer:   "ZTIX" | block_count varint | sha256(manifest)[32]
 *            | block_offset u64[block_count] | "ZTOX"
 *
 * The manifest is, per block in order: the mode byte, the two sizes as varints, and the
 * block's own 32-byte digest. Its SHA-256 goes in the trailer.
 *
 * Integers are unsigned LEB128 unless a fixed width is stated. All fixed-width integers
 * are little-endian.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DrInspect = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAGIC = [0x43, 0x48, 0x43, 0x45]; // "CHCE"
  var TRAILER_MAGIC = [0x5a, 0x54, 0x49, 0x58]; // "ZTIX"
  var TRAILER_TAIL = [0x5a, 0x54, 0x4f, 0x58]; // "ZTOX"
  var SUPPORTED_VERSION = 8;

  // Mode:: enum from format.hpp, in order. The index is the on-disk byte.
  var MODE_NAMES = [
    'RAW', 'RANS_CTX', 'HUFF_STATIC', 'HUFF_ADAPT', 'BWT_BSC', 'LZMA2_FALLBACK',
    'BROTLI', 'ZSTD', 'LZ4', 'CM_ZPAQ', 'PPMD', 'LZ_RAW', 'PLUGIN'
  ];

  var MODE_DETAIL = {
    RAW: 'stored, no entropy coding',
    RANS_CTX: 'context-modelled rANS (the primary backend)',
    HUFF_STATIC: 'two-pass Huffman, tree carried in the block header',
    HUFF_ADAPT: 'adaptive Huffman',
    BWT_BSC: 'libbsc Burrows-Wheeler backend',
    LZMA2_FALLBACK: 'xz-compatible LZMA2 — the safety tier',
    BROTLI: 'Brotli',
    ZSTD: 'Zstandard',
    LZ4: 'LZ4',
    CM_ZPAQ: 'libzpaq context mixing (--max-ratio only)',
    PPMD: 'PPMd',
    LZ_RAW: 'transitional LZ token stream, no entropy coding',
    PLUGIN: 'a backend loaded from a plugin; the plugin must be present to decode'
  };

  // flags bits — all eight are allocated in the current engine (format.hpp, Flags).
  // docs/FORMAT.md v1 called bits 3-7 reserved; the header is the source of truth and
  // the engine now sets bit 4 on every --parallel stream, so a reader that treats those
  // bits as reserved reports a perfectly good archive as broken.
  var FLAG_NAMES = [
    ['coarse index', 'the coarse (SREP-style) index was consulted while parsing'],
    ['max ratio', '--max-ratio was in effect: context mixing was allowed'],
    ['precompression', 'Layer 0 semantic precompression fired on at least one block'],
    ['x86 BCJ', 'the BCJ transform was applied to the stream'],
    ['parallel', 'every block is self-contained, so blocks may be decoded in parallel'],
    ['dedup', 'a coarse dedup stage ran before block splitting'],
    ['JPEG', 'a JPEG was recompressed with brunsli before block splitting'],
    ['GIF', 'a GIF was recompressed from LZW to palette indices']
  ];
  var FLAG_MASK = 0xff;

  // Layer 0 transforms, in bit order per byte. Names from LayerFlags / LayerFlags2 /
  // LayerFlags3. `layers` is the size AFTER these ran; `true_size` is what the caller
  // handed in.
  var LAYER_BITS = [
    [
      ['CSV/TSV numeric columns', 'integer columns coded as delta + varint'],
      ['nested numeric', 'numeric coding applied inside a container'],
      ['XML numeric', 'numeric coding inside spreadsheet/sheet XML'],
      ['nested XML', 'XML inflation applied inside a container'],
      ['base64', 'base64 payloads decoded one level'],
      ['gzip inflation', 'gzip members inflated and re-compressed'],
      ['preflate nested', 'Preflate reverse applied inside a container'],
      ['WAV PCM', 'WAV PCM samples coded as integers']
    ],
    [
      ['SQLite pages', 'SQLite page structure modelled'],
      ['nested base64', 'base64 one level down inside an archive'],
      ['nested JPEG', 'JPEG entropy coding reversed inside an archive'],
      ['nested GIF', 'GIF LZW reversed inside an archive'],
      ['PNG', 'PNG filtered and deflated payload reversed'],
      ['CD sector ECC', 'Reed-Solomon parity regenerated from data'],
      ['BMP', 'BMP rows transformed'],
      ['nested PNG', 'PNG reversal inside an archive']
    ],
    [
      ['nested BMP', 'BMP transform inside an archive'],
      ['xz stream', 'an .xz stream rebuilt from its own block header'],
      ['Brotli stream', 'Brotli payload reversed'],
      ['Zstandard stream', 'Zstandard payload reversed'],
      ['LZ4 stream', 'LZ4 payload reversed'],
      ['reserved', 'unallocated'],
      ['reserved', 'unallocated'],
      ['reserved', 'unallocated']
    ]
  ];

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    if (Array.isArray(input)) return Uint8Array.from(input);
    throw new TypeError('Expected bytes.');
  }

  // Unsigned LEB128, at most 10 bytes, and no encoding wider than 64 bits.
  function readVarint(bytes, pos) {
    var value = 0;
    var shift = 0;
    var start = pos;
    while (true) {
      if (pos >= bytes.length) throw new Error('truncated varint at byte ' + start);
      if (pos - start >= 10) throw new Error('varint longer than 10 bytes at byte ' + start);
      var b = bytes[pos++];
      // 2^53 is the safe integer ceiling in JavaScript; anything above it cannot be
      // represented exactly, so a stream that needs it is reported rather than guessed at.
      value += (b & 0x7f) * Math.pow(2, shift);
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    if (value > Number.MAX_SAFE_INTEGER) throw new Error('varint exceeds 2^53 at byte ' + start);
    return { value: value, next: pos, length: pos - start };
  }

  // Bytes a varint occupies for a given value — needed to locate the trailer from the
  // end of the stream, because its start depends on its own count field's width.
  function varintLength(value) {
    var n = 1;
    var v = value;
    while (v >= 0x80) { n++; v = Math.floor(v / 128); }
    return n;
  }

  function u32(bytes, pos) {
    if (pos + 4 > bytes.length) throw new Error('truncated u32 at byte ' + pos);
    return (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0;
  }

  function u64(bytes, pos) {
    if (pos + 8 > bytes.length) throw new Error('truncated u64 at byte ' + pos);
    var lo = u32(bytes, pos);
    var hi = u32(bytes, pos + 4);
    var value = hi * 4294967296 + lo;
    if (value > Number.MAX_SAFE_INTEGER) throw new Error('u64 exceeds 2^53 at byte ' + pos);
    return value;
  }

  function hex(bytes, from, length) {
    var out = '';
    for (var i = 0; i < length; i++) out += ('0' + bytes[from + i].toString(16)).slice(-2);
    return out;
  }

  function matches(bytes, pos, magic) {
    if (pos + magic.length > bytes.length) return false;
    for (var i = 0; i < magic.length; i++) if (bytes[pos + i] !== magic[i]) return false;
    return true;
  }

  function flagsOf(byte) {
    var out = [];
    for (var bit = 0; bit < 8; bit++) {
      if (!(byte & (1 << bit))) continue;
      var known = FLAG_NAMES[bit];
      out.push(known ? { bit: bit, name: known[0], detail: known[1] } : { bit: bit, name: 'reserved bit ' + bit, detail: 'must be zero; this stream sets it' });
    }
    return out;
  }

  function layersOf(byte, index) {
    var out = [];
    for (var bit = 0; bit < 8; bit++) {
      if (!(byte & (1 << bit))) continue;
      var entry = LAYER_BITS[index][bit];
      out.push({ bit: bit, name: entry[0], detail: entry[1], reserved: entry[0] === 'reserved' });
    }
    return out;
  }

  // A CHCE stream may sit behind a self-extracting stub. The offset table counts from
  // the 'C' of "CHCE", so everything below is relative to `streamStart`.
  function findStreamStart(bytes) {
    if (matches(bytes, 0, MAGIC)) return 0;
    var limit = Math.min(bytes.length - 4, 4 * 1024 * 1024);
    for (var i = 1; i <= limit; i++) if (matches(bytes, i, MAGIC)) return i;
    return -1;
  }

  function parseBlockHeader(bytes, offset, limit) {
    if (offset + 1 > limit) throw new Error('block header at byte ' + offset + ' runs past the trailer');
    var pos = offset;
    var mode = bytes[pos++];
    if (mode >= MODE_NAMES.length) throw new Error('unknown block mode 0x' + mode.toString(16) + ' at byte ' + offset);
    var usize = readVarint(bytes, pos); pos = usize.next;
    var csize = readVarint(bytes, pos); pos = csize.next;
    if (pos + 32 > limit) throw new Error('block digest at byte ' + pos + ' runs past the trailer');
    var digest = hex(bytes, pos, 32);
    pos += 32;
    return {
      offset: offset,
      mode: mode,
      modeName: MODE_NAMES[mode],
      modeDetail: MODE_DETAIL[MODE_NAMES[mode]] || '',
      uncompressedSize: usize.value,
      compressedSize: csize.value,
      sha256: digest,
      headerLength: pos - offset
    };
  }

  /* B2 — `ziptastic c --split-size N` writes out.001, out.002, … Each part is a slice of
   * one already-compressed stream, followed by a 16-byte footer:
   *
   *     u32 index | u32 count | u32 total stream length | "ZS01"
   *
   * The footer is what tells a part apart from a truncated download, so it is read rather
   * than guessed at. A part on its own is not a stream, and `cat`ing the files together is
   * wrong — the footers land in the middle. They are reassembled by payload, in index
   * order, and the result must be exactly `total stream length` bytes. */
  var PART_MAGIC = [0x5a, 0x53, 0x30, 0x31]; // "ZS01"
  var PART_FOOTER = 16;

  function readPart(input) {
    var bytes = toBytes(input);
    if (bytes.length <= PART_FOOTER) return null;
    var footerAt = bytes.length - PART_FOOTER;
    if (!matches(bytes, footerAt + 12, PART_MAGIC)) return null;
    return {
      index: u32(bytes, footerAt),
      count: u32(bytes, footerAt + 4),
      totalSize: u32(bytes, footerAt + 8),
      payload: bytes.subarray(0, footerAt),
      byteLength: bytes.length
    };
  }

  /* Reassemble a set. Returns the stream bytes, or a reason it cannot be done — a missing
   * part, a duplicate, or a total that does not add up. */
  function reassemble(inputs) {
    var parts = [];
    for (var i = 0; i < inputs.length; i++) {
      var part = readPart(inputs[i]);
      if (part) parts.push(part);
    }
    if (!parts.length) return { ok: false, reason: 'none of these files carries a ZS01 part footer' };

    var count = parts[0].count;
    var mismatched = parts.filter(function (part) { return part.count !== count; });
    if (mismatched.length) {
      return { ok: false, reason: 'the parts disagree about how many there are: ' +
        parts.map(function (part) { return part.index + '/' + part.count; }).join(', ') };
    }

    parts.sort(function (a, b) { return a.index - b.index; });
    var seen = {};
    for (var j = 0; j < parts.length; j++) {
      if (seen[parts[j].index]) return { ok: false, reason: 'part ' + (parts[j].index + 1) + ' appears twice' };
      seen[parts[j].index] = true;
    }
    var missing = [];
    for (var k = 0; k < count; k++) if (!seen[k]) missing.push(k + 1);
    if (missing.length) {
      return {
        ok: false,
        count: count,
        present: parts.length,
        missing: missing,
        reason: 'part ' + (missing[0]) + ' of ' + count + ' is missing' +
          (missing.length > 1 ? ' (and ' + (missing.length - 1) + ' more)' : '') +
          ' — a split archive needs every part.'
      };
    }

    var total = parts.reduce(function (sum, part) { return sum + part.payload.length; }, 0);
    var expected = parts[0].totalSize;
    if (total !== expected) {
      return { ok: false, reason: 'the payloads add up to ' + total + ' bytes but the footer says ' + expected };
    }
    var joined = new Uint8Array(total);
    var at = 0;
    parts.forEach(function (part) {
      joined.set(part.payload, at);
      at += part.payload.length;
    });
    return { ok: true, bytes: joined, count: count, parts: parts };
  }

  /* Parse a .dr file. Returns a report; never throws for a malformed stream — the
   * failure lands in `error` so the UI can print it. */
  function parse(input) {
    var bytes = toBytes(input);
    var report = {
      ok: false,
      error: null,
      byteLength: bytes.length,
      streamStart: 0,
      streamBytes: bytes.length,
      stubBytes: 0,
      header: null,
      blocks: [],
      trailer: null,
      checks: []
    };

    function check(name, ok, detail) {
      report.checks.push({ name: name, ok: !!ok, detail: detail || '' });
      return ok;
    }

    if (!bytes.length) { report.error = 'The file is empty.'; return report; }

    var start = findStreamStart(bytes);
    if (start < 0) {
      report.error = 'Not a CHCE stream: the magic "CHCE" does not appear in the file. ' +
        'ziptastic detects its format by that magic, not by the .dr extension — this file is something else.';
      return report;
    }
    report.streamStart = start;
    report.stubBytes = start;
    report.streamBytes = bytes.length - start;

    var pos = start + 4;
    try {
      if (pos >= bytes.length) throw new Error('truncated after the magic');
      var version = bytes[pos++];
      var flags = bytes[pos++];
      var layers = bytes[pos++];
      var layers2 = bytes[pos++];
      var layers3 = bytes[pos++];
      var original = readVarint(bytes, pos); pos = original.next;
      var trueSize = readVarint(bytes, pos); pos = trueSize.next;
      var blockCount = readVarint(bytes, pos); pos = blockCount.next;
      var crc = u32(bytes, pos); pos += 4;
      var headerLength = pos - start;

      report.header = {
        version: version,
        flags: flags,
        flagList: flagsOf(flags),
        layers: [layers, layers2, layers3],
        layerList: layersOf(layers, 0).concat(layersOf(layers2, 1), layersOf(layers3, 2)),
        originalSize: original.value,
        trueSize: trueSize.value,
        blockCount: blockCount.value,
        crc32: crc,
        crc32Hex: ('0000000' + crc.toString(16)).slice(-8),
        // kFlagParallel: blocks are self-contained. Absent means a block may reference
        // data in an earlier one, which is why a single block cannot be decoded alone.
        blockAccess: (flags & 0x10) ? 'independent' : 'archive',
        blockAccessText: (flags & 0x10) ?
          'each block decodes on its own (--parallel)' :
          'archive mode: a block may reference an earlier one',
        headerLength: headerLength
      };

      check('magic', true, '"CHCE" at byte ' + start + (start ? ' (behind a ' + start + '-byte stub)' : ''));

      // B8 — a v7 stream is still refused, but the header is byte-identical to v8 up to the
      // trailer, so the sizes and the CRC-32 can be read rather than guessed. Saying what is
      // certain and stopping is not the same as guessing at what is not.
      if (version !== SUPPORTED_VERSION && version >= 1) {
        report.legacy = {
          version: version,
          originalSize: original.value,
          trueSize: trueSize.value,
          blockCount: blockCount.value,
          crc32Hex: ('0000000' + crc.toString(16)).slice(-8),
          flags: flagsOf(flags)
        };
        report.headerReadable = true;
        report.error = 'This is a CHCE v' + version + ' stream. Its header is readable — ' +
          trueSize.value + ' bytes original, ' + blockCount.value + ' block' +
          (blockCount.value === 1 ? '' : 's') + ', crc32 0x' + report.legacy.crc32Hex + ' — but v' +
          version + ' has no block offset table, so the block table cannot be located without ' +
          'walking the stream. ziptastic refuses v' + version + ' for the same reason. ' +
          'Re-encode it with ziptastic 1.4.5 or later to read it here.';
        return report;
      }
      check('version', version === SUPPORTED_VERSION,
        version === SUPPORTED_VERSION ? 'format v8' :
          'format v' + version + ' — this reader implements v8; v7 and earlier have no block table and are refused by ziptastic too');
      var reservedFlags = flags & ~FLAG_MASK;
      var setFlags = report.header.flagList.map(function (f) { return f.name; });
      check('flags', reservedFlags === 0,
        reservedFlags === 0 ?
          (setFlags.length ? 'all eight bits allocated; set: ' + setFlags.join(', ') : 'none set') :
          'bits outside the flag mask are set: 0x' + reservedFlags.toString(16));
      var reservedLayers = (layers & ~0xff) | (layers2 & ~0xff) | (layers3 & ~0x1f);
      check('layer bits', reservedLayers === 0, reservedLayers === 0 ? 'every set transform bit is allocated' : 'unallocated layer bits set: 0x' + reservedLayers.toString(16));
      check('block count', blockCount.value > 0 && blockCount.value <= original.value,
        blockCount.value + ' block' + (blockCount.value === 1 ? '' : 's') + ' for ' + original.value + ' transformed bytes');
      // Layer 0 is not one-directional: the CSV numeric transform shrinks its input
      // (delta + varint beats the digits), while container inflation expands it. So this
      // is reported as a fact and never as a failure — the engine did what it meant to.
      check('layer 0 effect', true,
        trueSize.value === original.value ?
          'Layer 0 did not change the length' :
          original.value > trueSize.value ?
            'Layer 0 expanded ' + trueSize.value + ' → ' + original.value + ' bytes (' +
              (trueSize.value ? ((original.value / trueSize.value - 1) * 100).toFixed(1) + '% larger' : 'n/a') + ')' :
            'Layer 0 shrank ' + trueSize.value + ' → ' + original.value + ' bytes (' +
              (trueSize.value ? ((1 - original.value / trueSize.value) * 100).toFixed(1) + '% smaller' : 'n/a') + ')');

      // A lone part of a split set is not a stream: say so, with the part's own footer as
      // evidence, rather than failing at the offset arithmetic with a nonsense number.
      var asPart = readPart(bytes);
      if (asPart) {
        report.splitPart = asPart;
        report.error = 'This is part ' + (asPart.index + 1) + ' of ' + asPart.count +
          ' of a split archive (' + asPart.byteLength + ' bytes each, ' + asPart.totalSize +
          ' bytes when joined). A part on its own is not a stream, and joining them with cat ' +
          'is wrong — each part ends with a 16-byte ZS01 footer. Drop all ' + asPart.count +
          ' parts here and they will be reassembled in order.';
        return report;
      }

      // ---- trailer, located from the end without parsing a block -------------------
      if (bytes.length < start + headerLength + 4) throw new Error('truncated: no room for a trailer');
      var tailOk = matches(bytes, bytes.length - 4, TRAILER_TAIL);
      check('trailer tail', tailOk, tailOk ? '"ZTOX" closes the stream' :
        '"ZTOX" is missing — the file is incomplete: a download that stopped early, or the first part of a split archive whose ZS01 footer was stripped');

      var countWidth = varintLength(blockCount.value);
      var trailerStart = bytes.length - 4 - 8 * blockCount.value - 32 - countWidth - 4;
      if (trailerStart < start + headerLength) throw new Error('the trailer would start inside the header: the block count cannot be right');
      var ztixOk = matches(bytes, trailerStart, TRAILER_MAGIC);
      check('trailer marker', ztixOk, ztixOk ? '"ZTIX" at byte ' + trailerStart : '"ZTIX" is not where the block count says it must be');

      var tpos = trailerStart + 4;
      var trailerCount = readVarint(bytes, tpos); tpos = trailerCount.next;
      var manifest = hex(bytes, tpos, 32); tpos += 32;
      var offsets = [];
      for (var i = 0; i < blockCount.value; i++) { offsets.push(u64(bytes, tpos)); tpos += 8; }

      report.trailer = {
        offset: trailerStart,
        blockCount: trailerCount.value,
        manifestSha256: manifest,
        offsets: offsets,
        length: bytes.length - trailerStart
      };

      check('trailer count', trailerCount.value === blockCount.value,
        trailerCount.value === blockCount.value ? 'header and trailer agree: ' + trailerCount.value :
          'header says ' + blockCount.value + ', trailer says ' + trailerCount.value);

      // ---- the table, then the block headers it points at -------------------------
      var previous = -1;
      var monotonic = true;
      var inRange = true;
      for (var j = 0; j < offsets.length; j++) {
        // Entries are counted from the 'C' of "CHCE", not from byte 0 of the file, so a
        // stub in front of the stream leaves them alone. The trailer, however, was located
        // in file coordinates, so it has to be shifted back before it can be compared.
        if (offsets[j] < 5) inRange = false;
        if (offsets[j] >= trailerStart - start) inRange = false;
        if (j > 0 && offsets[j] <= previous) monotonic = false;
        previous = offsets[j];
      }
      check('offset table', monotonic && inRange,
        monotonic && inRange ? offsets.length + ' offset' + (offsets.length === 1 ? '' : 's') + ', strictly increasing and inside the stream' :
          'the offsets are not strictly increasing, or one points outside the stream');

      var sumUsize = 0;
      var sumCsize = 0;
      var overhead = 0;
      var payloadFits = true;
      for (var k = 0; k < offsets.length; k++) {
        var absolute = start + offsets[k];
        var block = parseBlockHeader(bytes, absolute, trailerStart);
        // `offset` is the number the table stores, counted from the stream's first byte;
        // `fileOffset` is where that lands in the file the user handed over.
        block.offset = offsets[k];
        block.fileOffset = absolute;
        block.index = k;
        // A block's body is metadata + payload, and csize counts only the payload. So the
        // header plus the payload must fit before the next block starts.
        var nextAbsolute = k + 1 < offsets.length ? start + offsets[k + 1] : trailerStart;
        var room = nextAbsolute - absolute;
        block.bodyRoom = room;
        block.metadataBytes = room - block.headerLength - block.compressedSize;
        if (block.metadataBytes < 0) payloadFits = false;
        block.ratio = block.uncompressedSize ? block.compressedSize / block.uncompressedSize : 0;
        report.blocks.push(block);
        sumUsize += block.uncompressedSize;
        sumCsize += block.compressedSize;
        overhead += block.headerLength + Math.max(0, block.metadataBytes);
      }
      check('block headers', true, report.blocks.length + ' block header' + (report.blocks.length === 1 ? '' : 's') + ' parsed');
      check('payload bounds', payloadFits, payloadFits ?
        'every payload fits between its header and the next block' :
        'a payload claims more bytes than the space before the next block — the stream is damaged');
      check('block sizes', sumUsize === original.value, sumUsize === original.value ?
        'the blocks add up to original_size exactly' :
        'the blocks sum to ' + sumUsize + ', original_size says ' + original.value);

      report.summary = {
        payloadBytes: sumCsize,
        overheadBytes: overhead + (trailerStart - start - headerLength - sumCsize),
        fileBytes: bytes.length,
        // Ratio against what the caller handed ziptastic, which is what a user compares
        // with xz or 7z. `true_size` is exactly that number.
        ratio: trueSize.value ? bytes.length / trueSize.value : null,
        saving: trueSize.value ? 1 - bytes.length / trueSize.value : null,
        dominantMode: (function () {
          var counts = {};
          report.blocks.forEach(function (b) { counts[b.modeName] = (counts[b.modeName] || 0) + 1; });
          var best = null;
          Object.keys(counts).forEach(function (name) { if (!best || counts[name] > counts[best]) best = name; });
          return best;
        })()
      };

      report.ok = report.checks.every(function (c) { return c.ok; });
      return report;
    } catch (error) {
      report.error = error && error.message ? error.message : String(error);
      return report;
    }
  }

  // The manifest binds the block set: mode byte, both sizes as varints, digest — per
  // block, in order. Recomputing it is the one integrity check that does not need a
  // decoder, so it is the one worth doing.
  function manifestBytes(blocks) {
    var out = [];
    function pushVarint(v) {
      while (v >= 0x80) { out.push((v % 128) | 0x80); v = Math.floor(v / 128); }
      out.push(v % 128);
    }
    blocks.forEach(function (b) {
      out.push(b.mode);
      pushVarint(b.uncompressedSize);
      pushVarint(b.compressedSize);
      for (var i = 0; i < 32; i++) out.push(parseInt(b.sha256.substr(i * 2, 2), 16));
    });
    return Uint8Array.from(out);
  }

  /* Verify the manifest digest. `digest` is an async (bytes) => Uint8Array function —
   * WebCrypto in the browser, node:crypto in tests. Kept as a parameter so this module
   * has no platform dependency. */
  function verify(report, digest) {
    // Deliberately not gated on report.ok. The manifest is the strongest structural
    // signal the format has, and a stream that failed some other check is exactly when a
    // reader most wants to know whether the block set itself is intact.
    if (!report || !report.trailer || !report.blocks.length) {
      return Promise.resolve({ checked: false, ok: false, detail: 'the stream did not parse far enough to have a block set to verify' });
    }
    var material = manifestBytes(report.blocks);
    return Promise.resolve(digest(material)).then(function (hash) {
      var computed = hex(toBytes(hash), 0, 32);
      var match = computed === report.trailer.manifestSha256;
      report.checks.push({
        name: 'manifest digest',
        ok: match,
        detail: match ?
          'sha256 over every block header matches the trailer — no block was dropped, duplicated, reordered or edited' :
          'computed ' + computed.slice(0, 16) + '…, the trailer stores ' + report.trailer.manifestSha256.slice(0, 16) + '…'
      });
      report.verified = match;
      report.ok = report.checks.every(function (c) { return c.ok; });
      return { checked: true, ok: match, computed: computed, stored: report.trailer.manifestSha256, material: material };
    });
  }

  return {
    parse: parse,
    readPart: readPart,
    reassemble: reassemble,
    verify: verify,
    manifestBytes: manifestBytes,
    readVarint: readVarint,
    varintLength: varintLength,
    modeName: function (byte) { return MODE_NAMES[byte] || 'UNKNOWN'; },
    MODE_NAMES: MODE_NAMES,
    FORMAT_VERSION: SUPPORTED_VERSION
  };
});
