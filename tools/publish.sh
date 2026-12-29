#!/bin/sh
# Builds the game and puts it on the gh-pages branch, which GitHub Pages serves.
set -e
cd "$(dirname "$0")/.."; npm run build; W=$(mktemp -d); trap 'git worktree remove --force "$W"' EXIT
git fetch -q origin gh-pages 2>/dev/null || true
if git rev-parse -q --verify origin/gh-pages >/dev/null; then git worktree add -q -B gh-pages "$W" origin/gh-pages; else git worktree add -q --orphan -B gh-pages "$W"; fi
find "$W" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist/. "$W"; touch "$W/.nojekyll"; cd "$W"; git add -A
git diff --cached --quiet || git commit -q -m "${1:-Publish the game}"; git push -q origin gh-pages
