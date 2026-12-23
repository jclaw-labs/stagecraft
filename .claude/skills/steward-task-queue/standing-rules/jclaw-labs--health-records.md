# My standing rules for the health-records queue

These are my own standing approvals for the Steward on jclaw-labs/health-records. I approved them in the Health records project on 2026-12-21 ("yes" to the coordinator's proposal that the steward merge PRs itself, with limits). When something below fits, you already have my yes. Don't wait for me, and say what you did in the tick report.

## Go ahead without asking

- **Merge a reviewed PR.** Merge a `Ready to merge` PR when all of these hold:
  - its final review ended in a clean stop on the PR's current head, with no must-address finding declined or deferred;
  - the head contains current main (`merge-check` exits 0), or a merge of the head into current main passes lint, typecheck, `npm test` and `npm run test:db` in a throwaway worktree (say which in the merge comment);
  - the PR doesn't fall under "Still mine" below.
  Mark a draft PR ready for review first, and post a one-line merge comment naming the reviewed head and the checks. While GitHub Actions is blocked by billing, the local checks above stand in for CI. Close the owner issue if the PR body didn't.

## Still mine

I merge these myself:

- PRs that touch encryption or key handling (`src/crypto/`, record or vault encryption, key rotation).
- PRs that touch sign-in, sessions or auth (`src/server/auth/`, OAuth callbacks, JWKS).
- PRs that touch the mental health filter or sensitivity tagging (`src/filter/`).
- PRs that touch audit logging (`src/audit/`, the audit migration or its grants).
- PRs that touch deploy config (`deploy/`, `docs/runbook.md`, anything under `.github/workflows/`).
- Any PR that adds or changes a standing-rules file.

When unsure whether a PR falls under this list, treat it as mine.

## Decisions that wait on me

Anything else that needs me goes in the daily decision digest with your recommended default. Items under "Still mine" wait for my answer however long it takes.
