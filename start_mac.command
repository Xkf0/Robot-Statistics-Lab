#!/usr/bin/env bash
# Double-clickable macOS launcher. Finder runs .command files in Terminal.
cd "$(dirname "$0")"
bash ./start.sh "$@"
status=$?
if [ -t 0 ]; then
  printf '\n服务已停止（退出码 %s）。按 Return 关闭窗口…' "$status"
  read -r _
fi
exit "$status"
