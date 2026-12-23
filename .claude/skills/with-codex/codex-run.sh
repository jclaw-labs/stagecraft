#!/usr/bin/env bash
# One Codex CLI run in a checkout, routed through the CCR gateway on Jackson's Mac.
#   codex-run.sh <checkout> <brief-file>
#   codex-run.sh resume <checkout> <codex-session-uuid> <message-file>
usage() { echo "usage: codex-run.sh <checkout> <brief-file> | resume <checkout> <codex-session-uuid> <message-file>"; exit 2; }
if [ "${1:-}" = resume ]; then
  [ $# -eq 4 ] || usage
  R="$2"; SESSION="$3"; MSG_FILE="$4"
else
  [ $# -eq 2 ] || usage
  R="$1"; MSG_FILE="$2"
fi
[ -f "$MSG_FILE" ] || { echo "missing $MSG_FILE"; exit 2; }
MSG_FILE="$(cd "$(dirname "$MSG_FILE")" && pwd)/$(basename "$MSG_FILE")"
R="$(cd "$R" 2>/dev/null && pwd)" || { echo "missing checkout"; exit 1; }
GIT_DIR_ABS="$(git -C "$R" rev-parse --absolute-git-dir 2>/dev/null)" || { echo "$R is not a git checkout"; exit 1; }
GIT_COMMON="$(cd "$R" && cd "$(git rev-parse --git-common-dir)" && pwd)"
export PATH="$HOME/.codex-queue-bin:/opt/homebrew/bin:$PATH"
node_supported() {
  local version
  version="$("$1" --version 2>/dev/null)" || return 1
  [[ "$version" =~ ^v([0-9]+)\. ]] && [ "${BASH_REMATCH[1]}" -ge 20 ]
}
nvm_nodes() {
  local candidate version
  for candidate in "${NVM_DIR:-$HOME/.nvm}"/versions/node/v*/bin/node; do
    [ -x "$candidate" ] || continue
    version="${candidate%/bin/node}"
    printf '%s\t%s\n' "${version##*/v}" "$candidate"
  done | sort -t. -k1,1nr -k2,2nr -k3,3nr | cut -f2-
}
if ! node_supported node; then
  NODE_BIN=""
  while IFS= read -r candidate; do
    if [ -x "$candidate" ] && node_supported "$candidate"; then
      NODE_BIN="${candidate%/node}"
      break
    fi
  done < <(
    nvm_nodes
    printf '%s\n' /opt/homebrew/bin/node /usr/local/bin/node
  )
  if [ -z "$NODE_BIN" ]; then
    echo 'codex-run: CCR requires Node.js 20 or newer; install it with nvm install 24 or brew install node, then retry.' >&2
    exit 1
  fi
  export PATH="$NODE_BIN:$PATH"
fi
# CCR's native modules load only under the Node major it was installed with, so a Node beside ccr
# has to come first on PATH, ahead of any other compatible Node.
CCR_BIN="$(command -v ccr)"
CCR_BIN="${CCR_BIN%/ccr}"
if [ -n "$CCR_BIN" ] && [ -x "$CCR_BIN/node" ]; then
  if node_supported "$CCR_BIN/node"; then
    export PATH="$CCR_BIN:$PATH"
  else
    CCR_BIN=""
  fi
fi
if [ -z "$CCR_BIN" ]; then
  while IFS= read -r candidate; do
    if [ -x "${candidate%/node}/ccr" ] && node_supported "$candidate"; then
      CCR_BIN="${candidate%/node}"
      export PATH="$CCR_BIN:$PATH"
      break
    fi
  done < <(nvm_nodes)
  if [ -z "$CCR_BIN" ]; then
    echo 'codex-run: ccr was not found on PATH with a compatible Node.js, or in an installed nvm Node.js 20+ bin; install CCR with Node.js 20+ and add its bin to PATH, then retry.' >&2
    exit 1
  fi
fi
nc -z 127.0.0.1 3456 || { echo "gateway down; run: ccr start"; exit 1; }

LOCK="$GIT_DIR_ABS/codex-run.lock"
mkdir "$LOCK" 2>/dev/null || { echo "Codex run already active in $R (or stale lock at $LOCK)"; exit 1; }
trap 'rmdir "$LOCK"' EXIT

LOGS="${CODEX_RUN_LOG_DIR:-$HOME/.codex-runs/logs}"
mkdir -p "$LOGS"
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)_$(openssl rand -hex 4)"
LOG="$LOGS/$RUN_ID.log"; LAST="$LOGS/$RUN_ID.last.md"
export CODEX_RUN_MODEL="${CODEX_RUN_MODEL:-gpt-6.1-sol}"
export CODEX_RUN_ENVIRONMENT="local"

# The sandbox cannot read a global git config under ~/Documents, ~/Desktop or ~/Downloads.
HOME_REAL="$(realpath "$HOME")"
if [ -z "${GIT_CONFIG_GLOBAL:-}" ] && git config --global --includes --list --show-origin 2>/dev/null \
  | sed -n 's/^file:\([^	]*\)	.*/\1/p' | sort -u | while read -r f; do realpath "$f" 2>/dev/null; done \
  | grep -qE "^$HOME_REAL/(Documents|Desktop|Downloads)/"; then
  KV=("core.excludesFile=/dev/null" "core.attributesFile=/dev/null")
  for k in user.name user.email; do v="$(git -C "$R" config "$k")" && KV+=("$k=$v"); done
  GH="$(command -v gh)" && KV+=("credential.helper=!$GH auth git-credential")
  while read -r k v; do KV+=("$k=$v"); done < <(git config --global --includes --get-regexp '^filter\.lfs\.')
  export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_COUNT=${#KV[@]}
  for i in "${!KV[@]}"; do
    export "GIT_CONFIG_KEY_$i=${KV[$i]%%=*}" "GIT_CONFIG_VALUE_$i=${KV[$i]#*=}"
  done
fi

REVIEW_RECORDS="$HOME/.local/state/deep-review"
mkdir -p "$REVIEW_RECORDS"
ROOTS="\"$GIT_COMMON\",\"$REVIEW_RECORDS\""
[ "$GIT_DIR_ABS" = "$GIT_COMMON" ] || ROOTS="$ROOTS,\"$GIT_DIR_ABS\""
IFS=: read -r -a EXTRA <<<"${CODEX_RUN_WRITABLE_ROOTS:-}"
for p in "${EXTRA[@]}"; do [ -n "$p" ] && ROOTS="$ROOTS,\"$p\""; done
SANDBOX=(-c 'sandbox_mode="workspace-write"' -c sandbox_workspace_write.network_access=true
  -c shell_environment_policy.inherit=all
  -c "sandbox_workspace_write.writable_roots=[$ROOTS]")

cd "$R" || exit 1
if [ -n "${SESSION:-}" ]; then
  echo "resume $SESSION in $R log $LOG"
  ccr Codex -- exec resume "${SANDBOX[@]}" -m "$CODEX_RUN_MODEL" --skip-git-repo-check -o "$LAST" -- "$SESSION" - <"$MSG_FILE" >"$LOG" 2>&1
else
  echo "run in $R log $LOG"
  ccr Codex -- exec "${SANDBOX[@]}" -m "$CODEX_RUN_MODEL" --skip-git-repo-check -C "$R" -o "$LAST" -- - <"$MSG_FILE" >"$LOG" 2>&1
fi
rc=$?
echo "rc=$rc"
[ -s "$LOG" ] || echo "log is empty: ccr exited before Codex wrote anything"
grep -m1 'session id:' "$LOG"
echo "tokens $(grep -A1 'tokens used' "$LOG" | tail -1)"
echo ----
cat "$LAST" 2>/dev/null || tail -20 "$LOG"
exit $rc
