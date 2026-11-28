# The compression engine

`compression.js` is small on purpose. It chooses between three things and never
re-implements a codec.

## 1. The platform's Compression Streams

`CompressionStream('gzip' | 'deflate' | 'deflate-raw')` is native code. It is fast, it is
maintained by the browser vendor, and its output is the same bytes every other app in the
fleet produces, because [export-kit](https://github.com/drsamonline/export-kit) uses the
same API.

It has one gap: **it takes no level.** There is no way to ask for level 9.

## 2. fflate, vendored

`vendor/fflate.min.js` covers what Compression Streams cannot:

- **a level**, 0–9, for gzip, zlib and ZIP entries;
- **ZIP writing** with per-entry options;
- **ZIP reading** — which is what makes extraction and Office repacking possible.

So an explicit level routes through fflate, and the default uses the native path. Both
produce a standards-compliant stream; either decompresses the other.

## 3. Store, as the floor

Some inputs cannot be compressed, because they already are. Deflating a JPEG costs time
and returns the input plus a few bytes. So `zip()` stores them at method 0:

```
zip gz tgz bz2 xz zst br lz lzma lz4 7z rar
jpg jpeg png webp avif heic heif jxl gif
mp3 mp4 m4a aac ogg opus webm flac wma mkv avi mov
dr jar war apk aab docx xlsx pptx odt ods odp epub
```

PDF is deliberately **not** on that list: a PDF is usually compressible, and a PDF that
is not simply comes out about the same size. The app reports the number either way.

The `storedNames` array on a built archive records which entries were stored, so a test
can assert the rule rather than trust it.

## Where it runs

`worker.js` runs this module in a worker thread and `engine.js` talks to it: one job at a
time, progress per entry, and a cancel that rejects instead of resolving. The archive a
worker produces is byte-identical to the one built on the main thread — asserted, not
assumed — because both call the same functions with the same arguments.

If a worker cannot be created (`file://` origins refuse), `Engine.available()` is false and
the app runs the same code on the main thread. The page still works; it just stops painting
while a large archive is built.

## What the engine does not do

- It does not choose a level by looking at the file. Fast, Balanced and Maximum are the
  user's call, and the app says which is which.
- It does not implement DEFLATE, gzip, or zlib. Those are the platform's and fflate's.
- It does not call ziptastic. `dr-inspect.js` reads the format; the engine does not write
  it, and nothing here pretends a `.dr` came out of a browser.

## Repacking a package

A `.docx` is a ZIP. Repacking it entry by entry at Maximum sometimes wins and sometimes
loses — the images inside are already compressed. `repack()` unpacks, re-zips, and the
caller compares. If the result is not smaller, the original bytes are handed back with a
note saying so, which is the only honest outcome.
