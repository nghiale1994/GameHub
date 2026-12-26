> **SUPERSEDED / TEST FIXTURE ONLY (0.26.0, 2026-12-25):** The user confirmed the company-owned design and digital development assignment. These 36 invented cards are not DOTW product content. Their files now live in tests/fixtures/dotw-roster/ and all references below are historical 0.25.0 documentation. Use [actual company roster](dotw-company-roster.md) instead.
# DOTW original roster v1 — executable content

Status: implemented and tested as an independently authored roster in DOTW, not a separate GameHub title. The project PDF is reference context; the agreed digital decisions govern the interaction architecture. The commercial roster, physical deck recipes and card texts are not imported. The new original names, counts, effects, resources and refill policy below were chosen for development and are provisional balance/design choices, not user-approved historical rules. The existing approved artwork and reference files remain unchanged; these new identities are label-only pending their own artwork decisions.

## Source of truth

- `packages/games/dotw/content/original-roster-v1.js`: version 1.0.0, actual authored faction, leader and defender data. Four factions (Vòm Sương, Xưởng Lưu Quang, Đoàn Mây Đỏ, Mạng Nối Xa); two leaders per faction; three shared defender definitions and three unique additions per leader, for 36 distinct cards and six card instances per selected player.
- `packages/games/dotw/original-roster.js`: `bindOriginalDotwRoster({definition, policy, bindings, piecesForLeader, extraBalancesForLeader?})` composes this data with the existing multiplayer controller, compiler, ability interpreter, public setup and private hand. No second rules switch in the UI. Caller supplies board placement, turn-order policy, action rules, automatic machine program, outcomes, optional initial placement and before/after selection programs. Reject conflicting names/handlers/resources; add domain-specific resources only with explicit start balances.
- The compiler emits catalog descriptions and actual procedures from the same effect records. All 36 cards have an explicit AP set (2–4), not merely a text field. Faction and leader setup bonuses execute once for the selected actor. No unselected leader cards are allocated.

## Authored prototype balance

| Resource | Starting before setup effects | Bounds |
|---|---:|---:|
| AP | 0 | 0–5 |
| Sinh lực / hp | 4 | 0–6 |
| Bảo hộ / guard | 0 | 0–3 |
| Tiếp tế / supply | 1 | 0–4 |
| Tập trung / focus | 0 | 0–3 |

Gains clamp at the declared cap; an optional trade requires one supply and can be declined. Recipient is revalidated against active seats; when no teammate remains, aid targets self. Low-health bonuses apply at hp <= 3. Initiative lets the owner choose the first active player and places that player first while preserving relative order of the others; pending reveal jobs use live order. A mandatory passive runs before the relevant automatic step, owner-only or every active seat according to card data, and is active only while that revealed instance is in the public active zone in the current round. It is not a toggle. No implicit board, damage or victory rules are inferred from these balances.

## Round and card lifetime

```text
Public faction + leader selection
 -> derive 6 cards, shuffle, privately deal 3
 -> faction setup -> selected leader setup -> optional map placement
 -> sealed card selection from own hand
 -> public reveal -> move selected instance to active
 -> live-ordered card effects (including nested owner choices)
 -> action phase -> lock undo -> mandatory passive -> domain automatic step
 -> next round: active -> used; private draw to hand size 3
    (refill/shuffle used only when deck empty)
 -> sealed card selection again
```

Deck/used count-only, hand owner-only, active and fallen public. Falling cards are not returned to the deck when recycling used cards. Domain must invoke the existing random hand transfer instruction when its actual damage/loss rules require it; this roster does not infer a loss trigger. Insufficient cards give a smaller hand; empty hand without authored retirement/terminal/other resolution fails closed. No invented replacements. Player does not select a randomly fallen card. Refills, draws, public moves and revealed ability batches are timed events; new `ROSTER_HAND_DRAWN` is count-only, 700 ms; existing refill/move events use their existing timing. The frontend input remains gated while events play.

## Regression and next gate

Tests execute every actual card through the same authority, assert AP, effects, choices, live reorder, owner/all passive scope, exact resource results and private hands; exercise four players across five rounds, card conservation and refill; verify random fallen transfer does not recycle fallen instances; verify authenticated room release and timing queue. The neutral board, machine/terminal test programs are test harnesses only. No DOTW playable release is registered, no catalog publication, and no new/reassigned assets. Full original board/actions, action quote integration, production machine cards/automatic effects, terminal conditions and end-to-end real browser/phone playtest remain required. Existing G01–G13 release gate stays in force; tests here cover only the roster/flow/visibility/lock/presentation subset, not complete game behavior.

For any new faction, leader or defender, add authored data and matching tests, check its timing, resource cap, valid recipients, stacking/collisions, secrecy, terminal/retirement, undo boundary and timed presentation; never rely on the display description as an effect implementation.
