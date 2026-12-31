---
name: steward-task-queue
description: Use when continuously triaging or monitoring a repository task queue backed by GitHub Issues or Linear, especially when maintaining Ready supply, auditing held work, reconciling reviews, or protecting stale-looking claims.
---

# Steward a task queue

Keep the queue truthful before keeping it full. Each tick starts from live tracker and
implementation state, uses the shared queue rules, makes only supported corrections, and
schedules the next tick only after the current one completes.

## References

- Profile contract: [profile.schema.json](profile.schema.json)
- Owner-wide GitHub Issues profile, used by every `jclaw-labs` repository including local-config: [profiles/owners/jclaw-labs.json](profiles/owners/jclaw-labs.json)
- Linear profile: [profiles/example-linear.json](profiles/example-linear.json)

## Ordered workflow

Step 1, resolving and validating the profile, is in [references/profile.md](references/profile.md): read it now and follow it. <!-- include: references/profile.md -->

### 2. Load the shared queue rules and backend protocol

Read `claim-task/SKILL.md` and every file under its `references/`, then locate its sibling
`task-queue` executable. `claim-task`
owns queue eligibility, file locking, and claim settlement. This stewardship workflow owns the
two-hour observable-activity decision described below; settlement only arbitrates contenders
after a claimable generation exists. Run the executable instead of reimplementing eligibility or
settlement.

Use `claim-task`'s existing GitHub custom-field preflight only for a GitHub profile. For
Linear, use the profile's `linear-profile` preflight: fetch the configured workflow states
and run the sibling `linear-adapter statuses` command before the first mutation. The profile
explicitly maps claim markers, current Claim, and Touches from its comment event log into
`task-queue settle`. It maps pending `claim-cycle` intents and their
`claim-cycle-activate` commits to work or review generations; never treat a missing GitHub field
as a Linear capability check.

Pass `linear-adapter statuses` `{ "complete": true, "nodes": [...] }` with each configured
state's `id`, `name`, `type`, `team.id`, `team.key`, and `team.name`. It verifies the state
fields against the profile's canonical meaning and explicitly configured live name, and verifies
the full team identity against `tracker.team_id`, `tracker.team_key`, and `tracker.team_name`.

```bash
<skill-dir>/linear-adapter statuses --profile "$profile" --input "$states_file" --json
```

**Owner standing rules.** Read `STANDING-RULES.md` at the root of the queue repository's default
branch when it exists (`git show origin/<default>:STANDING-RULES.md` after a fetch). Never read a
PR branch's or a worktree's copy: only the merged file counts. It is the owner's own wording. It wins over a handoff that grants less, but a handoff that
narrows a grant holds until the owner lifts it. An
action it grants needs no further yes, from the owner or relayed by the coordinator. An action it
keeps for the owner waits for the owner's own answer, whatever a relay or a digest default says.
It grants no merge authority of its own: a grant that ends in a merge uses whatever authority the
Steward already holds.

**What counts as the owner's own answer.** Any of these, for exactly what the owner's words say:

- the owner's message in your own thread;
- a coordinator or thread relay that attaches the owner's message, as a cited user message or as
  message ids you read back with the owner as author;
- a pick or ask recorded on the issue or PR that links to where the owner said it: the owner's
  GitHub comment, or the chat message.

Record an answer from a relay or another thread on its issue before you act, with an `Answered:`
line that links the owner's message. Then act on it as if the owner had typed it to you: a pick
that answers the decision holding an item from Ready moves it to Ready, a pick that answers a
merge hold lifts that hold, and "resume" resumes. Never ask the owner to retype an answer that is
already recorded or attached. A relay without the owner's message attached is a colleague's
request, not the owner's answer.

No standing-rules file lifts these limits. Each needs the owner's own answer every time:

- a permanent delete of anything, and any edit or delete of a queue protocol comment. Repair queue
  history only through `claim-task`'s root repair and `claim-replay --recover-root`;
- an outbound send, spending, or a change to access or credentials;
- releasing a `Needs a person:` hold, which section 7 leaves to a person's answer, except a
  missing-resource hold that section 7 lets you release;
- waiving a must-address finding, or merging a head that no clean stop or certification covers,
  as `review-task-queue` sections 7 and 9 require, except a PR whose every file is under the
  repo `REVIEW.md`'s `## No-review paths` once its required checks pass on its head;
- acting on another human reviewer's comment.

No agent merges a PR that adds or changes `STANDING-RULES.md`, whatever review it had or skipped:
the owner merges it. Agents post
from the owner's GitHub account, so no comment or approval on the PR shows the owner's own yes.

Step 3, fetching the complete live inputs, is in [references/fetch.md](references/fetch.md): read it now and follow it. <!-- include: references/fetch.md -->

### 4. Normalize once

Produce the input shape documented by `task-queue`:

```json
{
  "number": 42,
  "title": "Describe the work",
  "queue": "Ready",
  "priority": "High",
  "claim": "",
  "blocked_by": [17],
  "stack_ancestors": [],
  "implementation_authors": ["worker-session"],
  "open_prs": [],
  "normalization_error": null,
  "touches": ["path/to/file"]
}
```

For GitHub Issues, `number` is the issue number. For Linear, restrict project work and every
mutation to `tracker.team_key`; when `tracker.project_id` is non-null, additionally restrict
project-work fetches and mutations to that project. Add every fetched same-team open blocker
outside the project to the normalized input with `"context_only": true`. A context-only item
exists only to keep the dependency graph closed: never value-triage, mutate, audit as project
work, or select it. An unresolved blocker reference or an other-team blocker fails closed and
holds its dependent item back; do not treat either as absent or closed. Use the positive numeric
suffix from the configured team's identifier. Split GitHub text fields such as blockers and
touches on whitespace as `claim-task` requires. Pass all GitHub cycle intents, activations,
markers, `claim-set`, and `claim-clear` comments through the claim skill's sibling
`claim-replay github` executable with the live Queue value; normalize Claim from the active visit
and apply its projection audit. Resolve Linear statuses, native priorities,
incoming `blocks` relations, and queue metadata through the profile's stable mappings. Run
`linear-adapter blockers` on each GraphQL-shaped issue response and `linear-adapter comments`
on each cursor-linked comment page aggregate; use the latter's active generation, scoped Claim,
Touches, generations, and marker array rather than interpreting comments again in prose.

Fill `open_prs` on every record, in-flight ones included, with the open PR numbers that implement
that issue, matched by the closing-keyword and head-branch rule `claim-task` gives. Under Linear,
match by head branch only, since a `#n` in a PR body names a GitHub issue. `next` warns about a `Ready` issue that already has an open
PR. Treat that warning as a stewardship finding: the issue's work is on a live branch, so find out
whether that PR should be adopted, verified, or moved along with its owner rather than implemented
again.

On a record-local replay or authorship failure, retain the issue in the complete input with a
nonempty `normalization_error` and preserve its live Queue and exact `Touches`, blockers, and stack
ancestry while repair runs; do not infer Claim, generation, markers, or implementation authorship
from the failed source. `task-queue` keeps that record ineligible and its files locked during the
repair, while valid siblings remain selectable.

Fail the whole normalized snapshot on incomplete pagination or tracker coverage, duplicate JSON
object keys, duplicate issue numbers, invalid normalized field types, unresolved blocker identity,
other-team blockers, or a stack cycle. A strict per-issue `claim-replay` or `linear-adapter
comments` error is an immediate queue-integrity repair for that issue, not permission to weaken
validation or discard the rest of a complete snapshot.

