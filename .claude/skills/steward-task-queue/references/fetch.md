### 3. Fetch the complete live inputs

For GitHub, fetch the complete paginated REST-open issue set before any issue-field query. Exclude
pull requests returned by the issues endpoint. REST-open membership is the authoritative graph
boundary: GraphQL only enriches those issue numbers with queue fields, comments, blockers, and
implementation links. A GraphQL issue absent from REST-open membership cannot block work, hold
`Touches`, or count toward supply. Incomplete REST pagination fails the snapshot.

For Linear, fetch every open tracker item in profile scope and every comment page with `includeArchived:
true`, `orderBy: createdAt`, and each node's `archivedAt`, preserving the API's descending
server order and each request's `after` cursor. For a Linear profile whose
`project_id` is non-null, fetch all project items and then follow every incoming
`inverseRelations` edge whose native type is `blocks` to fetch each referenced same-team open
blocker, including blockers outside the configured project. Fetch every open
implementation change in scope, including
its owner item, head revision, review state, merge state, CI results, and complete changed-file
list. For review selection, also fetch each implementation's author or session identities and the
current review session identity. Also fetch merged changes needed to reconcile still-open owner
items.

Use available session transcripts, worktrees, processes, local diffs, and recent tracker
activity when checking whether a holder is still alive. Missing local visibility is an
unknown, not evidence of abandonment.
