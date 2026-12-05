#!/usr/bin/env bash
set -euo pipefail

test "${GITHUB_ACTIONS:-}" = true
[[ "${GITHUB_RUN_ID:-}" =~ ^[0-9]+$ ]]
[[ "${GITHUB_RUN_ATTEMPT:-}" =~ ^[0-9]+$ ]]
test "${CI_POSTGRES:-}" = "portfolio-ci-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"

work="$1"
test -x "$work/api" && test -f "$work/cookies" && test -d "$work/media"
base=http://localhost:9080
restored_db=portfolio_rehearsal
restored_origin=http://127.0.0.1:8082
restored_url="postgres://portfolio:portfolio@127.0.0.1:55432/${restored_db}?sslmode=disable"
restored_pid=""
cleanup() {
  if [ -n "$restored_pid" ]; then
    kill "$restored_pid" 2>/dev/null || true
    wait "$restored_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT

# This is a fixed synthetic PNG. Neither the database dump nor image archive leave the runner.
python3 - "$work/fixture.png" <<'PYPNG'
import struct
import sys
import zlib

def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

with open(sys.argv[1], "wb") as target:
    target.write(b"\x89PNG\r\n\x1a\n")
    target.write(chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)))
    target.write(chunk(b"IDAT", zlib.compress(bytes((0, 42, 87, 67)))))
    target.write(chunk(b"IEND", b""))
PYPNG
curl --silent --fail --max-time 10 --cookie "$work/cookies" --header "Origin: $base" \
  --form "file=@$work/fixture.png;type=image/png" --form 'altText=CI restore fixture' \
  --output "$work/media-fixture.json" "$base/api/admin/media"
media_id="$(jq -er '.id | strings | select(length > 0)' "$work/media-fixture.json")"

docker exec "$CI_POSTGRES" pg_dump -U portfolio -Fc portfolio >"$work/fixture.pg"
tar -C "$work/media" -czf "$work/fixture-media.tar.gz" .
docker exec "$CI_POSTGRES" createdb -U portfolio "$restored_db"
docker exec -i "$CI_POSTGRES" pg_restore -U portfolio --exit-on-error --no-owner --dbname="$restored_db" <"$work/fixture.pg"
mkdir "$work/media-restored"
tar --no-same-owner -C "$work/media-restored" -xzf "$work/fixture-media.tar.gz"

check_counts() {
  docker exec "$CI_POSTGRES" psql -U portfolio -X -v ON_ERROR_STOP=1 -At --dbname="$1" -c \
    "SELECT (SELECT count(*) FROM posts), (SELECT count(*) FROM post_tags),
            (SELECT count(*) FROM projects), (SELECT count(*) FROM comments),
            (SELECT count(*) FROM media), (SELECT count(*) FROM mcp_tokens);"
}
source_counts="$(check_counts portfolio)"
restored_counts="$(check_counts "$restored_db")"
[[ "$source_counts" =~ ^[0-9]+(\|[0-9]+){5}$ ]]
test "$source_counts" = "$restored_counts"

DATABASE_URL="$restored_url" API_ADDR=127.0.0.1:8082 MEDIA_STORAGE_DIR="$work/media-restored" \
  "$work/api" >"$work/restore-api.log" 2>&1 &
restored_pid="$!"
slug=mcp-as-a-portfolio-interface
for ((i=0;i<30;i++)); do
  if curl --silent --fail --max-time 2 --output /dev/null "$restored_origin/api/posts/$slug"; then break; fi
  sleep 1
done
curl --silent --fail --max-time 10 "$base/api/posts/$slug" | jq -S . >"$work/post-before.json"
curl --silent --fail --max-time 10 "$restored_origin/api/posts/$slug" | jq -S . >"$work/post-after.json"
cmp "$work/post-before.json" "$work/post-after.json"
curl --silent --fail --max-time 10 "$restored_origin/api/media/$media_id" -o "$work/restored-fixture.png"
cmp "$work/fixture.png" "$work/restored-fixture.png"
printf '%s\n' 'Restored disposable PostgreSQL/media into a second fixture; live reads and exact media bytes match.'
