#!/bin/sh
# Build the upload ZIP for the Chrome Web Store: only the files the extension loads.
set -eu
cd "$(dirname "$0")/.."
v=$(node -p "require('./manifest.json').version")
[ "$v" = "$(node -p "require('./package.json').version")" ] || { echo "manifest and package.json versions differ" >&2; exit 1; }
grep -q "U.VERSION = '$v'" src/util.js || { echo "src/util.js U.VERSION is not $v" >&2; exit 1; }
npm test --silent
mkdir -p dist
out="dist/unduh-massal-coretax-$v.zip"
rm -f "$out"
zip -qrX "$out" manifest.json popup.html LICENSE icons src -x '*.DS_Store'
echo "$out"; unzip -l "$out" | tail -1
