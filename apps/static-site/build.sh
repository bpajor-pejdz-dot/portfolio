#!/bin/sh
set -eu
cd "$(dirname "$0")"
node scripts/prepare.cjs
mkdir -p app/generated
if [ "${PRIVATE_UX_REVIEW:-}" = 1 ] || [ "${PORTFOLIO_RELEASE:-}" = 1 ]; then
  printf '%s\n' 'export { SwaggerGallery, SwaggerImage } from "../ui/swagger";' > app/generated/swagger.js
else
  printf '%s\n' 'export { SwaggerGallery, SwaggerImage } from "../hidden-swagger";' > app/generated/swagger.js
fi
NEXT_TELEMETRY_DISABLED=1 ../../node_modules/.bin/next build --webpack
