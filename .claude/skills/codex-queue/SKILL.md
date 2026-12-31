---
name: codex-queue
description: Run a repository's task queue (work-task-queue and review-task-queue) on Codex tokens instead of Claude, with Codex CLI runs started, reported and steered from a Remote Control thread on Jackson's Mac. Use when Jackson asks to run, start, pause, steer or check the Codex queue workers, or to move queue work off Claude tokens.
---

# Codex-powered queue workers

The queue skills (`work-task-queue`, `review-task-queue`, `claim-task`, `create-pr`, `deep-review`)
stay the same. Each worker or reviewer run is a Codex CLI run as `with-codex` describes, so read
that skill first; this one adds the queue roles, clones, schedule and briefs.

First proven in jclaw-labs/mycelium-suits: a worker run claimed an issue, was resumed after a
sandbox fix, passed tests and five firmware builds, and handed its PR to Needs review; reviewer
runs validated, read the queue and handled an empty Needs review cleanly.

## Why not the other routes

- **Project threads on Codex:** not possible. Project sessions talk to Anthropic directly and the
  project only offers Claude models.
- **launchd running Codex alone:** works, but the project can't see or steer it.

## Roles

**Coordinator (project chat).** Cannot run commands on the Mac. To start the Codex queue, start
one thread that runs on Jackson's Mac over Remote Control, titled "Codex queue", with a brief that
says to follow this skill's "Thread" section for the repository in question. Route anything about
the Codex workers (pause, steer a run, change priorities, "what is it doing") to that thread with
`message_thread`. Make sure no Claude worker or reviewer threads for the same queue are running at
the same time, or tasks get claimed and reviewed twice. Relay steward priorities (for example
"take #65 next") to the thread rather than acting on them yourself.

**Thread (on the Mac).** Runs the loop below. It is the only place runs are started, reported and
steered. Each role folder has one active run at a time; `codex-tick` rejects overlapping runs in that
folder.

## One-time setup on the Mac

Do `with-codex`'s setup first, including the Python shim, then:

1. **One clone per role**, with git data outside the work tree so the Codex sandbox can write it:
   ```bash
   for role in worker reviewer; do
     H=~/.codex-queue-$role; mkdir -p $H/logs
     git clone -q https://github.com/<owner>/<repo>.git $H/<repo>
     git -C $H/<repo> init -q --separate-git-dir=$H/gitdir
     for kv in "credential.helper=!/opt/homebrew/bin/gh auth git-credential" \
               "user.name=Jackson Clawson" "user.email=jclaw3456@gmail.com" \
               "core.excludesFile=/dev/null" "core.attributesFile=/dev/null"; do
       git -C $H/<repo> config "${kv%%=*}" "${kv#*=}"
     done
   done
   ```
   The `core.*File=/dev/null` lines matter because Jackson's global git config and ignore file live
   under `~/Documents`, which sandboxed processes cannot read; runs set `GIT_CONFIG_GLOBAL=/dev/null`.
   One queue per folder: the script uses whichever clone it finds under that folder.
   For a second run of the same role, set up another folder the same way and point `codex-tick`
   at it with `CODEX_QUEUE_HOME=<folder>`; each folder holds its own run lock.
