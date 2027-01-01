#!/usr/bin/env bash
# Refresh the local Ghost instance with The Kitchen Archive theme:
# rebuild the JS bundle, bump every CSS @import cache-bust, validate,
# zip, rsync into Ghost, restart.
set -euo pipefail

REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
THEME="$REPO/the-kitchen-archive"
DEST=/home/mrjohn/Work/tries/2026-11-02-campfire-ghost-integration/ghost/content/themes/the-kitchen-archive
CONTAINER=${GHOST_CONTAINER:-campfire-ghost}
SITE=${GHOST_SITE:-http://ghost.localhost/}

cd "$REPO"

node bin/bundle.mjs

next_version=$(grep -hoE '\?v=[0-9]+' "$THEME/assets/built/screen.css" "$THEME/default.hbs" | grep -oE '[0-9]+' | sort -nr | head -1 || true)
next_version=${next_version:-0}
next_version=$((next_version + 1))
sed -i "s/?v=[0-9][0-9]*/?v=${next_version}/g" "$THEME/assets/built/screen.css" "$THEME/default.hbs"
echo "bumped CSS @import and asset versions to ?v=${next_version}"

house fix the-kitchen-archive bin scripts >/dev/null 2>&1 || true
house check the-kitchen-archive bin scripts
npx --yes gscan@6.8.0 the-kitchen-archive | tail -5

bash bin/package-theme.sh

rsync -a --delete --exclude '.*' "$THEME/" "$DEST/"
docker restart "$CONTAINER" >/dev/null

for _ in $(seq 1 40); do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$SITE" || true)
  [ "$code" = "200" ] && break
  sleep 0.5
done
echo "ghost: ${code:-000}"
body=$(curl -sS "$SITE" || true)
if [[ $body == *data-category-tags* ]]; then
  grep -m1 -oE 'screen\.css\?v=[A-Za-z0-9_-]+' <<<"$body" || true
else
  echo "the-kitchen-archive is not the active theme — activate it in Ghost Admin → Design & branding"
fi
