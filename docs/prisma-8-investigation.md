# Prisma 6 → 8 investigation results

Decision date: **2026-12-26**. Owner: issue #508; investigation PR #521.
The coordinator supplied host evidence at
`57f560223279d5cfeff09c4134bc51f2155e7e84`, including Next.js 16 from PR #512.
The worker read the outputs; it did not execute the host experiments. These are
historical results, not current-head application checks. Review of PR #521 added
the build-trace, `--omit=dev` and call-count checks. This PR changes docs
and allowlist rationale only, not dependencies, queries, migrations or exemptions.

## Decision and follow-ups

**Stay on Prisma 6.19.3 now, skip 7 as a security-only bridge, and gate a later
Prisma 8 port.** Direct 6 → 8 is the working route; the incremental route through
7 stays open for issue #522 to decide (§4). Version 8 removes both old advisory findings in scratch
dependency trees but introduces vulnerable `tar`, so the audit gate still fails.
Smaller minimal bundles do not outweigh that finding, unresolved Auth.js
compatibility and observed startup risk.

- **Issue #522** owns reassessment by the queue Steward on its **January 5,
  2027** pass, or first subsequent pass. Reassess sooner on a compatible upstream
  fix or changed exposure. This queue issue is the durable trigger, not an
  additional timer or a promise that an 8.0.x patch will be safe by then.
- **Issue #523** owns the gated port: dependencies/toolchain, auth/queries,
  connections, migration guard/CI, Netlify evidence and deletion of **both** old
  exceptions after the complete application tree passes the audit gate.
  Adoption is gated on reassessment and the implementation criteria.

## 1. Advisories: old findings clear, but the gate stays red

Registry on December 26: `prisma` latest **8.0.1**, published **2026-12-22 at
20:09 UTC**; `prev` **7.10.1**. Lockfile-only scratch copies produced:

| Tree | High-severity package entries | Findings |
| --- | ---: | --- |
| Current 6.19.3 | 4 | @prisma/config, deepmerge-ts, effect, prisma |
| CLI 7.10.1, client 6 retained | 4 | @prisma/config, effect, new mysql2, prisma; deepmerge-ts clears |
| CLI 8.0.1, client 6 retained | 1 | tar; neither old finding remains |
| Target-8 manifest set | 1 | tar; effect resolves to 4.2.0, deepmerge-ts is absent |

Counts are vulnerable **package entries**, including npm meta-vulnerabilities,
not independent advisories. Every `npm audit` returned 1. The target-manifest
probe removed old root/DB client, Neon adapter and CLI declarations, adding the
five `@prisma/orm-*` packages, pg, @types/pg, temporal-polyfill, dotenv and CLI 8.0.1.

**Limit:** candidate audits are scratch dependency experiments, not a ported
application. Even the target-manifest probe gets `@prisma/client@6.19.3` back
through Auth.js's peer dependency. CLI-only probes intentionally retain it.

The new path is `prisma@8.0.1 → @prisma/compute-sdk@0.53.0 → @vercel/nft@1.11.18
→ @mapbox/node-pre-gyp@2.0.3 → tar@7.5.24`. The target-manifest command
`node scripts/audit-gate.mjs .` returned **1**, warned both old entries were
removable and errored on about 20 high tar advisories. Most require tar ≥8.0.0;
one requires ≥8.0.2. `npm audit fix` on the CLI-only tree returned 1, leaving
tar 7.5.24. No override or replacement exception is approved. Locked package
entries grew from **590 to 975** in the CLI-8 probe.

`npm audit --omit=dev` still lists tar and esbuild because of Auth.js. Its
adapter keeps `@prisma/client@6.19.3` in the tree, and that client declares
`prisma: "*"` as an optional peer, so npm marks the CLI and its dependencies
`devOptional` rather than `dev`. In a scratch tree without the adapter, tar became
`dev` and `--omit=dev` exited 0. The current tree has the same effect:
`--omit=dev` lists all four high packages. The gate runs plain `npm audit`, so
resolving Auth.js alone would not turn it green.

**Limit:** npm's flags describe installation, not what gets deployed. The current allowlisted gate's success does not mean the packages
have been fixed.

### Current exception risk

`@prisma/config@6.19.3` pins effect **3.21.0** and deepmerge-ts **7.1.5**.
`@prisma/config@7.10.1` pins effect **3.20.0** and deepmerge-ts **8.0.2**.
The old “fix needs prisma 7” rationale is wrong: 7.10.1 retains vulnerable
effect and adds mysql2 in this experiment.