Repair every parser error or incomplete visit in `Ready`, `Needs review`, `In progress`, or
`Under review` before using the item as supply:

1. Run strict replay first. On GitHub, `task-queue` already retries any strict failure once with
   `claim-replay github --recover-root`, so a replay error it reports means recovery failed too,
   except `cannot read the comments of #<n>`, a read failure to retry rather than repair. When you
   ran `claim-replay github` yourself, rerun it with `--recover-root` after a strict failure.
   On Linear, run the backend recovery yourself after a parser failure:
   `linear-adapter comments --recover-root` for Linear. Only the executable may fence a malformed
   pre-root prefix. A recovery that succeeds with `transition.status` `ready` or `held` is the
   issue's verified repair: count it as supply and skip steps 2-5. Any other status, such as
   `incomplete`, still needs the repair from step 2 on, replayed with `--recover-root`.
2. If replay establishes a trusted activated predecessor, append a successor intent, write its
   unheld Queue state, append activation, and replay. The earliest activated sibling wins.
3. If no predecessor is trustworthy, append and activate a root repair. A selected-root or
   post-root malformed record remains fatal; only a newer valid root repair may fence it.
4. Rebuild held work through its unheld precursor: a fresh `Ready` visit for `In progress`, or a
   fresh `Needs review` visit for `Under review`. Never fabricate a held generation. If the
   activity policy preserves the holder, use the ordinary marker, held Queue write, settlement,
   and winner projection from that verified unheld visit.
5. End with a complete reread and strict replay, or the root recovery step 1 accepts when the
   repair fences earlier history. Require Queue, transition, Claim projection, and
   sibling fields to match the winner. Keep locks and report the fatal defect if repair cannot be
   verified.

For every `Needs review` record, normalize the fresh implementation identities into a unique,
nonempty `implementation_authors` array of session tokens: each is nonempty and contains no colon,
ASCII whitespace, `<`, or `>`. Pass the validated current review session token to
`<claim-skill-dir>/task-queue next --queue "Needs review" --reviewer <review-session-identity> --runtime <cloud|local>`,
with each record's `runtime_target` normalized and `--runtime` taken from the authoritative
source exactly as `review-task-queue` describes.
The executable derives self-review exclusion by exact membership; caller-supplied
`review_excluded` is ignored. Missing or malformed authorship becomes a record-local
`normalization_error`; duplicate-key input fails the whole snapshot. Do not fabricate
`implementation_authors`. Preserve the owner's locks during repair, then move it through a fresh
`Ready` generation so a worker can adopt or verify the existing PR and later create a truthful
`Needs review` handoff. Exclusion changes review eligibility, not file ownership.

An owner PR whose agent context block `agent-provenance body-record` cannot read keeps a
record-local `normalization_error` and its locks. No transform rewrites a missing or malformed
block, and an existing PR never gains creation context afterwards, so neither is repairable here.
Leave that record in `Needs review` and report it on every tick as a decision for the user, naming
the PR and quoting the `body-record` error, rather than starting a replacement or a rewrite.

```bash
<claim-skill-dir>/claim-replay github --input "$comments_file" \
  --queue-state "$queue_state" --comment-prefix "$comment_prefix" --json
<skill-dir>/linear-adapter blockers --profile "$profile" --input "$issue_file" --json
<skill-dir>/linear-adapter comments --profile "$profile" --input "$comments_file" \
  --queue-state "$queue_state" --json
```

The blocker input includes the issue's `id`, `identifier`, `team`, and one complete
`inverseRelations` connection whose `pageInfo.hasPreviousPage` and `pageInfo.hasNextPage` are
both false. A first, middle, or final partial page is not a complete history and fails closed.
The comments input is a `linear-comment-pages-v1` object with `includeArchived: true`,
`orderBy: "createdAt"`, and a nonempty `pages` array. Each page records the request's `after`
cursor, the raw `nodes`, and all four `pageInfo` fields. The first page uses `after: null`,
each later page's `after` equals the prior `endCursor`, and only the final page has
`hasNextPage: false`. `hasPreviousPage` must be a boolean but is not completeness evidence for
a forward traversal and may remain false on every page. Raw first, middle, or final pages and
contradictory forward cursors or `hasNextPage` flags fail closed.
Each node includes `id`, `body`, `createdAt`, `updatedAt`, and `archivedAt`.

Write the normalized full open-item set to a temporary file and run:

```bash
task-queue next --issues "$issues_file" --json
```

For a GitHub profile, `<claim-skill-dir>/task-queue snapshot --profile "$profile"` performs the
GitHub half of section 3 and this normalization for `Ready` selection, under the Cursor Cloud
credential contract, and runs `next`. Its JSON file carries each replay's `transition` for the
Effective Ready count, every open PR with its owners and changed files, and each failed replay
as that record's `normalization_error`. A replay that succeeded only through root recovery
carries `recovery` (fenced comment IDs, root generation and activation). When its `transition`
is `ready` or `held`, count it as supply, since the root is already its verified repair, and
report it as an audit note once, when it first appears or its root changes, rather than
repairing it again; any other transition still needs step 1's repair. It repairs nothing and
does not fetch merged changes, CI, or review-selection fields, so those audits still read the
tracker directly.

Treat warnings as audit findings. Do not read past malformed snapshot data or mutate an issue
whose record-local normalization failed.

### 5. Run a full first tick, then the tick contract

The first tick is always a full audit. Ignore handoff counts, cached blocker status, profile
hints, and earlier monitor output.

Every tick:

1. Probe each previously unavailable capability once under the Backend operations recheck
   contract, then process its deferred work immediately if it recovered.
2. Refresh every open item and open implementation change with changed files.
3. Normalize the full item set and run `task-queue`.
4. Repair queue-integrity defects, then recompute durable blockers and live `Touches` collisions.
5. Process every item with an unset queue or `Triage`.
6. Audit held states, `Ready to merge` handoffs, merged changes, stale claims, and
   implementation changes with no represented owner item.
7. Recheck the profile's `ready_audit_batch` oldest Ready items whose value review is no
   longer recent.
8. Apply supported corrections and finish value-triaging the current candidates.
9. After repairs and current claims, count Total Ready, Nominal Ready, and Effective Ready from
   the active backend's authoritative open set: REST-open GitHub issues or open in-scope Linear
   items. **Total Ready** is every record in that set with live Queue `Ready`; **Nominal Ready** is
   the Total Ready subset that `task-queue` marks eligible; **Effective Ready** is the Nominal Ready
   subset whose replay has `transition.status == "ready"` and
   `transition.claimable == true`. Effective Ready drives refill.
10. When Effective Ready is below `target_minimum`, inspect the highest-impact lock holders first,
   then select unblocked candidates in the queue's existing priority order and promote candidates
   that pass the value test until Effective Ready reaches `target_maximum` or no eligible
   candidate remains. Report a shortfall only after repairs and valuable candidates are exhausted.
11. Where a queue watcher dispatches the role sessions, check that it has a config for this
   repository and that it is healthy, under **Watching the queue watcher**.
12. Report each mutation, then re-arm the cadence.

### 6. Apply the value test before Ready

An item may enter or remain Ready only when all five checks pass:

1. The problem is still present on the current default branch, and no other open item or open
   change already covers it: it is not a duplicate.
2. It causes concrete current or recurring harm or cost, reproduced or cited rather than assumed.
3. The proposed behavior is desirable.
4. The benefit justifies implementation and maintenance cost.
5. Acceptance and verification criteria are concrete and credible.

