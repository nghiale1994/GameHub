# Automatic deck sequences and terminal checks (0.21.0)

## Authored deck configuration

The engine compiles a bounded, version-pinned shared deck resolution lane into
the **same** program interpreter used by actions and skills. No new scheduler,
actual machine/card definitions, automatic threat rules or game-specific
victory conditions are hard-coded. Multiple independent decks may be called
sequentially or nested; each owns three distinct logical shared setup zones.
Opt-in definition.deckSequences contains records such as:

```json
{
  "id": "automatic",
  "source": "test-deck",
  "active": "test-active",
  "discard": "test-discard",
  "cardDefinitions": ["example-a", "example-b"],
  "trigger": "resolve",
  "refill": "shuffle",
  "empty": "skip"
}
```

- Source visibility is count-only. Active is public and initially empty;
  discard is public or count-only. The declared lane zones cannot overlap
  another sequence. Initial card definitions must be permitted for the lane.
  Every permitted definition has at least one authored ability for the
  declared catalog trigger, even if an explicit no-op program. No fallback
  unknown card handling.
- Authored programs call `deck-run-<id>` (including from automaticProgram
  in the DOTW digital wrapper). Generated child program names, internal
  handlers and provider cannot be invoked directly by authored programs.
  Catalog references and the complete set of ability programs are checked
  at assembly; normal DAG and interpreter limits reject recursive cycles.
- On entry, lock undo, optionally refill **only when the source is empty**,
  using the explicit policy `none`, `ordered` (retain discard order) or
  `shuffle` (one authority shuffle, no sample for singleton). No client
  controls or hidden card order exposure. If still empty, explicit
  `skip` or `reject`; a skip emits a visible skip and no trigger batch.
  A rejected transaction restores the prior state and events.
- Draw the top existing card to the public active lane. Dispatch its
  authored abilities in catalog order via a frozen trigger batch. Each
  ability may contain dependent choices, ordered map selections, mutation
  effects, or another independent deck call. Binding trigger.data includes
  only the actual card/ability/sequence identity; do not re-draw in a child.
- Each lane remains active until its entire child chain completes. Its
  record is separate private world state, validated against the actual
  active zone, assigned actor and nesting depth. Child code must not
  move or replace the active card; the generated close operation moves it
  to discard exactly once in last-in/first-out order. A nonterminal
  abandoned lane without a continuation cannot commit. A terminal game
  intentionally retains currently resolving cards, without extra discard
  or refill. Sequential draws can reuse a closed lane.
- This shared public-lane design does not prescribe other private player
  deck or special disposition rules. Author those with appropriate
  versioned primitives rather than assuming a refill or discard policy.

## Declarative terminal checks

Optional definition.outcomeChecks contains explicit authored outcome,
condition predicate (trusted registered policy predicate), distinct integer
priority and trigger boundary:

```json
[
  {"outcome":"test-complete","predicate":"test-condition","priority":10,
   "after":["counter-delta","action-payment"]}
]
```

`after` is an exact nonempty list of registered mutation handler IDs
(including synthetic action-payment) or the literal "all". Check after each
matching successful mutation and before the interpreter executes any next
instruction/choice. Check after an entire atomic adapter cost debit too,
even before the first program instruction. Conditions inspect detached
state/binding and args.handler; they must return synchronous booleans.
No condition is evaluated before world setup or after terminal.
When several conditions match, highest distinct priority wins; IDs and
priorities must be unique and the author must specify actual precedence.
Never infer a win/loss from a generic phase or resource value. Manual
phase-finish and configured round-limit remain supported.

A match invokes the existing phase-finish effect inside the same transaction.
The existing terminal guard immediately stops every frame, marks pending jobs
skipped and removes remaining choices. No next RNG, discard, refill, resource
grant, automatic card or turn transfer runs. Passive-source observation
receives the final post-check state. GAME_ENDED remains public in DOTW.
Invalid predicate result, incorrect mutation or state invariant rejects the
current transaction and its events atomically; a previously committed
choice/draw remains committed. The predicate's declared timing must cover all
reachable authored mutations that can satisfy it. "all" is appropriate only
for predicates valid at every intermediate mutation boundary.

## Visible sequence

```text
[Locked automatic entry] -> [Refill if configured and empty]
         -> DRAW (only process) -> REVEAL (public card)
         -> EFFECT(S) + optional genuine choice(s)
         -> DISCARD (if still nonterminal) -> next authored step
                                   |
               terminal at any matched boundary -> stop
```

The public projection contains only current resolving card label, optional
authored public description and approved asset ID (outer to inner when nested).
Only after the reveal event does the guide show the card, while controls are
gated during timed playback; owner selection becomes available after queue
drain. Draw/reveal/refill/resolve events use approved pile icons (or approved
card art) and timed CSS presentation stages: 650/900/750/650 ms;
empty skip 400 ms. Reduced motion preserved. No future card identities,
private deck order or hidden random results enter public projection. Event
durations are engineering defaults, not gameplay rules.

Regression gate for each new original deck/card/ability: allowed lane and
visibility, all trigger programs compiled, zero/one/multiple entries,
explicit empty policy, refill only on empty and correct RNG, nested
continuation ownership, hidden order privacy, atomic rollback, undo boundary,
terminal at payment and intermediate effect, and no further work after
terminal. Verify every authored automatic exception and outcome predicate
against real data before release. Neutral test definitions are not an actual
DOTW card catalog or a complete DOTW game.
