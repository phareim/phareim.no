#!/usr/bin/env bash
# Sleeper builds a committed branch; Cloudflare serves the site.
#
#   deploy-site.sh [--auto] [--branch <name>] [commit]
#
# master (the default) is production: phareim.no. Any other branch becomes a
# Pages preview (Pages names it after the branch, a slash turned into a
# dash: <branch>.phareim-no.pages.dev). A preview runs the same incremental
# typecheck and build, shares production's database, and never applies
# migrations: a branch that needs a new table waits for master to get it.
#
# Tests run locally before push (`npm test` / `npm run test:changed`), not here.
set -euo pipefail
ulimit -c 0

env_file="${PHAREIM_DEPLOY_ENV:-$HOME/.config/phareim-deploy/env}"
if [ -f "$env_file" ]; then set -a; source "$env_file"; set +a; fi
: "${CLOUDFLARE_API_TOKEN:?Load the Cloudflare token before running this script}"
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-bb0db86d8a64a70337bb44f43d00e4e5}"
state="${PHAREIM_DEPLOY_STATE_DIR:-$HOME/.local/state/phareim-deploy}"
mkdir -p "$state"
exec 9>"$state/lock"
flock 9

automatic=0
branch=master
while [ $# -gt 0 ]; do
  case "$1" in
    --auto) automatic=1; shift ;;
    --branch) branch="${2:?--branch needs a name}"; shift 2 ;;
    -*) echo "unknown option: $1" >&2; exit 2 ;;
    *) break ;;
  esac
done
# Options come first: one read after the commit would be dropped, and `<commit> --branch beta` would go to production.
if [ $# -gt 1 ]; then echo "usage: deploy-site.sh [--auto] [--branch <name>] [commit]" >&2; exit 2; fi
case "$branch" in *[!A-Za-z0-9._/-]*|*..*|/*|*/|-*) echo "bad branch name: $branch" >&2; exit 2 ;; esac
if [ "$branch" = master ]; then site=phareim.no; mark="$state/site"; else site="phareim.no ($branch)"; mark="$state/site-${branch//\//-}"; fi

# The full ref: a local branch or tag called origin/<branch> must never stand in for the remote one.
remote_ref="refs/remotes/origin/$branch"
repo=$(git -C "$(dirname "$0")/.." rev-parse --show-toplevel)
# Name the ref on both sides: a checkout that tracks only master would not get origin/<branch> otherwise.
git -C "$repo" fetch --quiet origin "+refs/heads/$branch:$remote_ref"
revision=$(git -C "$repo" rev-parse "${1:-$remote_ref}^{commit}")
if [ "$automatic" = 1 ] && [ -f "$mark" ] && [ "$(cat "$mark")" = "$revision" ]; then
  echo "$site already deployed from $revision"; exit 0
fi

# Per-step timing printed on exit so slowdowns show up in pm2 logs.
timings=""
step() {
  local name=$1 from=$SECONDS status=0; shift
  "$@" || status=$?
  timings+="${name} $((SECONDS - from)) s, "
  return "$status"
}
on_exit() {
  [ -z "$timings" ] || echo "$site deploy of ${revision:0:8} took ${SECONDS} s: ${timings%, }"
}
trap on_exit EXIT

# Reuse one persistent build worktree so node_modules and incremental typecheck state survive across deploys.
# Only committed files of $revision ship: checkout --force + clean -fdx (preserving node_modules) resets everything else.
workspace="$state/worktree"
prepare_worktree() {
  if [ -e "$workspace/.git" ] && git -C "$workspace" rev-parse --git-dir >/dev/null 2>&1; then
    git -C "$workspace" checkout --quiet --force --detach "$revision"
    git -C "$workspace" clean -fdx --quiet -e node_modules
  else
    git -C "$repo" worktree prune
    rm -rf "$workspace"
    git -C "$repo" worktree add --quiet --detach "$workspace" "$revision"
  fi
}
step worktree prepare_worktree
cd "$workspace"

heavy_run() { if command -v heavy >/dev/null 2>&1; then heavy -- "$@"; else "$@"; fi; }
echo "Building $site from $revision"

