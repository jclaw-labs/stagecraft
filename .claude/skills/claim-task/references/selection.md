**`Blocked by issue` and `Touches` are single text fields, so splitting them on whitespace is the normaliser's job** — `"134 96"` becomes `[134, 96]`, not `["134 96"]`. Forgetting is the likeliest bug in this step, so `task-queue` reports an entry that still carries a space rather than reading past it. Replay GitHub's scoped Claim comments and normalize the active event's value into the queue record; use the custom field only to audit and repair its projection. For settlement, pass the complete active scoped Claim event rather than that field.

When the caller can list open PRs, set `open_prs` on every record, in-flight ones included and not only `Ready` ones, to the open PR numbers that implement that issue, matched the way `task-queue snapshot` matches them: a PR whose body has a closing keyword (`close`, `fix` or `resolve` in any tense or case) followed by `#n`, or whose head branch is `claude/issue-<n>` or `claude/work-issue-<n>`, alone or followed by `-` and a suffix. `next` then sorts a `Ready` issue with an open PR after every `Ready` issue without one, tells the worker to adopt or verify that PR rather than implement again, and warns about it as a stewardship finding. An in-flight record's `open_prs` is what keeps a second worker off a branch it already holds, so filling only the `Ready` records misses that hold. A record without the field is read as having no open PR, exactly as before the field existed. `task-queue snapshot` below fills it from the PRs it maps.

When you normalize by hand, set `capped_closes` on each `Ready` record to what `task-queue capped-closes` counts under GitHub, or, under Linear, to the distinct PRs in `<!-- capped-close:<pr> -->` lines newer than the last `Answered:` or Steward `Respecified:` comment. Two or more make the record ineligible. An omitted field reads as none, so leaving it out skips that check.

For review selection, derive `stack_ancestors` from the complete live PR graph and owner
mappings. It contains every open owner issue below that issue in its stack, bottom-first or in
any other stable order. Every `Needs review` record must carry the field. Use `[]` only when the
live graph proves there is no unmerged owner ancestor; an omitted record is ineligible, and
malformed or cyclic ancestry stops selection. A descendant waiting in `Needs review` cannot
block its ancestor, while its ancestry keeps it behind the bottom. Descendants in `In progress`,
`Under review`, or `Ready to merge` retain their file locks, as does every unrelated in-flight
issue. The default `Ready` selection remains backward-compatible and does not require stack
ancestry.

Before selecting `Needs review`, fresh-read the review session identity and every candidate's
implementation author or session identities. Normalize each candidate with
`implementation_authors` as a unique, nonempty array of session tokens, and pass the validated
reviewer session token only through `--reviewer`. The executable derives self-review
exclusion by exact membership, and caller-supplied `review_excluded` is ignored. It reports
self-authored exclusion, keeps excluded records as file-lock holders against implementation picks
(like any unclaimed review, they hold nothing against another review pick), and lets canonical ordering
or `--prefer` choose only among eligible non-self-authored records.

Each candidate also carries `runtime_target`, the runtime target its implementation PR's agent
context records (`cloud`, `local`, `either`, `both`, or `null` when there is none), and the
reviewer passes its own runtime as `--runtime cloud` or `--runtime local`. A record that runtime
cannot certify is ineligible but holds its files exactly like a self-authored one; `review-task-queue`
owns how the target is read, from the owner's bottom unmerged PR.