The effect advisory concerns untrusted input decoded by affected template-literal
schemas; fixed 3.x starts at 3.22.1. The deepmerge-ts advisory needs recursive
object graphs in merging, which plain JSON alone cannot create; fixed starts at
8.0.0.

The allowlist's old note, CLI-time only with trusted config, is **still accurate**
for 6. A local production build's Next.js traces (38 traces, 1,067 files) contain
no file from `effect`, `deepmerge-ts`, `@prisma/config` or `prisma`, and the
server output names none of the first three. No tracked source imports any of the
four. `drain-jobs` bundles only two local files, because it calls the web app
over HTTP.

**Limit:** this checked a local build, not the deployed Netlify artifact, and is
not a zero-risk assertion. It does not excuse the new tar path. This PR changes
only `reason`/`removeWhen`; both advisory IDs, scopes and exemptions remain.

## 2. Direct 6 → 8: schema works, application and CI need a port

The PostgreSQL guide permits direct 6 → 8 via `prisma7Schema(...)`. The host
emitted our real schema unchanged using **Postgres 17** capabilities, not the
guide's Postgres 18 example. One warning: `Site_slug_idx` duplicates unique
`Site_slug_key`.

| Area | Required change |
| --- | --- |
| Schema header | The compatibility reader allows the old generator/datasource URL text, but 8 ignores those settings. Use its new prisma.config.ts for connection/capabilities/output and ship emitted contract JSON/types, not generated PrismaClient. |
| Table names | No @@map means the exact model name, not automatic snake-case/plural names. All eight PascalCase tables remain: Account, Session, VerificationToken, User, IntegrationAccount, Site, SiteJob, WebhookDelivery. |
| ESM | DB/web already use ESM; root TS uses ESNext/bundler, strict mode and JSON resolution. Verify contract JSON imports in Next.js (the drain-jobs function imports no database code); no demonstrated need to convert the whole monorepo to NodeNext. |
| Minimums | 8.0.1 engines: `^22.18.0 || ^24.11.0 || >=26.0.0`; TS ≥5.9 in the 8 guide. Root Node ≥20 / TS ^5.7 declarations do not guarantee these floors; enforce them for CI/build/runtime. 7.10.1 engines: `^20.19 || ^22.12 || >=24.0`. |
| Auth/client | Latest Auth.js adapter 2.11.3 peers on @prisma/client (`>=2.26.0 || >=3 || >=4 || >=5 || >=6`), not the new query builder. Resolve adapter compatibility while preserving encrypted account tokens and hashed sessions; replace exported/cached client and generated types. |
| Transport | Preserve DATABASE_DRIVER, local Postgres and deployed Neon when replacing engine/Neon adapter wiring; it is not a drop-in constructor change. |

The source has **91 model calls in 37 non-test source files** and **38 test
files mentioning Prisma**: 16 update, 15 findUnique, 15 findFirst, 12 updateMany,
10 findMany, 9 upsert, 6 deleteMany, 4 delete, 4 create. Special cases: health
`$queryRaw`, Resend array `$transaction`, webhook interactive transaction and
P2002 handling (**8 reports sqlState 23505**), three queue atomic increments,
seed script. One `updateMany` is the lease heartbeat in
`packages/queue/src/worker.ts`, split across lines, so a single-line grep misses it. Preserve queue ownership checks and the generated-client guard
against the removed Site.blueprintType field.

**Limit:** counts scope the port, not measured engineering hours or proof of
auth/query/driver compatibility. A `nodejs24.x` label alone does not prove the
deployed patch meets 24.11.0.

### Migration rehearsal

Scratch project, real schema, **Postgres 17.9**, two throwaway local databases
(since dropped): 6 `migrate deploy` applied **14 migrations**, then no-op,
leaving eight PascalCase tables plus `_prisma_migrations`.

| Step | Observed result |
| --- | --- |
| 8 contract emit | Exit 0, unchanged schema, duplicate-index warning above |
| Populated fixture db sign | Exit 0; one row each in User, Site, SiteJob, WebhookDelivery |
| migration plan --name init | Exit 0; 30-operation baseline |
| Signed DB: db migrate twice, db verify | All exit 0; migrations no-op; four row counts unchanged; public-schema pg_dump before/after identical |
| Empty DB: db migrate twice, db verify | All exit 0; 30 operations then no-op |
| prisma generate; prisma migrate deploy under 8 | Both exit **2**, CLI.V7_COMMAND |

Pasted host excerpts:

