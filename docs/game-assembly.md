# Game assembly contract (0.14.0)

The product now has one reusable, server-side authority composition entry point:
`packages/rule-engine/game-assembly.js` (`createGameAssembly`).
It does not contain a map, roster, card rules, or a second playable game.

## Wiring

```text
authenticated room + pinned release
                |
                v
    createGameAssembly(definition, policy)
                |
    public faction / leader choice
    (visible, exclusive group, revise / clear)
                |
    host-only START_SETUP when all ready
                |
    atomic board + deck + resources + turn setup
                |
    typed programs -> actions / choices / effects
         |                    |
         v                    v
  authoritative state    redacted timed events
         |                    |
         +---- private view --+
                |
      shared view / DOTW view bindings
                |
          terminal lock
```

`definition` is JSON-only, schemaVersion 1. It includes gameId/version, topology,
terrain/piece/counter schemas, resources, phase schedule, setup plan, content
catalog, program catalog, action/offer bindings, approved asset IDs and trigger
IDs. Optional edgeDefinitions and afterSetupProgram are explicit. The setup,
content, and program versions must agree with the release version. Reserved
setup handlers/programs cannot be called by game content. Static data and
references are validated before a room authority accepts gameplay.

`policy` is trusted server code, never a client script. It defines:
- Allowed setup options and labels, additional effects/predicates/lists/choices/
  trigger/offer handlers, action authorization and undo policy.
- Initial game-specific extra state, its invariant checker, and explicitly
  redacted extra projection. Content validators may enforce domain-specific
  invariants. Handlers can access compiled content and finalized card-zone rules
  through the environment callbacks `getContent()` and `getPrepared(state)`
  during execution, not before compilation.
- Board visibility functions (visiblePiece, pieceData, visibleCounter), explicit
  audience/payload policy for effects, and a redacted setup board presentation.
  Edge markers additionally require initial markers and marker presentation.
- Own resource balances and card-zone views are generated separately; raw
  instance identities, random memory and authority state are not serialized.
  Any public shared counters or resource values must be deliberately projected
  by trusted policy. Policies must never copy private state into public events.

The resulting assembly exposes gameId, version, and
`createEngine({members, settings, randomIndex})` for the existing room release
contract. Members are the server's ordered roster; the first member is host.
The normal room service already verifies host start and seat credentials.
An actual release must connect this authority to the exact browser entry and
version manifest. Do not register an incomplete release.

## Acceptance evidence (2026-12-24)

All six existing real authenticated loopback HTTP + DOM view tests (2/3/4
seats x shared/DOTW development views) now run through this assembly rather than
a hand-written authority composition. They verify public faction choice,
host finalize, atomic setup, timed board/setup display, independent private
hands, play, undo, reconnect and terminal display. The existing two-seat invalid
occupancy rollback test also runs through assembly.

Three new tests cover version skew/unknown asset/content/program and reserved
program failure; group exclusivity, change/clear, host-only start, own resources
and explicit hidden board/counter/card projection; and random card sampling
once across undo, atomic AP charge/restore, owner-only edge marker projection,
phase boundary undo lock and terminal. Full npm test: 105/105 PASS; build: 18
allowlisted files. No new registered game, no new scenario, no deployment,
no real Chromium/phone or real DOTW match tested.

## Actual DOTW release gate (open)

- [x] Multi-game hub, local authenticated room service, versioned lazy loader.
- [x] Generic authority assembly, public setup / separate sealed card primitive,
      typed board/resources/card/phase/edge rules, trigger and choice engine.
- [x] Shared UI and unregistered DOTW development view; 63 exact original approved
      artwork files, timed presentation and regression tests.
- [ ] Integrate the user-designed original game-specific data: map/topology,
      faction and leader profiles, card/machine effects, action offers and
      cost/range requirements, actual phase/turn ordering and terminal conditions.
      Do not infer these from the commercial rulebook, invent replacement rules,
      or use another game as proof of DOTW.
- [ ] Test the actual release: complete multiplayer games at supported seat
      counts through both terminal outcomes; private cards, live reorder, nested
      choices, random card selection, deterministic undo and automatic phase
      lock. Validate correct event audience and ordered animation for every effect.
- [ ] Mount exact approved art with actual content in real desktop and mobile
      browsers; verify layout/legibility, map space, reconnect and error recovery.
- [ ] Register exact release only after the above; keep static Pages compatibility,
      local/private operation and no public deployment unless authorized.

For new faction/leader/card/ability changes, add versioned definitions and
regression coverage for choices, visibility, action quotes, random slots,
undo boundary, event timing and terminal conditions before enabling that change.
Check G01-G13 in requirements. Solo, saved games, checkpoint/replay and advanced
history remain deferred; they are not required to reach the first complete
multiplayer match.

## 0.15.0 extension
Optional definition.ruleQueries and policy.ruleQueries add versioned derived integer/boolean values with live sources for costs, permissions and outcome adjustments. Authority offer providers and rule-query programs use the same resolver; the UI never calculates authoritative outcomes. See [extensible rules and release checklist](extensible-rules.md).

## DOTW digital authority (0.16.0)

The DOTW-specific entry createDotwDigitalAuthority({definition,policy,flow}) reserves phase boundaries, provides sealed choice and live reveal order, then calls authored programs. The shared adapter supports optional fail-closed validateInteraction({state,hasContinuation}) to reject unfinished nonterminal mandatory phases. Existing callers keep the default. [Digital integration contract](dotw-digital-flow.md). The release gate still applies.

## 0.18.0 observeEffect
Optional trusted synchronous observer receives detached before/after state, handler, binding and transactional emit. Failure rejects whole command. DOTW uses it to publish safe derived passive-source deltas; no implicit disclosure or mutable authority callback state. [Contract](dotw-passive-sources.md).

## 0.19.0 participant lifecycle and terminal guard

Opt-in phases.participation enables typed phase-retire and actual turn count; createGameAssembly rejects committed all-retired nonterminal worlds. The program game adapter now supplies a terminal guard to the interpreter so no later step can run once an effect sets terminal. [Contract](participant-lifecycle.md).

## 0.20.0 action quote binding
Optional definition.actionQuotes maps authored action kinds to typed pre-payment rule query facts, guards, resource costs and explicit randomness/undo metadata. Shared adapter computes private committed facts before debit, projects only safe quote, and provides action-quote-flag predicate plus existing binding references. Protect internal digital flow actions; no implicit domain outcome. [Contract](action-quotes.md).

## 0.21.0 deck sequences and outcome checks
Optional definition.deckSequences compiles bounded shared public resolution lanes and generated private child programs with exact card ability allowlist. Optional definition.outcomeChecks declares trusted predicates, outcome priorities and mutation boundaries. Authority handles nested live card records, typed atomic refill and terminal after payment/effect. [Contract](automatic-decks.md).

## 0.22.0 DOTW-specific production composition
Use the DOTW multiplayer domain entry to obtain selection legality and reveal programs from actual catalog/hand bindings; require machine-lane hard count matches explicit room option. The shared assembly remains the one state/continuation engine, with original domain definitions and policy supplied outside this module. [Contract](dotw-multiplayer-domain.md).
