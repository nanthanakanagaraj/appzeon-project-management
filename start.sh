#!/usr/bin/env bash
# Start the APPZEON PM backend (FastAPI) and frontend (Next.js) with one command.
# Usage: ./start.sh            run in the foreground (Ctrl+C stops everything)
#        ./start.sh --detach   start, wait until healthy, then return (stop later with ./stop.sh)
#        ./start.sh --seed     also load demo data (idempotent)
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
ROOT="$(pwd)"
RUN_DIR="$ROOT/.run"
DETACH=0
SEED=0
for arg in "$@"; do
  case "$arg" in
    --detach|-d) DETACH=1 ;;
    --seed) SEED=1 ;;
    -h|--help) sed -n '2,6p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

red()   { printf '\033[31m%s\033[0m\n' "$*"; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }
info()  { printf '\033[36m==>\033[0m %s\n' "$*"; }
fail()  { red "ERROR: $*" >&2; exit 1; }

case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) IS_WINDOWS=1 ;; *) IS_WINDOWS=0 ;; esac

# ---------- 1. Configuration checks ----------
[ -f .env ] || fail ".env not found. Create it with:  cp .env.example .env   (then set DATABASE_URL and JWT_SECRET)"

set -a
# shellcheck disable=SC1090
source <(tr -d '\r' < .env)   # tolerate Windows line endings
set +a

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
export BACKEND_URL="${BACKEND_URL:-http://localhost:$BACKEND_PORT}"
export NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-}"

for var in DATABASE_URL JWT_SECRET; do
  [ -n "${!var:-}" ] || fail "$var is not set in .env"
done
case "$JWT_SECRET" in replace-with*|change-me*) red "WARNING: JWT_SECRET still has the example value; set a long random string in .env." ;; esac

PY=""
for candidate in python3 python; do
  if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c "import sys" >/dev/null 2>&1; then PY="$candidate"; break; fi
done
[ -n "$PY" ] || fail "Python 3.10+ is required but was not found on PATH."
"$PY" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' \
  || fail "Python 3.10+ is required (found $("$PY" --version 2>&1))."

command -v node >/dev/null 2>&1 || fail "Node.js 18+ is required but 'node' was not found."
command -v npm  >/dev/null 2>&1 || fail "npm is required but was not found."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || fail "Node.js 18+ is required (found $(node -v))."

# Already running?
mkdir -p "$RUN_DIR"
for svc in backend frontend; do
  pidfile="$RUN_DIR/$svc.pid"
  if [ -f "$pidfile" ] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
    green "APPZEON PM is already running ($svc PID $(cat "$pidfile")). Use ./stop.sh to stop it."
    exit 0
  fi
done
rm -f "${RUN_DIR:?}/backend.pid" "${RUN_DIR:?}/frontend.pid" "${RUN_DIR:?}/backend.winpid" "${RUN_DIR:?}/frontend.winpid"

port_in_use() {
  "$PY" - "$1" <<'EOF'
import socket, sys
s = socket.socket(); s.settimeout(0.5)
sys.exit(0 if s.connect_ex(("127.0.0.1", int(sys.argv[1]))) == 0 else 1)
EOF
}
if port_in_use "$BACKEND_PORT"; then fail "Port $BACKEND_PORT is already in use. Stop whatever is using it (or change BACKEND_PORT in .env)."; fi
if port_in_use "$FRONTEND_PORT"; then fail "Port $FRONTEND_PORT is already in use. Stop whatever is using it (or change FRONTEND_PORT in .env)."; fi

# ---------- 2. Backend setup ----------
if [ "$IS_WINDOWS" = 1 ]; then VENV_PY="$ROOT/backend/venv/Scripts/python.exe"; else VENV_PY="$ROOT/backend/venv/bin/python"; fi
if [ ! -x "$VENV_PY" ]; then
  info "Creating Python virtual environment (backend/venv)"
  "$PY" -m venv backend/venv
fi
REQ_HASH="$(cksum < backend/requirements.txt)"
if [ ! -f "$RUN_DIR/requirements.hash" ] || [ "$(cat "$RUN_DIR/requirements.hash")" != "$REQ_HASH" ]; then
  info "Installing backend dependencies"
  "$VENV_PY" -m pip install --disable-pip-version-check -q -r backend/requirements.txt
  echo "$REQ_HASH" > "$RUN_DIR/requirements.hash"
fi

info "Checking database connection"
if ! (cd backend && "$VENV_PY" - <<'EOF'
import sys
from sqlalchemy import create_engine, text
from app.config import settings
try:
    with create_engine(settings.DATABASE_URL, pool_pre_ping=True).connect() as conn:
        conn.execute(text("select 1"))
except Exception as exc:  # print the error type and first line only (no credentials)
    print(f"  {exc.__class__.__name__}: {str(exc).splitlines()[0][:200]}", file=sys.stderr)
    sys.exit(1)
EOF
); then
  fail "Cannot connect to the database. Check DATABASE_URL in .env and that PostgreSQL is running (docker compose up -d db)."
