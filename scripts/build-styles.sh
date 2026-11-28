#!/usr/bin/env bash
# Builds styles/app.css from the classes actually used in index.html and app.js.
#
# The stylesheet is committed, so the app needs no build step to run. Run this only
# after adding or removing a class; the output is deterministic for a given Tailwind
# version, and the version is pinned here so it stays that way.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -d node_modules/tailwindcss ]; then
  npm install --silent --no-fund --no-audit tailwindcss@3.4.17
fi

printf '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n' > .tailwind-input.css
npx tailwindcss -c tailwind.config.js -i .tailwind-input.css -o styles/app.css --minify
rm -f .tailwind-input.css

echo "styles/app.css: $(wc -c < styles/app.css) bytes"
