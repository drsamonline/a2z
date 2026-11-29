#!/usr/bin/env bash
# make-fixtures.sh — regenerate tests/fixtures/*.dr from the real engine.
#
#   ZT=./ziptastic-1.4.5-linux-x86_64 ./scripts/make-fixtures.sh
#
# The reader is only proven against streams the engine actually wrote. The synthetic
# streams in test-node.js follow block_writer.cpp field for field, but they are this
# repository's idea of the format; these four are ziptastic's.
#
# Every input is generated from a fixed seed, so the run is reproducible apart from the
# engine's own choices, which are what we are testing.
set -euo pipefail

cd "$(dirname "$0")/.."

ZT="${ZT:?set ZT to a ziptastic binary, e.g. ZT=./ziptastic-1.4.5-linux-x86_64}"
# A relative path without a slash is not found by the shell, so make it absolute.
case "$ZT" in
  /*) : ;;
  *) ZT="$(cd "$(dirname "$ZT")" && pwd)/$(basename "$ZT")" ;;
esac
[ -x "$ZT" ] || { echo "not executable: $ZT" >&2; exit 1; }
"$ZT" --version

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

printf 'a2z fixture — CHCE v8, written by ziptastic 1.4.5\n' > "$WORK/note.txt"

python3 - "$WORK" <<'PY'
import csv, random, sys, os
work = sys.argv[1]
random.seed(7)
words = ['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa']
open(os.path.join(work,'prose.txt'),'w').write(' '.join(random.choice(words) for _ in range(20000)))
random.seed(3)
with open(os.path.join(work,'table.csv'),'w',newline='') as f:
    w = csv.writer(f); w.writerow(['id','value','label'])
    for i in range(3000):
        w.writerow([i, random.randint(0,100000), 'row%d' % i])
random.seed(23)
words = ['alpha','beta','gamma','delta','epsilon','zeta']
open(os.path.join(work,'multi.txt'),'w').write(' '.join(random.choice(words) for _ in range(40000)))

# A real PNG, so the fixture set includes an image the engine can choose a backend for.
import struct, zlib
w = h = 200
raw = b''
for y in range(h):
    raw += b'\x00' + bytes([(x * 255) // w for x in range(w) for _ in range(3)])
def chunk(tag, data):
    body = tag + data
    return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)
png = (b'\x89PNG\r\n\x1a\n'
       + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
       + chunk(b'IDAT', zlib.compress(raw, 9))
       + chunk(b'IEND', b''))
open(os.path.join(work, 'gradient.png'), 'wb').write(png)
PY

mkdir -p tests/fixtures
"$ZT" c "$WORK/note.txt"    -o tests/fixtures/note.dr --force
"$ZT" c "$WORK/prose.txt"   -o tests/fixtures/prose.dr --force
"$ZT" c "$WORK/table.csv"   -o tests/fixtures/table.dr --force
# -b 64 keeps the multi-block case small; --parallel sets kFlagParallel.
"$ZT" c "$WORK/multi.txt" --parallel -b 64 -o tests/fixtures/parallel-blocks.dr --force
# --max-ratio sets kFlagMaxRatio and kFlagCoarse: two flags at once.
"$ZT" c "$WORK/prose.txt" --max-ratio -o tests/fixtures/max-ratio.dr --force
# A real image, for a backend choice the reader has to name.
"$ZT" c "$WORK/gradient.png" -o tests/fixtures/png.dr --force
# A split set: three parts of one stream, each with a 16-byte ZS01 footer.
"$ZT" c "$WORK/prose.txt" --split-size 4K -o "$WORK/split.dr" --force
cp "$WORK"/split.dr.001 tests/fixtures/split-001.dr
cp "$WORK"/split.dr.002 tests/fixtures/split-002.dr
cp "$WORK"/split.dr.003 tests/fixtures/split-003.dr
# An SFX-shaped file: the same stream behind a 512-byte DOS stub.
python3 - "$WORK" <<'PY2'
import sys, os
work = sys.argv[1]
stub = bytearray(512)
stub[0:2] = b'MZ'
stub[0x3c:0x40] = (64).to_bytes(4, 'little')
data = open(os.path.join(work, 'prose.dr'), 'rb').read() if os.path.exists(os.path.join(work, 'prose.dr')) else b''
PY2
"$ZT" c "$WORK/prose.txt" -o "$WORK/prose-whole.dr" --force
python3 -c "
import sys
stub = bytearray(512); stub[0:2] = b'MZ'; stub[0x3c:0x40] = (64).to_bytes(4, 'little')
open('tests/fixtures/sfx.dr','wb').write(bytes(stub) + open('$WORK/prose-whole.dr','rb').read())
"

for f in tests/fixtures/*.dr; do
  printf '%-40s %s bytes\n' "$f" "$(wc -c < "$f")"
  # A split part is not a stream, and the engine refuses it — correctly. Skip those.
  case "$f" in
    *split-*) continue ;;
  esac
  "$ZT" info "$f" | sed -n '2,8p'
done
