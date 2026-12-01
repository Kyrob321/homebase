#!/usr/bin/env bash
# Download free CC0 packs from kenney.nl the way the site's own Download button does.
# Usage: scripts/assets/kenney.sh <pack-slug> <dest-dir>   (e.g. sports-pack /tmp/kenney)
# Kenney's assets are CC0 (public domain). Keep a note in the game's CREDITS.md anyway.
set -euo pipefail
pack="$1"; dest="$2"; mkdir -p "$dest"
ua="Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15"
jar="$(mktemp)"
page="$(curl -sf -A "$ua" -c "$jar" -b "$jar" "https://kenney.nl/assets/$pack")"
id="$(grep -oE "data-download-id='[0-9a-f]+'" <<<"$page" | head -1 | grep -oE '[0-9a-f]{6,}')"
[ -n "$id" ] || { echo "no download id for $pack" >&2; exit 1; }
url="$(curl -sf -A "$ua" -c "$jar" -b "$jar" -H "Referer: https://kenney.nl/assets/$pack" "https://kenney.nl/download-link/$id" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("url",""))')"
[ -n "$url" ] || { echo "no signed link for $pack" >&2; exit 1; }
curl -sfL -A "$ua" -o "$dest/$pack.zip" "$url"
(cd "$dest" && rm -rf "$pack" && mkdir "$pack" && cd "$pack" && unzip -q "../$pack.zip")
echo "$pack -> $dest/$pack ($(du -sh "$dest/$pack" | cut -f1))"
rm -f "$jar"
