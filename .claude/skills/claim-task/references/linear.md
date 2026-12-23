For a validated Linear stewardship profile, use its Linear profile preflight instead of the
GitHub `issue-fields` preflight. Validate the profile, fetch its configured workflow states, and run the
stewardship skill's sibling `linear-adapter statuses` before the first mutation. Derive
`<stewardship-skill-dir>` from the path used to read `steward-task-queue/SKILL.md`, not from
the profile directory; `profiles/linear-adapter` does not exist. The profile maps native
statuses, priorities, inverse `blocks` relations, and `comments-log-v1` events into this
protocol; a missing mapping, unsupported mutation capability, or live-state mismatch stops
the claim. The capability must also guarantee steward-only two-phase Queue transitions.

Every Linear event write goes through
`<stewardship-skill-dir>/linear-adapter event`. Its `.input` is ready for `commentCreate` and
already contains the marker, version, fresh UUID, and exact event fields. Never hand-construct
that envelope. Fetch every replay page with `includeArchived: true`, select `archivedAt`, and
pass the cursor-linked `linear-comment-pages-v1` aggregate to the adapter; an archived marked
event or incomplete page chain stops the claim.
