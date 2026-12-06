#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
# Rehearsals stay noindex. Indexing and the domain cutover are separate release steps.
PORTFOLIO_INDEX=0 PORTFOLIO_RELEASE=1 PORTFOLIO_DYNAMIC_WRITING=1 sh apps/static-site/build.sh
node deploy/cloudflare/bundle-editor.mjs
node deploy/cloudflare/prepare.mjs
