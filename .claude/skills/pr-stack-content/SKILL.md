---
name: pr-stack-content
description: What every PR body in a stack carries — the generated `## PR stack` outline, the two stack checklist items, and restack notes — and what to do when you change a PR that has open PRs stacked on it. Use whenever you open a PR onto another, add or refresh the stack outline, backfill or tick a stack checklist item, change a PR that has children, or merge or refresh a stack.
---

# Stack content in PR bodies

Every PR in a stack repeats the same facts about the stack, so none of this is authored per-PR. Every body write here follows `pr-body-rules`: fetch immediately before, edit that exact text, verify after.

For stack-outline commands, derive `<pr-stack-content-skill-dir>` from the path used to read this
`SKILL.md`, then derive its sibling `<create-pr-skill-dir>` as
`<pr-stack-content-skill-dir>/../create-pr`. Use `pr-stack-section` when it is available on `PATH`;
otherwise invoke `bash <create-pr-skill-dir>/pr-stack-section`. The sibling carries its required
`lib/restack-common.sh`, including in a fresh personal-project vendor.

## The stack outline — generated, never hand-written

Every PR in a stack carries a `## PR stack` block drawing the whole stack, so a reviewer who lands on one PR can see the shape and where this one sits — including the parts that have already landed. It's drawn as a tree growing *upward*, one PR per line: the trunk anchors the foot of the drawing and the tip of the stack sits at the top, the same orientation as GitHub's own stack map. Two PRs based on the same branch are a fan-out, rendering as siblings at the same level. Each PR is a node on the rail, and each glyph means exactly one thing:

- **✓** landed
- **✗** closed without landing
- **○** still open
- **●** the one you're reading, whatever its state

So exactly one node is ever filled, and it's always the one you're looking at. Nothing is lost under a ●, because each entry is a bare PR URL and GitHub expands those into rich links carrying the title *and* the live merged/closed icon — which is also why the block holds no titles of its own, and why a retitle or a merge needs no re-run to stay honest. Every PR in the stack gets the same tree; only the ● moves.

**The trunk line is a waterline, not a heading.** Everything below it has landed *into* it; everything above is still stacked *on* it. So it rises through the drawing as the stack lands, and when the last PR merges it disappears — at that point the stack simply *is* the trunk, and a line saying so adds nothing. With nothing merged yet it sits at the very bottom, under the whole stack:

```
nothing landed yet    #100 has landed     the lot has landed
○ #102                ○ #102              ● #102
○ #101                ● #101              ✓ #101
● #100                main                ✓ #100
main                  ✓ #100
```

It's drawn only where it's true, which takes two conditions: every landed PR has to be below it, and no fork may be open across it (the trunk row is unindented, so mid-fork it would cut the `│` rail passing through). Neither can fail in a linear stack. In the rare fan-out where one does — an arm partly landed while its sibling isn't — the line goes back to the bottom and the ✓ glyphs carry the state on their own.

**A long block folds two kinds of rows it doesn't need to draw in full.** Each fold is one row, every PR in it stays a link in that row, and the record line still carries every edge, so folding changes only what's drawn:

- **Merged history.** Every landed PR nothing open is stacked on, plus the landed PRs under the point where the open PRs meet. Once that's three or more, they draw as one row under the trunk line: `✓ 4 merged: #203 #202 #201 #200`. It doesn't matter whether they form a straight foot or a stack that fanned out and then landed, so whole landed arms go into the row too. The tree above it is redrawn from the point where the open PRs meet. If that PR has landed, it stays drawn as the root the open arms fork from. Above that point, a landed PR that still has an open PR on it stays drawn, and so does anything stacked on the PR you're reading.
- **Far arms.** When an arm of two or more PRs forks off two or more fork levels out from the trunk (its root has its own connector), counted in the whole stack even after the merged history has folded, and holds neither the PR you're reading nor its ancestors, its siblings or anything stacked on it, it draws as one `⋯` row at its root's position, keeping the rail and connector that root is drawn with: `⋯ 2 PRs: #305 #303`.

The PR you're reading and its open neighbours are never folded, and a one-PR arm isn't either, since its fold row would be no shorter. The thresholds are `MERGED_FOLD_MIN` and `DEEP_FOLD_DEPTH` in the script.

```bash
pr-stack-section <pr-number | branch>           # resolve the chain, print the block
pr-stack-section --apply <pr-number | branch>   # write it into every PR in the chain
```

Point it at **any** PR in the stack — it walks down to the bottom and then back up over every branch above it, so there is no "run it on the right one". A merged PR is a fine starting point too. `--apply` rewrites nothing when the block is already current, so re-running it is free. Run it after anything that changes the stack's *shape*: opening a PR onto another, merging one, reordering, or retargeting a base.

