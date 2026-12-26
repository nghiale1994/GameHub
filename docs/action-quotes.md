# Declarative action quotes and resource refresh (0.20.0)

This is production authority infrastructure, not a new game definition. It
addresses the digital action-guide contract: show the actual payable AP/item
cost, the random requirement and the undo boundary before committing a move.
Different target conditions or ongoing skills can change all three.

## Pre-payment facts

Opt-in `definition.actionQuotes` is an array of plans for existing domain
action kinds only (never public allocation, sealed card selection or END_ACTIONS).
The normal offer provider still supplies eligible target identities, labels,
paths and domain authorization. A plan supplies fixed or rule-query-derived
integer/boolean facts. The engine resolves them against the pre-payment world
with explicit query context `{actorId,targetId,kind}`; targetId is null for
targetless actions. Example schematic independent test data:

```json
{
  "kind": "USE_TOOL",
  "values": [
    {"id": "cost", "base": 2, "query": "cost-query"},
    {"id": "charge", "base": 1},
    {"id": "allowed", "base": true, "query": "permission-query"},
    {"id": "roll", "base": true, "query": "roll-query"}
  ],
  "costs": [
    {"resourceId": "ap", "value": "cost"},
    {"resourceId": "charge", "value": "charge"}
  ],
  "require": ["allowed"],
  "randomness": {
    "value": "roll", "whenTrue": "roll", "undoOnTrue": "lock",
    "labelWhenTrue": "Roll for test outcome"
  }
}
```

- Query references and types, action and resource IDs, unique fact names,
  cost bindings and Boolean guards are validated at assembly. Values are
  integers or booleans; no user-provided expressions or random draws.
- All guards must be true; false removes the target or disables a targetless
  action. Existing non-quote offer guards still apply. Plan costs must be
  nonnegative and payable, debit the acting account atomically, omit zero
  charges, and cannot overlap a resource already charged by the provider.
  An existing distinct same-actor cost can be combined. Cross-seat provider
  costs are disallowed for planned actions; authors must model separately
  permitted transfers explicitly.
- If the randomness fact is true, show the configured roll or sample hint,
  optional safe authored label and explicit allow/lock policy. If false,
  display no randomness and do not lock merely due to this plan. A fixed
  action definition/offer/target lock cannot be weakened. A dynamic lock
  inside a later effect remains possible. A true random action can be
  explicitly reversible with the existing RNG ledger; actual program
  random instructions must match the plan. No implicit roll or dice values.
- The view exposes only safe costs/hints and normal targets, not the named
  facts or modifier trace. Only the existing command kind and optional target
  are accepted from the browser; server re-evaluates the offer at the current
  revision. Quote callbacks must be pure and synchronous.

## Program execution

The adapter supplies the committed server-only facts to the interpreter at
`binding.input.authority.values` alongside existing authority costs/target.
They survive calls, each/trigger and nested choices in that program run. They describe the initiating action and actor, not a different triggered actor; any different actor or later independent cost needs its own explicit authored rule.
An authored program can use the built-in branch predicate
`action-quote-flag` with args `{value: "roll"}`, or existing effect
references e.g. `{$ref: "binding.input.authority.values.fixed-result"}`.
The action program should consume that frozen fact, not re-query a guard that
could flip after paying AP or using an item. New unrelated actions resolve
fresh facts. Never persist fact snapshots as a new ongoing source. Missing
fact or incorrect Boolean type rejects the transaction. Ordinary effects
still use live queries where intended by authored timing; a quote describes
the situation at action commitment, not every future nested decision.

## Resource refresh

Typed `resource-set` with args
`{values: [{actorId, resourceId, value}, ...]}` sets a bounded integer batch
atomically. Unknown IDs, duplicate account/resource pairs, out-of-range
values and noninteger values fail closed. No hidden reset on turn changes;
the domain program must explicitly set/refill when applicable. This supports
authored AP initialization, one-use item availability, rewards, and skill
exceptions without direct unchecked state assignment. Changes emit
RESOURCE_CHANGED through the existing event policy, with no event for a
no-op set. Costs still use resource-delta/the adapter's atomic debit. A
resource is not automatically a consumable just because it has a maximum.

## Digital UI and extension gate

Guide shows actual cost + item icon for explicit approved resource IDs
item-maps, item-bread, item-potions and item-rockets. The domain defines
which resource IDs are used and the meaning/count of an item. Existing
approved assets only. Optional labelWhenTrue can name the specific damage
roll in the author's own wording. The generic guide appends the existing
non-reversible warning when applicable; no extra confirmation for reversible
actions. For a locked action, stage/commit remains the existing explicit
boundary. No skill or item gets a new rule by default.

Future authored actions/cards must verify: target/ownership and guard;
multiple resource costs in one transaction; affordability; pre-payment
facts vs after-payment state; owner/all passive combinations; fixed outcome
without RNG; allowed random replay; locked outcome; nested choice privacy
and undo; resource grant/refill timing; terminal and automatic boundaries.
Reject quote/offer collision and stale/forged target. A malformed authored
offer is an authoring error and may fail projection; test every reachable
planned action combination before registration. No original domain catalog
or actual DOTW match is implied by the neutral contract-test examples.
