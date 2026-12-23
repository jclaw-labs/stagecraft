---
name: codebase-health
description: Use when running the scheduled codebase health pass in one of my personal project repos, or when asked to look for process improvements there (drift from its principles: checks to add, slow checks, weak types, agent context, refactor signals), not bugs.
---

# Codebase health pass

Look at how a project gets built, not at what it does. Each pass reads the repo's recent
history, finds the processes that keep costing time, and files the few improvements or
investigations worth making into the project's task queue, where the Steward value-tests them like any other item. A pass
writes no code and opens no PR.

The pass measures drift from [principles.md](principles.md), the project standards each
project's `AGENTS.md` also points to; this skill says only how to find and file drift.

Bugs are out of scope. A bug found along the way is filed only as evidence for a process gap,
such as a missing check that would have caught it, never as its own item.

## Where and when it runs

**Personal projects only.** Run only in a repository whose `origin` owner is `jclaw-labs`,
excluding `jclaw-labs/local-config`, which defines this process, and any fork, template or
archived repo. Stop with one line naming the repo in every other case, including Substack or any
other work repository, even when someone asks.

**The pass looks wherever the project's work runs.** Implementation, review and checks for a
`jclaw-labs` project run on Jackson's Mac by default: Claude sessions, Codex CLI runs from
`with-codex` and `codex-queue`, and the queue watcher's roles. A project whose
`.claude/build-location.json` says `"cloud": true` may also have work done in cloud sessions and
cloud project threads when Jackson asks for it. A Mac-only project (`"cloud": false`) has nothing
to read in the cloud. Step 2 finds where the window's work actually ran, and step 3 reads the
evidence in each of those places, so a pass never judges a project from one place when its work
ran in another.

**Run it where most of that evidence is.** For the usual Mac-first project, that is one fresh
Fable session per repo, weekly, on Jackson's Mac, as the queue watcher's `health` role below. A
project whose work runs mostly in the cloud gets its pass from a cloud project thread or cloud
scheduled task instead, which reads cloud threads directly and reads the Mac's side through the
watcher's published `queue-dispatch health` issue and the PRs. Either way it is never a GitHub
Actions job: hosted Actions minutes cost money, and personal projects run their checks locally
because of it.

**The Mac pass** is the queue watcher's `health` role (`queue-dispatch`, from launchd). Add the
role to the repo's watcher config once, as `launchd/queue-dispatch.example.json` shows:

- **Model:** Fable, at its default effort, with no fallback model. `queue-dispatch fable off`
  stops the pass along with the planner.
- **Schedule:** `every` 7 days from the last pass, while the Mac is awake. A Mac that is off when a
  pass is due runs it at the first poll after it wakes; a pass that ends early is retried after
  `cooldown`, at most three times a week.
- **Limits:** one session, stopped after 45 awake minutes, with subagents and file-edit tools denied. The
  pass builds nothing and runs no check scripts, test suites or simulators, because workers share
  the Mac: prove a candidate check with a read-only search over the tree and history.
- **Report:** the pass's final message. The dispatcher saves it as a dated Markdown file in
  `~/.local/state/codebase-health/<role name>/`, since a background session has no thread or run
  page.
- **Moving from a cloud scheduled task:** when a repo gets the `health` role, delete its old
  codebase-health cloud scheduled task on claude.ai's scheduled tasks page, or both run each week.

The pass files toolkit findings on `jclaw-labs/local-config` (step 5) through `gh`.

A pass in a Claude project thread, or one Jackson starts by hand, runs the same steps.

**Skip quiet weeks.** Fable is the expensive tier, so a pass checks first whether there is
anything new to read (step 2) and ends cheaply when there isn't.

## Ordered workflow

### 1. Confirm the repo

Check the scope rule above with `git remote get-url origin` and
`gh api repos/{owner}/{repo} --jq '{fork, archived, is_template}'`.

### 2. Decide the window, find where its work ran, or skip

The window is the last 7 days of the default branch, matching the weekly schedule. Nothing is
stored between passes: the window is what makes a pass new, and the repo's
`codebase-health` issues are its memory of what was already filed (step 5).

End the pass with a one-line report when the window holds fewer than 5 commits to the default
branch, no new `Main checks are failing` issue, and no growth in check time (the durations in
step 3, which cost one REST call). Don't spend a Fable pass on a quiet week.

