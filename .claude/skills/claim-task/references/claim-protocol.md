No tracker write here is compare-and-swap, so two agents can both set `In progress`. Don't pretend otherwise — resolve it instead.

Each visit to a claimable unheld state has one activated generation in a predecessor chain.
A cooperative transition has three ordered writes:

1. Append a pending cycle intent with the selected generation as predecessor, or `root` for a
   fresh chain or legacy repair.
2. Change Queue to `Ready` or `Needs review`.
3. Append an activation naming that intent.

A pending intent is never authoritative. A writer that crashes before Queue leaves the current
visit unchanged. A writer that crashes after Queue leaves a visible
`transition.status: "incomplete"` result that is not claimable until an unheld repair completes
all three writes. Among sibling intents, the earliest server-ordered activation wins. A delayed
activation for another sibling cannot replace a generation that already has a holder.

Under GitHub, post
`"$comment_prefix <!-- claim-cycle:<unheld-state>:<predecessor-or-root> -->"`, use its numeric server-created
comment ID as the candidate generation, change Queue with
`"${issue_fields_command[@]}" set --profile "$profile" --issue "$issue" --value "queue=<unheld-state>"`, then post
`"$comment_prefix <!-- claim-cycle-activate:<generation> -->"`. Under Linear, render and post
`--kind claim-cycle --state <unheld-state> --predecessor <generation-or-root>`, change Queue,
then render and post `--kind claim-cycle-activate --generation <candidate-generation>`.
Never activate before the Queue write succeeds.

The GitHub attribution prefix is part of the supported write shape. Nothing else may precede
or follow the marker; marker-only comments remain readable as legacy history. Write only the
resolved `comment_prefix`. `claim-replay` reads protocol comments that start with any agent
prefix as attributed history whichever one the profile names: a model shorthand (a name, a
version, then optional words), `[Agent]`, or the retired `[Cursor]`. Sessions on different
models therefore replay each other's events, and a foreign prefix such as `[Imposter]` still
fails closed.

GitHub replay is executable, not prose. Fetch all issue comments with numeric `databaseId`,
`createdAt`, `updatedAt`, and `body`, add the current Claim field as `claim_projection` in a
`github-claim-comments-v1` input, and run:

```json
{
  "format": "github-claim-comments-v1",
  "claim_projection": "current field value or empty string",
  "comments": [
    {
      "databaseId": 123,
      "createdAt": "server timestamp",
      "updatedAt": "server timestamp",
      "body": "complete comment body"
    }
  ]
}
```

```bash
<claim-skill-dir>/claim-replay github --input "$comments_file" \
  --queue-state "$queue_state" --comment-prefix "$comment_prefix" --json
```

The shared helper sorts equal times by numeric comment ID, validates the two-phase predecessor
chain, and audits the Claim projection. Linear's `linear-adapter comments` validates its
pagination and event envelope, then passes the same backend-neutral records through that helper;
pass the live Queue value with `--queue-state`. Both paths reject missing predecessors,
activations before their intent, malformed or duplicate records, and markers or Claim events
that predate activation.

This guarantee covers cooperative Queue writers only. Direct human Queue changes are unsupported:
humans record decisions and a steward performs the protocol transition. A manual or interrupted
re-entry stays unsupported until a steward repairs it while it is unheld by appending an intent,
writing the current unheld Queue value, and activating the intent. Racing repairs converge on the
earliest activation. A generation with any scoped Claim set or clear is already visited, so moving
from `Waiting for input` back to `Ready`, or re-exposing `Needs review`, cannot silently reuse it.
Legacy or corrupt history uses activated `root` repair candidates. A malformed pre-root prefix, or
any other strict failure before an activated root, may be fenced only by
`claim-replay github --recover-root`; malformed selected-root or post-root
history stays fatal until a newer valid root repair creates a boundary. Never append a repair
directly inside `In progress` or `Under review`: reconstruct held work through its unheld precursor,
`Ready` or `Needs review`, and then run the ordinary claim protocol.

Before claiming, require `transition.claimable: true` from replay. A missing activation, a
generation for the wrong unheld state, a visited generation exposed again, or a current marker
without that generation fails closed. Markers before a repaired boundary belong to prior history.

