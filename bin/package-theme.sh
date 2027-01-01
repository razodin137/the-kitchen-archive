#!/usr/bin/env bash
# Zip the theme folder into dist/the-kitchen-archive.zip with the theme files at
# the archive root, ready for Ghost Admin → Design & branding → Upload theme.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p dist
rm -f dist/the-kitchen-archive.zip

if command -v zip >/dev/null 2>&1; then
  (cd the-kitchen-archive && zip -qr ../dist/the-kitchen-archive.zip . -x '.*' -x '*/.*')
else
  (cd the-kitchen-archive && tar -a -cf ../dist/the-kitchen-archive.zip .)
fi

echo "packaged dist/the-kitchen-archive.zip"
