The other place agents stop, and the one that was missing. `Ready to merge` is work that is finished and needs a person; this is work that cannot **start** until a person does something — rules on a design question, runs a study with real respondents, changes a setting only they can reach.

Without it those issues park in `Triage`, where they are indistinguishable from an arrival nobody has sorted yet. Measured on a real board: every pickable issue read `Low` while all three `High`s sat in `Triage`, and not one of the three was untriaged — they were waiting on a ruling, a think-aloud with real respondents, and a design call the issue itself named as one. A reader seeing `Triage` reasonably concludes triage has not run. Here they see that it has, and that the answer was "not until you decide".

**It holds no files.** Nothing has started, so there is no branch, and its neighbours in that respect are `Triage` and `Ready` rather than `Ready to merge`. Both states wait on a person; only one of them has work behind it. This matters in one direction only, and it is the direction that does damage: **finished work goes to `Ready to merge`, never here**, because putting it here releases the files of a branch that is still out there. An agent that has opened a PR has no business in this state.

**An agent may move an issue here, and that is the point.** Pick something up, find that it turns on a question you cannot answer, and this is where it goes — with a comment saying what you need decided. That beats the two alternatives it replaces: leaving it `In progress` holds files for work nobody is doing, and putting it back to `Ready` hands the same dead end to the next agent. Do it only while you still have nothing to show; the moment there is a branch, the work is reviewable and belongs on the review path instead.

**One case has a branch: a closed review attempt.** When a reviewer closes the PR under `review-end-decision`'s "Close and re-scope" and the next attempt needs a person's answer first, the issue comes here, provided no open owner PR, stack, or continuing implementation remains. The closed PR's remote branch stays only for reference and holds no files.

Before setting `Waiting for input`, append the scoped Claim clear for the current generation and
clear the GitHub projection. That event records that the visit was consumed, so replay can reject
an accidental direct return to `Ready`.

**A human records the decision, but a steward moves it out.** Once the thing it waited on has
happened, the human leaves that decision in the tracker and a steward performs the two-phase
transition into `Ready`. When the answer came in a thread and the issue has a
`Needs a person:` comment, the steward first posts the `Answered:` line from `steward-task-queue`
section 7, even though the issue has no Claim. Without it `queue-dispatch` keeps skipping the new
`Ready` item. An issue here after a second capped close needs that line even when the human
answered on the issue itself, or `task-queue` keeps refusing it. The human may close it when the answer is that the work should not
happen. A direct `Waiting for input` → `Ready` Queue write is outside the protocol and remains
unclaimable until an unheld repair establishes the new visit.

It earns a state where `Blocked` did not, and for the reason that section gives: a `Touches` collision is undirected and temporary, so a stored flag for it is stale minutes later. Waiting on a person is neither. It is as durable as `Blocked by issue`, it stays true until somebody acts, and nothing computes it — so there is nowhere else for it to live.