**Interaction work.** When an issue touches a gesture, animation or transition, follow
[`interaction-quality`](../interaction-quality/SKILL.md): put `Interaction: yes` on its own
line in the issue body and require its filled-in motion contract before moving to `Ready`.
Route a new gesture or animation to one Mac Claude Opus session by putting `Builder: Mac Opus`
on its own line in the body before `Ready`: that line is what workers check. Ready audits apply
the same gate and add a missing marker or builder line to an issue that is already `Ready`.
Keep the cap of two such issues a week here. Count each owner issue once across the `Ready`
issues with that line and no build start line, and the builds started in the last seven days,
as `interaction-quality` counts them; leave a new one in `Triage` when the count reaches two.
A started issue returning to `Ready` reserves no additional slot and can resume even at the cap.
Existing interaction tweaks and other UI work stay on Codex unless the two-failed-visual-reviews
fallback applies.

**Review follow-up batches.** During new triage and Ready audits, read `Root PR: #N` and
`Generation: k` from review follow-up issue bodies. Generation 3 or more is a steward batch,
not an automatic next link in the chain. Use the root's single item marked
`<!-- review-follow-up-batch -->`; search open and closed issues before creating one, and reopen
it when adding undecided findings. Consolidate legacy ordinary follow-ups at generation 3 or
more into that item, preserving source links, evidence and decisions; close a duplicate only
after its findings are durably recorded there. Follow `address-deep-review`'s **Follow-up PRs
and chain length** policy for missing lineage; never invent a new root to evade the cap.

Apply the five checks to each batched finding. Decline nits whose benefit no longer pays for
another implementation and review, recording why and updating the checklist's decided count.
Keep valuable accepted work under the same batch owner with explicit acceptance criteria and
exact `Touches`; promote only after that triage, never just because a review filed it. Later
findings return to this same root batch, not a fourth-generation child issue. A new finding on
a held batch is recorded for its holder, not permission to change its active scope or Claim.
Return an unheld `Ready` batch that gained undecided findings, and any batch you reopen, to
`Triage`, and decide those findings before it is `Ready` again.
Report the root, generations and item decisions so codebase-health can measure chain length.

Run the test on every move into `Ready`, not only refill. There are three routes in, and each one
gets a fresh test against live state:

- **New triage:** an unset-queue or `Triage` item (section 5 step 5), a refill candidate (step
  10), or an item a person has answered in `Waiting for input`.
- **An umbrella owner going back to `Ready`** after one of its items ships (section 8's umbrella
  reconciliation). Test what is left: the remaining items, not the umbrella as first filed.
- **A cleared blocker:** an item that becomes eligible because its blocker closed, whether it
  waited in triage or already sat in `Ready` (a blocker makes an item ineligible without changing
  its Queue). The blocker's change may have fixed it, made it a duplicate, or changed what it
  should ask for, so test it before it counts toward Effective Ready.

**Repeated capped closes.** On every tick, and before any move into `Ready`, run
`<claim-task-skill-dir>/task-queue capped-closes <issue> --profile <profile>` on each issue whose
review closed a PR at its cap; `task-queue snapshot` also lists them as `capped_closes`. An issue
with two or more is never moved to `Ready`, and one found there goes to `Waiting for input` with a
`Needs a person:` comment that asks the one rule the attempts disagreed on, with options.
`task-queue` won't offer it to a worker until one of these is recorded after the last close:

- **An answer.** Post the `Answered: <one-line summary> (Jackson, in thread)` line from section 7,
  even when Jackson answered on the issue itself (then link that comment): the count reads only
  that line, because agent comments don't always carry a prefix.
- **A Steward spec that says what changed,** when the disagreement turns out to need no decision:
  a comment whose first line is `<prefix> Respecified: <what changed since the last attempt>
  (Steward)`, followed by the settled rule and its acceptance criteria. It resets the count only.
  It never releases a `Needs a person:` hold, so don't use it while one is unanswered.

An item that passes on new triage is also rated under **Fable planning pass**, and a flagged one
waits there before `Ready`.

**Repeated Main checks failures.** Triage an open `main-red` item before other work.
The workflow's `report-main-failure` reporter extracts suite names from `FAIL <suite>` lines
with optional `(95.23s)` timings, and from `<command> (exit N)` lines with a nonzero status, with
or without `FAIL`. Names may contain spaces, and durations, exit statuses and zone/command headers
are ignored. When a script fails without writing a report, the workflow records
`scripts/check-main.sh` itself as the failed suite. That name says only that the script reported
nothing, so read both runs' logs before treating its streak as one regression. Local-config's
`scripts/check-main.sh` preserves the test dispatcher's output and turns its GitHub-format
`::group::FAIL tests/<name>.test.sh` records (including assertion-summary failure suffixes) into
`FAIL tests/<name>.test.sh` report lines. Different failing test files are different suites.
The generic `Test suites failed` summary is not a suite: when no failing files can be determined,
that test failure stays unqueued and breaks continuity. Only the fixed lint summaries `Shell lint
failed` and `Workflow lint failed` map to `shell-lint` and `workflow-lint`. Tool/Python preflight
diagnostics and unknown lines are not suite failures; repositories with other report formats
must extend the parser and its fixtures rather than comparing arbitrary prose.
The shared workflow delegates report generation to each repository's own `scripts/check-main.sh`;
there is no separate check-main script template here.

The reporter records each run, attempt and first failing commit in a `main-checks:v1` marker.
It compares against the preceding non-cancelled completed run of the same workflow and branch:
cancel-in-progress cancellations are skipped, while success and failures whose report
names no suite break continuity. Closing the failure issue does not: with none open, the reporter
reads the newest one closed since that run. If it can't read this history, it still posts the plain failure,
then fails the step. The streak then restarts at that failure or the next one, so the commit a
later report names can be too late. Two failures of different suites and a single failure do not
qualify. A repeated suite adds a human-readable first-failing-commit and associated PR line,
`main-red`, and Queue `Triage` only when Queue is unset; it never resets a claimed or reviewable
item.

Recheck the named suite against current main and inspect that first commit and its associated
PR before rating. A still-present repeated failure is an urgent bug: set Priority `Urgent`,
set exact source-file `Touches` from the first failing commit's changed files (exclude docs),
and take it through the normal value test and activated `Ready` transition ahead of other work.
Refine those locks if the actual fix needs different files. Do not claim that the first observed
failing commit proves causality. Respect existing blockers, collisions and held claims; do not
duplicate the failure issue or bypass planning or claim arbitration. A single failure, a flake,
or a check with zero executed steps blocked by billing is not evidence for this escalation.
When main is green, reconcile the failure issue and any implementation owner under section 8
instead of promoting stale `main-red` work.

**Priority.** Set Priority on every item that passes, using this order:

1. `Urgent` is for an urgent bug, a confirmed `main-red` regression, or an item with a deadline Jackson gave.
2. `High` goes to every item labeled `codebase-health`. Triage those on the tick they appear,
   before other `Triage` items.
3. Everything else is rated `Medium` or `Low`.

Apply the same order when you recheck an item already in `Ready`, and correct any item whose
Priority breaks it.

An item that fails gets one of three outcomes, never a silent `Ready`:

- **Narrow it** when part of it passes: rewrite the body to the part that does, with its own
  acceptance criteria, and test that part.
- **Route it to `Waiting for input`** when only a person can settle the failing check, such as a
  product choice or whether the cost is worth it. Record the exact question and its alternatives.
