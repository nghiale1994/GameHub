# Participant lifecycle and terminal safety (0.19.0)

## Authority contract

- Opt in with `definition.phases.participation: true`. Existing phase schemas and state shape remain unchanged when absent.
- The typed `phase-retire` effect accepts an assigned actor ID. It marks that participant retired in the phase state; room seats, identities, cards, resources and the full turn order are unchanged. Duplicate/unknown retirement and retirement after terminal are rejected. Retirement does not mean a particular victory or defeat.
- The current actor can finish its outgoing turn. Future turns skip retired actors, including those retired before their turn and those retired after already acting. Number actual scheduled turns rather than multiplying round by initial seat count; `roundStartTurnNumber` records the start count. Reorder still requires a complete seat permutation.
- In a game assembly, a nonterminal state with no eligible actors cannot commit. An authored terminal condition and explicit `phase-finish` must resolve it within the transaction. There is no assumed outcome or score. Round-limit remains an independently configured generic outcome with at least one eligible actor.
- Terminal safety is shared by program games: the adapter supplies a terminal predicate to the interpreter, which checks it after every successful typed mutation. Lock undo, close all live trigger batches (current job done, waiting jobs skipped) and discard every remaining program frame, including ordered/nested choices. No further effect/choice/RNG call executes. Trigger summaries are presentation metadata, not new effects. Existing explicit stop instruction remains valid for other approved use cases.

## DOTW digital integration

The user-confirmed digital flow in D04 skips completed participants during future sealed selection, live reveal jobs and turn scheduling. A participant already selected in the current round retains its public revealed snapshot. Pending reveal work for a newly retired participant is skipped; completed jobs never rerun. Retired seats remain in the roster.

A retired active seat has no ordinary action/item offer; it retains END_ACTIONS until it enters the outgoing automatic phase. This is an implementation choice to preserve the reversible action boundary. Authored automatic programs define whether any automatic work is applicable, including exceptions; the engine does not assume a skip. Retirement can be undone before this boundary if the originating action permits undo. Terminal is always locked.

Do not expire ongoing skills simply because the owner retired: the D04 storyboard preserves them for their authored duration. The existing live-zone/round/terminal passive contract still applies; retirement does not move a card or toggle a passive.

Public retirement animation: ACTOR_RETIRED, neutral "Khong con luot" roster detail and dimmed row, 650 ms engineering default. No inferred goal icon or victory message; the domain must provide a goal/outcome meaning explicitly. Future controls remain disabled while event playback is busy.

## Release gate

Before publishing a game definition, verify original authored retirement condition, all-eligible/terminal outcome conditions, outgoing automatic exceptions, and all ongoing skill durations. Regression on future content: no turn/choice for a retired participant in normal flow; do not suppress explicit authored nested effects solely because the owner is retired; immediate terminal stop across nested/ordered/trigger programs; atomic failure, undo boundary, RNG and private projection unchanged. G01-G13 still apply. This contract is not a full DOTW gameplay definition.
