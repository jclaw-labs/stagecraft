### 1. Resolve and validate the profile

Derive `<skill-dir>` from the path used to read `SKILL.md`; do not assume the current
working directory.

Use the profile path selected by the user. Otherwise resolve it with the sibling resolver, run
from the repository being stewarded:

```bash
profile="$(<skill-dir>/resolve-profile --output "$(mktemp)")"
```

It reads the `origin` remote as `owner/repository` (pass `--repository owner/repository` to
override) and prefers `profiles/<owner>--<repository>.json` beside this file. With no
repository-specific profile it instantiates the owner-wide `profiles/owners/<owner>.json` for
that repository, so every `jclaw-labs` repository resolves to GitHub Issues without a file of
its own. An owner-wide profile is a template and fails validation until it is resolved.

Run the sibling validator by that explicit path before any tracker read:

```bash
<skill-dir>/validate-profile "$profile"
```

Stop before tracker access if resolution or validation fails. Report the profile path and
validation error; do not infer missing mappings or capabilities. Before accepting a profile,
the validator also runs the sibling dependency-free schema checker. That checker implements
and audits every assertion keyword used by this bundled schema, including `oneOf` and
`additionalProperties`; it is not a general-purpose Draft 2020-12 implementation.

#### Cursor Cloud GitHub credential

In Cursor Cloud, disable shell tracing before expanding
`GH_JCLAW_LABS_ISSUE_TOKEN`, then guard each GitHub tracker request without terminating
independent work:

```bash
set +x
api_version="$(jq -er '.tracker.api_version' "$profile")"
github_queue_api() {
  set +x
  if [ -z "${GH_JCLAW_LABS_ISSUE_TOKEN:-}" ]; then
    printf '%s\n' 'github_queue_api: GH_JCLAW_LABS_ISSUE_TOKEN is required for GitHub queue traffic' >&2
    return 64
  fi
  GH_TOKEN="$GH_JCLAW_LABS_ISSUE_TOKEN" gh api -H "X-GitHub-Api-Version: $api_version" "$@"
}
```

The helper derives the API version from the validated profile and is the executable form of
`GH_TOKEN="$GH_JCLAW_LABS_ISSUE_TOKEN" gh api -H "X-GitHub-Api-Version: $api_version" ...`. Route
every Cursor Cloud GitHub queue read and write through `github_queue_api`; this includes
every GitHub queue API read and write. Cursor Cloud agents must not invoke provider operations such as
`list_issue_fields` or `list_issues`, because those provider tools cannot inherit this
command-scoped shell credential. Never print, trace, or persist the secret. If the secret is
missing, stop issue-side GitHub traffic for this tick; do not fall back to ambient `gh`
authentication, `GITHUB_TOKEN`, or another credential. Report the issue capability gap, continue
independent Git and PR probes, and recheck at the next stewardship tick. Classify a rejected
operation by the capability and throttle rules under Backend operations rather than treating every
`403` as loss of every queue capability.

This is only for GitHub queue traffic; local agents keep their existing authentication, and the
secret does not apply to Linear, git transport, branch pushes, or pull-request tools.

For a GitHub profile, resolve the attribution once with `claim-task`'s sibling `task-queue` and
retain it for every comment write and replay. It is the writing model's shorthand, such as
`[Opus 5.5 Medium]`, or the profile's `writes.comment_prefix` when the model can't be named:

```bash
comment_prefix="$(<claim-skill-dir>/task-queue comment-prefix --profile "$profile")"
```

`task-queue`'s own claim and handoff writes resolve the same value. A Claude Code subagent puts
`TASK_QUEUE_COMMENT_PREFIX=<the prefix its brief names>` on this command and on every
`task-queue` command, since detection would read its parent's transcript and an export does not
outlive one shell call.

For a Linear profile, inspect `writes.mutation_capability` before planning a write. A supported
profile explicitly acknowledges `cooperative-immutable-event-writers` and that hard-delete
detection is unsupported. It also requires `steward-only-two-phase` Queue transitions. If the
profile reports `supported: false`, or the environment cannot guarantee that every event-capable
integration follows both policies, report **Linear mutations unsupported** and perform no Linear
mutation. Read-only audit and normalization may continue.
