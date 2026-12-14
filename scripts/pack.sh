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

# For users who install it by hand before the store listing: the same files in a folder named
# unduh-massal-coretax (so a new version goes into the same folder), plus install steps.
manual="dist/unduh-massal-coretax-$v-pasang-manual.zip"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/unduh-massal-coretax"
cp -R manifest.json popup.html LICENSE icons src "$tmp/unduh-massal-coretax/"
cp docs/CARA-PASANG.txt "$tmp/CARA-PASANG.txt"
rm -f "$manual"
(cd "$tmp" && find . -name .DS_Store -delete && zip -qrX "$OLDPWD/$manual" CARA-PASANG.txt unduh-massal-coretax)
echo "$manual"; unzip -l "$manual" | tail -1
