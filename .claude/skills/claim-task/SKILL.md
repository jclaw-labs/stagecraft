---
name: claim-task
description: Pick up the next piece of work in a repo where several agents work in parallel, without two agents taking the same task or colliding in the same files. Covers choosing from the queue, claiming a task so others can see it is taken, handing finished work off for review, claiming somebody else's work to review it, and reclaiming a task whose agent died. Use whenever you are about to start work in a repo that has the task-queue issue fields, when asked what to work on next, when you finish a task, or when you are asked to review another agent's PR.
---

# Claim a task

## When to use

Any time you're about to start work in a repo that carries the queue protocol, and any time you finish. If you're asked "what's next?", or you've opened a PR and want it reviewed, or you've been sent to review somebody else's, this is the protocol.

Standalone users must first read and follow `../steward-task-queue/SKILL.md` before any tracker
access. In Cursor Cloud, apply its GitHub credential contract to every queue read and write; the
installation credential does not carry issue-field access.

For a GitHub profile, validate the profile and derive `<claim-task-skill-dir>` from the path used
to read this `SKILL.md`. Resolve the bundled `issue-fields` first, then its installed command.
A local-config source checkout also carries it under its own `bin/` so a fresh checkout can run
before setup installs links. Fail closed when none exists:

```bash
issue_fields="<claim-task-skill-dir>/issue-fields"
if [ ! -x "$issue_fields" ]; then
  issue_fields="$(command -v issue-fields 2>/dev/null || true)"
fi
if [ -z "$issue_fields" ]; then
  repo_root="$(git rev-parse --show-toplevel)"
  issue_fields="$repo_root/bin/issue-fields"
fi
[ -x "$issue_fields" ] || {
  printf '%s\n' 'issue-fields command is unavailable' >&2
  exit 1
}

issue_fields_command=("$issue_fields")
if [ -n "${CURSOR_CLOUD_AGENT:-}" ]; then
  set +x
  : "${GH_JCLAW_LABS_ISSUE_TOKEN:?GH_JCLAW_LABS_ISSUE_TOKEN is required for GitHub queue traffic}"
  issue_fields_command=(env "GH_TOKEN=$GH_JCLAW_LABS_ISSUE_TOKEN" "$issue_fields")
fi
```

Do not call a separate `list_issue_fields` tool. After validating the session identity below,
run `"${issue_fields_command[@]}" list --profile "$profile"` before the first GitHub tracker mutation and
reuse its normalized output for selection. That command performs the repository-scoped field
preflight, including configured IDs and data types. Where GraphQL is refused (Claude Code cloud
sessions), it skips the definition check and checks the data type of every value it reads
instead; reads and writes use only `repos/{owner}/{repo}/...` REST paths. A failure means the queue is unavailable;
stop rather than improvising a parallel scheme out of labels or body prose.

After validating the GitHub profile, resolve its attribution once and use that exact value for
every protocol comment and replay. It is the writing model's shorthand, such as
`[Opus 5.5 Medium]`, falling back to the profile's `writes.comment_prefix` when the model can't be
named (see `task-queue comment-prefix` in its usage):

```bash
comment_prefix="$(<claim-task-skill-dir>/task-queue comment-prefix --profile "$profile")"
```

`task-queue`'s own claim and handoff writes resolve the same value. A Claude Code subagent puts
`TASK_QUEUE_COMMENT_PREFIX=<the prefix its brief names>` on this command and on every
`task-queue` command, since detection would read its parent's transcript and an export does not
outlive one shell call.

## Session identity

A session token is nonempty and contains no colon, ASCII whitespace, `<`, or `>`.
The same grammar governs every caller, `--reviewer`, `implementation_authors`, claim marker, and nonempty Claim value on GitHub and Linear. An empty Claim value remains the scoped clear event, not an identity.

Fresh-read exactly one live worker or reviewer session identity at role startup and validate it
before tracker access, selection, or writes:

```bash
<claim-task-skill-dir>/task-queue validate-session --session <session-identity>
```

