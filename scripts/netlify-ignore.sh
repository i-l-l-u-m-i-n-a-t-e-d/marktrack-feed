#!/usr/bin/env bash
# Netlify "ignore" command. Exit 0 skips the build, exit 1 lets it run.
#
# Every successful production deploy costs credits from a small monthly pool,
# so production only builds when the commit message contains [deploy].
# Deploy Previews and branch deploys are free and always build.
if [ "${CONTEXT:-}" != "production" ]; then
  exit 1
fi

if git log -1 --pretty=%B "${COMMIT_REF:-HEAD}" | grep -qF '[deploy]'; then
  exit 1
fi

echo "Skipping production build: the commit message has no [deploy] marker."
exit 0
