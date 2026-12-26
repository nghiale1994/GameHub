# DOTW digital flow authority (0.16.0)

Status: implemented and tested developer integration; not a registered playable game release. This implements user-confirmed digital interaction and timing decisions, rather than supplying board, card or machine rules from the commercial baseline. Source: D04 digital flow decisions and subsequent user corrections; public setup remains as documented in ADR-017. Original approved UI assets unchanged.

```text
Room -> public faction allocation -> atomic setup
  -> each actor privately stages card in guide OR hand modal
  -> each commits own selection (others see submitted status only)
  -> all committed -> simultaneous public reveal
  -> process reveal jobs individually in live turn order
       | nested choice / passives / reorder remaining jobs
  -> active actor actions (normal engine undo policy)
  -> END_ACTIONS (lock) -> automatic program / choices / events
  -> automatic complete (lock) -> next actor OR next round
  -> terminal through authored terminal conditions
```

## Integration contract

`packages/games/dotw/digital-authority.js` exports `createDotwDigitalAuthority({definition,policy,flow})` over the shared assembly. The caller supplies its own validated versioned content, setup, event/visibility policy and typed programs. This is DOTW-specific orchestration, not a replacement scenario.

- Flow fields: collectPhase, revealPhase, actionPhase, automaticPhase (distinct existing IDs); revealPrograms allowlist; automaticProgram; optional beforeSelectionProgram and afterRevealProgram. Round phase order is collect then reveal; turn order is action then automatic. Both round phases and automatic entry lock undo. Original after-setup and optional before-selection program must finish synchronously and provide legal nonempty options per actor. No inferred empty-hand fallback. Authored after-reveal program may apply shared changes before ordered jobs and use the continuation mechanism.
- Policy callbacks digitalCardOptions, digitalCardLabel, digitalCardPublicView, digitalRevealProgram and digitalCanEndActions supply eligible owned visible instance IDs, labels, public snapshot, selected program (or null) and end-action predicate. Card public view permits ID, label, optional description and allowlisted asset references only. No raw domain data, private hand or hidden deck is projected. Domain author remains responsible for safe labels/descriptions and all domain policies. Option membership is validated and current eligibility rechecked on submission.
- Authority reserves SELECT_CARD, END_ACTIONS, dotw-flow- names and direct phase-advance in domain programs. Trusted domain handlers still require review. Private selections and frozen jobs remain in authority. Public card snapshots remain stable when effects move cards. One interpreter and continuation stack; unfinished reveal/automatic phases without continuation fail invariant validation. Terminal program must explicitly finish the game before stopping.
- Each actor's reveal job is frozen from selected card, including a no-op if no reveal skill. Remaining jobs follow live order after changes, completed jobs never replay. Nested choices pause/resume. Roster shows waiting/processing/done. Authored programs define card moves and skill timing; no implicit moves or passives.
- Staging can change/cancel without mutation. Committed sealed selection cannot currently be revised (conservative decision pending explicit user approval for editing after submit). Ordinary reversible actions have no extra confirmation; explicit commit sends the private selection. End-actions locks before automatic effects, completion locks before next actor/round, so undo cannot cross that boundary. Interior choices use existing continuation/domain undo policy; random samples remain governed by original authority ledger. Roll alone is not an automatic undo lock.
- bindDotwDigitalFlowView and reduceDotwDigitalFlowPresentation consume viewer-safe projections/events. Guide and hand modal dispatch same action and target. Presentation scheduler queues selection/reveal/job events and disables input while catching up. Faction allocation remains public. Actual card, dice, resource, factory and other domain effect events still require authored emitters and visual timing tests.

## Change gate

Every added faction, card/leader/skill, action or automatic effect must declare eligibility, timing, targets/cost, passive interactions, nested choices/ownership, randomness/undo, visibility, event animation and terminal interactions. Run npm test and add specific tests. Do not register DOTW until actual original domain definitions, full multiplayer, victory/defeat and viewport cases pass. Current tests use the existing neutral in-memory setup fixture and actual DOTW authority/view over loopback HTTP + DOM. These are not actual DOTW card effects or browser/phone QA. No publish, copied commercial content or new scenario/game release.

## 0.17.0 extension
DOTW now has the separately tested digital instructions for committed build ordering and automatic random hand transfer. They plug into authored programs without changing private selection or automatic phase boundaries. [Contract](dotw-ordered-choices.md).

## 0.18.0 extension
Mandatory ongoing sources activate at simultaneous reveal before ordered reveal jobs; source lifetime, quote, automatic triggers and public presentation use the shared authority. [Contract](dotw-passive-sources.md).

## 0.19.0 participant lifecycle

Future selection and remaining reveal jobs use current eligible participants, without deleting seats or changing public allocation. The outgoing retired active actor can enter automatic processing via END_ACTIONS. All-retired requires authored terminal outcome, and terminal effects automatically cancel remaining work. Ongoing cards keep their declared duration even when the owner retires. [Lifecycle contract](participant-lifecycle.md).

## 0.21.0 automated card resolution
Authored automaticProgram can call a compiled deck-run-ID program, including ordered and nested target choices or other independent deck calls. Drawing and resolving cards, refill and final discard have explicit timing and visible events; terminal triggers interrupt the whole remaining interpreter rather than automatically advancing a turn. [Contract](automatic-decks.md).

## 0.22.0 production domain entry
`createDotwMultiplayerAuthority` + server-only `createDotwMultiplayerRelease` bind an original authored catalog to the existing controller, rather than requiring four overlapping card callbacks. Optional explicit empty-hand fallback; validate settings-specific machine deck count. See [domain contract](dotw-multiplayer-domain.md). Legacy low-level entry still supported for existing tests and integrations.

## 0.23.0 interactive setup flow
The first round may be internally initialized while an actual authored setup continuation is waiting for a choice. No normal game action or sealed selection until that continuation has completed. The optional authored placement binding defers the public setup-completed/phase-entry events until all required placements are committed. [Contract](dotw-interactive-setup.md).
