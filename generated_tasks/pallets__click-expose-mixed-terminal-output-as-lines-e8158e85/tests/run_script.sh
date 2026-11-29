#!/bin/sh
set -eu
app=${FOUNDRY_VERIFIER_APP:-/app}
cd "$app"
log_dir=${FOUNDRY_VERIFIER_LOGS:-/logs/verifier}
export PYTHONPATH="$app/src"
python "$(dirname "$0")/report.py" "$log_dir/tests.json" "$@" > "$log_dir/stdout.log" 2> "$log_dir/stderr.log"
