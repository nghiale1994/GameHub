# DOTW interactive setup (0.23.0)

Production setup flow integrated with the existing catalog-bound multiplayer authority and shared runtime. It implements the digital interaction proposal in V09 (public allocation, a non-host-specific first-player agreement, actual map placement), as an **opt-in authored configuration**, not a claim that every V09 proposal or physical rule has been approved. Existing seat/random-first plans and noninteractive setup remain unchanged. Neither the commercial map nor actual faction/leader/piece rules are reproduced or invented.

```text
Room full -> host starts -> public faction/option allocation
  -> all selected -> public first-player votes (optional)
  -> unanimous candidate -> host finalizes allocation
  -> authority builds board, deals, initial balances
  -> current placement owner -> choose legal tile -> stage/commit
       | public piece placement event, next placement owner
  -> all required pieces placed -> SETUP_COMPLETED
  -> round starts -> authored preselection -> sealed own-hand choice
  -> reveal, actions, machine, authored terminal
```

## Public first player

Set `definition.setup.turnOrder = 'consensus-first'`. Existing `seat` and `random-first` modes are unaffected. The server authorizes `VOTE_FIRST_PLAYER` with target a current seat only after all public faction options are chosen. Votes are publicly visible, repeat votes to the same candidate disabled, votes may be changed before the host's `START_SETUP` commit. Changing or clearing a faction resets votes (engineering choice to invalidate agreement on an old setup). No majority tie-break, host override, timeout or random fallback. Host alone finalizes only with unanimous votes; disagreement keeps the setup live for revisions. The setup builder receives the agreed seat ID and rotates the stable seat permutation; identities, assigned zones, and room tokens stay stable, no RNG sample for first player. No party identity is acquired from the client command. The projection `world.firstPlayerSelection` contains ordered public `votes`, `firstActorId` or null, and `locked` flag. It records the **initial** first player, not the current turn leader after changes. Optional mode supports the existing 2-4 seat release.

## Placement binding

`createDotwMultiplayerAuthority` optionally receives `bindings.initialPlacement`:

```text
initialPlacement:
  order: seat | turn
  profiles:
    - optionId: <authored profile ID>
      placements:
        - pieceDefinitionId: <unique reserved piece definition>
          tiles: [<authored legal tile ID>, ...]
```

Every setup profile must be represented, even if its list is empty. Each referenced piece must exist exactly once in the profile's authored starting pieces with null location (reserve); no duplicate piece definition in one profile. Up to 4 placements per profile and 128 candidate tiles per placement (bounded engineering defaults, not physical rules); at least one placement in the profile catalog. Use `order:'seat'` for stable room seat order or `order:'turn'` for the actual agreed/selected turn order. Within each profile, placements use declaration order. These are separate choices, not a batch order or forced movement. No inferred terrain name, map, piece, occupancy, or positional rule: candidate tile IDs are authored, and the live board's existing piece terrain restrictions and occupancy capacity are checked. The controller assesses feasibility of remaining placements by bounded search (10,000 relocations per legal-query/commit). It excludes choices that would leave the rest impossible, rejects impossible setup atomically, and fails explicitly on the search budget. More complex/dynamic constraints must be authored and tested separately. This is initial placement, not the normal movement action or factory-order mechanism.

The real controller runs authored `afterSetupProgram` before required placements, then resumes its one program continuation after each committed tile. Legal tiles are owner-only, available both on map and in guide, staged freely before locked setup commit, with explicit lock warning. A singleton remains a prompted choice (engineering decision); no automatic singleton placement assumed. One player's choice never lets another submit on their behalf. `world.extra.dotwSetupPlacement` contains public counts per actor and the current public piece label; no future private choice data. Public piece placement verifies the authored board visibility policy for all viewers before emitting. Author setup board and piece presentation events use existing approved art; no assets added. The assembly's internal collect counter is initialized, but no game action or sealed selection offer can open until the setup continuation completes. `SETUP_BOARD_BUILT`, `SETUP_PLACEMENT_OPENED`, `PIECE_PLACED`, final `SETUP_COMPLETED` then phase-entry events are queued before the selection-open event. The original `deferCompletion` setup flag is inserted internally by this binding, not author input. Initial authored setup may also pause on a legitimate choice before the first sealed selection; state is valid only with an actual continuation, or an authored terminal. Later-round preselection policies unchanged. No new gameplay state machine, checkpoint format, or browser file import before join.

## Tests and limits

Six new tests: 2-seat votes/reset/authorization/rotation/no RNG, 3/4-seat stable identity, map choices and dead-end filtering, impossible/invalid author data rollback, actual turn-order option and hidden-piece rejection, authenticated two-seat HTTP + development DOM room-to-terminal with map staging/cancel, timed presentation and normal sealed choice. Neutral contract data only. All actual faction/leader/card/machine content and its precise initial placement conditions, setup approval details, complete original DOTW match and real browser/phone QA remain gates before registration. No new game, asset or public deployment. See testing (tài liệu nội bộ) and [domain](dotw-multiplayer-domain.md).