```text
✔ Database signed
✔ Planned baseline (30 operation(s)) + 0 operation(s)
├─ (no operations)
existing-db public schema diff (before vs after):
diff rc=0
✘ [CLI.V7_COMMAND] `prisma generate` is a Prisma 7 command and is not available in Prisma 8
✘ [CLI.V7_COMMAND] `prisma migrate deploy` is a Prisma 7 command and is not available in Prisma 8
```

**Limit:** the empty-from-baseline dump differs in column order,
`now()` vs `CURRENT_TIMESTAMP`, and absence of `_prisma_migrations`. The host
read the diff and saw nothing else, but did not normalize it mechanically.
Four preserved rows do not test production backfills, rollback/old-new overlap
or full query/auth behavior.

Prisma 8 uses contract signatures/new baseline artifacts, not the old SQL
history as migration input. CI's `db:generate` and production `migrate deploy`
**break unchanged**. The guard blind spot was confirmed in a scratch clone:
committed DROP TABLE Site under `packages/db/migrations/app/x_drop/` in
`migration.sql` and `ops.json` passed. Deleting old
`packages/db/prisma/migrations` failed with edited-migration (exit 1).

```text
$ migration-safety with DROP TABLE under packages/db/migrations/app
migration safety: 0 new migration file(s) since c0cb536cf178 (merge base with origin/main)
ok: no backward-incompatible migration changes
rc=0
```

**Limit:** this proves a future-path blind spot, not destructive current
migrations. Issue #523 requires guard coverage/regression **before** adoption,
immutable old history, expand/contract-safe CI and a full rehearsal. Do not
copy the guide's history-deletion instruction or sign production experimentally.

## 3. Netlify fit is unproven; local startup warns against a blind upgrade

The actual baseline preview deploy `6b2ff96560673320ef3ca8b7` API reported:

| Function | available_functions[].s | Runtime |
| --- | ---: | --- |
| ___netlify-server-handler | 67,790,762 | nodejs24.x |
| drain-jobs | 349,913 | nodejs24.x |

**Limit:** this field is undocumented in the evidence and was interpreted as
bytes, not established as compressed/uncompressed size or proof of free-plan
fit. No complete Prisma 8 app was deployed; its function sizes are **unmeasured**.
Actual plan limits, memory/timeouts and deployed Node patch remain to be checked.

Current local Next trace: **1,067 files / 129.5 MB raw**; Prisma-matching paths
**94.7 MB**, including the **18.5 MB macOS engine Netlify does not ship**.
Lambda engine: **16.7 MB**. Minimal one-query @vercel/nft probes:

| Probe | Files | Raw MB | Gzip MB |
| --- | ---: | ---: | ---: |
| Prisma 6, Lambda engine only | 9 | 17.0 | 7.7 |
| Prisma 8, unbundled | 415 | 3.2 | 0.9 |

Esbuild-bundled 8 probe: **1.9 MB**. **Limit:** traces emitted one warning for
6 and three for 8; estimates are not completeness proofs, application bundles
or Netlify packaging. Including the macOS engine inflates apparent production
savings. A smaller ported bundle is plausible, not demonstrated.

Local process start → first row (same row and one relation), interleaved,
Node **22.22.2**, n=15 per probe:

| Probe | Median ms | Min–max ms |
| --- | ---: | ---: |
| Prisma 6 | 226 | 175–563 |
| Prisma 8 unbundled | 2,166 | 1,548–2,904 |
| Prisma 8 esbuild-bundled | 1,776 | 1,201–2,346 |

Separate n=20 import-plus-client-construction medians: **124 vs 1,724 ms**;
RSS **66 vs 140 MB** (6 vs 8 unbundled). Steadier CPU user+system measurements,
Node **24.11.0**, n=10 per probe:

| Probe | Median CPU s | Min–max s |
| --- | ---: | ---: |
| Prisma 6 | 0.10 | 0.07–0.13 |
| Prisma 8 unbundled | 0.77 | 0.62–1.04 |
| Prisma 8 esbuild-bundled | 0.53 | 0.47–0.61 |

**Limit:** local proxies on a heavily loaded Mac (load average about **690**),
**not Netlify cold starts**. Absolute wall times are not production predictions;
relative comparisons are only directional host evidence. CPU results reinforce
initialization as a real risk, not a production SLO. Neither version's genuine
Netlify cold start was measured. Issue #523 requires full ported previews,
actual artifact sizes, memory, plan limits and verified fresh-instance vs warm
timings for the server handler before adoption. `drain-jobs` imports no Prisma
code, so the port should not change it.

## 4. Options, costs and recommendation

