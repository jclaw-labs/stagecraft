# Staged Mac verification

Use this loop when a Codex worker or reviewer hands checks to its launching Mac thread. It orders
the repository's required checks; it doesn't add Swift stages to other repositories, skip a
required check, or turn a failed check into a pass. Without `.codex-queue.json`, use the repository's
own check instructions, not a guessed install command or an automatic hold.

## Pin the work and commands

The worker keeps `In progress` and Claim; the reviewer keeps `Under review` and Claim. Keep the
Codex session UUID, queue session token, role folder, owner issue, PR, base SHA and pushed head SHA
together. Resume that same session with that same token after each failure. The Mac thread runs
checks and reports evidence; only the Claim holder writes fixes or pushes. Problems the thread flags
in screenshots follow `codex-queue`'s **Handoff hold** rule instead. Re-read Claim before each push
or protocol post, and stop if it no longer names this session.

Run checks in a prepared host checkout at the pinned head; don't switch or reset an active role
clone while its holder may be writing. Confirm that selected suites actually ran. A skipped suite,
an empty selection or an unavailable tool isn't a pass.

First work out which checks the repository requires for this diff, from its own docs at the pinned
base. They decide what runs; this file only decides the order. Then use its documented runner
interface, reading each script's usage rather than inventing flags, and record the exact commands
and selected suites before starting. Below, the fast stages are compile/typecheck (stage 1) and
targeted suites (stage 2), and the full check is stage 3.

For nugget-app, follow `docs/checks.md`'s **Which checks a pull request needs**:

- The automatic PR check runs stages 1 and 2 on each push. Wait for its result on the current head
  and cite that run; don't repeat it by hand. If it never started or stopped before reporting a stage
  result, rerun it. While it is unavailable, `bash scripts/check-pr.sh --stages 1,2 origin/<PR base>`
  gives early feedback, but the automatic check stays a remaining check until it passes on that head.
- Run the full check only when those rules require it for this diff, with
  `CHECK_MAIN_FAILURES=<report> bash scripts/check-pr.sh --stages 3 origin/main`. Otherwise record
  it as not run, naming the rule, as that document asks.
- `<report>` is a file outside the checkout that survives the run. Without it the runner deletes its
  failure report on exit, and `scripts/check-main.sh --rerun-failed <report>` has nothing to read.

The runner's lock allows only one full Mac check at a time: wait for its holder through the runner,
never bypass or remove a live lock or start a competing full check.

If the staged runner isn't available, use the manual fast check before the full check:

```bash
scripts/check --strict --keychain --long <suites whose check files changed>
```

Run those suites in one documented zone first. Replace the placeholder with real suite names;
include suites affected through shared production code, not just changed check files. If coverage
can't be narrowed safely, use the repository's broader fast selection. The manual path must still
check compilation and the affected suites; it isn't a waiver for a full check the repository requires.
For other repositories use their equivalent fast/targeted commands, and their full check where they
require one.

## Fast feedback, then full verification

1. **Get stages 1 and 2 green first.** At the pushed PR head, take the automatic check's result where
   the repository has one; otherwise run compile/typecheck, then targeted suites, stopping at the
   first failure. Don't start a full check while either stage is red or unrun.
   Send the failing command, exit status, assertion or compiler diagnostic, log location, suite,
   zone and head SHA back to the same Codex session. Resume it to fix and push, then get the fast
   stages' result on the new head. Repeat until both are green at that head.
2. **No second unverified fix.** After a fix written without a run, the next step is the targeted
   run that exercises it, not another source-only fix or a full matrix. Multiple edits needed for
   one fix are fine; don't stack a second speculative fix on one that hasn't been exercised.
   A reviewer uses this same loop after addressing a finding, before the next clean review stop.
3. **One full check after fast stages pass, where required.** Skip this step when the repository's
   rules don't require a full check for this diff. Otherwise run it at that head. If it fails,
   return the failed suites to the holder and keep the failure report. After the fix passes the
   fast stages, rerun only the failed suites from that report through the runner's rerun option
   (for nugget-app, `CHECK_MAIN_FAILURES=<report> bash scripts/check-main.sh --rerun-failed <report>`).
   If the report is missing or stale, explicitly select the failed suites; don't silently run the
   whole matrix. Broaden the selection when the fix affects other suites. Once the failures are
   green, run one final full check at the resulting head. Repeat this repair cycle if that final
   run exposes another failure. No code change inherits a full pass from an earlier head.
4. **Base comparisons are narrow.** When a failure needs attribution, first follow the role's
   `main-red` rules. Run only the failing suite and relevant zone/configuration on the recorded
   base, never the whole base matrix or an extra timing matrix. Keep PR and base logs and failed
   selections separate so a base run can't replace the PR's rerun record. Report both SHAs and
   outcomes; a matching base failure is attribution, not a pass or a handoff waiver.

## Save progress without spending a wrapper's lifetime waiting

Post each completed stage's result on the owner issue as it arrives, rather than saving the whole
report for the end. Include the head SHA, command, exit status, real diagnostic/output tail and
log location, with secrets and personal data redacted. Name passed, failed, waiting and not-run
stages separately. Follow `check-evidence` for PR-body evidence. Before resuming or handing off,
re-fetch the PR head; results from a different head are historical, not current verification.

If a wrapper is only waiting for the check lock or a long host run, launch the wait/run under a
durable host process with inspectable PID and logs, and arm and verify a completion notification
or scheduled status check that wakes the thread. Save its PID, log path, failure report path, pinned
head, remaining stages and resume identifiers on the owner issue before ending the waiting turn.
Don't keep an agent wrapper's six-hour run alive just polling. Verify the monitor's first poll, distinguish
failure from an empty result, and wake the thread on completion or repeated polling failures.
If no durable wait and wake mechanism is available, report that limit with the saved progress;
don't claim a check is running or abandon an untracked background process.

Until verification finishes, keep the existing Claim and the role's held state. A worker records
`Verification hold:` with the remaining checks and passed checks and exits before `Needs review`;
a reviewer records the same hold under `Under review` and ends its run, since a role can't be resumed
while its run is active. This isn't `Needs a person:` or
`Waiting for input`. Check failures go back to the holder for a fix, not to a new claimant.
The Mac thread verifies current-head evidence, adds required captures where applicable, then
resumes the same session to finish the role's handoff. Only a worker with all required evidence
may enter `Needs review`; only a reviewer with its clean current-head stop may finish review.
