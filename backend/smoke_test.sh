#!/usr/bin/env bash
# Quick API smoke test. Usage (from backend/ with venv active): bash smoke_test.sh
API=${API:-http://localhost:8000/api}


python -m uvicorn app.main:app --port 8000 > /tmp/appzeon_smoke.log 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT

echo "Waiting for API..."
for i in $(seq 1 60); do
  curl -s http://localhost:8000/health >/dev/null && break
  sleep 1
done
curl -s http://localhost:8000/health; echo

EMAIL="smoke$RANDOM@appzeon.com"
echo "--- 1. register (sent role=admin, expect role=developer, 201)"
curl -s -w "\nHTTP %{http_code}\n" -X POST $API/auth/register -H "Content-Type: application/json" \
  -d "{\"name\":\"Smoke Dev\",\"email\":\"$EMAIL\",\"password\":\"Dev@12345\",\"role\":\"admin\"}"

echo "--- 2. login (expect token)"
TOKEN=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"Dev@12345\"}" | python -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
echo "token: ${TOKEN:0:30}..."

echo "--- 3. GET /auth/me (expect 200)"
curl -s -w "\nHTTP %{http_code}\n" $API/auth/me -H "Authorization: Bearer $TOKEN"

echo "--- 4. developer POST /projects (expect 403)"
curl -s -w "\nHTTP %{http_code}\n" -X POST $API/projects -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"Hack","start_date":"2026-12-01","end_date":"2026-12-31"}'

echo "--- 5. developer GET /tasks/999999 (expect 404)"
curl -s -w "\nHTTP %{http_code}\n" $API/tasks/999999 -H "Authorization: Bearer $TOKEN"

echo "--- 6. dashboard stats (expect 200, zeros)"
curl -s -w "\nHTTP %{http_code}\n" $API/dashboard/stats -H "Authorization: Bearer $TOKEN"

echo "--- 7. no token (expect 401)"
curl -s -w "\nHTTP %{http_code}\n" $API/tasks

echo "--- 8. OpenAPI route groups"
curl -s http://localhost:8000/openapi.json | python -c "import sys,json;d=json.load(sys.stdin);print(sorted({t for p in d['paths'].values() for op in p.values() for t in op.get('tags',[])}))"

echo "--- server log errors (should be empty)"
grep -iE "error|traceback" /tmp/appzeon_smoke.log || echo "none"
