---
name: interaction-quality
description: Define and verify the motion contract for a gesture, animation or transition, route interaction work to its builder, and review motion evidence against the contract. Use when triaging, designing, building or reviewing work that adds or changes a gesture, animation or transition, or an issue marked `Interaction: yes` or `Builder: Mac Opus`.
---

# Interaction quality

An interaction needs an agreement about how it responds to input, not just a picture of its
settled state. Use this contract when planning, building or reviewing a gesture, animation or
transition. Layout, copy and color changes with no motion change do not need a contract.

## Mark and plan the work

Put `Interaction: yes` on its own line in the issue body whenever the work touches a gesture,
animation or transition. The Steward adds a missing marker during triage and does not move a
marked issue to `Ready` until every contract field below is filled in. Apply the same check
during Ready audits. A placeholder is not an answer; an inapplicable field needs a reason.

`design-exploration` step 8 and `design-handoff` write the approved contract into the issue.
If the platform's `design-handoff` skill is unavailable, include this block directly in the
design handoff. Keep the contract in the issue and link it from the PR so the reviewer can
compare the approved behavior with the evidence.

```markdown
Interaction: yes

## Motion contract

- Start: What starts the interaction? Specify the whole area a touch may begin in.
- Follow: Does the element track the finger one to one? Specify any bounds or resistance.
- Release: Where does it settle? Default to a spring with no bounce that keeps the finger's speed.
- Interrupt: What happens on reversal, a second tap or a second gesture mid-flight? Default to retargeting from the current position, never restarting or queueing.
- Repeat: What happens with five fast inputs, including the final settled state?
- Cost: Which saves and rebuilds wait until the motion ends, and what must happen during motion?
- Response: Specify feedback within 100 ms of touch and no frozen stretch over 100 ms during motion, and how these will be checked.
- Reduce Motion: What changes with the system setting enabled, and how does the user reach the same result?
- Haptics: Which events trigger feedback? Say none if there is none.
```

Replace the prompts with concrete behavior and acceptance checks. Name the affected element,
settling target and timing or curve where relevant. If departing from a default, record the
approved alternative and why. Do not treat the template's questions as a filled-in contract.

## Choose the builder

- A new gesture or animation is built by one Mac Claude session on Opus. That session runs
  the interaction while building it, rather than handing implementation to Codex or judging
  only stills. The Steward records the route as `Builder: Mac Opus` on its own line in the
  issue body before moving the issue to `Ready`, and adds a missing one during Ready audits.
  Only a Mac Claude session on Opus claims an issue carrying that line; `work-task-queue`,
  `review-task-queue` and `codex-queue` check for it.
- Start at most two such issues a week in each repository's queue. The Steward keeps the cap by
  reserving slots for unstarted `Ready` issues alongside recent starts, counting each owner
  once. Before claiming, a worker must count only other owner issues with an
  `Interaction build started: YYYY-MM-DD` comment line dated within the last seven days.
  An issue that already has a start line may resume regardless of the count or the line's age;
  it does not post a new start line. For a first build, at two, it leaves an unstarted issue
  `Ready` and takes the next eligible one. After winning a first-build claim, it posts that
  line, with today's date, on the owner issue. Prototypes thrown away during design and the
  takeovers below don't count.
- Tweaks and fixes to existing interactions stay on Codex, as do layout, copy, colors and
  small UI fixes. A motion tweak still needs the marker, contract and motion evidence.
- A Codex UI PR fails review when a review round reports a must or should finding about how it
  looks or feels. After two such rounds, in one review loop or across several, a Mac Opus
  session takes over the remaining work:
  1. The session holding the review claim comments on the owner issue with links to both rounds
     and `Builder: Mac Opus` on its own line.
  2. If it is a Mac Claude session on Opus, it makes the remaining fixes itself, under its claim.
  3. Otherwise it returns the issue through `review-task-queue` section 9's `Needs review`
     handoff, which keeps the PR and its file locks, and a Mac Opus session claims that review
     and makes the fixes. Fresh reviewers still review them.
- After a few weeks, compare UI review rounds by builder and bring the results to Jackson.
  Widen Opus's share only with his decision, not by silently rerouting unrelated UI work.

## Build and capture

Run the interaction as it is built and exercise the contract's start area, following,
release, interruption, five fast inputs, reduced motion and haptics. Capture evidence from
the PR head and name the commit, device or browser, state and Reduce Motion setting. For iOS
simulator recordings use `xcrun simctl io <udid> recordVideo`, never bring Simulator.app to the
front. For web, record the browser. If the runtime cannot demonstrate haptics, say what still
needs a device check.

Attach the filmstrips and probe results that cover the contract to the PR. Compare feedback
latency and frozen stretches with the Response bounds, and saves and rebuilds with Cost.
Where the project has no interaction probe (nugget-app's is issue #1813), use a simulator or
browser recording stepped through frame by frame instead. Record observed timings and behavior,
and identify anything the recording cannot establish; do not invent probe numbers or call
unmeasured behavior a pass.

Print a recording's original frame times with
`ffprobe -v error -select_streams v:0 -show_entries frame=best_effort_timestamp_time -of csv=p=0 <file>`.
Recorders often write a frame only when the screen changes, so a gap is a freeze only if the
element should have been moving then. Touch latency can be read only when the recording shows
when the touch began; otherwise report it as not measured.

## Review the evidence

For an `Interaction: yes` issue's PR, read the contract, open every filmstrip and read the
probe numbers against it. List each filmstrip and probe result as viewed, with the relevant
contract expectation, observed result and any finding, just as for still screenshots. Without a
probe, step through the recording frame by frame and list the recording and frames or
timestamps examined, the observations and any remaining measurement gaps.

Missing evidence or a contract mismatch blocks a clean interaction review. Stills alone do
not establish motion quality. Follow the repository's verification-hold process when the
runtime cannot produce the evidence; keep the claim rather than presenting an unverified
interaction as ready for review. When a PR changes motion but its issue has no marker, ask for
the marker and contract as a `consider` finding, which doesn't block.
