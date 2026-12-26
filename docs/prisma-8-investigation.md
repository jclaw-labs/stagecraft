# Prisma 6 → 8 investigation

Status: **partial, verification hold**, 2026-12-26. Owner: issue #508.
Repository baseline: `c0cb536cf1780d3d0748cf8527157c7ea7c3467d` (includes the
Next.js 16 upgrade from PR #512). This report changes no dependencies, generated
client, migration, or production behavior. It is not an upgrade branch.

## Recommendation

Keep Prisma 6 and both audit exceptions temporarily. Do not approve a version-only
upgrade to 8: its client and migration commands are different APIs. First finish
the host experiments below, then choose between a supported Prisma 7 bridge and
a full Prisma 8 port. A CLI-only dependency experiment is useful for advisory
triage, but cannot establish application compatibility.

Reassess on **2027-01-05**, or sooner if either advisory becomes reachable from
untrusted input or upstream supplies a compatible fix. This is a review date,
not a claim that a particular patch will be safe by then. Package publication
dates and newest versions in the issue have not been independently confirmed:
`npm view` was blocked by this sandbox's npm-cache permissions. No install,
audit, Docker, production build, or latency measurement ran here.

## Findings

| Question | Answer and confidence |
| --- | --- |
| Does 8 remove both advisories? | **Unverified.** The checked-in lock has `prisma@6.19.3 → @prisma/config@6.19.3 → effect@3.21.0 / deepmerge-ts@7.1.5`. Removing that parent might remove this path, but only the resolved candidate tree and audit can establish that neither package remains vulnerable through another path. |
| Can PostgreSQL skip 7? | Yes, the upstream PostgreSQL guide supports 6 directly to 8 using `prisma7Schema(...)`. This preserves the input schema, not the old query API or migration system. |
| Schema header and table names? | Through `prisma7Schema`, the existing `prisma-client-js` generator and datasource URL may stay, but 8 ignores those settings. Connection/configuration moves to its new `prisma.config.ts`. A model without `@@map` retains its exact model name as its table name, **not** a new snake-case or plural name. |
| ESM and toolchain? | The 8 guide requires TypeScript ≥5.9 and Node 22.18+ on the 22 line, 24.11+ on the 24 line, or 26+. The repository's `node >=20` and TypeScript `^5.7` declarations do not guarantee those minima. CI requests Node 22 without a patch floor. DB/web already use ESM; root TypeScript uses ESNext/bundler, strict mode and JSON resolution. Verify emitted contract JSON imports in Next.js and the separately bundled job function rather than switching the entire monorepo to NodeNext. |
| Migration history and CI? | **Not compatible unchanged.** Prisma 8 has no `generate` or `migrate deploy`; it emits contracts and uses `db sign`, `migration plan`, and `db migrate`. Old SQL history is not its input. Production CI currently runs both `db:generate` and `npx prisma migrate deploy`. |
| Netlify bundle and cold start? | **Not measured.** Removing native engines is not evidence that total functions shrink or fit the current plan. New runtime dependencies, contract artifacts and bundler behavior must be measured for the Next.js server function and the scheduled drain function. |
| Is the current exception narrowly scoped? | The lock and source imports are consistent with a CLI/config dependency path, not direct request-handler use. The advisory preconditions are narrower than “a vulnerable package is installed.” Actual build/runtime bundle reachability is still unverified; “CLI-time only” must remain a qualified risk assessment, not proof of safety. |

### Application work hidden by a version bump

- `packages/db/src/index.ts` creates/caches `PrismaClient` and exports its types.
  Prisma 8 instead consumes an emitted contract through `@prisma/orm-postgres`.
  Its `db.orm.public.Model` query builder is not a drop-in `prisma.model` client.
- `packages/db/src/driver.ts` defaults to Prisma's TCP engine and optionally
  selects `@prisma/adapter-neon`. Neither is the new PostgreSQL runtime wiring.
  Preserve local Postgres and deployed Neon behavior explicitly; do not silently
  remove the `DATABASE_DRIVER` contract. Confirm hosting/runtime support for the
  selected transport before replacing it.
- `apps/web/src/lib/auth.ts` passes the old client to `@auth/prisma-adapter`,
  wrapped by encrypted-account and hashed-session adapters. The locked Auth.js
  adapter declares a peer on `@prisma/client`; it does not establish support for
  the 8 query builder. A compatible adapter or a tested replacement is a gating
  task, including the wrappers' security invariants.
- Query callers include `packages/queue/src/worker.ts`, web routes, and
  `packages/db/prisma/seed.ts`. Port model types, JSON inputs, affected-row
  results, relation queries, transactions and error handling. In particular,
  preserve the queue's ownership-checked updates and webhook deduplication's
  transaction/unique-violation behavior, rather than mechanically changing
  method names. `packages/queue/src/types.ts` directly imports a generated type.
- `packages/db/src/schema.test.ts` guards against the removed
  `Site.blueprintType` field via generated-client metadata. Keep that behavioral
  protection when replacing client generation; a typecheck alone is not a
  replacement for validating what is selected/inserted.
- The eight current models have no `@@map`: `Account`, `Session`,
  `VerificationToken`, `User`, `IntegrationAccount`, `Site`, `SiteJob`, and
  `WebhookDelivery`. Existing migrations create quoted PascalCase tables.
  Require signing/verification against a migrated fixture with those names.
  Do not add table renames to make a speculative naming convention fit.
- The upstream 8 guide adds PostgreSQL runtime/platform peer packages, `pg`,
  its types, `dotenv`, and a Temporal polyfill. Keep platform peer versions
  aligned and inspect their resolved tree. Existing `DateTime` fields read as
  JS `Date` through the compatibility reader; do not introduce Temporal types
  merely as part of this upgrade.

### Migration safety is a separate prerequisite

The upstream flow signs an already-migrated database, emits a baseline into
`migrations/app`, and skips that baseline on the signed database. An empty
database instead applies it. The `_prisma_migrations` table is left behind;
Prisma 8 does not continue replaying the old SQL directory.

That cannot be adopted verbatim here. `scripts/migration-safety.mjs` protects
`packages/db/prisma/migrations`, checks SQL, and rejects edits/deletions of old
migrations. A new migration directory could escape its scanning entirely.
Keep the old history immutable and update the guard to cover the new format
before any cutover. Test the guard against an intentionally destructive new
migration, not just a no-migrations pass. Retain expand/contract safety while
old and new app versions overlap. Never run `db sign` against production as an
investigation step and do not follow the guide's history-deletion instruction
without a repository-specific, reviewed migration plan.

### Audit risk

GitHub's `effect` advisory describes excessive regex backtracking when an
affected template-literal schema decodes untrusted input; its fixed version is
3.22.1. The `deepmerge-ts` advisory requires merging recursive object graphs;
plain parsed JSON alone cannot construct that condition. Its fixed version is
8.0.0. These facts support a bounded exception for trusted CLI configuration,
not an assertion of zero exposure. Recheck transitive use and deployed bundles.

The allowlist's statement that the effect fix “needs prisma 7” is not verified
by this investigation. Check the exact 7 CLI/config dependencies before choosing
that route. Do not remove either exception because a parent package disappeared
from its manifest, because an audit omitted dev dependencies, or because a
CLI-only experiment passed while the application still uses the old runtime.

## Options and costs

These are scope comparisons, not measured engineering-hour estimates.

| Option | Cost / risk | Decision gate |
| --- | --- | --- |
| Retain 6 briefly, review January 5 | Lowest immediate change; both exceptions remain. Needs a dated review and a fresh assessment of exposure. | Recommended interim action only. |
| Move to supported 7 | Smaller query/API change than 8, but still needs config, generator/driver, toolchain and deployment validation. Could retain one or both advisories. | Resolve/audit the selected version first; reject a security-only upgrade that does not improve the tree. |
| Port directly to 8 | Largest scope: client/query and Auth.js integration, transport, generation, migrations/guard/CI, deployment measurements. Avoids doing two upgrades if it succeeds. | No adoption until auth/queue regressions, migration safety and Netlify evidence are complete. |

Follow-up issue creation is pending the host evidence and choice of path. Search
existing issues/PRs again on resume. The implementation follow-up must explicitly
include deleting both allowlist entries **after** a complete resolved-tree audit
proves removal/fixes, and must own the toolchain, Auth.js, migration guard and
deployment checks above. Do not present issue #508 as complete until the answer
comment, chosen-path follow-ups, and measurements are posted.

## Host verification plan

Run on the draft PR head, preserving command exit statuses and sanitized output.
These are **requested commands, not captured results**. No production database
or production deploy is part of the experiment. The coordinator has npm/network
and Docker; this worker deliberately did not redirect caches or install packages
to bypass the sandbox. The initial `npm view` attempts reported `EPERM` opening
the npm cache; their individual exit statuses were not captured.

### 1. Registry facts and unchanged baseline

```sh
git status --short --branch
git rev-parse HEAD
node --version
npm --version
npm view prisma dist-tags time --json
npm view prisma@8.0.1 version engines dependencies --json
npm view @prisma/orm-postgres@8.0.1 version engines peerDependencies dependencies --json
npm view prisma@7 version dependencies --json
npm view @prisma/config@7 version dependencies --json
npm ci
npm run db:generate
npm audit --json > /tmp/stagecraft-prisma6-audit.json
npm ls --all @prisma/config effect deepmerge-ts
npm run lint
npm run typecheck
npm run test
npm run build
npm run migrations:check
```

Run commands separately so an expected nonzero audit does not hide later checks.
Save the audit exit code alongside its JSON. If registry metadata cannot resolve
8.0.1 or contradicts the guide, stop the upgrade experiment and return that fact.

### 2. CLI-only advisory probe

This does **not** test the Prisma 8 application. On the same PR branch, first
require a clean tree; stop if anything else has changed. Baseline results above
must already be saved. The following modifies only the DB manifest and root
lockfile, resolves dependencies without executing package install scripts,
captures the comparison, then restores only those experiment-owned files:

```sh
test -z "$(git status --porcelain)"
npm install --package-lock-only --ignore-scripts --save-dev --save-exact prisma@8.0.1 --workspace=@stagecraft/db
npm audit --json > /tmp/stagecraft-prisma8-cli-audit.json
npm ls --all --package-lock-only @prisma/config effect deepmerge-ts
git diff -- packages/db/package.json package-lock.json > /tmp/stagecraft-prisma8-cli.patch
git restore -- packages/db/package.json package-lock.json
git status --short
```

Do not continue after a failed clean-tree precondition. Record each command's
status. This probe retains the 6 client/Neon adapter, so label the audit
**CLI-only**, never “Prisma 8 upgrade passes.” A final audit must run after the
complete port and removal of old client/adapter dependencies. Keep the two
allowlist entries unchanged during this investigation.

### 3. Database baseline, then the cutover rehearsal

Baseline commands use the repository's actual Prisma 6 deploy script against a
new local-only fixture database (not the normal dev or production database).
If that database name already exists, stop rather than overwrite it.

```sh
docker compose up -d postgres
docker compose exec -T postgres psql -U stagecraft -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE stagecraft_prisma8_probe;'
export DATABASE_URL=postgresql://stagecraft:stagecraft@localhost:5432/stagecraft_prisma8_probe
npm run migrate:deploy --workspace=@stagecraft/db
npm run migrate:deploy --workspace=@stagecraft/db
docker compose exec -T postgres psql -U stagecraft -d stagecraft_prisma8_probe -v ON_ERROR_STOP=1 -c 'SELECT tablename FROM pg_tables WHERE schemaname = '\''public'\'' ORDER BY tablename;'
```

The following commands are for a **subsequent, fully ported candidate**, not this
documentation-only PR. Prerequisites: reviewed Prisma 8 config in `packages/db`,
matching Postgres 17 capabilities (do not copy the guide's Postgres 18 setting),
emitted-contract output under `src`, client/auth/query rewrites, replaced scripts
and CI, and a guard that covers the new migration artifacts. After those changes,
against the migrated fixture only:

```sh
cd packages/db
npx --no-install prisma contract emit
npx --no-install prisma db sign
npx --no-install prisma migration plan --name init
npx --no-install prisma db migrate
npx --no-install prisma db migrate
npx --no-install prisma db verify
```

Capture the plan and SQL/artifacts: a signed existing database must not rename,
drop, or recreate application tables. Separately provision a fresh empty local
database and run `db migrate` with its URL to prove the baseline creates the
same schema. Preserve representative users, sessions, site jobs and webhook
deliveries across signing; exercise auth and ownership/deduplication tests.
Only then rerun the root lint/typecheck/test/build/audit/migration checks on the
complete candidate head. Do not run `migrate deploy` with the 8 CLI or repoint
the current production CI before this rehearsal succeeds.

### 4. Netlify measurements

First check the host has an authenticated Netlify CLI and a linked nonproduction
site. Do not install one implicitly. On both the unchanged baseline and the
complete candidate, using the same Node runtime, build environment and fixture:

```sh
command -v netlify
netlify --version
netlify build
find .netlify -type f -name '*.zip' -exec wc -c {} +
du -sk .netlify
```

Keep the function packaging/build output, per-function compressed and unpacked
sizes and the resolved dependency/contract list. `.netlify` total size is only a
diagnostic, not a function-size measurement. If no ZIPs are emitted, get the
actual packaged artifacts from that build/deploy; do not report zero bytes.
Use the same preview deployment process as the linked site, not a production
deploy. Record the plan's actual memory, timeout and size limits from its current
settings/documentation rather than asserting a free-tier fit from local build
success.

With two immutable deploy previews and a cookie jar for a dedicated fixture
session (never a person's session), request a route that actually queries the DB:

```sh
curl --fail --silent --show-error --cookie "$PROBE_COOKIE_FILE" -o /dev/null -w 'baseline ttfb=%{time_starttransfer} total=%{time_total}\n' "$BASELINE_PREVIEW_URL/api/auth/session"
curl --fail --silent --show-error --cookie "$PROBE_COOKIE_FILE" -o /dev/null -w 'candidate ttfb=%{time_starttransfer} total=%{time_total}\n' "$CANDIDATE_PREVIEW_URL/api/auth/session"
```

Ensure the response really authenticates the fixture session; a fast anonymous
response is not a DB probe. Repeat for warm requests and test the scheduled job
function's actual path. HTTP timings alone measure end-to-end latency, **not cold
start**. Correlate requests with per-function initialization/handler durations in
Netlify's logs or traces; identify verified fresh instances, keep sample counts
and report warm/cold distributions separately. If the host cannot expose genuine
initialization timing, leave cold start unmeasured instead of substituting the
first request. Do not publish cookies, credentials, database URLs or user data.

## Sources

Primary upstream documentation retrieved 2026-12-26:

- [PostgreSQL 6/7 → 8 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql)
- [Prisma 7 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7), for the alternative path only
- [Prisma 8 supported versions](https://www.prisma.io/docs/orm/supported-versions)
- [Configuration and compatibility reader](https://www.prisma.io/docs/cli/configuration)
- [Prisma 8 schema syntax and mapping](https://www.prisma.io/docs/orm/contract-authoring/psl-syntax)
- [Query/API comparison](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7)
- [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
- [DeepmergeTS advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)

Repository evidence: root/DB/web manifests and lockfile, DB schema/client/driver,
Auth.js integration, queue worker, `.github/audit-allowlist.json`,
`.github/workflows/ci.yml`, and `scripts/migration-safety.mjs` at the baseline
SHA above. Upstream examples describe expected behavior, not observed results
for Stagecraft.
