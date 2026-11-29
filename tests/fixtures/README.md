# Fixtures

Four `.dr` files, written by **ziptastic 1.4.5** — not by this repository.

| File | Bytes | What it exercises |
|---|---|---|
| `note.dr` | 152 | one RAW block; the smallest real stream there is |
| `prose.dr` | 8,670 | one PPMd block; the common text case |
| `table.dr` | 8,461 | **Layer 0 numeric transform**: the CSV shrink case, where `original_size` (34,467) is *smaller* than `true_size` (57,473) |
| `parallel-blocks.dr` | 13,681 | **`--parallel`**: flag `0x10`, four self-contained PPMd blocks, `-b 64` |
| `max-ratio.dr` | 8,670 | **two flags at once** — `--max-ratio` also turns on the coarse index, so the byte is `0x03` |
| `png.dr` | 854 | a real PNG: the engine chose `RANS_CTX`, and the reader has to name it |
| `sfx.dr` | 9,182 | a real stream behind a **512-byte DOS stub**: the offset table counts from the `C` of `CHCE`, so the stored offsets do not move and only the file position does |
| `split-001..003.dr` | 4,112 + 4,112 + 494 | **`--split-size 4K`**: three parts of one stream, each ending in a 16-byte `ZS01` footer (`u32 index`, `u32 count`, `u32 total`, `"ZS01"`). Reassembled they reproduce `prose.dr` **byte for byte** |

## Why they exist

`test-node.js` builds CHCE streams itself, following `block_writer.cpp` field for field.
That proves the reader is self-consistent. It does **not** prove the reader agrees with
the engine, and the first run against these four files found three bugs the synthetic
streams could not:

1. the flag byte was read as three bits with five "reserved", so every `--parallel`
   archive — flag `0x10` — was reported as **failing**. All eight bits are allocated.
   `max-ratio.dr` and `parallel-blocks.dr` both exercise that: one sets two flags, the
   other sets the one that used to be called reserved.
2. `Layer 0` was assumed to expand. The CSV numeric transform *shrinks* its input, so
   `table.dr` was reported as failing when it was doing exactly what it meant to.
3. the manifest digest was only checked when every other check had already passed — so
   the strongest signal in the format was skipped exactly when it mattered.

## The split set

`split-*.dr` is not three archives. It is one stream cut into pieces, each followed by a
16-byte footer that says which piece it is, how many there are, and how long the whole
stream is. `cat part.*` is therefore wrong — the footers land in the middle. The reader
reassembles by payload, in index order, and checks the total; `test-node.js` asserts the
result is byte-identical to `prose.dr`.

## Regenerating

```bash
gh release download v1.4.5 -R drsamonline/ziptastic \
   --pattern 'ziptastic-1.4.5-linux-x86_64' --dir .
chmod +x ziptastic-1.4.5-linux-x86_64
ZT=./ziptastic-1.4.5-linux-x86_64 ./scripts/make-fixtures.sh
```

Every input is generated from a fixed seed, so the corpus is reproducible. The engine's
own choices — which backend wins, where it splits — are not, and are the point.

Verify any of them by hand:

```bash
ziptastic info tests/fixtures/table.dr
ziptastic d tests/fixtures/table.dr -o /tmp/table.csv && head -3 /tmp/table.csv
```