- **The block remembers, because GitHub forgets.** The shape comes from base refs, and a merge destroys them: the parent's branch is deleted and the child is retargeted onto trunk, so nothing in the API can still say the two were ever stacked. So the block carries its own record of the tree, as a line of PR-number edges in an HTML comment inside it — `<!-- pr-stack-tree: 100:0 101:100 102:101 -->`, meaning "child:parent", `0` being the trunk. Every PR in the stack carries the same record, so any one body recovers the whole tree; each run unions what it reads with what the live base refs say and writes the union back. The record is only read from *inside* the markers, so a body is free to quote or document the format in its prose without inventing edges out of the example.
- **So run `--apply` when you *open* the stack, not just when you land it.** A stack only has the history that was recorded while its base refs were still intact. Nothing reconstructs it after the fact.
- **A live base ref beats the record**, which is what keeps the memory from becoming a straitjacket: retarget a PR and it really moves. The recorded parent is believed only once that parent has stopped being open — precisely the merge-retarget case, and not a PR you detached on purpose.
- **Merged PRs stay for good; closed ones don't.** A closed PR drops out of the tree as soon as nothing is stacked on it (and `--apply` strips its block), so closing a PR is how you take a dead arm out of the picture. A closed PR that still has a child stays, because the child's base really does point at it.
- **Never write or edit the block by hand.** It sits between `<!-- pr-stack-section … -->` markers and is replaced wholesale on the next run, so a hand edit is lost — and hand-editing the record line corrupts the one copy of the history. To change what it says, change the script; that's what makes it one source of truth instead of N copies.
- **Every entry has to be a bullet.** GitHub only expands a bare PR URL into a rich link — status icon, title, number — inside a list item. A table cell or a `<br>`-joined paragraph collapses it to a bare `#1234`. That's why the tree is drawn *inside* the bullets: plain `&nbsp;` for the indent, then a `<samp>` run holding the rails, the connector and the node, which keeps them aligned without the gray pill a code span would paint over them. Don't rebuild it as a table.
- **Only a fork indents.** A PR stacked singly on its parent sits at the same column with no connector, so a linear stack never drifts right however deep it gets. A `├─`/`┌─` connector appears if and only if a branch starts on that line, which is what keeps two children of one PR from reading as a chain, and vice versa. The corner is `┌─` rather than `└─` because the drawing runs upward: it belongs to the arm furthest from the fork and turns back down toward it.
- **It goes at the top: under the tracker line, above the Summary.** Position is generated too, not chosen per-PR — each run strips the block from wherever it sits and re-inserts it there, so one that ends up further down gets moved back rather than left behind. A body with no tracker line gets it as the very first thing.
- **A PR that was never in a stack loses its block** on the next `--apply`, so a lone PR never advertises a stack that doesn't exist. One that *was* in a stack keeps it — that's the history.
- The script touches only the marked region, but its internal reads and writes are hidden from `guard-pr-body-clobber.sh`, and its apply loop currently fetches each body once before transforming and writing it unconditionally. It is not safe against concurrent browser edits. Do not race `pr-stack-section --apply` with browser edits until the structured-write tool gap is fixed.

## The stack checklist items — kept by hand

Separately, every PR in a stack carries these in the template's `## Checklist`, prepended above the template's own items (which always stay):

1. **Merge mechanism** — on every PR in the stack, character-for-character identical so it stays detectable:

   ```
   - [ ] Merge this stack with the `/merge-stack` skill
   ```

   It flags that the stack lands via the `merge-stack` skill — merge the bottom, rebase the rest — rather than PR-by-PR, which would orphan the children.

2. **Dependency blocker** — only on a PR that sits on another *open* PR:

   ```
   - [ ] Merge <parent-PR-URL>
   ```

   Full GitHub URL, not `#NNNN`, so it's clickable everywhere. This makes the merge dependency a hard, visible blocker instead of a buried mention in the Summary.

Backfill a missing item on any open PR in the chain: a stack opened without `create-pr`, or one that grew a child later, still needs the reminder. Don't duplicate an item that's already there, and don't otherwise rewrite that PR's body. Tick the blocker when the PR it names merges, and repoint it when a mid-stack merge changes which PR this one waits on. Each of those is a whole-body overwrite, so follow `pr-body-rules` — a stray checkbox tick built from a stale copy is how the user's own rewrite got wiped once already.

## Restack notes — kept by hand, removed once applied

A child whose parent changed after the child was cut carries a note for whoever rebases it later. [Changing a PR that has children](#changing-a-pr-that-has-children) says when to write one. The notes go in a `## Restack notes` section just above the `## Checklist`, one bullet per parent change:

```
## Restack notes

- <parent-PR-URL> at <short-sha>: <what changed>, because <why>. When restacked, <what this PR must change>.
```

For example: `- https://github.com/o/r/pull/101 at 3f2a9c1: renamed fooId to editionId, because review asked to match the column name. When restacked, update the three fooId uses in edition-banner.ts.`

Add a bullet to an existing section rather than starting a second one. The agent that applies a note during `merge-stack` or `refresh-stack` deletes its bullet, and deletes the section when it empties. Each of those writes follows `pr-body-rules`.

## Changing a PR that has children

The stack is refreshed when its bottom merges through `merge-stack`, not after every change lower down. When you push a commit to a PR that has open PRs stacked on it, leave the children where they are, unless one of these holds:

- The user asks for a refresh.
- A child is being made ready for review now, and its CI or review would be wrong without the parent's change. Refresh only that subtree with `refresh-stack`.

Leaving a child on the old parent loses the reason for the parent's change by the time an agent later rebases it. So check each child for the change before you end the turn. Compare the files the new parent commits touched with the files the child's own commits touch:

```bash
comm -12 \
  <(git diff --name-only <old-parent-head> <new-parent-head> | sort) \
  <(git diff --name-only <old-parent-head>...<child-head> | sort)
```

Also search the child's diff for every identifier the parent commits renamed, removed, or changed the meaning of. A child that shares no file and uses none of those identifiers needs nothing. Any other child gets a restack note in its body, in the format [below](#restack-notes--kept-by-hand-removed-once-applied): what the parent changed, why, and what the child must do once it sits on the new parent. Write the reason from the review comment or finding that prompted the change, since the refresher won't have this conversation.
