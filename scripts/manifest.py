#!/usr/bin/env python3
"""manifest.py — regenerate MANIFEST.json, or check it is current.

The manifest describes what ships, not how the repository is built: the CI workflow is
deliberately not in it, so a Dependabot bump of an action does not read as a stale app.

    python3 scripts/manifest.py          # rewrite it
    python3 scripts/manifest.py --check   # compare, exit 1 if stale (CI uses this)

The manifest records, for each tracked file, the git blob SHA (the same hash `git hash-object`
gives), so a reader can tell whether a file changed without trusting mtimes. CI regenerates it
and fails if the committed copy differs, which is how it stops drifting.
"""

import hashlib
import json
import os
import sys
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TRACKED = [
    "index.html", "theme.css", "app.js", "compression.js", "dr-inspect.js", "engine.js", "worker.js", "sw.js", "i18n.js", "chce-wasm.js", "styles/app.css",
    "vendor/export-kit.js", "vendor/fflate.min.js", "vendor/pdf-lib.min.js", "vendor/ziptastic.js", "vendor/ziptastic.wasm",
    "assets/fonts/dm-sans-var.woff2", "assets/fonts/manrope-var.woff2", "assets/icon.svg",
    "README.md", "LICENSE", "NOTICE.md", "PRIVACY.md", "SECURITY.md", "CHANGELOG.md", "VERSION",
    "PROJECT_OVERVIEW.md", "AGENT_PROMPT.md",
    "docs/ZIPTASTIC.md", "docs/COMPRESSION.md", "docs/STATUS.md", "docs/ENHANCEMENTS.md", "docs/STATE.md",
    "docs/shot.png", "docs/shot-dr.png",
    "docs/assets/badge-live.svg", "docs/assets/badge-build.svg", "docs/assets/badge-tests.svg",
    "docs/assets/badge-licence.svg", "docs/assets/badge-offline.svg", "docs/assets/badge-deps.svg",
    "scripts/build-styles.sh", "scripts/badges.py", "scripts/manifest.py", "scripts/shot.js", "scripts/cross-check.js", "scripts/fuzz.js", "scripts/a11y-check.js", "scripts/wasm-probe.js", "scripts/measure-store-rule.js",
    "scripts/make-fixtures.sh",
    "tests/fixtures/README.md", "tests/fixtures/note.dr", "tests/fixtures/prose.dr",
    "tests/fixtures/table.dr", "tests/fixtures/parallel-blocks.dr",
    "tests/fixtures/max-ratio.dr", "tests/fixtures/png.dr",
    "tests/fixtures/split-001.dr", "tests/fixtures/split-002.dr", "tests/fixtures/split-003.dr",
    "tests/fixtures/sfx.dr",
    "404.html", "tailwind.config.js", "test-node.js", "browser-check.js",
    "scripts/browser.js",
    "PAGES.json", ".nojekyll",
]


def blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def build(files):
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "schema": 1,
        "locked": False,
        "files": {path: {"sha": sha, "producer": "human", "class": "hand", "at": now}
                  for path, sha in files.items()},
        "updated": now,
    }


def main() -> int:
    check = "--check" in sys.argv[1:]
    files = {}
    missing = []
    for path in TRACKED:
        full = os.path.join(ROOT, path)
        if not os.path.exists(full):
            missing.append(path)
            continue
        with open(full, "rb") as handle:
            files[path] = blob_sha(handle.read())
    fresh = build(files)

    if check:
        committed_path = os.path.join(ROOT, "MANIFEST.json")
        with open(committed_path, encoding="utf-8") as handle:
            committed = json.load(handle)
        # The timestamp is not a claim about the tree, so it is excluded from the
        # comparison; otherwise every run would "fail" for having been run.
        old = {path: entry.get("sha") for path, entry in committed.get("files", {}).items()}
        new = {path: entry["sha"] for path, entry in fresh["files"].items()}
        added = sorted(set(new) - set(old))
        removed = sorted(set(old) - set(new))
        changed = sorted(path for path in set(new) & set(old) if new[path] != old[path])
        if added or removed or changed:
            print("MANIFEST.json is stale:", file=sys.stderr)
            for path in changed:
                print("  changed  " + path, file=sys.stderr)
            for path in added:
                print("  missing  " + path, file=sys.stderr)
            for path in removed:
                print("  extra    " + path, file=sys.stderr)
            print("run: python3 scripts/manifest.py", file=sys.stderr)
            return 1
        print("MANIFEST.json: current (%d files)" % len(new))
        return 0

    with open(os.path.join(ROOT, "MANIFEST.json"), "w", encoding="utf-8") as handle:
        json.dump(fresh, handle, indent=2)
        handle.write("\n")
    print("MANIFEST.json: %d files" % len(fresh["files"]))
    if missing:
        print("missing (skipped): %s" % ", ".join(missing), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