| Option | Cost/trade-off | Decision |
| --- | --- | --- |
| Retain 6 briefly | No client/migration churn now; two narrowly justified exceptions and a dated risk review remain | **Chosen interim path**, issue #522 |
| Upgrade to 7.10.1 and stop there | Config/generator/driver/toolchain/deployment work while effect remains and mysql2 adds a finding; possible second port later | **Skip as a security-only bridge** on current evidence |
| 6 → 7 → 8, route by route | Prisma's incremental guide runs 7 and 8 side by side on one database and keeps the app shippable throughout, but starts only from 7. Costs two migrations, both clients installed meanwhile, and a side-by-side phase that installs the 8 CLI beside 7.10.1, so its scratch tree fails today's audit gate on both tar and mysql2 | **Not chosen now**; issue #522 rechecks it |
| Direct 6 → 8 after gates | One migration, but the guide rewrites every query in one pass and has no route-by-route path from 6. Largest single change: 91 calls/37 source files, Auth.js, transport, migrations/guard/CI, audits and real Netlify measurements | **Working longer-term path**, issue #523; no tar exception or override |

Direct 8 is the working route because it avoids migrating twice and has less to
clear at the audit gate: it needs an 8.x release that passes, while the
incremental route needs both a 7.x and an 8.x that do. The incremental route
becomes the better choice if the one-pass query change proves too large to review
safely. With direct 8, only preparation
(toolchain, migration guard, Auth.js decision) can land in separate PRs; the query
cutover is one change.

**Limit:** costs describe scope, not measured hours. An arbitrary waiting
period cannot establish maturity. Prefer a patch/minor passing explicit gates.
The CLI/config risk note stands; only its claim that the fix needs Prisma 7 was
wrong, and it is corrected without widening exemptions.

## Baseline checks and evidence boundary

Coordinator-supplied at the evidence SHA above, Node **26.15.1**, uncached turbo:

| Exact command | Exit | Result |
| --- | ---: | --- |
| npm ci | 0 | Install succeeded |
| npm run db:generate | 0 | Client 6.19.3 generated |
| npm run migrations:check | 0 | 0 new migrations, no backward-incompatible changes |
| npm run audit:gate | 0 | Both current findings allowlisted; no high+ outside allowlist |
| npx turbo lint --force | 0 | 5/5 tasks; 0 errors, 5 warnings |
| npx turbo typecheck --force | 0 | 9/9 tasks |
| npx turbo build --force | 0 | 5/5 tasks |
| npx turbo test --force | 1 | content-upgraders 31, shared 79, queue 74, db 20 passed; web 995/996 |
| GIT_CONFIG_GLOBAL=/dev/null npm test --workspace=@stagecraft/web | 0 | 65 files, 996 tests passed |
| npm run test:scripts | 0 | 8 files, 137 tests passed |

**Limit:** the aggregate test failed on the background host's denied global Git
config read in site-scaffold.test.ts/gitBlobSha; turbo stripped
GIT_CONFIG_GLOBAL. The direct web run passed with it set. Keep the aggregate
failure recorded rather than claiming a clean full-suite run. CI was green
on that old head; production DB application was skipped on the PR, not tested.

Sanitized host failure and direct rerun summary:

```text
FAIL src/lib/__tests__/site-scaffold.test.ts > gitBlobSha > matches git's blob hash, including for multi-byte UTF-8
fatal: unable to access '[redacted]/.gitconfig': Operation not permitted
Failed:    @stagecraft/web#test
rc=1

Test Files  65 passed (65)
     Tests  996 passed (996)
rc=0
```

These results apply to evidence SHA `57f560223279d5cfeff09c4134bc51f2155e7e84`; PR #521 carries the check evidence for its final head.

## Sources

Durable evidence: tables/excerpts here, issue #508's answer, PR #521 and
issues #522/#523. Temporary host directories are deliberately not linked.
Primary upstream docs consulted December 26, 2026:

- [PostgreSQL 6/7 → 8 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql)
- [Incremental PostgreSQL 7 → 8 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental)
- [Prisma 7 alternative](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7)
- [Supported versions](https://www.prisma.io/docs/orm/supported-versions)
- [Configuration/compatibility reader](https://www.prisma.io/docs/cli/configuration)
- [Schema syntax/mapping](https://www.prisma.io/docs/orm/contract-authoring/psl-syntax)
- [Query/API comparison](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7)
- [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
- [DeepmergeTS advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)

Repository evidence: manifests/lockfile, DB schema/client/driver, Auth.js,
queue worker, audit allowlist, CI and migration-safety. Upstream examples are
not Stagecraft results.
