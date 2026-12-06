#!/bin/sh
set -eu
mkdir -p /logs/verifier
exec python "$(dirname "$0")/grade.py"
