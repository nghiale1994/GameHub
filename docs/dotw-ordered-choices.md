# DOTW locked choices and automatic card presentation (0.17.0)

Scope: original user-confirmed digital interaction amendments (D04, especially the section about committing the build location before seeing the next card; random choice of a fallen card from the hand; undo preserves the original random result). No commercial card/board/rule catalog is imported.

## Ordered choice

The new choose-order instruction in the shared bounded program interpreter calls a trusted choice provider EXACTLY ONCE at sequence entry. It freezes owner and candidate options (including private server-only option data). Each step:

```text
eligible set fixed
  |
  +-- zero -> explicit skip/reject
  +-- one  -> auto commit
  +-- many -> stage in guide or on map (no authority mutation)
                 |
             confirm one
                 |
       lock BEFORE selected child effect
                 |
      run full child program / nested choices
                 |
         remove committed option
                 |
          next remaining option
```

Internal removal happens at commit; the next selection is unavailable until the child returns. Single remaining option always auto-commits, including after a child choice. No undo option on choose-order. The existing transaction engine rolls back the entire state/event/continuation change if the child fails in that command. Separate child decisions retain their own explicit undo; an internal undo cannot restore an already committed ordered choice. Existing terminal finish + stop clears remaining jobs, does not execute additional child programs. A child program must explicitly stop after terminal. There is no auto-recompute or hidden addition of candidates, no unsupported tile rule or deck-position leak.

The order frame validates option IDs, uniqueness, remaining subset, provider program, owner, lock policy and matching waiting option set. The owner sees prompt/warning, remaining/total and option IDs/labels; other players see generic waiting projection. Commit event is owner-only and contains one committed option ID, not the private data or next candidates. Domain effects publish their own redacted board/card changes. A target='tile' instruction maps option IDs to the supplied visible map IDs; board eligibility is authored and validated by the provider, not inferred by the browser. Both map and guide call the same staged choice command.

DOTW entry helper: packages/games/dotw/digital-instructions.js, dotwBuildOrder({provider,program,args?}). Uses target tile, empty skip, automatically selects singleton, and the user-confirmed irreversible build-location warning. Actual construction/deck contents/marker outcomes and terminal rules remain authored separately. No new release.

## Automatic card choice

dotwRandomHandTransfer({from,to,empty}) generates a card-random effect with announce=true, with no selectable target or client-declared card ID. The authored program supplies the correct hand/destination and consequence if empty; the authority uses every card in that hand. Existing slot ledger freezes the sampled instance with the same ordered candidate domain. A singleton consumes no random sample. Changed ordered domain still fails closed rather than drawing again; alternate-domain policy remains an open design detail.

Opt-in card-random announcement publishes CARD_RANDOM_SELECTED BEFORE CARD_MOVED through the existing explicit event policy. Raw process event has source/destination zone IDs, count and random/only method, never candidate/selected card IDs. Redact zone/count as needed; actual moved card disclosure follows destination and event policy. For the DOTW display, set displaySource='hand' for the visible hand icon, and displayDestination='fallen' on the appropriate move for the existing grave icon/label. No implicit disclosure from private zones.

Presentation durations (engineering defaults): 850ms process, 700ms move, 500ms choice commit. Use existing approved pile-hand/pile-fallen artwork, a short selection animation for random method only, and reduced-motion support. These are timed icon/event animations, not a full card-flight animation across the screen. Future controls do not display until event queue catches up. The guide also shows targetless action cost/randomness/undo quote before click, with no extra confirmation for reversible actions, and target-specific descriptions; replay note is conditional on the same eligible random domain.

## Verification

Five new tests beyond 115 baseline; 120/120 PASS, 18 allowed public files. Includes 3-seat authenticated loopback HTTP + actual game-view DOM handlers, frozen tile list with changed source, draft cancel/reselect, owner-only options, locked commit, nested child, singleton auto-commit and terminal stop, failed child transaction rollback, malformed continuation and catalog, random card announcement then move to a neutral test grave zone, icon/label timing, preserved sample after undo and no sample for one card. Real browser/CSS visual and physical phone remain untested. Existing neutral fixture is not a playable actual DOTW match. No asset edits or published release.

## Extension gate

Every new action/skill must declare its legal cost/targets, fixed/random behavior, undo boundary, passive interaction, nested ownership, candidate snapshot rules, event visibility and terminal handling. Every new construction batch must use the committed sequential mechanism where appropriate; do not reuse it to force-lock unrelated choices. Add interaction regressions and rerun the full suite.
