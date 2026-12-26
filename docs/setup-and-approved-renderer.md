# 0.12.0 - Setup assembly, approved asset pack and axial renderer

Scope: reusable authorities and renderer, with exact copies of a subset of user-approved original UI assets. Not a new game, scenario, commercial game content recreation, DOTW map or released game runtime.

## Authority setup

```text
  all players pick public faction/organizer
                 |
       host commits START_SETUP
                 |
   finalize public selection + validate setup plan
                 |
   repeatable instance allocation (board / cards / accounts)
                 |
       authority shuffle / initial deal / order
                 |
    event stream + validated initial state + lock
                 |
          first configured phase -> actions
```

packages/rule-engine/setup-builder.js implements createSetupBuilder({plan,content,boardRules,resourceRules,phaseRules,presentBoard?}) and createSetupFinalizeEffect({builder,selectionKey,worldKey,seatOrder}).

- Plan is JSON with schemaVersion=1, ID/version, shared scope, option profiles and explicit turnOrder (seat or random-first rotation). Shared scope defines piece templates, terrain/counter overrides, zones/deals. Profile scope defines optionId, exclusive group, own piece templates, balances, zones/deals. Each piece points to an existing content definition; each card row points to an existing card definition with count. No game-specific names, board dimensions, setup quantities or rules are embedded. Current scope supports shared and within-seat zone deals; cross-scope, conditional and player-triggered setup steps can use existing effect/choice programs, not invented by builder.
- Prepare accepts finalized public selection and explicit seat order. Verifies profile/group correspondence, typed content refs, unique instance IDs, board occupancy/terrain/counters, declared balances, zone conservation and sufficient cards for each deal. No RNG occurs before the proposed board validates. Generated zone IDs have shared/p1/p2 prefixes; assignment stores seat/group/option and zone mapping. Private card-instance definition mapping stays on authority; projectCards returns definitions only in visible zones and correct count/hidden placeholders otherwise.
- Build draws/shuffles using authority sample slots scoped to setup, not commands. Random-first is an optional generic policy, not a prescribed DOTW rule. Fixed seat/singleton rules do not sample turn order. Setup uses explicit finalize effect once with null world; all writes, visible events and random ledger commit atomically with selection lock or reject as a whole. Game adapter validates initialized world and chooses later phase programs. No durable save/checkpoint.
- presentBoard callback explicitly decides audience and visible board projection. May emit SETUP_BOARD_READY (redacted projected board), followed by PIECE_PLACED and cell/terrain deltas. No default raw board publication. Shuffle/deal count events only when both affected zones permit count visibility; hidden steps do not expose identities/order/count. Setup complete publishes public assignments and turn order. Timed presentation can show the empty board, placements, shuffle/deal and phase start before input resumes. A game-specific adapter must explicitly supply safe presentation, not project raw hidden data.
- Test profiles/boards and card labels are neutral synthetic data in tests, never a selectable or shipped game.

## Asset pack

