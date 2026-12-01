#!/usr/bin/env bash
# Downloads the free Bible sources into a folder (default: .bible-src). Run once; then `node scripts/bible/build.mjs <folder>`.
set -euo pipefail
D=${1:-.bible-src}; mkdir -p "$D"; cd "$D"
R=https://raw.githubusercontent.com
get() { [ -s "$2" ] || curl -fsSL --retry 3 -o "$2" "$1"; }
get $R/luvlylavnder/bible-app-data/main/Bible-Versions/KJV-Strongs/kjv_strongs.json kjv_strongs.json   # KJV 1769 + Strong's (public domain)
get $R/luvlylavnder/bible-app-data/main/Bible-Versions/WEB/web.json web.json                          # World English Bible (public domain)
get $R/scrollmapper/bible_databases/master/formats/json/BSB.json BSB.json                              # Berean Standard Bible (public domain)
get $R/openscriptures/strongs/master/greek/strongs-greek-dictionary.js greek.js                        # Strong's Greek (Open Scriptures, CC BY-SA)
get $R/openscriptures/strongs/master/hebrew/strongs-hebrew-dictionary.js hebrew.js                     # Strong's Hebrew (Open Scriptures, CC BY-SA)
get $R/scrollmapper/bible_databases/master/sources/extras/cross_references.txt cross_references.txt    # OpenBible.info cross-references (CC BY)
[ -d mhcc ] || git clone -q --depth 1 https://github.com/lyteword/mhenry-concise mhcc                  # Matthew Henry Concise (CC0)
echo "sources ready in $D"
