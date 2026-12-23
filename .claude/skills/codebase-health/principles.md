# Codebase principles

What a healthy personal project looks like. Agents follow these when they write code, and the
weekly `codebase-health` pass measures drift from them and files the fixes. This file is the one
place they are written down: the skill says how to find drift, and each project's `AGENTS.md`
points here.

We believe strongly in deterministic checks. A check runs on every change, never forgets and
never argues, so it is the first tool for improving a project, and the preferred way to hold
every principle below. Reach for a doc rule, a review note or a reminder only when no check can
do the job.

1. **Machines enforce the rules.** A mistake that recurs gets a check, hook, lint rule, type or
   test, and a rule written in prose is a check still to write. A good rule that fires on old
   code gets a ratchet: a committed baseline that may only go down. Checks run where they cost
   nothing per run: the local check script, git hooks, the test suite or a Claude hook, never a
   hosted GitHub Actions job.
2. **Feedback is fast.** A full check run takes at most 10 minutes in every project, and a budget in the check script
   keeps it there. A slow one is staged: build, then the suites a change touches, then the full
   matrix, stopping at the first failure and rerunning only what failed. Suites run in parallel,
   builds run once, and nothing waits on a fixed sleep.
3. **Fix causes, not repeats.** An area fixed three times, a revert, a flaky test, a review
   finding that recurs or a red main with one cause gets the process change that stops it.
4. **Docs say only what checks can't.** Agent docs point at files, commands and scripts that
   exist, and a check keeps them honest.
5. **One way to do each thing.** UI uses the design tokens and shared components, never raw
   values. A component or function splits rather than gaining another mode flag. Layers call
   one way, enforced by import rules. New code reuses the existing helper instead of copying it.
   Files are named and placed so a search finds the existing version. A file that many changes
   pass through is split so parallel work doesn't queue behind it.
6. **Types carry meaning.** Dates, IDs, enums, units and states are types, not plain strings.
   External data (APIs, model output, files, headers) is decoded once at the boundary into typed
   values. Each schema has one source; any copy is generated from it or checked against it.
7. **Guardrails stay on.** No unexplained suppressions, skipped or focused tests, or swallowed
   errors. A test must be able to fail, and a flaky one is fixed, not rerun.
8. **Comments are links.** A code comment holds only an external URL or a tool directive
   (`noqa`, `shellcheck`, a marker a check reads, a script header its `--help` prints), unless
   Jackson asks for one at a specific place. Rationale goes in the PR body or commit.
9. **Agent context stays lean.** Each skill stays under 16K characters, always-loaded files
   (`CLAUDE.md`, `AGENTS.md`, `REVIEW.md`) under 24K combined, and linked docs under 24K each, with
   long material in reference files read by section. Generated files, one-line blobs, assets
   and inline file lists stay out of search results.
10. **Code that changes together lives together.** Large, often-changed files are split by
    area, and dead code, unused exports and dependencies, TODOs nobody owns, and stale branches
    and PRs are removed.
11. **A fresh clone just works.** Setup steps run as written.
12. **Tests earn their place.** The testbed stays lean: a test that fails any of these is deleted,
    merged or rewritten.
    - It can fail for a real bug: break the code on purpose and it fails.
    - It checks behavior, not text: it calls the code and asserts on a result, never that a
      source file contains a string or that a label equals its own literal. A structural rule is
      a general lint or ratchet, not a test about one line.
    - One test per behavior, at the cheapest level that catches it. Of two tests that fail for
      the same bugs, the slower one goes.
    - A variant (time zone, sanitizer, compiler mode, release build) runs only the checks whose
      result it can change, passed in as a parameter where possible, not the whole suite again.
    - It is deterministic: no real-time waits and no dependence on load, the clock or order.
    - It is worth its seconds: cost is run time times variants times runs a day. A case over
      1 second or a suite over 30 seconds states its reason.
    - It tests the product. Tests of check tooling stay only where a tooling bug would report a
      broken app as passing.
13. **Few third-party dependencies.** Each dependency costs updates, advisories, build time and
    behavior nobody here wrote. Add one only when it does real work that the platform, the
    standard library or a small in-repo helper can't, and never a second library for a job one
    already does. Direct dependencies are listed in a committed allowlist or held by a ratchet,
    so adding one is a deliberate, reviewed edit.
    The ones kept stay current: no known advisories, no unsupported or end-of-life versions,
    and no major version so far behind that the upgrade becomes a project of its own.

Something that keeps costing time and fits none of these still counts; the pass files it under
the closest principle and says why.