In a Claude Code cloud session (`CLAUDE_CODE_REMOTE=true`), the session identity is the harness's
`CLAUDE_CODE_REMOTE_SESSION_ID`, used as is. It holds `cse_<id>`, where `<id>` is the same one the
session's `claude.ai/code/session_<id>` URL and commit trailers carry. Read it from the harness
rather than the prompt, and fail closed when it is unset or doesn't start with `cse_`. Every Claude
Code cloud worker and reviewer uses this token. A task or review worker it dispatches inherits the
same variable, so it resolves to the monitor's token. A session keeps the one token it validated
at startup for its whole life, including every Claim it already holds, so one session never
carries two tokens: a session that started under another form, such as `session_<id>`, keeps that
form until it stops.

Missing or malformed identity fails closed. Do not select work, post a marker, change `Queue` or
`Claim`, create a generation ref, or encode the identity before this command succeeds. The
`task-queue` selection and settlement paths, `claim-replay`, and the Linear event reader/writer
enforce the same grammar again at their trust boundaries.

Under a Linear profile, read [references/linear.md](references/linear.md) for its preflight and event writes before any tracker access. <!-- include: references/linear.md -->

## The five GitHub fields

Under the GitHub profile, work items stay GitHub Issues. These sit on the issue as custom fields, so the queue is a query rather than a board somebody reads by eye.

| field | type | written by |
|---|---|---|
| `Queue` | single-select | agents, as work moves |
| `Priority` | single-select | whoever triages — `Urgent`, `High`, `Medium`, `Low` |
| `Blocked by issue` | text | triage — `"134 96"` |
| `Touches` | text | triage — space-separated paths |
| `Claim` | text | display/cache of the authoritative scoped Claim event |

`Queue` is `Triage` · `Waiting for input` · `Ready` · `In progress` · `Needs review` · `Under review` · `Ready to merge`.

There's no `Done` — closed is done. A field that can disagree with the issue's own state will.

**Only `In progress` and `Under review` have a holder**, so those are the only two states where the scoped Claim event should name anyone. The GitHub field mirrors that value for people, but replayed comments are authority when they disagree.