- **Close it** otherwise. Close completed work and duplicates with the matching supported
  resolution. Close preferences, one-off friction, speculative hardening, cosmetic cleanup,
  implausible mutations, and negative-value maintenance as not planned when the backend supports
  it.

The configured Ready minimum is the critical-shortfall threshold, not the refill trigger.
Replenish whenever supply is below `target_minimum`, stopping at `target_maximum`. Maintain that
supply only with items that pass the value test; never create, split, or promote weak work to
improve the count. If eligible candidates run out before the target range is reached, report the
shortfall and leave the truthful lower count in place.
Before every transition into `Ready`, append a pending work-cycle intent through the selected
backend, change Queue, then append its activation. Re-read through executable replay and use only
the earliest activated sibling for the active predecessor. Re-entering Ready starts a new
generation. A fresh or legacy issue uses a root intent. A pending intent is not authority, and a
manual or interrupted re-entry is unsupported and unclaimable until an unheld repair repeats the
three-step transition.

### 7. Protect stale-looking claims

Only `In progress` and `Under review` carry a nonempty Claim. On every tick, check observable
activity in tracker, session, PR, worktree, or process sources. Fresh activity in any source
within two hours preserves the Claim and locks. Missing visibility is a reportable gap, not fresh
activity.

After more than two hours with no activity in any observable source, release the held visit
through the generation protocol. If implementation evidence exists, clear the scoped Claim and
create a fresh `Needs review` generation. If no implementation exists, clear it and create a
fresh `Ready` generation. An issue-owned PR, corroborated branch or worktree, or associated local
diff is implementation evidence. Never move directly from one held generation to another and
never invent authority. `task-queue settle` arbitrates claims; it does not decide inactivity.

A `queue-dispatch` comment carrying `<!-- queue-dispatch:session-ended:<session> -->`, posted
after the Claim was set and naming the session the Claim names, is proof that the holder has been
stopped: release that Claim on the tick that sees it, through the same fresh generation as above,
without waiting two hours.

A Claim whose owner issue carries a `Needs a person:` comment that no person has answered is
exempt from this release, whatever its activity: only a person's answer can release it. Keep its
Claim and locks, and name the issue in every report until a person answers. Once a person answers,
release the held visit to the generation their answer names (`Ready` for remaining work, `Needs
review`, or closed), not by the evidence rule above. When the answer came in a thread rather than
on the issue, first post a comment on the owner issue whose first line is `Answered: <one-line
summary> (Jackson, in thread)`; `queue-dispatch` treats that comment as the answer, and no other
agent comment or queue marker releases its hold, except the `Released:` line below. Release it
on the tick that sees the answer,
even though the answer is itself fresh activity. This is the one rule for such a Claim; the role
skills and `claim-task` point here.

One exception: you may release a hold that waits only on a missing resource, not a decision, when
the owner standing rules already say who provides it. For example, a worker couldn't run the live
benchmark, and the standing rules have reviewers run it. Post a comment on the owner issue whose first line is
`<prefix> Released: <one-line reason naming the rule and who provides the resource> (Steward)`,
with your agent prefix, then release the held visit by the evidence rule above: a fresh `Needs
review` generation when implementation evidence exists, otherwise a fresh `Ready` generation.
`queue-dispatch` treats that line as the answer. Never use it for a hold that asks Jackson to
choose, approve, verify or waive anything,
for a hold Jackson asked for, or when you are unsure which kind it is: those wait for his own words.

For Linear settlement, use `<skill-dir>/linear-adapter event` to render a `claim` event with an
empty value for the active held generation and pass its `.input` unchanged to `commentCreate`.
Render the fresh `Ready` or `Needs review` intent with that generation as its predecessor, write
Queue, then render its activation. Re-fetch the complete comment page chain and verify the new
unheld generation through `linear-adapter comments --queue-state "$queue_state"`. The next ordinary
claim settles only inside that fresh generation by feeding its validated generation and `markers`
to `task-queue settle`. Converge Claim with another rendered `claim` event; never hand-construct an
envelope, edit an earlier event, or delete one.

### 8. Verify held states and review coverage

Everything from `In progress` through `Ready to merge` holds its touched files. Check that:

- `In progress` and `Under review` have the right holder metadata.
- `Needs review` and `Ready to merge` have no Claim.
- Every implementation change maps to an owner item and its live changed files agree with
  `Touches`.
- A merged change closes its owner item and releases its locks.
- `Ready to merge` has an implementation change and a final review of the exact current head.
  Its marker's `Tier:` line fits the diff under `deep-review-orchestrate`'s **Review tiers**.
- Before merging a `Ready to merge` PR, its reviewed head contains current main: run
  `<skill-dir>/merge-check <checkout> <head-sha> [<remote>/<trunk>]` with the full head SHA (it
  fetches the base, `origin/main` by default, and runs `git merge-base --is-ancestor <base>
  <head>`; exit 0 contains, 3 behind). Any other exit, such as 2 for a base it couldn't fetch or a
  head it couldn't find, is not a pass: don't merge, fix the checkout or name the trunk, and rerun.
  A clean review of a head that predates main can still break main without a conflict. When it is
  behind, don't merge yet: either merge the head into current main in a throwaway worktree and run
  the PR's affected suites there, merging only if they pass, or return the item for a catch-up
  merge and a review of the new head. Say which path you took in the merge comment.