2. **`codex-tick` on PATH and the allow rule.** On a `personal` or `substack` machine, local-config
   links `~/.local/bin/codex-tick` to `codex-tick.sh` beside this file, which runs `with-codex`'s
   `codex-run.sh`. For mycelium-suits on a `personal` machine it also links the repo's
   `.claude/settings.local.json` to a managed copy that allows `Bash(codex-tick *)`, so auto mode
   doesn't refuse runs. For a repo without a managed settings file, Jackson adds that rule himself
   (Claude can't edit its own settings).

On the Mac running `queue-dispatch`, keep its `jclaw-labs/local-config` config pointed at a
dedicated clean clone with `"track": "origin/main"` (disabled roles are fine). After the initial
dispatcher install in the README, each non-dry dispatcher pass fetches that main and refreshes
`~/.local/libexec/queue-dispatch` plus the installed Codex runtime below
`~/.local/libexec/codex-queue/`: `codex-queue/codex-tick.sh`, `codex-queue/prepare-checks.py`,
`with-codex/codex-run.sh`, and `with-codex/ccr-recovery.py`. Use those installed paths for host
schedules that need copies outside protected checkout directories. The dispatcher replaces itself
last; its update takes effect on the next pass. No manual copy after a merge is needed.
`queue-dispatch status` and every health issue report missing/out-of-date copies against the
last-fetched main, or an unavailable check when no source is configured. A failed refresh keeps the
installed copies, dispatch goes on, and the next pass retries; neither `status` nor `--dry-run` installs anything.

## Project checks

Projects can opt into checkout preparation with a committed `.codex-queue.json`:

```json
{
  "version": 1,
  "dependencies": {
    "command": ["npm", "ci", "--no-audit", "--no-fund"],
    "lockfiles": ["package.json", "package-lock.json"],
    "outputs": ["node_modules"]
  },
  "checks": [
    {
      "name": "lint, types and unit tests",
      "command": ["bash", "scripts/check.sh"],
      "paths": ["src/**", "tests/**", "scripts/**", "package.json", "package-lock.json", "tsconfig*.json"],
      "sandbox": true
    },
    {
      "name": "Docker database suite",
      "command": ["bash", "scripts/check-database.sh"],
      "paths": ["src/**", "db/**", "package.json", "package-lock.json"],
      "sandbox": false
    }
  ]
}
```

These commands are examples, not inferred project defaults. Use real project entry points.
The coordinator must trust this file before enabling the schedule: its install command runs on
the host with the coordinator's permissions, outside Codex's sandbox. `codex-tick.sh` reads it
from the clone's `origin/HEAD`, never from the checkout, so a task's edit to it takes effect only
once merged. That is not a full boundary: on a resume the install still reads the task branch's
manifests, whose package scripts can run on the host, and the sandbox can write the clone's git
dir, refs included. Don't enable it where you wouldn't run a task branch's code on the host. Commands are argument arrays, not shell strings; a project script can own
complex setup. No package manager or install command is guessed. Omit `dependencies` for a
project with no install step. `checks` is a nonempty list of uniquely named tiers, each with a
command, nonempty repository-relative glob `paths`, and boolean `sandbox` flag. Unknown keys
and malformed values stop preparation before any install.

After fetching and checking out the default branch, `codex-tick.sh` runs `prepare-checks.py`
before launching either role. Resumes prepare the current task branch without resetting it.
Before resuming a run held for dependency preparation, the coordinator waits until no run is
active in that folder, then checks that the clone is on the held task's branch and checks it
out if it is on anything else, since preparation installs for whatever is checked out.
The helper hashes the named lockfile/manifest contents and install recipe, caches success under
`$CODEX_QUEUE_HOME/checks/dependencies.sha256`, and skips installs while that fingerprint and
every declared output remain present. Changed inputs, changed commands or removed outputs
trigger a new install. Missing inputs, install failures and missing outputs stop the tick
without launching Codex, and so does a `codex-run.lock` still held in the clone; failed installs never retain a successful stamp. Diagnostics go to
the coordinator log, not the worker brief. Outputs must be ignored build/dependency directories
inside this clone, never links into the live checkout. This preparation does not install in,
or grant network access to, the sandbox. A task changing dependency inputs needs a coordinator
preparation/resume on its own branch before those checks can be trusted, so the brief names the
inputs and tells the worker to hold for dependency preparation when it changes one after
that preparation.

When a resume is refused because the task branch itself broke the install (for example
`package.json` and the lockfile disagree), send the fix-it message with
`CODEX_QUEUE_SKIP_PREPARE=1 codex-tick <role> resume …`. It skips the install and tells the run
that its sandbox checks don't count; the next ordinary resume prepares the fixed branch.

The generated brief names the exact tier commands and covered paths. The worker compares the
whole PR diff to those paths, runs applicable sandbox checks and all repository-required checks,
and hands off in the same run when all applicable checks pass. A docs/rules-only diff outside
the covered paths is not held; explicitly covered docs/rules still need their checks. Include
shared configuration, scripts and manifests in each tier's paths so they cannot silently skip
verification. No configuration means ordinary repository check instructions, not a guessed
install or an automatic hold. Project-specific extra instructions may still impose a hold.

## Thread: the run loop

- **Start a run** in the background: `codex-tick worker` or `codex-tick reviewer`.
  Run worker and reviewer concurrently; they use separate clones.
- **`Builder: Mac Opus` issues never go to Codex.** Before starting a worker or reviewer run for
  a named issue, read its body and comments. If either has that line, start no run: a Mac Claude
  session on Opus does the work itself, as `interaction-quality` says. Runs that pick their own
  issue skip these through `work-task-queue` and `review-task-queue` section 3.
- **When a run finishes**, read its output (it ends with Codex's own summary, the Codex session id
  and tokens used) and post one short reply: what it claimed or reviewed, PR links, Queue state
  left, anything that needs a person, tokens. Keep the run's Codex session id and queue session
  token (`codex_<timestamp>_<hex>`, printed in the log) for steering.
- **Reviewer merge handoff:** the reviewer must arm and verify the PR's live merge watcher before
  moving an issue to `Ready to merge`, then wait for the merge and reconcile the owner before its
  run ends. A reviewer run can therefore remain active for longer than one tick. Do not start or
  resume another reviewer run while it is active. The next 30-minute tick is only for finding
  new reviews; it is not the merge watcher required by `review-task-queue` section 7.
- **Schedule** each role's next run 30 minutes after its last one ended, with a background
  `sleep 1800` that wakes the thread. Start a reviewer run early when a worker has just handed
  something to Needs review.
- **One-off instructions** for the next run: write them to a file and pass it as the second
  argument: `codex-tick worker /path/to/extra.txt`. Use this for steward priorities.
- **Steer a finished or stopped run** by resuming it with its full context and the same queue
  identity: write the message to a file, then
  `codex-tick <role> resume <codex-session-uuid> <queue-session-token> <file>`, with the same
  `CODEX_QUEUE_HOME` the run started with, since resume runs in that folder's clone.
  Do this when a run stopped on something you or Jackson can fix (a sandbox path, a missing tool,
  a decision), instead of letting the claim go stale. A run can't be interrupted mid-way.
- **Host check loop.** When a worker or reviewer needs checks on the Mac outside its sandbox,
  read and follow [staged Mac verification](references/staged-verification.md). Get compile and
  targeted suites green before any full check the repository requires for the diff, citing an
  automatic PR check that covers them instead of repeating it. Return failures to the same Claim holder, and post
  each stage's evidence before waiting for the next. Required checks still gate handoff.
- **Handoff hold for an applicable unavailable tier or required simulator evidence.** Prefer the project's configured
  sandbox checks above instead of adding a blanket hold to extra instructions. If a tier covering
  the diff needs the host (for example Docker or nugget-app's Swift simulator), the worker
  pushes the draft PR, keeps its claim and exits before `Needs review`, and records that
  wait on the owner issue as a comment starting `Verification hold:`, naming the remaining tiers
  and the checks that passed, never `Needs a person:`, which
  is reserved for a question only a person can answer and holds the issue from review. A worker
  never opens a comment with `Answered:` or `Released:` either, since only the Steward writes those.
  For repos whose own base `AGENTS.md`/`REVIEW.md`, or a convention they link, already require
  simulator screenshots of UI changes (currently nugget-app), apply `work-task-queue` section 8's screenshot gate even when
  every check tier passed. Missing or stale labeled light and dark simulator screenshots of the
  changed element keep the same claim and `Verification hold:`; name the missing
  captures alongside remaining checks and checks that passed. Repos without that requirement
  gain no screenshot gate from this rule.
  The thread then runs the checks the PR lists through the host check loop above and captures the repo-required screenshot set,
  uploads it to the PR body with light/dark and state labels and the commit it was taken on, and opens the images to verify
  that they show the changed element. Capture headlessly with `xcrun simctl` only, never
  `open -a Simulator` or anything that brings
  Simulator.app to the front, and quit it if a build opened it, because a window over Jackson's
  screen interrupts him. A Sonnet low
  subagent opens each one beside the base's and writes its one-line note. For a worker's hold,
  the thread fixes anything it flags. Only then resume a worker run with "hand off to Needs review".
  For a reviewer's hold, the thread changes no code (only the Claim holder may push),
  adds the matching base capture for anything flagged, and names it in the resume message:
  "the captures are in the PR body; continue the review at section 5". A change with no
  visual delta says `No screenshots — <reason>` and isn't held for screenshots; never use that
  line to waive evidence for a visible UI change. Re-fetch the PR body and verify the required
  set before resuming the handoff. In those repos, for a visible problem, capture the same state
  on the base in that round and follow `deep-review`'s attribution rule instead of guessing
  from head alone.
- **Pause** by not scheduling the next run; say so in the thread. **Stop** by stopping the pending
  timers with TaskStop.
- **Waiting on a run:** wait on the PID of the `codex-tick` you started in the background, with
  `while kill -0 <pid> 2>/dev/null; do sleep 30; done`, then read its output. That wait ends however
  the run ends, a hard crash included, and `run already active` in the output means your run never
  started. Without that PID, wait on the folder's lock: `codex-tick` holds `<folder>/run.lock` until
  it exits, so first check the lock exists, then loop while `[ -d <folder>/run.lock ]`. A crash that
  skips the exit trap leaves the lock in place, so once `<folder>/logs` has stopped growing for 30
  minutes, stop waiting and follow **Stale role lock**. The lock also clears early when only
  `codex-tick` is signalled while its `codex-run` child keeps going. Never wait on
  `pgrep -f codex-tick` or `pgrep -f codex-run`: the pattern matches your own shell's command line,
  so the loop never ends.
- **A clone left dirty:** a run that died mid-task leaves uncommitted edits. A new run (not a
  resume) holds the folder's run lock, so it saves them to `<folder>/salvage/<branch>-<UTC>.patch`,
  resets the clone and carries on, printing the patch path. It leaves the clone alone while the
  clone's `codex-run.lock` is held, and when the patch can't be written; then no run starts, every
  later tick refuses the same way, and the thread tells Jackson instead of scheduling more runs. When `codex-tick` prints a
  patch path, the thread mentions it on the owner issue if its branch matches that issue.
- **Stale role lock:** `codex-tick` removes its `<folder>/run.lock` (by default
  `~/.codex-queue-<role>/run.lock`) on normal exit. After a hard crash, verify no run in that
  folder is still active before removing the lock and
  starting another one, since the next run resets a dirty clone once both locks are free.
- **Watch Claude tokens:** read run summaries and only the specific log lines you need; logs are
  large.
- **Stale run lock:** `codex-run` also holds `<git-dir>/codex-run.lock` in the clone; see
  `with-codex`.

## What each run is told

`codex-tick` builds the brief. Besides "follow work-task-queue" or "follow review-task-queue",
it tells the run to:

- validate its queue session token before tracker access;
- build provenance from the launcher: the Codex CLI has no agent-provenance adapter, so the
  script exports `CODEX_QUEUE_MODEL` and `CODEX_QUEUE_ENVIRONMENT=local`, and the run uses
  `agent-provenance normalize --model ... --environment ...` and that environment as its runtime.
  Without this the reviewer refuses every PR;
- take work-task-queue's "no subagent tool" path: the schedule is the worker's idle monitor, so
  do one unit, hand off and exit;
- follow review-task-queue's merge watcher requirement inside the reviewer run; keep it active
  through the merge and issue reconciliation, then exit rather than arming another idle monitor;
- stay in its clone, never merge, force-push or touch other repos, and leave the clone clean;
- prefix queue scripts with the Python shim, because its login shell resets PATH;
- record sandbox blocks in its summary instead of working around them.

## Known problems and fixes

See `with-codex` for sandbox, Python and gateway problems. Queue-specific:

| Symptom in a run summary | Cause | Fix |
| --- | --- | --- |
| PlatformIO can't write `~/.platformio/platforms.lock` | Sandbox | `~/.platformio` writable root (built in) |
| A PR has no agent context block | Created before provenance was wired up | Reviewer skips it; open a fresh draft PR from the same branch with the block |
