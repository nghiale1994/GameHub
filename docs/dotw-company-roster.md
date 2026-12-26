# DOTW — company-owned design roster and skill execution (0.26.0)

## Authority and data provenance

On 2026-12-25 the user clarified that their company owns/directly designs DOTW in the supplied PDF and assigned them to develop a digital edition for internal testing. Treat this as the company's own supplied design and assets; no substitute invented roster. PDF is baseline reference, later approved digital amendments override their specific scope. Preserve unconfirmed source fields as unconfirmed. Do not publish the product or PDF/review archives.

Canonical product data: `packages/games/dotw/content/defender-catalog-v1.json`. Extracted from the locally supplied `docs/rules/data/defender_catalog.json` and `docs/design/fixtures/V009_R15_2_DEFENDER_COPY_P3.json`; hashes and source statuses are embedded in the JSON. Cross-checked stable ID, pair, faction, organizer group, habitat, AP and skill identity before materialization. No source images or historical review HTML imported. 72 card definitions (36 pairs, 27 skills), 4 factions, 8 leaders, 6 shared + 6 selected-leader cards per deck. Initial private hand 3, no automatic draw every round. Preserve the 17 source habitat assumptions, and supplied display-title provenance, not official verification; use company-provided labels as they are. No new names, balance values or resource changes invented. Only allowlisted approved faction/habitat art can be bound when present.

The 36 synthetic definitions from 0.25.0 were wrongly treated as product content: moved to `tests/fixtures/dotw-roster/` and retained solely for regression, not in the live game or its product catalog.

## Executable skill implementation

- `company-roster.js`: actual 8 reveal skills (Comrade, Give Item, Gain Items, Pyromancy, Almanac Printing, Kitchen Duty, Storehouse, Apothecary), binary items by faction, AP from card, shared public burial with random hand selection or own-deck fallback, reset damage on overflow and same-habitat loss. Actual current first-player rotation on Comrade; private count-only draw/exhaust events, no draw at ordinary round opening, active instance protected until round end.
- `company-board-abilities.js`: actual 10 remaining reveal skills (Tempered by Flames, Write Manifesto, Mech Meltdown, Ballistic Breach, Mining Blast, Tunnels, Sharp Shooter, Ambush, Friendly Fungi, Witch's Whirlpool); legal targets against live board, support capped by next camp, no core Mech targeting. Uses explicit shared board representation: organizer/camp piece definitions, mech counter, Core terrain, public wall marker with `data.breachedBy`. No implicit map generation. Board and actions must use this same representation.
- All 9 ongoing skills have actual active-instance query sources: Fire Scroll, Travelling Library, Feint execute respective 0-AP item actions with correct costs/targets and no roll; Hack Attack skips owner machine step with existing lock; Punch Card Reader peeks at the actual next card before each turn, refilling only empty declared lane, never drawing; Evasion prevents ranged roll and Field Hospital transforms rolled 2 damage only using exported combat query helpers; Supply Lines and Smuggler's Hideout resolve mandatory jobs through `companyAfterCampBuiltInstruction()` after actual build/reset (not setup/relocate). Board-domain Build Camp and combat must call these helpers; full production board and machine lane remain to be assembled. No fake placeholder success: all board-reveal references required. The card data are actual, not test scenarios.

```text
Public leader selection -> derived 12-card deck -> shuffle -> private deal 3
 -> sealed hand choice -> reveal at once -> active card
 -> AP + optional/mandatory reveal in live order (Comrade may rotate)
 -> before action: Reader peek if active -> legal actions/items
 -> automatic entry lock -> Hack Attack check / machine domain
 -> next actor -> round complete -> active to used, fallback if hand empty
```

No arbitrary round limit: phase cycle supports explicit `maxRounds:null` and normal authored terminal. Same RNG ledger, dynamic choices, timed events and owner-only data as previous controller. Round and action-phase locks remain unchanged. New machine peek animation 900 ms, private draw 700 ms, public guide projection only after actual peek. No invented damage or item effect. The nested Tempered by Flames ordering (clockwise starting owner) and same-event Smuggler before Supply Lines are from documented D02-P10/P11 engineering proposals; verify with the user if final board behavior makes these choices material. Exhausted Comrade/source fails closed pending D02-P6 edge-case resolution, does not artificially create cards/declare loss.

## Release gate

Actual skill data and programs have been exercised in the authority with real company card definitions, test-board and neutral machine lanes; this is **not** a complete DOTW playtest. Next compose D01 real geometry/board setup, all ten basic actions and items/damage quote behavior, real production Machine/factory sequences, infiltration/endgame, support/stock/marker invariants, actual frontend entry and real browser/phone playtest. Apply G01-G13 for each change. DOTW remains development/unregistered until true room-to-terminal test. No review HTML or public deployment.
