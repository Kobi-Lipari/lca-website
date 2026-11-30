#!/bin/bash
# The full check of any worktree, in parts that each leave a marker, so that after a machine restart the same
# command goes on from the part that was cut. Usage: gate-any.sh <worktree> <folder for its logs>. The markers
# are for the tree exactly as it stands (its head and every uncommitted change): a changed tree starts afresh.
TREE=$1
L=$2
mkdir -p $L
LOG=$L/gate.log
cd "$TREE" || exit 1
export WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false
HEAD=$(git rev-parse --short HEAD)
KEY="$HEAD $( (git status --short; git diff HEAD) | sha256sum | cut -c1-16)"
if [ ! -f $L/head ] || [ "$(cat $L/head)" != "$KEY" ]; then rm -f $L/*.ok $L/done; echo "$KEY" > $L/head; echo "=== GATE START $(date -u '+%a %H:%M') $HEAD in $TREE ($(git status --short | wc -l) uncommitted paths)" > $LOG; else echo "=== GOING ON $(date -u '+%a %H:%M') $HEAD (after a cut)" >> $LOG; fi
part() { # name, command...
  local name=$1; shift
  if [ -f $L/$name.ok ]; then return 0; fi
  echo "--- $name start $(date -u +%H:%M:%S)" >> $LOG
  "$@"
  local code=$?
  echo "--- $name exit $code $(date -u +%H:%M:%S)" >> $LOG
  [ $code -eq 0 ] && touch $L/$name.ok
  return $code
}
do_lint() { npx eslint . -f json -o $L/lint.json > $L/lint.log 2>&1; python3 -c "import json;d=json.load(open('$L/lint.json'));e=sum(x['errorCount'] for x in d);w=sum(x['warningCount'] for x in d);print(f'{e+w} problems ({e} errors, {w} warnings)');print('lint files', len(d));[print('  ',x['filePath'].replace('$TREE/',''),x['errorCount'],x['warningCount']) for x in d if x['errorCount'] or x['warningCount']]" >> $LOG; return 0; }
do_build() { npm run build > $L/build.log 2>&1 || return 1; echo "dist files $(find dist -type f | wc -l) assets $(ls dist/assets | wc -l) bytes $(find dist -type f -printf '%s\n' | awk '{s+=$1} END {print s}')" >> $LOG; ls -l dist/assets | awk 'NR>1 {print $5, $9}' | sort -k2 > $L/sizes.txt; grep -E "(index-.*\.js|index-.*\.css|features-.*\.js|AdminNewsletterPage-.*\.js|ChampionsPage-.*\.js)$" $L/sizes.txt >> $LOG; npm run check:bundle > $L/bundle.log 2>&1 || return 1; tail -1 $L/bundle.log >> $LOG; }
do_typecheck() { npm run typecheck:functions > $L/tc.log 2>&1; }
do_unit() { npm test > $L/unit.log 2>&1; local c=$?; grep -E "Test Files|^ +Tests " $L/unit.log >> $LOG; grep -E "^ FAIL " $L/unit.log | head -20 >> $LOG; return $c; }
do_integration() { npm run test:integration > $L/integration.log 2>&1; local c=$?; grep -E "Test Files|^ +Tests " $L/integration.log >> $LOG; grep -E "^ FAIL " $L/integration.log | head -20 >> $LOG; return $c; }
do_a11y() { PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run test:a11y > $L/a11y.log 2>&1; local c=$?; grep -E "^\s+[0-9]+ (passed|skipped|failed|flaky)|Baseline matches" $L/a11y.log >> $LOG; sha256sum test/a11y/baseline.json >> $LOG; return $c; }
do_worker() { mkdir -p $L/worker-after && rm -rf $L/worker-after/*; npx wrangler deploy --dry-run --outdir $L/worker-after --config workers/daily-emails/wrangler.toml > $L/worker.log 2>&1 || return 1; grep -E "Total Upload" $L/worker.log >> $LOG; ls -l $L/worker-after/index.js | awk '{print $5, "index.js"}' >> $LOG; }
FAILED=""
for p in lint build typecheck unit integration a11y worker; do part $p do_$p || FAILED="$FAILED $p"; done
echo "--- git status" >> $LOG; git status --short >> $LOG
if [ -z "$FAILED" ]; then echo "=== END $(date -u '+%a %H:%M') ALL PARTS PASSED" >> $LOG; cp $LOG $L/done; else echo "=== END $(date -u '+%a %H:%M') NOT PASSED:$FAILED" >> $LOG; fi
