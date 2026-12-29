#!/usr/bin/env bash
# Netlify "ignore" command. Exit 0 skips the build, exit 1 lets it run.
#
# Every successful production deploy costs credits from a small monthly pool, so production only builds when the
# commit message contains [deploy]. Previews of pull requests are free and always build. Anything else is skipped,
# also when a variable is missing: Netlify promises only the Git ones here, and CONTEXT is not among them.
if [ "${PULL_REQUEST:-}" = "true" ]; then
  exit 1
fi

if git log -1 --pretty=%B "${COMMIT_REF:-HEAD}" | grep -qF '[deploy]'; then
  exit 1
fi

echo "Skipping this build: it is not a pull request and the commit message has no [deploy] marker."
exit 0
