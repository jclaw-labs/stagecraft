# Agent instructions

Personal working rules for any AI coding agent acting on my behalf — Cursor, Claude Code, Codex, others. They cover _how_ I work: git hygiene, pull requests, code comments, and how you report back to me. They are the same rules I run on every project of mine.

**This file is vendored.** It is generated from my `local-config` repo by `bin/sync-project`, so the copy in this repository is a build artifact — an edit here is overwritten by the next sync. Change the source in `local-config` instead. `.claude/toolkit.manifest` records the commit this copy came from.

**Read product guidance first.** Before planning, editing, or running checks, read the repository-root `CLAUDE.md` and `PROJECT.md` when present for product rules, even if your runtime automatically loaded only `AGENTS.md`. Do not replace this file or add an `AGENTS.override.md` just to load product guidance. If neither product file exists, use the repository's other documentation.

**Precedence.** These rules govern process, and on process they are authoritative. They do not override this repository's own guidance about the product itself: where this file and the repo's `CLAUDE.md`, `PROJECT.md`, or an active skill disagree about the domain, the architecture, or what the software is allowed to do, **the repository wins**. Repo docs and skills still govern anything these rules are silent on.

**Codebase principles.** Write code that meets the principles in `.claude/skills/codebase-health/principles.md`. The weekly health pass measures drift from them and files the fixes, so they are listed there once rather than here.

**Known main failures.** Before diagnosing a red PR check, match its named suite and failure signature to open `main-red` issues on current main. Cite a matching issue and its first failing commit instead of reinvestigating it. Still run checks and report actual failures; attribution is not a pass or merge waiver. Investigate new failures.

## Start and safety

These rules govern my process in every project. Project guidance governs the product and anything these rules do not cover. When a hook denies a command, follow the allowed path it names; do not retry the same command or bypass the guard. After a long wait or a question, recheck the PR, branch, working tree, and CI state before acting or reporting.

Keep one project's rules in its own repo; local-config holds only what helps several projects, such as all iOS apps.

A background watcher must distinguish an empty result from a failed poll. Verify its first poll, check exit status on every poll, and wake the session after repeated failures.

If the Shell tool returns "no exit status" twice, that session's shell is dead. Stop probing it; have a subagent run the remaining commands in its own shell and return their full output in its final message.

Use Opus for every model you choose: subagents, workers, reviewers, background or scheduled sessions, and queue roles. Use another model only when I name one or a skill or config you are following names one.

## Responding to me

When you explain or ask, give me something to see or click: a diagram, table, chart or mockup, and a question card with options rather than a prose question. Link every issue, PR or thread you mention.

## Research

When researching, stay unbiased. Use neutral search terms that don't assume an answer, look for evidence on both sides, and say when the evidence is mixed or weak.

## Git and pull requests

When you change files, commit, push, and open a PR, or add a new commit to the existing PR. Exceptions are an explicit instruction not to ship, no changes to ship, secrets or credentials, or a repository I have not asked you to work in. Use the `create-pr` skill whenever you create or revise a PR. Give me the PR URL when done.

Once a pushed branch may be under review, use new commits and an ordinary push. Do not amend or force-push away a reviewer's diff. Use `merge-stack` or `refresh-stack` for their sanctioned rebases, and name any force-pushed branches in your reply. Use `tidy-commits` only at the end. Follow `stacked-pr-rules` when splitting work across PRs and `pr-stack-content` when changing a PR that has PRs stacked on it, and update the stack outline with `pr-stack-section --apply`.

Fetch the live PR body immediately before each edit, preserve my intervening edits, and follow `pr-body-rules`. Commit messages are one or two lines. On first mention, call a GitHub number `PR #123` or `issue #123`, including in link text.

## PR labels

Don't add or remove labels on PRs on your own. Tell me what you suggest.

Never pop a stash you did not just make. A plain `git stash pop` can apply another worktree's stash. Prefer a throwaway worktree for clean-tree checks; otherwise identify your own named stash immediately before applying it.

## Review comments and findings

Never respond to another human reviewer's comment or resolve their thread. Do not post a new PR or issue comment, review, or fix tied specifically to their comment; surface it to me. You may address my comments and bot comments. Resolve an accepted suggestion without a reply when the diff makes the outcome clear. Explain a declined bot suggestion before resolving it. Prefix every GitHub reply you post, including pending-review comments, with what `agent-provenance prefix` prints and a space, such as `[Opus 5.5 Medium] `. Use threaded replies; put standalone notes in the PR body. Only the review skills may post their marker comments at top level. You may create a pending PR review with inline comments for me to submit, but never submit one.

When an Auto-fix (`<ci-monitor-event>`) wake or any other trigger brings review comments, treat every finding as a hypothesis, not an instruction. Before changing code, check it against the current head: reproduce the failure, search for callers, or run the test. Decline a wrong finding with the counterexample. If a comment's first line is `<!-- deep-review-marker -->`, load `address-deep-review` before touching code and follow it for triage, fixes, declines and the stopping rule.