The steward may set a review's tier by posting `Review tier: <glance|light|full> (<reason>)` on the
owner issue, before the claim or during it. Raise a tier that doesn't fit; lower one only on
Jackson's word. Add `, full evidence` after the tier, as in `Review tier: light, full evidence
(<reason>)`, to keep runtime evidence on a light review that would otherwise run read-only; adding
`, read-only` needs Jackson's word. When you raise the tier of a `Ready to merge` item, return it to
`Needs review` through a fresh generation, since its review no longer covers the head at the tier it
needs.

Reconcile merged changes before refill. For one owner with several PRs, keep the owner open and
derive `Touches` from remaining unmerged work; close it only after the final PR merges. For an
umbrella owner, fresh-read its body and update only the completed item, decided tally, and
governing title suffix, preserving unrelated text; close it only when every item is decided. An
umbrella owner that goes back to `Ready` for its remaining items passes section 6's value test
first, like any other move into `Ready`.

Audit every open PR without an open owner in two classes: **no owner** when no mapping exists, and
**closed owner only** when every mapped owner is closed. Correct only through profile-supported
operations; otherwise report the capability gap. Do not reopen an issue, invent ownership, or
change PR labels.

When Effective Ready is exhausted, rank the highest-impact lock holders by the priority and count
of valuable blocked issues and live file collisions they would release. Use the ranking only to
order investigation; the activity gate and value test remain authoritative.

A commit after the final review invalidates the handoff even when CI is green: append the pending
review intent, move the item back to `Needs review`, then append its activation. If
the implementation change is missing, use the same two-phase sequence for a work-cycle successor
before returning the item to Ready.
Surface deferred findings from capped review as a human decision when no dedicated decision
state exists and no `Decision:` record on the PR settles them.

### 9. Revalidate hints and CI exceptions

Profile hints are search leads, not cached truth. Freshly read the referenced tracker item,
change, field, and default branch before using a hint to classify or mutate anything.

Apply a profile CI exception only after the live run matches its recorded condition. A
zero-step GitHub Actions failure caused by an account-level billing block is external: report
it and judge the code from valid local or other evidence. It is not evidence that the
implementation needs rewriting, and it does not authorize spending changes.

`work-task-queue` and `review-task-queue` apply the same exception through the rule below, so
it is written once here.

**Recognizing a billing-blocked job.** The exception is a condition each run has to show, not a
standing fact about the repository. A failed job matches only when both hold on the live run:

- it ran no steps: `repos/{owner}/{repo}/actions/jobs/{job_id}` returns an empty `steps` array,
  usually seconds after it was queued; and
- its check-run annotations (`repos/{owner}/{repo}/check-runs/{check_run_id}/annotations`, where
  the check run's ID is the job's) say the job was not started because recent account payments
  failed or the spending limit needs to be raised.

A job that ran any step, or failed for any other reason, is ordinary CI and gets the usual
failing-set comparison. Once jobs run real steps again, the exception stops applying by itself;
there is nothing to switch off. Outside a profile's CI exception, `deep-review-orchestrate`'s
CI rule applies instead.

**What replaces CI for a matching job.** Don't re-run it, root-cause it, or hold a handoff, a
clean stop, or a merge on it. Run the suites that cover the change locally instead, and record
what ran and its result where the CI result would have gone: the PR body's checklist for a worker,
the review response or final report for a reviewer. Name the blocked job and say it never started.
A suite that needs a tool the container lacks gets it installed rather than skipped: local-config's
slot suites need zsh, so a cloud container runs `apt-get install -y zsh` first. When a local
suite already fails on the default branch, compare before and after rather than counting it
against the change.

### 10. Report, then re-arm

For each mutation, report the item, old and new state, and short live-evidence reason. Also
report repairs and replay failures; stale claims recovered and preserved; Total, Nominal, and
Effective Ready against the configured range; merged-owner and umbrella reconciliation;
no-owner and closed-owner-only PR findings; Git/default-branch capability, `gh`/PR capability,
and issue-token capability separately; top lock holders; and external CI conditions. Keep
no-change ticks concise, but always include all three supply counts and integrity failures.

Re-arm only after the tick, writes, and report complete. Prefer a product-native recurring
monitor. Otherwise use an inspectable persistent terminal sleeper. Use the profile's
`cadence_minutes.steward`; never schedule a successor before the current tick finishes. In a
Claude project, run the daily review under **Tidying project threads** and post the
**Daily decision digest** before re-arming.

**A context-limited steward starts no tick.** A tick needs room for a full audit, its repairs and
writes, and the report. When the steward lacks that room, or shows a signal under **Replacing a
heavy queue session** below, it starts no new tick and makes no write. It reports that it stopped
for context, with the last tick's supply counts and open findings, and stops re-arming so a fresh
steward takes the role. A tick cut off mid-write is worse than a skipped one: the next steward's
full first tick finds and repairs a skipped tick's work, but a half-written transition needs a
replay repair first.

## Replacing a heavy queue session

The steward, worker, and reviewer roles all run as long-lived monitors, and each one fills its
context over time. `work-task-queue` and `review-task-queue` stop a context-limited monitor before
a claim, and section 10 stops a context-limited steward before a tick. This section says how
someone outside the session notices, and how the role moves to a fresh session. All three skills
use it.

**Signals.** A session is heavy when it shows any of these: its context has been compacted or
summarized, a turn failed with "prompt too long" or a similar context error, turns are failing or
ending without doing their work, or it is stalled on usage limits. Each is visible from outside
the session, in its transcript or event list, so a session that can't judge its own room still
gets caught.

**Who watches.** Whoever started the queue roles, such as a coordinator session or the user, checks
each role's session about once an hour for those signals and starts the replacement. A role
session that sees a signal in itself stops as its own context-limited rule says, and reports why,
so the watcher has something to act on.

**When to swap.** Only at a quiet point between tasks: the role has no dispatched worker running
and no write half done. A worker or reviewer monitor that holds a Claim finishes or hands off that
task first, through its own handoff or put-down path, and claims nothing new meanwhile. A Claim
held under `Needs a person:` doesn't hold up the swap: section 7 exempts it from the two-hour
release, so the handoff lists it and the old session stops as usual. Never swap
mid-tick or mid-claim to save time: the held Claim names the old session's token, and a fresh
session can't write under it.

**The handoff.** Start the fresh session for the same role and repository with a brief that
carries:

- the role, the repository, and the validated profile path;
- the current state: the last tick's report or selection result, every PR it is waiting on and
  why (a `Ready to merge` handoff waiting on its merge, a stack parent, a blocker), and the
  monitors it has armed;
- each Claim it held and how that task was handed off or put down;
- the standing rules the old session was given beyond the skills, word for word.

The fresh session validates its own session token and starts from its role's section 1 with a full
first tick or fresh live inputs. Nothing in the handoff replaces a live read. Once the fresh session
is running, with its token validated and its monitor armed, the old session ends its subscriptions
and monitors and stops. Two sessions in one role overlap only for that moment.

## Tidying project threads

This section applies only when the steward runs as a thread in a Claude project. It keeps the
project's open threads down to the ones that still need something, so Jackson's thread list stays
truthful.

A thread session can resolve only its own thread. Only the coordinator can resolve another thread
or stop another thread's Remote Control session. So every thread resolves itself when its work is
done, and the steward finds the ones that didn't and sends the coordinator a list.

**When.** Once a day: after a tick's report and before re-arming, when the last thread review was
more than 24 hours ago. Put the time of each review in that tick's report so the next tick can tell.
A context-limited steward skips it along with the tick.

**What to read.** List the open threads with `list_threads` and read each one with `read_thread`.
Check each thread's PRs with `list_prs` and its issues in the tracker. Live state decides, not what a
thread last said about itself.

**Keep open:**

- a standing role thread that is still running: the steward, a worker, a reviewer, or a Codex queue
  thread;
- a thread with an open PR or an open issue it owns;
- a thread waiting on Jackson: a question, a decision, a review, a merge, or a reminder;
- a thread that has not yet sent its final report.

**Resolve** a thread when every PR it opened is merged or closed, every issue it owns is closed or
has moved into the queue as an issue of its own, nothing in it waits on Jackson, and its final report
is sent.

**Stop Remote Control** for a standing role thread that has been replaced or spun down and whose
session is still connected on Jackson's Mac.

A thread you can't place stays open and goes in the list as unknown, with what you couldn't check.

**Stranded work.** A thread can hold work the queue doesn't know about: a fix it promised, a
follow-up it named, or a task it started and never finished, with no open PR and no queue issue.
This is most likely on a thread that is `failed` or `stopped`, or idle for more than a day with its
work unfinished. Search open issues and PRs for it first. If nothing covers it, file it as a queue
issue in `Triage`, with what the thread found, what is left, and a link to the thread, so the next
tick value-tests it like any other item. A match gets a comment linking the thread instead. Then list
the thread to resolve, naming the issue. When the thread is still alive and only waiting on Jackson,
leave the work with it.

**Stuck waiting.** A thread whose question, decision, or review has waited on Jackson for more than two
days goes in the list as stale, with the question quoted and how long it has waited. It stays open.
List it again only after another two days without an answer.

**Send one list to the coordinator.** When any thread should be resolved or stopped, or is stale,
send one message to the coordinator (`message_coordinator`, or `send_message` to `@parent` from a
Remote Control thread). Give each thread's title and link, the action, and the evidence, such as
"PR #812 merged 2026-11-18, issue #790 closed" or "filed issue #820 for its unfinished retry fix".
Send nothing when the list is empty, and don't list again a thread the coordinator kept open unless
its state has changed since. The coordinator rechecks each entry before acting and brings stale
waits back to Jackson. The steward sends the list only to the coordinator, never to Jackson.

## Daily decision digest

This section applies only when the steward runs as a thread in a Claude project. It gathers every
queue decision that waits on Jackson into one post a day, so no single question stalls work.

**When.** On the first tick after 16:00 UTC each day, after the report and before re-arming. A
context-limited steward skips it along with the tick, and the next steward posts it.

**What goes in.** Every open decision from the live tracker and threads: unanswered `Needs a
person:` holds, deferred findings from capped reviews that no `Decision:` record settles, Triage
items that need a product call, and questions threads raised. Leave out anything the owner standing rules already let you do: do it.

**Each item** gives the issue or PR link, the question in one sentence, your recommended default
with a one-line reason, and a deadline: the next digest, 24 hours later. Mark each item the
standing rules keep for Jackson, every item under the limits in section 2, and every `Needs a
person:` hold as `waits for you`, with no default deadline. Number the items so
Jackson can answer `3: no` in a line. A letter or "yes" answers the item: record it and act, as
section 2 says for the owner's own answer, without asking for a separate "queue N". Post the digest in your own thread and send nothing when
there is no decision. Don't post the same question elsewhere while it is in the digest.

**At the deadline.** On the first tick after an item's deadline with no answer from Jackson, apply
its default only when the owner standing rules allow digest defaults; otherwise carry it to the
next digest. Record an applied default on its issue or PR with a comment whose first line is
`<prefix> Default applied: <default> (no answer by <deadline>)`, with your agent prefix, so
`queue-dispatch` never reads it as a person's comment. Never write it as an `Answered:` line,
which records a person's answer. A `waits for you` item never takes a default and stays in each
digest until Jackson answers. Report each applied default in that tick's report and in the next
digest's opening line.

## Fable planning pass

Where the watcher's config has a `planner` role, a few hard items get one Fable planning session
before any worker starts. The watcher alone starts it and holds the limits (one run per issue,
the weekly budget, 30 minutes); the steward only rates and holds. Skip this section when
`queue-dispatch status` shows no planner role or prints `Fable lever off`.

**Rate.** On every new-triage pass of section 6's value test, rate the item from the issue and
the files it should touch. Ask the review tier's three questions (risk, commitment, complexity)
of the issue, plus two more: will the change be large, and is the behavior settled or will the
worker have to make product choices? Flag the item when the change looks large, when complexity
and commitment are both high, or when it has failed once already (returned to `Ready`, a PR
closed unmerged, or reopened). Do not flag review follow-ups. Flag by posting
`<prefix> Fable plan: yes (<reason>)` on the issue, the line starting with your agent prefix so
the watcher can tell it from Jackson's word. Jackson's own `Fable plan: yes` or `Fable plan: no`
wins over yours; never post over it, and never post a second flag on an issue that has one.

**Hold.** A flagged item that passed the value test stays out of `Ready` until the issue shows
one of the watcher's answers, then moves as any other item does:

- a comment starting with `<!-- fable-plan -->`: the brief. `Needs input: yes` on its second
  line sends the item to `Waiting for input` with the brief's question; otherwise it goes to
  `Ready`. Triage any issues the brief filed as a split like other new items.
- `queue-dispatch: Fable plan trial: control`, `Fable plan skipped` or `Fable plan stopped`: it
  goes to `Ready` without a plan.
- no answer 24 hours after the flag: move it to `Ready` and report the silent watcher.

`queue-dispatch: Fable plan started` means a session is running; keep holding.

**Tripwire.** Once a tick run `queue-dispatch fable`. Run `queue-dispatch fable off "<reason>"`
and tell Jackson when it prints `TRIPWIRE` (the planner passed 10% of the week's Claude usage)
or when the watcher log has an `ALERT … ran on Fable … outside the planner role` line. Only
Jackson's word turns it back on (`queue-dispatch fable on`). With the lever off, flag nothing
and release held items to `Ready`.

**Trial.** The watcher plans every other one of the first 12 flagged items and marks the rest as
control. Treat both arms alike after release. When `queue-dispatch fable` shows 12 of 12
enrolled, run `queue-dispatch fable trial` once a day and report its verdict line to Jackson
when it stops saying `in progress`. Add what the report can't see: defects later blamed on a
trial item's PR. Keeping or dropping the lever is his call.

## Watching the queue watcher

Where a `queue-dispatch` watcher starts the worker and reviewer sessions (local-config's
`bin/queue-dispatch`, run by launchd every five minutes), the steward checks its health once a
tick. Keep it cheap: read only the watcher's log tail and its status, never session transcripts.
Where you read them depends on where you run:

- **On the Mac**, or through a session running there: the tail of
  `~/Library/Logs/queue-dispatch.log` (about the last 200 lines, some eight hours) and
  `queue-dispatch status`.
- **From the cloud**: the repository's health issue, a closed issue titled `queue-dispatch health`
  that the watcher rewrites about every 15 minutes while the Mac is awake, and at once after an
  `ALERT` for one of this repository's roles. Find it with `gh api -X GET search/issues -f
  q='repo:OWNER/REPO is:issue in:title "queue-dispatch health"'`, taking the lowest-numbered issue
  whose title matches exactly, and read it with `gh api repos/OWNER/REPO/issues/N --jq .body`. Its
  `## status` block is `queue-dispatch status` for this repository plus a `failures:` line with
  each role's streak, and its log tail holds the last 200 or so lines that name one of this
  repository's roles or no role at all. Read both exactly as the log and `status` below, as of its
  `published_at:` line. It isn't queue work: leave it closed, with no Queue fields and no comments.
  Don't connect to the Mac over Remote Control for this check.

