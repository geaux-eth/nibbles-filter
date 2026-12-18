#!/bin/sh
# Fails when a Nibble Clips page isn't exactly what tools/beta.sh makes from its filter page (someone edited it by hand,
# or changed the filter page and forgot to run tools/beta.sh clips).
cd "$(dirname "$0")/../.."
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
cp -r tools "$t/" && mkdir -p "$t/beta" && cp beta/index.html "$t/beta/" && { [ -f index.html ] && cp index.html "$t/"; [ -d clips ] && mkdir -p "$t/clips" && cp clips/index.html "$t/clips/"; [ -d cinemagic ] && mkdir -p "$t/cinemagic" && cp cinemagic/index.html "$t/cinemagic/"; true; }
(cd "$t" && sh tools/beta.sh clips) || exit 1
bad=0
for f in beta/clips/index.html clips/index.html beta/cinemagic/index.html cinemagic/index.html; do
  [ -f "$t/$f" ] || continue
  if ! cmp -s "$f" "$t/$f"; then echo "OUT OF DATE: $f (run tools/beta.sh clips)"; bad=1; fi
done
[ $bad = 0 ] && echo "clips and cinemagic pages up to date"; exit $bad
