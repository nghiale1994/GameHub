# Effect engine and runtime action session (0.10.0)

Scope: reusable authority and browser contracts, not a new game, scenario, or DOTW rules implementation. Existing game catalog and released games are unchanged.

## Execution and projection

```text
  authenticated command
           |
  legal offer / authority target and cost
           |
  program steps + explicit domain effects
           |
  trigger batch -> current job -> choice?
      ^                 |            |
      |                 |        wait for owner
      |                 |            |
      +-- refresh order +-- resume <-+
           |
  atomic authority state + revision + visible events
           |
  client read -> presentation queue -> view adapter
           |
  queue drained + latest required revision -> input
```

- `packages/rule-engine/trigger-batch.js`: the initial jobs form a frozen candidate set. Each job has a unique stable key, actor, permitted program and optional internal binding. `snapshot` keeps initial order; `live` refreshes the remaining order before the next job, not in the middle of a running job. Newly eligible jobs do not join this batch; a future batch may include them. A missing waiting source has explicit `skip` or `reject` policy; changed actor/program under a waiting key rejects. Completed jobs are never run again in the batch. Inner choice continuation retains the active job and its ownership.
- `compilePrograms`: trigger programs and providers are explicitly allowed and checked; cycles in the program call graph are rejected. Execution limits remain in force. An explicit terminal stop locks the transaction and marks remaining jobs skipped.
- Public, owner-only, or hidden batch policy is required. Visible status is limited to opaque item IDs, actor IDs and waiting/processing/done/skipped, plus aggregated actor status/counts. Internal ability keys, program names and job binding are never in the status event. A game still must ensure an actor's membership in its batch is safe to disclose. `effectBatches` shows active batches in the projected continuation; completed transitions remain events, not a pending batch.
- `createCatalogTriggerProvider` resolves eligible instances through the versioned content catalog in the order supplied by the domain. The domain supplies instances, eligibility rules and audience policy, never the browser.

Abstract trigger instruction (identifiers are placeholders, not game content):

```json
{"op":"trigger","provider":"eligible-effects","programs":["on-activate"],"order":"live","missing":"skip","visibility":"public"}
```

## Domain effects

`createDomainEffects` connects existing resource, board, card-zone and phase rule modules. Configuration gives the world key and rules for each domain. An effect instruction calls a registered handler; literal JSON values or explicit `{"$ref":"binding.actorId"}` / `memory.*` references are supported. No arbitrary JS or prototype traversal in data. Unknown/missing references, invalid bounds, wrong state and illegal operations reject. A failed later step rolls back all earlier state/event/RNG changes in the submitted transaction.

Implemented handler families:

| Domain | Handler IDs |
|---|---|
| Resource | resource-delta |
| Board | counter-set, counter-delta, terrain-set, piece-relocate, piece-place, piece-remove, piece-number-delta, piece-data-set |
| Cards | card-move, card-draw, card-random, card-shuffle |
| Lifecycle | phase-advance, phase-reorder, phase-finish |
| Random memory | random-sample, memory-clear |

The configured random state contains `{ordinal,values}`. Sample slots come from the ordinal in world state, not command ID; rollback/undo restores ordinal while the authority retains its committed outcomes. Candidate domain changes fail closed under the existing ledger policy. A singleton sample is fixed and uses no RNG; a singleton eligible card moves directly. Empty draw/random has explicit skip or reject. A zone with fewer than two cards skips shuffle. The domain validates its complete world including memory and game-specific bounds. A mandatory `present` callback must return an explicit array of audience-safe events (or [] to suppress); do not expose private hands, card IDs or random memory in a public event merely because the authority sees them. Domain-specific validations and terminal checks belong to the game adapter.

## Sealed selection and automatic resolution

`createSealedSelectionAction` exposes one offer and submit handler for all UI entry points. Modal and other selection surfaces use the same target ID and authority command. Options/selected value are owner-only during collection. The submit event publishes only submitted status; detail is actor-only. Eligible revisions follow the selection policy until reveal. A game program checks all-ready, calls reveal, locks the batch, then runs the configured trigger sequence. No artificial confirm step for reversible actions. No domain rules, card names, or maps are hard-coded.

## Browser runtime

- `src/runtime/presentation.js`: read cursor, authoritative snapshot, independent presentation snapshot, revision/index event order and deduplication. Initial join/reload establishes a cursor without replay. Gaps caused by invisible events are legal. Each visible automatic event is delivered to the view with a duration; default timings range 350-900ms and are adjustable in game runtime. The reducer updates display state only; after the queue drains it reconciles to the latest authority snapshot. Input is gated until the queue drains and the committed revision is observed. The view still must implement actual visuals (tokens, dice, cards, motion, guide); durations alone are not animation.
- `src/runtime/action-session.js`: consumes `context.read(cursor)`, `context.submit(command)`, `context.sessionId`, optional abort signal from the joined-room runtime. Polling, current legal action/target selection, pending choice owner, authority undo, cancel, and exact retry of uncertain command receipts. Reversible target/choice/no-target dispatch directly; explicit lock policy stages locally and can be revised or cancelled before commit. A newer authoritative revision clears staged confirmation. No optimistic authority mutations. Stale rejections require reselecting against current state. Reject malformed receipts without losing pending command. Dispose cancels poll and presentation timers; no durable checkpoint.
- Both modules are in the static allowlist but not imported by GameHub catalog. They are ready to be imported by a future versioned game runtime after authenticated room join. This increment did not connect them to a released DOM view.

## Regression evidence 2026-12-24

`npm test`: **72/72 PASS** (55 prior, 9 effect, 3 presentation, 5 action session). Real 3-seat room through HTTP verifies sealed selection/reveal, live order changes, cross-seat pending choice, automatic random card move, intermediate phase and terminal. No new catalog game/release; test metadata is in-memory only. 14 allowlisted build files.

| Design gate | Evidence in scope |
|---|---|
| G01 / G13 | Local authenticated room and terminal contract; no domain DOTW setup, remote, persistence or physical-device test. |
| G02-G04 | Generic selection, trigger catalog, dynamic reorder, owner/hidden effect choice and projection; not a published game's content. |
| G05 | Board effects and atomic topology/cost regression. |
| G06-G08 | Preserved random outcome across undo; fixed result / singleton no RNG; locked choice and phase; staged commit vs direct action. |
| G09 | Ordered automatic effects and terminal stop; specific game machine logic not implemented. |
| G10 | Event types, audience filtering, presentation order/duration, input gate and disposal; actual DOM/card/dice animation NOT_RUN. |
| G11-G12 | Real layout, copy and asset integration NOT_RUN. Original UI and review sources unchanged. |

Next: connect this contract to a real game view (board, independent roster and guidance, hand/choice modal, effect presentations, terminal screen), then validate original user-designed domain content, interactions, and actual multiplayer lifecycle before registering a DOTW release. No planned substitute game. No publication.

## Update 0.11.0
Faction setup must be public, not sealed. See [public setup and shared DOM view](public-setup-and-game-view.md); sealed card selection remains unchanged. 77/77 tests.