fi

if [ "$SEED" = 1 ]; then
  info "Loading demo data"
  (cd backend && "$VENV_PY" seed.py)
fi

# ---------- 3. Frontend setup ----------
if [ ! -d frontend/node_modules ]; then
  info "Installing frontend dependencies (npm ci)"
  (cd frontend && npm ci --no-audit --no-fund)
fi
BUILD_KEY="api=$NEXT_PUBLIC_API_URL backend=$BACKEND_URL"
needs_build=0
if [ ! -f frontend/.next/BUILD_ID ]; then
  needs_build=1
elif [ "$(cat "$RUN_DIR/frontend.build" 2>/dev/null || true)" != "$BUILD_KEY" ]; then
  needs_build=1
elif [ -n "$(cd frontend && find app components context lib next.config.mjs package.json -newer .next/BUILD_ID -print 2>/dev/null | head -n 1)" ]; then
  needs_build=1
fi
if [ "$needs_build" = 1 ]; then
  info "Building frontend (production build)"
  (cd frontend && npm run build)
  echo "$BUILD_KEY" > "$RUN_DIR/frontend.build"
fi

# ---------- 4. Start services ----------
HAS_SETSID=0
if [ "$IS_WINDOWS" = 0 ] && command -v setsid >/dev/null 2>&1; then HAS_SETSID=1; fi

launch() {  # name logfile workdir command...
  local name="$1" log="$2" dir="$3"; shift 3
  if [ "$HAS_SETSID" = 1 ]; then
    (cd "$dir" && exec setsid "$@" >"$log" 2>&1 < /dev/null) &
  else
    (cd "$dir" && exec "$@" >"$log" 2>&1 < /dev/null) &
  fi
  local pid=$!
  echo "$pid" > "$RUN_DIR/$name.pid"
  sleep 0.5
  if [ -r "/proc/$pid/winpid" ]; then cat "/proc/$pid/winpid" > "$RUN_DIR/$name.winpid"; fi
}

info "Starting backend on port $BACKEND_PORT"
launch backend "$RUN_DIR/backend.log" "$ROOT/backend" \
  "$VENV_PY" -m uvicorn app.main:app --host 0.0.0.0 --port "$BACKEND_PORT"

info "Starting frontend on port $FRONTEND_PORT"
# Same as `npm run start -- -p PORT`, but runs node directly so the recorded PID is the server itself.
launch frontend "$RUN_DIR/frontend.log" "$ROOT/frontend" \
  node node_modules/next/dist/bin/next start -p "$FRONTEND_PORT"

wait_http() {  # url timeout_seconds
  "$PY" - "$1" "$2" <<'EOF'
import sys, time, urllib.request
url, deadline = sys.argv[1], time.time() + int(sys.argv[2])
while time.time() < deadline:
    try:
        urllib.request.urlopen(url, timeout=3)
        sys.exit(0)
    except Exception:
        time.sleep(1)
sys.exit(1)
EOF
}

abort() {  # message logfile
  red "$1"
  echo "---- last lines of $2 ----"
  tail -n 25 "$2" 2>/dev/null || true
  "$ROOT/stop.sh" >/dev/null 2>&1 || true
  exit 1
}

info "Waiting for services to become healthy (up to 60s each)"
wait_http "http://localhost:$BACKEND_PORT/health" 60 || abort "Backend did not become healthy." "$RUN_DIR/backend.log"
wait_http "http://localhost:$FRONTEND_PORT/login" 60 || abort "Frontend did not become healthy." "$RUN_DIR/frontend.log"

echo
green "APPZEON PM is running"
echo "  App:      http://localhost:$FRONTEND_PORT"
echo "  API:      http://localhost:$BACKEND_PORT/api"
echo "  Swagger:  http://localhost:$BACKEND_PORT/docs"
echo "  Logs:     .run/backend.log, .run/frontend.log"
echo "  PIDs:     backend $(cat "$RUN_DIR/backend.pid"), frontend $(cat "$RUN_DIR/frontend.pid")"
echo

if [ "$DETACH" = 1 ]; then
  echo "Running in the background. Stop with: ./stop.sh"
  exit 0
fi

# ---------- 5. Stay in the foreground ----------
on_signal() {
  echo
  info "Stopping services..."
  "$ROOT/stop.sh"
  exit 0
}
trap on_signal INT TERM
echo "Press Ctrl+C to stop (or run ./stop.sh from another terminal)."

BACKEND_PID="$(cat "$RUN_DIR/backend.pid")"
FRONTEND_PID="$(cat "$RUN_DIR/frontend.pid")"
while true; do
  if [ ! -f "$RUN_DIR/backend.pid" ] && [ ! -f "$RUN_DIR/frontend.pid" ]; then
    echo "Services were stopped by ./stop.sh."
    exit 0
  fi
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then abort "Backend exited unexpectedly." "$RUN_DIR/backend.log"; fi
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then abort "Frontend exited unexpectedly." "$RUN_DIR/frontend.log"; fi
  sleep 2
done
