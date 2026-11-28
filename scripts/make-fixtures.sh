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
[ -x "$ZT" ] || { echo "not executable: $ZT" >&2; exit 1; }
"$ZT" --version

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

printf 'a2z fixture — CHCE v8, written by ziptastic\n' > "$WORK/note.txt"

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
PY

mkdir -p tests/fixtures
"$ZT" c "$WORK/note.txt"    -o tests/fixtures/note.dr --force
"$ZT" c "$WORK/prose.txt"   -o tests/fixtures/prose.dr --force
"$ZT" c "$WORK/table.csv"   -o tests/fixtures/table.dr --force
# -b 64 keeps the multi-block case small; --parallel sets kFlagParallel.
"$ZT" c "$WORK/multi.txt" --parallel -b 64 -o tests/fixtures/parallel-blocks.dr --force

for f in tests/fixtures/*.dr; do
  printf '%-40s %s bytes\n' "$f" "$(wc -c < "$f")"
  "$ZT" info "$f" | sed -n '2,8p'
done