Exact copies under src/games/dotw/0.1.0-dev.1/asset-pack.json and assets/*.png. Registry source: asset-library/v009/shared-asset-approved-registry.json (shared-assets-damage-die-black-red-r1). All 13 selected master records LOCKED; SHA-256 checked before copy and checked after copy plus Node test. Original provenance recorded in v007 manifest and damage-die-black-red-r1 provenance. No master changed, no new image/rendered illustration, no review source/fixture copied.

| Asset group | IDs |
|---|---|
| Original independent terrain art | terrain-forest, terrain-plains, terrain-wetland, terrain-mountain |
| Original UI glyphs | hud-ap, hud-hp, hud-damage, pile-hand, pile-deck |
| User-approved original dice UI graphics | hud-random-damage-r1, die-face-target, die-face-double-slash, die-face-blank |

13 PNG, 7,280,409 bytes. asset-pack.json owns ID/path/hash/approvalVersion; src/runtime/asset-pack.js validates schema, canonical in-release paths, same-base resolution, unknown IDs fail closed; no guessed old assets or image URLs from players. Future registered game release with asset-pack.json must include every referenced PNG, matching release version and hash. The pack is deliberately unregistered: no entry module, no catalog availability, no DOTW PNGs in dist, no fetch while browsing or until a future real release joins. The pack is portable inside clean repository.

## Game view and geometry

src/runtime/board-layout.js calculates pointy-top axial positions, exact aspect ratio, negative coordinate bounds, and midpoint/angle of explicit visible edge markers. Never creates missing tiles or implicit adjacency; rendering is independent of topology and rule targeting. Existing rectangular fallback retained.

mountGameView(..., {describe, assetResolver, resourceAsset, eventAsset, ...}) can render a projected board with layout:'axial', tiles [{id,x,y,label,assetId?,counters?}], pieces [{id,tileId,label,assetId?}], edgeMarkers [{id,from,to,label,assetId?}]. Image ID must resolve inside loaded release asset pack. Separate terrain/piece/edge layers, target buttons only from authority offer, asset images from approved IDs; map fits available width/height with layout adjusted for viewport. Roster, card dialog, hand/cost and event image support use explicit mappings (resourceAsset/eventAsset callbacks). No hard-coded game outcome-to-die-face rule. CSS clips the presented terrain shape without changing any file. Game content/board placement must be supplied by the game; UI does not guess. Presentation reducer handles board-ready/placement before final reconcile and other visible board deltas. Real browser/mobile visual/alpha/pan-zoom/accessibility testing not yet run; this is a functional DOM baseline, not a final art pass.

## Evidence and gates

npm test **86/86 PASS** (77 prior + 9 new; setup builder 5, asset/layout 2, public-selection additions 2), 18 allowlisted files. Local real HTTP two-seat test public selection -> invalid overlapping placement rollback -> revised pick -> host finalize -> initialized board/cards, hidden hand projection, active turn, terminal and locked undo. 3/4-seat assembly contracts also verified. DOM harness actual hex view with approved terrain asset URL and legal edge command; visual board-ready/placement reducer. Exact source hashes checked against locked registry before copy; standalone tests verify packaged PNG magic bytes/hash/path. Browser/physical phone actual render NOT_RUN, no release or gameplay available for DOTW.

G01 setup authority contract PASS, G02 card zone privacy/instance conservation generic PASS, G05 hex geometry/edge command generic PASS, G06/G07/G08 lock/regression PASS, G09 automatic setup effects generic PASS, G10 visible setup event sequence/render handler PASS (specific game animation NOT_RUN), G11 real viewport NOT_RUN, G12 approved subset hashes/binding PASS (original registry unchanged, final visual QA NOT_RUN), G13 HTTP validation/atomicity/terminal generic PASS. Existing effect/card/roster gates retained. Next: assemble original user-designed game domain data and rule programs using these validated interfaces, connect actual release view and test end-to-end before enabling catalog. Do not substitute another game, publish or import old reviews.

## 0.12.1 follow-up: integrated presentation timing

Fixed future-state UI exposure during timed presentation; authority remains the source of valid commands, but hand/choices/actions/terminal and roster details are no longer revealed prematurely. Public allocation remains live. Closing the hand dialog also clears the stale hand DOM. New 2/3/4-seat authenticated loopback HTTP + shared view integration cases step the actual presentation scheduler one event at a time, inspect each board-ready/placement, verify deals and private projection, and test reconnect, ordinary card move/undo and terminal. 89/89 total PASS, 18 allowlisted files. This verifies the generic adapter and renderer with neutral fixture data only; actual DOTW rules/content and browser/phone visuals are pending.

## 0.13.0 follow-up

See dotw-view-bindings.md and edge-marker-engine.md. The original 13 subset has been expanded to all 63 byte-identical approved masters in the unregistered pack. Actual development view now has 2/3/4-seat neutral HTTP setup integration evidence and compact HUD/board stress tests. Edge marker authority/effects available. No real DOTW domain match or viewport visual QA.

## 0.14.0 integration
The setup builder and development renderer now use the reusable authority assembly across authenticated HTTP/DOM tests. See [game assembly](game-assembly.md) for the versioned contract and remaining release gate.

## 0.23.0 - public agreement and map placement
Optional consensus-first votes are part of the public setup allocation contract; first-player rotation does not change stable seat identity. Ordinary choice instructions may declare `presentation:{target:'tile'|'list',prompt}` in authored data. This is owner-only UI metadata; the server remains responsible for actual target legality and commit policy. Interactive public placement uses the same interpreter and renderer. [Contract](dotw-interactive-setup.md).
