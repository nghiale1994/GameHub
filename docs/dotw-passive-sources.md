# DOTW mandatory ongoing effects (0.18.0)

Scope: user-confirmed digital policy, especially V009_R15_2_CONTEXT_ASCII_CORRECTIONS_20261222 section 1 item 2 and D04 reveal amendment: ongoing effects are mandatory while their source is active, can affect owner or all players, become effective on simultaneous reveal rather than waiting for each actor's reveal job, and may require a real child choice. No opt-out/toggle. This is a source/lifetime/dispatch contract; no commercial card names, powers, board or data imported. Actual original domain definitions remain separate.

## Data and authority

The DOTW authority optionally accepts flow.passiveBindings, a bounded list of explicit original bindings:

```json
{
  "id": "example-binding",
  "cardDefinitionId": "example-card",
  "modifierIds": ["example-modifier"],
  "scope": "owner",
  "liveZones": ["example-active-zone"],
  "label": "Example effect"
}
```

The example is schematic, not a game rule. Optional assetId must be allowlisted, optional triggers are event/program references. At least one modifier or trigger is required. The card definition, zone profile keys, modifiers, trigger IDs and program refs must exist; reject duplicate binding IDs or repeated modifier for the same card definition. Bindings do not invent a card, charge cost or set an AP/damage value. The domain declares its actual source zones and modifiers. Zone keys resolve against the selected actor's authoritative setup assignment, not a client-supplied zone or card owner label.

```text
all sealed choices committed
      |
simultaneous release of public card snapshot
      |
derive current ongoing sources  (all selected cards)
      |
rule query or mandatory trigger -> actual child effects/choices
      |
source moved out of configured live zone / next round / terminal
      |
derive again; remove expired sources
```

Source identity = revealed card instance plus binding index in the version-pinned catalog. It is active only after reveal, in the same current round, while card is in at least one declared owned live zone and game is not ended. The designated zone can include the pre-transfer zone and active zone when necessary for immediate post-reveal effect; authored domain controls card movement. No implicit deck or card movement on expiry. A card returning to a declared zone in that round makes the binding live again; not a selectable toggle. Other lifetimes (specific turn/charges/status) require their own explicit authored policy; not silently generalized.

Use compileDotwPassiveSources in the DOTW authority to compose the existing ruleQueries. Query context.actorId is the affected actor and must be a valid participant for a query using these bindings. Owner scope filters other players; all applies to every actor, including owner. Predicates still decide precise context-specific applicability, stacking and priorities. A normal rule source may coexist, but may not manually inject reserved passive modifier IDs or source IDs. Quotes and execution resolve the same pure snapshot; a fixed outcome can skip actual RNG, undo restores zone/source and existing random ledger semantics. No independent passive state, toggle or new random source.

## Mandatory triggered ongoing effect

Bindings can declare triggers: [{event, program}]. The event must be in the versioned trigger vocabulary and program must exist. An event may have several live sources. Use dotwMandatoryPassiveTrigger({event,programs,affectedActorId}) from digital-instructions.js at the explicit domain timing point. Default affectedActorId is a safe reference to binding.actorId; literal IDs or safe binding/memory references supported. The list of allowed programs must exactly match every declared binding for that event. Reject unwired events, partial allowlists or modified lock/order/visibility semantics at compile time. This does not prove that all domain timing points are correct; add effect-specific tests.

The shared interpreter snapshots candidates, processes current seat order, refreshes only unfinished jobs, skips sources that are no longer live when their job would start, never adds a late source or replays a completed job. Trigger data contains the affected actor and source card/binding; actor of each job is the owning player. A child may pause on an actual choice (target, resource, etc.), not a choice to enable/skip the passive. A child choice keeps its explicit undo policy. No implicit scheduling, no recursion cycle, no alternate runtime. A triggered effect already running finishes or explicitly stops; remaining-source removal does not cancel it mid-program.

## Presentation and failure behavior

An optional synchronous observeEffect at assembly boundary receives copies of before/after state and emits only transaction-contained events; it cannot directly mutate state from those copies. No observers are used on unconfigured existing games. DOTW emits DIGITAL_PASSIVES_CHANGED only when its public source projection changes, after the corresponding typed mutation: immediately after SELECTION_REVEALED (before first reveal job), after zone loss, round change or terminal. Projection includes revealed card ID, source ID, actor, public label/scope/duration and optional asset, never hidden cards, raw zone names or query traces. Undo uses restored authority projection after UNDONE presentation, not a new passive animation. Shared roster binds original approved ongoing icon; group icon only for explicit all scope. Duration is provided as accessible label/title; no new card art or full card face. Event duration 550ms is a presentation default, not a rule. Renderer holds current display while events play and never exposes future legal actions. Real browser visuals not yet tested.

All effect/event/observer failure rolls back payment, source, continuation, events and RNG. No network or timer drives rules. The observer is a trusted domain hook, not a player script. Any authoring errors fail closed.

## Tests and release gate

127/127 full suite PASS, 18 allowlisted build files. Seven new tests including:
- Authenticated 3-seat HTTP + development DOM checks: no passive before reveal, icon/owner/all scope only at event, source-loss event then updated quote, undo restores roster.
- Two-seat authority scope, before first reveal effect, both modifier effects, fixed vs random, no optional toggle, loss/restore, no reroll, next-round expiration.
- Invalid card/zone/asset/scope/modifier, duplicate modifiers, spoofed reserved source, missing actor context.
- Atomic rollback on failed source-removal program.
- Mandatory triggered job with real target choice, loss of waiting source, undo restores continuation, another valid target runs other job. Reject missing or partial program allowlist and malformed actor ref.
- Terminal expires source without inventing zone changes, no further commands/undo.

All tests use existing neutral setup contract and independent sample modifiers. No actual DOTW card catalog integrated, no registered/published release or alternate scenario; actual full match and desktop/phone validation remain open.

Every future faction, leader, passive, card and trigger must supply explicit source, scope, lifetime, condition, stack/priority, affected actor, timing/call site, genuine decision ownership, undo, privacy, event and terminal tests. If a new binding adds a program to an existing event, update all trigger allowlists, then run npm test.

## 0.19.0 retirement interaction

Retirement is not source removal; keep an ongoing modifier/trigger until its declared live-zone, round or terminal lifetime ends. The same derived query/trigger checks remain authoritative. [Participant lifecycle](participant-lifecycle.md).

Solo uses the authored `persistent` lifetime: a binding stays live while its card is the active card of its faction, whatever the round, and ends when that faction plays a new card or the game ends.
