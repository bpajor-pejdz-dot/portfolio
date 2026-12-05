#!/usr/bin/env bash
set -euo pipefail

# This harness creates content only against the dedicated CI loopback stack.
test "${GITHUB_ACTIONS:-}" = true

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
tmp="$(mktemp -d)"
chmod 700 "$tmp"
pids=()
cleanup() {
  local pid
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  for pid in "${pids[@]}"; do wait "$pid" 2>/dev/null || true; done
  rm -rf -- "$tmp"
}
trap cleanup EXIT

base=http://localhost:9080
database='postgres://portfolio:portfolio@127.0.0.1:55432/portfolio?sslmode=disable'
email=release-ci@example.invalid
password="Ci-$(openssl rand -hex 18)-aA3!"
session_secret="$(openssl rand -hex 32)"
mkdir -p "$tmp/media"
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_API_BASE_URL=/api
export API_INTERNAL_BASE_URL=http://127.0.0.1:8080/api

(cd apps/api && go build -o "$tmp/api" ./cmd/api)
(cd apps/mcp && go build -o "$tmp/mcp" ./cmd/mcp)
DATABASE_URL="$database" ADMIN_EMAIL="$email" ADMIN_PASSWORD="$password" SESSION_SECRET="$session_secret" \
  API_ADDR=127.0.0.1:8080 API_ALLOWED_ORIGINS="$base" MEDIA_STORAGE_DIR="$tmp/media" \
  TURNSTILE_SECRET_KEY=local-fixture TURNSTILE_VERIFY_URL="$base/__turnstile_fixture" \
  "$tmp/api" >"$tmp/api.log" 2>&1 &
pids+=("$!")
DATABASE_URL="$database" MCP_ADDR=127.0.0.1:8090 MCP_ALLOWED_ORIGINS="$base" \
  "$tmp/mcp" >"$tmp/mcp.log" 2>&1 &
pids+=("$!")
node scripts/ci/fullstack-proxy.cjs >"$tmp/proxy.log" 2>&1 &
pids+=("$!")

npm run build:web
./node_modules/.bin/next start apps/web --hostname 127.0.0.1 --port 3000 >"$tmp/web.log" 2>&1 &
pids+=("$!")
ready() {
  local url="$1"
  for ((i=0;i<45;i++)); do
    if curl --silent --fail --max-time 2 --output /dev/null "$url"; then return 0; fi
    sleep 1
  done
  echo "Loopback service failed readiness: $url" >&2
  return 1
}
ready http://127.0.0.1:8090/healthz
ready "$base/admin/login"
ready "$base/api/posts"

# Valid/anonymous behavior is verified through the normal application boundary.
unauthenticated="$(curl --silent --output /dev/null --write-out '%{http_code}' "$base/api/admin/posts")"
test "$unauthenticated" = 401
printf '{"email":"%s","password":"%s"}' "$email" "$password" | curl --silent --fail \
  --max-time 10 --cookie-jar "$tmp/cookies" --output /dev/null \
  --header "Origin: $base" --header 'Content-Type: application/json' --data-binary @- "$base/api/admin/auth/login"
token="$(awk '$6=="portfolio_admin_session" {print $7}' "$tmp/cookies")"
test -n "$token"

(
  cd apps/web
  E2E_BASE_URL="$base" E2E_ADMIN_EMAIL="$email" E2E_ADMIN_PASSWORD="$password" E2E_ADMIN_SESSION_TOKEN="$token" \
    ../../node_modules/.bin/playwright test admin-live.spec.ts --workers=1 --reporter=json \
    --grep 'logs in through|creates updates and deletes a post|publishes a post, moderates a comment'
) >"$tmp/results.json" || browser_exit=$?
node - "$tmp/results.json" "${browser_exit:-0}" <<'JS'
const {stats,suites}=require(process.argv[2]);
function display(suite) {
  for (const spec of suite.specs ?? []) {
    console.log(spec.title + ": " + spec.tests.map(t=>t.status).join(", "));
  }
  for (const child of suite.suites ?? []) display(child);
}
for (const suite of suites) display(suite);
if (process.argv[3] !== "0" || stats.expected !== 3 || stats.unexpected || stats.skipped || stats.flaky) {
  throw new Error("The browser release gate did not execute and pass all three required tests.");
}
console.log("3 required browser workflows passed against the isolated API and database.");
JS

# Exercise real MCP with newly minted, disposable credentials and real scope checks.
mint_mcp_token() {
  local scope="$1" destination="$2"
  printf '{"name":"Release gate %s","scope":"%s"}' "$scope" "$scope" |
    curl --silent --fail --max-time 10 --cookie "$tmp/cookies" --output "$destination" \
      --header "Origin: $base" --header 'Content-Type: application/json' --data-binary @- "$base/api/admin/mcp/tokens"
}
mint_mcp_token read "$tmp/mcp-read.json"
mint_mcp_token admin "$tmp/mcp-admin.json"
read_token="$(jq -er '.token | strings | select(length > 0)' "$tmp/mcp-read.json")"
admin_token="$(jq -er '.token | strings | select(length > 0)' "$tmp/mcp-admin.json")"
revocation_id="$(jq -er '.id | strings | select(length > 0)' "$tmp/mcp-read.json")"
(
  cd apps/mcp
  MCP_SMOKE_DISPOSABLE_WRITE_GATE=1 MCP_SMOKE_BASE_URL="$base" MCP_SMOKE_ORIGIN="$base" MCP_SMOKE_READ_TOKEN="$read_token" MCP_SMOKE_ADMIN_TOKEN="$admin_token" go run ./cmd/mcp-smoke
)
curl --silent --fail --max-time 10 --cookie "$tmp/cookies" --output /dev/null \
  --header "Origin: $base" --request DELETE "$base/api/admin/mcp/tokens/$revocation_id"
revoked="$(curl --silent --max-time 10 --output /dev/null --write-out '%{http_code}' \
  --header "Origin: $base" --header "Authorization: Bearer $read_token" "$base/mcp")"
test "$revoked" = 401
printf '%s\n' 'MCP smoke verified read/admin scope and token revocation.'

# Withdraw one known migration-provided fixture from this run's disposable database.
node scripts/ci/cms-browser-authority.cjs before
fixture_slug=designing-low-cost-production-portfolio
fixture_id="$(curl --silent --fail --max-time 10 "$base/api/posts/$fixture_slug" |
  jq -er '.id | strings | select(length > 0)')"
curl --silent --fail --max-time 10 --cookie "$tmp/cookies" --output /dev/null \
  --header "Origin: $base" --request DELETE "$base/api/admin/posts/$fixture_id"
archived_status="$(curl --silent --max-time 10 --output /dev/null --write-out '%{http_code}' "$base/api/posts/$fixture_slug")"
test "$archived_status" = 404
node scripts/ci/cms-browser-authority.cjs after

bash scripts/ci/restore-fixture.sh "$tmp"
