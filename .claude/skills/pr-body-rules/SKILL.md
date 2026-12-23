---
name: pr-body-rules
description: How to write a pull request body back without destroying edits the author made in the browser, since `gh pr edit --body` replaces the whole body with no conflict detection, and how to recover a body that was clobbered. Use whenever you edit, revise, tighten, or rewrite a PR body, tick a checkbox in one, or splice screenshots into one. What a stacked PR's body carries is in `pr-stack-content`; what a check claim carries is in `check-evidence`.
---

# Writing a PR body back

Single source of truth for writing back any body safely. The skills that actually do the writing — `create-pr`, `capture-pr-screenshots`, `merge-stack`, `refresh-stack`, `pr-stack-content` — point here rather than restating these rules.

## Why this needs a rule

**`gh pr edit --body` replaces the entire body.** There is no patch API and no compare-and-swap: whatever you send becomes the body, so any edit you didn't fetch is destroyed silently. The user edits bodies in the browser often, including while you're mid-task, and you both write through the same GitHub account — so GitHub reports no conflict, keeps no merge, and neither of you gets a warning.

This has already cost two rounds of the user's writing: a checkbox tick that re-applied a body fetched half an hour earlier, and a screenshot splice that landed three seconds after a browser save. Both times the agent's change itself was correct and tiny. What did the damage was the text it carried along with it.

## The rules

Every write, without exception:

1. **Take an authorizing pre-write snapshot immediately before the write.** Not at the start of the step, not before you asked the user a question — right before. Any body file already sitting in `/tmp` from earlier in the session is stale by definition; refetch instead of reusing it. `guard-pr-body-clobber.sh` sees literal shell command text, not process boundaries: a command substitution, `bash -c`, or a pipeline primes it when the literal `gh pr view … --json body` remains visible in the shell tool call. A helper script or language runtime that constructs argv and hides that literal read does not prime the guard. Internal scripts and tools do not receive this shell-guard snapshot protection. A hidden body writer must implement its own immediate freshness check or compare-and-swap. `pr-stack-section` does not currently do that: it fetches, transforms, and then writes without rechecking, so it can race with a concurrent browser edit.
2. **Edit the text you just fetched.** Apply your change as a targeted transformation of that exact string — replace the one line, the one section, the one `- [ ]` — and send the result. Never assemble a fresh body from your own draft or from your memory of what the body said; that's what turns "tick a checkbox" into "revert the user's rewrite".
3. **Diff against what you last saw.** If you've fetched this body before in the session and it now differs in ways you didn't make, the user edited in between. Their version is the base: re-apply just your own change on top of it, and say so in your reply. Compare with `diff -q <saved> <fresh>` against the copy you kept, not with a byte count — `wc -c < file` pads its output with spaces, so the obvious `[ "$(wc -c < f)" = "5421" ]` is false for a file that is exactly 5421 bytes and reports a clobber that never happened.
4. **Treat the screenshot flow as a guaranteed race.** After you've asked the user to drag-drop images, you have literally sent them to the pencil. Fetch after they say they're done, and write immediately.
5. **Use non-authorizing post-write verification.** Read the live body through the strictly read-only API command below and confirm it has both your change and everything else that was there. This verification must not prime the clobber guard for a later write: do not use the authorizing `gh pr view … --json body` shape here. If verification fails, someone wrote between your fetch and your write — recover per below.

Snapshot, write, and verify with:

```bash
gh pr view <number> --json body --jq .body

CREATE_PR_SKILL=1 gh pr edit <number> --body "$(cat <<'EOF'
<new body>
EOF
)"

gh api repos/<owner>/<repo>/pulls/<number> --jq .body
```

The `CREATE_PR_SKILL=1` prefix is required on every `gh pr edit` — a `beforeShellExecution` guard (`guard-pr-via-skill.sh`) denies bare invocations. Use the single-quoted heredoc with no escaping: write ` ```bash ` and backticks plain.

A second guard (`guard-pr-body-clobber.sh`) doesn't look at what you're writing. It fetches the live body and compares it with the snapshot your last read took. It denies a write when there's no snapshot, when the live body has changed since that read, or when one command mixes body reads and writes. Each allowed write uses the read up, so the next write needs a fresh read, with two exceptions. A `gh pr edit` missing the `CREATE_PR_SKILL=1` prefix keeps the read, because `guard-pr-via-skill.sh` denies it, so the marked retry passes. And after a `--body-file` write from a regular file (not stdin), run as a command on its own, lands, the next write passes as long as the live body still equals that file. A write some *other* hook denies still uses the read up, so read again before retrying it. When a write is denied, refetch, re-apply your change to the fresh text, and write again. When a read can't fetch the body, the guard says no snapshot was taken. When a write can't fetch it, or can't tell which PR, issue or repo the write names, the guard denies the write rather than let it through unchecked. It logs each decision with its reason to `${TMPDIR:-/tmp}/pr-body-guard/decisions.log`.

## Recovering a body you clobbered

GitHub keeps every revision of a PR body, so a clobbered version is recoverable — never ask the user to retype what you overwrote.

```bash
gh api graphql -f query='
{ repository(owner:"<owner>", name:"<repo>") {
    pullRequest(number:<N>) {
      userContentEdits(first:10) { nodes { editedAt editor { login } diff } } } } }' \
  --jq '.data.repository.pullRequest.userContentEdits.nodes[] | "\(.editedAt)\t\(.diff | length)"'
```

The details here are verified and none of them are guessable:

- **`diff` holds the full body text of that revision**, despite the name — so the listing above (timestamp + length) is how you pick a revision, and swapping the `--jq` for `'…nodes[1].diff'` writes that version out whole.
- **The connection is ordered newest-first**, so `first:N` gets the recent edits and `last:N` gets the oldest ones. A previous session used `last:` and concluded the history was broken, when it was reading edits from days earlier.
- **The newest node is the current live body**, so the version you clobbered is normally the node right after it. If the newest node doesn't match the live body, the history is lagging — trust the live body and look one further back.
- **`editor.login` cannot tell you who wrote what.** Your edits and the user's both show as their account. Discriminate by line endings instead: GitHub's web editor saves CRLF (`\r\n`), `gh pr edit` writes LF. A CRLF revision is theirs.
- The body as originally created isn't in the history — only edits made after creation.

Then reconcile rather than revert: re-apply your change on top of their recovered version, and report what you restored and what you re-applied.
