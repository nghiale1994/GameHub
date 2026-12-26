# 0.11.0 - Public setup selection and game view

User decision (2026-12-24): faction selection at the start of a game is public, never sealed. Players see who has chosen which faction/organizer. This is separate from concealed hand/card commitments during play. Existing design excludes duplicate factions and has an explicit START_SETUP boundary. This module does not supply the faction roster, organizer definitions, map or specific gameplay content.

## Authority flow

```text
  room full -> host starts room
                    |
     PUBLIC SETUP / each seat selects
       |                         |
       | change / clear          | all selected
       +-------------------------+
                                 |
                       host START_SETUP
                        (explicit lock)
                                 |
                       domain setup resolve
                                 |
                 next phase / sealed hand choice
```

- packages/game-flow/public-selection.js: allocate public options, select/change/clear before finalization. Server atomically enforces unique groups when exclusive. groupByOption maps option IDs to an exclusive group: when options include several organizers for the same faction, group each variant by faction ID, so claiming any variant reserves the whole faction. Selected option and group appear in every member projection. Other players' unselected eligibility lists are not exposed.
- packages/rule-engine/public-selection-action.js: authority legal offer, clear offer, finalize offer, explicit public selected/group/label events, validation at submit, and finalize lock. The adapter supplies label (including faction + organizer if applicable) and canFinalize (host in current design), and chooses the post-finalize setup program. All selected is readiness, not auto-start. A player can submit another available option or clear their own current choice even if another seat acted afterward. No confirmation for select/change/clear; the explicit locked START_SETUP uses the existing staged-lock mechanism. No system timeout selection.
- Stale simultaneous requests fail revision check; a refreshed offer excludes reserved groups. No optimistic client reservation and no automatic retry after a stale conflict. A reconnect/initial read receives the current public assignments. Public means room members authorized to read the game, not Internet publication.
- The earlier sealed selection API and its tests remain unchanged. During card selection, no other seat sees selected card ID before reveal.

## Shared view

```text
+------------------------------------------------------------------+
| Phase / round                                   status           |
+---------------+--------------------+-----------------------------+
| PLAYER ROSTER | GUIDANCE           |                             |
| player +      | legal actions      |                             |
| faction       | AP/item costs      |        LARGE BOARD          |
| processing    | randomness / lock  |                             |
| status        | choice / undo      |                             |
|               | event / feedback   |                             |
+---------------+--------------------+-----------------------------+
        setup phase: public options in board area
        hand phase: dialog with own projected hand
```

- src/runtime/game-view.js / game-view.css: actual DOM components and event handlers. The game runtime calls mountGameView(root, context, {describe, setupActions, resourceLabel, eventLabel, sessionOptions}). describe consumes only the viewer's authority projection; return phase/round/status, roster [{id,name,detail?}], publicSelection, board {tiles,pieces}, hand {actionKind,label,cards}, instructions/result as applicable. setupActions maps select/clear/finalize command kinds. No dependency on a specific commercial game.
- Public setup roster uses latest authority snapshot even while the presentation queue is active; taken options disabled, current selection marked. Name + faction/organizer label, not a hidden ready-only status.
- Board uses a simple coordinate grid of projected tiles and piece targets; no hardcoded board, graphics or topology. Legal targets come only from authoritative offers. Uses as much room height/width as possible under the host shell; narrow layout reflows guidance below map. This is a reusable baseline, not the approved final map art/hex renderer. Sparse extents >128 on an axis require custom renderer.
- Separate guidance shows action labels/descriptions, costs, random flags and explicit lock warning; normal commands dispatch directly and lock choices stage/cancel. Own hand modal uses the same legal target action as other surfaces. A pending choice shows only the owning player's options. Undo and retry use action-session; terminal screen waits for event queue to drain.
- reduceProjectedBoard consumes visible movement/place/remove/counter/terrain/stat deltas from world.board only. It does not pull the final board state ahead of queued events; final reconciliation after queue drain remains authoritative. Event banners and tile highlight animations are CSS-based; duration comes from presentation queue. Actual game-specific card/death/dice/terrain animations still need their own adapters and assets. Browser layout, focus, visual quality and physical devices not yet verified.
- Shared styles/scripts are on the allowlist but not loaded by the GameHub catalog. No new shipped game/release; only existing Waterline unchanged. Use exports in a future versioned runtime. Command IDs use crypto.getRandomValues instead of requiring randomUUID (works on private HTTP origins that support Web Crypto random values); no new network endpoint or public hosting.

## Gate evidence

npm test 77/77 PASS (72 prior + 5 new), build 16 allowlisted files. tests/public-selection.test.mjs covers group reservation, live public projection, option list privacy, change/clear, invalid options and actor, finalization, visible-delta rendering, actual two-client authenticated HTTP room plus DOM harness: select/release/reselect, stale and reserved group rejections, guest cannot finalize, host lock, private card modal, reveal, legal board target, undo and terminal. Fixture data only in-memory. No real browser run, no DOTW release, real rules/assets/layout/animations still NOT_RUN.

G01 public selection/host/start contract PASS; G02/G03 sealed card privacy/reveal regression PASS; G05 board and legal actions generic PASS; G06-G08 undo/lock regression; G10 event delta/timed UI handlers generic PASS; G11 actual viewport/rendering NOT_RUN; G12 no change to original asset/review; G13 HTTP/auth/revision/terminal generic PASS. Other existing gate evidence unchanged. Each future addition of faction or organizer must add group mapping and cover this regression; card choices must remain separate.

## Update 0.12.0
[Setup builder and axial renderer](setup-and-approved-renderer.md) now connect finalized public selection to validated board/decks/resources/phase; 13 user-approved original assets are in an unregistered release pack and shared renderer supports axial cells / explicit edge marker targets. 86/86 tests; no final game release.
