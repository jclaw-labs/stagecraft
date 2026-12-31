# PR review guidelines

Shared review rules for pull requests. Reviewers, human or agent, read this file with the repo's own `REVIEW.md` and the `AGENTS.md` / `CLAUDE.md` files from the root down to each changed directory; those rules outrank this one. Project repos get it as a vendored copy at `.claude/REVIEW.base.md`; edit it in local-config, in `repo-tools/dot-agents-base/REVIEW.project.md`.

## Review behavior

**Only leave actionable review comments**
Don't describe what the code does. Comment only on a concrete bug, a security or correctness problem, a user-facing problem, or a specific actionable improvement. Don't comment on what CI already catches: type errors, failing tests, lint, formatting.

**Judge the approach before the details**
Before line comments, ask whether the change fixes the cause or a symptom, whether a materially simpler change, an existing helper, or the codebase's usual pattern for this kind of change would meet the same requirement, and whether new code belongs somewhere shared. If the approach is wrong, say so once at the top as `must` or `should`, name the precedent or alternative, and skip details it would make moot. Don't treat what the description calls a placeholder or first pass as the headline defect.

**Grade every finding**
Start each finding with `must` (blocks merge: a bug, data loss, a security hole, or a test that can't fail), `should` (fix if a `defect`: a design choice that will cause friction), or `consider` (optional; never blocks: a judgment call), then `defect` (behaves wrongly, or changes behavior without a required regression test) or `preference` (how you'd have written it). When a finding is a way around a check, such as input that slips past validation or an auth guard, grade it by who could actually send that input: if no real user, caller, or attacker can, it is `consider` at most.

**Say how you know**
Say whether you established a finding by running code, searching, or reading. Phrase a claim you could only read as something to check, not as fact, and drop any number you can't reproduce. If you can run code, prove a finding before you write it: break the code under test, or build the input that breaks the claim. Never touch a shared database or production to do it.

**Don't repeat other reviewers**
Skip a finding another reviewer already made unless you add a reproduction or a refutation. A finding the author declined with a counterexample stays declined unless you refute the counterexample, and one declined and filed in the tracker stays declined unless the head changes what it's about.

**Check what the diff doesn't show**

- Follow every changed flag, option, signal, or registration to all of its call sites, including ones the diff doesn't touch.
- Trace each guard to where it actually runs (CI runner, worker, cron, client, fresh clone) and check the condition that holds there.
- In code the typechecker can't see (untyped JS, Python, SQL, config, shell), confirm every API, method, and option the diff calls exists in the installed version.
- Flag a test that would stay green if its subject were deleted or its condition flipped.
- Flag requirements the linked issue names that the code silently defers, and plan gaps: a race, a permission model, a migration path, a way to roll it back.

**Review the PR's scope; file new asks as follow-ups**
Judge the PR against what its issue and description set out. A new requirement beyond that scope, such as a new test corpus, wider coverage, or a refactor of code the PR only calls, goes in the tracker as a follow-up issue and doesn't block: grade it `consider` and link the issue in the finding. This doesn't cover a defect in the change itself, a regression test the fix needs, a requirement the linked issue names, or a rule in the repo's `REVIEW.md`; those keep their usual grade.

**On re-review, check the last round's fixes first**
Commits that answer earlier comments are the least-exercised code in the PR.

## Code

**Flag common LLM artifacts**

- Happy-path-only code: unhandled empty, null, boundary, timeout, or partial-failure cases.
- Almost-right logic: off-by-one bounds, inverted or incomplete conditions, a missing `await`, races between requests or jobs.
- Errors caught where convenient rather than where they can be handled.
- Defensive checks for states that can't happen, and fallbacks on a cutover that should work or fail loudly.
- Abstractions with one caller, and options nobody sets.
- Layered patches on an earlier attempt instead of a coherent rewrite.
- Comments that narrate the change or are written for the reviewer.

