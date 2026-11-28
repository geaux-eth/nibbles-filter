#!/bin/sh
# The sample: tools/test/sample.txt (node tools/test/nibcheck.mjs $(cat tools/test/sample.txt) <out>).
# Download every Nibble's picture into the scratchpad (research/full/<picture id>.png), which nibcheck.mjs, dumpframes.mjs and
# the other test tools read in place of the CDN. Twins come from the whole collection, so all 8,888 are needed (~3 GB, ~3 min).
# Run it again on a new test machine. Usage: sh tools/test/fetch_pics.sh
S=/tmp/claude-0/-home-claude/983647b0-485b-5cec-a0d0-3276a7c1b795/scratchpad; mkdir -p "$S/research/full" "$S/research/fullw"
cd "$(dirname "$0")/../.." && python3 -c "
import json; T = json.load(open('data/traits-min.json')); P = T['p']
print('\n'.join(sorted({str(P.get(str(i), i)) if isinstance(P, dict) else str(i) for i in range(1, len(T['t']) + 1)})))" |
  (cd "$S/research/full" && xargs -P 24 -I{} sh -c '[ -s {}.png ] || curl -s --fail -o {}.png https://d24r2edyfve7yo.cloudfront.net/nibbles/images/{}.png')
ls "$S/research/full" | wc -l
