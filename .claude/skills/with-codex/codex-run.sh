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
  [[ "$version" =~ ^v([0-9]+)\. ]] && [ "${BASH_REMATCH[1]}" -ge 22 ]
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
    echo 'codex-run: CCR requires Node.js 22 or newer; install it with nvm install 24 or brew install node, then retry.' >&2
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
    [ "$(command -v node)" = "$CCR_BIN/node" ] || export PATH="$CCR_BIN:$PATH"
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
    echo 'codex-run: ccr was not found on PATH with a compatible Node.js, or in an installed nvm Node.js 22+ bin; install CCR with Node.js 22+ and add its bin to PATH, then retry.' >&2
    exit 1
  fi
fi

LOCK="$GIT_DIR_ABS/codex-run.lock"
mkdir "$LOCK" 2>/dev/null || { echo "Codex run already active in $R (or stale lock at $LOCK)"; exit 1; }
trap 'rmdir "$LOCK"' EXIT

LOGS="${CODEX_RUN_LOG_DIR:-$HOME/.codex-runs/logs}"
mkdir -p "$LOGS"
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)_$(openssl rand -hex 4)"
LOG="$LOGS/$RUN_ID.log"; LAST="$LOGS/$RUN_ID.last.md"
RECOVERY="$(dirname "$(realpath "$0")")/ccr-recovery.py"
# queue-dispatch pauses workers on this name, so print it only when the run ends without a gateway.
GATEWAY_FAILED='CODEX_GATEWAY_UNAVAILABLE'
if ! nc -z 127.0.0.1 3456 && ! python3 "$RECOVERY" finish-restart --log "$LOG.recovery"; then
  echo "$GATEWAY_FAILED: gateway down; use CCR's Node: NODE_OPTIONS=\"\${NODE_OPTIONS:+\$NODE_OPTIONS }--network-family-autoselection-attempt-timeout=2000\" ccr start"
  exit 1
fi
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
SUBSTACK_AGENT_STATE="${SUBSTACK_AGENT_HOME:-$HOME/.substack-agent}"
# Codex refuses to run any command when a writable root contains a symlink.
[ ! -d "$SUBSTACK_AGENT_STATE" ] || ROOTS="$ROOTS,\"$(realpath "$SUBSTACK_AGENT_STATE")\""
IFS=: read -r -a EXTRA <<<"${CODEX_RUN_WRITABLE_ROOTS:-}"
for p in "${EXTRA[@]}"; do [ -n "$p" ] && ROOTS="$ROOTS,\"$p\""; done
SANDBOX=(-c 'sandbox_mode="workspace-write"' -c sandbox_workspace_write.network_access=true
  -c shell_environment_policy.inherit=all
  -c "sandbox_workspace_write.writable_roots=[$ROOTS]")

cd "$R" || exit 1
run_codex() {
  if [ -n "${SESSION:-}" ]; then
    echo "resume $SESSION in $R log $LOG"
    ccr Codex -- exec resume "${SANDBOX[@]}" -m "$CODEX_RUN_MODEL" --skip-git-repo-check -o "$LAST" -- "$SESSION" - >"$LOG" 2>&1
  else
    echo "run in $R log $LOG"
    ccr Codex -- exec "${SANDBOX[@]}" -m "$CODEX_RUN_MODEL" --skip-git-repo-check -C "$R" -o "$LAST" -- - >"$LOG" 2>&1
  fi
}
provider_failed() {
  tail -n 8 "$LOG" | grep -Eq '^ERROR: unexpected status (401 Unauthorized|502 Bad Gateway): All target providers failed\., url: http://127\.0\.0\.1:3456/v1/responses([[:space:],]|$)'
}
if ! GATEWAY_GENERATION="$(python3 "$RECOVERY" generation)"; then
  echo "codex-run: warning: recovery bookkeeping unavailable; running Codex without gateway recovery" >&2
  GATEWAY_GENERATION=''
fi
run_codex <"$MSG_FILE"
rc=$?
if [ "$rc" -ne 0 ] && [ -n "$GATEWAY_GENERATION" ] && provider_failed; then
  echo "codex-run: terminal provider failure; recovering CCR once (failed attempt: $LOG; recovery log: $LOG.recovery)"
  python3 "$RECOVERY" recover --since "$GATEWAY_GENERATION" --log "$LOG.recovery"
  recovery_rc=$?
  if [ "$recovery_rc" -eq 0 ]; then
    retry_session="$(sed -n 's/^session id: *//p' "$LOG" | head -1)"
    [ -z "$retry_session" ] || SESSION="$retry_session"
    LOG="$LOG.retry"; LAST="$LAST.retry"
    if [ -n "${SESSION:-}" ]; then
      printf '%s\n' 'The gateway failed and has recovered. Continue where you stopped without restarting the original task.' | run_codex
    else
      run_codex <"$MSG_FILE"
    fi
    rc=$?
  else
    echo "codex-run: gateway recovery failed (rc=$recovery_rc); not retrying" >&2
  fi
fi
if [ "$rc" -ne 0 ] && provider_failed; then
  echo "$GATEWAY_FAILED: the gateway could not reach a provider, and this run did not finish"
fi
echo "rc=$rc"
[ -s "$LOG" ] || echo "log is empty: ccr exited before Codex wrote anything"
grep -m1 'session id:' "$LOG"
echo "tokens $(grep -A1 'tokens used' "$LOG" | tail -1)"
echo ----
cat "$LAST" 2>/dev/null || tail -20 "$LOG"
exit $rc