# Reinstall dependencies only when Node or the lockfile changed (or node_modules is missing).
tools=$({ node --version; cat package-lock.json 2>/dev/null || cat package.json 2>/dev/null || true; } | sha256sum | cut -c1-16)
if [ ! -f node_modules/.package-lock.json ] || [ "$(cat "$state/deps.tools" 2>/dev/null || true)" != "$tools" ]; then
  step "npm ci" heavy_run npm ci --include=dev --no-audit --no-fund
  printf '%s\n' "$tools" > "$state/deps.tools"
fi

# Incremental vue-tsc using a kept build-info file (~11 s warm vs ~36 s cold). A failure with a kept file
# falls back to a clean full check so a stale cache can speed up a build, never fail it.
kept="$state/kept"
run_typecheck() {
  local info=node_modules/.cache/typecheck.tsbuildinfo had=0
  mkdir -p node_modules/.cache
  if [ -f "$kept/typecheck.tsbuildinfo" ] && [ "$(cat "$kept/typecheck.tools" 2>/dev/null || true)" = "$tools" ]; then
    if cp "$kept/typecheck.tsbuildinfo" "$info"; then had=1; fi
  fi
  if heavy_run env NODE_OPTIONS=--max-old-space-size=1792 npm run typecheck -- --incremental --tsBuildInfoFile "$info"; then
    if [ -f "$info" ] && mkdir -p "$kept" && cp "$info" "$kept/typecheck.tsbuildinfo.new"; then
      printf '%s\n' "$tools" > "$kept/typecheck.tools"
      mv "$kept/typecheck.tsbuildinfo.new" "$kept/typecheck.tsbuildinfo"
    fi
    return 0
  fi
  [ "$had" = 1 ] || return 1
  echo "typecheck: failed with the kept build-info file; the whole check decides"
  rm -f "$info" "$kept/typecheck.tsbuildinfo"
  heavy_run env NODE_OPTIONS=--max-old-space-size=1792 npm run typecheck
}
step typecheck run_typecheck

# Give Nitro + Rolldown + Three.js chunk bundling enough headroom inside heavy's cgroup.
run_build() { HEAVY_MEM=3G heavy_run env NODE_OPTIONS=--max-old-space-size=1536 npm run build; }
step build run_build

# Never publish an older commit over a newer one that is already live.
if [ "$automatic" = 1 ] && [ -f "$mark" ]; then
  live=$(cat "$mark")
  if [ "$live" != "$revision" ] && git -C "$repo" merge-base --is-ancestor "$revision" "$live" 2>/dev/null; then
    echo "$site: a newer commit ($live) is already live; not publishing $revision over it"; exit 0
  fi
fi

WRANGLER_VERSION="4.128.0"
run_wrangler() {
  local bin="" candidate b
  if [ -x node_modules/.bin/wrangler ]; then
    bin=node_modules/.bin/wrangler
  elif [ -n "${HOME:-}" ]; then
    for candidate in "$HOME"/.npm/_npx/*/node_modules/wrangler/package.json; do
      [ -f "$candidate" ] || continue
      if grep -q "\"version\": \"$WRANGLER_VERSION\"" "$candidate" 2>/dev/null; then
        b="$(dirname "$candidate")/../.bin/wrangler"
        if [ -x "$b" ]; then bin="$b"; break; fi
      fi
    done
  fi
  if [ -n "$bin" ]; then
    "$bin" "$@"
  else
    npx --yes "wrangler@${WRANGLER_VERSION}" "$@"
  fi
}

# Preserve the schema-before-code ordering from the retired Actions workflow.
# Production only: a preview shares the database and must not change it.
# Skip the remote wrangler roundtrip when migrations/ is unchanged since the last deployed production commit.
if [ "$branch" = master ]; then
  deployed=$(cat "$mark" 2>/dev/null || true)
  if [[ "$deployed" =~ ^[0-9a-f]{40}([0-9a-f]{24})?$ ]] \
     && git -C "$repo" merge-base --is-ancestor "$deployed" "$revision" 2>/dev/null \
     && git -C "$repo" diff --quiet "$deployed" "$revision" -- migrations; then
    echo "migrations: unchanged since ${deployed:0:7}"
  else
    step "d1 migrations" run_wrangler d1 migrations apply phareim-leaderboard --remote
  fi
fi

step publish run_wrangler pages deploy dist --project-name=phareim-no --branch="$branch" --commit-hash="$revision"
printf '%s\n' "$revision" > "$mark"
echo "$site deployed from $revision"