**The holder is the controller, not just a name in a field.** While a generation is held, its holder is the only session that pushes to the owner's PR branches, addresses review findings on them, or posts review markers and responses there. In an unheld state nobody writes to those branches. A worker's handoff to `Needs review` ends its writes, and every other session that sees the PR, whether the implementation worker, a reviewer that lost settlement, or a session following PR events, observes it without pushing, posting a response, or re-running verification. Before each push and each marker or response post, re-replay the Claim and stop writing once it no longer names your session for the active generation. A claim that serialized only the issue fields let a second controller keep pushing and answering one loop for hours (#520).

There's no `Blocked` either, and no `Changes requested`; both are below.

`Ready to merge` is where agents stop. You can't approve or merge, so it means the work is finished and waiting on a human.

## `Waiting for input`

This is where work waits for a person before it can start. Read [references/waiting-for-input.md](references/waiting-for-input.md) before moving an issue into or out of it. <!-- include: references/waiting-for-input.md -->

## Picking

Under GitHub, use the resolved `"${issue_fields_command[@]}"` command for every native issue-field read or
write. It owns API pagination, profile field IDs and types, normalized text fields, and verified
additive writes; do not hand-build `gh api` field requests in each worker or reviewer.

Fetch every open issue with its fields, add the live claim and stack data, and let `task-queue`
decide:

```bash
"${issue_fields_command[@]}" list --profile "$profile"
  + live PR/owner stack mappings
  → [{number, title, queue, priority, claim, blocked_by:[…],
      stack_ancestors:[…], implementation_authors:[…],
      open_prs:[…], touches:[…]}]
  → task-queue next --issues <file>
```

Read [references/selection.md](references/selection.md) when you normalize records yourself rather than through `task-queue snapshot`, and always for review selection: it covers field splitting, `open_prs`, `stack_ancestors`, `implementation_authors` and `runtime_target`. <!-- include: references/selection.md -->

Under GitHub, one command does that whole fetch for `Ready` selection:

```bash
<claim-task-skill-dir>/task-queue snapshot --profile "$profile"
```

It lists the issues through `issue-fields`, maps every open PR and its files to an owner issue,
replays each `Ready`, `In progress`, `Needs review` and `Under review` issue through
`claim-replay github`, and runs `task-queue next`. When strict replay fails for any reason, such
as an edited protocol comment or a duplicate activation, it retries once with `--recover-root`
and keeps claim-replay's `recovery` when an activated root fenced the earlier history. It prints
one line naming the next issue that is both eligible and claimable, and the path of a JSON file holding the normalized input, the
replays, the PRs, and the full `next` verdict; open the file only for a reason or a warning. It
applies the Cursor Cloud credential contract itself. A record whose replay fails carries that
failure as its `normalization_error`. It does not build review selection's `stack_ancestors`,
`implementation_authors` or `runtime_target`; review selection still normalizes those as below.

`task-queue` sits beside this file. Run it rather than reasoning it out yourself — two agents waking seconds apart have to reach the same answer, and the only way that holds is one implementation. `task-queue why <issue>` explains a single one.

An issue is pickable when its `Queue` is `Ready`, every `Blocked by issue` is closed, and its `Touches` don't overlap anything in flight. An issue with two `capped_closes` is refused too: two reviews closed its PRs at the round cap and nobody has recorded an answer since, so it needs a decision rather than a worker. Highest `Priority` wins, then lowest issue number — an unset or unrecognised priority sorts last, and an unrecognised one is reported, because a scale nobody declared is not a scale.

`Queue` is read case-insensitively too, so `In Progress` is that state rather than a typo for it. A value outside the seven holds its files anyway and is reported: a typo that serialises work costs throughput, while one that frees a lock puts two agents in the same file. `Blocked by issue` is a text field, so `task-queue` takes its numbers written either way; anything it genuinely can't read it refuses by name rather than reading past.

**Two kinds of blocked, and only one is stored.** `Blocked by issue` is directed and durable — B needs A's output, and that's true regardless of what anyone's doing right now. A `Touches` collision is undirected and temporary — neither task needs the other, they just can't run at once, and whoever claims first holds it. So `Blocked by issue` is a field and the collision is computed. There's no `Blocked` status, because it would be stale minutes after it was set.

**Everything from `In progress` onward holds its files.** The branch is unmerged in all four states, so a second agent branching off the default branch would collide at merge instead of at pick time. `Ready to merge` is the one that looks safe and isn't — the work is finished, and the branch is still out there. `Triage`, `Waiting for input` and `Ready` hold nothing, being the three with no branch behind them: two `Ready` issues naming the same file are both genuinely pickable, and whichever is claimed first locks the other out at that moment rather than in advance.

A queue that stalls because a finished PR is waiting on a human is telling you something true. Unblock the human; don't model the branch as though it had landed.

## Claiming

Under GitHub, claim with one command rather than writing the steps out:

```bash
<claim-task-skill-dir>/task-queue claim <issue> --profile "$profile" --session <session-identity>
```

Add `--review` to claim a `Needs review` visit into `Under review`. It validates the session,
requires the live Queue and `transition.claimable: true`, then runs steps 1 to 4 below and the
**Rejected generation-ref protocol**, converging Claim on a loss exactly as they describe. Only a
422 from the refs API counts as a rejection, and it runs the protocol at most three times. Claude
Code cloud's proxy refuses that API outright, so on any other refusal it pushes the ref with a
create-only lease from the current directory when that is a checkout of the repository. Only a
push that creates the ref is a win: a lease refusal, or a push git accepts because the ref already
exists at that commit, is a rejection too. It exits 0 on a win, 3 on a loss or an unclaimable
visit, 4 when the issue is held in your name but the ref could not be created, and 1 on a failure,
and prints one line with the generation, the ref, and the path of a JSON file holding the
settlement and replay. On exit 4 the claim is yours and nobody else will take it until it goes
stale, but don't work until the ref exists. Rerun the same command with `--resume` to retry it: it
skips the claim writes, refuses unless replay shows your session holding the active generation, and
then creates the ref exactly as above. Don't create the ref by hand; if `--resume` can't either,
report the held claim to the steward. `--resume` is only for the exit-4 `held-without-ref` case,
when the ref doesn't exist yet. It reads an existing ref as a disagreement and exits 1 with "do
not work or review", even for the session that holds the generation (where the ref can't be
created at all, as in Claude Code cloud outside a checkout, it exits 4 again instead), so don't
rerun it after it has created the ref or use it to reload a claim you already hold. When you can't
tell whether an earlier run created the ref, read the ref first and run `--resume` only if it is
missing: `gh api repos/<owner>/<repo>/git/ref/heads/claude/<issue|review>-<n>-<generation>`, where
only a 404 means missing. If it exists and you never saw that run exit 0, or its `--out` file
record `outcome: won`, treat it as the disagreement: don't work, and report the held claim to the
steward.
The rest of this section is what it does, and the procedure under Linear.

