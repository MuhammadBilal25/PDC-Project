#!/bin/bash
# Runs the native self-test and the backend test suite inside WSL/Linux.
set -e
cd "$(dirname "$0")/.."
echo "== toolchain"; gcc --version | head -1; command -v mpicc mpirun; ompi_info --version 2>/dev/null | head -1 || true
echo "== native self-test"; rm -rf native/build; sh native/selftest.sh
echo "== backend tests"
[ -d .venv-linux ] || python3 -m venv .venv-linux
.venv-linux/bin/pip install -q -r requirements.txt
.venv-linux/bin/python -m pytest -q 2>&1 | tail -5