Before gathering evidence, find where the window's merged PRs were built and reviewed.
An agent context block (`agent-provenance`) records only the PR-creating session's environment
and model, not later implementation, checks or reviews. Use it as a hint, never as a filter on
which evidence sources to read. A Claude-created PR may have later Codex runs or cloud reviews.
Inspect the available timing logs, session and run-log indexes, watcher records, and PR bodies,
comments and review markers for the window. Correlate runs by repository, PR, commit and time;
use step 3's sources to establish the actual runners and places before choosing where to run
the pass. Read `.claude/build-location.json` for whether cloud work is possible, not as proof of
where past runs happened.
Count PRs by place: Mac Claude, Mac Codex, queue watcher, cloud session or thread, and by hand.
A PR can count in several places; mark missing evidence as unknown rather than assigning its
creator's place to every run. Step 3 reads each discovered place and names sources it cannot
access. The report gives this overlapping split and the unknowns.

### 3. Gather the evidence

Collect inputs with git and REST only; GraphQL may be refused.

- **Commits** in the window, with their changed files: `git log --stat`. Note reverts, `fix`
  commits that follow a recent change to the same lines, and files changed again and again.
- **Merged and closed PRs** in the window, with their review comments and review markers
  (`repos/{o}/{r}/pulls?state=closed&sort=updated&direction=desc`, then each PR's
  `/comments`, `/reviews` and issue comments). Count review rounds, must-address findings by
  kind, and fixes pushed after review.
- **Issues** opened, reopened or closed in the window, especially `Main checks are failing`,
  queue items returned to `Ready`, PRs closed unmerged, and `Needs a person:` holds.
- **Touches collisions** in a task-queue repo: the open items' Touches and the queue's
  eligibility reasons from `task-queue snapshot` (the `touches code held by #N` reasons), plus
  per-file change counts from the window's commits.
- **Check and build durations, from every place the window's work ran.** Personal projects
  run their checks where the work runs, not on hosted Actions, because build minutes are limited.
  Inspect the available sources below even when creation provenance names another runner.
  Read each place step 2 found, and say which could not be read from where this pass runs:
  1. **Mac, any runner.** The repo's timing log, `~/.local/state/check-timings/<owner>-<repo>.jsonl`,
     one JSON line per local check run: `started` (ISO time), `seconds`, `command`, `sha`,
     `result`, `runner` (who ran it: worker, reviewer, steward, main-checks or a person), and
     `suites`, a map of suite name to seconds.
  2. **Mac Claude sessions**, where the log is missing or younger than the window: transcripts in
     `~/.claude/projects/*<repo>*/*.jsonl`, the check runner's own summary and per-suite timing
     lines in command output, with the transcript's timestamps.
  3. **Mac Codex runs** from `with-codex` and `codex-queue`: sessions in `~/.codex/sessions/` and
     run logs in `~/.codex-runs/logs/` and `~/.codex-queue-<role>/logs/`. Read only the lines you
     need; these logs are large.
  4. **The queue watcher**: its state in `~/.queue-dispatch/` and, from anywhere, the repo's
     `queue-dispatch health` issue, which it rewrites every 15 minutes.
  5. **Cloud sessions and project threads**, when step 2 found cloud work: their containers are
     gone, so read the check output they left in PR bodies, PR and issue comments, and, from a
     pass in a project thread, the project's threads themselves.
  6. **Workflow runs on GitHub**, when the repo has any
     (`repos/{o}/{r}/actions/runs?created=<from>..<to>&per_page=100`, paginated): wall time is
     `updated_at` minus `run_started_at`, and `/actions/runs/{id}/jobs` shows the steps.
  From whichever sources exist, record the median and longest full check run per runner and per
  place for the window and for each of the three weeks before it, the slowest suites, and runs
  that were cancelled, superseded or retried. Note the time from a PR's last push to its merge
  when it waited on verification. When a repo has local checks but no timing log, that is itself
  a finding (principle 2): the check entry point should append to the log. These numbers go in
  the run report every pass, filed or not, with the source each came from.
- **The existing guardrails:** `scripts/check-main.sh`, the package scripts and lint configs,
  git hooks, `.claude/settings.json` hooks, `AGENTS.md`, `CLAUDE.md` and `REVIEW.md`.

A finding needs a trigger inside the window. Once one shows up, look back up to 90 days for
earlier instances of the same pattern to count it. An idea dropped last week comes back only when
new evidence lands in a later window, which is exactly when it deserves another look.

Read what the cited commits and PRs changed. A pattern guessed from titles is not evidence.

### 4. Find drift from each principle

Work through [principles.md](principles.md) in order; the first two come first because they cost
every PR. Each finding names the principle it upholds, and its fix is a check wherever one can
hold the line (principle 1), with a refactor issue for existing cases. A structural finding's
trigger is a change in the window that added to the problem.