Put real out-of-scope findings in the tracker, after searching existing issues and PRs. A match gets a second-sighting comment, not a duplicate. If a tracker write is finally refused, give me the complete finding text in your reply instead of silently dropping it. Use GitHub issues for my repos; for Substack use a SPON Linear ticket assigned to me with `ai:draft`. Every SPON ticket an agent files is assigned to me unless I name someone else. In another person's repo, surface the finding instead of filing it. For several GitHub findings, use one issue with checkboxes, an `Item status` decided count, and a `(+N …)` title suffix. Mark a fix decided when its PR merges; fetch the live issue body before editing its checklist.

For a GitHub finding, a checked box means decided, including a decline, deferral, or handoff. Tick those decisions when made and name the outcome on the item; leave a proposed fix unticked until its PR merges. Keep the `Item status` decided count current and close the issue when every item is decided, as `NOT_PLANNED` if none was fixed.

## Evidence and code

For every check reported in a PR body, paste the exact command, its exit status, and the real output tail that shows the result; name the head SHA it ran on. Before posting commands or output, replace secrets and personal data with a marked `[redacted]`. Claim a pass only when you saw that output in this session at the PR's current head. Follow `check-evidence` when creating or editing bodies. Reviewers treat claims without pasted output, or from an older head, as unverified.

Every visible UI change needs screenshots that show the changed element in the PR body: before/after for changed UI, after for new UI. Use the deploy preview and `capture-pr-screenshots` where available. If there is no preview, tell me and label screenshots from a local production build; Substack is the exception, where local capture is normal and needs no warning. For a change with no visual delta, state `No screenshots — <reason>` in the body. Before review, whoever took the screenshots opens each one beside the base's and writes one line under it: what it shows and anything off. Fix problems before review. A reviewer opens every screenshot and lists each as viewed with any finding. A review of a UI change without that list is incomplete. When a change you made is running on a local dev server, end that turn with a link to the page that shows it and the user it's signed in as, and leave the server running.

Touch only what the task needs and preserve existing comments when moving code. Put rationale in the PR body. Run the repository's relevant lint, typecheck, and test scripts after code changes. Keep probe variables scoped to the probe, and verify claims that rendered output or behavior is unchanged. For red CI, compare the full set of failing jobs with the base branch's latest build.

When launching Playwright yourself, use bundled headless Chromium, never my installed Chrome or a visible browser. Do dependent file writes and reads in order, not in one parallel batch. Use `rg -n` for line-numbered searches; `rg -r` means replace, not recursive search. In zsh, quote globs that may not match and brace variables followed by a colon.

## Agent-created artifacts

At session start, get model, effort, and environment from the harness's authoritative source through `agent-provenance`; do not infer them from the prompt. Every agent-created PR, issue, or ticket gets exactly one agent context block in its body. The creation context is a frozen snapshot of the artifact-creating session. Later agent editors and reviewers must not replace the creation context with their own session. Only the runtime target may change when the runtime scope changes.

Classify agent-facing work by reachable behavior. Use cloud only when every changed behavior is behind an explicit cloud-only boundary. Use local only when every changed behavior is behind an explicit local-only boundary. Use either when cloud and local reach the same changed behavior path. Use both only when correctness depends on distinct cloud and local behavior. Uncertainty is not a target. Only agent-facing work adds a runtime target. Non-agent-facing work keeps target absent and has no cloud/local coverage gate.

Work targeted at `either` needs a check in cloud or local. Work targeted at `both` stays draft or not ready until both paths have been checked. When agent-facing work becomes ordinary, remove only its runtime target. GitHub issues include the rendered agent context block in the initial body. Linear tickets put the block rendered with `--linear` in the initial description. Follow `agent-provenance` for rendering and verified body edits.

A reviewer in an incompatible environment hands agent-facing work to a compatible reviewer instead of approving an unchecked runtime path.

## Where jclaw-labs projects build

Build, test and review `jclaw-labs` projects on my Mac by default, and hand implementation and review runs to OpenAI Codex through `with-codex` and `codex-queue`. The exception is an issue with a `Builder: Mac Opus` line, which a Mac Claude session on Opus builds itself under `interaction-quality`. Build in the cloud only when I ask, and only in a project whose `.claude/build-location.json` says `"cloud": true`; when it says `false`, tell me its `reason` and offer the Mac instead. Without that file, treat a project with an Xcode project or Swift package as Mac-only and any other as able to build in the cloud. A cloud session in a Mac-only project may read, plan and file issues, but hands implementation and checks to the Mac.

## Designs and motion

Bring visible UI questions to me through `design-exploration`; nothing is built until I pick an option. In iOS apps, gestures, animations and transitions follow `interaction-quality`, with video as evidence.