Read [references/claim-protocol.md](references/claim-protocol.md) before you write any cycle intent or activation yourself (every Queue move into `Ready` or `Needs review` that `task-queue claim` or `task-queue handoff` doesn't make for you, such as a release, a stack continuation, or a repair), when you claim without `task-queue claim` (Linear, or a step a skill sends you to), and when a ref is rejected (its **Rejected generation-ref protocol**). <!-- include: references/claim-protocol.md -->

## Finishing, and review

Under GitHub, hand off with one command once the draft PRs are pushed:

```bash
<claim-task-skill-dir>/task-queue handoff <issue> --pr <number> --profile "$profile" \
  --session <session-identity> --note-file <file> --touches "<paths>"
```

Repeat `--pr` for every PR in the stack. It refuses unless replay shows your session holding the
active `In progress` generation and every PR is open and either names the issue (a closing keyword
or a `claude/issue-<N>` or `claude/work-issue-<N>` branch) or is stacked on or under a PR in the
list that does. It then writes
`Touches` (omit `--touches` to leave them, pass `""` to clear them), posts the note with the
profile's prefix, and runs the clear, intent, Queue write, activation and projection clear
described next, in that order. It ends with a replay that must show an unheld, claimable `Needs
review` visit, and prints one line with the new generation and the path of its JSON file.

Open the PR as a draft, then append `"$comment_prefix <!-- claim-clear:<state>:<generation> -->"` for the work
visit under GitHub, or render a Linear Claim event with the work state, work generation, and empty
value. Append the pending review intent from the active predecessor, set `Queue: Needs review`,
then append its activation. Only the earliest activated sibling becomes the next review
generation. Clear the GitHub Claim projection after the scoped clear. A delayed work clear remains
scoped to the old work generation, so it cannot erase a reviewer in the new generation. **Don't
review your own work** — leave it and pick something else.

Under GitHub, clear that projection with
`"${issue_fields_command[@]}" clear --profile "$profile" --issue "$issue" --field claim`; never clear the
whole values collection or pass a raw field ID.

The scoped clear and the state say different necessary things: the old work visit has no holder, and the issue is ready for a reviewer. The field projection should be empty in `Needs review`, but a delayed projection write never changes authority; replay of the selected review generation repairs it.

Reviewing is a claim like any other, and "like any other" means **run all four steps above** with
`Under review` as the `<state>`. Pass the complete normalized live issue set to
`<claim-skill-dir>/task-queue next --queue "Needs review" --reviewer <review-session-identity> --runtime <cloud|local>` and
claim only its selected issue, then run the review. Before selection, include the live
`stack_ancestors` derived from PR owners, normalized `implementation_authors`, and `runtime_target`; the executable
derives self-review exclusion by exact membership and caller-supplied `review_excluded` is ignored.
A review nobody has claimed holds no files against another review pick; a claimed one
(`Under review`) still does. Each review commits only to its own PR branch, so overlapping reviews
collide at merge rather than in a shared tree. Two reviewers picking from the same snapshot can
therefore each claim one of two overlapping issues; accept that, since the cost is a merge
conflict. Stack ancestry still keeps a descendant behind its bottom owner. The exclusion also prevents self-review. `In progress`, `Under review` and
`Ready to merge` keep their locks, and the executable applies the same blocker, priority, and
tie-break rules as the default `Ready` selection. During
active stack continuation, `--prefer <issue>` may put the next owner first only when its normalized
record is fully eligible; otherwise the command falls back to canonical priority order. Skipping
the marker is what makes the next paragraph false.

The `<state>` in the marker is what keeps this honest: your tie is with other reviewers, not with the agent who did the work and whose `In progress` marker has been on the issue since it started. And a lost review claim leaves `Queue` alone like any other, because the winner is moving it to `Under review` too. Putting it back to `Needs review` would be worse here than on the work path: that state is the unlocked pool, so it advertises a live reviewer's issue as free.

**Reviewing and fixing are one claim, not two.** The reviewer runs the whole loop — review, address the findings, re-review — until a round comes back clean, then appends a scoped clear for the review generation, sets `Ready to merge`, and clears the field projection. That's why there's no `Changes requested` state: "the reviewer found something" is the exit condition of a round, handled inside the loop, and no other agent ever needs to see it. A state nothing rests in is noise on the board.

If the reviewing session dies mid-loop the issue sits at `Under review` and the stale-claim rule below takes it. That rule covers the two states an agent holds while working, `In progress` and `Under review`, and only those. `Needs review` recovers differently — it is nobody's claim, so the next reviewer simply takes it from the pool — and `Ready to merge` deliberately recovers not at all, because it is waiting on a human rather than stalled.

## Reclaiming a dead task

Read [references/reclaim.md](references/reclaim.md) before releasing or reconstructing a held task whose session went quiet; it owns the two-hour activity rule. <!-- include: references/reclaim.md -->

## Writing `Touches` well

This is where the system is won or lost, and it's a triage job rather than something you can infer while working.

GitHub writes the configured text field. Linear passes every current path with repeated
`--touch` arguments to `<stewardship-skill-dir>/linear-adapter event --kind touches`; use
`--empty-touches` for an intentional empty array. The latest valid event in server order is
authoritative.

**Name files, not directories, wherever you can.** Two issues in `scripts/checks/rules/` editing different rule files are genuinely independent. Glob the directory and you invent a collision that serialises work that could have run side by side.

**Don't list docs.** Every PR in a busy repo touches the same changelog or notes section. Put it in `Touches` and nothing ever runs in parallel. Append-only prose conflicts textually and resolves by keeping both paragraphs; source conflicts semantically. Only the second is worth a lock.

**No brace expansion.** `rules/{a,b}.mjs` splits at the comma into fragments that match neither file. List the two files.

A trailing `/**` or `/*` is stripped, and the rest is matched as a path prefix on segment boundaries — so `packages/core` reaches `packages/core/x.ts` and not `packages/core-web/x.ts`.

## Priority

Priority is set at triage, not by the agent picking work up. If something is unset it sorts last, so forgetting to set one can't promote a task to the front.

What decides it, roughly in the order it applies: what unblocks the most goes first; a narrow `Touches` beats a broad one, because a broad one stops everything else; a check that's green but blind outranks new surface; a decision outranks the code it gates; anything with a real expiry outranks anything without one.

Four buckets can't express a full sequence, and that's accepted rather than overlooked. The dependency graph carries the important half — "what unblocks the most goes first" *is* the `Blocked by issue` edges, and those are enforced hard, so what priority decides is only the order among issues that are all genuinely pickable right now. Getting that order wrong costs throughput, not correctness.