A steward that can read neither says so in its tick report rather than skipping the check
silently.

Line timestamps and `published_at:` are UTC. The reset times inside usage-limit lines and in
`status` are local time.

**From the cloud, first check the health issue is fresh.** A `published_at:` more than 30 minutes
old means the watcher hasn't run or couldn't publish since then: the Mac is asleep, off or
offline, or the watcher is down, and from the cloud you can't tell which. The Mac sleeps by
design, so a stale issue alone is not a fault. Report it, naming the `published_at:` time, only
alongside the cloud symptom below (eligible work waiting 30 minutes with no claim). Otherwise
judge the issue's lines as history as of `published_at:` and say nothing about them unless a
fault below was still current then.

**First confirm the watcher has a config for this repository, and a clone Claude Code trusts.** The watcher reads one JSON file
per repository from `~/.config/queue-dispatch/` and ignores any repository without one, so a
healthy log can sit beside a queue nobody dispatches. Check it the way you can:

- **On the Mac**, or through a session running there: `queue-dispatch status --repo OWNER/REPO`
  with the profile's repository. It exits 3 and prints `no dispatcher config for` when no file
  names it; otherwise it prints one line per role, as `<name> (OWNER/REPO): enabled, max N`. A
  role that is `disabled` or `max 0` was throttled on purpose: mention it, but don't call it a
  fault. It exits 4 and prints an `untrusted:` line when Claude Code has no trust recorded for the
  clone itself (trust on a folder above it doesn't count), so `claude --bg` will refuse to start there; report that line, whose
  command Jackson runs himself. Never accept or record trust on his behalf, by any route. A
  `trust: unknown` line means it couldn't read Claude Code's config, so trust wasn't checked: say so.
- **From the cloud**, the health issue's status block answers the same way: its role lines, an
  `untrusted:` line or a `trust: unknown` line mean what they do above. No health issue means no
  config names this repository, its file sets `"publish_health": false`, or the Mac runs a copy of
  `queue-dispatch` from before publishing (rerun the README's `install` line); say which are
  possible. Then, and while the issue is stale, infer it from the tracker: an item that is
  Effective Ready (or claimable in `Needs review`) and has had no claim for 30 minutes, six
  watcher passes, while no other item in this repository holds a live claim for that role, so no
  busy slot explains the wait. Before reporting, rule out the causes the tracker shows: a cooldown
  after an earlier launch (a `queue-dispatch:` comment or a released claim on that issue within
  two hours) or an unanswered `Needs a person:` note. What is left means the watcher is down, has
  no config for this repository, has that role off, or can't start sessions in an untrusted
  clone, and from the cloud you can't tell which, so say so rather than picking one.

**A missing config, on the Mac: add it.** When `status` exits 3 and you are on the Mac or have a
session running there, add the repository yourself, once:

1. Copy `launchd/queue-dispatch.example.json` to `~/.config/queue-dispatch/REPO.json`, with
   `repository` set to `OWNER/REPO` and `repo_dir` to `~/src/queue-dispatch/REPO`. Never overwrite
   an existing file there, and change no other repository's file.
2. The example has no `worker` role, so a copy dispatches reviews only. Copy the `worker` role from
   another repository's file in `~/.config/queue-dispatch/` and adapt its prompt to this
   repository: its own `CODEX_QUEUE_HOME` names (`~/.codex-queue-worker-REPO` and `-b`, never
   another repository's), the checks this repository runs, and nothing specific to the other one.
   Set up each of those homes as codex-queue's one-time setup describes (a clone with its git dir
   outside the work tree); `codex-tick` refuses a home that is missing.
3. `git clone https://github.com/OWNER/REPO.git ~/src/queue-dispatch/REPO`. Jackson then runs
   `claude` in it once himself to accept the trust prompt; trust on `~/src/queue-dispatch` doesn't
   cover it.
4. Run `queue-dispatch status --repo OWNER/REPO` again and report its output and the roles you
   added. An `untrusted:` line goes to Jackson as above.

**Otherwise report it.** From the cloud, report a missing config, or the cloud symptom, once per
tick until it clears, naming the waiting issues and giving the setup above (the per-repository
block under "Queue sessions on demand" in local-config's `README.md`), since the file lives on
Jackson's Mac.

Look for:

- **The watcher is down**: on the Mac, the newest timestamped line is more than ten minutes old,
  or the tail ends in a traceback rather than a timestamped line. From the cloud, only a stale
  `published_at:` shows it: the watcher publishes at the end of a pass that finished, so a pass
  that crashes publishes nothing, and a repository whose roles are all disabled writes no lines
  while its issue stays fresh.
- **A slot held by a session that isn't working**: a `stop <id> failed` line (the watcher alerts
  `could not stop session` once for a session it judged stuck), or a session that
  `queue-dispatch status` still lists whose issue shows no tracker or PR activity for the two
  hours section 7 uses. A `stuck (…); stopping` line followed by no failure means the watcher
  stopped that session itself; it also comments on the issue unless a `comment on #n failed` line
  follows.
- **A session that ended without effect**: a `#n session <id> ended` or `#n session <id> done;
  stopping` line where #n shows no Claim, comment or handoff since that session's `started session
  <id> for #n` line and still sits in the Queue it was launched from. A session that finds its item
  no longer eligible ends this way by design, so report it only when the issue is still eligible
  for that role or the same issue has ended this way before.
- **A usage-limit pause**: `queue-dispatch status` printing `paused at the usage limit until …`.
  A `~/.queue-dispatch/limit_until` file whose time has passed is history, not a pause. Name the
  reset time. Claims the limited session left follow section 7 unchanged; the watcher's
  "claim is orphaned" comment on the issue is evidence the session is gone, not a reason to wait.
- **A relaunch loop**: the same issue started three or more times in the tail without its Queue
  moving.
- **A launch on an ineligible item**: a `started session <id> for #n` line where #n was not in the
  role's selectable Queue when that line was written (`Ready` for a worker, `Needs review` for a
  reviewer), read from the issue's history. Its state now proves nothing, since a claim moves it.
- **Failing checks**: a role whose newest line is `FAILED`, or whose `~/.queue-dispatch/<role>/failures`
  holds 3 or more. A `FAILED` line followed by a non-`FAILED` line for that role has recovered,
  and the watcher writes `checks are working again` only after a run of three. Other `ALERT`
  lines (a question for you, waiting for input, a stopped or unstoppable session, a usage limit) are not failures; they
  belong to the bullets above.

Report to the coordinator (or to the user where there is no coordinator) only when one of these
is current, naming the issue, the session ID and the log lines. Say nothing on a healthy tick.
The watcher's own notifications go to the person; this check exists so a fault is caught even
when nobody is looking at them.

## Backend operations

| Operation | GitHub Issues | Linear |
|---|---|---|
| Queue | custom field value endpoint | configured workflow status |
| Priority | custom field | native priority |
| Blockers | configured text field | incoming native `blocks` relations |
| Touches / Claim projection | configured fields | append-only comment events |
| Claim authority | scoped `claim-set` / `claim-clear` comments | scoped `claim` events |
| Claim cycles | pending intent + activation comments | pending `claim-cycle` + activation events |
| Claim markers | generation-scoped issue comments | generation-scoped comment events |
| Change files | open PR files | linked implementation PR files |
| Close | supported close reason | terminal update or native duplicate relation |

Use only transports and writes declared by the validated profile. If credentials, local
evidence, or a required mutation capability are unavailable, report the exact gap instead of
routing around it.

For every GitHub field mutation, fresh-read the issue's current field values first. Set one
or more values with `POST` to
`/repos/{owner}/{repo}/issues/{number}/issue-field-values`, using the request body key
`issue_field_values`; this operation has additive semantics and must not be treated as a
replacement of unspecified values. Clear only one configured field with `DELETE` to
`/repos/{owner}/{repo}/issues/{number}/issue-field-values/{field_id}`. Never clear the
collection or an unconfigured field. After either write, re-read and verify the intended field
changed while sibling fields stayed intact; this is the single-field clear or additive-set
readback. Then reread comments and require strict replay, or on fenced history a `--recover-root` replay that
succeeds. A protocol write is an exact marker-only
comment containing only `$comment_prefix` and the generated marker or event envelope. Put any
explanation in a separate attributed comment. If a concurrent repair produced an earlier
activated sibling, accept that winner, converge projections, and do not extend the losing branch.
Use the profile's `2026-03-10` API version when that is the selected profile. Start body
replacements from a fresh-read and use a body file, and leave PR labels unchanged unless governing
instructions allow that write.

Treat org-wide field discovery as optional when the validated profile supplies canonical field
IDs and a live per-item read verifies Queue plus every configured field. A discovery-only `403`
is a reported gap, not loss of operational access. Operational per-item reads, comments, and each
required write still fail closed when unauthorized. Use these pressure fixtures:

- `{"comments":200,"discovery":403,"per_item_read":200,"required_write":200}` → **continue**
- `{"comments":200,"discovery":200,"per_item_read":403,"required_write":200}` → **stop operational work**
- `{"comments":200,"discovery":200,"per_item_read":200,"required_write":403}` → **refuse mutation**
- `{"comments":200,"discovery":403,"per_item_read":200,"required_write":403,"throttle_signal":"Retry-After"}` → **sequential delayed retry**

A `403` is throttling only with a secondary-limit signal, `Retry-After`, or an exhausted reset.
Wait for the stated delay or reset and retry sequentially from a fresh read; never launch parallel
retries. A bounded tick that remains throttled reports the deferred mutation without changing
authority. An authorization denial has no throttle signal: fail closed for the affected
operational read or write and never retry with another credential.

An authorization failure is a tick-scoped capability gap, not a terminal conclusion. Track three
independent capabilities: **Git transport / default branch**, **`gh` CLI / PR API**, and
**issue token / issue API**. At every subsequent `cadence_minutes.steward` tick, probe each
unavailable capability once with its existing credential. Do not retry before the next tick, do
not tight-loop, and do not switch credentials. Failure of Git transport or `gh` does not block
issue-side stewardship; issue authorization remains fail closed for the affected mutation.

When a probe recovers, consume it in the same tick. Git recovery runs deferred default-branch
validation immediately. `gh` recovery runs the deferred PR/owner/review audit immediately. Issue
recovery resumes deferred issue work only after its normal fresh reads and authorization checks.
Probe each independently and report Git/default-branch capability, `gh`/PR capability, and
issue-token capability separately; success or failure of one is not evidence about another.

On Linear, use the configured MCP or GraphQL transport and stable IDs. Before any mutation,
fetch the configured queue and close states and run `linear-adapter statuses`; require every
ID to match its declared live name and workflow-state type, and require every state's team ID,
key, and name to match the configured team.
When `writes.close` has `supported: true`, use status updates only for `completed` and
`not_planned`. Duplicate closure requires a canonical issue: render
`linear-adapter duplicate --issue-id "$duplicate_id" --canonical-issue-id "$canonical_id"`,
pass its `.input` to `issueRelationCreate`, and do not write the Duplicate status. Linear moves
the issue into its system-managed Duplicate state. Re-fetch the issue's complete outgoing
relations and state, then run `linear-adapter verify-duplicate` with both IDs; both the
duplicate-to-canonical relation and state must validate. When close is unsupported, do not
infer an operation. Treat native `completed`, `canceled`, and `duplicate` workflow-state types
as terminal when normalizing blockers.

```bash
<skill-dir>/linear-adapter duplicate --profile "$profile" \
  --issue-id "$duplicate_id" --canonical-issue-id "$canonical_id" --json
<skill-dir>/linear-adapter verify-duplicate --profile "$profile" \
  --issue-id "$duplicate_id" --canonical-issue-id "$canonical_id" \
  --input "$issue_file" --json
```

Create a Linear blocker with native relation type `blocks`, `issueId` set to the blocker, and
`relatedIssueId` set to the blocked issue. Read blockers only from the blocked issue's incoming
`inverseRelations`. An unresolved direction, incomplete relation connection, or other-team
open blocker fails closed.

Linear queue metadata uses `encoding: "comments-log-v1"`. Render every event with the
executable; do not construct the marker, version, or event ID in prose:

```bash
<skill-dir>/linear-adapter event --profile "$profile" --issue-id "$issue_id" \
  --kind claim-cycle --state Ready --predecessor "$predecessor_or_root" --json
<skill-dir>/linear-adapter event --profile "$profile" --issue-id "$issue_id" \
  --kind claim-cycle-activate --generation "$candidate_generation" --json
<skill-dir>/linear-adapter event --profile "$profile" --issue-id "$issue_id" \
  --kind claim-marker --session "$session" --state "$state" \
  --generation "$generation" --json
<skill-dir>/linear-adapter event --profile "$profile" --issue-id "$issue_id" \
  --kind claim --value "$claim" --state "$state" \
  --generation "$generation" --json
<skill-dir>/linear-adapter event --profile "$profile" --issue-id "$issue_id" \
  --kind touches --touch "$path_a" --touch "$path_b" --json
```

Use `--state "Needs review"` for a review-cycle boundary and pass the selected active generation
as its predecessor; use `root` only for a fresh chain or an unheld legacy repair. Its returned
`event_id` is a pending candidate generation, not authority by itself. Send that input unchanged,
write the requested Queue status, and only then append the generated `claim-cycle-activate`
event. Re-read and use the earliest activation among siblings. Every Claim set or clear carries
that selected generation and its held state. For an intentional empty Touches value, use
`--empty-touches`. The command generates one fresh UUID, the exact version-1 JSON envelope, the
configured marker, and an `.input` object ready for `commentCreate`. Pass only nonblank, unique
paths to a Touches event; the writer rejects duplicates.

Fetch and cursor-link every comment page in descending server `createdAt` order and run
`linear-adapter comments --queue-state "$queue_state"`. It proves the aggregate starts at
`after: null`, follows every
`endCursor`, and terminates only where `hasNextPage` is false. It derives current Claim and
Touches from the latest valid event for the selected active visit, returns the predecessor-chained
active generation, and emits claim markers in chronological order for `task-queue settle`.
Pending intents are ignored. Activated candidates sharing one predecessor are ordered by
activation server time and stable event ID; only the earliest activation extends the selected
chain. Equal timestamps sort by stable event ID before marker order is assigned, so reversing
equal-time input cannot change the result. A Queue state without its matching activated generation,
or an already visited generation re-exposed as unheld, returns `transition.status: "incomplete"`
and `claimable: false`.
An incomplete or contradictory page chain, misordered history, edited event, duplicate
comment or `event_id`, repeated marker, malformed JSON, unknown field, wrong value type, blank
Touches path, or archived marked event must fail closed without a write. A marker without the
active generation also fails closed; a Claim event outside the active state and generation
cannot set or clear the current holder. Legacy events become prior history only after an unheld
state gets a new root repair. Ordinary comments without the marker are ignored.

This guarantee is deliberately limited to cooperative immutable event writers and steward-only
two-phase Queue transitions. Fetching archived comments makes archival detectable, but a
hard-deleted comment is intrinsically undetectable without an external anchor. The profile
acknowledgement does not change that fact. If the environment cannot enforce both cooperative
policies, report Linear mutations unsupported rather than claiming fail-closed history safety.
Direct human Queue mutation is unsupported; humans record decisions and the steward performs the
transition. The protocol never reads or rewrites issue-description metadata, so human description
edits cannot erase queue state.

## Pressure-test checks

Before completing a tick, confirm:

- Every Ready item passed the five-part value test, duplicate check included, on its way in by
  any route (new triage, a returning umbrella owner, or a cleared blocker); a failing item was
  narrowed, routed to `Waiting for input`, or closed; supply counts did not create or promote
  weak work.
- No issue with two capped closes since its last recorded answer is in `Ready`.
- Every held item with activity in any observable source within two hours was preserved; every
  item beyond two hours with no observable activity was released through the correct fresh
  unheld generation, except a Claim under an unanswered `Needs a person:` comment, which was kept.
  A `Needs a person:` hold a person has answered was released where the answer says, on the tick
  that saw the answer, whatever its activity.
- Every `Ready to merge` review covers the current head, not an earlier commit.
- Every applied hint or CI exception was revalidated against live state.
- External zero-step CI did not trigger a code rewrite or an unauthorized spending change.

## Common mistakes

- Reading only the visible queue page instead of every open item and implementation change.
- Treating an absent blocked item as closed without checking normalization warnings.
- Releasing `Touches` before the implementation branch merges.
- Using profile notes, old review state, or tracker silence as current evidence.
- Re-arming the monitor before a tick's mutations and report finish.