- **1. Checks.** Find a class of mistake that keeps reaching review or main: review findings of
  one kind on two or more PRs, fix commits for one kind of slip, and agent instructions a check
  could enforce. Prove the check before filing with a read-only search: its hit count on the
  current tree, and at least two past instances it would have caught (`git grep` on those
  commits). Many hits need a ratchet, an autofix or a narrower rule; local-config's shell lint
  baseline is a worked example. Name where it runs.
- **2. Feedback time.** Every pass, from step 3's durations. File when, in the window, the median
  full run is over 10 minutes, any run is over 30 minutes, the median grew by a quarter or more
  against the three weeks before, or more than a quarter of runs were cancelled or superseded.
  Find where the time goes from per-suite times and the check scripts: serial suites, repeated
  builds, the full suite per time zone or configuration, fixed sleeps, slow checks on every push.
  Propose the changes with the minutes each saves, such as caching, a fast tier with the long
  tier after merge or nightly, and the staging when the check isn't
  staged, with each stage's minutes from per-suite times. When an open issue or PR owns the
  slowdown, comment the new numbers there instead.
- **3. Repeats.** Beyond the principle's list: PRs with three or more review rounds on one kind
  of finding, merge conflicts on the same files, and queue items that bounced.
- **4. Docs.** Review findings citing a rule nobody wrote down, agents repeatedly taking a wrong
  path, and docs naming files, commands or scripts that no longer exist. File a doc change only
  where a check can't do the job.
- **5. One way.** Raw colors, spacing or font sizes where a token exists, and near-duplicate
  components (stylelint or a primitive-ban lint). Props, parameters or mode branches that grew in
  the window, with counts (complexity or parameter limits). UI or handlers reaching across layers
  (dependency-cruiser, `no-restricted-imports`, or a script). Duplicated helpers and copies fixed
  in one place (jscpd with a ratchet). Inconsistent naming and default exports. In task-queue
  repos, files that serialize work: rank files by commits and by open items listing them in
  Touches, and file a split only when it frees a Ready item or the file is in three or more open
  items' Touches. Each split only moves code (a registry to one file per entry, a type to
  extension files by area, a doc to topic files), is its own issue, and ends with the Steward
  updating open items' Touches. Propose a components index for the agent docs if there is none.
- **6. Types.** Dates, IDs or enums stored as `String` and re-parsed (count the date or ID parse
  calls and string-keyed collections, and cite the fixes they caused; fix with a value type
  that keeps the stored format and a ratchet on parse calls). `[String: Any]`, `JSONSerialization`,
  `as?` casts or untyped JSON on an external path, one response decoded twice, and one contract
  written twice, such as an output schema beside its decoder or an app allowlist beside its
  backend's (fix with one typed decode and a parity check).
- **7. Guardrails.** Count suppressions (`eslint-disable`, `@ts-ignore`, `any`, `# noqa`,
  `# type: ignore`), skipped or focused tests and swallowed errors, and flag growth. Look for
  tests asserting on mocks and snapshot churn accepted unread. Checks: ban or ratchet
  suppressions, require a reason on each, fail on focused or skipped tests.
- **8. Comments.** Count comments that are neither an external URL nor a tool directive. With no
  guard, propose a lexer-based check with `--fix`, like `scripts/CommentChecks.py` from nugget-app
  PR #1701.
- **9. Context.** In the transcripts and run logs of every place step 2 found, total the characters each tool result returned, by file,
  for the window: skills or docs read whole at session start, and outputs too big to return
  inline. In the tree: skills, always-loaded files and linked docs over the principle's budgets,
  lines over 10K characters (`awk 'length > 10000'`), and inline lists that make a repo-wide `rg`
  of a common name return tens of thousands of characters.
- **10. Cohesion.** Files both large and often changed, modules that always change together, and
  dead code (knip or similar), growing TODO counts, and stale branches or PRs nobody owns. Cite
  lines, change counts and the PRs that hit the problem.
- **11. Fresh clone.** Setup steps that fail as written.
- **12. Lean tests.** From the last month of check logs, total suite time by suite and variant,
  and list suites that never failed, failed only in some variants of a run (flaky), or never
  failed unless their base suite failed (a variant that adds nothing). Count assertions on
  source text and tests of tooling. File the cut, merge or rewrite with the minutes it saves.