**Fallbacks look like what they are**
A value shown when real data is missing (a cut-down title, a default place or category, a placeholder name) needs a check of what it renders: a test of the rendered output or a screenshot of that state. Store a missing value as missing, not as the default it displays as, so later work can still fill it and a check can tell the two apart.

**Names match what the code does**
Flag a `get*` that mutates its input or has side effects, an `is*` / `has*` that isn't boolean, a name that describes the implementation instead of the intent, and anything exported only so a test can reach it.

**Liveness checks allow for gaps and lost state**
A check that samples a process or file at poll time and acts on what it sees (stopping a session, releasing a claim) must hold up when polls are far apart, such as when the machine sleeps or the watcher is down, and when the evidence disappears between polls, such as a child process that worked and then exited. Flag a rule that reads a long gap or a falling counter as inactivity. Flag a liveness poll that can match itself, such as `pgrep -f` with a pattern that is in the polling shell's own command line, and a wait whose only exit is a lock or file that a crash leaves behind.

**A wait runs after every filter that can drop what it waits on**
When one item gives way to another (a file lock, a collision, a priority), apply that after every check that can still drop the item it gives way to, such as a cooldown, a hold, or a cap. Otherwise the waiting item stalls behind one that never starts (local-config PR #1209).

**Stack-specific checks**

- TypeScript: type parsed JSON and external input as `unknown` and narrow it; model exclusive states as a discriminated union, not optional fields or parallel booleans; no `any` or `@ts-ignore`.
- React: derive values during render instead of copying them into state with `useEffect`; stable keys, never an index on a list that can reorder; effects clean up what they start.
- SQL: indexes match the new `WHERE`, `ORDER BY`, and joins; a deliberate `ON DELETE`; no N+1 loops; no transaction held open across a network call; migrations safe on a live table.
- Shell: quote expansions, check exit status, and don't assume a tool or flag the target machine may not have.

**Tests**
A test must exercise the delivered path (the route, or the component mounted through its real parent), not a parallel helper. A regression test fails without the fix.

## Pull requests

**Descriptions explain motivation and evidence**
A description explains why the change is made, not a recap of the diff. A change to what users see needs screenshots. Past about 400 hand-written changed lines, not counting generated files and lockfiles, name the seam it should be split along.

**Screenshots are checked evidence**
A UI change with no screenshots of the changed element, and no stated reason such as no visual delta, is a must finding. So is a screenshot set the repo's `REVIEW.md` calls for that is incomplete. List each screenshot in the review as viewed, with any finding.

**Interactions are checked in motion**
When the owner issue carries `Interaction: yes`, follow the `interaction-quality` skill (`skills/interaction-quality/SKILL.md` beside this source file, `.claude/skills/interaction-quality/SKILL.md` in a project). Open each filmstrip, compare the probe numbers with the issue's motion contract, and list both as viewed, with any finding. Where the project has no probe yet (nugget-app's is issue #1813), step through a simulator or browser recording frame by frame instead, and list the frames or timestamps examined and any measurement gaps. Stills alone are not motion evidence; missing evidence or a contract mismatch is a must finding. A PR that changes a gesture, animation or transition without the marker gets a `consider` asking for the marker and contract. After two review rounds with findings on how a Codex UI PR looks or feels, apply the skill's Mac Opus takeover.

**Clean up what the change leaves dead; keep unrelated edits out**
Ask for removal of anything the PR makes dead, and flag unrelated edits, stray files, and documentation churn the change doesn't need.

## Keeping the repo's REVIEW.md useful

**Turn each bug into a rule or a check**
A bug-fix PR adds its lesson to the repo's `REVIEW.md` as a general rule, or says in its body why none fits. Prefer a check that fails on the bug over a rule. Fold a lesson into an existing rule when one covers it, and cite the issue or PR once. Keep the file under about 200 lines; past that, the steward merges or cuts rules, starting with ones a check now enforces.
