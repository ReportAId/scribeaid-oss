#!/usr/bin/env bash
# End-to-end check of docker-compose.prod.yml with a local OIDC provider (Dex).
# Usage: scripts/smoke-prod-compose.sh   (SMOKE_KEEP_STACK=1 keeps it running)
# SCRIBEAID_WEB_IMAGE / SCRIBEAID_BACKEND_IMAGE override the published images.
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT_DIR"

export COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-scribeaid-prod-smoke}
# A fresh cookie secret per run, so none is committed (32 random bytes, base64url).
export OAUTH2_PROXY_COOKIE_SECRET=${OAUTH2_PROXY_COOKIE_SECRET:-$(openssl rand -base64 32 | tr -- '+/' '-_')}
compose=(docker compose --env-file docker/test/prod-test.env
  -f docker-compose.prod.yml -f docker/test/compose.prod-test.yml)
base=http://localhost:18080
jar=$(mktemp)
curl_=(curl -sS -b "$jar" -c "$jar" --resolve dex:5556:127.0.0.1)

cleanup() {
  rm -f "$jar"
  if [[ ${SMOKE_KEEP_STACK:-0} != "1" ]]; then
    "${compose[@]}" down --volumes --remove-orphans
  fi
}
trap cleanup EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }
status() { "${curl_[@]}" -o /dev/null -w '%{http_code}' "$@"; }

echo "== (1) stack comes up healthy from the env file"
"${compose[@]}" up --detach --wait

echo "== (2) health checks answer without a login"
[[ $(status "$base/api/health") == 200 ]] || fail "/api/health"
[[ $(status "$base/api/ready") == 200 ]] || fail "/api/ready"

echo "== (3) everything else redirects to the login"
for path in / /api/v1/patients /api/auth/me /ws/transcribe; do
  location=$("${curl_[@]}" -o /dev/null -w '%{redirect_url}' "$base$path")
  [[ $location == "$base/oauth2/sign_in"* ]] || fail "$path redirected to '$location'"
done

echo "== (5) forged identity headers without a session are rejected"
code=$(status -H 'X-Auth-Request-User: forged' "$base/api/v1/patients")
[[ $code == 302 ]] || fail "forged header without session got $code"

echo "== (4) log in through Dex"
login_page=$("${curl_[@]}" -L -o /dev/null -w '%{url_effective}' "$base/oauth2/sign_in?rd=/")
[[ $login_page == http://dex:5556/dex/auth/local/login* ]] || fail "unexpected login page $login_page"
landing=$("${curl_[@]}" -L -o /dev/null -w '%{url_effective}' \
  --data-urlencode login=doctor@example.org --data-urlencode password=password "$login_page")
[[ $landing == "$base/" ]] || fail "login landed on $landing"

me=$("${curl_[@]}" "$base/api/auth/me")
echo "$me"
python3 - "$me" <<'EOF'
import json, sys
me = json.loads(sys.argv[1])
assert me["authenticated"] is True, me
assert me["issuer"] == "http://dex:5556/dex", me
assert me["subject"], me
assert me["email"] == "doctor@example.org", me
EOF
[[ $(status "$base/") == 200 ]] || fail "web app"
"${curl_[@]}" "$base/" | grep -q '<div id="root">' || fail "web app HTML"

echo "== (5) forged identity headers next to a real session are dropped"
forged=$("${curl_[@]}" -H 'X-Auth-Request-User: forged' \
  -H 'X-Auth-Request-Preferred-Username: Forged Name' "$base/api/auth/me")
[[ $forged == "$me" ]] || fail "forged header changed the identity: $forged"

echo "== (4) a patient created through /api/v1 lands in PostgreSQL"
"${curl_[@]}" -f -X POST -H 'Content-Type: application/json' -H "Idempotency-Key: smoke-$RANDOM" \
  -d '{"email":"synthetic.patient@example.org","name":"Synthetic","surname":"Patient"}' \
  "$base/api/v1/patients" >/dev/null
count_patients() {
  "${compose[@]}" exec -T scribeaid-postgres psql -U scribeaid -d scribeaid -tAc \
    "select count(*) from patients where email = 'synthetic.patient@example.org'"
}
[[ $(count_patients) == 1 ]] || fail "patient not in PostgreSQL"

echo "== (6) only the proxy publishes ports"
for service in scribeaid-backend scribeaid-postgres scribeaid-web oauth2-proxy; do
  ports=$(docker port "$("${compose[@]}" ps -q "$service")")
  [[ -z $ports ]] || fail "$service publishes $ports"
done

echo "== (7) data survives down and up"
"${compose[@]}" down
"${compose[@]}" up --detach --wait
[[ $(count_patients) == 1 ]] || fail "patient lost after restart"
[[ $("${curl_[@]}" "$base/api/auth/me") == "$me" ]] || fail "session or identity lost after restart"

echo "OK: production compose smoke test passed"
