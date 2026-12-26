# DOTW faction, leader and defender roster composition (0.24.0)

Status: implemented **content integration** for independently authored original DOTW roster definitions, not completion of the actual roster. Existing research catalog and editorial card source summarize the commercial reference (including user transcriptions and provisional edits); they are not an independently authored roster and were not copied into the product. Existing user-approved digital interaction decisions and GameHub stay intact. No alternative game or invented product roster. The six new tests use only neutral in-memory data; no test data is registered or shipped as a game.

## Single source, actual setup

```text
Original authored content collections
  factions: base deck, optional setup ability programs
  leaders: faction ID, leader deck additions, optional setup programs
  cards: faction ownership, card labels, declared ability programs
        |
  compileDotwRoster + createDotwMultiplayerAuthority
        |
  public faction / leader option (exclusive faction group)
  public catalog preview (definitions and counts, not shuffled instances)
        |
  select leader -> derive exact actor-local count-only deck
        |
  shared setup builder allocates unique instances and applies authored
  shuffle/deals -> optional setup abilities -> interactive placement
        |
  owner hand + sealed selection -> existing reveal/ongoing/actions
```

Opt-in `bindings.roster:{deckZone,setupTrigger?}` in the existing multiplayer authority. When unused, existing low-level and prior integrations are unchanged. `definition.content` still uses the versioned shared catalog with `id,label,abilities`, plus optional `description,assetId,data,references,tags`. Required new collection data shape:

| Collection | Explicit authored data |
|---|---|
| `factions` | `data.baseDeck: [{definitionId,count}, ...]` |
| `leaders` | `data.factionId`, `data.deck: [{definitionId,count}, ...]` |
| `cards` | Each `bindings.selectableCards` defender has `data.factionId`, authored label/description and ability-trigger/program refs. Other cards may remain non-selectable, e.g. machine lane. |

A faction must have at least one leader. Leader ID is exactly its setup profile `optionId`; profile `group` must match `data.factionId`. Every leader has one profile and each selectable card must occur in at least one deck recipe. New faction/leader counts are not hardcoded to existing roster; engineering bounds 64 factions, 512 leaders (shared setup limit), max 4096 cards per recipe, unique references per pool. If a base card also occurs in a leader addition, its counts are added explicitly; never inferred from game names or card image. Count-only deck zone in every profile must be empty in the input; no manual initial defender duplicates in deck/hand/refill/reserve/shared zones. Setup plans author card shuffle, deals, other resources, pieces and actual terrain independently. All selected recipe IDs must be owned by that faction; no alternative leader's additions instantiated unless shared by explicit authored recipe. When empty-hand fallback is configured its own draw zone must equal roster deck zone. Profile selection options may be restricted by trusted domain policy; labels come from roster, not a second manually maintained callback. Existing group exclusivity prevents simultaneous distinct leaders of same faction. The core does not impose a physical game's card counts, faction names or leader count per faction.

## Abilities

`bindings.roster.setupTrigger` can explicitly name a declared trigger distinct from reveal; faction and leader entries must have zero abilities or all abilities must name this trigger and known programs. Execute authored faction abilities then selected leader abilities as one actor-owned ordered program in each seat's current initial turn order, after authored `afterSetupProgram` before interactive placement/first selection. No unselected leader power runs. If no placement is configured, setup-completed/phase-entry events defer until these abilities finish. Nested choices and terminal short-circuit supported by existing interpreter. Faction/leader abilities of other trigger types are rejected, not silently ignored; other lifetimes need an explicit authored binding. Defender reveal and passive sources retain the existing separate catalog/phase binding. Actual card AP, habitats, targets, non-reveal effects, rules and outcomes must be authored; description or names are not executable effects and no values are guessed. There is no product data copied into this release.

## UI/visibility

`world.extra.dotwRoster` publishes allowlisted faction and leader labels, optional descriptions/art and authored deck recipe previews (definition IDs/counts only). The data is public setup catalog, not private instance IDs or deck order. Bound UI decorates public options/roster with allowed flag/leader art when explicitly supplied, and public **Xem bo bai** modal for each leader, even when claimed. Modal does not dispatch setup or reveal hidden hand. It closes when setup ends or presentation is busy. Hand binds names/descriptions/art only to visible instances in `world.cards`; all selected/reveal labels come from the same catalog, optionally include faction flag. No new artwork, copied portraits or speculative UI copy; no game asset is published. For future own content, catalog descriptions must match actual programs and approved art references must be reviewed.

## Change gate

Actual original faction/leader/defender entries and their real ability effects remain BLOCKED until independent roster content is supplied or original design direction is explicitly agreed. Do not convert the commercial source catalog or obsolete review artifacts. Validate every new entry, group ownership, deck counts, trigger timing, cost/randomness and undo, legal targets, interactions/passives, visibility and timed events, terminal cases, and test the real 2-4 player match before product registration. The current test-only catalog demonstrates the binding, not a real gameplay completion or a proposed roster. Testing (tài liệu nội bộ).

**User clarification (2026-12-25):** DOTW conceptually uses the PDF as the reference rule base plus the user's digital amendments, with later explicitly agreed digital changes controlling their scope. Keep source provenance. No new data consent or approval of a replacement roster is inferred from this statement. Do not import the commercial roster or recreate its full game; implement user-authored digital rules and independent original content in DOTW.

**Current 0.25.0:** The independently authored roster v1 and actual effect programs are now implemented; see [Original roster](dotw-original-roster.md). The earlier blocked state above is historical for the 0.24.0 contract. This is not a reproduction/import of the referenced commercial roster, nor a claim that the provisional original balance choices were previously approved. Full product DOTW board/actions/machine/outcomes remain open.

**Current 0.26.0:** The user confirmed the company owns the supplied DOTW design and assigned development of its digital version. Actual 72 cards and 27 skills are implemented from the company's supplied data, replacing the prior synthetic test-only roster as product direction. [Actual roster](dotw-company-roster.md). Earlier blocked/independent-content statements are superseded by this direct clarification; no invented substitute game content.
