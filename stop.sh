#!/usr/bin/env bash
# Stop the services started by ./start.sh. Only PIDs recorded in .run/ are touched.
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
RUN_DIR="$(pwd)/.run"
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) IS_WINDOWS=1 ;; *) IS_WINDOWS=0 ;; esac

win_alive() { [ -n "$1" ] && tasklist //FI "PID eq $1" //NH 2>/dev/null | grep -qw "$1"; }

alive() {  # pid winpid
  if [ "$IS_WINDOWS" = 1 ] && [ -n "$2" ]; then win_alive "$2"; else kill -0 "$1" 2>/dev/null; fi
}

signal_tree() {  # signal pid winpid
  local sig="$1" pid="$2" winpid="$3"
  if [ "$IS_WINDOWS" = 1 ] && [ -n "$winpid" ]; then
    # Windows: stop exactly this process tree by its recorded Windows PID.
    if [ "$sig" = KILL ]; then
      taskkill //PID "$winpid" //T //F >/dev/null 2>&1 || true
    else
      taskkill //PID "$winpid" //T >/dev/null 2>&1 || true
    fi
    return 0
  fi
  # Unix: the process group created by setsid in start.sh, then direct children, then the process.
  kill "-$sig" -- "-$pid" 2>/dev/null || true
  if command -v pkill >/dev/null 2>&1; then pkill "-$sig" -P "$pid" 2>/dev/null || true; fi
  kill "-$sig" "$pid" 2>/dev/null || true
}

stopped_any=0
for name in frontend backend; do
  pidfile="$RUN_DIR/$name.pid"
  [ -f "$pidfile" ] || continue
  pid="$(tr -d '\r\n ' < "$pidfile")"
  winpid=""
  if [ -f "$RUN_DIR/$name.winpid" ]; then winpid="$(tr -d '\r\n ' < "$RUN_DIR/$name.winpid")"; fi

  if [ -n "$pid" ] && alive "$pid" "$winpid"; then
    echo "Stopping $name (PID $pid${winpid:+, Windows PID $winpid})..."
    signal_tree TERM "$pid" "$winpid"
    for i in $(seq 1 20); do
      alive "$pid" "$winpid" || break
      # Console programs on Windows often ignore a polite taskkill; escalate after ~3s.
      if [ "$IS_WINDOWS" = 1 ] && [ "$i" = 6 ]; then signal_tree KILL "$pid" "$winpid"; fi
      sleep 0.5
    done
    if alive "$pid" "$winpid"; then
      echo "  $name did not exit within 10s; forcing."
      signal_tree KILL "$pid" "$winpid"
      sleep 1
    fi
    if alive "$pid" "$winpid"; then
      echo "  WARNING: $name (PID $pid) is still running."
    else
      echo "  $name stopped."
    fi
    stopped_any=1
  fi
  rm -f "${RUN_DIR:?}/$name.pid" "${RUN_DIR:?}/$name.winpid"
done

if [ "$stopped_any" = 0 ]; then
  echo "Nothing running."
fi
exit 0