1. Under GitHub, comment `"$comment_prefix <!-- claim:<session-id>:<state>:<generation> -->"` on the issue, where `<state>` is the state you're moving it into — `In progress` to work it, `Under review` to review it. Under Linear, render the comment input with `<stewardship-skill-dir>/linear-adapter event --profile "$profile" --issue-id "$issue_id" --kind claim-marker --session "$session" --state "$state" --generation "$generation" --json`, then pass its `.input` unchanged to `commentCreate`.
2. Set Queue to that held state and append a scoped Claim event. Under GitHub, set Queue through `"${issue_fields_command[@]}"`, post `"$comment_prefix <!-- claim-set:<session-id>:<state>:<generation> -->"`, then project the session with `"${issue_fields_command[@]}" set --profile "$profile" --issue "$issue" --value "claim=<session-id>"`. Under Linear, render `--kind claim --value "$session" --state "$state" --generation "$generation"` and pass its `.input` to `commentCreate`.
3. Re-read through the same executable replay path with the current held Queue state, then let `task-queue` settle the tie. GitHub runs `claim-replay github`; Linear fetches the complete comment page chain and runs `linear-adapter comments --queue-state "$queue_state"`. The selected `generation`, scoped `claim`, and `markers` outputs are authoritative. The GitHub Claim custom field is a projection/cache because its value cannot carry a generation atomically; apply replay's `projection` repair when `write` is true. Write a scenario JSON with the issue number, your session as `caller`, the target state, the scoped Claim event object or `null`, the active generation's `id`, current ISO timestamp, `stale_after_seconds: 14400`, and every claim marker as `{session,state,generation,created_at,order}` (where `order` is the stable chronological position). Then run:

   ```
   task-queue settle --scenario <file> --json
   ```

   The executable owns the rules: only markers for the target state and active generation enter the tie; a marker is ignored only when it is both stale and unbacked; earliest timestamp and then stable comment order wins.

   **Always converge Claim to `desired_claim_event` when `write_claim` is true**, whether your outcome is `won` or `lost`. Under GitHub, post `"$comment_prefix <!-- claim-set:<session-id>:<state>:<generation> -->"` from that object and project its value through `"${issue_fields_command[@]}"`. Under Linear, render the object's value, state, and generation through the event writer. A loser clearing its own late write can erase the winner's projection; appending the scoped winner event restores authority. **Never change `Queue` on a loss.**

   **Won?** Go to step 4.

   **Lost?** Pick something else. Don't re-pick this issue: the board hasn't changed and `task-queue` is deterministic, so you'd be handed it again.
4. Create the ref for the state and generation you claimed: `claude/issue-<N>-<generation>` to work it, `claude/review-<N>-<generation>` to review it. Creating a ref is genuinely atomic — racers sharing a generation derive the same name, while a later cycle gets a fresh lock. If creation is rejected, run the protocol below.

### Rejected generation-ref protocol

A rejected generation ref does not establish who won. Fresh-read Queue, the active generation,
the authoritative scoped Claim, every marker, and whether the deterministic ref exists, then
rerun `<claim-skill-dir>/task-queue settle` from that fresh snapshot. Do not invent or require a
ref owner.

If fresh settlement names another winner, converge Claim to `desired_claim_event` when required
and take the normal loss path: leave Queue unchanged, do not work or review, refresh the complete
inputs, and select again.

If fresh settlement still names the caller and the ref exists, authority and the ref disagree.
Fail closed: do not change Claim or Queue, do not work or review, report the disagreement, and
monitor until a fresh read and settlement recover agreement.

If fresh settlement still names the caller and the ref does not exist, retry atomic creation of
the same deterministic ref. Another rejection restarts this protocol from a fresh read.

**Why a reviewer creates a different ref.** A review claim uses the `review` prefix and its active generation, while work uses `issue` and its active generation. Each lock is a pure function of issue, state class, and generation. The reviewer still commits to the PR's own branch; this ref is only the atomic lock.

**Why a loser writes the winner and never reverts `Queue`.** Both contenders write the same Queue value, so it is already right. Claim is different: a rival can append its own value after the winner settled, then discover it lost. Appending `desired_claim_event` restores the winner for that generation. Reverting Queue to `Ready` would also release the files of active work. The executable and its interleaving suite enforce both halves.

**Why the tie is read this way, and what it still costs.** The filter has to ignore dead markers without ignoring live ones. Keying it on the active Claim event alone can't: at most one marker would survive and "the earliest wins" would become latest-write-wins. So the filter needs both halves, and a marker minutes old is never ignored however the active Claim event reads.

What remains is a state the board can reach and no rule here undoes on its own. A claimant that dies at step 1 leaves a marker that keeps winning ties, and the next agent to try will have moved `Queue` into a held state at step 2 before losing to it. The issue is then in flight, holding its files, with no authoritative Claim event and nobody working — until the stale window passes and someone reclaims it. That is worse than the wasted picks it replaced, and it is still the right trade, because the alternative is a loser reverting `Queue` out from under a live winner.

What makes it survivable is that it is **visible**: replay exposes no active Claim event and the field projection can be repaired to empty. An issue in that shape is waiting for the reclaim rule below, not for another ordinary claimant.

**The marker goes first, and the lock name uses only protocol identity.** Dying after step 1 leaves a marker the stale half of the tie-break can clear. Dying after the held-state write with no marker would leave a lock with no clock. Issue number and generation are shared protocol values, unlike a caller-invented slug, so all racers derive one valid ref.
