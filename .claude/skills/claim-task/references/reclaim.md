Containers die mid-task and leave held work behind. Stewardship determines inactivity from
observable tracker, session, PR, worktree, and process activity. Fresh activity in any source
within two hours preserves the current Claim and generation. Missing visibility is reported but
does not count as activity. A Claim under an unanswered `Needs a person:` comment on its owner
issue is never released this way: `steward-task-queue` section 7 owns that exemption.

After more than two hours with no activity in any observable source, do not claim within the dead
held generation. Clear its scoped Claim and reconstruct through an unheld precursor:

- with implementation evidence, append and activate a fresh `Needs review` generation;
- without implementation evidence, append and activate a fresh `Ready` generation.

An issue-owned PR, corroborated branch or worktree, or associated local diff is implementation
evidence. Every recovery uses intent, Queue write, activation, complete reread, and strict replay, or
`--recover-root` replay on history a root repair already fenced.
The next worker or reviewer then claims normally and `task-queue settle` arbitrates its generation.
Settlement does not establish inactivity.

If a `Needs review` record has an existing PR but implementation authorship cannot be recovered,
do not fabricate `implementation_authors`. Preserve its locks during repair, return it through a
fresh `Ready` generation, and let a worker adopt or verify the existing PR before creating a
truthful `Needs review` handoff.
