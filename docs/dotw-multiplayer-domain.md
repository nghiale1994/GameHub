# DOTW multiplayer domain composition (0.22.0)

Status: production composition code with neutral contract integration tests; not a registered DOTW release. No copied commercial catalog, maps or rules, no changes to approved artwork. This entry binds independent original authored content to the already implemented digital authority, without a duplicate state machine or actor-specific card switches.

## Composition flow

```text
GameHub room (2-4 seats, hardMachineCards 0..7)
  -> server release, exact version + authored settings-specific setup
  -> verify initial machine deck composition against lobby count
  -> public faction/option allocation -> atomic authored board setup
  -> authored before-selection program -> empty hand fallback if enabled
  -> own hand only -> private simultaneous committed selections
  -> public catalog snapshot -> selected card's reveal programs in order
  -> live remaining actor order, nested choice, mandatory passives
  -> actions / quote / undo -> END_ACTIONS locks
  -> authored automatic program (may invoke compiled machine deck)
  -> next actor/round or authored terminal
```

`packages/games/dotw/multiplayer-authority.js` exports `createDotwMultiplayerAuthority({definition, policy, bindings})`. `definition` is the existing assembly schema with gameId and content.gameId `dotw`; exact versions of setup, catalog and programs must agree. Fixed digital stage IDs and undo policies: round `collect` lock, `reveal` lock; turn `act` allow, `auto` lock. Authored `maxRounds`, participation option, setup order, board, resource and outcome definitions are not inferred.

Required bindings:

| Field | Meaning |
|---|---|
| handZone | Local owner-visible zone on every selectable setup profile. |
| selectableCards | Explicit unique list of card definition IDs selectable in that zone. |
| revealTrigger | A declared catalog trigger identifying abilities to run when selected card is revealed. |
| automaticProgram | Authored program called after entering each locked automatic phase. |

Optional `beforeSelectionProgram`, `afterRevealProgram`, `passiveBindings` use the existing digital authority contract. `policy` is the usual assembly and digitalCanEndActions policy, **excluding** the four former manual card callbacks (options, label, public view, reveal program). The composition root derives them from actual instance ownership, zone and catalog. Other owner-visible zones, shared piles, machine cards and other players' hands are not selection sources. The reveal label, description (max 1600) and optional catalog asset ID are projected, never raw card data. Non-reveal abilities need their own authored triggers/programs; the binding does not guess their timing. A card without an ability at the given reveal trigger gets one no-op job; multiple reveal abilities use one job per actor with ordinary program calls in declared catalog order. Reordering between actors remains live, and terminal interruption/owner choices use the existing interpreter. The prefix `dotw-content-` is reserved for generated program and handler names. No per-actor/instance card power mapping.

## Empty hand

Opt-in `emptyHand: {drawZone, refill?: {zone, shuffle}}`. All are actor-local zone IDs and distinct; draw zone count-only; refill zone public/count/owner, never hidden existence. Every setup profile must have these zones and their initial cards must belong to the selectable catalog. The author explicitly decides whether to refill and shuffle. After authored pre-selection hooks and before opening private selection, iterate non-retired actors in live turn order at that point. If hand contains any card, do not read/peek/draw from deck. Otherwise refill only if deck is empty, shuffle if declared, draw actual top to hand. Each actor's refill+draw is one authority effect; terminal checks can stop between actors. The public events `DIGITAL_HAND_REFILLED` and `DIGITAL_HAND_FALLBACK` carry actor and count only; hand identities remain owner-only until reveal. Timed display 750/700ms using existing deck/hand art, then normal selection-open event. A sole card still uses the current sealed selection commit (engineering decision, not a new physical game rule). If no card can be drawn, reject transaction (`DOTW_HAND_EXHAUSTED`); no fabricated card or invented outcome. Author must explicitly handle true exhaustion before selection (for example its own terminal or retirement rule if appropriate). No new animation art or full card-flight animation.

## Room release

`packages/games/dotw/multiplayer-release.node.js`: `createDotwMultiplayerRelease({version, domainForSettings})` returns GameHub's existing server release shape with gameId `dotw` and modeId `multiplayer`. Per room, exact 2-4 members and explicit integer hardMachineCards 0..7; reference server RNG unless test-injected; factory receives detached settings, returns `{definition,policy,bindings,difficulty}`. `difficulty:{zone,hardCards}` identifies a real compiled shared count-only machine deck lane source and unique authored hard definition IDs. All hard definitions must belong to that lane; initial source count of those definitions must equal the chosen setting, discard empty and no setup deals touching source/discard. This validates authored initial setup composition, not a guessed total deck size, card ratio, random selection procedure, or later domain effects that might change the deck. Exact release version required. Actual difficulty recipe and post-setup domain mutations need independent domain verification. This factory is **not** registered in product releases/manifest/catalog: no authored full original DOTW data or matching runnable browser release has yet been provided and verified.

## Change gate / remaining deliverable

G01-G13 apply before adding/changing original factions, cards, leaders, actions, setup, abilities, automatic effects or outcomes. Add catalog IDs, timing, actual legal targets, costs, rule-query/passive interactions, randomness and undo, visibility/events and outcome cases in one change with tests. Do not infer game mechanics from names, copy superseded review artifacts or use fixture data as product data. Finish actual approved independent content definitions, initial placement/setup and first-player policy, full effect and terminal coverage, authorized room/client manifest, then a real multiplayer match and browser/phone QA. Solo/checkpoint/history later. Existing reference RNG is not final D06 algorithm. No public deployment in this milestone.

## 0.23.0 interactive setup
Optional authored `setup.turnOrder:'consensus-first'` and `bindings.initialPlacement` add public mutable agreement and owned map placement to the same authority. Both remain opt-in because the full V09 setup proposal is not approved as a whole. Reserved pieces and legal destinations explicit, live capacity and remaining feasibility checked, prompt/commit and timed public board events before sealed selection. [Contract](dotw-interactive-setup.md).

## 0.24.0 roster composition
Optional roster bindings derive public faction/leader options and actor-local deck contents from versioned original content `factions`, `leaders`, `cards`; exclusive group and owned selection unchanged. Author declares actual card counts, faction membership and optional setup program trigger. Reject cross-faction/duplicate/unbound entries. See [roster contract](dotw-roster-catalog.md). Actual independent roster not supplied or invented; no release registration.