- **13. Dependencies.** Direct dependencies added in the window, libraries that overlap (two date,
  HTTP or state libraries), ones used at one or two call sites that a short helper or the platform
  could replace, abandoned or advisory-laden ones, and heavy transitive trees. With no allowlist
  or ratchet on direct dependencies, propose one (a script comparing the manifest to a committed
  list). File each removal with its call sites. Then the needed updates, from the package
  manager's read-only queries (`npm outdated`, `npm audit`, `pip list --outdated`, the resolved
  Swift or Gradle versions against their latest releases) and the runtime's support dates: any
  known advisory, an unsupported or end-of-life version, a deprecation warning in check output,
  or a major version two or more behind. File one issue per dependency or tightly coupled group,
  with the target version and the breaking changes from its release notes; an advisory says so in
  the title so the Steward can rate it above `High`.

### 5. Hold each idea to the Steward's bar

Before filing, run the five checks of `steward-task-queue` section 6 against each idea: still
present on the default branch and not already covered by an open item; concrete recurring harm,
cited; desirable; worth its cost; concrete acceptance criteria. Also drop it when:

- the evidence is one instance, or a matter of taste;
- an open or closed issue already covers it. Search both: the `codebase-health` label
  (`repos/{o}/{r}/issues?labels=codebase-health&state=all`) with each issue's key line (step 6),
  then keywords for issues filed some other way. A match that is still open gets a comment with the new evidence. A match closed as
  not planned stays closed unless the new evidence changes the case, and then the new issue
  links it and says what changed;

**An investigation is a fine finding.** When the cost is real and cited but the fix isn't clear,
file an investigation instead of guessing at one: title it `Investigate: <problem>`, give it an
`investigate:` key, and make its acceptance criteria the answer: a comment with the cause, the
options with their costs and a recommendation, and follow-up issues filed for the chosen fix. It
still needs the cited harm; only the fix may be open.

File at most five issues a pass, best first. Three strong ones beat five thin ones.

**Vendored files belong to local-config.** `.claude/skills/`, the project `AGENTS.md` copy,
`.claude/REVIEW.base.md`, `.claude/settings.json` hook groups and the `Main checks` workflow come
from local-config's toolkit sync, and the next sync overwrites a project edit. An improvement to
one of those goes to `jclaw-labs/local-config` as its issue, with the project's evidence. The same
goes for a pattern seen across several projects. When the write to local-config is refused,
put the complete finding in the run report under `Not filed` so Jackson can carry it over.

### 6. File the findings

File each surviving idea as its own issue in the repo it belongs to, not as one checklist issue:
each is a separate queue task that the Steward triages and a worker claims on its own. The body
carries:

- a first line `<!-- codebase-health:<key> -->`, where `<key>` is a short stable slug for the
  idea, such as `check:no-floating-promises` or `refactor:src-api-client`;
- the problem, with the cited commits, PRs or issues and the measurements;
- the proposed change and where it runs, or for an investigation, the questions to answer;
- acceptance criteria a worker can verify, and a rough cost;
- the agent context block from `agent-provenance`.

Add the `codebase-health` label, creating it in the repo first if it is missing, and put the
issue in the queue's `Triage` state through the profile's field write (resolve the profile with
`steward-task-queue`'s `resolve-profile`; the Queue field is `tracker.fields.queue`). Leave
Priority, Ready, Claim and Touches to the Steward, which rates every `codebase-health` item that
passes as `High`, below only urgent bugs and Jackson's deadlines. A pass never moves anything into `Ready`, never
claims, and never edits another issue's fields.

### 7. Report

End the session with a short run report as the final message; the watcher saves it to
`~/.local/state/codebase-health/`:

- the model the pass ran on (from `agent-provenance`), where it ran, and the window, with its
  commit and PR counts and the PRs' split by place from step 2;
- check time: the median and longest full check run per runner in the window, the same for the
  three weeks before, the slowest suites, the share of runs cancelled or superseded, and the
  source of each number (timing log, Claude transcripts, Codex logs, watcher, cloud threads or
  workflow runs); say plainly which places that held work were out of reach from this pass;
- the issues filed, and comments added to existing issues;
- the ideas considered and dropped, one line each with the reason;
- inputs that were refused or unavailable, and any finding whose issue write was refused, in
  full, under `Not filed`.

## Common mistakes

- Filing a bug fix. File the missing check that would have caught it, or nothing.
- Triggering a GitHub Actions job to test a check.
- Judging only what went wrong and skipping how long it took: a check suite that works but takes
  hours is the costliest finding a pass can miss.
- Moving an item to `Ready`, setting its priority, or opening a PR to "save the worker a step".
- Editing a vendored toolkit file in the project instead of filing on local-config.
- Running in a work repository.
