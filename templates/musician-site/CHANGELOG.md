# Changelog

Changes to `@jclaw-labs/musician-site`, for the people running sites on it.

Every pull request that changes `src/` (tests aside) adds a line under
`## Unreleased`, marked with the release it needs under the semver rules in
[README.md](./README.md#versioning):

```md
- patch: Fix the contact form's error message on a rejected address.
- minor: Add a Spotify embed block.
- major: Rename the API catch-all; sites need the new shell.
```

CI (`scripts/check-changelog.mjs`) fails a pull request that changes `src/`
without adding one. To release, move the Unreleased lines under a heading
for the new version, bumping by the highest level among them, in the same
pull request that bumps `version` (docs/runbook.md §11). Keep `src/` changes
out of that pull request: the lines move away from Unreleased, so the check
finds no new one.

## Unreleased

## 1.0.0

The first stable release. Since 1.0.0-rc.0:

- patch: Keep admin filters, template previews and publish feedback in sync without effect-driven state resets, and contain broken drawer previews.

- major: Move to Next.js 16. The `next` peer range is now `>=16.5.3 <17`
  (Next.js 15 pins a postcss with two high advisories), and the shell's
  `src/middleware.ts` becomes `src/proxy.ts`, re-exporting `proxy` from
  `@jclaw-labs/musician-site/proxy` (Next.js 16 renamed middleware to
  proxy; it runs on Node.js, not Edge). A site that's a full copy of the
  template builds with `next build --webpack`; a site on the shell builds
  with Turbopack. Existing sites move over through their upgrade pull
  request, which deletes the old `src/middleware.ts`.
- patch: Load Puck's stylesheet without its Inter `@import` from
  cdn.puck.run. Under Turbopack a blocked or failed request for it
  stopped the editor loading at all; the editor chrome now falls back
  to the system font stack.
- major: Export only the modules the shell imports, instead of every file
  in `dist/`. A site that imports anything else from the package no longer
  builds; the shell itself doesn't change.
- patch: End an editor's session as soon as they're removed from
  `ADMIN_EMAILS`, instead of when their 7-day sign-in expires.
- minor: Raise the `next` peer floor to 15.5.31, past the Next.js image
  optimization RCE (GHSA-2464-fhr4-w9xw) and Server Actions DoS
  (GHSA-p3m5-59mp-jv5r) advisories.
- patch: Bump Puck to 0.24.3, zod to 4.6.7 and DOMPurify to 3.5.2 for
  security advisories in them or their dependencies.

## 1.0.0-rc.0

- major: First release candidate. The musician-site template as an npm
  package, with the admin pages and API routes behind two routers and a
  shell of about ten files for the artist's repo (ADR-016).
