#!/usr/bin/env python3
"""badges.py — write the six badges in docs/assets/ from the numbers they claim.

The family rule is that a badge is not decoration: it is a claim, so it is generated
from the same source the claim is about. Run this after any change to the tests, the
licence or the dependency list, and commit the result.

    python3 scripts/badges.py

Colours and geometry match the badges in the other CHCE repos, so the row looks like
one family.
"""

import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "assets")

LABEL_FILL = "#14110e"
TEXT_FILL = "#f7f2e9"
GREEN = "#2e6b45"
RED = "#b5432c"
BLUE = "#1f4e79"
GREY = "#4a4a4a"
PURPLE = "#5b3f8c"

TEMPLATE = (
    '<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="22" role="img" '
    'aria-label="{label}: {value}"><title>{label}: {value}</title>'
    '<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" '
    'stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".10"/>'
    '</linearGradient><clipPath id="r"><rect width="100%" height="22" rx="4" fill="#fff"/>'
    '</clipPath><g clip-path="url(#r)"><rect width="{lw}" height="22" fill="{label_fill}"/>'
    '<rect x="{lw}" width="{vw}" height="22" fill="{value_fill}"/>'
    '<rect width="{width}" height="22" fill="url(#s)"/></g>'
    '<g fill="{text_fill}" font-family="ui-sans-serif,Segoe UI,Helvetica,Arial,sans-serif" '
    'font-size="11" text-anchor="middle"><text x="{lx}" y="15">{label}</text>'
    '<text x="{vx}" y="15">{value}</text></g></svg>'
)


def width_of(text, bold=False):
    # 11px sans, close enough for badge geometry: ~6.2px a character, ~6.7 bold.
    return int(len(text) * (6.7 if bold else 6.2)) + 12


def badge(name, label, value, colour):
    lw = width_of(label)
    vw = width_of(value, bold=True)
    svg = TEMPLATE.format(
        width=lw + vw,
        label=label,
        value=value,
        lw=lw,
        vw=vw,
        label_fill=LABEL_FILL,
        value_fill=colour,
        text_fill=TEXT_FILL,
        lx=lw // 2,
        vx=lw + vw // 2,
    )
    path = os.path.join(OUT, "badge-%s.svg" % name)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(svg + "\n")
    return path


def run_suite(script):
    """Run a suite and return the number of assertions it printed, or None."""
    try:
        result = subprocess.run(
            ["node", script], cwd=ROOT, capture_output=True, text=True, timeout=300
        )
    except (OSError, subprocess.SubprocessError):
        return None
    match = re.search(r"(\d+) passed, (\d+) failed", result.stdout or "")
    if not match:
        return None
    passed, failed = int(match.group(1)), int(match.group(2))
    if failed:
        return None
    return passed


def main():
    os.makedirs(OUT, exist_ok=True)

    node_count = run_suite("test-node.js")
    browser_count = run_suite("browser-check.js")

    if node_count is None:
        print("test-node.js did not pass — refusing to write a tests badge", file=sys.stderr)
        return 1
    if browser_count is None:
        print(
            "browser-check.js did not pass (or Chromium is unavailable) — "
            "writing the node count only",
            file=sys.stderr,
        )

    total = node_count + (browser_count or 0)
    tests_value = "%d assertions" % total if browser_count else "%d node assertions" % node_count
    badge("tests", "tests", tests_value, GREEN)

    # The licence, read from the licence file rather than typed twice.
    licence = "unknown"
    with open(os.path.join(ROOT, "LICENSE"), encoding="utf-8") as handle:
        text = handle.read()
    if "PolyForm Noncommercial" in text:
        licence = "PolyForm NC 1.0.0"
    elif "MIT License" in text:
        licence = "MIT"
    badge("licence", "licence", licence, RED)

    badge("offline", "offline", "no network", GREEN)
    badge("live", "live", "online", BLUE)

    # Runtime dependencies: what the browser fetches on its own, not what it links to.
    # An <a href> is a link a person may follow; a <script src> is a request the page
    # makes whether anyone wants it or not. Only the second kind is a dependency.
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as handle:
        html = handle.read()
    external = []
    external += re.findall(r'<script[^>]+src="(https?://[^"]+)"', html)
    external += re.findall(r'<link[^>]+href="(https?://[^"]+)"', html)
    external += re.findall(r'<img[^>]+src="(https?://[^"]+)"', html)
    for css in ("theme.css", os.path.join("styles", "app.css")):
        path = os.path.join(ROOT, css)
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as handle:
            sheet = handle.read()
        external += re.findall(r'url\(\s*["\']?(https?://[^)"\']+)', sheet)
        external += re.findall(r'@import\s+["\'](https?://[^"\']+)', sheet)
    external = sorted(set(external))
    badge("deps", "runtime deps", "%d CDN" % len(external), GREY if not external else RED)

    # Build state: the suite result, and whether both halves ran.
    if browser_count:
        build_value = "green"
        colour = GREEN
    else:
        build_value = "node only"
        colour = PURPLE
    badge("build", "build", build_value, colour)

    # The counts appear in three places that must agree: the badge, the README's alt text
    # and command comments, and the same comments in AGENT_PROMPT.md. Writing all of them
    # from one run is the only way they stay in step — hand-syncing them is what let
    # VERSION drift for fifteen releases.
    rewritten = []
    for path, node_count, browser_count in (
        ("README.md", node_count, browser_count),
        ("AGENT_PROMPT.md", node_count, browser_count),
        ("docs/STATUS.md", node_count, browser_count),
        ("docs/STATE.md", node_count, browser_count),
    ):
        full = os.path.join(ROOT, path)
        if not os.path.exists(full):
            continue
        with open(full, encoding="utf-8") as handle:
            text = handle.read()
        before = text
        text = re.sub(r'alt="tests: \d+ assertions"', 'alt="tests: %d assertions"' % total, text)
        text = re.sub(r'(node test-node\.js\s+# )\d+( assertions)', r'\g<1>%d\g<2>' % node_count, text)
        if browser_count:
            text = re.sub(r'(node browser-check\.js\s+# )\d+( assertions)', r'\g<1>%d\g<2>' % browser_count, text)
        # docs/STATUS.md states the counts in a table rather than in a command comment.
        text = re.sub(r'(\| Node \| )\d+( \|)', r'\g<1>%d\g<2>' % node_count, text)
        text = re.sub(r'(\| Headless Chromium \| )\d+( \|)', r'\g<1>%d\g<2>' % (browser_count or 0), text)
        if browser_count:
            text = re.sub(r'(\| Headless Chromium \| )\d+( \|)', r'\g<1>%d\g<2>' % browser_count, text)
            text = re.sub(r'(\| \*\*Total assertions\*\* \| \*\*)\d+(\*\*)', r'\g<1>%d\g<2>' % (node_count + browser_count), text)
        if text != before:
            with open(full, "w", encoding="utf-8") as handle:
                handle.write(text)
            rewritten.append(path)

    print("badges written to docs/assets/")
    if rewritten:
        print("counts rewritten in: " + ", ".join(rewritten))
    print("  tests   %s" % tests_value)
    print("  licence %s" % licence)
    print("  deps    %d CDN" % len(external))
    print("  build   %s" % build_value)
    return 0


if __name__ == "__main__":
    sys.exit(main())
