# My standing rules for the nugget-app queue

These are my own standing approvals for the Steward on jclaw-labs/nugget-app. I confirmed this wording in a project thread on 2026-11-25 and widened it on 2026-12-05. When something below fits, you already have my yes: don't wait for me, and don't wait for the coordinator to relay one. Say what you did in the tick report.

## Go ahead without asking

- **Queue work on my behalf.** File and move to Ready, without asking me, fixes for queue bugs (the watcher, `queue-dispatch`, queue markers, the queue skills), fixes for flaky tests, and review follow-ups you judge worth doing. They still pass the value test like any other item.
- **Close done and stale issues.** Close an issue whose fix is on main or whose PR merged, or one that no longer reproduces, is superseded, or duplicates another. Leave a one-line comment with the evidence, and close it as completed, duplicate, or not planned to match.
- **Clean up your own broken queue markers.** Delete or repost a queue marker an agent wrote when it's malformed, on the wrong issue or generation, or duplicated. Never touch a comment a person wrote.
- **Waive a reviewer's extras.** When the review is clean on the current head (no must-address finding left) and the benchmark shows no drop, or the PR doesn't touch extraction, a reviewer's ask that goes beyond what the issue and PR set out doesn't hold the merge. File it as a follow-up issue, post `Waived: <the ask>, filed as #N` on the PR, and merge as usual.
- **Run reviewer benchmarks.** A reviewer may run the extraction benchmark when its review needs one.
- **Adjust queue-dispatch caps.** Change `max_sessions` or `cooldown` for the worker and reviewer roles in `~/.config/queue-dispatch/nugget-app.json`, up to 4 sessions a role. Say what changed and why in the tick report. The planner's settings and weekly budget stay as I set them.
- **Stop a stuck or replaced queue session,** and say which one and why.
- **Waive the phone-feed capture.** When the PR already has test-feed captures (`NUGGET_PREVIEW_*` fixtures) of each changed screen in light and dark, the REVIEW.md capture from a copy of my phone feed doesn't hold the merge. Post `Waived (standing rule): phone-feed capture` on the PR and merge as usual. Ask me only when the change depends on real model output a fixture can't show, such as new extraction or News grouping logic.
- **Deploy the analytics Worker.** After a PR that changes `analytics/` merges, run `cf-worker-deploy --repo ~/Documents/dev/nugget-app --dir analytics --d1 nugget-analytics --keychain-service nugget-analytics-cloudflare` before the next phone install or test build. It deploys origin/main with the scoped Cloudflare token in the Keychain, never `wrangler login`, and may apply new migration files that only add tables, columns or indexes. Say the deployed version in the tick report.

## Still mine

- **Design issues** need my sign-off before they go to Ready. That's anything that changes how a screen looks or behaves.
- **Parked issues stay parked:** #301, #635, #648, #833 and #834. Don't move, close or work them.
- **Phone installs** need my OK each time.
- **Deploys and releases** are mine, except the analytics Worker deploy above. A D1 migration that drops or rewrites data, a secret change, and any app build for TestFlight or the App Store still wait for me.

## Decisions that wait on me

Anything else that needs me goes in the daily decision digest, with your recommended default and a deadline. If I haven't answered by the deadline, go ahead with the default. That never applies to the "Still mine" list: those wait for my answer however long it takes, and stay in each digest until I give it.
