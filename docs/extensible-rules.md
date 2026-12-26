# Extensible rules and effect resolution (0.15.0)

## Research and decisions (2026-12-24)

These are architecture references, not sources of game rules or content.
- [boardgame.io concepts](https://boardgame.io/documentation/) and
  [stages](https://github.com/boardgameio/boardgame.io/blob/main/docs/documentation/stages.md):
  serializable state, moves and phase/turn/stage authorization. Retain the
  existing server authority and continuation frames rather than replacing
  networking or trying to force all decisions into a single active player.
- [Stately guards](https://stately.ai/docs/xstate/v5/guards): pure synchronous
  transition conditions. Preserve JSON definitions plus trusted server code;
  predicates and modifier queries read copies, never mutate authority state.
- [Epic Gameplay Effects](https://dev.epicgames.com/documentation/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine?application_version=5.9):
  distinguish one-shot, persistent and timed effects; define stacking and
  conditions separately. Adopt the distinction, not the Unreal runtime.
- Community discussions:
  [card effect architecture](https://gamedev.stackexchange.com/questions/122249/how-should-i-implement-card-effects-in-a-card-game),
  [effect system extensibility](https://gamedev.stackexchange.com/questions/194897/optimal-implementation-for-effects-in-a-card-game),
  [action queue and pre-emption](https://gamedev.stackexchange.com/questions/205006/development-pattern-for-interactive-in-game-tutorials/205007).
  Prefer ordered, typed commands and trigger batches against a single state.
  Keep a trusted extension mechanism for rare behaviors rather than making an
  all-purpose scripting language or a callback thread for each card.
- [fast-check model-based testing](https://fast-check.dev/docs/guides/model-based-testing/):
  compare command sequences with independent models and preserve repeatable
  cases. This iteration uses the existing Node test runner and seeded generated
  combinations, not an installed fast-check dependency.

No external library was installed; the existing zero-dependency authority is
retained. This avoids a transport/state migration and keeps the Pages shell and
exact-release lazy loader unchanged.

## Resolution families

| Family | Runtime mechanism | Required rule definition |
|---|---|---|
| Immediate | Typed program effects in one transaction | targets, cost, result, event visibility |
| Conditional / ongoing | Derived rule query (new) | sources, applicability guard, layer, operation, stacking |
| Automatic follow-up | Trigger batch / program call | trigger, allowed programs, order, missing-source policy |
| Player choice | Paused continuation, owner-validated answer | owner, legal options, empty/single option and undo policy |
| Multiple targets | Bounded snapshot iteration / live-order trigger batch | target collection, membership policy, missing targets |
| Replacement / prevention | Numeric/boolean query, then explicit branch | permitted replacement, priority, result, exact random policy |
| Timed / consumable | Source lifetime in authoritative domain state | activation, expiration boundary, consumption, restoration on undo |
| Custom effect | Trusted typed server handler | explicit inputs, invariants, visibility and regression tests |

The new query layer handles pure integer/boolean changes, not arbitrary
substitute actions. Timed source lifetime is still supplied by game domain
state/programs: there is no assumed clock, universal status duration or generic
automatic expiration system. Complex replacement that creates a new target
choice or interrupts a command must use explicit program/choice/trigger
continuations; it is not silently converted into arithmetic.

```text
Authoritative state / active effect sources
               |
               +----> query permission, range, cost
               |             |
               |       legal action / target quote
               |             |
player command +----> revalidate + charge
                             |
                        effect program
                             |
                 query magnitude / prevention
                       /              \
                  fixed result      sample once
                       \              /
                       apply mutation
                             |
                 trigger batch / choices
                             |
                validate + commit state/events
                             |
                per-viewer animation queue
```

Query state is read at the moment of evaluation. A modifier does not rewrite a
base stat or require duplicated restoration logic. When a source expires,
moves out of scope or disappears, the provider stops returning it and subsequent
queries are recalculated. Pure queries never consume random numbers or emit
events. The rule-query program instruction can explicitly present a resolved
result with the existing event policy. The UI never runs the authoritative
modifier or trigger engine.

## New API

Optional `definition.ruleQueries` is a JSON catalog. It is validated as part of
the release assembly (schemaVersion 1; no executable expressions):

```json
{
  "schemaVersion": 1,
  "queries": [{
    "id": "action-cost",
    "type": "integer",
    "bounds": {"min": 0, "max": 10, "mode": "clamp"},
    "layers": [{"id": "adjustment", "operations": ["add"]}],
    "groups": []
  }],
  "modifiers": [{
    "id": "sample-discount",
    "query": "action-cost",
    "layer": "adjustment",
    "priority": 0,
    "operation": "add",
    "value": -1,
    "when": "in-scope"
  }]
}
```

The example is neutral test data, not a DOTW rule. For integer queries supported
operators are set/add/multiply/min/max, boolean set/and/or. Integer overflow
fails, final bounds explicitly clamp or reject. Decimal/rational multiplier,
structured targets and arbitrary replacements are deliberately not implemented
by default. Add a new typed operator or a program when warranted, with tests.

`policy.ruleQueries = {sources, predicates?, values?}` contains trusted,
synchronous, deterministic callbacks. The source provider returns stable
`{id,modifierId,data?}` instances for this query from current authority state,
including active abilities derived from cards, pieces, edge markers or domain
status. Never accept these from a client. A modifier may use literal value OR
named compute function, with an optional named condition. Unknown references
fail closed; duplicate instance IDs are not allowed.

Eligibility uses the same snapshot for every source. Optional groups in a
query specify layer, id and mode: exclusive rejects multiple applicable
instances; highest-priority picks the winner and rejects a tied highest
priority. Ungrouped instances stack. Layers execute in declared order, priority
ascending within a layer. Same-priority commutative operators of the same kind
have canonical instance-ID ordering; competing set operations or mixed
operators at the same priority fail. This is an engine contract, not an imposed
game rule: game definitions must explicitly configure layer/priority/group.
There is no implicit second evaluation or recursive fixed point.

The policy's handler environment provides `resolveRuleQuery({query,state,base,
context})`, returning `{value,trace}`. Use this on the same authority data in
offer providers and program logic. The trace is authority diagnostics and is
NOT a client projection. Do not disclose hidden modifier IDs, sources, or
context through an offer description or event. Where a game requires hidden
information, calculate only the quote/outcome allowed for that viewer.

The typed program instruction:
```json
{
  "op": "apply",
  "handler": "rule-query",
  "args": {
    "query": "action-cost",
    "base": 2,
    "context": {"actorId": {"$ref": "binding.actorId"}},
    "store": "cost"
  }
}
```
stores the value in existing private effect memory; subsequent handlers may
reference it (e.g. `$ref: memory.cost`). Query and store IDs must be literal in
assembly; base/context can use the existing safe JSON references.
RULE_QUERY_RESOLVED goes through explicit audience-safe presentation policy;
suppress internal-only events and only publish allowed semantic results.
A rule query cannot start a trigger, mutate state or independently roll dice.
A query or downstream validation failure rolls back the entire command,
including cost, state, memory, events and RNG ledger.

## Checklist before enabling a new effect

For each new faction/leader/ability/card or rule change, explicitly document:
1. Source identity, availability, target scope and visibility. Do not turn
   passive effects into opt-out choices.
2. Timing: query vs before/after trigger; order and live reorder semantics;
   snapshot vs re-query; source disappearance and no-target behavior.
3. Base outcome and allowed modifications, layering, stacking conflicts and
   caps. Specify interactions with at least one other effect.
4. Legal action quote (including AP/item cost), owner of any choice, whether the
   change is reversible, and phase/terminal boundary. Never lock all random
   actions by default; fixed outcomes require no RNG, and reversible random
   outcomes must preserve their committed sample. A different random domain
   still fails closed under the existing ledger contract.
5. Visible event(s), audience and animation order. Engine state and animation
   state remain independent; no timer controls gameplay.
6. Test no effect, one effect, multiple effects, source loss, invalid/empty
   target, owner mismatch, repeat/undo, phase entry, terminal and hidden data.
   Add generated combinations where interactions are combinatorial. Ensure
   every reachable rule combination is deterministic or has an explicit
   ordering choice; conflict errors are authoring failures, not player options.

Current evidence: 4 query tests (including 500 seeded combinations compared
with a separate arithmetic oracle and shuffled source order) and 2 assembly
tests (live source affects quote + fixed/random resolution, no unnecessary
sample, undo preserves sample, private trace, conflicting effects roll back).
See testing.md for the final suite result. These are neutral contract tests,
not a finished DOTW match. Actual original domain content and real browser/
phone validation remain separate release gates.

## 0.18.0 DOTW integration
Optional passiveBindings connects revealed card instances and explicit live-zone/round lifetime to existing rule query and mandatory trigger runtime, without copying actual domain card definitions. Exact trigger allowlist catches new programs not wired at call sites; author must still select real timing/guards. [Source contract and extension checks](dotw-passive-sources.md).

## 0.20.0 resource and action quote consistency
The optional action quote compiler binds existing rule queries (including mandatory live passive modifiers) to a single pre-payment action fact snapshot. Shared program adapter retains those facts for the authored outcome; independent future actions get new snapshots. [Contract and extension checks](action-quotes.md).
