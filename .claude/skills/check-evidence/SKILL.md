---
name: check-evidence
description: What a PR body must carry for every check it reports — the exact command, the head SHA, the exit status, and pasted output — and when a reviewer treats a check claim as unverified. Use whenever you report a test, lint, typecheck, build, or other check in a PR body, refresh that evidence after a commit, or review a PR that claims checks passed.
---

# Check evidence

For each check reported in the body, include:

- The exact command and the full head SHA it ran on.
- The command's exit status and its real output tail showing pass or fail, including the suite's final summary when available. Capture the command's status, not the status of `tee`, `tail`, or another formatter.
- Failed checks with their failure output. Skipped or blocked checks need an explicit `not run` status and reason; they have no exit status or output unless an attempt actually ran. Include any diagnostic from a failed attempt instead of hiding it.

Before posting commands or output, replace secrets and personal data with a marked `[redacted]`.

Never claim a check passes unless you saw its output in this session at the PR's current head SHA. A summary such as “all tests pass” is not evidence. After a new commit, rerun before claiming a current-head pass; preserve older evidence only when clearly marked with its earlier SHA and not current verification. Don't turn a previous session's claim into your own observed result.

Use a fenced output block; collapse long output in `<details>`. This is a format example, not captured evidence:

````markdown
<details>
<summary>Check: <exact command> — exit <status></summary>

Head: `<full SHA>`
Command: `<exact command>`
Exit status: `<status>`

```text
<paste the real result-bearing output tail here>
```
</details>
````

Reviewers treat missing command, SHA, exit status, or pasted result output as unverified, as well as output from an older head. Rerun on the current head or report the verification gap; don't accept prose as proof. When updating evidence in an existing body, follow `pr-body-rules`' fresh-read rules and preserve the author's unrelated text.
