#!/usr/bin/env bash
# Robot Statistics Lab - macOS/Linux launcher.
# Picks a CPython 3.9+, creates .venv when missing or incompatible (e.g. a
# .venv copied from a Windows machine), installs requirements, then serves the
# workbench and opens the browser.
set -euo pipefail
cd "$(dirname "$0")"

python=""
for candidate in python3.13 python3.12 python3.11 python3.10 python3; do
  if command -v "$candidate" >/dev/null 2>&1 &&
     "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' >/dev/null 2>&1; then
    python="$candidate"
    break
  fi
done
if [ -z "$python" ]; then
  echo "未找到 Python 3.9+。请安装 python.org 或 Homebrew 的 Python 3，然后重试。" >&2
  exit 1
fi

if [ -d .venv ] && [ ! -x .venv/bin/python ]; then
  echo "移除不兼容的 .venv（Windows/MSYS 布局或安装不完整）…"
  rm -rf .venv
fi
if [ ! -x .venv/bin/python ]; then
  "$python" -m venv .venv
fi
if ! .venv/bin/python -c "import numpy,scipy,statsmodels,mistune" >/dev/null 2>&1; then
  echo "安装依赖（仅首次运行）…"
  .venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
fi
exec .venv/bin/python server.py --open "$@"
