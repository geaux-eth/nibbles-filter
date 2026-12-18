#!/bin/sh
# Beta site: https://geaux-eth.github.io/nibbles-filter/beta/
#   tools/beta.sh start    copy the live code into beta/ (beta then gets the changes)
#   tools/beta.sh promote  copy beta/ over the live code (after GEAUX has tried it)
#   tools/beta.sh clips    make the Nibble Clips and Cinemagic! pages (beta/clips/, beta/cinemagic/ from beta/index.html; clips/, cinemagic/ from index.html)
# Only the code (index.html, kit.js, fx.js, builder.js, lipsync-worker.js) is separate; art, data and backgrounds are shared.
# Nibble Clips is the same page as Nibble FILTER with data-app="clips" (the code shows only its own tool), so a fix to the
# face engine lands in both. Never edit a clips/index.html by hand: change the filter page and run this (start and
# promote run it too). tools/test/pages_same.sh fails when a clips page is out of date.
set -e
cd "$(dirname "$0")/.."
clips_of() {   # $1 the filter page, $2 the clips page, $3 the base for the clips page
  mkdir -p "$(dirname "$2")"
  sed -e 's#<html lang="en"\([^>]*\)>#<html lang="en"\1 data-app="clips">#' \
      -e '/^<base href="[^"]*">$/d' -e "s#<head>#<head>\n<base href=\"$3\">#" \
      -e 's#<title>Nibble FILTER#<title>Nibble Clips#' \
      -e 's#content="Nibble FILTER"#content="Nibble Clips"#g' \
      -e 's#content="Become your Nibble!"#content="Turn anyone in your video into a Nibble, with captions."#g' \
      -e 's#nibbles-filter/" *>#nibbles-filter/clips/">#' \
      -e 's#nibbles-filter/og.jpg"#nibbles-filter/clips/og.jpg?v=2"#g' \
      -e 's#content="Nibble FILTER logo: Become your Nibble!"#content="Nibble Clips logo: turn anyone in your video into a Nibble!"#' \
      "$1" > "$2"
}
cinemagic_of() {   # $1 the filter page, $2 the Cinemagic! page, $3 the base for it (the trailer maker: cinemagic.js, same face engine)
  mkdir -p "$(dirname "$2")"
  sed -e 's#<html lang="en"\([^>]*\)>#<html lang="en"\1 data-app="cinemagic">#' \
      -e '/^<base href="[^"]*">$/d' -e "s#<head>#<head>\n<base href=\"$3\">#" \
      -e 's#<title>Nibble FILTER#<title>Cinemagic!#' \
      -e 's#content="Nibble FILTER"#content="Cinemagic!"#g' \
      -e 's#content="Become your Nibble!"#content="Make your Nibble a movie star: walk-outs, trailers and more."#g' \
      -e 's#nibbles-filter/" *>#nibbles-filter/cinemagic/">#' \
      -e 's#content="\#ffd23f"#content="\#0d0b14"#' \
      -e 's#nibbles-filter/og.jpg"#nibbles-filter/cinemagic/og.jpg?v=1"#g' \
      -e 's#content="Nibble FILTER logo: Become your Nibble!"#content="Cinemagic! logo: make your Nibble a movie star!"#' \
      "$1" > "$2"
}
case "$1" in
  start)
    mkdir -p beta
    cp kit.js fx.js builder.js lipsync-worker.js rig.js cinemagic.js beta/ 2>/dev/null || cp kit.js fx.js builder.js beta/
    sed -e 's#<html lang="en">#<html lang="en" data-code="beta/">#' -e 's#<head>#<head>\n<base href="../">#' -e 's#<title>Nibble FILTER</title>#<title>Nibble FILTER (beta)</title>#' index.html > beta/index.html
    clips_of beta/index.html beta/clips/index.html ../../
    cinemagic_of beta/index.html beta/cinemagic/index.html ../../ ;;
  promote)
    cp beta/kit.js beta/fx.js beta/builder.js beta/lipsync-worker.js beta/rig.js beta/cinemagic.js .
    sed -e 's#<html lang="en" data-code="beta/">#<html lang="en">#' -e '/^<base href="..\/">$/d' -e 's#<title>Nibble FILTER (beta)</title>#<title>Nibble FILTER</title>#' beta/index.html > index.html
    clips_of index.html clips/index.html ../
    clips_of beta/index.html beta/clips/index.html ../../
    cinemagic_of index.html cinemagic/index.html ../
    cinemagic_of beta/index.html beta/cinemagic/index.html ../../ ;;
  clips)
    clips_of beta/index.html beta/clips/index.html ../../
    if [ -f clips/index.html ]; then clips_of index.html clips/index.html ../; fi
    cinemagic_of beta/index.html beta/cinemagic/index.html ../../
    if [ -f cinemagic/index.html ]; then cinemagic_of index.html cinemagic/index.html ../; fi ;;
  *) echo "usage: tools/beta.sh start|promote|clips"; exit 1 ;;
esac
