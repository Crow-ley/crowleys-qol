# Handy Haversack: How and Why

The main doc is kept outside the repo. This file holds change log rows and sections written while it was out of reach. Copy them into the main doc.

## Change log

| Version | Change | Why |
| 1.4.1 (patches) | `wild-magic.js` `findTable()` reads the new world settings `wildMagicSurgeTable` and `wildMagicEruptionTable` (a world table name or a uuid) before the default names, and warns with `WildMagic.NoOwnTable` when the named table is missing. `aura-marker.js` `updateMarker()` skips a marker that is already gone and swallows "does not exist". `recorder.js` `revertRecord()` puts back each document on its own and logs the uuid of one it cannot write. `engine.js` `CLICKING`: a second click on a card is ignored while one is running, since both recorded their undo against the same card and a cancelled picker left a used entry with no damage (video from the owner, 2026-12-01). Smoke checks for the custom table and the viewed scene. | Owner asked to patch the reported bugs before 1.5 (2026-12-01). The custom table name was a GM request. |
| 1.4.1 (aura home scene) | `aura-marker.js` `homeScene()` now prefers the scene the GM is viewing (`game.scenes.viewed`) before the active scene. A creature with linked tokens on several scenes is synced only from its home scene, which was the active one, so a table playing on a scene that was never activated got no new markers and no errors (reported on Discord, 2026-12-01, confirmed by activating the scene). Switching scene still refreshes the new one through `canvasReady`. One smoke check. | A reporter coming from 1.0.2 saw auras stop applying. The one-home rule (1.0.3) stays so scenes never fight over an actor; only the choice of home changed. |
| 1.4.0 (Foundry run of the undo, 2026-12-01) | Two fixes from the third run in docs/test-pass-1.4.0.md. `undoEntry()` and the GM's `undoEntry` query give back what was spent before they put the card back. A card the click posted that has a roll made from it is kept (`keepFollowedCards()`). Section 8d. 1805 of 1805 smoke checks. | The card redrew while Sneak Attack's turn flag was still set, so Sneak Attack and Cunning Strike didn't come back after an undo. With undo allowed after a save, deleting the Trip card made RSR delete the save rolled from it. |
| 1.4.0 (every button has an undo) | Setting `undoEveryButton` (on) and its options `undoAfterFollowUps`, `undoAnyOrder` and `undoGMOnly` (all off), in the Chat Cards tab. A click is recorded by the new `recorder.js` and the undo data goes on its used entry. `undo.js` holds the undo, the GM queries `undoEntry` and `undoApplied`, and the GM-side recording of a player's request. `restoreUndone()` and the card fingerprints are in `rolls.js`. Section 8d. 1803 of 1803 smoke checks. | The owner asked for a GM option, on by default, that gives every button an undo, after a player pressed Sneak Attack meaning Cunning Strike and couldn't take it back (2026-11-30). The choices on what follows, the order and who may undo are the owner's. |
| 1.4.0 (picks and condition icons) | Two owner requests (2026-11-30). Cunning Strike and Brutal Strike: once the limit is reached a new tick unticks the oldest pick, through `replaceOldestTick(boxes, fits, onChange)` in `util.js` (it keeps the order boxes were ticked in; `fits` is the count limit, and for Cunning Strike the dice too). Only a box that costs more dice than the Sneak Attack has, or Poison with no kit, stays greyed. Conditions on the token: `showConditionIcon()` in `token-hud.js` runs on `preCreateActiveEffect` and gives an Actor's new effect `iconFor()`'s answer, so a condition with no duration shows as ALWAYS. Foundry v14 draws a CONDITIONAL effect only while it has a duration, and dnd5e's effects tray copies the PHB's Prone (Trip, Topple and the rest) as it is, so it showed on the sheet under Passive Effects and not on the token. `iconFor()` moved from `cunning-strike.js` to `util.js`, since Cunning Strike, Arcane Shot and Maneuvers already used it for their own copies. Setting `conditionIconsEnabled` (on, Token HUD tab). 7 smoke checks, 1777 of 1777. | The owner had to untick a Cunning Strike option before picking another, and saw Trip's Prone only on the goblin's sheet. |
| 1.4.0 (Foundry run 2026-11-30) | Two fixes from the second Foundry run in docs/test-pass-1.4.0.md. F6: `addToGroup()` in `initiative-groups.js` reads the group's value through the new `heldValue()`, which falls back to the members' value when the group's own is null, and writes it back onto the group. dnd5e's `Combatant5e._onUpdateOperation()` copies `update.initiative` onto a member's group even when the update has none (a defeated toggle, or our own member write when the value didn't change), so the group's value goes null while the members keep theirs. `addToGroup()` read that null as "no value yet" and averaged a creature that joined mid-combat into the group, which could move the group in the order. N7: the rule that dims a disabled Cunning Strike row is no longer scoped to the card form, so the dialog (setting `inlinePickers` off) dims Poison without a Poisoner's Kit too. 1 smoke check, 1770 of 1770. | Found in Foundry: the run checked the libWrapper wraps, the card menu restyle, `forceTotal()` and the renamed features, all passed. F6 came from looking into why a group's initiative read null. |
| 1.4.0 (libWrapper) | The three initiative group wraps (the combatant sort, Reset Initiative and core's turn events) are libWrapper WRAPPERs now, and `module.json` requires `lib-wrapper` (owner, 2026-11-30). Before, each one replaced the prototype method with its own function that called the old one. That chained fine with other modules, but a module that replaced one of them outright would have silently stopped ours, and nothing would say which module broke it. The sort is registered on dnd5e's `Combat5e`, which defines its own `_sortCombatants`; the other two on core's `foundry.documents.Combat`, which defines them. libWrapper advises wrapping where a method is defined, and core calls the sort unbound. Foundry offers to install a required module along with ours. The smoke test has a small stand-in for `libWrapper.register()`. The review audit now has 0 blocking checks. 1769 of 1769. | Rule 2 of the Foundry module coding rules: patch through libWrapper only. |
| 1.4.0 (card menu tray) | The menus on the card now look like dnd5e's own Targets and Effects trays (owner picked preview A1, 2026-11-30): the title sits between dashed rules with the × at the end, rows have no borders, the name is in Roboto Slab with a cost pill on the right and what the option does on its own line underneath, and a round or square pip fills gold when picked. `pickOption()` options take `text` for that line next to `detail` for the pill; Maneuvers, Arcane Shot and Open Hand moved their descriptions to `text`, Cunning Strike splits its name from its effect, and Brutal Strike's summary is a line. `waitOnCard()` leaves out a plain Cancel button, since the × does the same. The gold is a fixed #9f7248, warmer than dnd5e's #9f9275, so white text on the main button reads. The dialog fallback wraps the line under the name too. 1768 of 1768. | The old tiles put long descriptions beside the name, which did not fit in a 280px chat card. |
| 1.4.0 (audit: same names) | No two files declare a `function` with the same name any more (what the audit counts), so a stack trace or a search for a name points at one place. The one-line arrow helpers still repeat: `const text = ...` in ten files and `const on = ...` in `initiative-groups.js`, `initiative-swap.js` and `arcane-ward.js`; they are left for later. Bodies that were the same moved into one export: `identifierOf()`, `firstSaveActivity()` and `spellPrepared()` in `items.js`; `actorToken()` and `savedOrUserTargets()` in `distance.js`; `immunityChange()` and `sizeIndex()` in `util.js`; `hitTargetIndexes()` and `featureWithUse()` in `reactions.js`; `acChangeTooltip()` in `shield.js` (Parry, Defensive Duelist and Unearthly Scream pass their lang section); `combatantsOf()` from `initiative-groups.js`; `sameActor()` and `singleTargetOf()` from `marks.js`. The other private helpers that only shared a generic name were renamed after their feature: each file's `on()` became `arcaneShotOn()`, `maneuversOn()` and so on, hook handlers such as `onSaveMessage()` became `onManeuverSave()`, `onStunningSave()` and the rest, and Sneak Attack's exported `usedThisTurn(actor)` became `sneakAttackUsedThisTurn()`. One copy in each group kept its name where CLAUDE.md already pointed at it (Smite's `applyOutcome()`, `retract()`, `startSave()`; `damage-prompts.js`'s `onApplyDamage()` and `noteDrop()`). Nothing behaves differently. The three AC hover texts now build their lang key from the section, so `i18n-check.mjs` counts six fewer literal key uses; the keys are unchanged. The audit's same-name check went from 75 to 0 and near-duplicate bodies from 47 to 44. 1766 of 1766. | Rule 1 of the Foundry module coding rules: shared logic lives in one place, and a name says what it does. CLAUDE.md's Testing list now says to keep the check at 0. |
| 1.4.0 (audit: GM checks) | The `markUsed` and `ac5eOnce` GM queries now need the sender to own the creature that rolled: the player's side sends `roller` (the actor behind the roll's `subject`: an attack's or damage's activity, or the actor of a check or save), and both handlers refuse unless `ownedRoller()` in `socket.js` finds the sender owns it. Before, any player could ask the GM to use up a once-only mark (Guiding Bolt, Vicious Mockery and the like) or an AC5E `once` grant on any creature, logged as an accepted risk in How and Why 7zy since RSR rolls with `create: false` and there is no message to check. It still has no message to check, so a player who owns a creature could use up a mark they didn't earn; the ownership check closes the request from a player with no creature at all. The `dnd5e.postDamageRollConfiguration` listener now passes the roll config's subject to `consumeOnce()`, where it used to pass the config itself. 6 smoke checks (no smoke check covered either query before), 1766 of 1766; the audit's blocking GM check is at 0. | Rule 4 of the Foundry module coding rules: every GM action checks what the sender owns before any write. |
| 1.4.0 (audit: forced saves) | The automatic failure and Careful Spell or Sculpt Spells success still set the save's total, now through `forceTotal()` in `rolls.js` instead of two writes in `advantage.js`. The owner chose to keep the total: dnd5e's damage tray reads pass or fail from it, so a flag alone would stop those features halving or zeroing damage. `REVIEW.md` at the repo root records why. The audit's roll-write check is at 0, and 2 blocking checks are left (same function names, prototype assignments). 1766 of 1766. | Rule 3 keeps roll internals in one file; the reason this one stays is written down where a reviewer will look. |
| 1.4.0 (audit: roll writes) | Piercer and Empowered Spell swap dice through `swapDieResults()` in `rolls.js`: the old result is marked rerolled, the new one kept after it, and the total worked out again from the dice with core's `Roll#_evaluateTotal()` (the internal `Roll#evaluate()` uses in Foundry v14; dnd5e never overrides it). Before, each file set `_total` by adding the difference and set `_evaluated` again. The smoke test's `Roll` gained `_evaluateTotal()`, and Piercer got its first smoke check. Totals are unchanged for every roll these features touch. Left for the owner: the forced save results in `advantage.js` (`forceFail()` sets DC - 1, `forceSucceed()` the DC), which rule 3 says should be a flag, but dnd5e's damage tray reads pass or fail from the total. 1766 of 1766. | Rule 3 of the Foundry module coding rules: writes to a roll's internals live in `rolls.js` only, and a changed die recomputes the total from the dice. |
| 1.4.0 (review audit) | `tools/review-audit.mjs` (from the owner's foundry-module-review skill, no dependencies) checks the module against the new Foundry module coding rules, and `review-audit.config.json` in the repo root keeps `tools`, `docs`, `media`, `.tastemaker` and `node_modules` out of it. Run with `node tools/review-audit.mjs . --out docs/audit-<version>.md`. The 1.4.0 baseline is `docs/audit-1.4.0.md`: 4 blocking checks (75 function names used in more than one file, 3 prototype assignments in `initiative-groups.js`, 6 roll-internal writes outside `rolls.js`, the `ac5eOnce` and `markUsed` GM queries with no ownership check) and 11 review checks. No code changed. | The owner brought the audit and the rules for the official package listing, and asked for the audit to be run on 1.4.0 before any cleanup. |
| 1.4.0 (card menu look) | The menu on the card is restyled in the roll icons' own look: a thin gold rule and a small-caps title like the panel's dividers, every option a 4px-cornered tile with a 1px border (gold border and a gold wash when picked or suggested, cost on the right in tabular figures), the radio and box inputs of a dialog's form hidden behind the tile (kept in the form, so keyboard and answers work as before; a box row shows a small square that fills gold), the main button filled gold and Cancel quiet. Hover colours only change with a real pointer (`hover: hover`), and the 140 ms entrance is off under reduced motion. `reveal()` in `util.js` scrolls the chat log so the whole menu shows: after layout (`requestAnimationFrame`) and again at 200 ms, it finds the nearest scrolling parent and brings the box's bottom into view without pushing its top out. Foundry's chat log (`.chat-scroll.scrolled`, `chat.mjs`) fades its bottom 5% with a mask whenever it isn't at its end and puts the jump-to-bottom button over that strip, so the box's bottom has to clear 5% of the log's height plus 40 px; when that leaves the log within that much of its end, it scrolls all the way down instead, and Foundry's own scroll handler then drops the fade and hides the button. Before, `scrollIntoView()` ran before the box was laid out, and the first fix left the buttons under the fade. Two smoke checks (the smoke test now has `requestAnimationFrame` and `getComputedStyle`), 1760 of 1760. | The owner found the menu cut off at the bottom of the chat and asked for real buttons in a clean menu that fits the icons. |
| 1.4.0 (duplicate rolls) | A fake RSR in `tools/smoke.mjs` (`fakeRsr()`, section 5a): RSR's activity quick roll flags the card before our `keepQuiet()` runs, then rolls what the flag still allows, dnd5e rolls what `subsequentActions` allows, and every roll, ours from `rollFromCard()` included, lands on the card, so a check counts what a card ended with. Maneuver, Nick, Flurry of Blows, Ensnaring Strike and Hail of Thorns run through it. `CARD_POSTS` lists every place that posts an activity's card (`useQuietly()` or an activity's `use()`, found by scanning `scripts/` with comments blanked) as noRolls, quickRolled, rolls or nothing; an unlisted place, a noRolls post without `noRolls`, or a quickRolled one with no RSR check fails. The fake RSR found one real case: the save card Ensnaring Strike posts on the hit holds the spell's start-of-turn 1d6, which RSR rolled there. `startSave()` in `smite-spells.js` now posts with `noRolls` (`postSaveCard()` takes it); Hail of Thorns' card still rolls its 1d10 once. Every other save card posted after a hit now uses `noRolls` as well: Cunning Strike, Stunning Strike and Open Hand (which called `activity.use()` straight, so `keepQuiet()` never saw them, now `useQuietly()`), Flustering Strike, Gathered Swarm, Shield Bash and Heat Metal's On Damage Save. The installed PHB pack shows no damage on the maneuver save activities either, yet the owner's Disarming Attack rolled a die, so the world's item differs from the pack (an older or imported copy), and an empty pack can't clear a card. Run against a copy with the maneuver, Nick, Hew and Ensnaring fixes taken out, 9 checks fail. A real click through `onButtonClick()` now also opens a picker under the button and lets go of it after (section 3b). 13 new smoke checks, 1758 of 1758. | The owner asked for a test that catches rolls made twice, after the maneuver die and Nick's modifier. Both passed the old checks because the smoke stubs of `activity.use()` never rolled anything, and the checks only looked at the `noRolls` flag. The smoke test doesn't read the packs: they sit outside the repo, and a world can hold other versions of an item. |
| 1.4.0 (choices on the card) | `pickOption()` in `util.js` draws its options as a small list on the chat card, right under the clicked button (under a small icon's row, or under a wide panel button), in place of the pop-up. Clicking a row picks it and closes the list; the x or Escape cancels. `engine.js` hands the clicked button to `setPickerAnchor()` for the length of the click and `clearPickerAnchor()` takes it back after. A second picker cancels the first, and a list a card redraw removed counts as Cancel (checked every half second). With no clicked button (sheet, tracker, rest, a GM query), the button gone from the page, or world setting `inlinePickers` off (Chat Cards tab, on by default), the dialog opens as before. `waitOnCard(config)` takes the same config and answers as `DialogV2.wait()` (its `render` gets the form as `element`, its buttons sit inside the form so `button.form` works, a button with no callback answers its action, the x answers null, Enter presses the main button), and the Smite and strike spell picker (`pickCast()`), Brutal Strike, Cunning Strike and Careful and Sculpt's creature list (`pickCreatures()`) call it. The slot picker for Arcane and Natural Recovery opens from the sheet, so it stays a dialog. 21 smoke checks, 1744 of 1744. | The owner asked for the choices to appear on the card under the clicked button instead of a pop-up. One change in the shared picker covers every caller that runs from a card button, about 20 of them, with no change at their call sites. |
| 1.4.0 (square icons) | The roll buttons under a roll (`.crowleys-qol-mod-button`), their images and the used markers' images have small rounded corners (4px and 3px) instead of `border-radius: 50%`. The buttons went from 28px to a sixth of the row less its gaps (`calc((100% - 5 * 6px) / 6)`, square through `aspect-ratio`, 64px at most), so six fit across the card at any chat width, the used markers' images from 20px to 24px and the undo pill from 24px to 28px. CSS only. | The owner found the round crop cut off the corners of the icons, so they were harder to tell apart, and asked for them big enough that six fit across the card. |
| 1.4.0 (button panel) | World setting `rollButtonPanel` (off, new Chat Cards tab) draws the roll buttons as wide buttons in a panel at the bottom of the card (How and Why 8c). `engine.js`: `placeInPanel()`, `makeSection()`, `sectionsOf()`, `widen()`, `panelSubtitle()`, `redrawCards()`; `decorateRsrRoll()` exported for the smoke test. Tags stay by the roll. Used markers and undo buttons move into the panel. 23 smoke checks, 1723 of 1723. | Players who find the small icons too small asked for a larger option. The owner chose a world setting, the trimmed hover text as each button's second line, used and undo rows in the panel and a divider per roll. |
| 1.4.0 (maneuver cards) | A save maneuver's PHB card (Disarming, Trip, Pushing, Menacing, Goading) is posted through `useQuietly(..., { noRolls: true })` in `startSave()` (`maneuvers.js`). One smoke check, 1700 of 1700. | The owner saw an extra Acid die on every Disarming Attack. The owner's save activity also holds the Superiority Die as damage with no type set (the installed PHB 3.0.0 pack's doesn't, so the world's item is another copy), so RSR's quick roll rolled it on the card (shown as Acid, the first type) after the module had already added the die to the hit. |
| 1.4.0 (Nick) | Nick's extra attack posts the weapon's card through `useQuietly(..., { noRolls: true })`, so RSR doesn't quick-roll it and `rollFromCard()` rolls the attack and damage with `attackMode: "offhand"`. One new smoke check for the card and one for the damage config, 1699 of 1699. | The owner saw the modifier added to the extra attack's damage. With RSR's activity quick roll on, RSR rolled the posted card itself in the weapon's remembered mode, and our off-hand roll then returned early because the card already had one. dnd5e only leaves a positive `@mod` off weapon damage when the roll's `attackMode` ends in `offhand`. |
| 1.4.0 (nits) | The four nits from the 1.4.0 Foundry run. N1: Interpose Shield has `againAfterRefund`, so its button comes back after an undo. N2: `quietBoom()` in `move-damage.js` on `dnd5e.preUseActivity` (registered on `ready`, after RSR's hook) stops the cast card of Booming Blade's move damage activity rolling by itself while its turn prompt is ticked; the shared `noAutoRolls()` in `card-rolls.js` now does this for `keepQuiet()` and `quietFeint()` too. N3: `displace()` in `weapon-masteries.js` puts back the flags it sent when core refuses the move. N4: `combatOf()` in `damage-bonus.js` picks, among the started combats that hold the creature, the one where it is acting, then the active one, then the first; `ownTurn()` reads the same `acting()` test. 10 new smoke checks, 1697 of 1697. | N2: RSR quick-rolled the move damage when the spell was cast, before anything moved. N3: core's private `TokenDocument#preUpdateMovement` drops only the movement fields when the path is blocked from the start, and still saves the rest of the update, so `pushedFrom` and `pushedTo` stayed on a token that never moved. N4: a creature left in a forgotten started encounter lost every own-turn button. |
| 1.4.0 (token HUD) | Token HUD status panel and AC badges (How and Why 8b). New `token-hud.js` on `renderTokenHUD`: `drawPanel()` wraps core's status icons in named rows in two columns, with a search box, Clear all (`clearable()`: enabled effects on the actor with a listed status, none with Concentrating or Bloodied, one delete) and End concentration; `drawStats()` puts AC and passive Perception above the token, or below when hit points are the top bar, for owners only. `PALETTE_MODULES` (Monk's Little Details `alter-hud`, Nik's DnD5e Tweaks `enableConditionHud` / `clientConditionHud`) turns the panel off, with a notice to the GM on `ready`. World settings `statusPanelEnabled`, `hudStatsEnabled` (new Token HUD tab), client settings `statusPanelShown`, `hudStatsShown` in Foundry's own list. 1689 of 1689 smoke checks. | The owner wanted named, searchable statuses on the HUD like another HUD module has, and AC and passive Perception at a glance. Owner's choices (2026-11-29): badges at the top, flipping to the bottom when HP is the top bar; a world setting plus a personal off switch; Clear all keeps Concentrating, with its own End concentration button; the look follows core's token HUD. |
| 1.4.0 (Foundry run) | Fixes from the Foundry run of 1.3.1 to 1.4.0 (2026-11-28, `docs/test-pass-1.4.0.md`). F1: `damage-prompts.js` `postOtherPrompts()` takes the drop's `overflow` and offers Gift of the Protectors only when the creature wasn't killed outright; a drop a player applied still prompts, since `noteDrop()` can't read the damage. F2: `charger.js` `use()` reads the value `pickOption()` returns, not `.value`. F3: `guardian-of-faith.js` counts tray damage on `dnd5e.applyDamage` only on the active GM's browser; another GM's apply reaches it as a hit point drop. F5: `arcane-ward.js` `spendProjected()` sends the payment through `projectedWardSpend` when this browser can't edit the damage card, so the GM marks the entry. Four smoke checks, 1668 of 1668. F4: `arcane-ward.js` `quietDdbWard()` turns DDB Importer's own Arcane Ward enhancer off while ours is on (owner's choice: ours takes priority), with a new `ArcaneWard.DdbOff` notice; 1672 of 1672. | In Foundry, Gift prompted for a Barbarian taking 200 at 60 hit points; the Charger picker returned a string and `use()` stopped; a second GM's tray apply counted 20 Guardian damage as 40; and a player paying for a GM's card left its undo, which would have marked a paid projection as taken back. |
| 1.4.0 (follow-up) | Drop prompt notes keyed by actor. `damage-prompts.js` kept `types`, `before`, `temp` and Death Ward's `ward` on one shared `options[MODULE_ID]`, now `options[MODULE_ID].drops[actor.uuid]`. `wards` stays where it was. Mage Slayer (`PENDING` map by uuid) and Rage upkeep (writes `updates` only) needed no change. One smoke case runs two creatures through one options object. | RSR's apply buttons build one options object and run every `preApplyDamage` before any `applyDamage`, so the last target's notes won: wrong drop prompts, and a Death Ward could be deleted from the wrong creature. |
| 1.4.0 | Wild Magic Surge, Arcane Ward and Initiative Swap (How and Why 8a). New `modifiers/wild-magic.js` (usage modifier `wildMagicSurge`, `slotSpent()`, `drawTable()`, Tides of Chaos's forced roll and recharge, `surgeOnRage()` for Tasha's Wild Surge), `modifiers/arcane-ward.js` (the ward on `dnd5e.preApplyDamage` with `rewriteUpdates()`, paid on `dnd5e.applyDamage`, made and restored on Abjuration slot casts, the token icon, reaction `projectedWard`, GM query `projectedWardSpend`) and `initiative-swap.js` (tracker icon, GM query `initiativeSwap`). `rage-upkeep.js`: `rageStarted()` takes `fresh`. `damage-prompts.js` and `guardian-of-faith.js` take the absorbed damage off. Six settings. 56 new smoke checks, 1663 of 1663. `module.json` stays 1.3.0. | Wild Magic Surge, Arcane Ward's absorbing and the Initiative Swap are text only or manual activities, and CPR's Arcane Ward is its 2014 Midi macro. Owner's choices (2026-11-28): the surge d20 is a card button with a setting to roll without the click, the ward shows as a token icon plus a whispered line, the ward is made and restored on its own, Projected Ward and Tasha's Wild Surge joined, the swap is open until round 1 starts. |
| 1.3.6 | Movement (How and Why 7zzz). `movement.js`: `registerUndoWatcher()` (called after `takeBack()` on an undo), `recordedPath()`, `isTeleport()`, `isForced()` and `straightRun()`, the reads of core's internal `_movementHistory`. New `move-damage.js` (Spike Growth and Booming Blade notes on the `turnPrompt` flag with timing `move`), `guardian-of-faith.js` (the 60 damage pool and its Dismiss note) and `modifiers/charger.js` (damage modifier `charger`, GM queries `charger` and `chargerUndo`). `turn-prompts.js`: rows `guardianOfFaith` (find `guardian`) and `tramplingCharge` (find `trample`, row field `enterText`), `postNote()` and `noteHtml()` exported, the handler lets the mover's player press a move prompt and reads `steps` and `ends`, `spellRegions()` and `insideRegion()` exported, batch `STEP_TURN_PROMPTS` (flag `stepPromptsAdded`). `canCrush()` exported from `damage-type-feats.js`. Two settings. 58 new smoke checks, 1607 of 1607. `module.json` stays 1.3.0. | Spike Growth, Booming Blade and Charger only roll their dice on their own card, Guardian of Faith's save activity has no trigger, and Trampling Charge's save card names nobody. Owner's choices (2026-11-28): Spike Growth and Booming Blade roll once, after the creature has decided how far it moves; Guardian of Faith whispers the GM a Dismiss button at 60 damage and leaves the token. |
| 1.3.5 | d20 add-ons and marks (How and Why 7zzy). New `modifiers/d20-add-ons.js` (modifiers `darkOnesOwnLuck`, `psiBolsteredKnack`, `luckyFoot`; `tidesReasons()` and `initAddOns()` for the Tides of Chaos tag), `modifiers/guided-strike.js` (reaction `guidedStrike`, own miss and a non-hostile creature's within 30 ft), `modifiers/restore-balance.js` (`restoreOffers()`, the grey GM tag with `even: true`, spent on `dnd5e.postD20TestRollConfiguration`; reaction `restoreBalanceLate` behind `lateAdvantage`), `modifiers/repulsion-shield.js` (reaction `repulsionShield` with `pushToken()` and an undo, `initRepulsionShield()` for the automatic setting). `advantage.js`: `applyReasons()` and `setAdvantageMode()` read `even`, `chipKind()` draws it as a ward, `who: "tides"` texts, Restore Balance offers on attacks, checks and saves, kept by `onPostBuildAttack()`. `marks.js`: row `compelledDuel` (`notVs`), batch `DUEL_RULES` (flag `duelRulesAdded`). Eight settings. 87 new smoke checks, 1549 of 1549. `module.json` stays 1.3.0. | Every item is a utility activity that only spends a use or rolls a die on its own card. Nothing touches the d20, and Compelled's effect is empty. Owner's choices (2026-11-27): Restore Balance as a GM tag plus a late button, Repulsion Shield a button plus a setting to push without the click, Lucky Foot spends its one use (the item stays), Guided Strike only for creatures not hostile to the cleric. |
| 1.3.4 | Strike dice (How and Why 7zzx). `strike-dice.js` gets four rows: Divine Fury (1d6 plus half the Barbarian level while raging), Hand of Harm (a Martial Arts die plus Wisdom, spends a Focus Point, Unarmed Strike hits), Psionic Strike (an Energy Die plus Intelligence, 30 ft, spends an Energy Die) and Celestial Revelation (`@prof` while a 1 minute marker is on). New row fields `build`, `match`, `typeOf`, and `spends` as a function; `findFeature()` replaces `featureItem()` there. `initCelestialRevelation()` places the marker on `dnd5e.postUseActivity`. `damage-dice.js` gets Radiant Soul (Charisma on the first Radiant or Fire spell roll, once per turn) through `castBonusReasons()`, and `spendUses()` also sets a turn flag (`mark`, `markActor`). Six settings. Elemental Affinity is a tag in `damage-dice.js` that gives way to the type sub-items, asked through `registerFeatureOption()`. 52 new smoke checks, 1462 of 1462. `module.json` stays 1.3.0. | The PHB items for these features have a manual Extra Damage activity (Divine Fury, Hand of Harm, Psionic Strike, Radiant Soul) or none at all (Celestial Revelation), so each rolled as its own card or by hand. Elemental Affinity needed no code, because its five sub-items already carry a damage bonus effect for their type. The owner chose to ask Elemental Affinity's type like Hunter's Prey (2026-11-27). PHB 3.0.0's type sub-items already add the modifier, so the tag is only a fallback for a sheet without one. |
| 1.3.3 | Repeat saves and Heroism (How and Why 7zzw). Ten rows in `ROWS` in `turn-prompts.js`, batch `REPEAT_TURN_PROMPTS` (flag `repeatPromptsAdded`): Hold Person, Hold Monster, Blindness/Deafness, Slow, Tasha's Hideous Laughter, Confusion, Crown of Madness, Ray of Enfeeblement and Phantasmal Killer post the save again at the end of the affected creature's turn (`find: "effect"`, `endsOnSave`), Heroism rolls its temporary hit points at the start of the target's turn. New row field `changes` for Ray of Enfeeblement. Two new texts with group forms (`RepeatSave`, `Haunted`) and `Heroism`. 14 new smoke checks, 1410 of 1410. `module.json` stays 1.3.0. | The PHB items for these spells keep the repeat save in their text only, with one save activity (or Heroism's one heal activity) and no activity for later turns. Nothing in dnd5e, RSR or Midi QoL rolls them. The owner (2026-11-27) chose the nine saves and Heroism, with Confusion, Crown of Madness, Ray of Enfeeblement and Phantasmal Killer added to the four named in the road. |
| 1.3.2 | The 0 hit point rows and Bloodthirst (How and Why 7zzv). `damage-prompts.js`: a prompt now names a holder and a victim, `postOtherPrompts()` offers Gift of the Protectors, Dark One's Blessing, the 2024 knock-out and the Hunter's Mark or Hex move for another creature's drop (from the GM's browser, or from `noteDrop()` for a drop a player applied), Relentless Endurance is a self row, Death Ward is automatic through `dnd5e.preApplyDamage` (`holdWithWard()`), and an `updateActor` listener prompts Bloodthirst rogues when an enemy becomes Bloodied. Six rows join `dropPrompts` as batch `featureDropPromptsAdded`, plus the Boolean `deathWardEnabled`. 63 new smoke checks, 1397 of 1397. `module.json` stays 1.3.0. | None of these is automated: Relentless Endurance, Gift of the Protectors, Dark One's Blessing and Bloodthirst have manual activities, Death Ward's effect is empty, and the knock-out rule is text. Owner's choices (2026-11-27): Death Ward automatic, Gift offered for any ally, the knock-out prompt to the attacker's player and the GM, the Mark card posted from the spell's own activity, Bloodthirst on becoming Bloodied. Path to the Grave was checked and left out. |
| 1.3.1 | Evasion, Avoidance and Interpose Shield (How and Why 7zzu). New `modifiers/evasion.js`: `initEvasion()` adds a second `dnd5e.preCalculateDamage` hook (`evadedDamage()`) and `interposeShield` is a d20 modifier under a passed Dexterity save. Three settings (`evasionEnabled`, `avoidanceEnabled`, `interposeShieldEnabled`). 33 smoke checks, 1334 of 1334. `module.json` stays 1.3.0. | The PHB Evasion items have no activity or effect, Shield Master's Interpose Shield is text only, and dnd5e 6 has no Evasion rule (`calculateDamage()` only applies the multiplier it is handed). Avoidance (Monster Manual) and the monster and sidekick Evasion read the same, so they joined. |
| 1.3.0 | Two nits from the click test (2026-11-27, N4 and N5 of `docs/test-pass-1.3.0.md`). `showDice()` in `rolls.js` shows the roll and returns at once while `document.hidden` is true, since a window that draws no frames never ends the animation and every GM-side reaction waited the full 4 s; the 4 s timeout stays for a visible window. Seven `lang/en.json` strings said "({uses} uses left)" and two said "{uses} left." with a trailing "uses", which read "1 uses left". They now read "({uses} left)", matching the other strings, so no plural helper is needed. 1301 of 1301 smoke checks. | The test pass found reactions took about 4.5 s with the GM window in the background, and the Arcane Shot picker read "1 uses left". |
| 1.3.0 | A Dice So Nice animation can no longer hold a roll (2026-11-27, N1 of `docs/test-pass-1.3.0.md`). `showDice()` in `rolls.js` wraps `game.dice3d.showForRoll()` and stops waiting after 4 seconds, since a window that draws no frames never ends the animation. Every call site uses it: `rollBonus()`, `rerollD20()`, the late advantage extra d20, `addRollToMessage()`, Savage Attacker, Metamagic and the damage type feats. The `reaction` handler already cleared its busy key in a `finally`; the hang was inside, so that and the per-message roll lock stayed held. Smoke case: a `showForRoll` that never settles, Mirror Image still completes and a later reaction goes through. 1299 of 1299 smoke checks. | On the active GM's browser a hidden window hung Mirror Image's `rollBonus()`, the busy key stayed set and every later reaction on that message was refused. |
|---|---|---|
| 1.3.0 | Fixes from the 1.3.0 Foundry run (2026-11-27, `docs/test-pass-1.3.0.md`). F1: `card-rolls.js` `spendNoAmmo()` marks an activity, and a `dnd5e.rollAttackV2` listener (`onFreeAmmo()`) puts `ammoUpdate.quantity` back to the item's current count before dnd5e commits it; Curving Shot sets the mark before posting the card, so plain cards and RSR quick rolls both spend nothing (the mark expires after 15 seconds and after one attack). N1: `knownMiss()` in `damage-bonus.js` also counts an attack whose used entries hold an unrefunded `acChanges` entry with `after === null` (a Critical Hit a mirror image took). N3: `aboutStatus()` checks for an effect the creature already has from the card's item first and returns "end", then "avoid". N2 left as is: the refusal costs nothing, and redrawing every attack card when a turn flag changes isn't worth it. 1296 of 1296 smoke checks. | dnd5e 6.1 spends ammunition inside `rollAttack()`, so `freeUse()` can't stop it. Mutating the hook's `ammoUpdate` works because dnd5e reads that same object after the hook. |
| 1.3.0 | Lucky, Mirror Image and the retaliation spells (How and Why 7zzt). New `lucky.js` (`luckyReasons()`, `luckyOffers()`, modifier `luckyLate`, reaction `luckyAgainst`), `mirror-image.js` (reaction `mirrorImage`), `retaliation.js` (reactions `armorOfAgathys`, `fireShield`, `deathArmor`, Agathys's marker, Fire Shield's damage type, the automatic watcher). `reactions.js`: `reactorsAmongTargets()` option `anyState`, `changeTargetAC()` option `miss`. `advantage.js`: the Lucky tag in attack, check and save dialogs, `who: "lucky"`. `declared-reactions.js`: `spendOffers()` spends a Lucky offer. Eight settings. 58 smoke checks, 1293 of 1293. `module.json` stays 1.2.0. | Four PHB items the owner parked: Lucky's activities spend a point and do nothing, Mirror Image's duplicates are counted but never rolled, Armor of Agathys and Fire Shield leave the damage to the table. Death Armor (Heroes of Faerûn) works like Fire Shield, so it joined. |
| 1.2.6 | Arcane Shot and moving riders (How and Why 7zzs). `weapon-masteries.js`: `moveToken()`, `pullToken()`, `COMPASS`; `pushToken()` wraps `moveToken()`; `pickPushDistance()` takes its texts. `card-rolls.js`: `useQuietly()` option `noRolls`. `damage-bonus.js`: `autoUseOnDamage()`. `marks.js`: row `thunderPulse`, `PULSE_RULES` (batch flag `pulseRulesAdded`). New `save-moves.js` (Thunderwave, Gust of Wind, Lightning Lure, Telekinetic, Shield Bash and Gathered Swarm saves), `arcane-shot.js` (GM query `arcaneShotSave`), `curving-shot.js`, `gathered-swarm.js`, `shield-bash.js`, `thorn-whip.js` (`thornWhip`, `thornWhipUndo`), `cold-caster.js` (`coldCaster`), `thunder-pulse.js` (`thunderPulse`). Fourteen settings, one `turnPrompts` tick (Gust of Wind, flag `gustPromptAdded`). 49 smoke checks, 1235 of 1235. `module.json` stays 1.2.0. | Features from other books and the PHB that move a creature or place an effect the item leaves to the table. The items were read in their packs first. The owner's answers (2026-11-27) are in 7zzs. |
| 1.2.5 | Bonus reactions and save tags (How and Why 7zzr). `advantage.js`: `SAVE_TAG_RULES` (`brave`, `feyAncestry`, `dwarvenResilience`, `magicResistance`, batch flag `saveTagRulesAdded`), `CONDITION_SAVES` and `conditionSaveReasons()` in place of `psychicReasons()`, `aboutStatus()`, `saveSourceItem()`, `magicalSource()`, `isBloodied()` exported. `rolls.js`: `halveDamage()`, `restoreHalved()`. New `hit-dice.js`, `bonus-reactions.js` (Flash of Genius, Arcane Omens, Spell Resistant, Steel Yourself, Sustained Symbiosis), `gathered-whispers.js`, `runic-shield.js`, `divination-adept.js`, `sentinel-at-deaths-door.js`, `fueled-spellfire.js`. Ten settings. 97 smoke checks, 1186 of 1186. `module.json` stays 1.2.0. | Reactions and save tags from other books that sheets leave to the player. The items were read in their packs first. The owner's answers (2026-11-26) are in 7zzr. |
| 1.2.4 | Fixes from the Foundry run (How and Why 7zzo, 7zzp, 7zzq). `damage-dice.js`: `inheritFeatureResist()` (called from `rollExtraDamage()`), `castIdOf()`, `carriedAlready()` takes an id. `strike-dice.js`: Genie's Wrath uses `isAttackDamage()`. `mark-and-hex.js`: `shroudDice()` reads a number. `damage-prompts.js`: `consume: { resources: true }`. `flustering-strike.js`: spends after the card. | Test pass 1.2.4 F1 to F5 and N3. |
| 1.2.4 | Tags and hit riders (How and Why 7zzq). `advantage.js`: `TAG_RULES` (`streetJustice`, `lastStand`, `strikeFear`, batch flag `tagRulesAdded`), `isBloodied()`, `streetJustice()`, `hasEffectFrom()` imported from `damage-bonus.js`. `cunning-strike.js`: `STRIKES` exported, a `terrify` row with a `setting` field. `bardic-inspiration.js`: `keepsDie()`, `originActor()`. New `wails-from-the-grave.js` and `flustering-strike.js`. Four settings (`unfailingInspirationEnabled` in Bard, `strikeFearEnabled` and `wailsFromTheGraveEnabled` in Rogue, `flusteringStrikeEnabled` in Feats). 27 smoke checks, 1089 of 1089. `module.json` stays 1.2.0. | Six features from other books that sheets leave to the player. The items were read in their packs first. The owner chose a button for Flustering Strike over an automatic roll (2026-11-24). |
| 1.2.3 | Dice and damage rows (How and Why 7zzp). `strike-dice.js`: six rows (`polarStrikes`, `pullOfDeath`, `arcaneJolt`, `lightningLauncher`, `giantsMight`, `geniesWrath`) with new row fields `gate`, `rules`, `weaponType`, `flat`, `patron`; `typeFor()`; `initGeniesWrath()`. `feature-options.js`: `askAfterRest`. `colossus-slayer.js`: `isHurt()` exported. `damage-dice.js`: `castBonusReasons()`, `carriedAlready()` (was `empoweredAlready()`), `RESIST_ROWS`, `resistReasons()`, `spendUses()` on `dnd5e.rollDamageV2`, resistance reasons with no dice. `mark-and-hex.js`: `spiritShroud`. 16 settings (`GROUPS`: a new `artificer` tab), keys under `Settings`, `StrikeDice`, `DamageDice`, `SpiritShroud`. 47 smoke checks, 1062 of 1062. `module.json` stays 1.2.0. | Other books have extra damage that sheets leave to the player. The items were read in their packs first. The owner chose to ask Genie's Wrath's patron like Hunter's Prey, to turn the damage-part tags on and let the player switch them off, and to apply the resistance rows automatically with a tag (2026-11-24). |
| 1.2.2 | Prompt rows from other books (How and Why 7zzo). `turn-prompts.js`: `BOOK_TURN_PROMPTS` and nine rows (Festering Blast with a start and an end row, Grave Ground, Cacophonic Shield, Doomtide, Spellfire Storm, Elemental Suffusion, Inflict Doubt, Uncertain Footing, Tasha's Caustic Brew), batch flag `bookPromptsAdded`; row field `foes` with `opposed()`; `promptActivity()` with `trigger` falls back to an activity with activation `special`. `damage-prompts.js`: `BOOK_DROP_PROMPTS`, rows `strengthOfTheGrave` (use `grave`) and `unholyResuscitation` (use `husk`), `hasUse()`, `postBurst()` takes `spends`, batch flag `bookDropPromptsAdded`. Keys under `Settings.TurnPrompts`, `Settings.DropPrompts`, `TurnPrompts.Text` and `DropPrompts.Text`. 20 smoke checks, 1015 of 1015. `module.json` stays 1.2.0. | Other books have spells and features that need a turn-start save or damage, or a drop-to-0 save, and none of the sheets run them. The items were read in their packs first. The owner chose to follow the item text for Strength of the Grave (no radiant or Critical Hit exception) and to let Unholy Resuscitation's card spend its own costs (2026-11-24). |
| 1.2.1 | Speed pass (How and Why 7zzn). `util.js`: `guard()` names its handler `crowleys-qol: <label>`, so a profiler shows which of our hooks ran. `tools/lag-probe.js` was fixed for the run, then deleted (owner, 2026-11-24). No feature changed. 1 smoke check, 995 of 995. `module.json` stays 1.2.0. | Measured in the owner's dfv world on 2026-11-24 (GM, RSR on, about 60 modules). The module is not the slow part: our card drawing costs about 0.3 to 0.5 ms a card and every hook under 2 ms. The probe had two bugs that hid all hook times and every slow frame with script details. |
| 1.2.0 | Text pass on the 1.1.1 to 1.2.0 wording (2026-11-23). Trimmed `CHANGELOG.md`, `lang/en.json` and the README; shortened the comments in `scripts/`; rewrote the 1.1.1 to 1.2.0 parts of the roadmap, the test passes, `docs/other-books-audit.md`, this file (change log rows and sections 7zzd to 7zzm) and `CLAUDE.md`. "Chips" is now "tags" in all wording. Code names keep it (`cardChips()`, `crowleys-qol-chip`, `advantageCardChips`, `chipRulesAdded`, `CHIP_MARK_RULES`), since a setting key or flag can't be renamed without breaking saved worlds. No code behaviour changed. 994 of 994 smoke checks. | The owner wanted every word added in 1.1.1 to 1.2.0 plain and short, player-facing and internal alike, before the 1.2.0 release. |
| 1.2.0 | Foundry run fixes F1 to F8 (How and Why 7zzm). `aura-marker.js`: `shieldTypes()` reads the item flag `elementalShielding`, asked through `registerFeatureOption()` (F1); `statusId()` gives an Apply anyway effect the condition's fixed id (F8). `damage-dice.js`: `empoweredAlready()` reads the rolls of the cast's damage messages (F2). `rage-upkeep.js`: `recentLifeGiving()` matches a direct temporary hit point update to a Life-Giving Force roll (F3). `turn-prompts.js`: `fromEffect()` skips Concentrating effects (F4). `smite-spells.js`: `onActorUpdate()` on `updateActor` and the shared `checkBanish()` and `waitsFor()` (F5); Banishing Smite has `endsOnSave` (F6). `weapon-masteries.js`: `displace()` moves through `TokenDocument#move()` with action `fall`, since `displace` teleports and made pushes jump (F7). Keys `AuraMarker.Shielding.*`, `AuraMarker.ShieldingDescription` reworded; README, CHANGELOG and the setting hint for Shielding. 16 smoke checks. | The owner's Foundry run of 1.1.1 to 1.2.0 (2026-11-23) found these. The owner chose the dropdown for F1. |
| 1.2.0 | Test pass R9: Banishing Smite's 50 HP check after the hit's damage (How and Why 7zzl). `smite-spells.js`: `applyOutcome()` banishes at once at 50 HP or fewer, else records outcome `waiting` and posts the note `Banish.Waiting`; new `onDamageApplied()` on `dnd5e.applyDamage` (active GM) checks again when damage whose `originatingMessage` is that hit lands on that creature, banishing (`Banish.BanishedAfter`) or ending the concentration (`Banish.TooHealthy`); `noteFor()` finds the GM note to update; `retract()` takes back a `waiting` outcome. Keys `Smite.Outcome.waiting`, `Smite.Banish.Waiting`, `Smite.Banish.BanishedAfter`, `TooHealthy` texts reworded. 4 smoke checks. | The rule says "if that attack reduces the target to 50 Hit Points or fewer", and the save usually lands before anyone applies the damage card. The owner agreed to this design (2026-11-22). |
| 1.2.0 | Test pass risks R1 to R8 and nits N1 to N8 (How and Why 7zzk). `smite-spells.js`: `openRequest()` needs this turn's smite flag in combat (R1), `placeEffects()` takes the activity's duration through `getAppliedEffectChanges()` like the tray (R5), Banishing Smite ends the concentration when too healthy or brought back and begins it again on "Banish anyway" (`endConcentrationOn()`, N5), `payOptions()` spends from the count at that moment (N7). `movement.js`: `movePath(movement, token)` adds points along gridless segments (`withSteps()`, R2). `aura-marker.js`: `onMoveAlacrity()` move watcher (R3). `advantage.js`: `auraReach()` and new `auraActive()` exported; `notYetActed()` reads core's `roundJoined` (N4). `rage-upkeep.js`: `flaggedBy()` reads `token._source.delta.flags` before `token.actor` (R4), `ForcedDeletion` replaces `-=` keys (N1), `preUpdateActor` drops the Life-Giving note when temporary hit points are raised outside `applyDamage()` (N8). `feature-marks.js` and `lay-on-hands.js`: GM-side `claimedCards` (R6); a player's vow goes through the GM (N6). `divine-smite.js`: `spellItem()` (N3). `turn-prompts.js`: entry prompts merge by spell (N2). README notes (R7, R8). Keys `Smite.Outcome.tooHealthy`, `Smite.Banish.TooHealthy` and `GMReturned` reworded. 24 smoke checks. | The owner picked these from docs/test-pass-1.2.0.md (2026-11-22). R9 stays as it is. |
| 1.2.0 | Test pass fixes B1 to B5 and N11 (How and Why 7zzj). `smite-spells.js`: `channelDivinity()` finds the PHB 3.0.0 `channel-divinity-paladin`, then a plain `channel-divinity`; `retract()` ends Ensnaring Strike's concentration on a save rerolled to a success (outcome `rerolledEnded`). `feature-marks.js`: `isLiveMarkFrom()` for the Multiattack Defense check; new `quietFeint()` on `dnd5e.preUseActivity`, registered on `ready`, sets `subsequentActions: false` and clears RSR's `quickRoll` card flag for Feinting Attack. `aura-marker.js`: `grantAlacrity()` sets `duration.expired: false`. Key `Smite.Outcome.rerolledEnded`. 20 smoke checks, including the `featureMark` forged requests. | The review in docs/test-pass-1.2.0.md found these bugs in 1.1.1 to 1.2.0. |
| 1.2.0 | Movement tracking: area saves on entering (How and Why 7zzi). New shared `movement.js`: one `moveToken` listener on the active GM's browser, `registerMoveWatcher()`, `movePath()`, `firstEntry()`, `moveStamp()` and the undo take-back (`takeBack()`). `distance.js`: `gapAt()` and `withinFeetAt()` measure from a square on the path; `gapBetween()` now calls `gapAt()`. `turn-prompts.js`: row fields `enters` and `oncePerTurn`, the watcher `onEnter()`, `enteredSources()`, `spellRegions()` (shared with `inRegion()`), `enteredThisTurn()`, prompt timing `"enter"` with flag `moved`, rows `web`, `sleetStorm`, `stormOfRadiance` (batch flag `movePromptsAdded`), and the turn-end prompt skips a creature that entered on that turn. `alreadyPosted()` ignores a taken-back prompt. Setting `turnPromptsOnEnter` (Areas tab). Keys `Settings.TurnPromptsOnEnter`, `Settings.TurnPrompts.Web/SleetStorm/StormOfRadiance`, `TurnPrompts.Text.Entered/Reached`, `Movement.*`. 36 smoke checks. | The 2024 area spells say a creature also saves when it enters the area, and nothing told anyone when that happened. Opportunity attacks, Polearm Master and Sentinel were planned for 1.2.0 too; the owner put them aside (2026-11-22). |
| 1.1.5 | Smite and strike spells (How and Why 7zzh). New shared `smite-spells.js`: the `SPELLS` and `ELEMENTAL` tables, `payOptions()`, `spellDice()`, `spellChoices()`, the picker `pickCast()`, `castOnHit()`, `placeEffects()`, `applyOutcome()`, GM queries `smiteEffect`, `smiteSave` and `smiteAreaSaves`, a `createChatMessage` watcher for saves from posted cards, `retract()` on rerolled saves, Banishing Smite's GM note (`onBanishClick()`), `strikeSaveReasons()` for Ensnaring Strike's Advantage, `entryTooltip()`. `modifiers/divine-smite.js` is now the Smite icon (id `divineSmite` kept). New `modifiers/strike-spells.js` (id `strikeSpell`). `turn-prompts.js`: rows `blindingSmite`, `wrathfulSmite`, `ensnaringStrike`, row field `endsOnSave` and `endOnSave()`. `advantage.js` calls `strikeSaveReasons()`. `settings.js`: `smiteSpellsEnabled`, `elementalSmiteEnabled`, `smiteAutoSaves` (Paladin tab), `strikeSpellsEnabled`, `strikeAutoSaves` (Ranger), `turnPromptsEndOnSave` (Areas), batch flag `smitePromptsAdded`. Keys `Settings.*`, `Smite.*`, `StrikeSpells.*`, `TurnPrompts.Text.*`, `Advantage.Why.EnsnaringLarge`. 69 smoke checks. | Every smite spell rolled its damage as its own card, its effect or save was left to the tray, and the lasting parts had no prompt. |
| 1.1.4 | Sheet upkeep (How and Why 7zzg). New `modifiers/lay-on-hands.js`: `isRemovePoison()`, `curePoison()`, hooks `dnd5e.preUseActivity` (two or more targets refused before the points are spent) and `dnd5e.postUseActivity` (the targeted creature, else the paladin), GM query `layOnHandsPoison` (use card checks, flag `layOnHandsDone`, a saved target). New `modifiers/rage-upkeep.js`: hooks on `createActiveEffect`, `updateActiveEffect` and `deleteActiveEffect` for a Rage effect (`rageActor()`, `rageOn()`, `isRaging()`) on the active GM's browser; Mindless Rage ends Charmed and Frightened and places an immunity effect (flag `mindlessRage`), Vitality of the Tree notes temporary hit points from a Life-Giving Force card in `dnd5e.preApplyDamage` (flag `lifeGiving` on the creature, written in the same update) and zeroes them when the Rage ends (`vanishTemporary()`). New `modifiers/slot-recovery.js`: `recoveryOf()`, `recoveryBudget()`, `expendedSlots()`, `checkPick()`, the picker `pickSlots()`, `dnd5e.preUseActivity` and `dnd5e.postUseActivity`. `util.js`: `dropStatuses()`. `aura-marker.js`: `wardAgainst()` also finds the Mindless Rage effect, so its refusal and Apply anyway work. `settings.js`: `layOnHandsPoisonEnabled` (Paladin tab), `vitalityOfTheTreeEnabled` and `mindlessRageEnabled` (Barbarian), `arcaneRecoveryEnabled` (Wizard), `naturalRecoveryEnabled` (Cleric and Druid), plain toggles with no migration. Keys `Settings.*`, `LayOnHands.*`, `RageUpkeep.*`, `SlotRecovery.*`. 60 smoke checks. | Remove Poison spent 5 points and left Poisoned on, Life-Giving Force's temporary hit points outlived the Rage, Mindless Rage's effect was never turned on, and the Recovery features left the slots to the player. |
| 1.1.3 | Paladin auras at level 7 (How and Why 7zzf). `aura-marker.js`: marker kinds `devotion` (Charmed immunity), `warding` (Necrotic, Psychic, Radiant resistance) and `shielding` (the Elemental Shielding types the paladin turned on, `shieldTypes()`), listed in `WARDS`; the Charmed refusal and Apply anyway through `IMMUNITIES` and `refusalOf()` (flag `immunityRefused`, old `frightenedRefused` still read); Aura of Alacrity's +10 ft effect on entering (`enterAlacrity()`) or at turn start (`onTurnChange()`), once per turn, timed with `untilYourNextTurn()`. `advantage.js`: `DEVOTION`, `IMMUNE_AURAS` gives the "Immune to Charmed" save tag. `settings.js`: `auraOfDevotion`, `auraOfWarding`, `auraOfAlacrity`, `auraOfElementalShielding` (Paladin tab). | Each item has the right effect, but nothing put it on allies in the aura. |
| 1.1.2 | Damage parts (How and Why 7zze). `damage-dice.js`: `damageDiceReasons(config, message)` also returns Two-Weapon Fighting and Crossbow Expert (`part: "@mod"` on an `offhand` or `thrown-offhand` attack, through `offhandModifier()` and `isLightCrossbow()`) and Empowered Evocation (`part: "@abilities.int.mod"`, once per cast through `empoweredAlready()`). `advantage.js`: `onPreDamage()` passes the card config on, `diceText()` gives tags a `{bonus}`. `modifiers/sneak-attack.js`: `surprisingStrikes()` and `withSurprising()` fold the Rogue level into the Sneak Attack roll in round one; `cunning-strike.js` uses them. `damage-bonus.js`: `inFirstRound()`. `settings.js`: `twoWeaponFightingEnabled`, `crossbowExpertEnabled` (Feats tab), `surprisingStrikesEnabled` (Rogue), `empoweredEvocationEnabled` (Wizard). `modifiers/multi-ray.js`: Spellfire Flare (Heroes of Faerûn) row, one blast per slot level. | The PHB notes for all four say to type the number into Situational Bonus. dnd5e leaves the modifier off an off-hand attack unless it is negative, and nothing adds the other three. |
| 1.1.1 | Marks and tags (How and Why 7zzd). `marks.js`: rows `vowOfEnmity`, `feintingAttack`, `clairvoyantCombatant`, `multiattackDefense`, `eldritchStrike`, row fields `mine`, `onlyVs`, `alsoSelf`, `nameFromEffect` and `on: "spell"`, `usedBy()` exported, batch `CHIP_MARK_RULES`. New `modifiers/feature-marks.js`: activity use places Vow of Enmity, Feinting Attack and Multiattack Defense marks (GM query `featureMark`), Multiattack Defense on every hit (active GM, `createChatMessage` and `updateChatMessage`), Eldritch Strike on a visible weapon hit or by the `eldritchStrike` button, `eldritchStrikeReasons()` on saves. New `feature-options.js`: `registerFeatureOption()`, now used by Hunter's Prey and Defensive Tactics. `advantage.js`: `FEATURE_RULES` (Grappler, Assassinate, Psychic Defenses), `who: "feature"` tags, `notYetActed()`, `psychicReasons()`. `maneuvers.js`: a feinted hit adds Feinting Attack's die with nothing spent (`feinted()`, `addFeintDie()`). `settings.js`: batch `chipRulesAdded`. | Each of the eight PHB items has an empty tracker effect or nothing, and none applies its Advantage or Disadvantage. The owner's scope rule for 1.2.0 is features used at levels 1 to 10. |
| 1.1.0 | Release prep. `module.json` `download` points at `crowleys-qol-1.1.0.zip` (R0). New `tools/build-release.ps1` builds that zip from `module.json`, `LICENSE`, `README.md`, `scripts`, `styles` and `lang`, flat like the 1.0.2 zip, after checking `download` names it. `.github/workflows/release.yml` deleted, and `crowleys-qol-*.zip` added to `.gitignore` (N35). README: Shield's one click and undo, Colossus Slayer's Hunter's Prey question, Nick's off-hand attack, Push stopping at creatures, Precision Attack's Relentless, maneuver and Open Hand take-backs, a new Concentration areas section, and buttons on hidden results. CHANGELOG: one 1.1.0 entry for everything since 1.0.2 (N33). | The owner publishes to burnbininn.live first and backs up to GitLab, and the GitHub account is suspended, so the GitHub workflow could never run. The script writes zip entries with forward slashes because `Compress-Archive` on PowerShell 5.1 writes backslashes, which break extraction on Linux servers. Only 1.0.2 was published, so players read one entry. |
| 1.1.0 | Cleanup pass over the 1.1.0 code, no behaviour change. New `roll-mods/save-links.js` (`saveLink()`, `linkedSave()`, `decidedBy()`), shared by `maneuvers.js` and `open-hand.js`, which had copies of the same save link and lookup. `rolls.js`: `startsWithD20()` and an internal `requireD20()` replace five copies of the "starts with a d20" throw and Heroic Inspiration's check, `keptModifiers()` replaces two copies of the advantage-modifier filter, `rollsChanged(changes)` replaces the same update test in `maneuvers.js`, `open-hand.js` and `metamagic.js`. `distance.js`: `savedTargetUuids(message)` replaces copies in `cunning-strike.js` and `heat-metal.js`. `defensive-duelist.js`: `effectUp()` shared by `ready()` and `upFor()`. `attackMissed()`, `clearGroups()` and `askPrey()` are no longer exported, since nothing imports them. Renamed `If` (Graze) and `set` (Hunter's Prey fieldset); Indomitable reads its roll once. Prose: a few comments and doc lines lost filler. `npm test` 663 of 663 before and after. | The owner asked for an AI-slop cleanup and a humanizer pass over the 1.1.0 work. Copies drift apart when one is fixed, and the `decidedBy()` lookup holds a trust check (a GM-authored save) that now lives in one place. |
| 1.1.0 | Review nits N1 to N32 and N34, plus three Foundry run findings (How and Why 7zzc). `advantage.js`: `wrapForcedRolls()` skips the auto-fail when a Careful or Sculpt reason is on, `chipText()` shows Distant Spell's name. `marks.js`: Faerie Fire's immunity checks its rule, `MARK_RULES` is a literal list. `rolls.js`: Countercharm's Advantage respects `options.disadvantage`. `engine.js`: modifier field `againAfterRefund` (Stroke of Luck, Guarded Mind, Maneuver). `reactions.js`: new `initReactions()` redraws attacks against a creature when its Shield or Defensive Duelist effect appears or ends. `maneuvers.js`: `maneuverOnDamageOf()`, Sweeping's card created directly with the attack's whisper and blind, reach through `withinFeet()`, Ambush warns on a grouped combatant, a refused Sweeping entry is `refunded`. `weapon-masteries.js`: Slow undo keeps another attacker's effect, Topple's Prone is flagged and undone alone, Nick off-hand, Graze's hover, `pushToken()` reads `_source` and stops short of another token. `repelling-blast.js` busy lock, `open-hand.js` undo checks its setting, `damage-bonus.js` Graze card and unlinked twin, `precision-attack.js`, `countercharm.js`, `heroic-inspiration.js`, `mage-slayer.js` (`dnd5e.applyDamage` clears the note), `initiative-groups.js` (`on()` in the share and sort, live Dex tiebreaker, `combatRound` from a group), `turn-prompts.js` (`stillHeld()`), `damage-prompts.js` (report only with a feature), `settings-menu.js` (known choices kept, fixed window id, saves only what changed), `settings.js` (migration filters removed choices). | The code review of 1.0.4 to 1.1.0 left nits and the Foundry run found a push onto another token, a Graze hover leak and stale reaction labels. N14 and N17 are left as they are, with the reasons in the test pass file. |
| 1.1.0 | Conditions linked to an effect compendium. `advantage.js`: `indexEffectStatuses()` (from `initAdvantage()`) adds `statuses` to `CONFIG.ActiveEffect.compendiumIndexFields` and asks every ActiveEffect compendium for its index once on `ready`; `appliesStatus()` reads statuses through `hasStatus()`, which takes a Set (a document) or an array (an index entry). | Found in the Foundry run: PHB class features such as Menacing Attack don't carry their condition. Their activity's effect profile is a link (`uuid` `Compendium.dnd5e.effects.ActiveEffect...`, id ending in "REMOTE"), and `fromUuidSync` returns only the compendium's index entry, which has no statuses. So Countercharm was never offered against Frightened from a maneuver, and the Aura of Courage "Immune to Frightened" tag missed it too. Foundry's `CompendiumCollection#getIndex()` loads the config's extra fields and merges them into the index, so `fromUuidSync` then sees `statuses`. Checked in Foundry: Countercharm shows and rerolls on a failed save against Menacing Attack. |
| 1.1.0 | Foundry run fixes (docs/test-pass-1.1.0.md, "Foundry run"). `succeedRoll()` in `rolls.js` builds Guarded Mind's gap to the DC as an evaluated `Roll` (`new Roll(String(gap)).evaluate()`) and joins its terms, flavor set to the feature's name. The Colossus Slayer setting hint now describes the Hunter's Prey question. | Guarded Mind threw on every use in Foundry: `Roll.fromTerms` refuses a mix of evaluated and unevaluated terms, and the B9 fix had added an unevaluated `NumericTerm`. The smoke stub's `fromTerms` doesn't check evaluation, so the tests passed. The old hint told Horde Breaker rangers to turn the button off, which R10 made unnecessary. |
| 1.1.0 | Risk fixes and Shield in one click (How and Why 7zzb). `rolls.js`: every writer runs through `withRollLock()`, rerolls and late advantage read the rolls again after the dice land, RSR's extra d20 is dropped on a changed d20 and reused for late advantage. `reactions.js`: reactions on one message run in turn. `advantage.js`: the forced-result wrap moved to `dnd5e.postRollConfiguration` on `ready` (`wrapForcedRolls()`), after RSR's. `shield.js`: one-click cast with the lowest slot (pact last) through `useQuietly()`, refundable entry, `undo()` puts the AC back, removes the effect and returns the slot. `declared-reactions.js`: `declaredMark` checks range and scene. `weapon-masteries.js`: the player's Push undo is checked, Nick restores the weapon's remembered attack mode, Cleave targets only the second creature. `damage-prompts.js`: a drop report needs a drop the GM saw, once. `concentration-regions.js`: areas remember their concentration. `area-targets.js`: `stopFollowing()`. `initiative-groups.js`: wraps core's internal `_manageTurnEvents` (`turnStates()`, `claimTurn()`), the active GM shares a player's group roll. `turn-prompts.js`: RSR's Roll Damage Manually. R1 accepted. R5: buttons show on hidden results (`knownMiss(message, user)`, `seenMiss()`, `challengeKnown()`, `visiblyPassed()`, `shownTarget()`, `rerollD20` option `keepHigher`). R10: Hunter's Prey option in flag `huntersPrey`, asked when added and after a rest, with a sheet dropdown. | The owner asked for the risks in docs/test-pass-1.1.0.md to be fixed in 1.1.0, and for Shield to cast in one click with an undo for a misclick (2026-11-21). |
| 1.1.0 | Test pass fixes B1 to B21 (How and Why 7zza). `card-rolls.js`: `freeUse()` sets `subsequentActions: false`, new `quickRolled()`, `rollFromCard()` uses `misses()`. `damage-bonus.js`: `attackFor()` takes the attack made before the damage, new `attackMissed()`, `knownMiss()` uses it, `currentTurnKey()` ends in the combatant id. `great-weapon-master.js`: Hew needs its own turn, reads the attack's crit, and a drop to 0 noted by the new `initGreatWeaponMaster()` (`updateActor`), which redraws the cards; Heavy Weapon Mastery skips Hew's card (flag `hew`). Hew and Nick check `quickRolled()`. `strike-dice.js`: `yourTurn` on Divine and Primal Strike. `repelling-blast.js`: the undo refuses when `pushBack()` does. `reactions.js`: `predatesBonus()`; Shield and Defensive Duelist cover an attack rolled before they went up. `rolls.js`: `succeedRoll()` adds a NumericTerm. Bardic Inspiration skips settled rolls. `untilYourNextTurn()` lasts one round outside combat. `advantage.js`: `recheckForcedCrit()` and a `preUpdateChatMessage` hook, ability change redoes reasons. `marks.js`: every mark effect read. `maneuvers.js`, `open-hand.js`: `retract()` on a save rerolled to a success. `metamagic.js`: Transmuted and Distant carry to every ray, `initMetamagic()` called from main.js. `precision-attack.js`: Relentless. `heat-metal.js`: saved targets or the request's, `heatMetalDone`. `initiative-groups.js`: `wrapReset()`, `movedForward(previous, current, combat)`. `turn-prompts.js`: presser's targets for prompts with none. | The review in docs/test-pass-1.1.0.md found these bugs in 1.0.4 to 1.1.0; the owner asked for all of them to be fixed (2026-11-21). |
| 1.1.0 | Review tidy-ups, part of 1.1.0. `heat-metal.js` `onDeleteEffect()` returns early unless the Heat Metal rule is on and the ended concentration was for an item with identifier `heat-metal`. New `chatLog()` in `util.js` (one copy of `game.messages.contents` per tick, dropped on `createChatMessage` and `deleteChatMessage`), used by `latestShotWith()`, `castCard()`, `usageCard()`, `breakerReasons()`, `lastTargetOf()` and `alreadyPosted()`. `aura-marker.js` `refreshScene()` skips an actor with no marker and nothing wanted before `homeScene()`. Names in `data-tooltip` text are escaped: the engine's fallback labels, every modifier label and `usedTooltip` that lacked `escape()`, and the advantage tags' tooltips in `makeChip()`; the engine's aria-labels get plain text through `plain()`. Smoke block "1.1.0 review tidy-ups". See section 7zz. | The static review found no single hot spot, only a scan of every actor on each concentration end, a copy of the whole chat log per card drawn, and a home-scene lookup for every actor on each token move. Core draws `data-tooltip` as HTML, so a name with `<` showed wrong and markup in a player-chosen name was rendered. |
| 1.1.0 | Review fixes, part of 1.1.0. Security and bug fixes from the review of the 1.1.0 code. `weapon-masteries.js`: every mastery handler returns false when it refused or applied nothing, `masteryHandler()` sets `${key}Done` only after the effect was applied (a busy set covers a double click), `checkRequest()` takes the target through `requestedToken()`, `masteryUndo` only runs a note whose `undo.attack` and `undo.key` match, `pushToken()` also saves `pushedTo` and the untrusted `pushBack()` refuses once the token has moved off it; the client warns with `Masteries.Refused` / `UndoRefused`. `eldritch-smite.js`: the Prone effect carries flag `eldritchSmite` (the damage message id) and the undo deletes only that effect; old entries need `requestedToken()`. `cunning-strike.js`: `cunningStrikeSave` takes `{ messageId, strike, targets }`, needs the damage message's Cunning Strike entry for that strike, saved targets, once per strike (entry field `saved`). `maneuvers.js`: Sweeping Attack spends the die after the GM answers, result `refused` otherwise; the GM-written flavor is escaped. `markUsed` and `ac5eOnce` left as an accepted risk. Smoke section 4 and 17. See section 7zy. | A player can edit their own messages and call any GM query. Several handlers answered "done" when they did nothing, trusted ids from a message the player can edit, or moved and changed tokens the request had no right to name. |
| 1.1.0 | Heroic Inspiration on rolls the GM made. `engine.js`: `actorUserCanActFor()` became `ownedActor()`, and `findButtons()` takes `viaGM`, so an owner who can't edit the message is shown only modifiers with the new field `viaGM: true` (cast card rows too). `heroic-inspiration.js`: `viaGM: true`, `use()` sends the GM query `heroicInspiration` (`{ messageId, rollIndex }`) when the user can't edit the message, shared `reroll()`. `visibleTo()` moved from `reactions.js` to `socket.js`. Lang key `HeroicInspiration.Refused`. Smoke section 24. See section 7zx. | Foundry lets only a message's author or a GM edit it, so a roll the GM made for a player's character (a request card button the GM pressed, a save tray, the sheet, our auto-save settings) showed the player no Heroic Inspiration button. |
| 1.0.12 | Countercharm and Stroke of Luck. New `modifiers/countercharm.js` (reaction) and `modifiers/stroke-of-luck.js` (roll modifier). `advantage.js`: `appliesStatus(message, statuses)` exported, `frightensOnFail()` now calls it and also reads a posted save through `getOriginatingMessage()`. `rolls.js`: `setD20()` and an `advantage` option on `rerollD20()`. `reactions.js`: `offeredTo()` exported. Settings `countercharmEnabled` (Bard tab) and `strokeOfLuckEnabled` (Rogue tab). See section 7zw. | The PHB items for both features are a description plus an empty utility activity, so nothing rerolled the save or set the d20. |
| 1.0.11 | Vicious Mockery and more turn prompts. `marks.js` row `viciousMockery` (on the mocked creature, Disadvantage, `once`), `MOCKERY_RULES`, tag text `Why.MarkMocked`. `turn-prompts.js`: `ADDED_TURN_PROMPTS` and eight `ROWS` (Cloud of Daggers, Evard's Black Tentacles, Wall of Thorns, Stinking Cloud, Insect Plague by region; Flaming Sphere by the new `find: "summon"`; Call Lightning and Aura of Vitality by the new `find: "own"`), row field `trigger` read by `promptActivity()`. `settings.js`: batches `mockeryRulesAdded` and `turnPromptsAdded`. See section 7zv. | The PHB Mocked effect has no changes, so nothing gave the Disadvantage. The PHB spell items roll nothing on their own at a turn's start or end, and Call Lightning's later bolts and Aura of Vitality's turn-start heal had no reminder. |
| none (1.0.10 dropped) | Radiant Strikes checked and not built. | The PHB 3.0.0 Radiant Strikes item has a transfer effect with `system.bonuses.mwak.damage` = `1d8[radiant]`. dnd5e maps that key to `rolls.damage.mwak.bonus`, which applies to every melee weapon attack activity, Unarmed Strike included, and doubles on a crit. A button would add the damage twice. |
| 1.0.9 | Evoker Sculpt Spells (2024). New `modifiers/sculpt-spells.js`: usage modifier `sculptSpells` on the cast card of an Evocation spell (`system.school` "evo") with a save activity, for a caster with the `sculpt-spells` feature, while a target other than the caster hasn't saved. The picker allows 1 plus the cast level (the scaled item's `getRollData().item.level`) and starts with the creatures on the caster's side ticked. `sculptSaveReasons()`, called from `onPreRoll()` in `advantage.js`, gives a chosen creature's save from the card a `who: "sculpt"` tag with `succeed: true`, which `forceSucceed()` already applies. Careful Spell's card helpers moved from `metamagic.js` into the new shared `roll-mods/spared.js` (`castCard()`, `unrolledTargets()`, `pickCreatures()` with texts and pre-ticked rows passed in, `trustedEntries()`, `namedOn()` taking a matcher), and its `dnd5e.preCalculateDamage` hook became `initSpared()`, which zeroes half damage for any registered feature (`registerSpared()`: Careful and Sculpt). `initMetamagic()` is gone. Setting `sculptSpellsEnabled` (on), new Wizard tab. 14 new smoke checks (section 21). See section 7zu. | The PHB Sculpt Spells item is description only, so the evoker told the GM which allies were spared and the GM changed saves and damage by hand. Careful Spell already did the same two things for a sorcerer, so the code is shared instead of copied. |
| 1.0.8 | Flurry of Blows and Open Hand Technique (2024). New `modifiers/flurry-of-blows.js`: a `dnd5e.postUseActivity` hook sees either Flurry of Blows activity on Monk's Focus (PHB ids or name), posts the actor's Unarmed Strike card with `useQuietly(activity, freeUse())` and flag `flurry` (`{ total, from }`), and rolls the first strike with `rollFromCard()` at a single target unless RSR already did. Usage modifier `flurryStrike` rolls the rest (2, or 3 for Heightened), counted from the card's attack rolls; Shift rolls all. Strikes carry flag `flurryFrom`. New `modifiers/open-hand.js`: damage modifier `openHand` under a Flurry hit opens a picker of Addle, Push and Topple, one per hit. GM queries `openHandAddle` (copy of the PHB Addled effect until the target's next turn start, refundable), `openHandSave` (setting `openHandAutoSaves`), `openHandUndo` (Addle off, or `pushBack()`); saves rolled from the posted card are applied by the active GM on `createChatMessage`. A failed Push asks 5, 10 or 15 ft on the GM's browser and uses `pushToken()`; a failed Topple sets Prone. `pickPushDistance()` takes a list of distances. Settings `flurryOfBlowsEnabled`, `openHandEnabled` (on), `openHandAutoSaves` (off), Monk tab. 20 new smoke checks (section 20). See section 7zt. | The PHB Flurry of Blows only spends a Focus Point, and the Open Hand Technique activities need a manual trigger: Addle places an effect with no changes, Push moves nothing, and Topple's Prone needs a click in the tray. dnd5e can't tell a Flurry strike from any other Unarmed Strike, so the module marks the strikes it rolls. |
| 1.0.7 | Sorcerer Metamagic (2024). New `modifiers/metamagic.js` with three roll modifiers that open one picker each, like the maneuver picker: `metamagicDamage` under spell damage (Empowered Spell rerolls the lowest dice, the player picks how many up to the Charisma modifier; Transmuted Spell changes Acid, Cold, Fire, Lightning, Poison or Thunder to another of those), `metamagicAttack` under a spell attack (Seeking Spell rerolls the d20 of a miss with `rerollD20()`; Distant Spell turns an out-of-range tag into a Distant Spell tag when the target is inside twice the range, or 30 ft for Touch) and `metamagicCast` on the cast card (Heightened Spell names one target, Careful Spell up to the Charisma modifier, Extended Spell flags the caster's concentration effect). Points come off Font of Magic with `changeSpent()`. One casting option per spell is enforced across the card and the rolls made from it; Empowered and Seeking stack. `advantage.js`: the save branch of `onPreRoll()` adds `metamagicSaveReasons()` (Heightened Disadvantage and Careful's `succeed` reason from the save's cast card, Extended Advantage on a concentration save), `onPostConfiguration()` runs the new `forceSucceed()` after `forceFail()`, the out-of-range reason now also carries `gap`, `long`, `units` and `touch`, and the out-of-range warning names Distant Spell when it would cover the attack (`distantCovers()`). A `dnd5e.preCalculateDamage` hook turns a Careful creature's half damage into none. Setting `metamagic` (multi-select, all ticked), new Sorcerer tab. 25 new smoke checks (section 19). See section 7zs. | The PHB Metamagic items are utility activities that only spend Sorcery Points. None of the rules effects happen, so the player rerolled dice, changed damage types and told the GM about Careful and Heightened by hand. The owner asked for a picker like the maneuvers, Empowered on the lowest dice with a count, and Seeking, Extended, Transmuted and Distant added to the plan. |
| 1.0.6 (fix) | Roll NPCs, Roll All and a row's d20 button now give every member of an initiative group the rolled value. `initiative-groups.js` has a new `updateCombatant` hook, `shareRoll()`: when the updating GM's client sees an `initiative` change on a member of one of our groups, it writes that value onto the members whose source initiative differs, in one `updateEmbeddedDocuments` call with `turnEvents: false` and the option `crowleys-qol.sync` (which `shareRoll()` ignores, so it can't loop). It never touches the saved `ownInitiative` flags. Smoke checks: a group made before anyone rolled, Roll NPCs on it, a roll from another member's row, a roll the members already hold (writes nothing), our own sync option, another user's roll, a player's client, the setting off and on, and a combatant outside any group. | The owner pressed Roll NPCs with a group present and saw one monster roll while the others showed no number. `Combat5e#rollNPC()` and `rollAll()` replace a grouped combatant with `group.activeCombatant`, so only that one is rolled. `Combatant5e._onUpdateOperation()` then copies its value onto the group, but core's `Combatant#_prepareGroup()` (which gives members the group's initiative) only runs when a member is prepared, and nothing prepares the others after a group update (`Combat#_onUpdateDescendantDocuments()` ignores the `groups` collection). So the members kept `null` in the database and on screen until a reload, and the tracker sorted them last. Section 7zi said members get the group's value, which was true only for the rolled one. |
| 1.0.6 | Great Weapon Master, Defensive Duelist and Mage Slayer (2024). New `modifiers/great-weapon-master.js`: damage modifiers `heavyWeaponMastery` (adds `@prof` as an extra damage roll of the weapon's own type under a Heavy weapon hit on the owner's turn, every hit, no once-per-turn limit) and `hew` (a button under a melee weapon hit that is a Critical Hit or whose target is already at 0 hit points; posts the same weapon's attack card with `useQuietly(activity, freeUse())`, then `rollFromCard()`, once per turn through actor flag `hewTurn`, and says in its hover that it takes the bonus action). New `modifiers/defensive-duelist.js`: reaction `defensiveDuelist` for the owner of a targeted creature holding an equipped Finesse weapon, raising the saved AC by the proficiency bonus with `changeTargetAC()` (undo with `restoreTargetAC()`) and placing a copy of the feat's own effect until the creature's next turn, tagged `flags.crowleys-qol.defensiveDuelist` with the attack's id. New `modifiers/mage-slayer.js`: roll modifier `guardedMind` (a failed Int, Wis or Cha save becomes a success, spends the feat's use, refundable) and Concentration Breaker (a Disadvantage tag on the concentration save). New `succeedRoll()` in `rolls.js`, `isMelee()` exported from `parry.js`, `breakerReasons()` called from `onPreRoll()` in `advantage.js` with a `who: "breaker"` tag. Settings `greatWeaponMasterEnabled`, `defensiveDuelistEnabled`, `mageSlayerEnabled`. | The PHB Great Weapon Master item only has a manual "Heavy Weapon Damage" activity and Hew is text. Defensive Duelist's activity places an AC effect after the attack was rolled, so it never changes the attack that triggered it. Mage Slayer's Guard Mind activity spends the use and does nothing else, and Concentration Breaker is description only. See section 7zr. |
| 1.0.5 | Battle Master maneuvers. New `modifiers/maneuvers.js`: roll modifier `maneuver` (`rollType: "damage"`) under a weapon hit lists the maneuvers the fighter knows that add the Superiority Die (`MANEUVERS`: Disarming, Distracting, Goading, Maneuvering, Menacing, Pushing, Sweeping, Trip, Lunging, Feinting, Riposte; Sweeping, Lunging and Riposte melee only), adds the die to the hit with `rollExtraDamage()`, spends it with `changeSpent()`, then posts the PHB save card (flag `maneuverFrom`, saves caught on `createChatMessage` by the active GM) or with setting `maneuverAutoSaves` asks GM query `maneuverSave`. Failures: Prone, Frightened and Goaded copied from the activity's effects (Frightened and Goaded until the end of the fighter's next turn), Pushing moves 15 ft with `pushToken()`, Disarming records the drop. GM query `maneuverMark` places the Distracting Strike mark, `maneuverSweep` rolls the die against a second creature when the attack total beats its AC and posts a damage card for it. Relentless (`relentless`, actor flag `relentlessTurn`) is a box in the picker, ticked and locked when no dice are left. d20 buttons `ambush` (Stealth and Initiative, raising the combatant's initiative), `tacticalAssessment` (History, Investigation, Insight) and `commandingPresence` (Intimidation, Performance, Persuasion); Shift uses Relentless. `marks.js`: rows `distractingStrike` and `goadingAttack` (new `notVs`), `MANEUVER_RULES`, flag `maneuverRulesAdded`. `util.js`: `pickOption()` takes an optional `checkbox`. Settings `maneuversEnabled`, `maneuverAutoSaves`, `maneuverChecksEnabled`. 22 new smoke checks (section 17). See section 7zq. Not checked in Foundry yet. | Twenty maneuvers are PHB items. Each on-hit one rolls the die as its own damage card that the player has to remember, and its save activity is a second card. Trip and Menacing apply their effect from that card's tray, while Goading, Disarming and Pushing leave the result to the table. Distracting Strike and Feinting Attack carry tracker effects whose own Foundry notes say the Advantage isn't automated. Ambush, Tactical Assessment and Commanding Presence only roll the die. The owner's choices on 2026-11-20: every maneuver that adds the die in the picker, the card plus an automatic setting, Relentless as a box ticked when out of dice, Ambush raising the tracker. |
| 1.0.4 | Nick becomes a button. `weapon-masteries.js`: `nick` was a grey reminder icon. Under an attack with a Nick-mastered Light weapon it now shows a button while the extra attack is free (not used this turn, the attack isn't itself the extra one, and `nickWeapons()` finds another equipped Light weapon with an off-hand attack mode). The click needs exactly one creature targeted at that moment, asks which weapon when there is more than one (`pickOption()`), posts that weapon's attack card with `useQuietly(activity, freeUse())`, then `rollFromCard()` rolls the attack in `offhand` mode, so the advantage engine reads the targeted creature like any attack. Once per turn through actor flag `nickTurn` (`usedThisTurn()`), the attack message carries `flags.crowleys-qol.nick`. `card-rolls.js`: `rollFromCard()` takes `attackConfig`, merged into the attack config. 3 new smoke checks (section 16). Not checked in Foundry yet. | The owner's report: the Nick extra attack had no target, so advantage and disadvantage never applied. Nick was only a reminder, so the player rolled the extra attack by hand with nothing targeted. The owner chose to pick the new target first, as Cleave does. dnd5e's `offhand` attack mode already drops a positive ability modifier from the damage, and `RollConfig.attackMode` is read by `_processDamagePart()`. If RSR rolls the attack itself on the posted card, `getAssociatedRolls("attack")` is non-empty and our roll is skipped. |
| 1.0.3 | Aura markers stop deleting the same marker twice. `aura-marker.js`: refreshes for every scene now wait in one queue (`enqueue()`, replacing the per-scene `running` map), and `clearOrphans()` joins it. New `homeScene()`: a linked actor's markers are decided by one scene only, its token's scene for an unlinked actor, else the active scene when it stands there, else the first scene in `game.scenes` it stands on. `refreshScene()` skips an actor whose home is another scene, and still schedules the home for an actor that just lost a token here. New `deleteMarkers()` leaves out ids already gone from `actor.effects` before it asks the server. New `updateScene` hook refreshes every scene when the active scene changes. 3 new smoke checks (section 15), which fail on 1.0.2 with the owner's error. See section 7zp. | The owner's F12 console in dfv showed `aura marker on <actor> failed Error: ActiveEffect "<id>" does not exist!` for five party members, up to three times per effect, with BLFX playing Aura of Protection delete animations at the same moment. Each scene had its own chain, so on `ready` or a setting change every scene refreshed at once, and a party member with tokens on several scenes was synced by all of them. Each read the same marker and each tried to delete it. Scenes with no paladin also deleted a marker the paladin's scene had just made. |
| 1.0.2 | Turn prompts target their creatures. `turn-prompts.js`: new `aimAt(tokens)`, called in `runPrompt()` right after the prompt's tokens are resolved and before the save card is posted or the damage rolled. It calls `canvas.tokens.setTargets()` with the ids of those tokens that are on the scene the browser is viewing, and leaves the targets set afterwards. Smoke test: a refused press targets nothing, a real press targets the creature. See section 7zo. | Found while testing with the BLFX Animation Editor (docs/test-pass-animations-1.0.1.md). BLFX plays damage animations on `game.user.targets` of the browser that rolled, falling back to the selected tokens, and never reads the card's `system.targets`. The prompt's roll happens on the active GM's browser, so the impact landed on whatever the GM had selected. |
| 1.0.1 | Dice So Nice stays quiet on RSR cards for every module write. `rolls.js`: new `rsrRethrows()` (an RSR quick-roll child, `flags.rsreforged.workflowVersion` 2 with a `parentId`, or a message holding RSR's extra d20 in `options.rsreforgedAlternates`), `quietDice()` (adds `flags.dice-so-nice.skip: true` for such a message while Dice So Nice is on and the flag isn't already true) and `updateRollMessage(message, data)`, which every write to a roll message now goes through: `saveRolls()`, `addUsedEntry()`, `updateUsedEntry()`, `restoreRoll()`, Eldritch Smite's Prone and undo writes, `changeTargetAC()` and `restoreTargetAC()` in `reactions.js`, and the mastery flags `<key>Done` and `undoNote.<key>` in `weapon-masteries.js`. The flag now stays on: `addRollToMessage()` no longer sets it back to false and always throws the new roll itself on such a message. `saveRolls()` lost its unused `extra` argument. 7 new smoke checks (section 14). See section 7zn. | The owner's showcase recording: on an RSR card, after Eldritch Smite's force dice landed, the weapon's dice were thrown again right as the Prone marker appeared. The 0.9.13 fix only covered the update that adds the roll, and then turned the flag off again. |
| 1.0.0 (instant areas) | Removing instant areas. New `roll-mods/instant-areas.js`. `isInstant(activity)`: the activity's prepared `duration.units` is `inst` and neither `duration.concentration` nor the item's `concentration` property is set. A region counts when its `flags.dnd5e.activity` resolves to such an activity and its `flags.dnd5e.origin` token, if it still resolves, belongs to the same actor. On `combatTurnChange` (active GM, combat started, forward moves only, `movedForward()`), the combatant whose turn ended and its initiative group mates (`turnMembers()`) lose every instant area of theirs on the combat's scene (every scene for a combat with none). Roll modifier `instantArea` (`rollType: "usage"`) draws a remove button at the bottom of the cast card while the card's areas are on the viewed scene. A card's areas carry its id in flag `crowleys-qol.card`, written by `markCard()` on `dnd5e.createMeasuredTemplate` (placing client, before the region exists) from the user's newest cast card for the activity; they must also have the card's activity uuid and the speaker's actor. A click sends GM query `clearInstantArea` (`{ messageId }`), which refuses while the button setting is off and checks `ownSpeaker()` and a `usage` card, then finds the regions with the same rules on every scene, so a card edited to name another creature's activity finds nothing. `deleteRegion` redraws drawn cards carrying the button (debounced 150 ms). Settings `instantAreasEnabled`, `instantAreasButton` (both on, Areas tab). Keys `Settings.InstantAreasEnabled`, `Settings.InstantAreasButton`, `InstantAreas.*`. 14 new smoke checks. Tested in Foundry by Claude on 2026-11-18. The concentration region test's fake effect got a uuid, and section 13 restores the real `setTimeout` that section 12 swaps out. See section 7zm. | dnd5e 6 leaves a Fireball or Lightning Bolt area on the map after the spell is resolved, and the GM deletes each one by hand. Concentration areas already go since 0.10.2. Owner's choices (2026-11-18): remove at the end of the caster's turn, with a button on the cast card as an option, both on by default. |
| 1.0.0 (settings menu) | Grouped settings menu with export and import. New `scripts/settings-menu.js`: `registerSettingsMenu()` (called at the end of `registerSettings()`) registers the menu `settingsMenu` (GM only, `restricted: true`). Its window subclasses core's `CategoryBrowser`, the class behind Foundry's own Configure Settings window, and reuses core's `templates/settings/config-category.hbs`, so every row is drawn by core's `formGroup` helper. `settingEntry()` builds each row's field the way core's `SettingsConfig` does. Tabs come from `GROUPS` in `settings.js` (15 groups, in order), and `register()` now sets `config: false`, so only the client setting `recklessAsk` stays in Foundry's list. Save goes through `game.settings.set()` for each changed value, so `onChange` still empties the cache. Reset fills the form with defaults; nothing is saved until Save. Export (`exportData()`) writes the saved world settings plus the `ADDED_CHOICES` flags to `crowleys-qol-settings-<world>.json`. Import (`readImport()`, `applyImport()`): GM only, the file must have `kind: "crowleys-qol-settings"`, only keys in `GROUPS` are taken, a Boolean must be a boolean, a String a string of 1000 characters or fewer, a multi-select an array whose every entry is one of the setting's choices (duplicates dropped). Anything else is skipped and listed in the confirm dialog before anything is saved. A batch of `ADDED_CHOICES` whose flag isn't true in the file is ticked in the imported list. Keys `SettingsMenu.*`. CSS `crowleys-qol-settings`, `crowleys-qol-settings-footer`. 11 new smoke checks. See section 7zl. | The owner asked for the settings to be grouped and shareable before the 1.0.0 release. 67 settings in one flat list were hard to find. Owner's choices (2026-11-18): groups by class then by kind of feature, side tabs, only the player setting left in Foundry's list, export of world settings only. |
| unreleased (after 1.0.0, code review) | Performance, security and cleanup review of the code added since the 0.9.18 pass, then a comment pass over every script. Security: `concentration-regions.js` only deletes regions for an item whose uuid sits under the concentrating actor's uuid, and area targeting's new `seen()` also checks `token.hidden` for players, since the drawn `token.object.visible` can lag a canvas refresh (found in the Foundry check: right after a reload, with the browser pane hidden, a player's Spirit Guardians targeted a hidden Wolf). New shared helpers: `describeTargets()` in `distance.js` (replaces three copies of the target descriptor in turn prompts, 0 HP prompts and area targeting, and uses dnd5e's own `TargetsField.getDescriptors()` when it is exported), `freeUse()` in `card-rolls.js` (three copies of the spend-nothing usage), and in `turn-prompts.js` `recipients()`, `pressPrompt()`, `openPrompt()`, `mayPress()` and `runOnce()`, which `damage-prompts.js` now uses instead of its own copies. `movedForward()` is shared from `initiative-groups.js`, and Death Burst and Relentless Rage find their save activity with `promptActivity()`. `tokensInside()`, `dropFeatures()`, `groupOf()`, `tidy()` and `drawTracker()` lost an `export` nothing used. Every comment of two lines or more became one line or was removed, and one-line comments that only repeated a name were removed: comment lines went from 1,460 to 1,060 and the scripts from 10,717 lines to 10,285. Two new smoke checks. No version bump, since nothing a player sees changed. | The owner asked for a review of performance, optimization and security, then a cleanup of bloat and long comments. A concentration effect's flags are the actor owner's to edit, so a player could write another creature's item uuid on their own concentration effect and delete it; the GM's browser then removed that creature's regions when they had no origin token (`placedFor()` lets those through). The new smoke check fails without the fix. Performance: nothing worth changing. Turn and drop prompts run once per event, area targeting writes the card once per burst, and the initiative sort wrapper reads cached settings. The longer explanations the comments held are in the sections of this doc. |
| 1.0.0 | Area targeting. New `roll-mods/area-targets.js`: a `dnd5e.postCreateMeasuredTemplate` hook (`onAreaPlaced()`), which fires only on the browser that placed the area, for dnd5e's placement and for ours in `self-emanations.js`. `tokensInside()` tests every token on the region's scene with core's `TokenDocument#testInsideRegion()` and keeps those with an actor that the user can see (`token.object.visible`) and that aren't defeated (`CONFIG.specialStatusEffects.DEFEATED`). The activity's `target.affects` decides who counts: `self`, `object` and `space` target nothing; `enemy`, or `choice` ticked, keeps only tokens hostile to the caster (`isHostile()` from `reactions.js`); `ally` and `willing` keep the caster's disposition; anything else keeps every creature. A Self range area leaves the caster out. The caster's token is `activity.getUsageToken()`, else the region's `flags.dnd5e.origin`, else the actor's prototype token disposition. `canvas.tokens.setTargets()` replaces the user's targets, then `recordOnCard()` writes the same tokens as dnd5e target descriptors into `system.targets` of this user's newest cast card for the activity. That card then follows the user's later target changes (`targetToken` for this user, one write per 100 ms burst, through `onTargetChange()`), until the user posts another `usage` card, `combatTurnChange` fires or the card is deleted. Setting `areaTargetsEnabled` (on). Key `Settings.AreaTargetsEnabled`. 16 new smoke checks. See section 7zk. | The owner asked for the creatures inside a placed area to be targeted, hostile ones only when the caster picks who is affected. dnd5e 6 places area spells as regions and targets nobody, and its cast card is posted before the area is placed, so the save tray and the save card's damage button kept the targets from before the cast. Roadmap entry 22, made 1.0.0 by the owner's choice (2026-11-18). |
| 0.11.0 (owner's request after testing) | A pen button after an initiative group's name on its tracker row (`crowleys-qol-group-rename`, the name and button wrapped in `crowleys-qol-group-title`) opens `DialogV2.prompt()` with the name and saves the trimmed new one with `group.update()`. Each member's roll from before it joined is saved on the combatant as flag `ownInitiative` (`{ value, late }`, kept when it moves between groups; `late` when it joined after combat started and took the group's value). Averages use those rolls, leaving a group (or being the last one in it) gives the roll back and clears the flag, and `reaverage()` averages the members left from their own rolls, skipping `late` ones. 5 new smoke checks. See section 7zi. | The owner's test: a group named "Player Character Group" couldn't be renamed, and a creature taken out of a group kept the averaged number instead of its own roll. |
| 0.11.0 | Initiative groups. New `roll-mods/initiative-groups.js`. On `renderCombatTracker` (GM only, after dnd5e's `renderGroups()`), `drawTracker()` adds a Mark button (`fa-tag`, `crowleys-qol-group-mark`) to each row's `.combatant-controls`, which becomes Leave (`fa-object-ungroup`) on a grouped row, and Create (`fa-object-group`) and Add (`fa-layer-group`) next to Roll All and Roll NPCs. Marks are a `Map` of combat id to combatant ids in this browser only. `createGroup()` makes a `CombatantGroup` with flag `crowleys-qol.group` and sets each member's `group` and `initiative` to `averaged()` (whole numbers averaged and rounded to the nearest, plus the highest Dex tiebreaker decimal when dnd5e's `initiativeDexTiebreaker` is on). `addToGroup()` asks which group with `pickOption()`; after combat starts a newcomer takes the group's value, before it all members are averaged again. `leaveGroup()` keeps the value, and `tidy()` dissolves any group left with fewer than two members (also on `deleteCombatant`, active GM). `skipGroup()` on the `combatTurn` and `combatRound` hooks moves the turn past the rest of a group, or back to its first member. `wrapSort()` wraps `_sortCombatants` on `CONFIG.Combat.documentClass` so tied groups stay together. `expireGroupEffects()` on `combatTurnChange` ends group mates' turn start and turn end effects. `turnMembers()` and `sharesTurn()` are exported: turn prompts post one prompt per spell and caster for the whole group (flag `targets`, plural texts `*Group`, one save card targeting all, each member's save with automatic saves), and `ownTurn()` in `damage-bonus.js` counts group mates. Setting `initiativeGroupsEnabled` (on). Keys `Settings.InitiativeGroupsEnabled`, `InitiativeGroups.*`, `TurnPrompts.Text.InAreaStartGroup`, `.InAreaEndGroup`, `.WallOfFireGroup`, `.SearedGroup`. 33 new smoke checks. See section 7zi. | The owner runs groups of the same monster on one turn and asked for hand-made groups of any creatures, with turn prompts acting on the whole group at once. Foundry v14 has `CombatantGroup` documents and dnd5e already rolls once for a group and folds it into one tracker row, but nothing creates a group and every member still takes its own turn. Owner's choices (2026-11-17): the tracker buttons, version 0.11.0, rounding to the nearest whole number, late joiners take the group's value. |
| Rename (title only, no version bump) | The display title changed from "Crowley's QoL" to "Handy Haversack of Creature Comforts". Changed: `title` and `description` in `module.json`, the console line in `scripts/main.js` (`Initializing Handy Haversack v<version>`), the module's name inside player-facing text in `lang/en.json`, the README heading plus three short lines (subtitle, id note, unofficial note), and the titles in `CLAUDE.md` and this doc. The module id `crowleys-qol`, every setting key, flag, CSS class and language key are unchanged. Older rows below keep the old name. | The module grew past quality of life, and the new name reads like a bag of small useful things. "Creature Comforts" is a pun on the usual phrase for quality of life, and creatures in 5e include player characters. "dnd5e" was left out of the title because the description, tags and README subtitle carry it, and because "X of Y" matches how 5e names items (Bag of Holding, Decanter of Endless Water). The id stays on purpose: changing it would lose saved settings and flags in installed worlds and force a reinstall. |
| 0.10.3 | Prompts at 0 hit points. New `roll-mods/damage-prompts.js`: `dnd5e.calculateDamage` notes the damage types that dealt damage and `dnd5e.preApplyDamage` notes the hit points before, both on the options object `applyDamage()` passes to all its hooks. On `dnd5e.applyDamage`, when a creature went from above 0 to 0, the browser that applied the damage posts the prompts if it is a GM's, or sends the GM query `dropReport` (sender must own the actor, which must be at 0 now). `dropFeatures()` picks Undead Fortitude (identifier `undead-fortitude`, not radiant, not from a damage card with a Critical Hit, DC 5 plus the damage), Death Burst (`death-burst` with a save activity) and Relentless Rage (`relentless-rage`, while an effect from the `rage` item is on, and not when the damage past 0 reaches the hit point maximum). Each prompt is whispered to the GMs and the creature's players (GMs only for a hidden token) with flags `dropPrompt`. The GM query `dropPrompt` checks a GM wrote it, it isn't done, the item belongs to the actor and a player presser owns the creature and was whispered. Death Burst posts the save card with `useQuietly()`, nothing spent, aimed at the tokens within its emanation size. Undead Fortitude and Relentless Rage roll the Constitution save on the GM's browser and set 1 hit point on a success (Relentless Rage: twice the Barbarian level in 2024), and Relentless Rage spends a use first so the next DC is 5 higher. Setting `dropPrompts` (multi-select, three choices, all on). Keys `Settings.DropPrompts.*`, `DropPrompts.*`. 20 new smoke checks. See section 7zj. | Roadmap entry 20. Undead Fortitude is description only, and the Death Burst and Relentless Rage activities are complete but nothing offers them when the creature drops. Owner's choices (2026-11-18): a new multi-select instead of more Turn Prompts ticks, and a button that rolls and applies the save instead of posting a card. Numbered 0.10.3 and built on its own branch while 0.11.0 is still uncommitted. |
| 0.10.2 | Spell areas go when concentration ends. New `roll-mods/concentration-regions.js`: a `deleteActiveEffect` hook (`onDeleteEffect()`) on the active GM's browser only. For a deleted effect with the concentrating status it reads the item's uuid with the new `concentrationItemUuid()` in `items.js` (`flags.dnd5e.item.uuid`, else the uuid of the actor's item with `flags.dnd5e.item.id`), stops when another concentration effect on the actor is for the same item, then deletes from every scene (`game.scenes`) the regions whose `flags.dnd5e.item` is that uuid and whose `flags.dnd5e.origin` token, when it still exists, belongs to that actor (`placedFor()`). `items.js` also gets `concentrationItem()`, which `concentratingOn()` in `turn-prompts.js` now uses instead of its own copy of the lookup. Setting `concentrationRegions` (on). Key `Settings.ConcentrationRegions`. 9 new smoke checks. See section 7zh. | The owner asked for Moonbeam and Spirit Guardians to go away when concentration breaks. dnd5e 6 deletes an effect's dependents but can't link a Region to concentration, so nothing removed the area. |
| 0.10.1 (owner's request) | Every `Settings.*.Hint` in `lang/en.json` cut to one or two lines (144 characters at most, reworded a second time to vary the openings and drop repeats). The Condition Rules tick labels are now just the rule's name, with an edition mark or a short clarifier where two rules would otherwise read the same. The rule detail that used to sit in the hints (when a button is hidden, what the GM side does, how effects interact) is in the sections of this doc for each feature. No code changed. | The owner found the settings menu unreadable, with hints up to 645 characters. A hint says what the setting does and what it needs (a GM connected, a rules edition). |
| 0.10.1 | Self emanations go straight onto the caster's token. New `roll-mods/self-emanations.js`: a `dnd5e.preCreateMeasuredTemplate` hook (`onPreCreateTemplate()`) returns false for an activity whose area type's template is `emanation`, whose range is Self, that isn't ticked Stationary and has one shape with a size, when `activity.getUsageToken()` is on the scene being viewed and the user may create regions. `regionData()` builds the region dnd5e would create (name, colour, `restriction`, `visibility`, `highlightMode`, `flags.dnd5e.activity`, `dimensions`, `item`, `origin`, `spellLevel`) with an emanation shape based on the token's saved position, `attachment.token`, the token's level and hidden state, and our flag `selfEmanation`. `createRegion()` fires dnd5e's `dnd5e.createMeasuredTemplate` and `dnd5e.postCreateMeasuredTemplate` hooks around `createEmbeddedDocuments`. Setting `selfEmanationsEnabled` (on). Key `Settings.SelfEmanationsEnabled`. 11 new smoke checks. See section 7zg. | The owner asked whether Spirit Guardians could follow the caster without placing it. dnd5e 6 always runs the placement step, even for an emanation that can only sit on its caster, and attaches it only when the player clicks on their own token. Owner's choices (2026-11-17): the public hook over replacing dnd5e's placement method, on by default, its own patch release. |
| 0.10.0 (found in testing) | New `useQuietly()`, `keepQuiet()` and `initQuietUse()` in `card-rolls.js`. `useQuietly()` calls `activity.use()` with `configure: false` and a `crowleys-qol.quiet` mark on the usage config, and a `dnd5e.preUseActivity` hook registered on `ready` (`keepQuiet()`) sets `configure` back to false for marked uses. Turn prompts and Heat Metal's save button use it. | The owner's test: pressing a Moonbeam prompt opened dnd5e's cast dialog with level 3 already picked. RSR's `processActivity()` (`roll.js`, run from its own `preUseActivity` hook) sets `dialogConfig.configure = true` for every spell above level 0 so players can upcast, which overrode our `configure: false`. RSR registers that hook during `init`, so ours, registered on `ready`, runs after it. dnd5e's `_prepareUsageConfig()` deep-clones the usage config, which keeps our mark. |
| 0.10.0 | Turn prompts. New `roll-mods/turn-prompts.js`: on `combatTurnChange` the active GM's browser checks the `ROWS` table for the combatant whose turn ended and the one whose turn started (forward moves only, one prompt per creature, activity and turn). `findSources()` finds the caster by Spirit Guardians' distance from a concentrating caster (15 ft, the caster's token disposition left out), a region dnd5e placed for the spell (`flags.dnd5e.item`, only while the caster concentrates on it; Wall of Fire also counts 10 ft from the region's edges), an effect from the spell (Searing Smite, through `sourceItem()`), the caster's own concentration (Heat Metal) or a monster's feature (Regeneration, at 1 HP or more). It whispers the GM and the caster's players (GMs only for a hidden token) a prompt with flags `turnPrompt`. The GM query `turnPrompt` runs it for a GM, or for a player the prompt was whispered to who owns the caster, when a GM wrote the prompt and it isn't done: a save posts the activity's card with `consume: false` at the cast level (`spell.slot` and `system.scaling`), anything else rolls `rollDamage()` on the scaled activity for the creature. Setting `turnPromptsAutoSaves` also rolls the creature's save linked to the card and then the card's damage, unless RSR quick-rolled it. Heroic Warrior turns Heroic Inspiration on at the Champion's turn start and whispers a line. `rollFromCard()` takes `targets`, `distance.js` gets `toFeet()`, `marks.js` exports `sourceItem()`. Settings `turnPrompts` (multi-select, nine choices), `turnPromptsAutoSaves`. Keys `Settings.TurnPrompts.*`, `Settings.TurnPromptsAutoSaves`, `TurnPrompts.*`. 26 new smoke checks. See section 7zf. | Roadmap entry 19. dnd5e places area spells as regions, and the PHB spells carry the right save and damage activities, but nothing runs them when a turn starts or ends in the area. |
| 0.9.19 (owner's request) | New `pickOption()` in `util.js`: a single-choice `DialogV2` laid out like Divine Smite's (radio rows with `crowleys-qol-strike`, a detail on the right in `crowleys-qol-strike-cost`, one confirm button with the feature's icon, and Cancel from the new key `Picker.Cancel`). It replaces the rows of buttons in `pickType()` (strike dice), `pickPushDistance()` (Push and Repelling Blast), `askAdeptType()` and `promptForDie()`. Brutal Strike's checkbox menu now shows the blow's name with a short summary (`Brutal.Blows.*.Short`), the full rule as the row's `data-tooltip`, and the dice in its heading. New keys `StrikeDice.Confirm`, `Masteries.Push.Confirm`, `DamageDice.AdeptConfirm`, `RollMods.PromptDieConfirm`. | The owner wanted every menu to look like Divine Smite's. One helper keeps them the same and escapes every label. It returns the option's own value (a number for Push), and null on Cancel or close, as the old menus did. Cunning Strike already used this layout. |
| 0.9.19 (found in testing) | `markOf()` in `marks.js` returns null for an effect with the `concentrating` status (`CONFIG.specialStatusEffects.CONCENTRATING`). | dnd5e's concentration effect sets `origin` to the spell's uuid (`ActiveEffect5e.createConcentrationEffectData`), and `markOf()` matches marks by source item, so a Heat Metal caster got Heat Metal's Disadvantage on their own attacks. Faerie Fire, Shining Smite and Protection from Evil and Good casters got the same wrong tags. No mark is ever a concentration effect: Blur's mark on the caster is our own copy of its item effect. |
| unreleased (after 0.9.19) | Cleanup pass over the whole module, no behaviour change. 28 helpers lost an `export` nothing else used (in `ac5e-flags.js`, `advantage.js`, `aura-marker.js`, `damage-bonus.js`, `damage-dice.js`, `distance.js`, `marks.js`, `reactions.js` and five modifiers). `vexMatches()` in `advantage.js` was a copy of `aimedAt()` in `marks.js` and now uses it. `feet()` in `repelling-blast.js` was a copy of the one in `weapon-masteries.js`, which now exports it. Stunning Strike and Heat Metal read activity effects through `profileEffect()`, which drops Stunning Strike's use of the deprecated `profile.effect` getter (gone in dnd5e 6.2). | A file only exports what another file uses, so it's clear which helpers are shared. One copy of each helper means one place to fix. `profileEffect()` also handles 3.0.0's compendium effects and returns null on a lookup error instead of stopping the save loop. |
| 0.9.19 | Works with PHB 3.0.0 and dnd5e 6.1 while keeping PHB 2.2.0 and dnd5e 6.0 working. New `activityAvailable()` and `profileEffect()` in `items.js`. Strike dice read the highest unlocked damage activity, then the 2.2.0 scale value, then the rule's dice for the class level (found in testing too: the 3.0.0 compendium Prone, Poisoned, Unconscious and Blinded effects are `showIcon` CONDITIONAL with no duration, and Foundry v14 only draws a CONDITIONAL effect when `isTemporary`, so Cunning Strike's `iconFor()` gives a condition with no duration ALWAYS, as `ActiveEffect.fromStatusEffect` does for the token HUD) (`byLevel`, `levelDice()`, found in testing: a 2.2.0 Dread Ambusher rolls `@scale.gloom.dreadful-strike`, which is gone once the character has the 3.0.0 `gloom-stalker` subclass) (`strikeInfo()`), and look for `divine-strike` and `primal-strike` as well as the old identifiers. Dread Ambusher spends the item's uses when its activity consumes `itemUses`. Cunning Strike's automatic saves and Brutal Strike read effects with `profileEffect()`. Staggering and Sundering Blow are found on the Brutal Strike item first (`blowActivity()`), and `MARKS` rows take a list of `activities`. `brutalDice()` reads `scale["brutal-strike"].damage` first. Hunter's Mark rolls 1d10 with a `foe-slayer` item (`huntersMarkDie()`). Sneak Attack and Cunning Strike spend the 3.0.0 Sneak Attack item's per-turn use in combat. 25 new smoke checks. See section 7ze. | PHB 3.0.0 (2026-11-13) removed the scale values the strike dice read, renamed two identifiers, moved the Improved Brutal Strike activities and pointed several activity effects at compendium uuids. Characters made before the update keep their 2.2.0 items, so both shapes of data have to work. |
| unreleased (after 0.9.18) | New `tools/` folder with the checks from the 0.9.18 pass: `smoke.mjs` (loads the whole module with stubbed Foundry globals and a jsdom page, 28 checks) and `i18n-check.mjs` (every language key the scripts use exists in `lang/en.json`). `npm test` in `tools/` runs both, after one `npm install` there for jsdom. `.gitignore` leaves out `tools/package-lock.json`, and `node_modules/` was already ignored. Nothing in the module changed, so the version stays 0.9.18. See "How it was checked" in section 7zd. | The test only existed in a temporary folder of one chat. In the repo, a later chat can rerun it before handing files over, and add a case when it adds a GM handler. The release zip lists its folders by name, so `tools/` never ships. |
| 0.9.18 | Speed, security and cleanup pass, no feature changed. New `scripts/util.js`: `setting()` caches setting values (emptied by each setting's `onChange` and the Setting document hooks), plus `ticked()`, `ruleOn()`, `escape()`, `guard()` and `onPageClick()`. The engine and the aura refusal line listen only to `dnd5e.renderChatMessage`. Aura and feat lookups use `featureItem()` (`actor.identifiedItems`). Security: `runNoteUndo()` only honours a note a GM wrote; `pushToken()` saves the old spot on the token and `pushBack()` only moves a token back to it; the automatic save handlers and the feature handlers refuse while their setting is off or the actor lacks the feature; the engine only honours buttons it drew (`DRAWN`); "Apply anyway" needs the line's author to own the creature; names in effect descriptions are escaped. Repeated helpers moved to shared files (`socket.js`: `ownSpeaker()`, `tokenFrom()`, `requestedToken()`; `rolls.js`: `sourceOf()`, `rolledEntry()`, `rollsUpdate()`, `resultKnown()`, `misses()`, `attackVisibility()`, `isHealing()`; `distance.js`: `userTargets()`, `oneTarget()`; `damage-bonus.js`: `struckToken()`, `combatOf()`, `ownTurn()`; `weapon-masteries.js`: `pickPushDistance()`, `pushBack()`; `shield.js`: `shownChange()`). Comments cut to one or two lines. Scripts went from 11,793 lines to 9,189. See section 7zd. | The owner asked for a review of performance and security, then a cleanup. Foundry v14 searches every world setting on each `game.settings.get()`, and one d20 card made 68 of those reads. A chat message's author can edit its flags, so several GM-side handlers trusted data a player could change. |
| 0.9.17 | Parry and Combat Inspiration. New `modifiers/parry.js`: the reaction `parry` (`rollTypes: ["d20"]`, both rules) on a melee attack (`isMelee()`: the activity's action type for the saved `system.mode` starts with "m") for targets with a monster Parry feature (`isParryItem()` skips the Battle Master maneuver, which shares the identifier). `parryBonus()` reads the activity's roll formula (`@prof`) with the monster's roll data, else "adds N to its AC" from the description, else 2. The GM side raises the saved AC with `changeTargetAC()`; the entry is `refundable`, and `undo` calls the new `restoreTargetAC()` in `reactions.js`, which puts the ACs and the roll's `options.target` back while they still hold what Parry left. New `modifiers/combat-inspiration.js`: the reaction `combatDefense` (like Shield, `allForGM`; `prepare()` finds the die on the player's side, the GM side rolls it, raises the AC by the result and deletes the effect) and the roll modifier `combatOffense` (`rollType: "damage"`, after Dread Ambusher, `oncePerRoll`; a `DamageRoll` of the die with the hit's damage type and no `isCritical`, added with `addRollToMessage()`, then the effect deleted). `combatDie()` needs the bard found by `giverOf()` (`system.origin`, `_stats.duplicateSource`, `origin`) to have `combat-inspiration`, or no bard found. `bardic-inspiration.js` exports `inspirationEffect()`, `resolveDieFormula()` and the prompt-free `knownDie()`. `shield.js` exports `attackVisibility()`, `resultKnown()` and `misses()`. Settings `parryEnabled`, `combatInspirationEnabled`. Keys `Settings.ParryEnabled`, `Settings.CombatInspirationEnabled`, `Parry.*`, `CombatInspiration.*`. See section 7zc. | Roadmap entry 18. The Monster Manual Parry rolls its bonus but nothing adds it to AC, and the PHB Combat Inspiration is description only. |
| 0.9.16 | Piercer, Crusher and Slasher. New `modifiers/damage-type-feats.js` with six roll modifiers (`rollType: "damage"`, after Savage Attacker, `oncePerRoll`, both rules): `piercer` and `piercerCritical`, `crusherPush` and `crusherCritical`, `slasher` and `slasherCritical`. `hitWith()` checks the setting, a damage message from an attack that isn't a known miss, a roll of the feat's type (`options.type`) and the feat item; the critical ones also need `isCritical` on that roll or its attack. Piercer's reroll (`worstDie()`) picks the piercing die furthest below its average across every piercing roll on the card, rerolls it with the term's own modifiers, marks the old result `rerolled` and inactive, and saves a copy of the roll with `saveRolls()`. Piercer's critical die is an undoubled `1d<faces>` `DamageRoll` added with `addRollToMessage()`. The other four go through the GM query `damageFeat` (kinds `crusherPush`, `crusherCritical`, `slasher`, `slasherCritical`): owner, saved target, feat and roll re-checked, one use per hit. Crusher moves the target one space with `pushToken()`; the others copy the feat's PHB effect with `untilYourNextTurn(attacker, "turnStart")` and flags `damageFeat`, `damageFeatFrom`, and `mark` for the critical ones. `damageFeatUndo` moves the token back or deletes the effect, and the player's side gives back the turn flag (`piercerTurn`, `crusherTurn`, `slasherTurn`). `initDamageFeats()` watches `createChatMessage` and `updateChatMessage` on the author's browser and clicks the critical icons itself while `damageFeatsAutoCritical` is on. `marks.js`: rows `crusher` (target, Advantage) and `slasher` (self, Disadvantage), both `flagOnly`, `CRITICAL_RULES`. `advantage.js`: tooltips `MarkCrusher`, `MarkSlasher`. Settings `piercerEnabled`, `crusherEnabled`, `slasherEnabled`, `damageFeatsAutoCritical`, `slasherAllSpeeds`, two `conditionRules` choices (flag `criticalRulesAdded`). Keys `Settings.<Name>`, `Settings.ConditionRules.Crusher`, `.Slasher`, `Advantage.Why.MarkCrusher`, `.MarkSlasher`, `DamageFeats.*`. See section 7zb. | Roadmap entry 17. The PHB Piercer has no automation, Crusher only an unused tracker effect, and Slasher an effect attached to nothing. |
| 0.9.15 | Great Weapon Fighting, Thrown Weapon Fighting, Elemental Adept and Healer. New `roll-mods/damage-dice.js`: `damageDiceReasons(config)` returns `who: "dice"` reasons (`greatWeaponFighting` with `dice: "min3"`, `thrownWeaponFighting` with `part: "2"`, `elementalAdept` with `dice: "min2"`, `damageType` and `resist`, `healer` with `dice: "r1"` on `healing` rolls). `advantage.js`: `onPreDamage()` adds them to the damage reasons, `diceText()` draws the tag and hover text, `chipKind()` styles them as "bonus". A `dnd5e.postDamageRollConfiguration` hook runs `applyDice()` on the built rolls: it pushes the modifier onto every `Die` term without one of that kind, adds the roll property `crowleys-qol-ignoreResistance` for Elemental Adept, and calls `resetFormula()`. `rollExtraDamage()` in `damage-bonus.js` calls `inheritDice()`, so dice from our buttons get the same treatment. A `dnd5e.preCalculateDamage` hook puts the marked types into a copy of `options.ignore.resistance`. Elemental Adept's type is feat flag `adeptType`, asked by `askAdeptType()` on `createItem` (or on the first spell damage roll without one), and changed with a dropdown added to the feat's Details tab (`renderItemSheet5e`). Settings `greatWeaponFightingEnabled`, `thrownWeaponFightingEnabled`, `elementalAdeptEnabled`, `healerEnabled`. Keys `Settings.<Name>`, `DamageDice.*`. See section 7za. | Roadmap entry 16. The PHB items for the three feats are description only, and Healer's item rerolls 1s for Battle Medic but not for healing spells. |
| 0.9.14 | Strike dice and Potent Spellcasting. New `modifiers/strike-dice.js`: one `DEFINITIONS` table (Divine Strike, Primal Strike, Dreadful Strikes, Dread Ambusher) and `make()`, which builds a roll modifier for each (`rollType: "damage"`, after Colossus Slayer, `oncePerRoll`, 2024 only). The button shows under a hit that isn't a known miss while the actor has the feature item (`featureItem()`), a scale value (`scaleDice()`) and the once-per-turn check is open. The click picks a damage type (`pickType()`, last pick first, saved as actor flag `<id>Type`) when there are several, rolls `@scale...` with `rollExtraDamage()`, saves it with `addRollToMessage()`, then spends and marks the turn. Dreadful Strikes keeps a list of target uuids per turn in the actor flag `dreadfulStrikesTurn`. Dread Ambusher spends a use through `useHolder()` and `spendUse()`. New `modifiers/potent-spellcasting.js`: `potentReasons(activity)` returns a `who: "potent"` reason with `part: "@abilities.wis.mod"` for a level 0 spell whose `system.classIdentifier` is cleric or druid, while the actor has that class's Potent Spellcasting item. `advantage.js`: `onPreDamage()` adds it to the AC5E reasons, `chipText()` and `chipTooltip()` draw it. `damage-bonus.js`: `currentTurnKey()` exported. Settings `divineStrikeEnabled`, `primalStrikeEnabled`, `dreadfulStrikesEnabled`, `dreadAmbusherEnabled`, `potentSpellcastingEnabled`. Keys `Settings.<Name>`, `StrikeDice.*`, `Advantage.Potent`, `Advantage.PotentWhy`. See section 7z. | Roadmap entry 15. Each PHB strike is a separate damage activity with once per turn and the hit check manual, and the Potent Spellcasting items leave the Wisdom modifier to the player. |
| 0.9.13 | Eldritch Smite and Repelling Blast. New `modifiers/eldritch-smite.js`: the roll modifier `eldritchSmite` (`rollType: "damage"`, after Divine Smite, `oncePerRoll`, 2024 only) under a pact weapon hit that isn't a known miss, while the warlock has the feature, a Pact Magic slot and the turn flag `eldritchSmiteTurn` unused. `isPactWeapon()`: the weapon carries Pact of the Blade's enchantment, or no weapon does and this is a melee weapon. The click rolls `(1 + pact level)d8` force with `rollExtraDamage()`, saves it with `addRollToMessage()`, then spends the slot and marks the turn. Prone goes through the GM query `eldritchSmiteProne` (owner, saved target, Huge or smaller, `toggleStatusEffect("prone")`), recorded as `proneResult` on the entry. New `modifiers/repelling-blast.js`: the roll modifier `repellingBlast` (`rollType: "d20"`, after Vex) under a hit with the cantrip carrying Repelling Blast's enchantment, or Eldritch Blast when no cantrip does. Shown like Push (`showFor()`, `activeUse()`). The click asks 5 or 10 ft, and the GM query `repellingBlast` checks the request, moves the token with `pushToken()` and saves the used entry itself (`pushed`, `refundable`); `repellingUndo` moves it back. `items.js`: `enchantedBy(item, identifier)`. `weapon-masteries.js`: `showFor()`, `attackTargets()` and `activeUse()` exported. Settings `eldritchSmiteEnabled`, `repellingBlastEnabled`. Keys `Settings.EldritchSmiteEnabled`, `Settings.RepellingBlastEnabled`, `EldritchSmite.*`, `Repelling.*`. Eldritch Smite asks nothing: Prone is applied at once and gets its own marker with the Prone icon, which undoes it (`eldritchSmiteUndo`). `addRollToMessage()` skips Dice So Nice on RSR quick-roll children and throws only the new roll, since RSR re-threw the weapon's dice for every added roll. `pushToken()` now scales a square-grid direction by its longer axis, so a diagonal push covers the full number of squares (fixes Push and Forceful Blow too). See section 7y. | Roadmap entry 14. The PHB Eldritch Smite rolls its damage as a card of its own with Prone and once per turn manual, and Repelling Blast only renames the cantrip. |
| 0.9.12 | Stunning Strike. New `modifiers/stunning-strike.js`: the roll modifier `stunningStrike` (`rollType: "damage"`, after Brutal Strike, `oncePerRoll`, 2024 only) under a damage roll made with a Monk weapon (`isMonkWeapon()`: Unarmed Strike, `simpleM`, or `martialM` with `lgt`) that isn't a known miss, while the monk has the feature, a Focus Point (`findLinkedItem()` through the activity's consumption target, fallback `monks-focus`) and the turn flag `stunningStrikeTurn` unused. The click saves a used entry, spends the Focus Point with `changeSpent()`, marks the turn, then either asks the GM (query `stunningStrikeSave`, setting `stunningStrikeAutoSaves`) or posts the PHB save card with `consume: false` and the flag `stunningFrom`. `initStunningStrike()` watches `createChatMessage` on the active GM for saves whose `getOriginatingMessage()` is such a card. Both paths call `applyOutcome()`: Stunned on a failure, the PHB "Slowed" copy with our `mark` flag on a success, each with `untilYourNextTurn(monk, "turnStart")`, and write `result` into the used entry. `marks.js`: row `stunningStrike` (`flagOnly`, `once`, `keep`), `markOf()` skips `flagOnly` rows when matching by activity or identifier, `STUNNING_RULES`. `advantage.js`: tooltip `MarkStunning`. Settings `stunningStrikeEnabled`, `stunningStrikeAutoSaves`, one `conditionRules` choice (flag `stunningRulesAdded`). Keys `Settings.StunningStrikeEnabled`, `.StunningStrikeAutoSaves`, `Settings.ConditionRules.StunningStrike`, `Advantage.Why.MarkStunning`, `Stunning.*`. See section 7x. | Roadmap entry 13. The PHB activity applies both of its effects on a failed save only, so a success gets neither the half Speed nor the Advantage, and nothing offers the feature after a hit. |
| 0.9.11 | Brutal Strike and Improved Brutal Strike. New `modifiers/brutal-strike.js`: `brutalReasons()` (added in `reasonsForAttack()` after Reckless) gives a barbarian's Strength attack an off `who: "brutal"` tag with `forgo: true` while Reckless is on or being asked about, on their own turn, once per turn (actor flag `brutalStrikeTurn`); `asksBrutal()` opens the dialog like `asksReckless()` (client setting `recklessAsk`); `linkBrutal()` (from `toggleReason()`) turns the Reckless ask tag on with it and drops it when Reckless is clicked off; `brutalForgone()` reads the attack roll; the roll modifier `brutalStrike` (`rollType: "damage"`, after Cunning Strike) rolls the class scale dice into the hit's damage and opens a picker of one effect, two at Barbarian 17. GM queries `brutalStrike` (reads the effects from the saved used entry, checks the target is saved on the roll, pushes 15 ft with `pushToken()`, places Hamstrung or a mark with `untilYourNextTurn()`) and `brutalUndo`. `weapon-masteries.js`: the Push move is now the exported `pushToken(attacker, target, spaces)`. `marks.js`: rows `staggeringBlow` (`savesOnly`) and `sunderingBlow` (`bonus: "5"`, `others`), matched by the Improved item's activity id or our `mark` flag (`markOf()` checks those first), `addMarkReasons()` takes kind `"save"`, `BRUTAL_RULES`. `advantage.js`: `applyReasons()` drops every Advantage while a `forgo` reason is on, save reasons get marks, `onRollSave()` on `dnd5e.rollSavingThrow` uses them up, tags for `brutal` and bonus marks (`chipKind()` puts `part` before the mark "ward" style). Setting `brutalStrikeEnabled`, two `conditionRules` choices (flag `brutalRulesAdded`). Keys `Settings.BrutalStrikeEnabled`, `Settings.ConditionRules.StaggeringBlow`, `.SunderingBlow`, `Advantage.Brutal`, `.BrutalUsed`, `.BrutalWhy`, `.MarkBonusWhy`, `Brutal.*`. See section 7w. | Roadmap entry 12. The PHB item rolls the damage as its own card and has Hamstrung, but Forceful Blow, the Advantage given up and the Improved options are manual. |
| 0.9.10 | Reckless Attack, Steady Aim and Studied Attacks. New `modifiers/reckless-attack.js`: `recklessReasons()` (added in `reasonsForAttack()`), `asksReckless()` (sets `dialog.configure = true` in `onPreRoll()`, RSR quick rolls included), `onRecklessRoll()` and `placeReckless()` (from `onRollAttack()`, actor flag `recklessTurn`), and the roll modifier `recklessLate` behind `lateAdvantage`. New `modifiers/aimed-attacks.js`: Steady Aim's effect on `dnd5e.postUseActivity` (Speed 0 through `movement.multiplier`, ends at the rogue's `turnEnd`), `onStudiedRoll()` places a target mark after a miss; when the player can't see hit or miss (`resultsHidden()`) the roll modifier `studiedAttacks` puts a button under every attack against one creature instead (setting `studiedAutomatic` marks misses anyway). `marks.js`: rows `reckless`, `steadyAim` (`keep`) and `studiedAttacks` (`vsTarget`), `aimedAt()`, `spendMark()`, flag `markSpent`, `AIMED_RULES`. `advantage.js`: `who: "reckless"` tags, tooltips `MarkStudied`, `MarkReckless`, `MarkSteady`. Client setting `recklessAsk`, world setting `studiedAutomatic`, three `conditionRules` choices (flag `aimedRulesAdded`). Keys `Settings.StudiedAutomatic`, `Aimed.Studied.*`, `Settings.ConditionRules.Reckless`, `.SteadyAim`, `.StudiedAttacks`, `Settings.RecklessAsk`, `Advantage.RecklessAsk`, `.RecklessWhy`, `Reckless.*`, `Aimed.*`. See section 7v. | Roadmap entry 11. The PHB Reckless effect is attached to nothing, Steady Aim only posts a card, and Studied Attacks is description only. |
| 0.9.9 | Firearm reload icon. New `modifiers/firearm-reload.js` (modifier `firearmReload`, `rollType: "d20"`, `oncePerRoll`, both rules, plus `firearmReloadCard` with `rollType: "usage"` for uses with no attack roll such as Spread Fire), registered in `main.js` after Heat Metal. `shotsOf()` reads loaded and total shots from item uses (weapons with `rel` or `fir`) or, while `sgeh-monkeydm` is active, from Steinhardt's flags `barrelCount` and `emptyBarrels` (weapons with `brl` or `art`). The icon shows only under the weapon's newest attack (`latestAttackWith()`, last 50 messages) while shots are spent. A click runs the weapon's Reload activity found by `reloadActivities()` (a negative `itemUses` cost on the item itself), Shift for the bonus action one, or refills `system.uses.spent` and posts a chat line when there is none. Barrel weapons call Steinhardt's own `sgehReload` card action. `initFirearmReload()` redraws the affected cards on `updateItem` and `createChatMessage`. Setting `firearmReloadEnabled` (on), and `reloadWithoutAmmo` (off: our icon refills Steinhardt barrels without bullets). Keys `Settings.FirearmReloadEnabled`, `Settings.ReloadWithoutAmmo`, `FirearmReload.*`. See section 7u. | The owner asked for Reload from Steinhardt's Guide and an icon under the attack. dnd5e's Reload and Firearm properties are labels only, and nothing puts a reload control under the attack that emptied the gun. Folded into 0.9.9 by the owner's choice. |
| 0.9.9 | Protection, Warding Flare and Shadowy Dodge. `marks.js`: three new `MARKS` rows (`protection` with `guard` and `onceLegacy`, `wardingFlare` on the bearer's own attacks and `once`, `shadowyDodge` `once`), `usedUpBy()` (replaces the `once` checks in `useUpMarks()` and `markUsed`), `holdsShield()`, `guardHolds()`, `sourceItem()`, `usedBy()`. `addMarkReasons()` gives self marks `by` and an `effect` to use up, and Protection reasons a `guard` name. New `modifiers/declared-reactions.js`: `onUseActivity()` on `dnd5e.postUseActivity` places the mark (on the one target, or the user for Shadowy Dodge) with `untilYourNextTurn()` timing, or asks the GM through the new query `declaredMark`, which checks the use card and claims it (flag `declaredMark`). `declaredOffers()` adds off `who: "offer"` reasons to the GM's attack dialog, and `spendOffers()` (called from `onRollAttack()`) spends a use or places Protection when the GM turned one on. A `dnd5e.preUseActivity` hook (`checkUse()`) turns off Flare's template placement (`create.measuredTemplate`) and cancels the use, before anything is spent, without one target, out of range (5 ft Protection, 30 ft Warding Flare) or, for Protection, without a shield. The reaction `lateDeclared` (setting `lateAdvantage`, off by default) adds Disadvantage after the roll through the new `rollModeIntoD20()` in `rolls.js`. `advantage.js`: `reasonsForAttack()` adds the offers, `onPostBuildAttack()` keeps both off and on clicks, `sameReason()` compares `by`, tags for `offer`, tooltips `MarkGuard` and `MarkBy`. Three new `conditionRules` choices (`DECLARED_RULES`), ticked once by `migrateSettings()` (flag `declaredRulesAdded`). Keys `Settings.ConditionRules.Protection`, `.WardingFlare`, `.ShadowyDodge`, `Settings.LateAdvantage`, `Declared.*`, `Advantage.Offer`, `.OfferUsed`, `.OfferWhy.*`, `Advantage.Why.MarkGuard`, `.MarkBy`. See section 7t. | Roadmap entry 10. The PHB Protection effect is a tracker, Warding Flare only spends its use, and Shadowy Dodge only posts a card. None of them gives the attack Disadvantage. |
| 0.9.8 | Marks that spells leave. New `roll-mods/marks.js`: a `MARKS` table (Faerie Fire, Guiding Bolt, Shining Smite, Blur, Protection from Evil and Good, Heat Metal), `markOf()` (the table row for an effect, matched by its source item's identifier, or by the PHB item id in its source uuids), `addMarkReasons()` (called at the end of `attackReasons()` and `checkReasons()` in `advantage.js`; adds `who: "mark"` reasons and drops Invisible reasons Faerie Fire cancels), `onPreCreateEffect()` (a new Outlined effect gets an Invisible immunity change, so the token shows), `useUpMarks()` and the GM query `markUsed` for Guiding Bolt. `onRollAttack()` sends mark effects to `useUpMarks()`. `chipText()`, `markTooltip()` and `chipKind()` draw the tags. Six new `conditionRules` choices (`MARK_RULES`), ticked once in older worlds by `migrateSettings()` (flag `markRulesAdded`). Keys `Settings.ConditionRules.FaerieFire`, `.GuidingBolt`, `.ShiningSmite`, `.Blur`, `.ProtectionEvilGood`, `.HeatMetal`, `Advantage.Why.MarkTarget`, `.MarkSelf`, `.MarkType`, `Advantage.MarkNoInvisible`, `.MarkOnce`, `.MarkOutlinedWhy`. `onPostUseActivity()` places an enabled, concentration-linked copy of Blur's effect on the caster when the spell is cast. New `roll-mods/modifiers/heat-metal.js` (modifier `heatMetalSave`, `rollType: "damage"`, `oncePerRoll`, gated by the Heat Metal tick): a button under Heat Metal's damage that posts the spell's "On Damage Save" card for the same targets, or with the new setting `heatMetalAutoSaves` (off by default) has the GM's browser roll the saves through the query `heatMetalSave` and place Heated Metal on a failure. Setting `heatMetalOnDamage` (off by default) starts the save when the damage is rolled, with no click, through `initHeatMetal()` on `createChatMessage`. After a failed automatic save a whispered note has an "It dropped the object" button that removes Heated Metal again (`noteDrop()`, `onDropClick()`). Heated Metal is removed when the caster's concentration ends (flag `heatMetalFrom`, hooks `preCreateActiveEffect` and `deleteActiveEffect`). `main.js` calls `initHeatMetal()` during `init`. Keys `Settings.HeatMetalAutoSaves`, `Settings.HeatMetalOnDamage`, `HeatMetal.Use`, `.Posted`, `.Rolled`, `.Used`, `.UsedAuto`, `.NoTarget`, `.Failed`, `.DropButton`, `.Dropped`, `.DropGone`. See section 7s. | Roadmap entry 9. The PHB items place these effects, but each is an empty tracker, so none of the Advantage or Disadvantage they describe happens. |
| 0.9.7 | Sharpshooter and Pack Tactics in the advantage engine (`advantage.js`). New `hasFeature()`, `sharpshooterApplies()` and `packAlly()`. `distanceReasons()` skips the long range Disadvantage when Sharpshooter applies and adds a `who: "pack"` Advantage reason for Pack Tactics, and for Sharpshooter in the 2024 rules the nearby foe Disadvantage is skipped too. Where a reason is skipped a grey `who: "feat"` tag says so. Two new `conditionRules` choices, `sharpshooter` and `packTactics` (`FEAT_RULES`), ticked once in older worlds by `migrateSettings()` (flag `featRulesAdded`). Keys `Settings.ConditionRules.Sharpshooter`, `.PackTactics`, `Advantage.PackTactics`, `Advantage.Why.PackTactics`, `Advantage.Sharpshooter`, `Advantage.SharpshooterLongWhy`, `Advantage.SharpshooterFoeWhy`. See section 7r. | Our own 0.7.0 distance rules drew a Disadvantage tag that Sharpshooter removes, and dnd5e's Pack Tactics is description only. |
| 0.9.6 | Shield, a reaction by the creature being attacked: new `modifiers/shield.js`, registered in `main.js`. `reactions.js` gets `targetActor()`, `targetIndexesOf()` and `reactorsAmongTargets()` (this user's creatures among an attack's saved targets, the counterpart of `reactorsNear()`; option `allForGM` offers the GM player characters too, which Shield uses; the effect Shield applies gets `untilYourNextTurn()` timing so it ends at the start of the caster's next turn), the GM-side `changeTargetAC()` (raises saved target ACs on a posted attack and the roll's `options.target` with one target, records `acChanges` and `rollTargetBefore`), and an optional `refusedText(source)` field on a reaction. Setting `shieldEnabled`, keys `Shield.*`, `Settings.ShieldEnabled`. See section 7q. | Roadmap entry 7, planned as 0.9.4 before 0.9.4 and 0.9.5 went to Aura of Courage. dnd5e's PHB Shield has the +5 AC effect, but the attack that triggered it still shows a hit, since dnd5e saved the target's AC when the attack was rolled. |
| 0.9.5 | "Apply anyway" button on the immunity chat line (`aura-marker.js`). The line's flags (`frightenedRefused`: target uuid, `refused` or `stripped`, the line's text, the effect data as asked for) let `onApplyAnyway()` create the refused effect past the check (option `crowleys-qol.allowFrightened`) or put Frightened back on a stripped one. Either way the effect also gets a change subtracting Frightened from `system.traits.ci.value` at priority 100 and the flag `frightenedAnyway`. `onRenderRefusal()` hides the button from users who don't own the creature and after it's used. `frightenedReasons()` in `advantage.js` skips the Courage tag while a `frightenedAnyway` effect is on. Keys `AuraMarker.ApplyAnyway*`, `AppliedAnyway`. See section 7p. | The owner asked for a way past the refusal, for an ability that overrides the immunity or a mistake. |
| 0.9.4 | Aura of Courage's immunity is enforced and shown. `aura-marker.js`: a `preCreateActiveEffect` hook (`onPreCreateEffect()`) refuses a new effect with the Frightened status on an actor carrying our Courage marker, or strips Frightened from an effect that does more, and `announceImmune()` posts a chat line. `advantage.js`: `onPreRoll()` now takes the message config, and `courageImmuneReasons()` adds an "Immune to Frightened" tag (`who: "immune"`, "ward" style, mode 0) to a save whose activity applies Frightened (`frightensOnFail()`). Keys `AuraMarker.Refused`, `Stripped`, `RefusedNote`, `Advantage.CourageImmune`, `CourageImmuneWhy`. See section 7p. | The owner's test: Syrena's Fear landed on Test Actor while Test Actor's sheet listed Frightened immunity, and no card said so. dnd5e's effects tray creates the effect without checking `traits.ci`; the immunity only suppresses the status afterwards (`prepareResistImmune()`), so the Fear effect still sat on the sheet and token. |
| 0.9.3 | Distances are measured from each token's saved position (`token._source`): new `savedPosition()` in `distance.js`, `tokenCenter()` and `gapBetween()` use it, and `getOccupiedGridSpaceOffsets()` is given `_source` as its data. | The owner's recording showed the aura markers not following a dragged paladin. Foundry v14 copies a token's animated position into the TokenDocument on every frame of a move (`Token#animateFrame` in `client/canvas/placeables/token.mjs` merges the animation data into `this.document`), so `token.x` is somewhere along the slide. The marker refresh runs 150 ms after the update, mid-slide, and measured from there. Tested live: an animated paladin move left Test Actor's markers wrong until an unrelated move triggered another refresh, while an unanimated move worked. The same fix covers every distance rule rolled while a token is still sliding. |
| 0.9.2 | Aura of Courage gets its own token effect, "In Aura of Courage (paladin)", which adds Frightened to `system.traits.ci.value`, so the creature is immune and the sheet shows it. Markers now have a kind (`flags.crowleys-qol.auraKind`, `protection` or `courage`); `auraFor()` returns both, `syncMarker()` keeps one of each. The Protection marker no longer mentions Courage. `frightenedReasons()` still shows the Courage tag when the immunity has silenced a Frightened effect. Setting `auraMarker` renamed in the menu to "Paladin Aura Effects on Tokens" and no longer needs `auraOfProtection`. Keys `AuraMarker.ProtectionName/Description`, `AuraMarker.CourageName/Description` replace `Name`, `Description`, `Courage`. See section 7p. | The owner asked for every aura that applies something to show, Courage included, and for its immunity to land on the sheet. The feature text is "Immunity to the Frightened condition", which dnd5e models as a condition immunity. |
| 0.9.1 | Aura marker: every creature inside a paladin's Aura of Protection gets a token effect icon "In Aura of Protection (paladin) +X", placed and removed by the active GM's browser. New `aura-marker.js` (`auraFor()`, `wantedMarkers()`, `markerData()`, scheduling and hooks), `aurasAroundToken()` split out of `aurasAround()` in `advantage.js`, `AURA`, `COURAGE` and `auraBonus()` exported. Setting `auraMarker`, keys `AuraMarker.*` and `Settings.AuraMarker`. See section 7p. | The owner asked for an icon so players can see they are in the aura. The bonus was only visible on a save's tag after rolling. |
| 0.9.0 | Reactions on someone else's roll: new `reactions.js` (registry, shared checks, GM queries `reaction` and `reactionUndo`) and Cutting Words (`modifiers/cutting-words.js`), the first reaction. `engine.js` draws reaction buttons in the same row and sends their clicks and undos to `reactions.js`. `socket.js`: a handler that returns `false` now makes `askGM()` return false. `rolls.js`: `subtractFromRoll()` and `restoreRoll()`. `gapIn()` and `withinFeet()` moved from `advantage.js` to `distance.js`. Setting `cuttingWordsEnabled`, keys `CuttingWords.*`, `Reactions.*`, `Settings.CuttingWordsEnabled`. See section 7o. | Cutting Words is a bard's player acting on the GM's roll, which the engine couldn't do: it only drew buttons for the roller's owner, and players can't edit GM messages. Shield, Silvery Barbs and Protection need the same thing, so it is built once. dnd5e's item only rolls the die. Gambit's Premades and CPR need Midi QoL. |
| 0.8.5 | Aura of Courage: a Frightened creature inside an ally paladin's aura (feature `aura-of-courage`) loses the Frightened disadvantage on attacks and checks, and gets a tag naming the paladin. New `aurasAround()` (Aura of Protection now uses it too), `frightenedReasons()`, setting `auraOfCourage`, keys `Advantage.Courage*`, a "ward" tag style. See section 7n. | dnd5e's item only carries a note and an effect that nothing applies. |
| 0.8.4 | `fighterLevel()` in `indomitable.js` reads `actor.classes.fighter.system.levels` instead of `.levels`. | In dnd5e 6 a class item keeps its level in `system.levels`. Item5e has no `levels` getter (only Advancement classes do, `get levels()` in `dnd5e.mjs`), so the old read gave undefined and Indomitable added +0. `aura` code in `advantage.js` already used `system.levels`. No other class-item `.levels` reads exist in the scripts. |
| 0.8.3 | Aura of Protection: a paladin's Charisma modifier (at least +1) is added to the saves of same-disposition creatures within 10 ft (30 ft from Paladin level 18), as a bonus part with a tag in the roll dialog and on the card. New `auraReasons()`, `withinFeet()` and helpers in `advantage.js`, setting `auraOfProtection`, keys `Settings.AuraOfProtection` and `Advantage.Aura*`. See section 7m. | dnd5e's PHB item only gives the paladin their own bonus. Its own Foundry note tells allies to add the paladin's modifier by hand. |
| 0.8.2 | The Chromatic Orb leap button's tooltip reads "(leaps left: {left})" instead of "({left} leaps left)" (`lang/en.json`, `CROWLEYS_QOL.ChromaticOrb.Leap`). The count no longer depends on singular or plural wording. | With one leap left the old text read "1 leaps left". Putting the number after a label avoids a second key chosen by count, and nothing else in the sentence changes. |
| unreleased (after 0.5.0) | `targetUuids()` in `cunning-strike.js` reads `target.token` from `message.system.targets` and resolves it with `tokenDocument()`. | dnd5e 6 saves targets as `{ token, actor, name, ac }` descriptors with no `uuid` field, so the fallback to the damage message's saved targets always returned nothing. `attackTargets()` in `weapon-masteries.js` already did it this way. |

## 8d. Every button has an undo (1.4.0)

Built on 2026-11-30. Ships with the next release (`module.json` stays 1.3.0). Not checked in Foundry yet.

### Why

A misclick couldn't be taken back. The owner's example: a player presses Sneak Attack when they meant Cunning Strike, and the dice, the once-per-turn flag and anything spent stay. About 22 features had an undo of their own. Sneak Attack, the smites, Cunning Strike, the maneuvers, Metamagic, the strike dice and Hunter's Mark had none.

### The settings

All four are world settings in the Chat Cards tab.

- `undoEveryButton` (on): the feature itself.
- `undoAfterFollowUps` (off): undo still works after something followed the click. Off, it is refused (owner's choice).
- `undoAnyOrder` (off): a click that only added its own roll can be undone after newer clicks. Off, the newest click on a card goes first (owner's choice).
- `undoGMOnly` (off): players can't undo, the older per-feature undos included (owner's request). The GM can.

### One general undo, not one per feature

Writing an undo for every button would have meant about 80 hand-written give-backs. Instead the click is recorded. `onButtonClick()` in `engine.js` calls `startClick()` in `undo.js` before `use()` and `finishClick()` after it.

`recorder.js` listens to `preUpdateActor`, `preUpdateItem`, `preUpdateActiveEffect`, `preUpdateCombatant` and `preUpdateToken` (x, y and elevation only), to `preDeleteActiveEffect` and `preDeleteItem`, and to `createActiveEffect`, `createChatMessage` and `createItem` made by this user. A pre-update hook fires only on the browser that makes the change, and still sees the old value in `doc._source`. So each changed field is kept as `{ uuid, path, had, before, after }`. Spell slots, item and activity uses, Hit Dice, Heroic Inspiration, our once-per-turn actor flags, a raised initiative, a deleted Bardic Inspiration effect and a posted save card are all caught the same way, whatever the feature.

The recording is scoped to the click (`tieFor()`): the roller, the creatures the card names or the user targets, their tokens and anything inside those actors, and cards whose speaker is one of them or that come from the clicked card. Another click or a background change on the same browser touches other documents and stays out. Two recordings can run at once (the smoke test checks this).

`finishClick()` writes the result onto the first used entry the click added, as `entry.undo`. It keeps the card's rolls before the click, a fingerprint of the rolls before and after, our own card flags (such as `grazeDone`) and the saved targets (a raised AC), plus the recorded changes. Other entries from the same click get `undoWith`. A click that wrote no entry but changed something gets an entry of its own, so it has a marker to undo from.

### The GM's part

Many buttons ask the GM's browser to do part of the work. While a click is recorded, `askGM()` adds `_undoRecord` to the request. The query wrapper in `socket.js` then runs the handler through `recordForPlayer()` in `undo.js`, scoped to the message and every uuid in the request. What it changed is kept on the GM's own User document (`flags.crowleys-qol.undoRecords`, pruned after two days). A player can edit their own card, so it can't hold what the GM will later put back. The answer is `{ done: true, record }`. `askGM()` still returns true, and the record id lands in the click's recording. When the handler wrote the used entry itself (a reaction, Heroic Inspiration on a roll the GM made), the GM's browser writes `entry.undo` too.

### Undoing

The marker becomes a button with `data-action="undo"`. `undoEntry()`:

1. checks `mayUndo()`: any GM; otherwise nobody while `undoGMOnly` is on; for a reaction, the reacting creature's owner; otherwise the roller's owner who could edit the card or who made the click;
2. refuses when something followed, unless `undoAfterFollowUps` is on;
3. refuses when the card changed since, unless the click only added rolls and `undoAnyOrder` is on;
4. runs the feature's own undo first when it has one (owner's choice), so Push still moves the token back and Shield still returns its slot;
5. reverts the recorded changes with `revertRecord()`, then the GM's part through the GM query;
6. puts the card back last with `restoreUndone()` in `rolls.js` and renames the entries to `id: "undone"` (`undoneId` keeps the old id), in one update.

The card goes last because every browser redraws it when it changes. Done the other way round (as built at first), Sneak Attack's once-per-turn flag was still set when the card redrew, so neither Sneak Attack nor Cunning Strike came back until something else redrew the card (Foundry run, 2026-12-01).

A field is put back only while it still holds what the click left, so a feature's own undo and the general one never give the same thing back twice. A deleted effect or item is created again with `keepId`, a created card or effect is deleted, and a token goes back as a `displace` jump. Key deletions use `ForcedDeletion`, since v14 deprecates `-=` keys. Whatever this browser can't change, and every GM record, goes to the GM query `undoEntry`.

The renamed id matters. The module has some 60 places that ask "was X used on this card?" with `entry.id === X`. An undone entry matches none of them, so `oncePerRoll` buttons, Sneak Attack's one-per-roll check and Cunning Strike's need for Sneak Attack all act as if the click never happened. An undone entry draws no marker.

### What counts as followed

`followedSince()` looks for any of these after the click:

- damage applied from the card, or from a card the click posted. dnd5e's damage tray passes the card to `dnd5e.applyDamage`. RSR's apply buttons don't, so a capture-phase click listener catches them. Either way the card gets `flags.crowleys-qol.appliedAt`, written through the GM query `undoApplied` when the applier can't edit the card. That query needs the sender to own a creature that took the damage;
- a roll made from the card or from a card the click posted, such as a save;
- for a button on an attack, damage rolled from the same activity card.

With `undoAfterFollowUps` on, the undo goes ahead and the GMs get a whisper saying saves and damage were left alone. A card the click posted that already has a roll made from it is kept (`keepFollowedCards()`): RSR deletes a card's rolls along with the card, so deleting the Trip card took the rolled save with it in the Foundry run.

### Trust

Entry data sits on a card its author can edit. So whoever reverts the entry's changes, the GM's browser included, only touches a document the card's author could change themselves (`trustedFor()`). A forged entry gains nothing the author couldn't already do. GM records are trusted, and only spent by a GM or the user they were made for, and only for their own card.

### Uses with no click

The automatic settings (`autoUseOnDamage()`, `damageFeatsAutoCritical`, Armor of Agathys, Fire Shield and Death Armor, Repulsion Shield) call `use()` or the GM side directly. They go through `recordedUse()`, so they get an undo too.

### Limits

- A deleted Region (the remove-area button) isn't brought back.
- Changes to chat messages other than the clicked card and the cards the click posted aren't recorded.
- When a GM presses a button on a player's card, the generic undo leaves changes to creatures that player can't edit.
- Damage applied some other way (a macro, the sheet) doesn't count as following.
- The card comparison relies on `Roll#toJSON()` giving the same data on every browser.
- An entry another browser adds to the same card while a picker is open is counted as this click's, since the click finds its entries by index.
- Buttons that wrote no entry before (Next Ray, Flurry of Blows' strikes) now get one with an undo, which deletes the roll they posted. None of them is once per roll, so the button stays.
- A player's reaction on the GM's card (Shield): the player's browser can't write onto that card, so what its own side made, such as the Shield cast card, isn't recorded. Shield's own undo gives the slot and effect back; the cast card stays.

## 8c. Large button panel (1.4.0)

Built on 2026-11-29. Ships with the next release (`module.json` stays 1.3.0). Not checked in Foundry yet.

### Why

Some players find the 28 px round icons under a roll too small to read or hit. The owner liked how Weapon Mastery Manager draws a panel at the bottom of the card, with wide buttons that have a title and a line of text. That module was used as a layout reference only. None of its code was copied.

### The setting

`rollButtonPanel`, world, off, in a new Chat Cards tab. The owner chose a world setting over a per-player one, so the GM picks the layout for the whole table. Its `onChange` empties the settings cache and calls `redrawCards()` in `engine.js`, which runs `ui.chat.updateMessage()` for every card on screen.

### How it draws

The engine builds the same lists in both layouts: tags from `registerRowExtra()`, used markers, the user's buttons from `findButtons()` and reaction buttons from `reactionSources()`. Permissions, `oncePerRoll`, `viaGM`, the autoFail gate and reactions therefore behave the same. Only the placement step differs.

With the panel on, `decorateRoll()` finds the `.chat-message` around the roll and puts its markers and buttons in a section of one panel at the end of that card's `.message-content` (`placeInPanel()`). Tags describe the roll, so they stay in the small row after it. The usage card's own buttons (`decorateCard()`) get a section too. A roll shown as a `.card-summary` row lands in the outer card's panel, since the summary sits inside it. With no `.chat-message` around the roll the icon row is drawn as before.

Each section carries `data-roll-message-id` and `data-roll-type`, like the icon row. `sectionsOf()` finds rows and sections for a roll, so the RSR replace logic from 0.5.0 covers both: a dnd5e draw followed by RSR's `.rsr-multiroll` leaves one section. A panel left with no section is removed. RSR adds its sections after render, so each draw moves the panel back to the end of the card. CSS `order` keeps the d20 section first, then damage, then the card's own buttons.

The divider names the roll from its message: Attack roll, Saving throw, Ability check, Damage or Healing. A usage section is named after its item.

### The wide buttons

They keep `crowleys-qol-mod-button` and `crowleys-qol-mod-refund` and the same `data-` attributes, so the click path is unchanged: the capture listener on `window`, `DRAWN`, `clickAction()` and the position fallback. `autoUseOnDamage()`, `instant-areas.js` and `firearm-reload.js` find buttons by those classes and still work. `widen()` adds the icon, the bold title and the second line.

The title is the source's name. A reaction's title adds the reacting creature (`RollMods.Panel.ReactionTitle`). The second line comes from the hover text (`panelSubtitle()`, owner's choice): its lead-in such as "Use Sneak Attack:" or "Cutting Words (Mira):" is cut, matching the name first since some names hold a colon, and the line is clamped to two lines in CSS. The hover still shows the whole text. The text is set with `textContent` from the tooltip's plain text, so no HTML from a label reaches the button.

Used markers become faded wide rows with "Used: +4". An undo is a dashed wide button whose second line is the trimmed undo hover text. A reminder (Nick, Graze at +0) is a dotted row with nothing to click. The uses badge sits at the right end.

### Limits

- A module that adds to the card after our draw puts its content below the panel.
- The rows use a light gold tint and inherit the card's text colour, so they follow Foundry's light and dark themes. dnd5e's parchment colour stays light in the dark theme, which is why it isn't used.

## 8b. Token HUD status panel, AC and passive Perception (1.4.0)

Built on 2026-11-29. Ships with the next release (`module.json` stays 1.3.0). Not checked in Foundry yet.

### What core and dnd5e do

Foundry v14's `TokenHUD` (`client/applications/hud/token-hud.mjs`, template `templates/hud/token-hud.hbs`) draws the status palette as `<div class="palette status-effects" data-palette="effects">` full of `<img class="effect-control" data-action="effect" data-status-id>` icons. The names only show as hover tooltips (`data-tooltip-text`). A click runs the HUD's `effect` action for left and right buttons (`buttons: [0, 2]`). `ApplicationV2` finds the action through `event.target.closest("[data-action]")`.

dnd5e 6 replaces the HUD class with `TokenHUD5e`. Its `effect` handler ends concentration (`_manageConcentration`), deletes a condition (with a dialog when several effects carry it), steps Exhaustion up on a left click and down on a right click, and otherwise calls `toggleStatusEffect()` with `overlay` on a right click. Its `_onRender` gives Exhaustion its level icon as the img's inline background.

### The panel

`token-hud.js`, `drawPanel()`, on `renderTokenHUD`. That hook runs after `_onRender`, so dnd5e's level icons are already on the imgs. Each core img moves into a row that takes over `data-action="effect"` and `data-status-id` and copies the `active` and `overlay` classes. The img loses its own action. So a click anywhere on the row reaches dnd5e's own handler, and the panel writes no toggle of its own. Anything else in the palette (Perceptive's stealth icon, Side Effects' temporary effects) is kept in a wrapping row at the end.

The panel is still core's palette element, so core still opens and closes it. Every toggle redraws the HUD, which would lose the search. The text, the scroll position and whether the box had focus are kept in memory for the same token and put back on each draw. Closing the HUD (`closeTokenHUD`) forgets them. Only the list scrolls, with the header and search box fixed above it. A sticky header let rows show through behind the search box, since the HUD background is see-through (owner, 2026-11-29). The search box has no `name`. Its `change` event stops before the HUD's form, and Enter is ignored, since the HUD submits its form on change.

**Clear all** (`clearable()`, `clearAll()`) deletes, in one call, every enabled effect on the actor itself that carries a status the panel lists, unless it also carries Concentrating or Bloodied. Ending concentration ends its spell and the effects that depend on it, and dnd5e puts Bloodied back from hit points. This matches what clicking each lit row would do: dnd5e's handler deletes any effect with that status, spell effects included. Item effects are left alone. Deleting dnd5e's Exhaustion effect sets the actor's exhaustion to 0 (`_onDeleteDescendantDocuments`).

**End concentration** is an icon-only button (the Concentrating icon, its name as the tooltip, so the header stays on one line) and shows only while the actor concentrates. With one concentration it calls `actor.endConcentration(effect)`. With several it opens dnd5e's own `endConcentrationDialog()`.

The look uses core's HUD variables (`--control-bg-color`, `--control-border-color`, `--control-active-border-color`) and the same row style as core's movement palette, as the owner asked.

### Other modules

Two installed modules rebuild this palette. They were found by searching every module in `Data/modules` for `status-effects`, `effect-control` and `_getStatusEffectChoices`, then reading each hit:

- Monk's Little Details, while its world setting `alter-hud` is on.
- Nik's DnD5e Tweaks' Condition HUD: world setting `enableConditionHud`, with a personal override `clientConditionHud` ("world", "on" or "off").

`PALETTE_MODULES` lists them with those settings. While one is active with its setting on, the panel isn't drawn, and the GM gets a notice and a console line on `ready`. Perceptive and Side Effects only add icons, which go in a wrapping row under the list. Token Variants adds a click listener to each img, which moves with it. Crux, Stylish Action HUD, Token Action HUD and Feather & Frame draw their own windows or palettes. DFreds Status Effects only edits `CONFIG.statusEffects`, which the panel lists like core does. Visual Active Effects, DFreds Effects Panel and DDB Importer don't touch the palette. Status Icon Counters wasn't installed, so it isn't listed: its id and behaviour couldn't be checked.

### AC and passive Perception

`drawStats()` adds two badges to the HUD's middle column: `system.attributes.ac.value` and `system.skills.prc.passive`, each skipped when it isn't a number (a vehicle has no Perception, a group has neither). They go at the top, above the top bar when one is shown. When the top bar (`bar2`) is hit points (`getBarAttribute("bar2").attribute === "attributes.hp"`), they go to the bottom instead. Only owners see them (`actor.isOwner`, which is true for the GM), since a monster's AC is hidden information.

### Settings

`statusPanelEnabled` and `hudStatsEnabled`, world, on, in a new Token HUD tab. `statusPanelShown` and `hudStatsShown`, client, on, in Foundry's own settings list, so a player can keep core's palette or hide the badges on their own screen. Both have to be on.

### Limits

- Status names can be cut off with an ellipsis in a two-column row of 300 px.
- A module that adds icons after our hook ran puts them below the list, outside the extra row.
- `settings.js` now also empties the settings cache on `clientSettingChanged`, so a change to Nik's personal override counts at once.

## 8a. Wild Magic Surge, Arcane Ward and Initiative Swap (1.4.0)

Built on 2026-11-28. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

Each item was read in its pack (LevelDB copy, classic-level).

- **Wild Magic Surge** (PHB `wild-magic-surge`, Wild Magic Sorcery 3): text only. Once per turn, right after casting a Sorcerer spell with a spell slot, the sorcerer *may* roll a d20, and **a 20** rolls the Wild Magic Surge table (`Compendium.dnd-players-handbook.tables.RollTable.phbWildMagicSurg`, d100, 25 rows). The 2014 rule was a 1. The roadmap row said "a 1" too, which was wrong.
- **Tides of Chaos** (PHB `tides-of-chaos`): one use. After it is spent, the next Sorcerer spell cast with a slot rolls the table on its own and the use comes back. The item's "Recharge from Spell" activity only gives the use back by hand.
- **Controlled Chaos** (level 14, roll the table twice and pick) is past the levels 1 to 10 rule, so it is left out.
- **Arcane Ward** (PHB `arcane-ward`, Abjurer 3): the ward's hit points are the item's uses (max `2 × Wizard level + Int`, lost on a Long Rest). Its activities are all manual: Create Ward (one use per Long Rest, fills the uses), Damage Ward, Restore Ward HP After Casting Spell and Expend Spell Slot for Ward.
- **Projected Ward** (PHB `projected-ward`, Abjurer 6): a reaction activity that only spends the ward's uses by hand.
- **Alert** (PHB feat `alert`): a transfer effect sets `flags.dnd5e.initiativeAlert`, so dnd5e already adds the Proficiency Bonus. Nothing does the swap.
- **Wild Surge** (Tasha's Path of Wild Magic barbarian, 2014 only and no 2024 twin, so it joins by the books rule): text only, no identifier (dnd5e derives `wild-surge` from the name). Entering Rage rolls the d8 Wild Magic Eruption table (`Compendium.dnd-tashas-cauldron.tcoe-tables.RollTable.tcoeWildMagicEru`).

Chris's Premades 2.0.2 has an Arcane Ward, but it is its 2014 macro and runs on Midi QoL's damage workflow. dnd5e 6, RSR and Midi have none of these.

### Wild Magic Surge

`modifiers/wild-magic.js`. On `dnd5e.postUseActivity` on the caster's browser, `slotSpent()` reads whether dnd5e spent a slot: the activity needs one, its consumption uses one, and the use config's `consume` is `true` or has `spellSlot`. The level comes from the slot key (`spell3`, `pact`). Our `freeUse()` cards, ray buttons and turn prompt cards set `consume: false`, so they never count. A cantrip or a spell cast through another item (`cachedFor`) doesn't count either. The spell must have `system.classIdentifier` "sorcerer".

Then:

1. A spent Tides of Chaos: the table is drawn and Tides gets its use back, even when no table is found, since the cast is what brings it back. No d20 is rolled for that cast, and the card's entry says Tides did it.
2. Setting `wildMagicSurgeAutomatic` on: the d20 rolls at once, unless one was rolled this turn.
3. Otherwise the card gets flag `surge` (`{ level, turn, at }`) and the usage modifier `wildMagicSurge` draws a button on it. The rule says the sorcerer *can* roll, so the button is the default (owner's choice, 2026-11-28). The roll comes right after the cast, so the button lasts for that turn in combat (`currentTurnKey()`) and for a minute outside one.

The d20 is a plain chat roll as the sorcerer. On a 20 the table is drawn with `table.roll()` and `table.toMessage()` (public API; `draw()` can't set the speaker). A world table named "Wild Magic Surge" is used first, so a GM can swap in their own, then the PHB's. Once per turn uses the actor flag `wildMagicSurgeTurn` and `usedThisTurn()`, so outside combat there is no limit.

### Tasha's Wild Surge

`surgeOnRage()` in the same file, called by `rage-upkeep.js` when a Rage starts on the active GM's browser. `rageStarted()` now gets `fresh`: true only when no other Rage effect was on, so the item's own effect and its applied copy don't roll twice. A two second guard per actor covers a create and an update landing together. The GM's browser draws it, so it is posted public: the table needs to see what erupts. Registered for both rules, with the item as the gate.

### Arcane Ward

`modifiers/arcane-ward.js`.

**Taking damage.** `dnd5e.preApplyDamage` runs on whichever browser applies the damage (dnd5e's tray, RSR's buttons, the token HUD), which owns the actor. `amount` there is already after resistances and vulnerabilities, which is what the rule asks for. The ward takes up to its hit points, then `rewriteUpdates()` redoes dnd5e's own split of the rest into temporary hit points and hit points, keeping any temporary hit points the damage granted. So the order is ward, then temporary hit points, then hit points (CPR's homebrew option for the other order isn't copied). The absorbed amount goes on `options[MODULE_ID].wards[actor uuid]`. dnd5e passes one options object to all three damage hooks, and RSR's apply buttons pass one shared object to every target at once (all their `preApplyDamage` calls run before any `applyDamage`), so each actor's share and pending spends are kept under its own uuid. `damage-prompts.js` takes it off the damage for Undead Fortitude's DC and Relentless Rage's "killed outright", and `guardian-of-faith.js` counts only what the creature took, as its RSR path already did. Registered before `initDropPrompts()`, so Death Ward reads the hit points the ward left.

The item update can't wait inside a sync hook, so the hit points are held in memory (`reserve()`) and paid on `dnd5e.applyDamage`, once the actor update is saved. RSR applies to several targets at once, and a projected ward can cover someone else, so each hold is its own object, released once (a five second timer releases it if another hook cancelled the update).

**Only once made.** A fresh PHB item has `spent: 0`, so its uses read full before the ward exists. The ward counts only once made: Create Ward's own use is spent (it comes back on a Long Rest), or our item flag `wardCreated` when the item has no such activity.

**Making and restoring** (owner's choice: automatic). On `dnd5e.postUseActivity`, an Abjuration spell (`system.school` "abj") cast with a slot makes the ward at full and spends Create Ward, the first time after a Long Rest. Later casts restore twice the slot level. A whispered line tells the wizard's players and the GM each time, and each time the ward takes damage. `dnd5e.restCompleted` clears our flags on a Long Rest. dnd5e already empties the uses.

**The token icon** (owner's choice). An effect named "Arcane Ward (12/14)" on the wizard while the ward has hit points, so the number shows on hover. It is drawn by the browser that changed the item (`createItem`, `updateItem` and `deleteItem` with `userId === game.userId`), which owns it, so sheet edits and the PHB activities keep it right. One sync at a time per actor.

### Projected Ward

A reaction under a damage roll for a wizard whose ward has hit points, when a creature the damage is for (the damage card's saved targets, else the attack's or the cast card's) is within 30 ft and isn't the wizard. With several in range the player picks one. The GM side checks range again and puts the projection on the wizard's ward item (flag `projectedWard`: target actor, card id, time), where the warded creature's player can't forge it. The card gets an entry with an undo.

When damage is next applied to that creature, `projectionsOn()` finds the wizards on its scenes whose item names it. The ward goes first, then the creature's own ward if it has one. With the damage card known (dnd5e's tray) only a projection made on that card counts. RSR passes no card, so any open projection does. The browser applying the damage pays from the ward when it owns the wizard and can edit the damage card, else it sends GM query `projectedWardSpend` (since the Foundry run, so the GM marks a card a player can't edit), which checks the sender owns the warded creature, the item names that creature, and the amount is no more than the ward has. Paying clears the flag and marks the entry with what it took, which removes its undo. A projection runs out after ten minutes.

### Initiative Swap

`initiative-swap.js`, separate from initiative groups so it works with them off. On `renderCombatTracker` a swap icon goes on each row whose actor has `alert` and is owned by the viewer. The owner chose "until round 1 starts": before combat starts, or in round 1 while neither creature's turn has come (`early()`: its place in `combat.turns` is after `combat.turn`). Core keeps the turn index when initiative changes, and both creatures sit after the current one, so the current turn stays put.

The click picks a willing ally: same token disposition, rolled, not hidden, not defeated, not Incapacitated, not in any combatant group (a group shares one value and dnd5e would copy it across). The GM's browser does the swap through GM query `initiativeSwap`, since a player owns at most one of the two combatants. It checks all of that again, plus that the sender owns the holder, then swaps the two values and posts a line. The holder goes in the Combat's flag `initiativeSwaps`, once per combat. That flag is on the Combat because a player can edit their own combatant. 2024 only.

### Known limits

- A spent Tides of Chaos rolls the table even on a turn whose d20 was already rolled.
- Arcane Ward counts damage applied through dnd5e's `applyDamage()`. Typing a new hit point value on the sheet skips it.
- Projected Ward with RSR's buttons can't tell which card the damage came from, so it takes the next damage applied to that creature.
- Projected Ward doesn't track the wizard's Reaction, like every reaction here.
- The Initiative Swap trusts the player that the ally is willing.
- DDB Importer's *allow-arcane-ward-enhancer* runs its own Arcane Ward on the same PHB item. With both on, the ward takes the damage twice and overflow is lost (Foundry run F4). Ours takes priority (owner, 2026-11-28): `quietDdbWard()` turns DDB's setting off on the active GM's browser while our Arcane Ward is on, at `ready`, five seconds later, on `userConnected` and when either setting changes, and tells the GM to reload once. DDB reads the setting only when a page loads, so until that reload both still run.

### First things to check in Foundry

1. A Wild Magic sorcerer casts Magic Missile with a slot: the card has the d20 button, and a second slot spell the same turn has none. Turn on the automatic setting and the d20 rolls at once.
2. Spend Tides of Chaos, then cast a slot spell: the table rolls and Tides is back.
3. An Abjurer casts Shield: the ward is full and the token shows "Arcane Ward (x/x)". An orc hits for 10: the ward drops by 10 and the wizard's hit points stay. Cast Mage Armor at 2nd level: the ward regains 4.
4. The Abjurer at level 6 uses Projected Ward on a fighter's damage card, then the GM applies it with dnd5e's tray and with RSR's button.
5. An Alert rogue in a new encounter swaps with the cleric before starting combat. The icon is gone afterwards and in round 2.
6. A Wild Magic barbarian rages: the Eruption table rolls once in public.

### Tests

`tools/smoke.mjs` has 56 new checks (1663 of 1663): settings, tabs, queries and texts; `slotSpent()` for slot keys, pact slots and casts that spend none; the surge button on a Sorcerer card and not a Wizard one, the d20, a 20 drawing the table, no second roll on a card, an old card outside combat and one from another turn, the automatic setting, Tides of Chaos with and without a table; Wild Surge with no table and once per Rage; the ward before and after it is made, damage to the ward, temporary hit points after it, a ward at 0, two wards and a bystander sharing one options object as RSR sends it, `rewriteUpdates()`, restoring and the cases that don't, the token icon and its removal, the flag fallback and the Long Rest; Projected Ward's range, the wizard's own damage, a forged target, one per card, `projectedWardSpend`'s forged requests (no projection, too much, a player who doesn't own the creature), the damage going to the wizard's ward, the entry losing its undo, the undo and a player's spend; the Initiative Swap's partners, its forged requests (not the owner, a foe, no Alert), the swap, once per combat and the round 1 and round 2 timing.

## 7zzz. Movement (1.3.6)

Built on 2026-11-28. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

Each item was read in its pack (LevelDB copy, classic-level).

- **Spike Growth** (PHB `spike-growth`, concentration): one damage activity, 2d4 Piercing with no scaling, that places the 20 ft region. Nothing rolls when a creature moves.
- **Booming Blade** (Tasha's `booming-blade`): two damage activities. The first (`dnd5eactivity000`, 1d8 Thunder, cantrip scaling) places the "Booming Energy" effect, which lasts until the caster's next turn start and changes nothing. The second is the hit's own extra dice.
- **Charger** (PHB feat `charger`): a "Charge Attack" damage activity, 1d8 of any type, with a condition line and no trigger. The push isn't there.
- **Guardian of Faith** (PHB `guardian-of-faith`): a summon activity and a Dexterity save activity (20 Radiant, half on a success). The summoned Guardian actor carries a Guarded Area item with uses max 60, there for tracking the damage by hand.
- **Trampling Charge** (Monster Manual `trampling-charge`): a bonus action save activity, Strength, `target.affects.special` "Medium or smaller creatures", with a Prone effect on a failure. Nothing finds the creatures.
- **Charge** and **Pounce** (Monster Manual): utility activities that only spend. The text is a move, so there is nothing to add. The "moved 20+ feet straight toward" riders on beasts are separate "Moving Attack" activities that already have the dice and Prone, so they are left out too.

### The record of a turn's moves

Foundry v14 keeps each token's moves for the current turn in `_source._movementHistory` and wipes every token's record at each turn start. It is internal, so only `movement.js` reads it: `recordedPath(token)` (gridless records get a point every grid space) and `straightRun(token)`, with the helpers `isTeleport()` (a teleport action, or `displace`) and `isForced()` (a teleport, or the `fall` our pushes use). An undo now also calls the watchers from `registerUndoWatcher()`, after `takeBack()` has crossed out its notes.

### Spike Growth

The owner asked for one roll once the creature has decided how far it moves. So each mover gets one open note per Spike Growth and turn. Every move and undo counts again, from the record, the spaces the creature reached inside the region (`stepsInside()`). A push counts, a teleport doesn't. One space is 5 ft, diagonals included. Every creature counts, the caster too. The note's text and `steps` follow the count, and an undo that leaves no space crosses it out. Pressing rolls the damage activity once with each part's `number` times the steps, on an unsaved item clone (`timesDice()` in `turn-prompts.js`). Spaces after a press start a new note with only the new ones, since pressed notes are subtracted. The note goes to the GM, the caster's players and the mover's players. The mover's players may press it (`moverMayPress()`: timing `move`, one creature, owned, whispered to).

### Booming Blade

A creature carrying an effect whose `sourceItem()` is `booming-blade` and that moves 5 ft or more by its own choice (pushes and teleports aren't willing) gets one note. More moves add nothing while that note is open. Pressing rolls the damage activity that places the effect, then deletes the spell's effects from the creature (data `ends`). A press after the effect ran out at the caster's next turn closes the note and rolls nothing (data `effect`). An undo takes the note back like any move note.

### Charger

A damage modifier under a melee weapon hit on the knight's own turn, once per turn (flag `chargerTurn`), when `charged()` agrees: `straightRun()` found at least 10 ft of walked movement whose points all lie within half a grid space of one line, and that run brought the token 10 ft closer to the target. A picker offers 1d8 into the hit's roll (`rollExtraDamage()`, the weapon's type) or, for a target no more than one size larger, a 10 ft push. The push goes through GM query `charger`, which checks the owner, the hit, the charge and the size again on the GM's side, pushes 2 spaces with `pushToken()` and writes an undo entry. `chargerUndo` uses `pushBack()`. Foundry records moves only in a started combat, so the icon never shows outside one. 2024 only, since the 2014 Charger is a different feat.

### Guardian of Faith

A `turnPrompts` row with a new find, `guardian`: tokens whose actor has `flags.dnd5e.summon.origin` set to the spell. No concentration is needed, and only enemies count (a disposition other than the guardian's). It prompts at the start of an enemy's turn within 10 ft and, once per turn, when one moves within 10 ft. No 2014 row: the 2014 text has no turn-start save, and entering prompts are 2024 only.

The pool lives in `guardian-of-faith.js`. Damage from the spell, or from the guardian's own Guarded Area save, is counted on the guardian's Guarded Area uses (a token flag when that item is missing). dnd5e's tray passes the damage message to `dnd5e.applyDamage`, counted on the active GM's browser only (since the Foundry run; another GM's apply arrives as a drop). RSR's apply buttons pass none, so for those the active GM's `updateActor` hook matches the hit point drop to the newest Guardian damage card that saved the creature as a target, as Banishing Smite does. Each card counts once per creature (flag `guardianCounted`, written first). At 60 the GMs get a whispered note with a Dismiss button (the owner's choice). Only a GM's click on a GM-written note deletes the token.

### Trampling Charge

A `turnPrompts` row with find `trample` and no turn timing. `dnd5e.preCreateUsageMessage` stamps the use card with the turn (flag `trampleTurn`), so nothing writes to the card after RSR may have rolled on it. A move by that creature in the same turn prompts the save for each creature whose space it entered (`occupies()`: a shared square, or overlapping circles on a gridless scene), skipping any larger than the activity's "X or smaller" text. Each creature is prompted once per turn. The text is the row's `enterText`, "Trampled".

### Known limits

- Spike Growth counts spaces, so a 10 ft diagonal under the 5/10/5 rule counts as one.
- Spike Growth and Booming Blade notes only exist in a started combat, since Foundry records nothing else.
- Booming Blade can't tell a willing walk from one a spell forced. Only pushes and teleports are left out.
- Guardian of Faith counts the damage applied, temporary hit points included. A hit applied from a player's browser is missed.
- Charger can't tell whether the hit was part of the Attack action.
- Guardian of Faith's entering save and Trampling Charge are entering prompts, so they need *Turn Prompts: Entering an Area* on and 2024 rules.
- The RSR fallback credits a hit point drop to the newest Guardian damage card that targeted the creature, so an unrelated hit applied before that card's damage would count.

### First things to check in Foundry

1. A goblin walks 15 ft into Spike Growth, then 10 ft more: one note whose count goes 3, then 5. Ctrl+Z lowers it. The goblin's player presses it and the card shows 10d4.
2. A creature hit by Booming Blade walks one square: the press rolls the Thunder damage and the effect is gone. A Push mastery on it gives no note.
3. A knight walks 10 ft straight at an orc and hits: the Charger icon adds 1d8 or pushes 10 ft with an undo. A bent path shows no icon.
4. Guardian of Faith by a doorway: an enemy walking up gets a save prompt, and at 60 damage the GM gets the Dismiss button.
5. A Centaur Trooper uses Trampling Charge and runs through two goblins: one prompt names both.

### Tests

`tools/smoke.mjs` has 58 new checks (1607 of 1607): settings, batch and texts, `straightRun()` and `recordedPath()`, Charger's show and hide cases and its push and undo with forged requests (another owner, a token not targeted, a Huge target, a copied undo entry), Spike Growth's note, count, undo, push, the press by the mover's player and its refusals (a stranger, a forged note, not whispered, not a move prompt), Booming Blade (a push, one note, the press ending the effect, a press after the effect ran out), a square-grid case for Spike Growth and Trampling Charge, Guardian of Faith (range, side, entering, the tray count, no double count, the RSR drop, the guardian's own save, the 60 note, a player's and the GM's click) and Trampling Charge (no use card, the stamp, sizes, once per creature).

## 7zzy. d20 add-ons and marks (1.3.5)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

Each item was read in its pack (LevelDB copy, classic-level). None changes a roll.

- **Guided Strike** (War Domain, PHB `guided-strike`): two utility activities, Guide Yourself and Guide Another Creature (activation reaction, 30 ft). Both consume `feat:channel-divinity-cleric`. No roll.
- **Dark One's Own Luck** (Fiend Patron, PHB `dark-ones-own-luck`): uses `max(1, @abilities.cha.mod)`, one utility activity with a `1d10` roll formula that only posts its own card.
- **Psi-Bolstered Knack** (Soulknife, PHB): no item of its own. It is activity `lPsbFldwEL8ElBGY` on the Soulknife's Psionic Power (`psionic-power`, the same identifier as the Psi Warrior's item), roll formula `@scale.soulknife.die.die`, consuming one use of Psionic Power. Tasha's `psi-bolstered-knack` is the 2014 twin and is skipped.
- **Tides of Chaos** (Wild Magic, PHB `tides-of-chaos`): one use, an "Expend for Advantage" activity that spends it, and "Recharge from Spell", which gives it back. Nothing gives the Advantage.
- **Restore Balance** (Clockwork Soul, PHB `restore-balance`): uses `max(1, @abilities.cha.mod)`, a utility reaction at 60 ft. Tasha's Restore Balance is the 2014 twin and is skipped.
- **Lucky Foot** (Arcana Unleashed `lucky-foot`): one use with no recovery, a "Lucky Reroll" activity that spends it.
- **Compelled Duel** (PHB `compelled-duel`, id `phbsplCompelledD`): a Wisdom save activity whose "Compelled" effect has no changes.
- **Repulsion Shield** (Forge of the Artificer `repulsion-shield`): a shield with 4 charges (1d4 back at dawn) and a Repulse reaction that spends one and moves nothing. The Forge plan item is `repulsion-shield-plan`. Tasha's infusion is a feat with the same identifier and is the 2014 twin, so it is skipped, and the lookup takes only equipment with uses.

### Roll modifiers in `d20-add-ons.js`

- **Dark One's Own Luck** follows Tactical Mind's pattern: a button under the warlock's own check or save (not initiative or death saves, not one the user can see passed), `rollBonus("1d10")` and `addBonusToRoll()`, then a use spent. It always spends, so there is no refund. 2024 only, since the 2014 feature has a 2024 twin.
- **Psi-Bolstered Knack** goes under a failed check (`message.type === "check"`) with `system.skill` or `system.tool` set and that skill or tool at `value` 1 or more. `knackFeature()` walks every `psionic-power` item and takes the one with the Knack activity, so a Psi Warrior never gets it. The die is read from `scale.soulknife.die.die`, because `dieFromScale(actor, "die")` could match the Psi Warrior's scale too. As with Tactical Mind, the die is spent only when the check then succeeds, and on a roll with no DC it is spent with a refund. The refund finds Psionic Power on the actor again and refuses an entry that names another item.
- **Lucky Foot** goes under a check or save whose kept d20 shows 1 (`terms[0].total`). `rerollD20()` rerolls it (the advantage mode stays, like Heroic Inspiration), then the item's one use is spent. The owner chose to leave the item on the sheet with 0 uses; the GM can delete it. Both rules, since it is an item.

### Tides of Chaos

A tag, like Lucky: `tidesReasons()` adds an off `who: "tides"` Advantage reason to the holder's own attack, check and save dialogs while the feature has its use. `spendTides()` on `dnd5e.postD20TestRollConfiguration` spends it when the dialog was confirmed with the tag on. The Wild Magic Surge after a Sorcerer spell belongs to 1.4.0. Until then the sheet's "Recharge from Spell" gives the use back.

### Restore Balance

Before the roll, `restoreOffers()` (GM only) adds a grey offer tag in `onPreRoll()` for each creature with a use left, able to react and within 60 ft of the roller's token, the roller itself included. It shows when the roll has Advantage or Disadvantage from dnd5e (`config` or a roll's options) or when any reason could give one, on or off, so a tag clicked later still has the offer next to it. The reason has `mode: 0` and `even: true`. `applyReasons()` turns both Advantage and Disadvantage off while an `even` reason is on, `setAdvantageMode()` then picks the Normal button, and `chipKind()` draws it as a ward. On attacks, `onPostBuildAttack()` keeps the old Restore Balance reasons when the mode changes, like the AC5E ones. The use is spent once, in `spendOffer()` on `dnd5e.postD20TestRollConfiguration` on the GM's browser. `spendOffers()` in `declared-reactions.js` has no case for it, so attacks don't spend twice.

After the roll, behind `lateAdvantage`, the reaction `restoreBalanceLate` goes under any attack, check or save (not settled) whose d20 has Advantage or Disadvantage. The GM side calls `rollModeIntoD20()` with the opposite mode, which cancels to Normal and keeps the first d20 rolled (the owner's rule). One per roll, a use spent after the roll is saved.

### Compelled Duel

One `marks.js` row: `{ key: "compelledDuel", on: "self", mode: DISADVANTAGE, notVs: true }`, the Goading Attack shape. The effect comes from dnd5e's tray, and `usedBy()` reads `sourceItem()`, which finds the caster through `system.origin.activity` or `_stats.duplicateSource`, so attacks against the caster are left alone. New batch `DUEL_RULES` with flag `duelRulesAdded`. The spell's end conditions and its 30 ft leash stay with the table.

### Guided Strike

One reaction for both cases. The cleric's own attack is found through `offeredTo(roller.actor, user)` and needs no Reaction. Another creature's attack offers it to a cleric within 30 ft whose token isn't hostile to the roller (the owner's choice) and who can react. The button hides on a natural 1, a Critical Hit, or a hit the user can see. When hit or miss is hidden from a player it shows on every attack and the GM side spends it either way, as Cutting Words does, so a refusal never gives the result away. The GM side checks range, hostility and Incapacitated again, adds `10` as a number term with `addBonusToRoll()`, then spends the Channel Divinity found by `findLinkedItem(..., "channel-divinity-cleric")` (the activity's `feat:` target can't be resolved) or `channel-divinity`. One per attack. 2024 only.

### Repulsion Shield

A reaction under a melee hit (`isMelee()` from `parry.js`) on the holder, by a Large or smaller attacker whose token is within 5 ft of the holder's, while the shield is equipped with a charge and the holder can react. `repel()` on the GM's browser checks all of that again, pushes 3 grid spaces with `pushToken()`, writes the used entry and then spends a charge. A push that can't happen (the GM views another scene, walls or tokens in the way) returns false and spends nothing. The entry is an undo: `pushBack()` moves the attacker back only to the spot saved on its own token, and the charge is given back on a shield found on the actor again, never from the entry. Setting `repulsionShieldAutomatic` (off) runs `repel()` on the active GM's browser on `createChatMessage` and on a changed roll, inside the same `reaction.<message id>` lock as a click. Both rules.

### Known limits

- Dark One's Own Luck, Psi-Bolstered Knack and Lucky Foot have no GM path, so a roll the GM made for a player's character shows the player no button.
- Restore Balance's tag is offered only in the GM's dialog. A player's sorcerer reacting to an ally's roll uses the late button.
- Compelled Duel never ends itself. Its end conditions are left to the table.
- Repulsion Shield doesn't track the Reaction, as dnd5e doesn't.

### First things to check in Foundry

1. A Fiend warlock's failed Wisdom save: the button adds 1d10 and the use count drops.
2. A Soulknife's failed Stealth check: the die is added, spent only when the check now passes. A Psi Warrior sheet shows nothing.
3. A Lucky Foot holder rolling a natural 1 on a save: the reroll replaces it and the foot shows 0 uses.
4. A Wild Magic sorcerer's attack dialog: the Tides of Chaos tag gives Advantage, and the use is gone after the roll.
5. A goblin attacking with Advantage near a Clockwork sorcerer, rolled by the GM: the grey tag sets the dialog to Normal and spends a use.
6. A War cleric watching an ally miss by 5: the button adds +10 and turns the miss into a hit.
7. A Repulsion Shield holder hit in melee: the attacker slides 15 ft, the charge drops, and the undo brings both back.

### Tests

`tools/smoke.mjs` has 87 new checks (1549 of 1549): settings and texts, each modifier's show and hide cases and what it spends, the Knack's refund and Psi Warrior clash, the Tides tag spent and switched off, the Restore Balance offer (range, players, the dialog click on and off, spending) and its late reaction (range, a forged source, one per roll), Compelled Duel against the caster and others, Guided Strike (own, ally, hostile, hidden results, range, Incapacitated, a seen hit, one per attack), and Repulsion Shield (Tasha's infusion, size, distance, a forged source, a holder not targeted, the GM on another scene, the push, the undo, an undo copied onto another attack and the automatic setting).

## 7zzx. Strike dice (1.3.4)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

Each feature was read in its pack (LevelDB copy, classic-level), and the other installed books were scanned for the same names.

- **Divine Fury** (Path of the Zealot, PHB): one damage activity, activation special, `1d6` with the bonus `floor(@classes.barbarian.levels / 2)`, types Necrotic and Radiant. Nothing rolls it. No effect.
- **Hand of Harm** (Warrior of Mercy, PHB): two damage activities with a level gate (up to 5, from 6), custom formula `@scale.monk.die + @abilities.wis.mod`, Necrotic, consuming `feat:monks-focus`. Manual too. Tasha's has a 2014 Hand of Harm, and the 2024 one exists, so Tasha's is skipped.
- **Psionic Strike** (Psi Warrior, PHB): an activity of the item Psionic Power (`FxJXB4BPlBnJLF7q`), custom formula `@scale.psi-warrior.die.die + @abilities.int.mod`, Force, consuming one use of the item. The Soulknife has an item with the same identifier `psionic-power`. Tasha's `psionic-strike` is the 2014 twin and is skipped.
- **Radiant Soul** (Celestial Patron, PHB): a damage activity `@abilities.cha.mod`, no effect. The Resistance to Radiant is in the text only.
- **Celestial Revelation** (Aasimar, PHB): three activities (Heavenly Wings, Inner Radiance, Necrotic Shroud) and three effects. Wings and Searing Radiance put effects on the Aasimar, Necrotic Shroud's effect (Frightened) lands on others. Nothing marks the transformation, and nothing adds the proficiency bonus.
- **Elemental Affinity** (Draconic Sorcery, PHB): the item grants one of five sub-items through an ItemChoice. Each sub-item has a transfer effect `damage`, type `dnd5e.bonus`, value `@abilities.cha.mod`, conditions "roll.damage.type is the type" and "item.level at least 0". dnd5e 6.1.1 reads those as applied rules (`AppliedRules` for `damageRuleCategory:bonus`, filtered by `roll.damage.type` in `_buildDamageConfig()`) and adds them to the damage roll before the dialog, so the modifier is already there. Whether it lands on one roll of a spell or on every roll of that type is the item's behaviour, and I haven't seen it run in Foundry. A sheet with only the parent item, or a PHB 2.2.0 one, gets no Charisma from it, so the module has a fallback tag (see "Elemental Affinity in `damage-dice.js`"). Not built as a button row.

### The four rows in `strike-dice.js`

They join `DEFINITIONS` with new optional fields, and old rows keep their path.

- `build(actor, feature)` returns `{ dice, formula }` from the sheet. The PHB activities use custom formulas the old `activityDice()` can't read, so each row builds its own: `furyDice()` (`1d6 + 3` at Barbarian 7), `harmDice()` and `psionicDice()` (one die read from the scale value's `.die`, plus the ability modifier, `plus()` writes `1d8 - 1` for a negative one).
- `spends` can be a function returning `{ holder, uses }`. Hand of Harm uses `findLinkedItem(actor, feature, "monks-focus")`, since `useHolder()` rejects the `feat:monks-focus` target. Psionic Strike spends its item's uses through `itemHolder()`, because `useHolder()` would pick Telekinetic Movement's activity use first.
- `match(item)` picks among items sharing an identifier. `findFeature()` walks every `psionic-power` item and takes the one with a Psionic Strike activity (`hasPsionicStrike()`), so a Soulknife never gets the button. It replaces `featureItem()` here and keeps its `cachedFor` skip.
- `typeOf(actor, feature)` fixes the damage type without asking (Celestial Revelation).
- Divine Fury's gate is `isRaging()`. Hand of Harm needs an Unarmed Strike (`weaponOf(message).identifier`) and is not limited to the monk's own turn, since its text says "once per turn". Psionic Strike is limited to targets within 30 ft of the fighter, skipped when a token is unknown, like Spirit Shroud.
- All four are 2024 only (`rules: ["modern"]`), with their own settings in the Barbarian, Monk, Fighter and Feats tabs.

### Celestial Revelation's marker

Only Heavenly Wings and Searing Radiance leave an effect, so nothing could say "transformed". `onUseActivity()` on `dnd5e.postUseActivity` places a 60 second effect on the Aasimar when one of the item's activities is used (Necrotic Shroud by its id or name, else radiant), flagged `flags.crowleys-qol.revelation` with the type. The button needs that marker and takes its type, once per turn, under an attack or spell hit. The player deletes the marker to end the transformation early, as the rule allows. Using another transformation replaces the old marker. Time passing in the world ends it, so a table that never advances the clock keeps the marker until someone deletes it.

### Radiant Soul in `damage-dice.js`

The item rolls nothing, and the feature adds a modifier to a damage roll, so it is a tag, like Empowered Evocation. `castBonusReasons()` adds `radiantSoul` (part `@abilities.cha.mod`) to a spell cast when the first damage roll is Radiant or Fire, the Charisma modifier isn't 0 and the turn flag `radiantSoulTurn` isn't set. The part goes on the first roll only, which is why that roll must be one of the two types. The reason carries `mark` and `markActor`; `spendUses()` (on `dnd5e.rollDamageV2`) now also calls `markUsedThisTurn()` for a tag that stayed on. A tag switched off marks nothing, and the cast's next roll offers it again. `damage-dice.js` imports `usedThisTurn` and `markUsedThisTurn` from `damage-bonus.js`, which imports `inheritDice` back. That cycle is safe because both are only called at roll time. Radiant Soul is 2024 only, since the 2014 Celestial feature has a 2024 twin.

### Elemental Affinity in `damage-dice.js`

The owner chose to ask the type like Hunter's Prey, so `initDamageDice()` calls `registerFeatureOption()` for `elemental-affinity` (flag `affinityType`, five choices, `askAfterRest: false`): asked when the feature is added, with a dropdown on its Details tab. `castBonusReasons()` adds the `elementalAffinity` tag (part `@abilities.cha.mod`, one roll of a spell whose first roll is the chosen type) only when the sheet has none of the `elemental-affinity-<type>` items, since those add the modifier themselves and a tag would count it twice. On a 3.0.0 sheet the question is still asked once when the feature is granted, because the sub-item arrives after it. Answer it or leave it, nothing shows. Setting `elementalAffinityEnabled`, Sorcerer tab.

### Known limits

- Radiant Soul's rule says the bonus applies against one target. A part belongs to the roll, so every target gets it. The tag says so and can be switched off.
- Celestial Revelation depends on the marker. A transformation begun outside Foundry, or before the module was on, needs the player to make one by using the activity again or the button stays hidden.
- Psionic Strike's range check skips unknown tokens and other scenes.
- Radiant Soul's tag shows whenever the first roll's types include Radiant or Fire, so Chromatic Orb gets it even with Cold picked. Alchemical Savant behaves the same way.

### First things to check in Foundry

1. A Zealot at Barbarian 7 while raging: the weapon hit shows "1d6 + 3", the pick asks Necrotic or Radiant, and a second hit the same turn shows nothing.
2. A Warrior of Mercy's Unarmed Strike hit: the button spends a Focus Point, adds the die plus Wisdom as Necrotic.
3. A Psi Warrior's hit at 25 ft and at 40 ft, and the Energy Die count dropping by one. A Soulknife sheet shows nothing.
4. An Aasimar using Heavenly Wings: a marker appears on the token, a hit gets the radiant button, deleting the marker hides it.
5. A Celestial warlock casting Sacred Flame or Fire Bolt: the Charisma tag shows in the damage dialog, a second spell the same turn has no tag.

### Tests

`tools/smoke.mjs` has 52 new checks (1462 of 1462): settings and texts, each row's dice (including a negative modifier and the Soulknife clash), the Focus holder and Energy Die holder, the 30 ft gate on a gridless scene, the marker placed and refused, Radiant Soul's reasons, once-per-turn mark and switched-off tag, and Elemental Affinity's tag (no type, chosen type, other types, the sub-item giving way, the setting).

## 7zzw. Repeat saves and Heroism (1.3.3)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

Each spell was read in the PHB pack (LevelDB copy, classic-level) and the other installed books were scanned for the same wording.

- **Hold Person, Hold Monster, Blindness/Deafness, Slow, Tasha's Hideous Laughter, Confusion, Crown of Madness, Ray of Enfeeblement**: one save activity (activation action) and, for the condition, one effect that applies on a failed save. The end-of-turn repeat save is in the description only. No item has an activity for later turns, so none already rolls it and none was dropped.
- **Phantasmal Killer**: the same, but its save activity carries the 4d10 Psychic damage with half on a save.
- **Heroism**: one heal activity, type temporary hit points, custom formula `@mod`, action activation. The text gives that many temporary hit points at the start of each of the target's turns.
- Left out because the repeat doesn't fit a plain end-of-turn save: Contagion and Flesh to Stone (three successes or failures are counted), Sleep (a second save, then Unconscious), Fear and Compulsion (the save depends on line of sight or on moving), Otto's Irresistible Dance (an action) and the Dominate spells (on taking damage). Hideous Laughter's extra save when it takes damage is also left out, only its end-of-turn save is built. Spells above level 5 in Arcana Unleashed and other books stay out under the levels 1 to 10 rule. Inflict Doubt, Uncertain Footing and Festering Blast were already rows (1.2.2).

### How a row works

All ten are plain `ROWS` entries. The creature carrying an effect that came from the spell (`find: "effect"`, `sourceItem()`) gets a prompt at the end of its turn (start for Heroism) in both rules, since the 2014 spells say the same. The press posts the cast's save activity with `freeUse()` (nothing spent), `postSave()` writes the row's key on the card, and with `endsOnSave` a successful save from that card deletes the creature's effects from that spell (`endOnSave()`, setting `turnPromptsEndOnSave`). Several creatures under one caster's spell merge into one prompt and one card, as for the older rows. The prompt only runs while the caster still concentrates, otherwise the note closes with the "Ended" line.

Heroism uses `use: "heal"`, so the press rolls the heal activity at the creature through `rollDamage()` like Aura of Vitality, and the card's tray applies the temporary hit points.

### Ray of Enfeeblement

The item has two effects: "Enervated" (the failed-save effect, six changes) and "Brief Enfeeblement" (the success effect, no changes, until the caster's next turn). A creature that saved would otherwise get a repeat save prompt while the brief effect lasts. The row has a new field `changes: true`, and `fromEffect()` skips an effect whose `system.changes` is empty.

### Settings

The ten rows join the `turnPrompts` multi-select. They are batch `REPEAT_TURN_PROMPTS`, ticked once in older worlds by `migrateSettings()` through the hidden flag `repeatPromptsAdded`. The default list has 43 ticks now (33 before).

### Known limits

- The effect is found by its source item, so a condition put on by hand (the token HUD) gets no prompt.
- Phantasmal Killer's card shows half damage on a success, since that is the activity's setting. The text says a success ends the spell with no damage, and the prompt says to skip the damage on the card. With `turnPromptsAutoSaves` on, the GM's browser also rolls the card's damage, so keep that in mind for this one row.
- A failed repeat save posts the same save card as the first cast. Its tray can apply the condition effect again, which dnd5e matches to the existing copy.
- The extra save when Hideous Laughter's target takes damage is not built.

### First things to check in Foundry

1. Cast Hold Person on a creature, end its turn, press the prompt, and check a success removes the Paralyzed effect.
2. Cast Slow on three creatures and check one prompt and one card list all three.
3. Ray of Enfeeblement: a creature that saved gets no prompt, one that failed does.
4. Heroism: the temporary hit points land on the creature at the start of its turn, and a creature that is the caster works too.
5. Phantasmal Killer's card on a success.

### Tests

`tools/smoke.mjs` has 14 new checks (1410 of 1410): the batch and labels, the row identifiers and timings, the activity picked for the save and the heal, Hold Person's effect found on a creature, the `changes` skip, and a failed and a successful repeat save on a posted card.

## 7zzv. The 0 hit point rows and Bloodthirst (1.3.2)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

Each item was read in its pack (LevelDB copy, classic-level).

- **Relentless Endurance** (PHB 2024 Orc, `relentless-endurance`): one use per Long Rest and a heal activity with a flat bonus of 1 and no trigger. Using it from the sheet heals 1 hit point on a creature already at 0 only if somebody clicks the card. dnd5e does nothing when the creature drops.
- **Death Ward** (PHB spell 4): a utility activity that places an empty effect named "Protection from Death", 8 hours. Nothing reads it. The text ends the spell the first time the target would drop to 0, and the creature stays at 1.
- **Gift of the Protectors** (PHB 2024 invocation, `gift-of-the-protectors`): the item's uses count names on the page (max Charisma modifier). A separate Protect activity spends its own use, 1 per Long Rest. The Tasha's item has the same identifier and one item use. The page's names aren't recorded anywhere.
- **Dark One's Blessing** (PHB 2024 Fiend 3, `dark-ones-blessing`): a heal activity with temporary hit points and the custom formula `max(1, @classes.warlock.levels + @abilities.cha.mod)`, trigger by hand.
- **Hunter's Mark and Hex**: both already carry the activity that moves them (Move Mark, id `NQtVK0T5uwfMPGQL`; Curse New Creature, id `E3f3Y8ULb3t5mBQu`), with the spell's effect copied onto the new target.
- **Bloodthirst** (Heroes of Faerûn, Scion of the Three 3, `bloodthirst`): an "Expend Use" activity, uses Intelligence modifier per Long Rest. The text says "takes damage and is Bloodied after taking that damage but not killed outright". The owner chose "becomes Bloodied" (2026-11-27), so it prompts once, on the hit that crosses the line.
- **Knocking out** is a rule with no item. The PHB 2024 text: when you would reduce a creature to 0 with a melee attack, you can instead leave it at 1 and give it Unconscious. It ends at the end of a Short Rest, when it regains any hit points, or after a successful DC 10 Medicine check. dnd5e's own rules pack still carries the 2014 text (unconscious and stable at 0), so this is 2024 only.
- **Path to the Grave** (Ravenloft, Grave Cleric 3), checked and left out. Its effect carries Disadvantage on the cursed creature's saves and death saves, but not on its attacks, and "End Curse Early" is a manual damage activity. A real version needs a mark on the cursed creature and a button under any hit by the cleric or an ally. That is a `marks.js` row plus a damage button, which belongs in a release of its own. It stays in the audit's "Later" list.

### Where the prompt code had to change

`damage-prompts.js` assumed the feature sits on the creature that dropped. Three of the new rows don't fit that:

- A prompt now saves `actor` (the holder of the feature), `victim` (the creature it is about, equal to `actor` for the old rows and for prompts saved before 1.3.2), `token` (the victim's), `holderToken` and `item` (null for the knock-out). The `dropPrompt` handler checks the item belongs to the holder and that the presser may press for the holder (`mayPress()`), then re-checks the live state in each runner: hit points still 0, a use still left, the caster still concentrating.
- `postPrompt()` is the one builder. `recipients()` whispers the GMs and the holder's players.
- Rows that sit on other creatures run through `postOtherPrompts()`: Gift of the Protectors and Dark One's Blessing look at every token on the dropped creature's scene, the knock-out reads the attacker from the damage card's speaker, Hunter's Mark and Hex read the marked creature's own effect.

Two paths feed it. When a GM's browser applies the damage, `onApplyDamage()` calls `postOtherPrompts()` with the damage card's id. When a player's browser applies damage to their own creature, `noteDrop()` (the existing `updateActor` listener on the active GM's browser) calls it with no card, since it needs nothing the player knows. The player's browser still reports with `dropReport` only when a feature on the dropped creature itself applies, as before. The two paths never both run for one drop: `noteDrop()` skips updates a GM made.

### Row by row

- **Relentless Endurance** is a self row in `dropFeatures()` (`use: "endure"`). It needs the use left and damage that doesn't kill outright, like Relentless Rage. The press sets 1 hit point first and then spends the use.
- **Gift of the Protectors**: every creature on the warlock's side of the scene is offered the prompt (`isHostile()` false), since the page's names aren't recorded. The warlock's player presses it only when the name is on the page (owner's choice, 2026-11-27). Using the use: `triggerUse()` finds the activity that consumes `activityUses` and has its own maximum (the PHB Protect activity), else the item's use (Tasha's). `usesLeft()` and `spendUse()` work on either.
- **Dark One's Blessing**: the dropped creature must be hostile to the warlock, and either the warlock made the attack (the damage card's speaker) or the warlock is within 10 ft. The press calls `applyTempHP()`, which keeps the larger of the old and new temporary hit points.
- **Knock-out**: 2024 only, an attack that `attackFor()` finds behind the damage card and `isMelee()` from `parry.js` calls melee (so natural weapons and melee spell attacks count, thrown weapons don't). The attacker's players and the GM get the prompt (owner's choice). The press builds the Unconscious effect while the creature is still at 0, then sets 1 hit point. dnd5e deletes its own "autoDowned" Unconscious (same fixed id) as soon as hit points rise, so an existing one is converted: the press removes its `autoDowned` flag and adds a one hour duration and our flag `knockOut`. With none there, the press creates one from `fromStatusEffect()` with `keepId`, so the token HUD can still turn it off. The hit point update carries the option `crowleys-qol.knockOut`, which `endKnockOut()` (an `updateActor` listener on the active GM) ignores. It deletes the effect when hit points rise later.
- **Hunter's Mark and Hex**: found from the dropped creature's `marked` or `cursed` effect, whose `flags.dnd5e.dependentOn` is the caster's concentration effect. The caster must still concentrate on the spell, at the prompt and at the press. The press runs the spell's own Move Mark or Curse New Creature activity with `freeUse()` (nothing spent, no concentration restarted) and posts its card. It runs on the GM's browser, so the card is the GM's. The effect still has to be applied to the new creature from the card, as with any cast. If a table finds players can't apply it from a GM's card, the next step is running the activity on the player's browser.
- **Death Ward** is automatic, with its own setting `deathWardEnabled` (owner's choice, 2026-11-27). A `dnd5e.preApplyDamage` hook (`holdWithWard()`) changes the pending hit points from 0 to 1 on the `updates` object dnd5e passes in, so nothing else sees a drop (every other row sits behind the "hit points are 0" test). The `dnd5e.applyDamage` hook then deletes the effect and whispers a line. The effect is matched by its source item through `sourceItem()`, never by name, and disabled or expired copies are skipped. There is no "not killed outright" test, since the spell has none. Instant death effects that deal no damage aren't caught, since nothing in dnd5e marks them.
- **Bloodthirst** doesn't go through `applyDamage()`. An `updateActor` listener on the active GM's browser reads the hit points before the update from `options.dnd5e.hp` (the same value `noteDrop()` reads) and prompts every Bloodthirst rogue within 30 ft who isn't Incapacitated and has a use left, when the creature crosses from above Bloodied to at or below it and is still up. `bloodiedAt()` uses dnd5e's Bloodied percentage. The press spends the use. The Reaction, the teleport and the attack stay with the player.

### Settings

The six prompt rows join the existing multi-select `dropPrompts` (renamed "Prompts at 0 Hit Points and Bloodied" in the language file only). They are one batch, `FEATURE_DROP_PROMPTS`, ticked once in older worlds by `migrateSettings()` through the flag `featureDropPromptsAdded`. Death Ward is a separate Boolean `deathWardEnabled` in the Spells tab. The handler checks `ticked("dropPrompts", data.key)` for each row, so unticking a row stops its old prompts too.

### Known limits

- The knock-out prompt appears on every melee drop, for the GM and the attacker's players. A table that doesn't use the rule unticks it.
- Gift of the Protectors prompts for every ally that drops while a warlock with the invocation has the use left. Players ignore the ones whose name isn't on the page.
- Since the 1.4.0 Foundry run, Gift of the Protectors skips a creature killed outright. A drop a player applied reaches the GM as a hit point change with no damage amount, so that path can't tell and still prompts.
- `tokenOf()` finds a linked creature's token on the viewed scene only (the old rows had the same limit). A GM looking at another scene gets no prompt for features that need the scene.
- Bloodthirst only runs from the active GM's browser and needs the dropped creature to have a token on the scene being viewed.
- RSR's apply buttons call `applyDamage()` with no damage card (see 7zzu). Through them the knock-out never prompts, and Dark One's Blessing falls back to the 10 ft test.
- `hp.bloodied` is a percentage in dnd5e (`hp.pct > hp.bloodied` decides its own Bloodied status), so `bloodiedAt()` and `isBloodied()` agree with the status.
- The six prompt rows are ticks in `dropPrompts`, not a `register()` toggle each, matching the earlier rows of that setting. Death Ward is the only separate toggle.
- Path to the Grave was left out (see above).

### First things to check in Foundry

1. Can a player apply the effect from the Move Mark card the GM's browser posted? That decides whether the Hunter's Mark and Hex row works for players.
2. The knock-out: the creature stays Unconscious at 1 hit point, the token HUD can turn it off, and healing wakes it. Try it in and out of combat, with a non-important NPC (dnd5e marks it dead at 0).
3. Death Ward through the damage tray and through a player applying damage to their own creature.
4. Gift of the Protectors and Dark One's Blessing prompts for a drop the GM applied and one a player applied, on a plain dnd5e card and an RSR card.

### Tests

`tools/smoke.mjs` has 63 new checks (1397 of 1397): the batch and labels, Relentless Endurance (kills outright, press, spent use), Gift of the Protectors (PHB and Tasha's use shapes, an enemy's drop, a presser who owns the ally but not the warlock, a prompt a player wrote, a stale press, a drop made on a player's browser reaching the warlock once), Dark One's Blessing (range, the warlock's own kill at any distance, an ally's drop, the temporary hit points), the knock-out (melee, ranged, no attack card, 2014 rules, the press, the fixed id, an existing Unconscious effect, waking), Hunter's Mark (the prompt, the card, concentration ended before and after the prompt), Death Ward (the hit points, the effect ending, disabled, expired, setting off, no effect) and Bloodthirst (the crossing, an already Bloodied enemy, a kill, healing, spent uses, distance, Incapacitated, an ally, a second GM, setting off).

## 7zzu. Evasion, Avoidance and Interpose Shield (1.3.1)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.3.0). Checked in Foundry on 2026-11-28 (`docs/test-pass-1.4.0.md`).

### What the items hold

- Evasion (PHB 3.0.0 Rogue 7 and Monk 7, `evasion`): description only, no activity or effect. The Monster Manual's monster trait and Tasha's sidekick (Expert 7) have items with the same identifier and the same rule, so one lookup covers them.
- Avoidance (Monster Manual, `avoidance`): the same rule for a save of any ability.
- Shield Master (PHB feat, `shield-master`): the pack item has a Shield Bash save activity. Its Foundry note mentions an Interpose Shield activity for tables that track Reactions, but the copy read here has none, so the feat is found by identifier and nothing is spent.
- dnd5e 6 has no Evasion rule. `calculateDamage()` multiplies by whatever `options.multiplier` it is handed, and the damage tray hands it 0.5 for a creature whose save passed when the card says half on a pass, and the tray's own multiplier (1) otherwise.
- Left out: Leading Evasion (College of Dance 11, above the level 10 rule), Mounted Combatant's Leap Aside (the mount's save, which needs the rider), and the auras (Circle of Power, Aura of Evasion), which change many creatures at once.
- Ring of Evasion (DMG) turns a failed Dexterity save into a pass with a Reaction and a charge. That is a different rule, and it was left for later.

### Evasion and Avoidance (`evadedDamage()`)

A second `dnd5e.preCalculateDamage` hook, beside the one in `spared.js`, registered by `initEvasion()`. Both can run on the same creature: Careful Spell turns 0.5 into 0 for a creature whose save passed, and Evasion turns 0.5 into 0 for the same pass, so the order doesn't matter. A creature at multiplier 0 is left alone.

The hook reads the save from the cast card instead of the tray's display:

1. `options.originatingMessage` is the damage message. It must say `system.onSave === "half"`, so a card that takes nothing on a pass is left alone.
2. `castCard()` gives the cast card. `saveFrom()` takes the creature's newest save from `card.getAssociatedRolls("save")` and reads pass or fail from the roll against its DC. A save with no DC, or no save rolled yet, changes nothing. A save forced to succeed (`system.forceSuccess`) counts as a pass.
3. Evasion needs `dex` as the save's ability. Avoidance takes any.
4. Pass with multiplier 0.5: none. Fail with multiplier 1: half. A fail with multiplier 0.5 stays half, since someone already picked it. A pass at 1 stays full, since someone clicked the tray's full button.
5. An Incapacitated creature gets nothing.

Two known limits. A failed save left at 1 can't be told from a table that clicked "full" on purpose, so the hook halves it. RSR's own apply buttons call `applyDamage()` with only a multiplier, no `originatingMessage`, so Evasion, Interpose Shield and Careful Spell do nothing through them. They work through dnd5e's damage tray.

The hook is cheap: it reads the setting and the actor's feature first, and only then touches chat. It runs on whichever browser draws or applies the tray.

### Interpose Shield (`interposeShield`)

The text takes a Reaction, so the owner chose a button over an automatic rule (2026-11-27). It sits under the creature's own passed Dexterity save, 2024 only, when:

- the save came from a cast card whose activity has damage parts and says `damage.onSave === "half"` (a save with no damage, such as Grease or Web, carries the default "half" too),
- the creature has no enabled Evasion or Avoidance that already covers the save,
- the roll visibly passed (`visiblyPassed()`),
- the creature has `shield-master`, holds a shield (`holdsShield()` from `marks.js`) and isn't Incapacitated.

Pressing it saves a used entry on the save message (`refundable`, no resource spent). `evadedDamage()` then turns 0.5 into 0 for that creature, but only when the save's author is a GM or owns the creature, like Careful Spell's entries. The marker is an undo button that sets `refunded`, and the damage comes back. dnd5e tracks no Reaction, so neither does the module. The GM sees the button on every creature that qualifies, since a GM owns all actors. A save the GM rolled for a player's creature gets no button for the player, since only a message's author or a GM can edit it. The GM presses it for them.

An Evasion that covers the save hides the button, so nobody spends a Reaction for nothing.

### Settings

`evasionEnabled` and `avoidanceEnabled` (Combat tab), `interposeShieldEnabled` (Feats tab). All three are on. No `migrateSettings()` batch is needed, since each is a plain toggle.

## 7zzt. Lucky, Mirror Image and the retaliation spells (1.3.0)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.2.0). Not checked in Foundry yet.

### What the items hold

- Lucky (PHB 3.0.0 origin feat, `lucky`): uses `@prof`, back on a Long Rest. Its Advantage and Disadvantage activities spend a point and apply nothing, as the item's own Foundry note says. The Jorasco Medic in Forge of the Artificer has a "Lucky" with no uses, so a Lucky only counts with `uses.max` set.
- Mirror Image (`mirror-image`): the cast places three "Duplicate A/B/C" effects. Each adds 1 to `flags.dnd-players-handbook.mirrorImages`. The d6 roll sits only in the description.
- Armor of Agathys (`armor-of-agathys`): a heal activity for the temporary hit points and a "Frost Damage" activity (`dnd5eactivity200`, 5 Cold, plus 5 per slot level above 1st). The spell has no effect at all, so nothing on the caster says it is up.
- Fire Shield (`fire-shield`): the cast's effects are "Warm Shield" (Cold resistance) and "Chill Shield" (Fire resistance). "Flame Eruption" (`ZNDW6cWg63TV9nKO`) rolls 2d8 with both Cold and Fire listed, so dnd5e picks Cold, the first type, unless told otherwise.
- Death Armor (Heroes of Faerûn, `death-armor`): touch, its effect gives Advantage on death saves, and "Retaliate" (`XLHZl29jf5VvPgsb`) rolls 2d4 Necrotic once per turn against a creature within 5 ft that hits the holder with a melee attack. It matches Fire Shield, so it joined with its own two settings.
- Looked at and left for later: Repulsion Shield (Forge of the Artificer, a 15 ft push on a melee hit) and Lucky Foot (Arcana Unleashed, a reroll on a 1). Both are in `docs/other-books-audit.md`.

### Lucky (`lucky.js`)

Three places, 2024 only:

1. An off Lucky tag in the holder's own attack, check and save dialogs (`luckyReasons()`, `who: "lucky"`). The tag sits inside `reasonsForAttack()`, so a change of attack mode keeps the click. A dialog confirmed with it on gives Advantage, and `dnd5e.postD20TestRollConfiguration` spends the point. That hook fires only after the dialog is confirmed, so a closed dialog spends nothing. The dialog is never forced open for Lucky: an RSR quick roll skips it, and the late button covers that.
2. A grey GM offer tag on an attack against a holder (`luckyOffers()`, `who: "offer"`, key `lucky`), like Protection's. Turned on, the attack gets Disadvantage and `spendOffers()` spends the holder's point.
3. With `lateAdvantage` on: the modifier `luckyLate` under the holder's own rolled d20 (not initiative or death saves, not when the tag was on or the roll already passed visibly) and the reaction `luckyAgainst` under an attack on a holder. Both use `rollModeIntoD20()` and spend after the roll is saved. Lucky is no reaction, so `luckyAgainst` uses the new `anyState` option of `reactorsAmongTargets()`, which keeps Incapacitated creatures. One `luckyAgainst` per attack.

### Mirror Image (`mirror-image.js`)

The reaction `mirrorImage` sits under an attack on the caster, for the caster's owner and the GM (`allForGM`, `anyState`), while duplicates are up. A duplicate is an active effect with the PHB change key, either a copy the effects tray made on the actor or the spell's own effect turned on. There is no button for an attacker that is Blinded or has Blindsight or Truesight (`seesThrough()` reads `senses.ranges` and the older `senses` keys). It hides on a miss the user can see. Core keeps an effect that ran out in combat with `duration.expired` set, so neither file counts one.

The GM side rolls a d6 per duplicate with `rollBonus()`. All under 3: the entry records the dice and the hit stands, with no undo. Any 3 or higher: `changeTargetAC()` raises the caster's saved AC to one above the attack's total, so dnd5e draws a miss, and one duplicate is turned off (not deleted: the tray turns an existing copy back on at the next cast). A Critical Hit hits any AC, so for one the new `miss` option of `changeTargetAC()` blanks the saved AC, which dnd5e also draws as a miss. The undo puts the AC back through `restoreTargetAC()` and turns the duplicate on again, but only an effect of that caster with the duplicate change, since the entry sits on a message its author can edit.

With hit or miss hidden the button shows on every attack, and the GM side refuses a miss, since there is nothing to send to a duplicate. That refusal does tell the player the attack missed.

### Armor of Agathys, Fire Shield and Death Armor (`retaliation.js`)

One table, `ROWS`, and one reaction per row (`make()`): a button under a melee attack (Parry's `isMelee()`) that hits the holder. The GM side checks the hit by the saved AC, the 5 ft for Fire Shield and Death Armor, one use per attack per holder and, for Death Armor, once per turn (flag `retaliationTurn` on its effect, `currentTurnKey()`). It records the used entry first, then rolls the spell's own damage activity on the GM's browser with the attacker as the target. The damage isn't applied; the GM applies it from the card's tray.

- Armor of Agathys has no effect, so `dnd5e.postUseActivity` places a marker on the caster when the spell is cast (flag `agathys`, `flags.dnd5e.scaling` from the cast card), one per caster. The roll goes through `item.scaledClone(scaling)`, as turn prompts do, so the damage follows the slot. On the active GM's browser `updateActor` turns the marker off when the temporary hit points are set to 0 and dnd5e's `options.dnd5e.hp` says there were some before. Temporary hit points still at 0 from before the heal card is applied leave it up. The ended marker keeps the time (`agathysEnded`), so the hit that took the last points still retaliates.
- Fire Shield tells Warm from Chill Shield by the effect's resistance change (`wardType()`), since a GM can rename the effect. `dnd5e.preRollDamageV2` sets the roll's `options.type` to Fire or Cold when our config key asks for one.
- Death Armor is found through `sourceItem()` of the effect on the touched creature, so the roll is the caster's activity even when the holder is someone else.

The source sent to the GM is the effect on the holder, so the `reaction` handler's ownership check (`source.parent` is the actor) holds. The `...Automatic` settings run the same `retaliate()` on the active GM's browser on `createChatMessage` and on `updateChatMessage` with `rollsChanged()`, inside the same `reaction.<message id>` lock as a click. The roll goes out as soon as the hit is rolled, so a Shield or Mirror Image used afterwards doesn't take it back.

### Settings

`luckyEnabled` (Feats tab), `mirrorImageEnabled`, `armorOfAgathysEnabled`, `armorOfAgathysAutomatic`, `fireShieldEnabled`, `fireShieldAutomatic`, `deathArmorEnabled`, `deathArmorAutomatic` (Spells tab). The three automatic ones are off. `lateAdvantage`'s hint now names Lucky.

## 7zzs. Arcane Shot and moving riders (1.2.6)

Built on 2026-11-27. Ships as part of the next release (`module.json` stays 1.2.0). Not checked in Foundry yet.

### What the items hold

None of these items moves a token.

- Arcane Shot (Arcane Archer 3, Arcana Unleashed): the item keeps the uses (Int modifier, minimum 1). Each option is its own feat item with its own identifier, taken through ItemChoice advancement. A taken option is a normal item on the actor, so `featureItem()` finds it through dnd5e's `identifiedItems`. Six options (Banishing, Beguiling, Bursting, Enfeebling, Grasping, Shadow) have a save or damage activity that rolls `@scale.arcane-archer.arcane-shot.die`, spends an Arcane Shot use and carries the effect for a failed save. Piercing Shot and Seeking Shot replace the attack roll, so they stay on the sheet. Ever-Ready Shot needs nothing: its advancement adds an `initiative` recovery to Arcane Shot.
- Curving Shot (Arcane Archer 7): a bonus action utility activity that does nothing.
- Gathered Swarm (Swarmkeeper 3, Tasha's, so both rules): a 1d6 Piercing damage activity and a Strength save activity, both with a manual trigger.
- Lightning Lure (Tasha's cantrip): a Strength save with 1d8 Lightning, no damage on a success.
- Thunderwave, Gust of Wind and Thorn Whip (PHB 2024): a save or attack with damage. The push and pull are text.
- Shield Master (PHB 2024): Shield Bash is a save activity whose "Shield Bashed" effect is Prone. The push is text.
- Telekinetic (PHB 2024): three Telekinetic Shove save activities, one per ability. The move is text.
- Cold Caster (Heroes of Faerûn): a utility activity that does nothing to the target.
- Thunder Pulse (Forge of the Artificer, Armorer 3): a weapon whose attack carries an empty "Thunderous Disadvantage" effect lasting to the armorer's turn start.
- Grasp of Hadar is in no installed book. The 2024 PHB has no such invocation, so it was dropped.

### The owner's answers (2026-11-27)

1. Curving Shot, Cold Caster and Thunder Pulse join the release.
2. Cold Caster and Thunder Pulse are buttons, each with a setting to apply without the click.
3. The player picks the move on use: Gathered Swarm's direction, Telekinetic's toward or away, Shield Bash's push or Prone.

### The mover

`pushToken()` in `weapon-masteries.js` became a wrapper of `moveToken(target, way, wanted, { short })`, which steps along any direction, stops at walls and other creatures and saves `pushedFrom` and `pushedTo` as before. `pullToken()` aims at the puller and passes its centre as `short`, so a landing spot past the puller's centre is skipped and `occupied()` keeps it off the puller's square: a pull always stops beside. `COMPASS` holds the eight steps, north up the screen. Every handler takes a named way and a distance from the feature, never coordinates from the player.

### Moves on a failed save (`save-moves.js`)

`MOVE_ROWS` lists Thunderwave (10 ft away), Gust of Wind (15 ft away), Lightning Lure (10 ft toward), Telekinetic (5 ft toward or away), Shield Bash (5 ft away or Prone) and Gathered Swarm (15 ft away or a compass direction). A row with `ways` reads the choice from the card's flag `moveWay`. `dnd5e.postUseActivity` asks it on the user's browser when the activity is used from the sheet, and the Shield Bash and Gathered Swarm buttons put it on the card they post.

On `createChatMessage` the active GM's browser looks at each save: its card's activity must match a row, the card must be a GM's or its author must own the caster, and the saver must be among the card's targets (any saver when the card has none). Each creature counts once per card (flag `moveDone` on the card, written before the move). A failure moves the saver from the caster's token. Lightning Lure whispers the GM when the creature is still beyond 5 ft, since it then takes no damage. A save rerolled to a success (`updateChatMessage`) calls `pushBack()`, which only moves a creature still standing where it was moved, or takes the Prone off.

Saves from one card run one at a time (`queued()`), so two saves rolled together both land in `moveDone`. A creature behind another may still be stopped by it, since each save is its own message. A pull on a creature already beside the caster sends no blocked note. Gust of Wind's activity uses the item's 60 ft Line, which dnd5e places as a region, so its end-of-turn save is a turn prompt row (`gustOfWind`, END, batch `GUST_TURN_PROMPTS` with flag `gustPromptAdded`). The card that prompt posts is a GM's, so the push follows from the same watcher.

### Arcane Shot (`arcane-shot.js`)

The icon sits under the damage of a ranged hit with an Ammunition weapon, once per turn (flag `arcaneShotTurn`) while uses are left. The picker lists the options the fighter knows. The Arcane Shot Die comes from the scale value through `dieFromScale()`, and two-dice options roll two. The dice go into the hit with `rollExtraDamage()`, the roll is saved, and only then is the use spent.

The save card is the option's own activity, posted with `useQuietly(..., { noRolls: true })`. That option (new in `card-rolls.js`) turns off `subsequentActions` and RSR's quick roll flag in `dnd5e.preUseActivity`, since the card's own damage part would roll the die a second time. With `arcaneShotAutoSaves` the GM query `arcaneShotSave` rolls the save instead. A failure copies the option's `applicableEffects` (dnd5e filters Enfeebling's four effects by level) onto the target with their own durations. dnd5e works out `targetEnd` and `sourceStart` live from the effect's origin, which is the archer's activity. A new Grasping Shot ends the archer's last one (actor flag `graspingShot`). A save rerolled to a success deletes the effects again, as maneuvers do.

Bursting Shot rolls its two dice once and posts a damage card aimed at the target and every creature within 10 ft of it.

### The other buttons

- **Curving Shot** (`curving-shot.js`): a d20 button under a missed Ammunition attack, on the archer's turn, once (flag `curvingShotTurn`). It needs a new creature targeted within 60 ft of the first (Shift skips the check), then posts the same attack with nothing spent, like Hew.
- **Gathered Swarm** (`gathered-swarm.js`): a picker under any attack hit, once on the ranger's turn (flag `gatheredSwarmTurn`): 1d6 Piercing added to the hit as its own roll, not doubled on a Critical Hit (the item's damage activity turns crits off), the save card with a direction, or a 5 ft move of the ranger's own token on the player's browser.
- **Shield Bash** (`shield-bash.js`): under a melee weapon hit within 5 ft while a shield is equipped (`holdsShield()`), once on the holder's turn (flag `shieldBashTurn`). Push or Prone is picked, then the save card is posted.
- **Thorn Whip** (`thorn-whip.js`): Repelling Blast's pattern with a pull. GM queries `thornWhip` and `thornWhipUndo`.
- **Cold Caster** (`cold-caster.js`): under a hit by an attack roll with a Cold damage roll, once per turn (flag `coldCasterTurn`). The GM query `coldCaster` places Frostbite: `system.bonuses.abilities.save` minus 1d4 (dnd5e 6.1 reads it as `system.rolls.ability.save.bonus`), until the caster's next turn end. The active GM deletes it when the creature rolls its next save. Both GM queries refuse only a miss the player could see (`knownMiss(message, user)`), so a refusal never gives a hidden miss away.
- **Thunder Pulse** (`thunder-pulse.js`): under the pulse weapon's hit. The GM query `thunderPulse` copies the item's effect with our `mark` flag until the armorer's turn start. The Disadvantage is the `thunderPulse` row in `marks.js` (`notVs`, like Goading Attack), a Condition Rules tick in batch `pulseRulesAdded`. The row also matches the effect when the GM applies it from the attack card's tray.
- `autoUseOnDamage()` in `damage-bonus.js` runs a button on the damage roller's own browser when its setting is on, like `damageFeatsAutoCritical`. Cold Caster and Thunder Pulse use it.

### Left to the table

Piercing Shot, Seeking Shot, Banishing Shot's return to the nearest free space, the Charmed creature's choice of charmer, Grasping Shot's escape check, Gust of Wind's bonus action turn, and the halved movement toward a Gust of Wind caster.

## 7zzr. Bonus reactions and save tags (1.2.5)

Built on 2026-11-26. Ships as part of the next release (`module.json` stays 1.2.0). Not checked in Foundry yet.

### What the items hold

Every item below is text only, or has an activity that rolls a die or spends a use and leaves the rest to the player.

- Flash of Genius (Artificer 7, Forge of the Artificer): a reaction that spends a use. The bonus is only in the text. Tasha's 2014 version is skipped, since a 2024 version exists.
- Arcane Omens (origin feat, Arcana Unleashed): Helpful Premonition rolls 1d4 and spends a use. Its text says any failed save, so there is no spell check.
- Spell Resistant (feat, Arcana Unleashed): Magic Resistant rolls 1d6 and spends a use. Its Foundry note says to add it by hand.
- Survivor (feat, Horrors Within): Steel Yourself has an activity with no use count, though the text says once per Long Rest.
- Symbiotic Being (dark gift, Horrors Within): two Sustained Symbiosis activities (smallest or largest Hit Die).
- Spellfire Adept (Heroes of Faerûn): Fueled Spellfire rolls the largest Hit Die and spends it. Searing Spellfire on the same feat was built in 1.2.3.
- Gathered Whispers (dark gift): the Unearthly Scream activity has its own uses (`@prof`) and a "Modified AC" formula nothing applies.
- Runic Shield (Rune Knight 7, Tasha's only, so both rules): a reaction that spends a use.
- Divination Adept (feat, Arcana Unleashed): Prescient Intervention spends its one use.
- Sentinel at Death's Door (Grave cleric 6, Horrors Within): a reaction that spends a use.
- Brave, Fey Ancestry and Dwarven Resilience (PHB species), Fey Ancestry and Poison Tolerant (DMG monster features), Construct Resilience (Forge), Magic Resistance (Monster Manual): text only. dnd5e grants Dwarven Resilience's poison resistance but not the Advantage. Khoravar grants the Fey Ancestry item, so it needs no entry of its own.
- Magic items: Belt of Dwarvenkind, Periapt of Health and Necklace of Adaptation (Poisoned); Mantle of Spell Resistance, Scarab of Protection, Robe of the Archmagi, Spellguard Shield, Ring of Spell Turning, Staff of the Magi, Ebonbane and Blessing of Magic Resistance (saves against spells). All need attunement except the Blessing.
- Shared Resilience (Purple Dragon Knight 15) fits too, but is past level 10, so it was left out.

### The owner's answers (2026-11-26)

1. Spell Resistant and Magic Resistance count saves from a spell card, or from an item with dnd5e's Magical property (`mgc`). A save card shows only its source item, so that is the only way to read a "magical effect".
2. Sentinel at Death's Door halves all of the damage, Critical Hit dice included. The text's "effects triggered by a Critical Hit" are riders such as a Vorpal Sword's, which the table cancels.
3. The species and monster tags, the magic items and Survivor's Steel Yourself join the release.

### How each one works

- **Save tags.** `CONDITION_SAVES` in `advantage.js` lists each rule's identifiers and statuses, and Psychic Defenses became one of its rows. A row gives Advantage when the save's card applies one of its statuses (`appliesStatus()`), or when the creature has an effect with that status from the save card's item (`aboutStatus()` returns "end"). Magic Resistance reads `magicalSource()`: "spell" when the save card's item is a spell, "magic" when it has the Magical property. Four items say "against spells" only, so they skip "magic". An item counts while equipped, and attuned when it needs attunement (`inUse()`). Features always count. The four rules are Condition Rules ticks in their own batch, `saveTagRulesAdded`.
- **Save source.** `saveSourceItem()` reads the roll config's `system.origin` before the roll and `getOriginatingMessage()` after it, so the tags and the reaction buttons read the same card.
- **Bonus reactions** (`bonus-reactions.js`). One `make()` builds all five from a spec: the identifier, saves only or checks too, range (0 for the creature's own roll), an extra test, the formula, and how the use is spent. They go through the reaction engine, so they show on rolls the GM made for a player's creature. The button hides when the user can see the roll passed. A roll with no DC counts as failed, as for Indomitable, since most sheet rolls carry none. The GM side checks the range, a forced failure, and that each creature adds its bonus once per roll, then adds the bonus with `addBonusToRoll()` and spends after saving. Steel Yourself needs an activity named "Steel Yourself" on a `survivor` item, since the name is common. It keeps a flag `steelYourselfUsed` on the feat, cleared on `dnd5e.restCompleted` when `result.longRest` is true.
- **Hit Dice** (`hit-dice.js`). `hitDiceLeft()` reads dnd5e's `attributes.hd.bySize`. `hitDiceOptions()` builds picker rows: one die of each size, then pairs for Fueled Spellfire. `parseDice()` refuses anything but known die sizes, and `spendHitDice()` raises `system.hd.spent` on the class items with one `updateEmbeddedDocuments()`. Sustained Symbiosis asks which size only when there is more than one.
- **Fueled Spellfire** is a damage modifier on a spell's damage card with a Radiant roll, once per turn (flag `fueledSpellfireTurn`). It appends a separate Radiant `DamageRoll` and doesn't double it on a Critical Hit, since Hit Dice aren't the spell's dice. `inheritFeatureResist()` carries Searing Spellfire's ignore-resistance marker onto it.
- **Unearthly Scream** copies Defensive Duelist with no effect and no weapon check. `changeTargetAC()` raises the AC by the proficiency bonus, the activity's own use is spent, and the undo (`restoreTargetAC()`) gives the use back.
- **Runic Shield** is offered to a knight within 60 ft of an attack's target, when the attacker is hostile to the knight (opposite token dispositions) and the knight isn't the target. A miss the user can see hides it. `rerollD20()` rerolls the attack's d20. One Runic Shield per attack.
- **Prescient Intervention** only shows with *Allow advantage and disadvantage after the roll* on, the owner's timing rule. The player picks Advantage or Disadvantage (`pickOption()`) and the GM runs `rollModeIntoD20()`. A roll that already had that mode spends nothing.
- **Sentinel at Death's Door** is a damage reaction on an attack's damage card: the cleric's own hit, or a Bloodied creature within 60 ft that isn't hostile to the cleric. `halveDamage()` in `rolls.js` halves the whole card rounded down. Each damage roll gives up its share (rounded up, until the card's half is used), so resistances still apply per type. Its entry keeps each changed roll for `restoreHalved()`, which undoes only while every roll is as it left it.

### Left to the table

Critical Hit riders for Sentinel at Death's Door, Divination Adept's Restore Use after a Divination spell, Symbiotic Agenda and Voices from Beyond, and Fey Ancestry's sleep immunity.

## 7zzq. Tags and hit riders (1.2.4)

Built on 2026-11-24. Ships as part of the next release (`module.json` stays 1.2.0). Not checked in Foundry yet.

### What the items hold

- Last Stand (Purple Dragon Commandant, Heroes of Faerûn, a feat): the text says Advantage on attack rolls while Bloodied. The item has no effect.
- Street Justice (feat, Heroes of Faerûn): allies have Advantage against a creature Grappled by the holder. No effect.
- Strike Fear (Scion of the Three 9): a Terrify save activity with a Frightened effect and a Cunning Sneak Attack damage activity. The Advantage against the frightened creature is only in the text.
- Wails from the Grave (Phantom 3, Horrors Within): a damage activity of `ceil(sneak dice / 2)` dice that spends a use. It leaves choosing the second creature to the table.
- Flustering Strike (Fairy Trickster feat): two save activities (Charisma or Dexterity DC) that spend a use, and a Flustered effect that already gives Disadvantage on every save. dnd5e's tray applies it on a failure, so we only post the card.
- Unfailing Inspiration (College of Eloquence, Tasha's, 2014 with no 2024 version): text only.

### How each one works

- The three advantage rules are `who: "feature"` tags in `attackReasons()`, each a Condition Rules tick. `TAG_RULES` is its own batch (`tagRulesAdded`), since `chipRulesAdded` already ran in released worlds.
- Bloodied reads dnd5e's `hp.pct` against `hp.bloodied` (the same test as `updateBloodied()`), with half as the fallback.
- Street Justice walks the victim's Grappled effects (`grapplers()`), finds a holder with the feat who is not the attacker, and compares token dispositions to call the attacker an ally. With no token it falls back to the prototype token.
- Strike Fear matches a Frightened effect to the attacker's item through `hasEffectFrom()` (the effect's origin starts with the item's uuid, which both our GM handler and dnd5e's tray set).
- Terrify is one more row in `STRIKES`. Its `setting` field lets the row hide without touching the PHB rows. The rest of Cunning Strike (picker, dice cost, automatic saves) needed nothing.
- Wails is a damage modifier shown under a damage message that already carries a Sneak Attack or Cunning Strike entry. The click needs one target besides the creature hit, within 30 ft, posts the activity with `useQuietly()` (the activity spends its own use) and rolls its damage at that target with `rollFromCard()`.
- Flustering Strike posts the feat's save card on a hit, spends the use with `changeSpent()` after saving the used entry, and picks the save activity with the higher DC, which is the ability the feat raised.
- Unfailing Inspiration: `keepsDie()` adds the die to the roll's total, tests it against the shown DC or AC (`shownTarget()`, so a hidden result spends the die as before), and leaves the effect in place when the roll still fails. The giving bard comes from the effect's origin. A used entry with `kept: true` explains it on hover.

### Fix after the Foundry run (2026-11-24)

- **N3.** Flustering Strike now spends its use after the save card is posted, so a card that fails costs nothing. The used entry is still saved first. Smoke case: the activity's `use()` throws and the use count stays put.

## 7zzp. Dice and damage rows (1.2.3)

Built on 2026-11-24. Ships as part of the next release (`module.json` stays 1.2.0). Not checked in Foundry yet.

### What the items hold

Each item was read in its pack (LevelDB copy, classic-level).

- **Polar Strikes** is Frigid Explorer's "Polar Strike" activity (a custom formula `@scale.frigid-explorer.die`). The text says the target takes it once per turn, so it works per target like Dreadful Strikes. Its note says to track the limit by hand.
- **Pull of Death** is Circle of Mortality's activity with `@scale.circle-of-mortality.death-die`. It covers an attack hit or spell damage against a creature missing hit points, once per turn. The row needs a spell branch (`attackOrSpellHit()`) that skips healing.
- **Arcane Jolt** has a Destructive Energy activity (custom `@scale.arcane-jolt.dice`, its scale value has an empty identifier, so dnd5e names it from the title, `dice`) that consumes one item use. Magic weapon means the `mgc` property or a magical bonus. The Steel Defender's hit and Restorative Energy are left out.
- **Lightning Launcher** is a weapon item. Its Extra Damage activity holds the 1d6, so the item is both the feature and the weapon: the hit must come from a weapon whose identifier is `lightning-launcher`. Once on each of your turns.
- **Giant's Might** (Tasha's) has a damage activity on `@scale.rune-knight.die` and a utility activity that applies the Imbued Might effect. The button shows only while an effect that activity applied is on. The damage takes the hit's own type, since the rule names none.
- **Genie's Wrath** (Tasha's) has no activity. The extra damage is the proficiency bonus (`@prof`, a flat part) and the type depends on the patron (dao bludgeoning, djinni thunder, efreeti fire, marid cold). Neither item in the pack records the patron, so it is asked like Hunter's Prey.
- **Spirit Shroud** (Tasha's spell) has a damage activity (`(floor(@item.level - 1)/2)d8`) with three types. It is not once per turn and not tied to a marked target, so it sits beside Hunter's Mark and Hex but checks distance (10 ft) instead.
- **Alchemical Savant, Guided Precision, Arcane Firearm, Arcane Overload** are activities that roll a bonus by hand. Guided Precision and Arcane Overload spend a use (Guided Precision recovers each turn, Arcane Overload on a long rest).
- **Biting Cold, Arcane Necrosis, Overwhelming Necrosis, Searing Spellfire, Death Touch** are text only. Their notes say to apply resistance by hand.

### How it works

- **Strike dice rows.** New fields on a row in `DEFINITIONS`: `gate(message, actor, feature)` (an extra condition), `rules` (Tasha's items register for both rules, the item on the sheet is the gate, like Piercer), `weaponType` (no type of its own), `flat` (the proficiency bonus, rolled as `@prof`) and `patron`. `strikeInfo()` now also returns the `formula` to roll. `typeFor()` picks the type: the hit's own, the patron's, the only one, or the Smite-style picker. A Genie with no patron saved is asked for the type on the click.
- **Patron option.** `registerFeatureOption()` asks when the feature is added and has a Details tab dropdown. A new field `askAfterRest: false` skips the question after a rest, because a patron never changes.
- **Damage tags.** `castBonusReasons()` adds a `who: "dice"` reason with a `part` (formula added to the roll) to the first damage roll of a cast; `carriedAlready()` reads the cast's earlier rolls so the next roll offers it again if the player switched the tag off. Alchemical Savant needs acid, fire, poison or healing and is at least +1. Arcane Firearm adds `1d8`, which a Critical Hit doubles like any die in the roll. The focus, the firearm and the Cartographer list can't be checked, so the tag is on and the player clicks it off (owner's choice).
- **Spending a use.** A reason can carry `spend` (the feature's uuid). `spendUses()` runs on `dnd5e.rollDamageV2`, after the roll exists, skips a switched-off tag and spends only when the user owns the item.
- **Resistance.** `RESIST_ROWS` lists each feature with its identifier, damage type and what it covers (weapons, spells by class or identifier, class features). `resistReasons()` adds a tag with `resist: true` and no dice. `applyDice()` and `activeReasons()` keep such a reason, so the same roll property Elemental Adept uses reaches `dnd5e.preCalculateDamage`. That hook no longer checks Elemental Adept's setting, since the property only exists when a reason put it there.
- **Spirit Shroud.** The slot increase is on the concentration effect (`flags.dnd5e.scaling.increase`), so the dice are one d8 per two slot levels above 3rd. The type is asked on the first hit and saved on that effect (flag `shroudType`). It needs concentration and a target within 10 ft when both tokens are known. The "can't regain hit points" half is left to the table.

### Left alone

Guided Precision's Faerie Fire clause, Pull of Death on the Steel Defender and Arcane Jolt's Restorative Energy are manual.

### Fixes after the Foundry run (2026-11-24)

- **F1.** A die the module adds with `rollExtraDamage()` now goes through `inheritFeatureResist()` in `damage-dice.js`. When the die's type matches a `RESIST_ROWS` row with `features: true` and the actor has that feature, the roll carries the ignore-resistance property. Polar Strikes' cold die under a longsword hit was resisted before, since the sword's roll had no cold reason to inherit.
- **F2.** Genie's Wrath uses `isAttackDamage()` as its hit test, so Eldritch Blast and other spell attacks show it. Divine and Primal Strike keep their own tests.
- **F3.** `shroudDice()` reads `flags.dnd5e.scaling` as a plain number (dnd5e 6.1.1 stores 4 for a 7th-level cast). The old `.increase` read was always undefined, and the smoke stub had the same wrong shape. The stub now returns a number, and a 7th-level case checks 3d8.
- **F5.** `carriedAlready()` takes the cast card's id from `castIdOf()`: `message.data.system.origin`, else the `[data-message-id]` card around the click (`config.event.target`), which is where dnd5e's own Damage button gets it. Before, a roll from the card's Damage button had no origin yet, so every roll of the cast offered the once-per-cast tags again.

## 7zzo. Prompt rows from other books (1.2.2)

Built on 2026-11-24. Ships as part of the next release (`module.json` stays 1.2.0). Not checked in Foundry yet.

### What the items hold

Each item was read in its pack (LevelDB copy, classic-level).

- **Effects.** Festering Blast (Poisoned), Inflict Doubt (Disadvantage on D20 Tests through roll-mode changes), Uncertain Footing (Hampered) and Caustic Brew (Covered in Caustic Brew) each have an effect that dnd5e's tray copies onto the target, so the `effect` find (`fromEffect()`) matches them by source item like Searing Smite. Caustic Brew's own save activity carries the 2d4 damage part, so the damage use falls back to it.
- **Areas.** Doomtide (sphere), Spellfire Storm (cylinder) and Grave Ground (four 10 ft squares) are concentration spells whose item target gives dnd5e a template, so they are Regions with `flags.dnd5e.item` and use the `region` find. Cacophonic Shield is a Self emanation like Spirit Guardians and uses the `emanation` find at 10 ft.
- **Later-turn activities.** The PHB keeps those with an empty activation type. These books give them `special` (Festering Blast's Repeat Save and Ongoing Poison Damage, Grave Ground Save, Cacophonic Shield's Save, Elemental Suffusion's Per Turn Save). `promptActivity()` with `trigger` now takes an activity with no activation type first, then one with `special`, then the first of the type. Rows without `trigger` are unchanged.

### The rows

- Festering Blast: damage at the start of the target's turn (the "Ongoing Poison Damage" activity), a Constitution save at its end that ends the effect on a success (`endsOnSave`).
- Inflict Doubt (Wisdom) and Uncertain Footing (Intelligence): the repeat save at the end of the target's turn, ending the effect on a success.
- Caustic Brew: damage at the start of the target's turn. Scraping the acid off is the table's (delete the effect).
- Cacophonic Shield, Doomtide, Spellfire Storm, Grave Ground: the save in the area at turn end (2024) or start (2014), once per turn, and `enters` (1.2.0's entering prompt). Doomtide's moving sphere is not tracked.
- Elemental Suffusion: the `own` find at the start of the caster's turn while concentrating, posting the Per Turn Save at the creatures the presser targets, like Call Lightning.
- No row needed a new `find`. Grave Ground needed one filter, `foes`: `opposed()` skips a creature whose token disposition equals the caster's token on that scene (the same reading as Spirit Guardians). With no caster token on the scene the creature counts.

### Dropping to 0

- **Strength of the Grave** is the Power of Shadow item (derived identifier `power-of-shadow`). Not die outright (`overflow < max hit points`), a use left (`hasUse()`), then a Charisma save against 5 plus the damage rolled on the GM's browser. On a success the hit points become Charisma modifier plus Sorcerer level (at least 1) and the item's use is spent. A failure spends nothing. The item text has no radiant or Critical Hit exception, so the row has none (owner's choice).
- **Unholy Resuscitation** is the Necrotic Husk item (`necrotic-husk`). Same trigger and use check. The press posts the activity's save card with `postBurst()` aimed at creatures within its 30 ft emanation, with `consume` left on so the activity itself sets hit points to twice the Warlock level, adds an Exhaustion level and spends the use. Area placement, concentration and follow-up rolls stay off. The activity's consumption is dnd5e's; if it refuses, the press answers false and nothing is posted.
- Both are ticked once in older worlds by the batch flag `bookDropPromptsAdded`.

### Left alone

Moving Doomtide's sphere, Spellfire Storm's spell-dissipates check and Cacophonic Shield's exempt creatures are manual. Elemental Suffusion's cast-time pulse is the cast card's own save.

### Fix after the Foundry run (2026-11-24)

- **F4.** `postBurst()` passed `consume: true` for Unholy Resuscitation, and dnd5e 6.1.1 runs `config.consume.action ??=` on it, which throws on a boolean. It now passes `consume: { resources: true }`, so the activity still spends its own costs. Death Burst still uses `consume: false` from `freeUse()`. The smoke stub for the activity throws on `consume: true`.

## 7zzn. Speed pass (1.2.1)

**What was measured.** On 2026-11-24 the probe ran in the owner's dfv world as the GM, with RSR's quick rolls and about 60 modules on. It covered 31 greatsword uses with attack and damage (66 chat cards) and six token moves.

| What | Time |
|---|---|
| Our `dnd5e.renderChatMessage` hook (`onRenderChatMessage`) | 0.13 ms a card on average, 1.7 ms at most |
| The RSR `MutationObserver` drawing a row (cloned RSR cards put back in the page) | 0.3 to 0.5 ms a card; 0.03 ms when the card has no RSR section |
| Every other hook of ours, token moves included | under 1 ms each |
| One new card in core (`ui.chat.postOne`, socket message to drawn card) | about 70 ms, 45 of it forced layout |
| Core's chat scroll handler (`#onScrollLog`) after each card | 15 to 30 ms, mostly layout |

So the time goes to Foundry drawing and laying out the chat log, which grows with the number of cards on screen and the page's size (about 11,000 elements). Nothing in the module was worth changing for speed.

**The probe's bugs.** v14's `Hooks.on()` adds each hook name with `Object.defineProperty()` and no `enumerable`, so `Object.entries(Hooks.events)` returned nothing and no hook was ever timed (use `Object.getOwnPropertyNames()`). The Long Animation Frame API hands back `frame.scripts` frozen, so sorting it in place threw and the frame was lost (sort a copy). Only frames without script details reached the report. Both were fixed for the run, then the owner deleted the probe.

**Named handlers.** `guard()` returned an anonymous arrow, so a profiler or the probe listed every wrapped hook of ours as `(...args) => { try {`. It now sets the function's `name` to `crowleys-qol: <label>`. Nothing reads the name, so behaviour is unchanged.

**Reading a profile.** In a browser profile or a future probe, hooks named `crowleys-qol: …` (or `onRenderChatMessage`) are ours. Slow frames whose scripts come from `foundry.mjs`, `socket.io.min.js` or another module's file belong to that code.

## 7zzm. 1.2.0 Foundry run fixes (1.2.0)

Built on 2026-11-23. Ships as part of 1.2.0. Not checked in Foundry again yet. F1 to F8 in "Findings from the Foundry run" in `docs/test-pass-1.2.0.md`.

### Aura of Elemental Shielding's pick (F1)

The Heroes of Faerûn item keeps its five resistance effects on its Apply Resistance activity. dnd5e forces `disabled = false` on every effect linked to an activity (`prepareBaseData()`, dnd5e.mjs 7093), so turning four of them off on the sheet changed nothing the module could read, and allies got all five. The pick now lives in the item flag `flags.crowleys-qol.elementalShielding`, through the same `registerFeatureOption()` as Hunter's Prey: asked when the feature is added and after every rest, with a dropdown on the item's Details tab. The rule lets the paladin change the type at the start of each turn, which the dropdown covers. No pick means no Shielding marker. `onItemChange()` already refreshes the paladin's auras on `updateItem`. The owner chose this over reading the effect the paladin applied from the tray (2026-11-23).

### Empowered Evocation on every ray (F2)

`ChatMessage5e#getAssociatedRolls()` returns the damage messages from dnd5e's registry, not their rolls. `empoweredAlready()` read `options` on each message, found none, and gave every ray the Intelligence modifier. It now reads the messages' rolls through `getRolls()`, which also covers RSR's older layout. The smoke stub returned rolls there, so the tests missed it.

### Life-Giving Force through RSR (F3)

RSR's temporary hit point buttons call `actor.applyTempHP()`, a plain `update()` that names no message, so `dnd5e.preApplyDamage` never ran. `onPreUpdateActor()` now checks a raise in temporary hit points that the update didn't flag itself. `recentLifeGiving()` takes the newest of the last 20 chat messages whose `temphp` rolls total that amount and whose activity is Life-Giving Force, and notes its barbarian. With no match the older note goes, as before. Known limit: a sheet edit of exactly that amount soon after a Life-Giving Force roll is taken for it.

### Ensnaring Strike prompting the ranger (F4)

`sourceItem()` also traces the caster's own "Concentrating" effect back to the spell, so `fromEffect()` gave the ranger a turn-start prompt for their own Ensnaring Strike. It now skips effects with dnd5e's concentrating status (`CONFIG.specialStatusEffects.CONCENTRATING`).

### Banishing Smite and RSR's apply buttons (F5)

RSR applies damage with `applyDamage(damages, { multiplier })`, so `originatingMessage` is missing, and damage applied on another browser never fires `dnd5e.applyDamage` on the active GM's. dnd5e's `preUpdateHP()` puts the hit points before any update into `options.dnd5e.hp`, which reaches every browser with `updateActor`. `onActorUpdate()` on the active GM's browser takes a drop in hit points or temporary hit points, finds the newest of the last 30 chat messages with a Banishing Smite entry waiting on that creature, and runs the same `checkBanish()` as the tray path. The first drop after the failed save counts as the hit's damage, so damage from something else applied first decides it. The GM's note still banishes or brings back by hand.

In Foundry the update's `updateActor` fires before `dnd5e.applyDamage`, so tray damage from another hit would have counted too. `onPreApplyDamage()` notes an actor whose damage names its message (`trayApplying`, cleared in `dnd5e.applyDamage` or after 5 seconds when a hook cancels it), and `onActorUpdate()` leaves that actor to the tray path. The `checking` lock and the outcome leaving `waiting` keep the two paths from checking twice.

### Banishing Smite after a successful save (F6)

A success has nothing to hold, so the definition has `endsOnSave` like Ensnaring Strike, and `endOnSuccess()` ends the paladin's concentration (outcome `savedEnded`). A failed save rerolled to a success ends it in `retract()` too (`rerolledEnded`).

### Pushes recorded as walks (F7)

v14's TokenDocument has no `action` field, so `update({ x, y, action: "displace" })` dropped the key and the push went into the movement record as the creature's own walk. Core takes the action from the movement waypoint (`#preUpdateMovement()`, `Scene#moveTokens()`), so `displace()` in `weapon-masteries.js` calls `TokenDocument#move({ x, y, action: "fall", ...flags })`; the extra keys go into the same update.

The first fix used the action `displace`. The Foundry recheck (2026-11-23) showed it is recorded correctly but is a teleport (`CONFIG.Token.movement.actions.displace.teleport` is true), so the token jumped whatever animation option was passed (`speedMultiplier: 1`, `movementSpeed`, none). `walk` and its kin are measured, and `blink` is also a teleport. `fall` has `teleport: false` and `measure: false`; in Foundry it slides and costs no movement, so pushes use it, still with `animation: { speedMultiplier: 1 }`. The record now says `fall`, and the movement watcher sees a pushed creature's passed squares like any other path. A refused move returns false, and `pushToken()` then reports 0 spaces. `pushToken()` and `pushBack()` both use it, so Push, Forceful Blow, Repelling Blast, Crusher, Open Hand, Thunderous Smite and Marid's Surge are all forced movement. Entry prompts still fire for a creature pushed into an area.

### Apply anyway and the token HUD (F8)

Core's `toggleStatusEffect()` looks only for the status's fixed `_id` when the status has one. `onApplyAnyway()` recreated the refused effect without an id, so the HUD couldn't turn it off. `statusId()` now gives the new effect `CONFIG.statusEffects[status]._id` with `keepId`, when the refused effect was that condition alone and the creature has no effect with that id yet.

### Tests

16 smoke checks: Empowered Evocation on every ray, the Shielding flag, RSR temporary hit points, the caster's own concentration in a turn prompt, hit point drops with no message (healing, a second hook, another browser, too healthy, tray damage from another hit), a successful save ending the concentration, Push through `move()`, Apply anyway's fixed id. 994 of 994.

## 7zzl. Banishing Smite after the hit's damage (1.2.0)

Built on 2026-11-22. Ships as part of 1.2.0. Not checked in Foundry yet. R9 in `docs/test-pass-1.2.0.md`, which the owner first kept as designed and then asked to fix.

Banishing Smite banishes only "if that attack reduces the target to 50 Hit Points or fewer". The check read `hp.value` when the failed save landed, and with `smiteAutoSaves` the GM rolls that save right after the dice go into the hit, before anyone applies the damage card. A 70 HP creature hit for 30 was called too healthy.

A failed save at 50 HP or fewer still banishes at once, which covers damage applied before the save. Above 50 the outcome is `waiting` and the GM's note says it waits for the hit's damage. dnd5e passes the damage message as `options.originatingMessage` when its tray applies damage (`ChatMessage5e` damage application, dnd5e.mjs 57108) and fires `dnd5e.applyDamage` after the update on the browser that applied it. `onDamageApplied()` listens on the active GM's browser. Damage from that hit landing on a waiting creature checks again: at 50 or fewer it banishes, otherwise it marks the outcome `tooHealthy` and ends the paladin's concentration (as N5 did at save time). The GM's note is rewritten either way and its button still banishes or brings back by hand. A save rerolled to a success while waiting goes through `retract()` like the other failures, so the later damage finds nothing waiting.

Limits: damage applied on a player's browser isn't heard by the GM's, and damage applied before a save that leaves the creature above 50 waits for damage that already happened. The GM's note covers both. The concentration stays while the creature waits.

## 7zzk. 1.2.0 test pass risks and nits (1.2.0)

Built on 2026-11-22. Ships as part of 1.2.0. Not checked in Foundry yet. After the bug fixes in 7zzj the owner picked R1 to R8 and N1 to N8 from `docs/test-pass-1.2.0.md`. R9 (Banishing Smite reads hit points before the damage) stayed as it was until 7zzl.

### Smite requests in combat (R1)

The smite GM queries trust the used entry on the damage message, which its author can edit, so a typed entry could get Stunned or Banished applied without a slot. In combat a real cast always marks the turn (`markUsedThisTurn(actor, "divineSmiteTurn")`) right after spending, so `openRequest()` refuses when the caster's flag isn't this turn's key. The flag sits on the caster, which the player owns, so this narrows the hole without closing it: a forged entry now also uses up the turn's smite. Outside combat there is no turn key and nothing changes.

### Gridless entering (R2)

Foundry adds in-between squares with `grid.getDirectPath()`, which on a gridless scene returns only the two ends. `movePath()` now takes the token and, on a gridless scene, adds a point every half grid space along each segment (`withSteps()`, at most 200 per segment). Teleport actions get none, as on a grid.

### Aura of Alacrity on the move (R3)

Entering used to be seen only at an aura refresh, by comparing who stood inside with the last refresh. `onMoveAlacrity()` is a `registerMoveWatcher()` watcher: a move whose path comes within the paladin's aura reach (`firstEntry()` with `withinFeetAt()`) grants Alacrity, and a paladin whose path brings the aura to an ally grants it to the ally. Grants run on the marker queue, and the once-per-turn key keeps the refresh from granting again. `aurasAroundToken()` uses the new `auraActive()`, and `auraReach()` is exported for this.

### Rage end and token actors (R4), the deletion key (N1), the sheet edit (N8)

`token.actor` on an unlinked token builds its token actor. `flaggedBy()` reads the flag from the token's raw changes (`_source.delta.flags`) first, so only a token that carries it is built. The `-=` deletion key is deprecated in v14 (logs a warning, removed in v16), so `forget()` returns `foundry.data.operators.ForcedDeletion`. A `preUpdateActor` listener drops the note when temporary hit points go up in an update that doesn't touch the note, so a value typed on the sheet no longer vanishes at the next Rage end. `applyDamage()` writes or drops the note in its own update, which the listener leaves alone.

### Smite effect durations (R5)

dnd5e's effects tray gives an effect with no expiry and no duration of its own the activity's duration (`Activity#getAppliedEffectChanges()`). `placeEffects()` does the same, so Blinding, Searing and Wrathful Smite's effects last the spell's minute even with the turn prompts off. Staggering Smite keeps its own "until the end of your next turn".

### GM-side claims (R6)

`featureMark` and `layOnHandsPoison` kept their "already done" flag only on the player's usage card, which its author can clear. Both now also remember the card id on the GM's browser (`claimedCards`). A reload forgets it, and a new usage message made by hand is still accepted, since spending the feature's use can't be checked from the card.

### Nits

- N2: entry prompts from one move merge by spell and cast level, so a Spirit Guardians caster who reaches several creatures gets one prompt and one save card.
- N3: Divine Smite is found with `spellItem()`, which skips the copy a Cast activity keeps.
- N4: Assassinate reads core's `Combatant#roundJoined` (the round a combatant was added to a started combat): a creature counts during the round it joined until its turn comes. Round 1 is unchanged.
- N5: Banishing Smite on a creature above 50 HP ends the paladin's concentration on it. "Banish anyway" begins it again through `concentrate()`, and "Bring back" ends it.
- N6: a player's Vow of Enmity always goes through the GM's `featureMark` query, whose browser can end the older vow on any creature. With no GM connected it is placed directly as before.
- N7: each `payOptions()` spend reads the slot or use count when it spends.

## 7zzj. 1.2.0 test pass fixes (1.2.0)

Built on 2026-11-22. Ships as part of 1.2.0, and `module.json` stays at 1.1.0 until release. Not checked in Foundry yet. The code review in `docs/test-pass-1.2.0.md` found five bugs (B1 to B5) in 1.1.1 to 1.2.0. Its risks and nits were left for the owner to pick, apart from N11, the missing smoke cases for `featureMark`.

### Elemental Smite and the PHB Channel Divinity (B1)

The Heroes of Faerûn Elemental Smite activities spend uses of an item they name `channel-divinity`. The PHB 3.0.0 paladin's Channel Divinity is `channel-divinity-paladin` (the cleric's is `channel-divinity-cleric`). When an item is added, dnd5e swaps an identifier target for an item id only if it finds an item with that identifier, so the target stayed `channel-divinity`, `findLinkedItem()` found nothing and the dropdown never showed. `channelDivinity()` now asks `findLinkedItem()` with `channel-divinity-paladin` as its fallback, then looks for a plain `channel-divinity` (homebrew or older items). The smoke test had used an item identified `channel-divinity`, so it passed. It now uses the real identifier and checks the plain one too.

### Effects that run out in combat (B2, B3)

Foundry v14's `CONFIG.ActiveEffect.expiryAction` is `"update"`: an effect whose duration runs out gets `duration.expired: true` and stays on the actor, switched off through `isSuppressed`. dnd5e 6.1.1 deletes it only when the actor is out of combat or leaves the combat. Inside a fight, last turn's mark is still there.

Multiattack Defense skipped an attacker who already carried a mark from that ranger, and the check only looked at `disabled`. From the second round the expired mark blocked every new one. `isLiveMarkFrom()` adds `effect.active !== false` and `!duration.expired`, the test `marksOn()` uses. `createFeatureMark()` already deletes the old mark before making the new one.

Aura of Alacrity restarts its effect with `existing.update(data)`. The new duration had no `expired` key, so the update kept `expired: true` and the +10 ft stayed off after the first grant. `grantAlacrity()` sets `expired: false`, as Shield and Heat Metal already did.

### Feinting Attack's own roll (B4)

The PHB Feinting Attack activity is a damage activity. After any use dnd5e calls `_triggerSubsequentActions()` unless `usageConfig.subsequentActions` is false, and for damage that opens a damage roll. With RSR quick rolls on, RSR sets `subsequentActions` false itself and rolls the damage from its own card flag `rsreforged.quickRoll` once the use is done (`runNativeUsage()` returns early without that flag). Either way the feint posted the die as a damage card, and the Maneuver button added it again on the hit.

`quietFeint()` sets `subsequentActions: false` and turns the card's `quickRoll` off, only for Feinting Attack and only while its Condition Rule is on, so the die is rolled once, into the hit. It is registered on `ready` to run after RSR's init-time `dnd5e.preUseActivity` hook, which writes that flag (the reason `keepQuiet()` in `card-rolls.js` waits too). It relies on RSR's flag name, which `quickRolled()` already reads. With the rule off the PHB activity rolls as before.

### Ensnaring Strike after a reroll (B5)

A success on the first save against Ensnaring Strike ends the spell through `endOnSuccess()`. A failure later turned into a success went through `retract()`, which took the Restrained effect back and left the ranger concentrating on a spell that had ended. `retract()` now calls `endOnSuccess()` for a spell whose definition has `endsOnSave`, and records the outcome as `rerolledEnded`.

## 7zzi. Movement tracking: entering an area (1.2.0)

Built on 2026-11-22. Not checked in Foundry yet. 2024 only. The last release of the road to 1.2.0 (`docs/roadmap-plan.md`). The plan also had opportunity attack prompts, Polearm Master's Reactive Strike and Sentinel. The owner put those aside for now (2026-11-22), so 1.2.0 is the shared movement code and area saves on entering.

### What was missing

Every 2024 area spell the turn prompts cover says a creature also saves (or takes the damage) when it enters the area, and most add "a creature makes this save only once per turn". The turn prompts only fired at a turn's start or end. A creature that walked through Spirit Guardians or into Moonbeam on its turn got nothing until its turn ended there, and one that walked through and out got nothing at all. dnd5e 6 places the area as a Region but runs no behavior on entering.

### What Foundry v14 gives

Read in `client/documents/token.mjs`, `client/canvas/layers/tokens.mjs` and `client/documents/combat.mjs`:

- Every move fires `moveToken(document, movement, operation, user)` on every browser (`#onUpdateOperationMovement`), after the token's data is saved. The server passes `operation._movement` along, since other browsers animate from it.
- `movement.origin` is where the move started and `movement.passed.waypoints` every square it passed, with in-between squares added (`getCompleteMovementPath()`). Each waypoint names its `action`: `walk`, `fly` and the rest, `blink` (teleport), `displace` (forced) or dnd5e's `fall`.
- `movement.method` is `dragging`, `keyboard`, `api`, `config`, `hud`, `paste` or `undo`. Ctrl+Z (`TokenLayer#storeHistory()` saves a displace back to the origin with method `"undo"`) and `TokenDocument#revertRecordedMovement()` both arrive as `"undo"`, with a new movement id.
- `movement.recorded` is true when Foundry keeps the move in the token's `_movementHistory`: only for a combatant in a started combat (`_shouldRecordMovementHistory()`). `movement.history.recorded.waypoints` is the record before the move. An undo puts the record back to what it was before the undone move. The record is wiped at each turn start (`clearMovementHistories()`, with `noHook`, so no `moveToken` fires).

### movement.js

- One `moveToken` listener, on the active GM's browser only. It reads token data (`_source`, `testInsideRegion(region, waypoint)`, occupied squares at a waypoint), never the canvas, so it works while the GM views another scene.
- The combat comes from `game.combats` (`combatOfToken()`, `combatantOf()`): a started combat with a combatant for this token on its scene. Foundry's `TokenDocument#combatant` reads only `game.combat`, the encounter this browser is viewing, which on the GM's browser may be another one.
- `gapAt()` starts from the token's whole saved data and swaps in the spot's position fields. `getOccupiedGridSpaceOffsets()` falls back to the live (animated) document for any field left out.
- Only recorded moves count, never a paste. Prompts therefore happen in a started combat, for tokens in the tracker, which is also what makes undo work.
- Watchers registered with `registerMoveWatcher()` get `{ token, movement, path, combat }`. `path` is `[origin, ...passed.waypoints]`. `firstEntry(path, inside)` finds the first square that is inside after one that wasn't, so a creature that walks in and out again in one drag still counts. The module never adds up feet: distance spent stays with Foundry's and dnd5e's ruler.
- `moveStamp()` goes on every note a move raises, as `flags.crowleys-qol.moved`: the mover's token, combat, round, turn, the combatant whose turn it is, how many waypoints the mover's record held before the move (`before`), and `flag`, the key of the note's prompt data.
- **Undo** (`takeBack()`): when an `"undo"` move comes in, the GM looks at that mover's notes from this turn. A note whose `before` is at least the record's length now came from a move that is gone. It is crossed out with "Taken back: X's move was undone.", flagged `takenBack` and marked `done`, so its button is refused. A note someone already pressed says the move was undone after it ran; the save card stays. A move undone after the turn changed leaves notes from the old turn alone. Comparing lengths instead of movement ids covers the tracker's revert, which can undo several moves at once.
- **Dragged back by hand** is a new move that lengthens the record, so its prompts stay. The owner's main worry was a tracker that counts moving back two squares as 10 more feet. Nothing is counted here.

### Entering an area

- Rows with `enters: true`: Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire, Cloud of Daggers, Black Tentacles, Wall of Thorns (its Traversal Save, through `trigger`), Insect Plague, and three new rows.
- New rows (owner's choice, 2026-11-22): Web and Sleet Storm (a save on entering and at the start of a turn in the area) and Jallarzi's Storm of Radiance (entering and the end of a turn). All three are concentration spells, so `spellRegions()` finds their regions like the others. Ticked once in older worlds by the batch flag `movePromptsAdded`. Grease and Zone of Truth were left out: no concentration, so their area needs another way to be found.
- Region rows: the path is tested square by square with `TokenDocument#testInsideRegion(region, waypoint)`. Wall of Fire's entry counts only inside the wall, as its text says; its 10 ft band is still turn end only.
- Spirit Guardians (`find: "emanation"`): entering means coming within 15 ft of a concentrating caster's token not on the mover's side, measured with `withinFeetAt()` from each square of the path. The spell also triggers when "the Emanation enters a creature's space", so a moving caster raises a prompt (owner's choice, 2026-11-22) for each creature not on its side that comes within 15 ft ("Cleric moved Spirit Guardians onto Orc."). Moonbeam or Cloudkill moved by dragging their region has no creature path and raises nothing.
- Teleports and pushes count. A creature pushed or teleported into an area has entered it, and the two ends of the move are enough for `firstEntry()`.
- **Once per turn**: an entry prompt is skipped when one for that spell and creature was posted this turn and not taken back (`enteredThisTurn()`, keyed by the combatant whose turn it is). For rows with `oncePerTurn` (the spells that say so), the turn-end prompt also leaves out a creature that entered on that turn. A creature pushed in on someone else's turn still saves at the end of its own.
- The note is a turn prompt with timing `"enter"`, so the existing button and GM query `turnPrompt` run it: the save card for that creature with nothing spent, or the GM's roll with `turnPromptsAutoSaves`. The handler refuses an entry prompt while `turnPromptsOnEnter` is off. `alreadyPosted()` ignores a taken-back prompt, so walking in again after an undo prompts again.
- Setting `turnPromptsOnEnter` (on, Areas tab).

### What was checked and set aside

- Disengage: dnd5e has no Disengaged status. Step of the Wind applies dnd5e's "Disengaged" effect (`Compendium.dnd5e.effects.ActiveEffect.DovP6Uo8YmIohHeK`); Cunning Action's Disengage activity applies nothing. It only matters for opportunity attacks, which wait.
- Mobile is not in the 2024 PHB. Speedy gives opportunity attacks Disadvantage instead.
- Polearm Master's Reactive Strike is a reaction attack, not an Opportunity Attack, so Sentinel's Halt wouldn't follow it. The PHB "Halted" effect ends at the creature's next turn start, while the rule says the rest of the current turn. Notes for when these come back.

### Known limits

- Outside a started combat, or for a token not in the tracker, nothing is prompted.
- Elevation is not measured, like the rest of the module's distances.
- On a gridless scene the path is the waypoints the player placed, so a straight drag across a small area between two waypoints can miss it.
- The test list asks for a console check that the GM's browser gets the whole path when a player drags.

### Tests

36 smoke checks (section 31 of `tools/smoke.mjs`, and the turn prompt count): the setting and tab, the combat lookup, `firstEntry()`, `movePath()`, `gapAt()`, entering Moonbeam, the note's stamp, once per turn, undo (taking a prompt back, a later undo leaving it, a pressed note, dragging back by hand), forged notes, the setting off, unrecorded moves, a player's browser, 2014 rules, the turn-end skip after entering, Spirit Guardians both ways, Wall of Fire's band, a push into Moonbeam, and the language keys.

## 7zzh. Smite and strike spells (1.1.5)

Built on 2026-11-22. Not checked in Foundry yet. 2024 only. The fifth release of the road to 1.2.0 (`docs/roadmap-plan.md`).

### What was missing

Every item was read from the PHB 3.0.0 `spells` pack before building:

| Spell | Activities in the item | Left to the table |
|---|---|---|
| Divine Smite | "Cast" (2d8) and "Unholy Creature Damage" (3d8), both damage | Already built in 0.4.0 |
| Searing Smite (1) | damage 1d6 fire with the "Seared" effect, and a "Start of Turn Save" (Con, 1d6 fire) | the damage is its own card, Seared needs a tray click |
| Thunderous Smite (1) | damage 2d6 thunder, "Save vs. Push" (Str) with a Prone effect | the push and Prone |
| Wrathful Smite (1) | damage 1d6 necrotic, "Frightened Save" (Wis) with a Frightened effect | the repeat save at the end of each turn |
| Shining Smite (2) | damage 2d6 radiant with the "Shining" effect (Invisible immunity, `marked`), concentration | Seared's problem; `marks.js` already reads the effect |
| Blinding Smite (3) | damage 3d8 radiant with the "Blinded" effect, and an "End of Turn Save" (Con) | the repeat save |
| Staggering Smite (4) | damage 4d6 psychic, "Stun Save" (Wis) with no effect at all | Stunned until the end of the caster's next turn |
| Banishing Smite (5) | damage 5d10 force (no scaling), "Banishment Save" (Cha) with "Banished" (`incapacitated`), concentration | the 50 Hit Points rule |
| Ensnaring Strike (1, ranger) | a save (Str) with "Ensnared" (`restrained`) and a stray 1d6 damage part, plus "Start of Turn Damage" 1d6, concentration | no dice on the hit; the save, Large Advantage, the turn damage |
| Hail of Thorns (1, ranger) | one save (Dex, 1d10 piercing, half on a success) with a 5 ft radius template | no dice on the hit; the creatures within 5 ft |

Two data errors are worked around: Staggering Smite's damage activity says `concentration: true` (the spell has no concentration property, and the item's property is what counts), and Ensnaring Strike's save carries a damage part that the rules give only at the start of a turn (the GM-rolled path never rolls it).

### One Smite icon

- The owner chose one icon (2026-11-22). `divine-smite.js` keeps the modifier id `divineSmite`, so markers on messages from 0.4.0 still draw, and an old entry with no `spell` or `type` reads as radiant.
- The icon shows under a melee weapon hit (`isMeleeWeaponHit()`) while the paladin has Divine Smite with a way to pay (setting `divineSmiteEnabled`), or at least one smite spell (setting `smiteSpellsEnabled`). A smite spell counts when it is a `spell` item (not a `cachedFor` copy), prepared (Shield's rule: a character's spell whose method prepares must have `prepared > 0`), its step activity exists (`stepActivity()`), its damage activity has dice, and a slot of its level or higher, a Pact Magic slot of that level or its own use is left (`payOptions()`).
- The picker (`pickCast()`) has a spell list, then the slot list of that spell with the dice for each slot. Every spell's slot rows are in the form from the start and the others are hidden, so the button's callback reads one form whatever the render step did. Divine Smite keeps its Fiend or Undead box. A spell that would end the paladin's current concentration says so.
- Wrathful Smite's PHB item already works alone, and the 2026-11-10 list dropped it. The owner put it in the picker anyway, so every smite works the same way.

### The cast on the hit

`castOnHit()` runs on the player's browser:

1. The creature hit (`struckToken()`) is needed for every spell, so the player is warned before anything is spent.
2. The dice come from the spell's own damage activity, `part.scaledFormula(slot level - spell level)`, so a world's edited item is respected. They go into the hit with `rollExtraDamage()` and `addRollToMessage()`, which double them on a Critical Hit like the weapon's dice. Ensnaring Strike and Hail of Thorns add no dice.
3. The slot is spent after the roll is saved.
4. `divineSmiteTurn` is set. All three icons share it, since a Bonus Action spell is once per turn.
5. Shining Smite, Banishing Smite and Ensnaring Strike begin concentration through `actor.beginConcentrating()` with `flags.dnd5e.scaling`, after ending the oldest concentration when the paladin is at the limit, as dnd5e's own cast does in `activity.use()`. dnd5e's `createConcentrationEffectData()` throws for an activity whose duration has no concentration (Banishing's save activity overrides its duration without it), so the activity is picked by `duration.concentration`. A throw is caught with a warning, since the slot is already spent and the effect or save should still follow. Casting through `activity.use()` was left out as a risk: RSR's quick roll might roll the damage activity as a second card. That wasn't checked in RSR's code.
6. Then the spell's step: place an effect, start a save, or post Hail of Thorns' card.

### Effects and saves

- **Placed with no save** (Searing, Shining, Blinding, Dao's Crush): GM query `smiteEffect`. The handler takes only a message id and a token uuid. It checks the setting, that the sender owns the damage roll's speaker, that the message has an open entry for a `place` step (`openEntry()`), that the actor has the spell, and that the token is one of the hit's saved targets (`requestedToken()`). It marks the entry `rolling` first, then copies the activity's effects like dnd5e's tray (`placeEffects()`).
- **`placeEffects()`** reads each effect profile through `profileEffect()` and sets `system.origin.activity`, `_stats.duplicateSource` or `compendiumSource`, `flags.dnd5e.scaling` and `spellLevel` (the turn prompts scale from these), `flags.dnd5e.dependentOn` with the caster's concentration effect (dnd5e then deletes it when concentration ends), and our flags `smite`, `by` and `smiteFrom`. A copy of the same spell from the same caster, or the tray's copy, is replaced. The cast level comes from the entry, which the player can edit, so the GM side clamps it between the spell's level and 9 (`castLevel()`).
- **Saves** (Thunderous, Wrathful, Staggering, Banishing, Ensnaring, Marid's Surge): with `smiteAutoSaves` (or `strikeAutoSaves` for Ensnaring) the GM query `smiteSave` rolls each save with `saveLink()` and applies a failure. Otherwise the save card is posted with `useQuietly()` and `freeUse()` at the slot's level (`usage.spell.slot`), carrying `flags.crowleys-qol.smiteFrom` and the concentration id, and the active GM applies the result when a save is rolled from it, once per creature (card flag `smiteDone`). This is the pattern of `maneuvers.js` and `stunning-strike.js`.
- **Outcomes** (`applyOutcome()`): Thunderous pushes 10 ft with `pushToken()` and places its Prone; Staggering builds a Stunned effect until the end of the paladin's next turn (`untilYourNextTurn(actor, "turnEnd")`), since the item has none; the others copy the save activity's effect.
- **Banishing Smite**: the 50 Hit Points rule is read when the save result comes in (owner's choice; 7zzl later moved the check to after the hit's damage). Above 50 nothing is placed; at 50 or fewer Banished is placed. Either way the GMs get a whispered note with a button (Banish anyway, or Bring back), honoured only when a GM clicks a note a GM wrote. With `smiteAutoSaves` on, the save is rolled right after the click, before anyone has applied the hit's damage, so it usually reads the hit points from before the hit. The note's button is the fix.
- **Ensnaring Strike**: a Large or larger creature has Advantage. `strikeSaveReasons()` adds a tag from the card (`system.origin`) or from the GM's save link, called from the save branch of `onPreRoll()` in `advantage.js`. A success ends the spell, so `endOnSuccess()` ends the ranger's concentration on it (outcome `savedEnded`).
- **Rerolled saves**: Countercharm or Indomitable turning a failure into a success takes the outcome back (`retract()`): the effects flagged with that damage message and spell come off, and a push goes back through `pushBack()`.

### Hail of Thorns and Ensnaring Strike

The owner gave the ranger spells their own icon (`strike-spells.js`, setting `strikeSpellsEnabled`, Ranger tab). Ensnaring Strike follows any weapon hit except an Unarmed Strike (dnd5e keeps it as a weapon item; the 2024 rules don't count it as a weapon). Hail of Thorns follows a hit with a Ranged weapon (`simpleR` or `martialR`, so a thrown dagger doesn't count). Hail's card names the creature hit and every visible creature within 5 ft of it (the ranger too, if close), with no template.

With `strikeAutoSaves`, `smiteAreaSaves` has the GM roll each save from the card, after checking that every creature the card names is the hit's saved target or within 5 ft of it (the card is the player's to edit). `system.origin` is the card, so its damage tray halves on a success. The player's browser then rolls the card's damage, unless RSR already did.

### Elemental Smite (Heroes of Faerûn)

The owner added it to 1.1.5. With a Channel Divinity use left, the picker shows a dropdown under Divine Smite. Activities are found by type: `check` is Dao's Crush, `utility` Djinni's Escape, `damage` Efreeti's Fury, `save` Marid's Surge.

- Dao's Crush places "Crushed" (Grappled and Restrained) on the target through `smiteEffect`, with no card.
- Djinni's Escape copies "Semi-Incorporeal Form" onto the paladin until the end of their next turn. The teleport is moved by hand.
- Efreeti's Fury adds 2d4 fire to the hit and posts a 2d4 fire damage card for the one other creature the player targets within 30 ft (the player's current targets, so target it before clicking).
- Marid's Surge saves for the target and the creatures the player targets within 10 ft of the paladin, with Thunderous's push and Prone at 15 ft. The GM side refuses any creature that is neither the hit's target nor within 10 ft.
- Channel Divinity is spent after the entry is saved.

### Turn prompts

Three new rows (owner's choice), ticked once in older worlds by the batch flag `smitePromptsAdded`: Blinding Smite (end of turn, Con save), Wrathful Smite (end of turn, Wis save) and Ensnaring Strike (start of turn, the "Start of Turn Damage" activity, `trigger: true`). All find the creature by an effect whose source item is the spell (`find: "effect"`, Searing's pattern), so they only fire while the creature is still Blinded, Frightened or Restrained.

Rows with `endsOnSave` (Searing, Blinding, Wrathful) end the spell on a success. `postSave()` puts `flags.crowleys-qol.turnPromptKey` on the card, and `endOnSave()` on the active GM's browser deletes the saver's effects from that spell when a save from a GM-written card with that flag meets the DC, on creation or after a reroll. Setting `turnPromptsEndOnSave` (on; the owner asked for it to be optional).

### Tests

69 new smoke checks (section 30 of `tools/smoke.mjs`, and the turn prompt count): the settings and tabs, which spells the icons list, `payOptions()`, the dice, the picker, Searing's placed effect, every `smiteEffect` and `smiteSave` refusal, a forged cast level, concentration and `dependentOn`, the card path and its once-per-creature rule, rerolls taking an outcome back, Staggering's Stunned, Banishing's note, the ranger icon, Large Advantage, Hail's 5 ft targets and `smiteAreaSaves`, Elemental Smite's options, the Blinding prompt row, and `endOnSave()`.

## 7zzg. Sheet upkeep (1.1.4)

Built on 2026-11-22. Not checked in Foundry yet. 2024 only. The fourth release of the road to 1.2.0 (`docs/roadmap-plan.md`). Four small fixes, each with its own setting.

### What was missing

The items were read from the PHB 3.0.0 `classes` pack before building:

| Feature | Item | What it does in Foundry |
|---|---|---|
| Lay on Hands | `lay-on-hands`, a heal activity and a utility activity "Remove Poison" (`K6UeXQwTyDHWvis8`) | the utility activity spends 5 points of the pool and does nothing else |
| Vitality of the Tree | `vitality-of-the-tree`, heal activities "Vitality Surge" (target self) and "Life-Giving Force" (target creature), both temporary hit points | nothing takes the temporary hit points away when Rage ends |
| Mindless Rage | `mindless-rage`, a utility activity "Apply" and a disabled transfer effect with `charmed` and `frightened` on `system.traits.ci.value`, 10 minutes | the player has to use the activity by hand, and an existing Charmed or Frightened stays (dnd5e only silences it while the immunity is on) |
| Arcane Recovery | `arcane-recovery`, utility activity "Recover" (activation `shortRest`, one item use) | the Foundry note on the item says to adjust the slots by hand |
| Natural Recovery | `natural-recovery`, "Cast Spell" and "Recover Spell Slots" (activation `shortRest`, one activity use) | same note |

### Lay on Hands

- `isRemovePoison()` matches the activity by item identifier, type `utility` and the activity id or a name containing "poison", so a PHB 2.2.0 item is found too.
- `dnd5e.preUseActivity` refuses two or more targeted tokens before dnd5e spends the 5 points. With no target the paladin is cured, with one target that creature (owner's choice, 2026-11-22).
- `dnd5e.postUseActivity` runs on the paladin's player's browser. A creature that player owns is cured directly. Any other goes through the GM query `layOnHandsPoison`, which checks that the setting is on, the message is a `usage` card under ten minutes old and not already used (flag `layOnHandsDone`), its activity is a Remove Poison of the paladin's own item, the sender owns the paladin, and the token is one of the card's saved targets (or the card saved none, since dnd5e doesn't save targets on every utility card). It sets the flag first, then cures, so one use cures once.
- `dropStatuses()` in `util.js` removes the status. An effect with only that status is deleted; one with other statuses keeps them. Touch range is left to the table, as for the Lay on Hands heal.

### Rage upkeep

Both Barbarian features need to know when Rage starts and ends, so they share `rage-upkeep.js`.

- A Rage effect is any effect whose source item (`sourceItem()` in `marks.js`) has the identifier `rage`, whether the applied copy on the actor or the item's own effect. Only the active GM's browser acts. Rage is on while the effect is not disabled and `duration.expired` is false. Foundry v14 sets `duration.expired` on an effect that runs out in combat and leaves it on the actor, so `raging()` in `damage-prompts.js` (which only reads `disabled`) can still see an expired Rage as on. `isRaging()` here reads both. Starting is a `createActiveEffect`, or an update that turns `disabled` or `duration.expired` back off. Ending is a `deleteActiveEffect`, or an update that turns them on. Another running Rage effect keeps the Rage going (`isRaging(actor, except)`).
- **Mindless Rage.** On start, Charmed and Frightened effects are removed first (`dropStatuses()`), then a "Mindless Rage" effect is created on the barbarian with `charmed` and `frightened` added to `system.traits.ci.value` (flag `mindlessRage`, no duration, ends with the Rage). The changes are written out instead of copied from the item's effect, a disabled transfer effect with a 10 minute duration that suits a manual use and not a Rage. `wardAgainst()` in `aura-marker.js` also finds this effect, so a new Charmed or Frightened effect is refused with the Courage and Devotion chat line and its Apply anyway button (owner's choice, 2026-11-22). Apply anyway creates the effect with a priority 100 `subtract`, which still wins over the effect's `add`. On end the effect is removed whatever the settings say, so turning the setting off mid-Rage still cleans up.
- **Vitality of the Tree.** dnd5e's `applyDamage()` runs `dnd5e.preApplyDamage(actor, amount, updates, options)` with the pending `updates` and the tray's message in `options.originatingMessage` (or `options.origin`). When `updates["system.attributes.hp.temp"]` is larger than the actor's current temporary hit points, the grant took effect. If the message's activity is a Life-Giving Force (`isLifeGiving()`: a heal activity of `vitality-of-the-tree` that isn't named Surge and doesn't target self), `flags.crowleys-qol.lifeGiving = { by: barbarian uuid }` is added to those same updates. A larger grant from anything else drops the flag, since temporary hit points don't stack and the old ones are gone. On Rage end `vanishTemporary()` goes through world actors and unlinked tokens, sets temporary hit points to 0 on each one flagged by that barbarian, clears the flag and tells the GM. Damage that already ate the points leaves nothing to lose.
- Limits: a temporary hit point edit on the sheet isn't seen (only `applyDamage()` is; 1.2.0 later added a `preUpdateActor` check), a second Life-Giving Force from another barbarian replaces the note, and a GM must be connected when the Rage ends.

### Arcane Recovery and Natural Recovery

- One picker for both (owner's choice). `recoveryOf()` finds the activity by item identifier and type `utility`, with activation `shortRest` or a name containing "recover" but not "cast", so Natural Recovery's Cast Spell is left alone. The class for the budget is `wizard` or `druid`; `recoveryBudget()` is `ceil(levels / 2)` from `actor.classes.<id>.system.levels`.
- `expendedSlots()` reads `system.spells.spell1` to `spell5`: `max - value`. Slots of level 6 and up are never offered. Pact Magic slots are left out (the picker is for leveled slots, and the PHB item says "spell slots").
- `dnd5e.preUseActivity` refuses with a warning, before anything is spent, when the class has no levels or no slot is expended.
- `dnd5e.postUseActivity` opens `pickSlots()`: a `DialogV2` with a number box for each level that has an expended slot, a running total and a Restore button that stays off while the total is zero or over the budget (`render` callback). The button's callback reads the boxes. `checkPick()` then validates the answer again (whole numbers, each count within what is expended, total within the budget), so a tampered dialog restores nothing. The slots go back with one `actor.update()`, and a chat line names what came back.
- A cancel, an empty pick or an invalid pick gives the use back (owner's choice): `refundUse()` reads the activity's consumption targets, with `changeSpent()` for `itemUses` and `activity.update({ "uses.spent": ... })` for `activityUses`. Nothing is given back when the use config says `consume: false`, since nothing was spent.

### Tests

60 new smoke checks (section 29 of `tools/smoke.mjs`): the settings and tabs, the activity matching, targets and `preUseActivity` refusals, the GM query refusals, the budget table, `checkPick()`, the picker, the refund paths, every Rage start and end path, the refusal line, and the temporary hit point notes.

## 7zzf. Paladin auras at level 7 (1.1.3)

Built on 2026-11-22. Not checked in Foundry yet. 2024 only. The third release of the road to 1.2.0 (`docs/roadmap-plan.md`). Aura of Elemental Shielding from Heroes of Faerûn joined at the owner's request ("Other official books count too" in CLAUDE.md, pick 2 of `docs/other-books-audit.md`).

### What was missing

The items were read from the packs before building (PHB 3.0.0 `classes`, Heroes of Faerûn `options`):

| Feature | Item | What it does in Foundry |
|---|---|---|
| Aura of Devotion (Devotion 7) | feat, no activities, effect "Devoted" (`system.traits.ci.value` add `charmed`, not transfer) | the Foundry note says it is for tracking and is never applied |
| Aura of Warding (Ancients 7) | transfer effect with Necrotic, Psychic and Radiant on `system.traits.dr.value`, a "Grant Resistances" utility activity | the paladin has the resistances, allies only if someone applies the effect by hand |
| Aura of Alacrity (Glory 7) | transfer effect "Alacrity" (`system.attributes.movement.bonus` +10) | the paladin's own Speed only |
| Aura of Elemental Shielding (Noble Genies 7) | five disabled transfer effects, one per type (Acid, Cold, Fire, Lightning, Thunder), and a utility activity | the player turns one effect on for the paladin; allies get nothing |

### What changed

- `aura-marker.js` has three new marker kinds on the same queue and refresh as Protection and Courage: `devotion`, `warding` and `shielding`. `WARDS` lists each with its feature identifier, its setting and the changes the marker carries. Devotion adds `charmed` to `system.traits.ci.value`, Warding adds the three types to `system.traits.dr.value`, Shielding adds the types the paladin turned on.
- Shielding first read the choice from the paladin's own item: every enabled effect whose change puts one of the five types on `system.traits.dr.value` (`shieldTypes()`). That changed in 1.2.0 (F1, 7zzm): dnd5e keeps those effects enabled, so the type is now the item flag `elementalShielding`. An effect change on that item refreshes the scene (`onEffectChange()` looks at an Item parent too). Two genie paladins with different choices give both types. The marker's `auraKey` holds the types, so a new choice rewrites it.
- These three markers are the feature, so they don't wait for *Paladin Aura Effects on Tokens*. Only their own setting and the 2024 rules turn them on (`wardOn()`). Protection and Courage still need the marker setting.
- The paladin gets the marker too, since `aurasAroundToken()` counts the paladin's own token. Devotion's PHB effect isn't a transfer effect, so the paladin needs it. Warding and Shielding give the paladin nothing new over their own transfer effect, and a Set "add" twice changes nothing.
- New Charmed effects are refused the way Frightened ones are under Courage (owner's choice). `IMMUNITIES` maps a status to its marker kind, the option "Apply anyway" passes (`allowFrightened`, `allowCharmed`) and the flag on the effect it creates (`frightenedAnyway`, `charmedAnyway`). The chat line keeps the 0.9.4 flag `frightenedRefused` for Frightened and uses `immunityRefused` with a `status` for Charmed; `refusalOf()` reads both, so lines posted before 1.1.3 still work. An effect with both conditions and both auras gets a line for each. The lang strings take a `{condition}`.
- `advantage.js`: `courageImmuneReasons()` became a loop over `IMMUNE_AURAS`, so a save from a card that applies Charmed shows "Immune to Charmed (paladin)" inside an Aura of Devotion. `DEVOTION` is exported next to `AURA` and `COURAGE`. dnd5e's Charmed has no roll effect our engine reads, so there is no Charmed counterpart of the Courage attack tag.
- Aura of Alacrity is a timed effect, not a marker. Two triggers place it on an ally (never the paladin, whose own item already gives +10 ft):
  - Entering: `enterAlacrity()` runs at the end of every scene refresh and remembers which tokens stood in an Alacrity aura (`insideAlacrity`, per scene, in memory). A token that wasn't in last time and is now gets the effect. The first refresh of a scene after a reload only records who is in, so reloading gives nobody a free bonus. A paladin walking up to an ally counts as the ally entering, since the aura moved onto it. (1.2.0 added `onMoveAlacrity()`, R3 in 7zzk, for moves that pass through.)
  - Starting a turn: `onTurnChange()` on `combatTurnChange` (active GM, forward moves through `turnStates()` and `movedForward()`), for the new combatant and its initiative group mates (`turnMembers()`).
  - `grantAlacrity()`: only in a started combat on the token's scene, and once per turn (flag `alacrityTurn` holds `currentTurnKey()`). A second trigger on a later turn restarts the same effect. The duration comes from `untilYourNextTurn(actor, "turnEnd")`. On the ally's own turn that is two turns, covering this turn and the next, as Vex does. On someone else's turn it is one turn, so it ends at the ally's coming turn end, "the end of their next turn". The effect stays when the ally leaves the aura, as the rule says.
- Settings `auraOfDevotion`, `auraOfWarding`, `auraOfAlacrity`, `auraOfElementalShielding`, all on, in the Paladin tab. Plain toggles, so no migration. Each one's change refreshes every scene.

### Limits

- A marker comes and goes with the aura on the GM's browser. With no GM connected nothing changes, as for the other markers.
- Only where a token stops was checked in 1.1.3. A move that passes through the aura and ends outside it gave no Alacrity until the movement tracking of 1.2.0 (R3).
- Alacrity does nothing outside combat, where turns and Speed don't matter.
- Elemental Shielding follows the type the player picked. With none picked, allies get nothing.
- Aura of Warding's own activity can still apply its effect by hand. That gives an ally a second copy of the resistances, which changes nothing.

### Tests

Section 28 of `tools/smoke.mjs`: each marker's changes, leaving the aura, the Shielding choice and a change of it, each setting, legacy rules, the Charmed refusal line and Apply anyway, Frightened left alone under Devotion, the save tag text, and Alacrity on entering, at turn start and outside combat.

## 7zze. Damage parts (1.1.2)

Built on 2026-11-22. Not checked in Foundry yet. 2024 only, except Two-Weapon Fighting, which reads the same in both rules. The second release of the road to 1.2.0 (`docs/roadmap-plan.md`).

### What was missing

The PHB 3.0.0 items were read again before building:

| Feature | PHB item | What it does in Foundry |
|---|---|---|
| Two-Weapon Fighting (fighting style) | feat, no activities | description only; the Foundry note says to type the modifier into Situational Bonus |
| Crossbow Expert (feat 4) | feat, no activities | Dual Wielding is description only, same note |
| Assassinate (Assassin 3) | Initiative Advantage effect and a damage activity "Surprising Strikes" (formula `@classes.rogue.levels`, condition "Your Sneak Attack hits any target during the first round") | the activity has no trigger, so the player rolls it by hand |
| Empowered Evocation (Evoker 10) | one damage activity "Extra Damage" (`@abilities.int.mod`) | same, rolled by hand |

dnd5e's damage code (`_processDamagePart()` in `dnd5e.mjs`) puts `@mod` in a weapon's damage unless the attack mode ends in `offhand` and the modifier isn't negative. An off-hand attack therefore never has the modifier, and Two-Weapon Fighting is what adds it. A negative modifier is already in the roll, and the rule says to add it only if you aren't already doing so.

### What changed

- `damage-dice.js` already feeds `who: "dice"` tags into the damage dialog through `onPreDamage()` (Thrown Weapon Fighting's +2 is one). Three more reasons join it, all with a `part`, so `applyParts()` puts the formula in the roll and the tag turns it off for that roll.
  - Two-Weapon Fighting: attack mode `offhand` or `thrown-offhand`, and the config's first roll has no `@mod` yet. The part is `@mod` and the tag shows `roll.data.mod`. The rule says the extra attack comes from a Light weapon, but with Dual Wielder dnd5e also offers the off-hand mode on a weapon that isn't Light, so the check is the mode only (owner's choice, 2026-11-22).
  - Crossbow Expert: the same off-hand check, 2024 only, and the weapon must have the Light property and be a crossbow (`system.type.baseItem` contains `crossbow`, or its ammunition type is `crossbowBolt`, for a homebrew crossbow with no base item). With both feats the modifier is added once, as Two-Weapon Fighting.
  - Empowered Evocation: a spell with `system.school` `evo` and `system.classIdentifier` `wizard`, damage that isn't only healing, an Intelligence modifier other than 0. It goes on the first damage roll of the config. For one damage roll per cast, `empoweredAlready()` reads the cast card from `message.data.system.origin` and looks at its earlier damage rolls: if one carries the reason and it wasn't clicked off, nothing is added (Scorching Ray's second ray, Magic Missile's darts). Click the tag off on the first and the next roll offers it. The owner's answer to "where does it go on a multi-roll spell" was "how it's supposed to work", which is one roll. (F2 in 7zzm fixed how `empoweredAlready()` reads those rolls.)
- `advantage.js`: `onPreDamage()` takes the hook's third argument and passes it on. `diceText()` also gives the tag text a signed `{bonus}`, so the three tags read "Two-Weapon Fighting +3".
- Surprising Strikes joins the Sneak Attack button, folded into its roll (owner's choice). `surprisingStrikes(actor)` in `sneak-attack.js` is the Rogue level (`actor.classes.rogue.system.levels`) when the setting is on, the rules are modern, the actor has the `assassinate` item and its combat is in round 1 (`inFirstRound()` in `damage-bonus.js`: a started combat the actor is in). `withSurprising(actor, dice)` turns `3d6` into `3d6 + 5`. The flat number isn't doubled on a Critical Hit, since dnd5e doubles dice only. The used entry gets `surprising: level`, and the hover adds "Includes 5 from Surprising Strikes."
- `cunning-strike.js` calls the same helpers. When Knock Out spends every die it used to roll nothing, though the Sneak Attack still hit. With Surprising Strikes it now rolls just the level.
- Settings: `twoWeaponFightingEnabled` and `crossbowExpertEnabled` in the Feats tab, `surprisingStrikesEnabled` in the Rogue tab, `empoweredEvocationEnabled` in the Wizard tab. All on by default. Plain toggles, so older worlds need no migration.

### Limits

- Round one means the combat's round counter, as the item says "during the first round". A Sneak Attack outside a started combat gets nothing.
- Surprising Strikes is added with the Sneak Attack button. A rogue who never clicks it gets nothing, the same as the dice.
- Empowered Evocation reads the class the spell came from (`classIdentifier`, as Potent Spellcasting does). A Wizard-list spell the character got from a feat such as Magic Initiate has no class and gets nothing.
- Two-Weapon Fighting and Crossbow Expert rely on dnd5e's attack mode. A weapon rolled with the main-hand mode gets nothing.

### Tests

Section 26 of `tools/smoke.mjs`: the settings and tabs, tag texts, each part for the right mode, weapon and rules, no double add with both feats, Empowered Evocation once per cast, Surprising Strikes in round 1 only (and with the level alone when Cunning Strike spent every die), and the used marker's text.

### Spellfire Flare

Added to the same release at the owner's request. Spellfire Flare (Heroes of Faerûn, item `spellfire-flare`, level 1 Evocation) is a ranged spell attack of 2d10 Radiant, with one more blast for each slot level above 1, each its own attack roll. That is the Scorching Ray pattern, so it is one more row in `SPELLS` in `multi-ray.js`: unit `Blast`, count `level` (the cast level from the scaled item). The button text is `MultiRay.NextBlast`. The item's note that the target gets no benefit from Half or Three-Quarters Cover needs nothing from us, since the module tracks no cover. Section 27 of `tools/smoke.mjs` checks the count at level 3 and that the button goes once every blast is rolled.

## 7zzd. Marks and tags (1.1.1)

Built on 2026-11-22. Not checked in Foundry yet. 2024 only. The first release of the road to 1.2.0 (`docs/roadmap-plan.md`).

### What was missing

The PHB 3.0.0 items were read again before building:

| Feature | PHB item | What it does in Foundry |
|---|---|---|
| Vow of Enmity (Vengeance 3) | utility activity, effect "Vow of Enmity", 1 minute | the effect goes on the target from the tray and changes nothing |
| Feinting Attack (Battle Master 3) | damage activity (bonus action, spends a die), effect "Feinting Attack" ending at `turnEnd` | rolls the die as its own card, the effect changes nothing |
| Assassinate (Assassin 3) | Initiative Advantage effect, a Surprising Strikes damage activity | no Advantage in round one |
| Grappler (feat 4) | description only | no Advantage against the grappled creature |
| Clairvoyant Combatant (Great Old One 6) | save activity, empty effect on a failed save | neither the Advantage nor the Disadvantage |
| Psychic Defenses (Aberrant 6) | description only | no Advantage on the saves |
| Multiattack Defense (Hunter 7, Defensive Tactics) | utility activity, empty effect ending at `turnEnd` | no Disadvantage; the item also holds Escape the Horde with nothing saying which one was chosen |
| Eldritch Strike (Eldritch Knight 10) | utility activity, empty effect "Struck" (`sourceEnd`) | no Disadvantage on the save |

A player can't apply an effect from a card's tray to a creature they don't own (dnd5e's `_prepareEffectData()` throws "Ownership" for a non-GM), so effects meant for an enemy wait for the GM.

### What changed

- `marks.js` has five new rows, read like every other mark (by source item, never by effect name). New row fields: `mine` (only the feature's user gets the reason: Vow of Enmity, Feinting Attack), `onlyVs` (only attacks against the feature's user: Multiattack Defense), `alsoSelf` (Clairvoyant Combatant: one effect on the bonded creature gives the warlock Advantage and the creature Disadvantage against the warlock), `nameFromEffect` (Multiattack Defense's tag says the effect's name, since the item is called Defensive Tactics), and `on: "spell"` for Eldritch Strike, which the two generic loops skip.
- `feature-marks.js` places the marks. Using Vow of Enmity, Feinting Attack or Multiattack Defense with one creature targeted puts a copy of the PHB effect on it, flagged `mark` and `by`. It happens on the player's browser when they own the creature and through the GM query `featureMark` otherwise. The query checks the use card as `declaredMark` does: a usage card under ten minutes old, not claimed yet, from the sender's actor, the item matching the key, the holder a real token on the scene and within the table's feet (30 for the vow, 5 for the feint). `dnd5e.preUseActivity` refuses the use before anything is spent when nothing or the user is targeted, or the creature is too far. A new vow ends the paladin's older vow on the same scene ("until you use this feature again"). Feinting and Multiattack Defense last until a turn ends (`untilTurnEnds()`: value 0 turns with `turnEnd` expiry, like Steady Aim), the vow a minute.
- Multiattack Defense also goes on by itself (owner's choice). On the active GM's browser, an attack message whose saved target is a Hunter with Defensive Tactics and whose total hits that target's saved AC (`misses()`) marks the attacker until the end of the current turn. It checks on `createChatMessage` and again on `updateChatMessage` when the rolls change, since RSR can add them later. Defensive Tactics' option is kept in the item flag `defensiveTactics`, asked when the item is added and after every rest, with a Details tab dropdown. No option chosen counts as Multiattack Defense, as no Hunter's Prey choice keeps the Colossus Slayer button.
- Eldritch Strike (owner's choice): when the player can see hit and miss (`resultKnown()`), a weapon hit places the mark on its own from `dnd5e.rollAttackV2`. When the GM hides results, a button under every weapon attack against one creature places it once the GM says it hit, like Studied Attacks. The mark sits on the fighter with `target` and `targetActor` flags, so the player's browser places it with no GM query. `eldritchStrikeReasons()` runs on every save: when the save came from a card whose item is a spell of another creature, a mark of that caster aimed at the saver (or the PHB "Struck" effect on the saver, from that caster) gives Disadvantage. It's a `once` row, so the save uses it up through `useUpMarks()`.
- `advantage.js` has three rules that aren't marks, drawn as `who: "feature"` tags: Grappler (the target's Grappled effect has the attacker as its origin, read by `grapplers()`), Assassinate (round one of a started combat, the target's turn comes after the current one and isn't shared through an initiative group, `notYetActed()`), Psychic Defenses (the save's card applies Charmed or Frightened, through `appliesStatus()`, or the saver carries a Charmed or Frightened effect from the card's own item, which covers repeat saves to end it).
- Feinting's die (owner's choice): the fighter uses the PHB Feinting Attack activity first, which spends the die. An attack whose `feintingAttack` reason was on is a feinted attack. On its hit the Maneuver icon skips the picker and adds the die with nothing spent (entry `paid: true`), since one maneuver per attack is already the feint.
- `feature-options.js` holds the ask-on-add, ask-after-rest and dropdown code that `colossus-slayer.js` had for Hunter's Prey, so both features share it. Its fieldset class is `crowleys-qol-option-<flag>`.

### Limits

- Feinting Attack's PHB activity is a damage activity, so its own card could still roll the die (RSR's quick roll does). That roll stays apart from the hit, and the Maneuver icon puts the die into the hit. 1.2.0 stopped the extra roll (B4 in 7zzj).
- The GM may also click the tray on a vow or feint card. dnd5e then updates our copy (it carries the PHB effect as `duplicateSource`) instead of adding a second one.
- Assassinate counts only combatants. A creature outside the combat never gets it.
- Psychic Defenses only knows a save's cause from its card. A save the GM requests with no card gets nothing.
- Eldritch Strike counts any weapon attack the fighter makes, Unarmed Strike included, since dnd5e treats it as a weapon.

### Tests

Section 25 of `tools/smoke.mjs`: the batch flag and labels, each mark row for the right attacker only, Clairvoyant Combatant both ways, Multiattack Defense (a hit, a miss, Escape the Horde, a non-GM browser), Grappler, Assassinate, Psychic Defenses, Eldritch Strike (placed on a visible hit, button only while results are hidden, its save tag, spells only), and the Feinting die with nothing spent. 701 of 701.

## 7zzc. 1.1.0 review nits and three Foundry run findings (1.1.0)

Built on 2026-11-21. Not checked in Foundry yet. The code review of 1.0.4 to 1.1.0 (docs/test-pass-1.1.0.md) ended with 35 nits and the Foundry run added three more. The owner asked for them to be fixed as part of 1.1.0 with no version bump. N33 and N35 (README, CHANGELOG, release workflow) are release prep the owner handles. Two nits are left as they are, with the reason in the test pass file: N14 and N17.

### Advantage engine and marks

**N2, a spared creature that is also auto-failed.** A Paralyzed creature picked for Careful Spell or Sculpt Spells went through `forceFail()` (total set to DC - 1) and then `forceSucceed()` (total raised to the DC). The card showed the DC instead of the creature's own roll, kept the failure tag, and Careful's hover said it rolled DC - 1. The wrap in `wrapForcedRolls()` now skips `forceFail()` when a succeed reason is on, so the creature's own total stands (or is raised to the DC when it rolled low) and `rolled` holds the real roll.

**N3, Distant Spell's tag.** The Distant reason keeps `who: "range"`, and `chipText()` returned the "Out of range" label for every range reason before the Distant branch could run. The range case now returns the feature's name first when `reason.distant` is set.

**N4, Faerie Fire.** `onPreCreateEffect()` in `marks.js` added the Invisible immunity without asking whether Faerie Fire is ticked in Condition Rules. It now checks `ruleOn("faerieFire")`, as Blur's hook does.

**N34, `MARK_RULES`.** The list was worked out from `MARKS` by taking away every later batch, so a new mark row without its own list would have joined the 0.9.8 batch, whose flag was set long ago, and never been ticked in older worlds. It is now written out by hand (the six 0.9.8 rows), and a smoke check requires every `MARKS` key to be in exactly one batch list.

### Rerolls, refunds and reactions

**N5, Countercharm's Advantage.** `rerollOptions()` in `rolls.js` gave Advantage unless the saved mode was Disadvantage. A save that had both kept `advantageMode` 0 (they cancel), so the reroll got Advantage even though the Disadvantage was still there. It now also looks at `options.disadvantage`, which `applyReasons()` leaves on the roll, and rolls normally when it is true.

**N6, refunds and `oncePerRoll`.** The engine hid a `oncePerRoll` button while any entry of that modifier existed, refunded or not. A modifier can now set `againAfterRefund: true`, and a refunded entry no longer hides it. It is set on Stroke of Luck and Guarded Mind, whose refund puts the roll back as it was, and on the Maneuver picker, because a refused Sweeping Attack now marks its entry `refunded` (N16). Peerless Skill and Tactical Mind refunds give the use back but leave the added die on the roll, so they stay hidden.

**N7, Countercharm on an auto-failed save.** The GM side now returns false when `roll.options["crowleys-qol"].autoFail.forced` is set, as the `heroicInspiration` handler already did.

**N8 and N9, Heroic Inspiration.** With no GM online `askGM()` already warns, so `use()` warns about a refusal only when a GM exists. `usedTooltip()` escapes the entry's name.

**N10, Concentration Breaker.** The note for a Mage Slayer's hit is still written in `dnd5e.preApplyDamage`, because dnd5e posts the concentration prompt during the update, before `dnd5e.applyDamage` fires. A new `dnd5e.applyDamage` listener now deletes that actor's note, so a cancelled update leaves nothing for a later prompt to find.

**Reaction labels (Foundry run).** After Shield or Defensive Duelist on one attack, an earlier attack's button kept the "cast it" text until its card redrew. `reactions.js` has a new `initReactions()` (called from `main.js`): on `createActiveEffect` and `deleteActiveEffect` for a Defensive Duelist effect (flag `defensiveDuelist`) or one whose source item is Shield, every attack among the last 30 messages aimed at that creature is redrawn with `ui.chat.updateMessage()`. It runs on every browser, since each one draws its own buttons.

### Maneuvers and Open Hand

**N11, Precision Attack after a maneuver.** With no AC shown, Precision Attack stayed on the attack after a maneuver went into the damage. `maneuverOnDamageOf(attack)` in `maneuvers.js` finds the damage rolled from that attack (the same `attackFor()` link the damage buttons use) and looks for a maneuver entry. Precision Attack hides when the AC is unknown and one is there. With a known AC the damage button is already hidden on a miss, so nothing changes there.

**N12, Sweeping's damage card.** `DamageRoll.toMessage()` applies the GM's own chat mode over the attack's whisper and blind. The GM side now creates the card directly with `ChatMessage.implementation.create()` and the attack's `whisper` and `blind`, the way the mastery notes do. The roll is passed as it is, which is all `toMessage()` did besides the mode.

**N13, Sweeping's reach.** The check compared `gapBetween()` (scene units) with 5 and 10. It now uses `withinFeet()`, which converts, so a metric scene measures the same as a feet one.

**N15, Ambush and a grouped combatant.** A grouped combatant's tracker value is the group's average, so it never matched the roll and Ambush did nothing without saying so. It now warns that the tracker was left unchanged. Raising a group's value has no clear rule, so no more than the warning was built.

**N16, a refused Sweeping Attack.** The refused entry has the id `maneuver`, so `oncePerRoll` hid the picker for that hit. The entry now also gets `refunded: true`, and the picker has `againAfterRefund` (N6).

**N18, Open Hand's undo.** `openHandUndo` now goes through `on()` like every other handler in the file.

### Masteries, damage buttons and Push

**N19, shared Slow and Prone.** Two attackers' Slows share one effect (the rule says the reduction doesn't stack), so the first attacker's undo deleted the second's. The note's undo data now carries the attacker (`source`), and the undo leaves an effect whose `source` flag is someone else's. Topple's automatic Prone is flagged with its attack (`toppleFrom`), and its undo removes only the effect with that flag instead of switching Prone off.

**N20, Graze and smites.** The Graze card is a damage message of the weapon, so `isMeleeWeaponHit()` accepted it and Divine Smite or Eldritch Smite could appear under it. It now refuses a message flagged `mastery: "graze"`, which also keeps Hew and the maneuvers off it.

**N21, Nick on an off-hand attack.** The button is only the reminder under an attack whose mode contains "offhand".

**N22, Repelling Blast.** The handler has a busy set per message, as `masteryHandler()` does, so two requests at once can't push twice.

**N23, Push's saved spot, and landing on someone (Foundry run).** `pushToken()` read `target.x` and `y`, which Foundry animates mid-slide, and saved them as the undo spot. It reads `_source`. The Foundry run also found a goblin pushed onto the ogre's square, because only walls were tested. `occupied()` now checks the landing rectangle against every other token on the scene (its `_source` position and size, a pixel of slack, tokens of dead creatures skipped), and the loop tries the shorter distance when the square is held. With nothing free it answers "blocked" as for a wall.

**Graze's hover (Foundry run).** With hit or miss hidden from the player, the button's hover said "the attack missed". `graze.findSource()` now uses the `UseIf` and `NoDamageIf` texts ("if the attack missed") unless the user can see the miss.

**N24, an unlinked token in combat.** `combatOf()` matched on `combatant.actorId === actor.id`, which a synthetic token actor shares with its base actor, so an unlinked goblin counted as in combat when a twin was. The base-id match now applies only to actors that aren't tokens.

**N25 and N26, Hew.** Both were already fixed with the B-series: `heavyHit()` reads the `hew` flag of the card's usage message, and Hew's check reads the attack roll's `isCritical` as well as the damage roll's, which covers a crit attack with damage rolled Normal and a Stroke of Luck 20.

### Initiative groups, prompts and drops

**N1, groups switched off mid-combat.** `shareRoll()` and the sort wrapper now check `on()`, so a member's reroll no longer copies and tied groups no longer stay together.

**N27, the Dex tiebreaker.** `averaged()` read dnd5e's setting through the cache, which only our own settings empty. It reads the setting directly now (it runs on grouping only).

**N28, old prompts.** The `turnPrompt` handler checks that a concentration spell's caster still concentrates on it (`stillHeld()`). If not, it does nothing, writes "Ended" on the note, marks it done and answers false. Prompts for features and non-concentration items run as before.

**N29, drop reports.** The player's browser sends `dropReport` only when `dropFeatures()` finds a feature to prompt for, so it no longer shows a "no GM" warning on every drop to 0.

**N30, a group ending the round.** `skipGroup()` raises the round inside `combatTurn`, so core's `combatRound` hook never fired for it. It now calls `Hooks.callAll("combatRound", combat, data, options)` itself when its turn change raises the round, with a flag so its own `combatRound` listener ignores that call.

### Settings

**N31, one unknown choice.** `checkValue()` in `settings-menu.js` returns `{ value, dropped }`. A list keeps its known choices and each dropped one is reported as "choice this version doesn't know" in the import confirmation. A list holding only unknown choices is still skipped whole, so the world's own list stays. `migrateSettings()` filters the stored list to known choices before adding a batch, because `game.settings.set()` validates strictly and a removed choice would have thrown and stopped every later batch.

**N32, the menu window.** The window has the fixed id `crowleys-qol-settings`, so opening it again replaces the first instead of adding a second. `_prepareCategoryData()` records the values the form was drawn with (`this.loaded`), and `saveForm()` (now exported for the test) writes only what differs from those, so a change saved from another window or GM since is no longer put back.

### Tests

Smoke: forced results with Careful (N2), the tag text (N3), Faerie Fire with its rule off (N4), the batch lists (N34), refunds in the engine (N6), Countercharm with Advantage and Disadvantage together and with an auto-fail (N5, N7), Heroic Inspiration's warning and escaping (N8, N9), the Mage Slayer note (N10), Precision Attack after a maneuver (N11), Sweeping's whisper and blind (N12) and metric reach (N13), Ambush in a group (N15), Open Hand's undo (N18), Slow and Topple undo, Graze's card, Nick off-hand, Push from the saved spot and onto no one (N19 to N23), `currentTurnKey()` for an unlinked twin (N24), the sort and the live tiebreaker (N1, N27), `combatRound` from a group (N30), old prompts (N28), drop reports (N29), the settings menu (N31, N32), the redraw after a reaction effect, and Graze's hover.

## 7zzb. 1.1.0 risk fixes and Shield in one click (1.1.0)

Built on 2026-11-21. Not checked in Foundry yet. After the bug fixes (7zza) the owner asked for the risks in docs/test-pass-1.1.0.md to be fixed too, in 1.1.0, and for Shield to cast in one click with an undo. R1 is left as an accepted risk (reason below). R5 (buttons that give away a hidden result) and R10 (Colossus Slayer for a Horde Breaker ranger) changed how features behave, so the owner decided them first. R0, the download link, is the owner's to set when uploading.

### Masteries and Warding Flare (R3, R4, R8, R9)

**R3, Warding Flare's mark and range.** Using Warding Flare on someone else's creature sends the GM query `declaredMark` with the token the player targeted. The GM side checked the use card, its age, the item and ownership, but took the token as given, so a player could spend the use and mark any creature on any scene. The handler now repeats the player-side check: `holderInReach()` looks for one of the reactor's tokens on the marked creature's own scene (`nearestToken()` only walks that scene's tokens) within 30 feet, and Protection also needs a shield and 5 feet. The distance comes from the module's own table and not from the item's activity, since the player owns that item and could raise its range on the sheet.

**R4, the player's Push undo.** Since the 1.1.0 review, `pushBack()` refuses a token whose `pushedFrom` flag doesn't match or that no longer stands on its `pushedTo` spot. The Push mastery's undo passed `{ trusted: true }` for every caller, so the player's marker (query `masteryUndo`) could still teleport a goblin that had walked away or been pushed again. Now only the GM's own Undo button on the whispered note is trusted. `undoMastery()` returns the result of `pushBack()`, and `runNoteUndo()` stops on a refusal before it marks the note undone, frees `pushDone` or marks the player's used entry refunded, so the player sees the refusal warning and the marker stays an undo button. A Push made before 0.9.18 has no `pushedFrom` on the token and can only be undone from the GM's note.

**R8, Nick and the remembered attack mode.** dnd5e saves the ability, ammunition, attack mode and mastery of every attack roll on the weapon, in the flag `flags.dnd5e.last.<activity id>`, and reads them back as the defaults of the next roll with that activity. Nick rolls the extra attack in "offhand" mode, so the next quick roll with that weapon was off-hand too and lost the ability modifier on damage with nothing on screen to say so. dnd5e has no option to skip the save. Nick now reads the old `attackMode` before its own roll and puts it back afterwards (or removes it when there was none), in a `finally` so a failed roll still restores it. When RSR quick-rolls the Nick card, the module makes no roll of its own and leaves the flag alone.

**R9, Cleave's targets.** The Cleave button attacks the creature the player targets after the first hit. `rollFromCard()` got no targets, and dnd5e saves every targeted token on the attack and takes the AC only when exactly one is targeted (`TargetsField.getDescriptors()` in `rollAttack`). With the first creature still targeted, the Cleave attack listed both, hit or miss was unknown, damage always rolled, and applying it from the tray could damage the first creature twice. Cleave now passes `describeTargets([second])` as the saved targets for the attack and its damage card, and the second creature's AC as the roll's `target`, which overrides dnd5e's own pick. The advantage engine still reads the user's targets, so target conditions only add their tags when the first creature is untargeted.

### Turns, areas and drops (R2, R11 to R15)

**R2. One drop report per drop, checked by the GM.** When a player's browser applies damage that drops their own creature to 0, it asks the GM to post the Undead Fortitude, Death Burst or Relentless Rage prompt. Before 1.1.0 the GM took the report's damage, radiant and Critical Hit values as sent, and took any number of reports, so a player could send `dropReport` from the console with a damage of 1 and press each new prompt until the save passed. Now the active GM keeps its own record. dnd5e saves the hit points before every actor update into `options.dnd5e.hp` (in `preUpdateHP`), and update options reach every client, unlinked tokens included, so the GM's `updateActor` hook sees each drop a player makes and notes how many hit points went. A report is only accepted while such a record exists, and it uses the record up. Healing above 0 throws an unreported record away. The DC uses the larger of the hit points the GM saw lost and the reported damage. The report now names its damage card, and the GM reads radiant damage and Critical Hits from that card itself, on top of whatever the player said. The player can still lower an overkill number down to the hit points really lost, or leave the card out as if the damage were applied by hand. Both of those they could do by editing their own creature's hit points anyway.

**R11. Recasting a concentration area.** dnd5e starts the new concentration before it ends the old one when a spell is cast again, so the old cast's region found a concentration on the same item and stayed, and Moonbeam or Cloudkill kept prompting from the first spot. Regions have no creation time, so each area now remembers the concentration it was placed under. On `dnd5e.createMeasuredTemplate`, which fires on the placing browser after the new concentration exists and before the region is created, the region data gets `flags.crowleys-qol.concentration` with that effect's id (the newest concentration on the item). When a concentration effect is deleted, a marked region goes only when its mark is that effect. Regions placed by older versions carry no mark and keep the old rule.

**R12. Turn prompts and area targets.** Pressing a damage or heal prompt runs on the GM's browser and targets the prompt's creatures there, because animation modules read the roller's targets. Area targeting keeps copying the GM's targets onto the last area card the GM placed, so a prompt press could rewrite a Fireball card's targets. `area-targets.js` now exports `stopFollowing()`, and `aimAt()` calls it right before it sets the targets. Core fires `targetToken` inside `setTargets()` on the spot, so the card never sees those targets. The card also stops following the GM's later targeting, since the GM's targets no longer belong to that spell.

**R13. Fast Next Turn clicks.** Core runs its turn events and then calls `combatTurnChange` with `previous` and `current`. It makes a fresh `current` object for every change but writes each new prior state into the same `previous` object, so a second Next Turn during the first change's work can overwrite it, and `combat.combatant` has moved on too. The turn prompts and the group effect expiry read `combat.combatant` after awaiting chat messages, which could post one creature's prompts twice or give them to the wrong creature. `initiative-groups.js` now wraps core's internal `Combat#_manageTurnEvents` and keeps a copy of `previous` for each `current` object at the moment the events start (`turnStates()`). Turn prompts, group effect expiry and instant areas read both combatants from that snapshot before any await. `claimTurn()` lets each of them handle one side of a turn change once, keyed by combat, round, turn and combatant. Going back a turn and forward again posts no second set of prompts, as `alreadyPosted()` already did.

**R14. A player rolling for their own group.** dnd5e rolls a group's initiative on one member and copies it onto the group, as the user who rolled. For a group of the player's summons that the GM made, the player can't write the group or the other members, and `shareRoll()` only ran on the browser of a GM who made the update. The group split and took two turns a round. Now the active GM also handles a member's initiative update made by a player: it writes the value onto the other members, and onto the group when dnd5e's copy didn't land. A GM's own update is still handled only on that GM's browser, and our own writes still carry `crowleys-qol.sync` so they aren't copied again. The player's console can still show dnd5e's refused group update.

**R15. RSR's Roll Damage Manually.** With `turnPromptsAutoSaves` on, the GM's browser rolls the saves from a prompt's card and then the card's damage, unless RSR quick-rolled the card. RSR stamps `quickRoll` on every usage card, but with its client setting "Roll Damage Manually" (`rsreforged.manualDamageMode`: 0 never, 1 attacks only, 2 everything) it shows a damage button instead of rolling. `rsrRollsDamage()` now leaves the damage to RSR only when the card is quick-rolled, carries no `manualDamage` flag, and the setting on the GM's browser (where the quick roll ran) doesn't defer this activity. That is RSR's own rule from its workflow: heals always roll, mode 2 defers everything else, mode 1 defers attacks. Waiting for RSR and then looking for a damage roll was the other option, but RSR finishes after `activity.use()` returns with nothing to await, so a timed check could roll the damage twice.

### Two changes to one roll at once (R6)

`rerollD20()` and `rollModeIntoD20()` read the message's rolls, then waited for Dice So Nice to finish throwing the new die, then saved. A second change to the same roll in that window (Heroic Inspiration clicked while Countercharm's die was still rolling, or Bardic Inspiration and a reroll close together) started from the same old rolls, and the later save wrote over the earlier one. Both used markers stayed and both resources were spent. Every writer in `rolls.js` (bonus, subtraction, restore, reroll, success, set to 20, late advantage, added roll, used entries) now goes through `withRollLock(message.id, ...)`, which runs changes to one message one after another in that browser. `rerollD20()` and `rollModeIntoD20()` also read the rolls again after the dice land, which narrows the window for a change made in another browser to a server round trip. On the GM side, the reaction handler ran one lock per actor, so two bards could each Countercharm the same save while the other's request was still working, and both passed the one-per-save check. Reactions on one message now also wait their turn (`reaction.<messageId>`), so the second one sees the first's used entry and is refused, and `apply()` gets the roll as it is after the first one.

### RSR's extra d20 (R7)

Only with RSR's client setting Always Roll Multiple Dice. RSR stores that extra d20 in the roll's `options.rsreforgedAlternates`, shows it as a second total and uses it for its own late advantage. A reroll, Stroke of Luck's 20 and our late advantage kept it, so the card could show a third total from a die rolled before the change. They now drop it (`dropAlternates()`), and our late advantage takes that stored die as the second d20 when there is one, as RSR's own late advantage does, so no new die is thrown. RSR adds the extra die by wrapping the roll's `evaluate()` in `dnd5e.postRollConfiguration`, and skips a roll that already has its own `evaluate`. Our wrap for automatic failure, forced Critical Hits and Careful or Sculpt successes ran earlier, in `dnd5e.postD20TestRollConfiguration` (dnd5e fires the type hooks first and the generic one last), so those rolls showed one d20. The wrap now runs in `dnd5e.postRollConfiguration`, registered on `ready` so it comes after RSR's handler, and wraps RSR's wrapped `evaluate()`. Using up AC5E "once" effects stays on the d20 hook.

### Forged used entries driving GM handlers (R1), accepted

A player can create any chat message and edit every message they wrote, flags and used entries included, and the GM's browser has no record of which rolls really happened (the threat model in 7zd). The handlers already check everything a player can't write: ownership of the speaker, the GM-side feature settings, the saved targets on the message, the GM's own notes, `pushBack()`'s position flags on the token, and done flags where one use per message is the rule (1.1.0 added `heatMetalDone`). What remains is a player who builds a whole attack or damage message by hand to have the GM's browser roll a save or place Prone. A real fix needs roll data the server vouches for, which Foundry doesn't keep for messages a client creates. Every outcome a handler applies shows in chat with the player's name, each feature has its own world setting, and the cost is the same as a player telling the GM their target is Prone. Left as an accepted risk with `markUsed` and `ac5eOnce`.

### Shield in one click, with an undo (owner's request)

Shield opened dnd5e's cast dialog to pick a slot, and closing it cancelled. The owner asked for one click and an undo for a misclick. `prepare()` now casts through `useQuietly()` with `spell.slot` set to the lowest slot that can cast it (`slotFor()`: the spell's level or higher, the pact slot only when no other slot is left), which dnd5e spends with no dialog since `consume.spellSlot` defaults to true. The slot key goes to the GM with the cast card id and is saved on the used entry (only `spell1` to `spell9` or `pact` are kept). The entry is now `refundable`, so its marker becomes an undo button for the caster's owner. The GM side (`undo()`, reached through `reactionUndo`, which already checks that the sender may act for the entry's actor and that the entry belongs to Shield) puts the saved AC back with `restoreTargetAC()` (each target only while it still has the AC Shield left), then, once per cast card (flag `shieldUndone`, and only the card whose `shieldFor` names this attack), deletes the effects whose origin is that card and adds one to that slot's value, never above its maximum. An "already up" entry on a second attack (B8) undoes only its AC. After an undo the Shield button comes back, since the entry is refunded, the effect is gone and the slot is back. The old note that Shield has no undo because it would have to give a slot back no longer holds: the slot is given back by the same update a player could make on their own sheet. Undoing the cast leaves any "already up" +5 it added to later attacks; undo those first.

### Buttons on hidden results (R5, owner: show on every roll)

With dnd5e's Attack Roll Visibility at "none", or a DC hidden by Challenge Visibility, a button that only appears on a miss or a failure tells the player the result, and so does a damage button that vanishes on a miss. The owner chose to show them on every roll, as masteries already do. `knownMiss(message, user)` in `damage-bonus.js` counts a miss only when that user can see hit or miss (`resultKnown()`), so every damage button that calls it (Sneak Attack, smites, strike dice, maneuvers, Open Hand, Great Weapon Master, Stunning Strike and the rest) stays on a hidden miss; Sneak Attack and Brutal Strike use the new `seenMiss()`. `rollFromCard()` rolls the damage of a card attack on a hidden miss. Open Hand's GM side judges a hit by the requesting player's view (`flurryHit(message, user)`), and its card-mode save check by the damage message's author, so the GM never refuses what the player was shown. For d20 buttons, `rolls.js` has `challengeKnown()` (dnd5e's `ChatMessage5e#shouldDisplayChallenge`: GMs and the roll's author always see the DC, otherwise the `challengeVisibility` setting decides), `visiblyPassed()` (moved from Stroke of Luck) and `shownTarget()`, the DC or AC a user may know, or null. Indomitable, Guarded Mind and Stroke of Luck hide only on a visible success. Tactical Mind, Peerless Skill and Precision Attack read `shownTarget()`, so a hidden DC works the way a roll with no DC always has: the use is spent and can be refunded, and no "the check still failed" message gives the result away. Guarded Mind names no DC to a player who can't see it (`UseHidden`, `UsedHidden`, `UndoHidden`), and on a hidden save that had already passed it changes nothing but still spends the use, refundable as usual. Indomitable on a hidden save that had already passed rerolls with `keepHigher`, so it never turns a success into a failure. Countercharm stays as it was: its GM side still refuses a save that passed, since a reroll could only make that save worse.

### Colossus Slayer or Horde Breaker (R10, owner: ask, and ask again after a rest)

The PHB Hunter's Prey item doesn't record which option the ranger took, so the Colossus Slayer button showed for Horde Breaker hunters too. The option can change on a Short or Long Rest. `colossus-slayer.js` now keeps it in the item flag `huntersPrey` (`colossus` or `horde`), the way Elemental Adept keeps its damage type: `createItem` asks with `pickOption()` when Hunter's Prey is added, a dropdown on the item's Details tab changes it, and `dnd5e.restCompleted` asks again whether to change it. dnd5e fires that hook once, on the browser that ran the rest, for short and long rests alike, so the question reaches one browser, and only when that user owns the actor. The button hides only for `horde`; a Hunter's Prey with no choice keeps today's behaviour and shows it.

### Tests

Smoke: one roll write at a time and a failed write not blocking the next, rerolls, the 20 and late advantage dropping RSR's extra d20, late advantage using the stored one, Shield's one-click slot choice (lowest slot, pact last), its undo through reactionUndo and forged undos (another reaction's entry, a player who doesn't own the caster, a second undo), plus the agents' blocks for R3, R4, R8, R9 and for R2, R11 to R15, and R5 (hidden miss, card damage, hidden DC, Guarded Mind, keepHigher) and R10 (button by option, rest question, add question). 602 of 602 pass.

## 7zza. 1.1.0 test pass fixes (1.1.0)

Built on 2026-11-21. Ships as part of 1.1.0: the owner keeps the version at 1.1.0 until release (2026-11-21). Not checked in Foundry yet. The code review in `docs/test-pass-1.1.0.md` found 21 bugs (B1 to B21) in 1.0.4 to 1.1.0, and the owner asked for all of them to be fixed. The risks and nits in that file are left for later. The Foundry checklist in the same file covers every fix.

### Card attacks rolled twice (B1)

Hew, Nick and Flurry of Blows post a weapon card with `useQuietly(activity, freeUse())` and then roll the strike themselves with `rollFromCard()`. dnd5e's `Activity#use()` ends by calling `_triggerSubsequentActions()` unless `subsequentActions` is false, and for an attack activity that calls `rollAttack()` with the normal dialog, without waiting for it. So on a plain dnd5e card the player got an Attack Roll dialog on top of our strike. `freeUse()` now sets `subsequentActions: false`. With RSR quick rolls on, RSR sets the same option itself and rolls later in a promise nobody waits for. Flurry already checked the card's `rsreforged.quickRoll` flag before rolling; Hew and Nick now do the same through `quickRolled()` in `card-rolls.js`. Under RSR the Nick card is rolled by RSR in the weapon's normal mode, so its damage keeps the ability modifier. Fixing that would mean overriding RSR's quick roll, which the module doesn't do.

### Natural 20 below the AC (B2)

`rollFromCard()` skipped damage when `attack.isFailure` was true, and `knownMiss()` in `damage-bonus.js` used the same test. dnd5e's `D20Roll#isFailure` is only `total < target`, while its own hit or miss on the card (`AttackMessageData#evaluatedTargets`) counts a Critical Hit as a hit and a natural 1 as a miss. Both now use `misses()` from `rolls.js`, which already followed dnd5e's rule, through the new `attackMissed(roll)` in `damage-bonus.js`. Sneak Attack and Brutal Strike had their own `isFailure` checks and use `attackMissed()` too.

### The attack behind a damage roll (B3)

`attackFor()` took the newest attack from the damage roll's card. A card can carry several attacks: Extra Attack clicked twice on one card, Flurry's strikes, a Cleave. The first hit's damage was then judged by the last attack, so its buttons vanished after a miss, Open Hand was refused and Sweeping compared the wrong total. `attackFor()` now takes the newest attack whose `timestamp` is at or before the damage message's. A player rolls an attack and then its damage, so that is the right one. Two attacks rolled before either damage still pick the second; that order is rare and was the old behaviour anyway.

### Once per turn after a tracker change (B4)

`currentTurnKey()` was `combat.id.round.turn`. `combat.turn` is an index into the sorted turn list, and core changes it when a combatant earlier in the order is deleted, a new one sorts ahead, or initiative is changed mid-turn, while the same creature keeps acting. Every once-per-turn flag (Sneak Attack, smites, strike dice, Cleave, Nick, Relentless and the rest) then read as unused. The key now ends in `combat.combatant.id`. Flags saved by older builds with the index don't match once, which only frees a use that turn.

### Hew (B14, B15 and the review's DMG-9, DMG-10)

Hew's "reduce a creature to 0 hit points" case read the target's hit points when the card was drawn. dnd5e's damage tray changes the actor without touching the message, so nothing redrew the card and the button never appeared, while a target already at 0 before the hit did get it. The new `initGreatWeaponMaster()` listens to `updateActor` on every browser: when `system.attributes.hp.value` changes to 0 or less, it notes the time for that actor (in memory) and redraws recent damage cards aimed at it with `ui.chat.updateMessage()`. Hew now needs a drop noted after the damage was rolled. A reload forgets the notes, so after a reload a drop no longer shows Hew; a melee Critical Hit always does. Hew also reads the attack's own crit, so a crit whose damage was rolled as Normal or a Stroke of Luck 20 counts. Hew is a Bonus Action, so it needs `ownTurn()`. Heavy Weapon Mastery is part of the Attack action, so it skips damage from Hew's own card, which carries flag `hew`.

### "Once on each of your turns" (B15)

The PHB text for Divine Strike and Primal Strike says "once on each of your turns". Their definitions in `strike-dice.js` now have `yourTurn: true`, which adds an `ownTurn()` check. Dreadful Strikes and Dread Ambusher say "once per turn" and stay offered on any turn. Divine Smite is a Bonus Action spell too, but the owner earlier chose not to enforce timing for it, so it is unchanged.

### Repelling Blast's undo (B13)

`repellingUndo` ignored `pushBack()`'s answer. After the target walked off, `pushBack()` refused (the 1.1.0 safety check), but the handler marked the entry refunded anyway, so the Repelling Blast button came back for a second push. The handler now returns false when `pushBack()` refuses, and the player's marker warns with `Repelling.UndoRefused`.

### Shield and Defensive Duelist on an earlier attack (B8)

Both last until the start of the creature's next turn, so they also cover attacks already rolled. When the GM rolled two attacks before the player reacted, the reaction on the first card raised only that card's saved AC, and the second card's button was hidden because the effect was already up. `predatesBonus(message, actor, bonus)` in `reactions.js` finds such an attack: every AC saved for the actor on it is at least `bonus` below the actor's AC now, which only happens when the bonus went up after the attack was rolled. Shield then offers "already up" (`Shield.UseUp`): no cast, no slot, and the GM side checks again that a Shield effect from that spell is active and the attack still predates it before `changeTargetAC()`. Defensive Duelist does the same while its own effect is up (`DefensiveDuelist.UseUp`) and places no second effect.

### Guarded Mind on RSR cards (B9)

`succeedRoll()` set only the roll's `_total` to the DC. RSR draws its totals by adding up the terms, so an RSR card kept the failing total and its red cross. The gap to the DC is now added as a `NumericTerm` with the feature's name as flavor, through the same `joinRoll()` that bonuses use, so both card styles show the DC and dnd5e's success. The undo still restores the saved roll.

### Bardic Inspiration on settled rolls (B10)

Every other d20 change skips `isSettledD20()` messages (death saves and initiative), since dnd5e has already counted the death save or set the tracker. Bardic Inspiration didn't, so it spent the die and changed the card with no effect. It now skips them too.

### Effects outside combat (B21)

`untilYourNextTurn()` gave an effect "1 turn" (2 for turnEnd) with no combat start when the creature wasn't in a started combat. Core turns a duration in turns into seconds with `CONFIG.time.turnTime`, which is 0, so the effect never ended. Shield, Defensive Duelist and the masteries placed outside combat stayed until someone deleted them, and Shield wasn't offered again. Outside combat the duration is now one round, which core counts as `CONFIG.time.roundTime` seconds of world time, so the effect ends when the GM advances time or a combat round passes.

### Forced Critical Hit, marks, ability change (B5, B6, B20)

**Forced Critical Hit after a later change (B5).** An attack within 5 feet of a Paralyzed or Unconscious creature is a Critical Hit if it hits. The module decided this once, inside the roll's evaluate, by setting the roll's critical threshold to the d20 it rolled. Anything that changed the total afterwards left that decision standing. Precision Attack or a Heroic Inspiration reroll that turned a miss into a hit gave a plain hit, and Cutting Words that pushed a forced crit below the AC left a hit and a Critical Hit on the card. The check now lives in `recheckForcedCrit()` in `advantage.js`, which reads only the saved roll data (total, target and the kept d20) and remembers the threshold the roll had before it was forced (`before` on the reason). The evaluate wrap calls it, and so does a `preUpdateChatMessage` hook on every update that carries rolls, in `rolls` or in RSR's flag. Every module write to a roll message goes through `message.update()`, and core lets a preUpdate hook change the data before it is saved, so bonuses, rerolls, subtractions and undos all get the check. dnd5e reads a crit from the d20 term (`D20Roll#isCritical` is `d20.total >= d20.options.criticalSuccess`), so the check sets the threshold on both the roll's options and the d20 term. A natural 1 never becomes critical, and a card forced by an older build falls back to 20 when the crit has to be taken off.

**Every mark effect counts (B6).** `marksOn()` kept only the first effect for each row of the marks table, so that a hand-enabled item effect and the module's own copy of the same spell gave one reason. That dedupe ran before the row's own checks. A fighter who missed two goblins carries two Studied Attacks marks, and only the first one was ever looked at, so attacks on the second goblin got no Advantage. Two protectors' Protection marks on one ally had the same problem when the first protector moved away. `marksOn()` now returns every active mark, and `addMarkReasons()` keeps one reason per row from the first effect that passes the row's checks. The reason carries the uuid of the effect that matched, so the next attack spends that effect.

**Ability changed in the attack dialog (B20).** dnd5e's attack dialog lets a player pick Strength or Dexterity for a Finesse weapon, and `_buildAttackConfig` writes the choice to the built roll's `options.ability`. The module only redid its reasons when the attack mode changed, so a barbarian who switched a rapier attack to Dexterity kept Reckless Attack's Advantage, and one who switched to Strength never saw the Reckless or Brutal Strike tag. The pre-roll hook now stores the ability next to the mode, and `onPostBuildAttack()` redoes the reasons when either one changes, keeping any tag the player clicked off.

### Class features (B7, B11, B12, B16)

**A failed save that later succeeds (B7).** Battle Master save maneuvers and Open Hand's Push and Topple apply their outcome the moment the save is posted. Countercharm, Indomitable, Heroic Inspiration, Stroke of Luck and Guarded Mind all rewrite the roll on that same save message, so the creature could end up with a successful save and the effect still on. `maneuvers.js` and `open-hand.js` now listen to `updateChatMessage` on the active GM's browser. When a save's rolls change and its total now meets the DC, `retract()` deletes the effects the outcome placed, moves a pushed creature back through `pushBack()`, and sets the entry's result to `rerolled` (or `rerolledMoved` when the creature moved after the push and the GM has to move it by hand). Every effect an outcome places carries the damage message's id (`maneuverFrom`, or `openHandTopple` for Topple's Prone), including a status switched on with `toggleStatusEffect()`, which returns the new effect in Foundry v14. Only saves the module can trust are followed: a GM-rolled save carries its own link (`maneuverSaveFor` / `openHandSaveFor`, passed as `data.flags` in `rollSavingThrow()`'s message config) and must be GM-authored, and a save rolled from a posted card counts only when the GM-written entry names its id (`saveId`). A success turned into a failure is left out, because nothing in the module can do that to a save.

**Transmuted and Distant on multi-ray spells (B11).** Scorching Ray, Magic Missile, Eldritch Blast and Chromatic Orb's leaps roll each ray as its own message from the same cast card. Transmuted Spell changes the damage type for the whole casting, but the button only changed the roll it sat under, and `castUsed()` then hid it on the other rays. Now the option is paid once and carried: every ray already rolled from the card gets the same change, and a ray posted later is converted on the roller's browser when it is created, or when its rolls arrive if RSR adds them after creation (`carryOver()`, `carryToCasting()`, `onCastingRoll()`, entry `carried`, hover `Metamagic.Carried`). Distant does the same for later rays' out-of-range tags. dnd5e 6 applies damage per roll by `options.type`, so changing the type on the message is enough for the damage tray.

**Precision Attack and Relentless (B16).** Relentless (Battle Master 15) gives a d8 once per turn when no Superiority Dice are left. Precision Attack hid itself at 0 dice. It now uses `relentlessFree()` and `spendDie()` from `maneuvers.js` and the same actor flag `relentlessTurn`, so Relentless spent on one maneuver is spent for all of them that turn. With dice left, a Shift-click uses Relentless.

**Heat Metal's GM-side targets (B12).** The GM handler re-read the targets with a helper that falls back to the current user's targets, and on the GM's browser that meant the GM's targets. It now reads only the damage message's `system.targets`, else the request's list, every uuid must be a token, and it marks the damage message `heatMetalDone` before rolling so a second request is refused (an in-memory set covers two requests that arrive together).

### Turns and groups (B17, B18, B19)

**Reset Initiative clears our groups (B17).** Core's `Combat#resetAll()` sets every combatant's initiative to null but leaves CombatantGroup documents alone, and core's `Combatant#_prepareGroup()` copies a group's value onto each member. So after a reset our group members still showed the old value, and dnd5e's Roll All and Roll NPCs skipped them. `wrapReset()` wraps `resetAll()` like `wrapSort()` wraps the sort: on a GM's browser it first sets our flagged groups' initiative to null with the `crowleys-qol.sync` option, then lets core reset the combatants. Resetting one member from its own menu doesn't go through `resetAll()`.

**Deleting the current combatant (B18).** Core then starts the next combatant's turn in the same round, usually at the same index, so `movedForward()` saw no forward move and turn prompts, Heroic Warrior and the group effect expiry did nothing. It now takes the combat as an optional third argument and also accepts a new current combatant in the same round when the previous one is gone from the combat. Previous Turn still fails, since the previous combatant still exists. When a group mate takes over from a deleted member, it is still the group's turn and nothing is posted again; the `deleteCombatant` hook notes the deleted member's group for that check.

**Call Lightning's targets (B19).** Call Lightning and Aura of Vitality prompts name no creature, and the press runs on the GM's browser, which can't see the player's targets. The button now sends the presser's targets with the query (`pressPrompt()`'s third argument). The GM side uses them only when the prompt names no creature, and keeps only tokens on a scene, once each, at most 50, leaving out hidden ones when a player pressed.

### Tests

Smoke: freeUse and quickRolled, `rollFromCard()` with a natural 20 below the AC and a natural 1 at it, `attackFor()` by timestamp, `knownMiss()` on a natural 20, the turn key across a deleted combatant, `untilYourNextTurn()` in and out of combat, Bardic Inspiration on death saves and initiative, `predatesBonus()`, a refused `repellingUndo` leaving the push used, Hew after a drop, plus the three blocks for B5, B6, B20, for B7, B11, B12, B16, and for B17, B18, B19. 537 of 537 pass.

## 7zz. 1.1.0 review tidy-ups (1.1.0)

Built on 2026-11-21. Not checked in Foundry yet. Small speed and tidiness items from the same review as 7zy. No behaviour a player sees should change, except that names with `<` now show correctly in tooltips. The lag check is the owner's to run with `tools/lag-probe.js`.

### Heat Metal's scan

Every concentration effect that was deleted made the active GM's browser walk every world actor and every token actor on every scene, looking for Heated Metal copies. `onDeleteEffect()` in `heat-metal.js` now returns unless the Heat Metal rule is ticked and the ended concentration was for Heat Metal. It reads the item through `concentrationItem()` (the id dnd5e saves on the effect in `flags.dnd5e.item`) and compares `item.identifier` with `heat-metal`. If the item no longer exists the scan still runs, so a copy left behind by a deleted spell is cleaned up.

### One copy of the chat log

`game.messages.contents` builds a new array of the whole log on every call (core: `this.values().toArray()`). Several lookups read only the newest few messages but ran while cards were drawn, so a log drawing 100 cards made 100 copies. `chatLog()` in `util.js` returns the array and keeps it until a `setTimeout(0)` runs, or until `createChatMessage` or `deleteChatMessage` fires, whichever is first. The hooks are registered on the first call. Used by `latestShotWith()` (firearm-reload.js), `castCard()` (instant-areas.js), `usageCard()` (area-targets.js), `breakerReasons()` (mage-slayer.js), and `lastTargetOf()` and `alreadyPosted()` (turn-prompts.js). Code that adds a message to the collection and reads the log in the same tick without a hook (only the smoke test does) gets the old array.

### Skipping actors in the aura refresh

`refreshScene()` in `aura-marker.js` runs after every debounced token move and called `homeScene()` for every actor on the scene, which for a linked actor can scan every scene's tokens. An actor with no marker effect, no wanted marker and not in the `extra` list (actors that just lost a token here) is skipped first, because `syncMarker()` would do nothing for it. The `extra` case still schedules the home scene, so the fix in 7zp (scenes fighting over one linked actor) is unchanged.

### Escaped names in tooltips

Core's `TooltipManager#activate` renders `data-tooltip` as cleaned HTML. Some labels already escaped names and some did not. Unescaped ones now go through `escape()` in `bardic-inspiration`, `chromatic-orb`, `colossus-slayer`, `countercharm`, `cunning-strike`, `cutting-words`, `declared-reactions`, `divine-smite`, `firearm-reload` (`labelFor()`), `great-weapon-master`, `heat-metal`, `indomitable`, `instant-areas`, `mage-slayer`, `mark-and-hex`, `metamagic`, `multi-ray`, `parry`, `peerless-skill`, `precision-attack`, `savage-attacker`, `sculpt-spells`, `shield`, `sneak-attack`, `strike-dice`, `stroke-of-luck`, `tactical-mind` and `weapon-masteries` (targets). Heroic Inspiration's name is a lang string, so it needed nothing. The advantage tags build their tooltips from lang strings with names inside, and no `Advantage` string has markup, so `makeChip()` escapes the whole tooltip. The engine escapes the fallback label (`source.name`, `entry.name`), and `plain()` turns a label back into text for `aria-label`. Text that goes to `ui.notifications` or `textContent` is not escaped, and values that callers already escaped were left alone.

### Tests

Smoke block "1.1.0 review tidy-ups" at the end of the file: a non-Heat-Metal concentration ending scans no actors, Heat Metal's scans once, and with the rule off nothing is scanned; `chatLog()` copies once per tick, again after a created message and again after the tick. One earlier check in the Mage Slayer block now waits a tick after changing the log by hand. 465 of 465 pass.

## 7zy. 1.1.0 review fixes (1.1.0)

Built on 2026-11-21. Not checked in Foundry yet. A whole-codebase review of the 1.1.0 code (commit `fe12c70`) found these, and they ship as part of 1.1.0 (owner, 2026-11-21). The threat model is the one in section 7zd: a player can edit any chat message they wrote, flags and used entries included, and can send any GM query with any data. `askGM()` reads a handler that returns nothing as done, and only `false` as a refusal.

### Weapon masteries answered "done" when they did nothing

`checkRequest()` and the Topple, Slow, Sap, Vex and Push handlers used a bare `return;` when they refused, which `askGM()` reads as success. The worst case was Push with the GM viewing another scene: `pushToken()` returned null, the player still got a "Push 10 ft" marker whose undo did nothing, and `pushDone` was already true, so the mastery could never be tried again on that attack. `checkRequest()` set `${key}Done` before any work was done.

Now every handler goes through `masteryHandler(key, apply)`. It checks the request, runs `apply`, and sets `${key}Done` only when `apply` didn't return false. Every path where nothing happened returns false: Topple with its setting off or no save rolled, an effect that couldn't be created, Push on a creature larger than Large, with no attacker token, on another scene, with `pushToken()` null, or stopped by a wall (the wall line still goes to chat). A set of `messageId.key` strings in progress refuses a second request while the first is still running, since `${key}Done` is saved only at the end. On the player's side Slow, Sap, Vex and Push warn with `Masteries.Refused` and add no marker, and Topple posts its manual save line as before.

### Mastery targets

`checkRequest()` took the target with `tokenFrom()`, so a player could name any token on any scene. It now uses `requestedToken(message, target)`: one of the attack's saved targets, or any token when the attack saved none, the same rule as the newer handlers.

### Mastery undo could run another attack's note

`masteryUndo` read the note id from `flags.crowleys-qol.undoNote.<key>` on the player's attack, which the player can edit. Pointing it at another attack's GM note undid that one. The handler now runs a note only when its `undo.attack` is this attack's id and `undo.key` is the key asked for. `runNoteUndo()` returns false when there was nothing to undo, and the player's undo marker warns with `Masteries.UndoRefused`. The GM's own Undo button on the note is unchanged. Notes from versions so old that they lack `attack` and `key` can still be undone by the GM's button, though not from the player's marker.

### Pushes undone after the creature walked away

`pushBack()` moved a token back whenever the `from` it was given matched the token's `pushedFrom` flag. That flag stays on after a push nobody undid, so a later undo (honest or forged, through Open Hand, Brutal Strike, Crusher or Repelling Blast) could snap the token back from wherever it had walked since. `pushToken()` now also saves `pushedTo`, the spot it moved the token to, rounded to whole pixels. Without `trusted`, `pushBack()` refuses unless the token's saved position (`token._source`, see "Token positions mid-move" in CLAUDE.md) is within a pixel of it. A token pushed by an older build has no `pushedTo`, and for it the old check alone applies. A GM's own note still passes `trusted: true` and moves the token wherever it is. Both flags are cleared when it goes back.

### Eldritch Smite's undo took Prone off anyone

`eldritchSmiteUndo` called `toggleStatusEffect("prone", { active: false })` on whatever token the used entry's `proneToken` named, and the entry is on the warlock's own damage message. Core's `Actor#toggleStatusEffect` returns the ActiveEffect it creates, so `eldritchSmiteProne` now sets flag `eldritchSmite` (the damage message's id) on it, and the new entry has `flagged: true`. For such an entry the undo deletes only an effect on that token carrying this message's id. A Prone placed any other way, or placed again after someone removed ours, is left alone. Entries saved by older builds have no flagged effect, so for them the token must pass `requestedToken()`. That rests on the message's saved targets, which the author can also edit, so it is weaker; those entries age out of chat.

### Cunning Strike's automatic saves

`cunningStrikeSave` was tied to no message. With `cunningStrikeAutoSaves` on, the rogue's owner could send up to 10 token or actor uuids as often as they liked, and every failed save got the strike's condition. It now matches `stunningStrikeSave` and `maneuverSave`: it takes `{ messageId, strike, targets }`, starts with `ownSpeaker()`, needs a damage message with a Cunning Strike entry whose `strikes` list holds that strike's activity name, takes each target through `requestedToken()` (duplicates dropped, at most 10), and writes the strike into the entry's `saved` list before rolling, so each strike rolls once per message. The activity, and with it the DC and ability, is found on the rogue by name as the picker does; the request no longer sends an activity uuid. `startStrike()` sends the message id, and `targetUuids()` now prefers the damage roll's saved targets over the user's current ones, since only saved targets pass the GM's check.

### Sweeping Attack

The `maneuverSweep` handler posts a GM-written damage card with `flavor` set to the maneuver's name, and core's chat template draws flavor as HTML. The name is now passed through `escape()`. On the player's side Sweeping Attack spent the die before the GM answered. It now spends only after `askGM("maneuverSweep", ...)` returned true; on a refusal the entry gets result `refused` (hover text `Maneuvers.Result.refused`) and the warning `Maneuvers.SweepRefused`. A sweep that misses the second creature still spends the die, as the rule says.

### Accepted risk: markUsed and ac5eOnce

`markUsed` (`onGMMarkUsed()` in `marks.js`) and `ac5eOnce` (`onGMUseUp()` in `ac5e-flags.js`) delete a once-only mark or a `once` AC5E `grants.` effect for anyone who asks, with no roll involved. A sound check would tie the request to the roll that used the effect. dnd5e fires `dnd5e.rollAttackV2` and `dnd5e.rollSavingThrow` after `buildPost()`, so a plain dnd5e roll has its message by then (and `rolls[0].parent`). RSR rolls with `create: false`, though, so on an RSR quick roll there is no message to check, and Guiding Bolt would stop being used up for players. `consumeOnce()` runs on `dnd5e.postD20TestRollConfiguration` and `postDamageRollConfiguration`, before dnd5e evaluates or posts anything. So both handlers stay as they were, each with a one-line comment. The harm is small: a player can use up a mark early, which takes an Advantage or Disadvantage away from a roll, and does nothing else. A possible later check is that the mark's holder is one of the sender's current targets (`User#targets` is synced to the GM's browser), which works only while the GM views the same scene.

### Tests

Smoke section 4: `masteryPush` with no attacker token refuses twice and leaves `pushDone` unset; `masterySlow` refuses a creature that isn't a saved target, places the effect on one that is and sets `slowDone`, and refuses a second request; `masteryUndo` refuses a GM note for another attack and one for another mastery; `repellingUndo` won't move a token that walked off its `pushedTo` and moves it while it stands there; `eldritchSmiteUndo` refuses an old entry naming a creature the damage wasn't aimed at and leaves an unflagged Prone, and deletes the flagged one `eldritchSmiteProne` placed; `cunningStrikeSave` refuses the old request shape, a creature that isn't a saved target and a strike the roll didn't use, rolls each target once with the activity's DC, and refuses the same strike again. Section 17: the escaped flavor, and a refused and an accepted Sweeping Attack spending nothing and one die. All 20 new checks fail against the files of commit `fe12c70`. 459 of 459 pass.

## 7zx. Heroic Inspiration on rolls the GM made (1.1.0)

Built on 2026-11-21. Not checked in Foundry yet. 2024 only.

### What was wrong

The engine drew a roller's buttons only when the user owned the speaker actor and could edit the message (`message.canUserModify(game.user, "update")`). Foundry allows that only for the message's author or a GM. Rolls a player clicks are theirs, so they worked. A roll the GM makes for a player's character is the GM's message, and the player saw no Heroic Inspiration button on it. That happens when the GM presses the character's button on a dnd5e request card (`RequestMessageData` shows every target's button to a GM, and the roll belongs to whoever pressed it), rolls a save from a card's save tray with the character selected, rolls from the character sheet, or one of our auto-save settings rolls the save on the GM's browser.

### What changed

- `engine.js`: `ownedActor()` returns the speaker when the user owns it. When the user can't edit the message, `findButtons()` runs with `viaGM` and keeps only modifiers that have the new field `viaGM: true`. Used markers and refunds still need the right to edit. Cast card rows follow the same rule.
- `heroic-inspiration.js` sets `viaGM: true`. `use()` rerolls on the player's own browser as before when it can edit the message. Otherwise it sends `askGM("heroicInspiration", { messageId, rollIndex })` and warns when the GM side refuses.
- The GM query refuses unless the setting is on and the rules are 2024, the sender owns the speaker actor (`ownSpeaker()`), could see the message (`visibleTo()`, moved to `socket.js` from `reactions.js` so both use it), the actor's inspiration is on, the message isn't initiative or a death save (`isSettledD20()`), the roll at that index is a `D20Roll` starting with a d20 that didn't fail automatically, and the message has no Heroic Inspiration entry yet. A set of message ids in progress stops two requests at once from rerolling twice. Then the shared `reroll()` calls `rerollD20()`, which saves through `updateRollMessage()`, and turns the inspiration off after the roll is saved.

### Why only Heroic Inspiration

The other roll modifiers spend items or effects on the player's side, and each would need its own GM handler with its own checks. `viaGM` lets a later modifier opt in once it has one.

### Limits

- A GM must be connected, as for every GM query.
- A roll the GM made blind, or whispered only to GMs, shows the player no row, so there is no button.
- Dice So Nice throws the new d20 from the GM's browser.

### Tests

Section 24 of `tools/smoke.mjs`: the button drawn for a player on a GM-authored save, Bardic Inspiration hidden there, the click going through the query with the used entry saved and the inspiration spent after, and refusals for no inspiration, a roll already rerolled, a sender who doesn't own the actor, a blind roll, a whisper to someone else, a death save, initiative, a bad roll index, a damage roll, an automatic failure, a missing message and the off setting, with nothing spent by any refused request.

## 7zw. Countercharm and Stroke of Luck (1.0.12)

Built on 2026-11-21. Not checked in Foundry yet. 2024 only (the owner wants no 2014 work).

### What the PHB items already do

I read both from a copy of the PHB classes pack with Foundry's `classic-level`.

- Countercharm (`countercharm`, `phbbrdCountercha`): description plus one utility activity, "Counter", with a reaction activation and no consumption. The feature has no uses. The 2024 text: a failed save by you or a creature within 30 feet, against an effect that applies Charmed or Frightened, can be rerolled with Advantage as a Reaction.
- Stroke of Luck (`stroke-of-luck`, `phbrgeStrokeOfLu`): description plus an empty utility activity. The item has `uses` max 1, recovery on a Short Rest (`sr`, `recoverAll`), so `system.uses.value` is the number left and `changeSpent()` spends it.

### Stroke of Luck

A roll modifier (`rollType` "d20") under a failed attack, check or save. It hides on initiative and death saves (`isSettledD20()`), on a natural 20, and on a roll that already shows a 20. With a known DC it hides when the user can see the roll succeeded: attacks follow Attack Roll Visibility (`resultKnown()` and `misses()`), checks and saves follow the card's `shouldDisplayChallenge`. When the result is hidden, or the roll has no DC, the button shows and the use is spent either way, the same trade Cutting Words makes so nothing leaks.

`setD20()` in `rolls.js` copies the roll, sets the kept d20 result to 20 (with advantage the discarded die is left alone), drops a stale `count` from that result, and sets `_total` to the old total minus the old d20 plus 20 (a Foundry internal, like the other combining helpers). It saves through `saveRolls()`, so Dice So Nice and RSR are handled by `updateRollMessage()`. The used entry keeps the old roll and the new total, so the marker can undo it while the roll is unchanged, and undo gives the use back. A natural 20 is a Critical Hit by dnd5e's own `isCritical` (the d20 total against the critical threshold), so the owner's choice needed no extra flag. The attack's damage is rolled separately and is not redone, as with every attack reroll here.

The GM owns every actor, so the engine already shows the button to the GM for creatures no player owns.

### Countercharm

A reaction registered with `registerReaction()`. `appliesTo()` accepts saves (not death saves) whose card applies Charmed or Frightened. It reads the card through `appliesStatus()`, the Aura of Courage check widened to a list of statuses: it finds the activity behind the save and looks for an effect profile whose effect has one of the statuses. A posted save has no `message.data`, so `appliesStatus()` falls back to `message.getOriginatingMessage()`. A save with no readable cause gets no button.

Sources: the bard's own save (`offeredTo()`, now exported from `reactions.js`, so a player is offered their own bard and the GM only a bard no player owns) and every other bard within 30 ft (`reactorsNear()`). No hostility check, since the text says "a creature within 30 feet". Incapacitated bards are skipped. One Countercharm per save, any bard, since the new roll stands.

The button hides when the user can see the save succeeded. When the DC is hidden from them it shows on every save from such a card, like Cutting Words.

`apply()` on the GM side checks the feature is the actor's own, that the save really failed (the GM always sees the DC), that nothing countered it yet, and that the roller is the bard or within 30 ft, then calls `rerollD20()` with the new `advantage` option. That sets `advantageMode` to Advantage, or to Normal when the save had Disadvantage (they cancel), before dnd5e applies it to the fresh roll. The reroll uses the actor's own bonuses from the original terms. Nothing is spent. There is no undo, because the new roll stands by the rules.

### Settings

`countercharmEnabled` (Bard tab) and `strokeOfLuckEnabled` (Rogue tab), both on by default. No migration batch is needed, since they are plain toggles.

### Limits

- Countercharm needs the card to name its effect. A save the GM asks for by hand, or from a feature whose effect isn't an Active Effect with the status, shows no button.
- The reaction isn't tracked, and the bard hearing the creature is left to the table.

### Tests

Section 23 of `tools/smoke.mjs`: Stroke of Luck on attacks, checks and saves, hidden on a pass, a natural 20, initiative, death saves, damage cards, no use and no feature, kept under hidden results, setting the d20 (with and without advantage), the used entry and spent use, the undo and its refusal, and the off setting; Countercharm's `appliesTo()` for Charmed, Frightened, other effects, no cause and non-saves, the sources (within 30 ft, beyond, the bard's own save, hidden DC, GM and player ownership, incapacitated), and the GM handler (reroll with Advantage, Disadvantage cancelled, second use refused, refusals for a passed save, range, an unreadable cause, a foreign feature and the off setting).

## 7zv. Vicious Mockery and more turn prompts (1.0.11)

Built on 2026-11-21. Not checked in Foundry yet. 1.0.10 was dropped with no code (Radiant Strikes), and the owner kept the number 1.0.11 to match the roadmap.

### What the PHB items already do

I read every item from a copy of the PHB spells pack with Foundry's `classic-level`, as in 7ze.

- Vicious Mockery (`vicious-mockery`, `phbsplViciousMoc`): a save activity that applies an empty effect, "Mocked", with dnd5e's pseudo expiry `targetEnd`. dnd5e removes it at the end of the target's next turn (`PSEUDO_EXPIRIES` in `ActiveEffect5e`), but nothing reads it, so the Disadvantage was never given.
- Cloud of Daggers: one damage activity, no save.
- Evard's Black Tentacles (identifier `black-tentacles`, not `evards-black-tentacles`): one Strength save activity that applies Restrained on a failure.
- Wall of Thorns: two cast saves (Create Wall, Create Circle) for the piercing damage, then "Traversal Save" (`dMiM7Qec4keU3w7B`), whose activation type is empty, for the slashing damage on later turns.
- Stinking Cloud: a Create Cloud utility activity and a "Start of Turn Save" with the Stinking Poison effect.
- Insect Plague: one Constitution save activity.
- Flaming Sphere: a summon activity and a save activity. The sphere is a summoned token, and dnd5e writes `flags.dnd5e.summon.origin` (the spell's uuid) onto its actor.
- Call Lightning: "Lightning Strike", "Cast Spell" and "Lightning Strike (Storm)". The item's note says later strikes spend no slot.
- Aura of Vitality: "Create Aura" and "Start of Turn Heal" (empty activation type), both 2d6 healing.

None of them rolls anything when a turn starts or ends. Every area spell has an item-level template, so dnd5e places a region with `flags.dnd5e.item`, which `inRegion()` already reads.

Create Bonfire and Sickening Radiance are Xanathar's spells and aren't in the installed PHB. The owner chose to drop them.

### Vicious Mockery

One row in `MARKS`: `on: "self"`, Disadvantage, `once`. The effect sits on the mocked creature, so the row adds a reason to that creature's own attack, the way Warding Flare does. It matches by the source item's identifier (dnd5e's effects tray copies the effect with `system.origin` and `_stats.duplicateSource`), or the PHB id in those uuids. `once` puts the effect's uuid on the reason, and `useUpMarks()` deletes the effect after the attack, through the GM query `markUsed` when the roller doesn't own it. A mocked creature that makes no attack loses the effect at the end of its next turn through dnd5e's expiry. The tag reads `Why.MarkMocked`. New `conditionRules` key `viciousMockery` (`MOCKERY_RULES`), ticked once in older worlds by the `mockeryRulesAdded` batch.

### New turn prompt rows

| Row | Find | When (2024) | Use |
|---|---|---|---|
| `cloudOfDaggers` | region | turn end | damage |
| `blackTentacles` | region | turn end | save |
| `wallOfThorns` | region | turn end | save, `trigger` |
| `stinkingCloud` | region | turn start | save |
| `insectPlague` | region | turn end | save |
| `flamingSphere` | summon, 5 ft | turn end | save |
| `callLightning` | own | caster's turn start | save |
| `auraOfVitality` | own | caster's turn start | heal, `trigger` |

The region rows use the existing `IN_AREA` timing, except Wall of Thorns (always turn end) and Stinking Cloud (always turn start), whose texts say so in both rule sets.

`trigger: true` makes `promptActivity()` pick the activity of the right type whose activation type is empty first, since the PHB keeps the cast activity first and the later-turn one after it. Without `trigger` a row still takes the first activity of its type, so the older rows are unchanged.

`find: "summon"` (`nearSummon()`): every token on the scene whose actor has `flags.dnd5e.summon.origin` pointing at an item with the row's identifier, while that item's actor concentrates on it, within `row.feet` of the creature (`withinFeet()`). The sphere itself and other tokens summoned by the same spell are skipped.

`find: "own"`: the creature whose turn it is concentrates on the spell. The prompt has no target. Call Lightning's press posts the Lightning Strike save card with `freeUse()`, so no area is placed and nothing is spent; the player targets the creatures within 5 ft of the point and rolls from the card. Aura of Vitality's press rolls the healing, which the player applies to one creature from the card. A spell cast during the caster's turn first prompts at the start of the next one, which is what both spells say.

### Settings

Eight new `turnPrompts` keys (`ADDED_TURN_PROMPTS`), ticked once in older worlds by the `turnPromptsAdded` batch in `ADDED_CHOICES`. There was no earlier batch for `turnPrompts`, so this is the first.

### Owner's choices (2026-11-21)

Version 1.0.11. Create Bonfire and Sickening Radiance dropped. Flaming Sphere prompts creatures that end their turn near the sphere, not a button on the caster's turn. Call Lightning and Aura of Vitality prompt at the start of each of the caster's turns while concentrating, and Call Lightning's card is posted with no area and no targets.

### Limits

- Wall of Thorns, Cloud of Daggers, Black Tentacles and Insect Plague also hit a creature that enters the area. Movement isn't tracked (parked with the movement group).
- "Only once per turn" isn't tracked. A creature that entered and took the damage earlier in its turn still gets the turn-end prompt; the GM skips it.
- Flaming Sphere ramming (the caster's bonus action) is left to the PHB save activity on the sheet.
- Call Lightning's storm version isn't prompted. The strike is always the plain one.
- Stinking Cloud's Poisoned lasts "until the end of the current turn" through the PHB effect's own `turnEnd` expiry.

### Tests

Section 22 of `tools/smoke.mjs` (22 checks): the migration batches; the Mocked effect read as the mark, Disadvantage on the mocked creature's attack and nothing on its checks or saves, and the effect deleted after the attack; `trigger` picking Traversal Save and Start of Turn Heal while other rows keep the first activity; Black Tentacles and Stinking Cloud regions; Flaming Sphere near, far and the sphere itself; Call Lightning's `own` find; a turn change posting the turn-end rows and not the turn-start one, and the caster's turn-start prompts with no target; Call Lightning's press posting a free save card with no area; Aura of Vitality's press rolling the heal; and a press refused once its row is unticked. Section 7's count of `turnPrompts` keys is now 17.

## 7zu. Evoker Sculpt Spells (1.0.9)

Built on 2026-11-21. Not checked in Foundry yet. Setup: a 2024 wizard from the Player's Handbook module with the School of Evocation subclass at level 6 or higher, casting a save spell of the Evocation school such as Fireball.

### What the PHB item already does

I read the item from a copy of the PHB classes pack with Foundry's `classic-level`, as in 7ze. Sculpt Spells (`sculpt-spells`, `phbwzdSculptSpel`) has a description and no activities or effects. Nothing in dnd5e reads it. The rules: when the evoker casts an Evocation spell that affects other creatures they can see, they choose 1 plus the spell's level of them. Those creatures succeed on their saves against the spell and take no damage where a success would take half.

That is what Careful Spell (7zs) already does for a sorcerer, with a different count and no cost. So both now share one file.

### Shared code (`roll-mods/spared.js`)

Careful's pieces moved out of `metamagic.js` unchanged in behaviour:

- `castCard(message)`: the usage card a roll came from, or the card itself.
- `unrolledTargets(message)`: the card's `system.targets` (or the user's targets when the card saved none) that haven't rolled a save from it.
- `pickCreatures(title, creatures, max, { intro, confirm, tooMany, checked })`: the checkbox dialog. Each feature passes its own texts, and `checked` lists rows ticked at the start. More than `max` refuses.
- `trustedEntries(card, matches)` and `namedOn(card, matches, actor)`: a card's used entries are only read when its author is a GM or owns the caster. `matches` picks the feature's entries, so Heightened uses it too.
- `registerSpared({ enabled, matches })` and `initSpared()`: one `dnd5e.preCalculateDamage` hook. When the tray's multiplier is 0.5 (a successful save against a half-damage spell, see 7zs for `#saveMultiplier()`) and the damage card's cast card names the actor in an entry of an enabled feature, the multiplier becomes 0.

### Sculpt Spells (`modifiers/sculpt-spells.js`)

The `sculptSpells` button (`rollType: "usage"`) sits at the bottom of the cast card when:

- the card's item is a spell with `system.school` "evo" and its activity is a save,
- the caster has the `sculpt-spells` feature,
- at least one target other than the caster hasn't saved, and
- the card has no Sculpt entry yet.

The limit is 1 plus the level the spell was cast at, read from `getAssociatedItem({ scaled: true })` and `getRollData().item.level` as Multiple Rays does. A cantrip counts as level 0. The caster is left out of the list, since the feature says other creatures. Creatures whose token disposition matches the caster's token (or its prototype token when the caster has none on the scene) start ticked, up to the limit. The chosen creatures go into the used entry as `{ actor, token, name }`, like Careful. It spends nothing, so there is no refund.

When a chosen creature rolls a save from the card, `sculptSaveReasons()` finds the card through the save's `system.origin` and adds a `who: "sculpt"` tag with `succeed: true`. `forceSucceed()` in `advantage.js` raises the total to the DC, after `forceFail()`. The damage half comes from the shared hook above.

Area targeting (7zk) already writes the creatures in a placed area onto the cast card, so the list is ready once the area is down. "That you can see" is left to the player.

### Limits

Saves posted from a new card later (a turn prompt for Wall of Fire, say) aren't covered, as with Careful. The caster's own player could add an entry by hand; the GM can click the tag off in the save dialog.

### Settings

`sculptSpellsEnabled` (on), on a new Wizard tab. 2024 rules only.

### Owner's choices (2026-11-21)

The picker starts with allies ticked. 2024 rules only, though the 2014 text reads the same. A new Wizard tab in the settings menu.

### Tests

Section 21 of `tools/smoke.mjs` (14 checks): the button on an Evocation save card and not on another school, a spell with no save or a caster without the feature; the picker leaving out the caster with allies ticked and a limit of 1 plus the cast level; the entry, and no second button; the save tag for a chosen creature and none for another; zero damage where half; the trust check on the card's author; a cantrip refusing two creatures; and the setting. Section 19's Careful checks still pass through the shared code.

## 7zt. Flurry of Blows and Open Hand Technique (1.0.8)

Built on 2026-11-21. Not checked in Foundry yet. Setup: a 2024 monk from the Player's Handbook module with Monk's Focus, an Unarmed Strike item, and the Warrior of the Open Hand subclass at level 3 or higher.

### What the PHB items already do

I read the items from a copy of the PHB classes pack with Foundry's `classic-level`, as in 7ze. Monk's Focus (`monks-focus`) has two utility activities for Flurry of Blows: "Flurry of Blows" (`2ghJTBhilLrFn9xT`, monk level 9 and below) and "Flurry of Blows (Heightened)" (`r0ou3Al6Dn3tgUC6`, level 10 and up). Both spend one use of Monk's Focus and do nothing else. No attack is rolled. The monk's Unarmed Strike (`unarmed-strike`) has an attack activity and a Grapple/Shove save.

Open Hand Technique (`open-hand-technique`) has three activities with the trigger "Whenever you hit a creature with an attack granted by your Flurry of Blows":

| Activity | Id | What it does |
|---|---|---|
| Addle | `1jdSaWanuRrdkVs3` | Utility. Its "Addled" effect has no changes and no statuses, a reminder only |
| Push | `XoaS0RtDCGAqrQsf` | Strength save against the Wisdom DC. Moves nothing |
| Topple | `5Qgc0K3TfuonkPIG` | Dexterity save. Its effect is dnd5e's Prone from the system's effects pack, placed by the tray only on a click |

dnd5e has no way to tell a Flurry attack from any other Unarmed Strike, so the trigger is left to the player.

### Flurry of Blows (`modifiers/flurry-of-blows.js`)

The monk picks Flurry of Blows from Monk's Focus as usual (Favorites or a Tidy 5e pin open dnd5e's activity list; that part is not ours). A `dnd5e.postUseActivity` hook on the user's own browser sees the activity. `flurryStrikes()` matches it by the PHB id or by name ("Flurry of Blows", with "Heightened" for three strikes) on an item whose identifier is `monks-focus`. Then:

1. The actor's Unarmed Strike attack activity is used with `useQuietly(activity, freeUse())`, so dnd5e posts the card with nothing spent and no dialog. The card gets `flags.crowleys-qol.flurry = { total, from }`.
2. The first strike is rolled with `rollFromCard()` when the user has exactly one target. With no target or several, the button waits for the player. When RSR quick-rolls the card (`flags.rsreforged.quickRoll`) or the card already has an attack, RSR's roll is the first strike and ours is skipped.
3. A usage button (`flurryStrike`, built like `multi-ray.js`) sits at the bottom of the card with the strikes left as its badge. The count is the card's flag total minus `getAssociatedRolls("attack")`, so RSR's rolls count too. Shift-click rolls every strike left.

Every attack and damage our button rolls carries `flags.crowleys-qol.flurryFrom` (the card id). `flurryCard()` finds the card from either that flag or `getOriginatingMessage()`, which covers rolls RSR made from the card. The card only counts while its item is an Unarmed Strike.

### Open Hand Technique (`modifiers/open-hand.js`)

The `openHand` icon goes under damage from a Flurry card that didn't miss a known AC, for a monk who has the feature. A `pickOption()` picker lists the activities found (by id, then name, then save ability: Strength is Push, Dexterity is Topple). One technique per hit: the icon hides while an Open Hand entry on that hit is active (`activeUse()` from `weapon-masteries.js`), and comes back after an undo.

- **Addle**: GM query `openHandAddle`. The active GM copies the PHB Addled effect (read with `profileEffect()`) onto the target, lasting until the start of the target's own next turn (`untilYourNextTurn(target, "turnStart")`), and adds a refundable used entry. The copy carries `flags.crowleys-qol.openHandFrom` (the damage message id), so the undo only removes that copy.
- **Push and Topple**: the monk's browser adds an entry with no result, then posts the save card for the hit's target with `consume: false` and `flags.crowleys-qol.openHandFrom`. When a save is rolled from that card, the active GM's `createChatMessage` hook (the same pattern as Stunning Strike and the maneuvers) checks the card belongs to the damage roller, finds the open entry for that technique and applies a failure once per creature (`openHandDone`). With `openHandAutoSaves` on, GM query `openHandSave` rolls the save on the GM's browser instead.
- **A failed Push**: the GM's browser asks 5, 10 or 15 ft (`pickPushDistance()` now takes a list of distances) and moves the token with `pushToken()`, which saves the old spot on the token. The 2024 text has no size limit, so none is checked.
- **A failed Topple**: Prone through `toggleStatusEffect()`, or "already Prone". No undo, as with Stunning Strike.

GM query `openHandUndo` undoes Addle or Push: Push goes back through `pushBack()`, which refuses when the spot on the entry doesn't match the one saved on the token, since the entry sits on a message the player can edit. The damage stays.

### Checks the GM side makes

Every handler refuses while `openHandEnabled` is off, when the sender doesn't own the speaker (`ownSpeaker()`), when the hit isn't from a Flurry card, when the actor lacks the feature, and when the token isn't one of the hit's saved targets (`requestedToken()`). `openHandAddle` refuses a hit that already has an active technique. `openHandSave` refuses with its setting off, with no open entry, or while one is already rolling. A player could still flag their own Unarmed Strike card as a Flurry card; that only offers their own feature on a hit, and the GM sees the card.

### Settings

On the Monk tab: `flurryOfBlowsEnabled` (on), `openHandEnabled` (on), `openHandAutoSaves` (off). 2024 rules only.

### Owner's choices (2026-11-20)

The sheet side stays dnd5e's. Flurry posts the Unarmed Strike card and rolls the first strike, with a next-strike button for the rest. Only Flurry strikes get the Open Hand icon, one technique per hit. Push asks 5, 10 or 15 ft on the GM's browser. Saves post the card, with an optional setting for the GM to roll them.

### Tests

Section 20 of `tools/smoke.mjs` (20 checks): the strike count for each Monk's Focus activity, the posted card with nothing spent and the first strike, the button's badge and Shift-click stopping at the total, no button on an ordinary Unarmed Strike card, the icon under a Flurry hit only, `openHandAddle` refusals (setting off, not a Flurry hit, wrong target, not the owner) and its effect copy, one technique per hit, `openHandUndo` for Addle and a second undo refused, `openHandSave` rolling Topple and refusing a repeat, and the push undo refusing a spot that doesn't match.

## 7zs. Sorcerer Metamagic (1.0.7)

Built on 2026-11-20. Not checked in Foundry yet. Setup: a 2024 sorcerer from the Player's Handbook module with Font of Magic and some Metamagic options.

### What the PHB items already do

I read the Metamagic items from the PHB classes pack. Each of the ten options is a feat with one utility activity whose only job is an `itemUses` consumption of `feat:font-of-magic` (1 point, 2 for Heightened and Quickened). The activation condition text says when to use it, and nothing else happens. Font of Magic holds the points (`uses.max` is `@scale.sorcerer.points`, all back on a Long Rest). So every option leaves its effect to the table.

Quickened, Twinned, Subtle and the slot conversions need nothing more: they change casting time, the slot level or components, which the PHB activity's spend already covers. The other seven get buttons.

### One picker per place

Like the maneuvers, each place gets one Metamagic button that opens a picker of the options the sorcerer knows (`featureItem()` by identifier), has ticked in the setting and can pay for. A single option skips the picker. The button's badge is the Sorcery Points left, read from Font of Magic through `findLinkedItem()` on the option's consumption target.

| Place | Modifier | Options |
|---|---|---|
| Under spell damage | `metamagicDamage` (`rollType: "damage"`) | Empowered, Transmuted |
| Under a spell attack | `metamagicAttack` (d20) | Seeking, Distant |
| Cast card | `metamagicCast` (`rollType: "usage"`) | Heightened, Careful, Extended |

A spell is an item of type `spell` on the message (`getAssociatedItem()`). Healing rolls never get the damage options.

Points are spent with `changeSpent()` after the roll is saved, as everywhere else. Each used entry carries `option` and `cost`.

### One option per casting

The PHB allows one Metamagic option per spell, except Empowered and Seeking. `castEntries()` collects the Metamagic entries on the cast card and on every attack and damage message made from it (`getAssociatedRolls()`), and `castUsed()` hides the casting options (Transmuted, Distant, Heightened, Careful, Extended) once one is there. A roll that came from no cast card has nothing to check against, so it can't enforce the rule.

### Empowered Spell

`lowestDice()` lists the roll's active `Die` results, lowest first, ties to the bigger die. The first picker step asks how many to reroll, from the Charisma modifier (minimum one) down to one, and each row shows the dice that would go. The rerolled dice are evaluated in one `Roll` so Dice So Nice throws them once, each with its term's modifiers so Elemental Adept's `min2` still counts. The old results are marked inactive and rerolled, the new ones added, and `_total` is set by hand (a Foundry internal, as in Piercer).

### Transmuted Spell

Changes `options.type` on the one damage roll, which is how dnd5e applies damage. Offered only when that roll's type is in the list.

### Seeking Spell

Shown under a spell attack that missed a known AC, has no AC, or whose result the player can't see (Attack Roll Visibility "none"). `rerollD20()` replaces the d20 and the new roll stands.

### Distant Spell

Out of range is only a warning in this module, so the attack has already rolled when Distant matters. The out-of-range reason in `distanceReasons()` now saves its numbers (`gap`, `long`, `units`, and `touch` for a Touch spell, which `attackRange()` treats as 5 ft). `withinDistant()` allows twice the long range, or 30 ft for Touch. Picking Distant marks that reason `distant` on the saved roll, so the grey out-of-range tag becomes a Distant Spell tag, and spends the point. Before the roll, `warnOutOfRange()` adds a line naming Distant Spell when `distantCovers()` says it would reach. Reasons saved before 1.0.7 have no numbers, so old cards never offer it.

### Heightened and Careful Spell

Both need the targets named before they roll. The cast card's picker lists the card's `system.targets` (or the user's targets when the card saved none), leaving out creatures that already rolled a save from that card. Heightened picks one, Careful up to the Charisma modifier in a checkbox dialog (more than that refuses, so the player picks again). The chosen creatures are saved in the used entry as `{ actor, token, name }`.

When a creature rolls a save from that card, `onPreRoll()` finds the card through the save's `system.origin`, as Aura of Courage's "Immune to Frightened" tag does, and `metamagicSaveReasons()` adds:

- Heightened: a Disadvantage tag (`who: "metamagic"`, mode -1). The 2024 text says saves against the spell, so every save rolled from that card counts. Later saves posted from a new card (a turn prompt, for example) are not covered.
- Careful: a tag with `succeed: true`. `onPostConfiguration()` wraps `evaluate()` and `forceSucceed()` raises a total under the DC to the DC, keeping what was rolled for the tooltip. It runs after `forceFail()`, so Careful wins over a Paralyzed creature's automatic failure.

dnd5e's damage tray halves damage for a creature whose save from the card succeeded (`#saveMultiplier()` reads the card's `outcomes`, which come from the save total). Careful says no damage instead of half, so a `dnd5e.preCalculateDamage` hook sets `options.multiplier` from 0.5 to 0 when the damage card's cast card names that actor in a Careful entry. The tray passes the damage card as `origin` when applying and as `originatingMessage` when it works out its preview, and the hook reads either.

The entries sit on the caster's cast card, which its author can edit. They are only read when the card's author is a GM or owns the caster, so a player can't name creatures for someone else's spell. The caster's own player could still write an entry without spending points; the GM can click the tag off in the save dialog.

### Extended Spell

Offered on the cast card of a spell whose duration is a minute or longer. It sets `flags.crowleys-qol.extended` (the card id) on the caster's concentration effect for that spell (`concentrationItem()`), and a concentration save while such an effect exists gets an Advantage tag. The doubled duration is left to the table, as the used marker says.

### Settings

One multi-select, `metamagic`, with all seven options ticked, on a new Sorcerer tab. 2024 rules only, since the 2014 options read differently.

### Owner's choices (2026-11-20)

One Metamagic button per place with a picker, as the maneuvers have. Empowered rerolls the lowest dice and asks how many. Seeking, Extended, Transmuted and Distant join the release. Distant works after the roll as described above. The one-option-per-casting rule is enforced.

### Tests

Section 19 of `tools/smoke.mjs` (25 checks): the damage button's badge and spell check, Empowered's lowest dice and spend, Transmuted's type change and its absence for radiant damage, Seeking on a miss and not a hit, Distant inside and outside twice the range and its tag, the warning helper, Careful's entry, forced success and zero damage, the one-option-per-casting rule, the trust check on the card's author, Heightened's tag and cost, Extended's concentration flag and tag, and the setting.

## 7zr. Great Weapon Master, Defensive Duelist and Mage Slayer (1.0.6)

Built on 2026-11-20. Not checked in Foundry yet. Setup: a character with the 2024 feat from the Player's Handbook module.

### What the PHB items already do

I read the three items from the PHB feats pack. Dual Wielder and Tavern Brawler needed nothing: Dual Wielder has no activities and no effects, so nothing there is broken, and Tavern Brawler's attack activity carries the damage change and its effect sets `flags.dnd5e.tavernBrawlerFeat`, which dnd5e reads for the rerolls.

- **Great Weapon Master** has a damage activity "Heavy Weapon Damage" with the bonus `@prof` and every damage type, with no activation limit. It rolls as its own card when the player uses it. Hew is text only. The 2024 text has no once-per-turn limit on the extra damage, only that the hit is part of the Attack action on your turn. The roadmap said once per turn, which was wrong, so the button works on every Heavy hit.
- **Defensive Duelist** has a utility activity "Parry" (reaction) that applies an effect with `system.attributes.ac.bonus` of `@prof`. The effect has no duration. Using the activity changes the AC after the attack was already rolled, so the card still shows the old hit or miss.
- **Mage Slayer** has one use per Short Rest (`uses.max` 1, recovery `sr`) and a utility activity "Guard Mind" that spends it. Nothing changes the save. Concentration Breaker is description only.

### Heavy Weapon Mastery

`heavyWeaponMastery` is a damage roll modifier like Colossus Slayer. It shows when `heavyHit()` agrees: the message is damage from a weapon with the `hvy` property, from an attack (`isAttackDamage()`), not a known miss, and `ownTurn()` is true (any time outside combat, the actor's own turn or its initiative group's inside one). The click rolls `@prof` through `rollExtraDamage()`, which copies the weapon roll's damage type, so the extra damage is the weapon's type. A flat number does not double on a Critical Hit. There is no turn flag. `oncePerRoll` keeps the button off a hit that already has it.

### Hew

`hew` shows under a melee weapon hit (`isMeleeWeaponHit()`, which leaves out thrown attacks) that is not a known miss, when the damage roll is a Critical Hit or `droppedAny()` finds a target at 0 hit points as the card is drawn. The card is not redrawn when damage is applied later, so a creature dropped after the card was drawn shows the button only when something redraws the card. The owner accepted that.

The click needs exactly one creature targeted, as Nick does. It posts the same weapon's attack activity with nothing spent, then rolls the attack at the targeted creature with `rollFromCard()`. The flag `hewTurn` stops a second Hew on the same turn, since one bonus action is all there is. The module cannot see whether the bonus action was already used, so the button label and the used marker both say "This takes your bonus action" (the owner asked for that).

### Defensive Duelist

The reaction mirrors Parry. `appliesTo()` takes melee attacks with saved targets (`isMelee()` is now exported from `parry.js`). `ready()` needs the feat, a proficiency bonus, a creature that is not Incapacitated, an equipped weapon with the `fin` property, and no Defensive Duelist effect still active on the creature (the effect is how the module knows the reaction was used this round).

`apply()` runs on the GM's browser. It re-checks everything, raises the saved AC with `changeTargetAC()` and then places a copy of the feat's own effect, ending at the start of the creature's next turn through `untilYourNextTurn()`. The AC change is saved first, so a failed effect only warns. The effect carries `flags.crowleys-qol.defensiveDuelist` with the attack's id. The undo button restores the AC through `restoreTargetAC()` and deletes the effects with that attack's id. Like the PHB effect, the bonus applies to every attack until the next turn, not only to melee ones (the PHB item's choice).

### Mage Slayer: Guarded Mind

`guardedMind` is a d20 modifier like Indomitable, shown on a failed save (a DC is known and the total is under it) when `system.ability` is Int, Wis or Cha. The click calls `succeedRoll()`, a new helper in `rolls.js` that rebuilds the roll from its own terms and sets `_total` to the DC (a Foundry internal, set by hand like `joinRoll()` and `forceFail()` do). The old roll is kept in the used entry. The feat's use is spent after the roll is saved.

dnd5e also has `system.resisted` for Legendary Resistance. It forces a save to count as a success, but its card text and its button are for NPC Legendary Resistance, so the helper edits the roll instead.

The refund is the module's first d20 undo that restores a roll. It works only while the roll still has the total and formula Guarded Mind left, then restores the saved roll and gives the use back. The feat is found on the speaker's actor, never through a uuid saved on the message, because the message's author can edit its flags.

### Mage Slayer: Concentration Breaker

dnd5e posts the concentration prompt from the damaged actor's own update (`challengeConcentration()`), and the button's roll names no prompt and no attacker. So the module marks the prompt when it is created. On the browser that applies damage, `dnd5e.preApplyDamage` notes in memory that a concentrating creature took damage from a creature with Mage Slayer (read from `options.origin`, the damage card, through `getAssociatedActor()`). `preCreateChatMessage` then puts `flags.crowleys-qol.concentrationBreaker` on the concentration prompt that follows for that creature, within ten seconds.

When the creature rolls a concentration save, `breakerReasons()` (called from `onPreRoll()` in `advantage.js`) walks back through the last 60 chat messages. If it meets a marked prompt first, the save gets a Disadvantage tag (`who: "breaker"`), the player can turn it off in the dialog like any tag. If it meets an earlier concentration save of that creature first, the prompt was already answered and nothing is added. The flag is only trusted when the named creature has Mage Slayer and the message's author is a GM or owns it. Nothing is written when the save is rolled, so the player rolling the save needs no extra permission.

Known gap: a creature hit by a Mage Slayer and then by someone else gets two prompts, and the roll cannot tell which prompt the player pressed. The newest marked, unanswered prompt wins, so a save pressed from the other prompt first also gets Disadvantage. A concentration save rolled from the sheet instead of a prompt gets it too, when a marked prompt is waiting.

Concentration Breaker does nothing under the 2014 rules, as the setting says.

### Settings

`greatWeaponMasterEnabled` covers Heavy Weapon Mastery and Hew. `defensiveDuelistEnabled` and `mageSlayerEnabled` (both Guarded Mind and Concentration Breaker) each have their own toggle. All three are on by default and sit on the Feats tab.

### Owner's choices (2026-11-20)

Hew goes into this release as a button for a Critical Hit or a target at 0 hit points, with the bonus action stated in the hover. Defensive Duelist offers itself to the GM for creatures no player owns, as Parry does. Guarded Mind is offered to the GM for monsters and NPCs whose actor carries the feat, through the same ownership rule as every roll button.

### Tests

Section 18 of `tools/smoke.mjs` (38 checks): Heavy Weapon Mastery's gating and extra roll, Hew's gates, target check and used entry, Defensive Duelist's offer, AC change, effect, undo and refusals, Guarded Mind's gates, spend and undo (and its refusal after the roll changed), and Concentration Breaker's marking, one-use mark, forged marks and setting.

## 7zq. Battle Master maneuvers (1.0.5)

Built on 2026-11-20. Not checked in Foundry yet.

### What the PHB items already do

PHB 3.0.0 has twenty maneuver items, each with the identifier of its name (`trip-attack`, `goading-attack`, and so on), and every activity that spends a die has an `itemUses` consumption target of `feat:combat-superiority`. The on-hit maneuvers have an "Extra Damage" damage activity whose formula is `@scale.battle-master.superiority.die`, listing every damage type, so it rolls as a separate card. The ones with a save have a second save activity with DC `8 + max(Dex, Str) + prof`. Trip's save applies the Prone condition and Menacing's applies Frightened through the card's effects tray. Goading's "Goaded" and Distracting Strike's "Distracted" are empty trackers. Pushing and Disarming have no effect at all. Ambush, Tactical Assessment and Commanding Presence are utility activities that only spend the die. Parry, Rally, Evasive Footwork, Bait and Switch and Commander's Strike already do their job from the sheet, and Precision Attack was built in 0.4.0.

### The picker

`maneuver` is a damage roll modifier, so its button sits under the hit's damage like Stunning Strike. It shows for a weapon hit that isn't a known miss, when the fighter knows at least one maneuver in `MANEUVERS` and has a die left or Relentless free. "One maneuver per attack" is kept with Precision Attack: when the attack roll carries a `precisionAttack` used entry, the button stays away.

The click opens `pickOption()` with one row per known maneuver and a short reminder of what it does. Sweeping, Lunging and Riposte only show for a melee hit (`isMeleeWeaponHit()`). Lunging, Feinting and Riposte are plain "add the die" rows, since their condition happened before the hit, and the owner chose to trust the player on it. For Feinting this means the die is spent on the hit instead of on the bonus action.

The die is the `superiority` scale value read by `dieFromScale()`, as Precision Attack does, with the same "which die?" prompt as a last resort. It goes into the hit's own damage roll through `rollExtraDamage()` and `addRollToMessage()`, keeping the weapon's damage type and doubling on a Critical Hit, the way Sneak Attack does. The roll is saved before the die is spent.

### Saves and their results

A maneuver with a save then starts it, on the creature saved as the hit's target (`struckToken()`). Trip and Pushing first check the size: larger than Large gets no save, and the entry says so.

- **Card mode** (default). The PHB save activity is used with `consume: false`, targets set to that creature, and flag `maneuverFrom` naming the damage message. When the save is rolled from that card, the active GM's `createChatMessage` hook checks the card's activity is a maneuver save of the damage roll's own fighter, that the roll still has an open entry for it, and that the saver is the card's target, then applies a failure once per creature (`maneuverDone` on the card).
- **Automatic** (`maneuverAutoSaves`). GM query `maneuverSave` rolls the save on the GM's browser with the activity's ability and DC and applies a failure.

`applyOutcome()` does the failure. Trip copies the activity's Prone effect and toggles Prone if it is still missing. Menacing does the same with Frightened, lasting until the end of the fighter's next turn (`untilYourNextTurn(fighter, "turnEnd")`). Goading copies the Goaded effect with our `mark: "goadingAttack"` flag and the same duration. Pushing moves the creature 15 feet straight away with `pushToken()` (three grid spaces, walls checked, the GM viewing the scene). Disarming has nothing to apply: the entry tells the player the creature drops an object of their choice. The result goes onto the used entry, so its tooltip reads what happened.

### Marks

Two rows in `marks.js`. `distractingStrike` sits on the target: the next attack against it by anyone but the fighter has Advantage (`others`, `once`), placed by GM query `maneuverMark` until the start of the fighter's next turn. `goadingAttack` sits on the goaded creature: its attacks have Disadvantage unless they target the fighter. The new `notVs` key skips the reason when the single target's actor is the one who used the maneuver, and also when there is no single target, since then nobody can say whom it attacks. Both rows match our `mark` flag first, and also the PHB tracker effects if a player applies them from the PHB activities, through the item identifier. Two `conditionRules` ticks (`MANEUVER_RULES`, flag `maneuverRulesAdded`).

### Sweeping Attack

Sweeping needs a second creature, targeted when the button is clicked, within 5 feet of the first and within reach (Shift skips the check, like Cleave). The die is spent on the player's browser, then GM query `maneuverSweep` compares the attack total with the second creature's AC on the GM's side, so the player learns hit or miss only as the rule does. On a hit it rolls the die with the hit's damage type and posts a dnd5e damage card (`DamageRoll.toMessage` with `type: "damage"` and `system.targets` for that creature), so the damage tray applies it like any other. The handler only accepts the fighter's own die or Relentless's d8 as the entry's formula, and never the hit's first target.

### Relentless

Relentless (fighter 15, identifier `relentless`) lets a maneuver use a d8 once per turn without spending a die. The picker shows a box while it is free this turn (actor flag `relentlessTurn`, the usual once per turn helpers). The box is ticked and locked when no dice are left. `pickOption()` gained an optional `checkbox` for it; with one it returns `{ value, checked }`, and without one it still returns the value. On the d20 buttons, Shift uses Relentless while dice are left, and it is used without asking when none are.

### Ambush, Tactical Assessment and Commanding Presence

Three d20 roll modifiers built by `checkManeuver()`, all behind `maneuverChecksEnabled`. They read the check message's `system.skill`: Stealth for Ambush, History, Investigation or Insight for Tactical Assessment, Intimidation, Performance or Persuasion for Commanding Presence. They hide on a check that already beat a known DC. Ambush also shows on Initiative (`system.type === "initiative"`), not while Incapacitated. Adding the die to an Initiative roll changes only the card, so `raiseInitiative()` finds the fighter's combatant (by the speaker's token, else the actor), checks its initiative still matches the rolled total, and adds the die to it. A player owns their own combatant, so this works from their browser. When they don't, they get a warning to ask the GM.

### Limits

- Commander's Strike and Maneuvering Attack's ally move stay with the PHB items and the table.
- A maneuver used from the PHB activity instead of our button gets none of this, apart from the two marks.
- In card mode the effects tray can still apply Prone or Frightened by hand as well, which can leave a second copy of the effect. A second copy changes nothing more.
- Precision Attack doesn't offer Relentless yet.
- Feinting Attack's Advantage is not read. Its tracker sits on the target but only helps the fighter, which needs another kind of mark row.

### How it was checked

Smoke test section 17: the button shows with dice, hides after Precision Attack and with no dice, comes back with Relentless; `pickOption()` with a locked box; `maneuverSave` refuses with the setting off, for a non-owner, for a creature that isn't the hit's target and a second time, and knocks a failed creature Prone; `maneuverMark` places the mark with the item as its origin and refuses without an open entry; `maneuverSweep` refuses a die that isn't the fighter's and the first target, posts damage on a hit and nothing on a miss; Goading's Disadvantage skips the fighter and applies against another creature; Ambush shows on Stealth and Initiative and not on Athletics, Tactical Assessment on Insight.

## 7zp. Aura markers and parties on several scenes (1.0.3)

Fixed on 2026-11-20 from the owner's console screenshot in dfv.

### What was wrong

Since 0.9.1 each scene had its own debounced refresh, and refreshes of the same scene were chained so they couldn't overlap. Refreshes of different scenes could. A linked actor, like a player character, is one world actor shared by every token of it on every scene, and `refreshScene()` synced every actor with a token on the scene. On `ready`, on `canvasReady` and on a setting change, `scheduleAll()` refreshed every scene at the same moment. Three scenes holding Deja's token each read Deja's effects, each saw the same marker, and each sent a delete. The first worked and the others came back from the server as `ActiveEffect "<id>" does not exist!`, logged at line 163. Core logs the bare server error once more, which is the line from `foundry.mjs`.

There was a second problem under it. A scene with no paladin wants no marker on Deja, while the paladin's scene wants one, so whichever scene ran last won. The 0.9.1 notes list this as a limit. On every refresh of all scenes the marker was made and taken off again, and BLFX played its Aura of Protection animation for each delete.

### What changed

- **One home scene per actor.** `homeScene(actor)` picks the scene that decides an actor's markers. An unlinked actor belongs to its token's scene. A linked actor uses the active scene when it has a token there, since that is where the table plays, else the first scene in `game.scenes` where it has one. `refreshScene()` skips actors whose home is another scene, so scenes can't disagree. When a linked actor loses a token on a scene that isn't its home, that home is scheduled, as before.
- **One queue.** `enqueue()` chains every refresh and `clearOrphans()` on one promise, so no two of them read and write markers at the same time. A refresh is a handful of effect writes at most, so waiting in line costs nothing a player would see.
- **Skip what is already gone.** `deleteMarkers()` drops ids that are no longer in `actor.effects` before calling `deleteEmbeddedDocuments`. That covers a marker deleted by hand or by another module between the read and the write. Other errors are still logged.
- **New active scene.** The home depends on the active scene, so `updateScene` with `active` in the changes refreshes every scene.

### Limits

- A party member who isn't on the active scene takes the marker from the first scene they stand on, which may be an old map. It changes as soon as the active scene holds their token.
- A server error for a marker deleted in the instant between the check and the write would still be logged. With one queue nothing in this module causes that.

### How it was checked

Smoke test section 15: Deja on three scenes with an old marker loses it with one delete and no error; with the paladin beside her on the active scene, two full refreshes leave her one marker with no deletes; making a scene with no paladin active takes the marker off once. Run against the 1.0.2 files, the first check logs the owner's exact error twice and the second shows the marker deleted again.

## 7zo. Turn prompts target their creatures (1.0.2)

Built on 2026-11-20 against BLFX Animation Editor 3.6.1, Automated Animations 8.0.7, RSR 6.0.5 and Foundry v14.

### What was wrong

A turn prompt's press runs on the active GM's browser (GM query `turnPrompt`). It writes the creatures onto the save card as `system.targets`, so dnd5e's save and damage trays were right. Animation modules don't read that field. BLFX's damage hook (`_afterAttackOrDamageRoll()` in its `hooks.js`) takes `game.user.targets` of the browser that rolled, and with none it uses `canvas.tokens.controlled`. Automated Animations reads the user's targets too. So when the GM pressed a Spirit Guardians prompt with nothing targeted, BLFX's necrotic impact played on the GM's selected token, which in the test was a party member.

### What changed

`aimAt()` targets the prompt's creatures on the pressing GM's browser before anything is rolled, using the same `canvas.tokens.setTargets()` call as area targeting. Only tokens on the viewed scene can be targeted, so a prompt for another scene leaves the targets alone.

### Why the targets stay set

RSR starts its quick roll in a `dnd5e.postUseActivity` hook (`runNativeUsage()` in its `hooks.js`) and finishes it after `activity.use()` has returned. Putting the old targets back right after the use could come before RSR's damage roll, and the animation would go to the old targets again. Area targeting leaves its targets in place for the same kind of reason, and the GM can see from them who the prompt covered.

### How it was checked

Smoke test: a refused press targets nothing, and a real press targets the goblin. In Foundry with BLFX on, a Spirit Guardians prompt pressed by the GM with nothing targeted and a party member selected targeted the Wolf, and BLFX's impact played on the Wolf (docs/test-pass-animations-1.0.1.md).

## 7zn. Dice So Nice stays quiet on RSR cards (1.0.1)

Built on 2026-11-19 against Dice So Nice 6.4.5, RSR 6.0.5 and Foundry v14. Not checked in Foundry yet.

### What the owner saw

While recording a showcase in the dfv world, a warlock hit with a pact weapon on an RSR quick-roll card and clicked Eldritch Smite. The 4d8 force dice were thrown, then the weapon's own damage dice (and, the owner thought, the d20) were thrown again, right as the Prone marker appeared on the card. Waiting for the first dice to land before clicking made no difference.

### Who throws a card's dice

Two modules throw dice for a chat message by themselves:

- Dice So Nice, on `createChatMessage`, and on `updateChatMessage` when the update's data has a `rolls` key. Both go through its `shouldInterceptMessage()`, which returns at once when the message has `flags.dice-so-nice.skip` set. Otherwise it raises the hook `diceSoNiceMessagePreProcess` before deciding.
- RSR, which listens to that hook (`claimNativeThrow()` in `native-dice.js`). For a quick-roll child, or a check with its extra d20, it claims the throw and throws every roll on the message as one pool, old ones included. On an update that adds a roll, that means the weapon's dice go again with ours. That was the 0.9.13 bug.

Read in Dice So Nice's `main.js` (minified) and RSR's `native-dice.js` and `hooks.js`: an update with no `rolls` key never reaches either one. Eldritch Smite's Prone write is flags only (`flags.crowleys-qol.used`), and so is the 0.9.13 write that turned the skip flag off again. RSR's own `updateChatMessage` hook only redraws the usage card (`refreshNativeOrigin()`, a UI refresh with no dice). So the exact write that started the second throw in the recording wasn't found by reading the code, and Foundry wasn't running to watch it.

### What changed

Rather than guard one write at a time, every module write to a roll message goes through `updateRollMessage()` in `rolls.js`. For a message RSR would throw again (`rsrRethrows()`), the first such write adds `flags.dice-so-nice.skip: true` in the same update, and nothing turns it off again. From then on neither Dice So Nice nor RSR can throw that message's dice by themselves, whatever writes to it. Since only RSR quick-roll children and checks with the extra d20 get the flag, plain dnd5e cards are left to Dice So Nice as before.

`addRollToMessage()` throws the new roll itself on such a message, every time, with `showForRoll()` (synchronised, with the message's whisper and blind). Before, it only threw when it had set the flag in that same call, so a message that already had the flag got no dice at all.

### What the flag costs

Dice So Nice no longer animates rolls another module later appends to that same message through an update. RSR's own edits don't rely on that: its retro advantage and critical overlays throw their dice themselves, and its Add Bonus replaces a roll, which Dice So Nice never animates. Our rerolls and bonuses already throw their own dice.

### If it still happens

Then the second throw doesn't come through Dice So Nice's message hooks for that card. Pasting this into the F12 console before the click shows what does:

```js
Hooks.on("diceSoNiceMessagePreProcess", (id, i) => console.log("DSN preprocess", id, i.willTrigger3DRoll));
Hooks.on("diceSoNiceRollStart", (id, ctx) => console.log("DSN throw", id, ctx.roll?.formula));
Hooks.on("updateChatMessage", (m, c) => console.log("update", m.id, Object.keys(c)));
Hooks.on("createChatMessage", m => console.log("create", m.id, m.type, m.rolls.length));
```

### How it was checked

Smoke test section 14: an added roll on an RSR child is saved with the flag and throws only itself, the flag stays on, a used-entry write puts it back on a 0.9.13 card that had cleared it, there is no second write once it is on, a check with RSR's extra d20 gets it, a plain card is left alone, and the GM's `eldritchSmiteProne` write carries it.

## 7zm. Instant areas go at the end of the turn (1.0.0)

Built on 2026-11-18 against dnd5e 6.1.1 and Foundry v14.

### What was missing

dnd5e 6 places Fireball, Lightning Bolt or Thunderwave as a Region, and the region stays on the scene after the spell has done its damage. Nothing ever removes it. Section 7zh covers areas of concentration spells. Instant ones were left for the GM to delete by hand.

### Which areas count

The region's `flags.dnd5e.activity` is the activity's uuid. `isInstant()` reads that activity's `duration`. dnd5e copies the spell's duration into the activity while preparing it unless the activity overrides it, so `duration.units` is `inst` for Fireball and `minute` or `round` for anything that lasts. A spell with the concentration property also sets `duration.concentration` (`SpellData#prepareDerivedData`), and the item property is checked as well. That second check matters: the PHB Spirit Guardians has a save activity whose own duration is instantaneous with no concentration, and only the spell's property keeps its area from counting. So Wall of Fire, Cloudkill and Hunger of Hadar never count. A monster's breath weapon has an instantaneous duration too, so its cone goes the same way.

The caster is `activity.actor`. For an unlinked token that is the token's own actor, and its uuid runs through the token, so two goblins with the same breath never share areas. When the region's origin token still exists, it must belong to the same actor, the same check `concentration-regions.js` makes.

### End of the turn

On `combatTurnChange` the active GM's browser looks at the combatant whose turn just ended, plus its initiative group mates (`turnMembers()`, section 7zi), and deletes their instant areas on the combat's scene. A combat with no scene checks every scene. Moving the turn back does nothing (`movedForward()`). Only the GM's browser deletes, so the player's permissions don't matter.

An area a creature placed on someone else's turn (a reaction, or a breath out of turn) stays until that creature's own turn ends, or until the card's button is pressed.

### The button on the cast card

The `instantArea` roll modifier uses `rollType: "usage"`, so the engine draws it at the bottom of the cast card for the actor's owners and the GM. Foundry v14 Regions have no `_stats`, so a region can't tell when it was made. Instead, `markCard()` listens to `dnd5e.createMeasuredTemplate`, which fires on the placing browser with the region data before it is created (for dnd5e's placement and for ours in `self-emanations.js`), and writes the id of that user's newest cast card for the activity into `flags.crowleys-qol.card`. dnd5e posts the card before the area is placed, as section 7zk found. A card's areas are the regions carrying its id, its activity uuid and an instant activity of the speaker's actor. The lookup only reads the scene on the canvas, since it runs every time the card is drawn. Areas placed before this version carry no card id, so they get no button but still go at the turn end.

The click sends the GM query `clearInstantArea` with the message id only. The handler refuses while the button setting is off, checks with `ownSpeaker()` that the sender owns the card's speaker and that it is a `usage` card, then looks the regions up again on every scene with the same rules. A player can edit their own card, but an activity of a creature they don't own fails the actor check, so the most a forged card can do is remove one of the player's own instant areas.

When a region with dnd5e's flags is deleted, every drawn card showing the button is redrawn, so the button goes away. It is debounced, since a turn end can delete several regions at once.

### Limits

- Out of combat only the button removes an area.
- An instant area on a scene nobody is viewing still goes at the turn end, but its button only shows to someone viewing that scene.
- Regions placed by hand, with no dnd5e flags, are never touched.

### Settings

`instantAreasEnabled` (end of turn) and `instantAreasButton` (card button), both on by default (the owner's choice), in the Areas and Turn Prompts tab.

### How it was checked

`tools/smoke.mjs` section 13: the caster's turn end removes Fireball and keeps Cloudkill (concentration), Wall of Fire (lasting), another creature's instant area and a region with no flags; moving back, the setting off and a client that isn't the active GM remove nothing. Placing an instant area tags it with the caster's newest cast card and a lasting one gets nothing. The button shows while the area is on the scene, not for an area tagged with another cast, and not on a concentration spell's card. `clearInstantArea` removes the area for the owner and refuses a user who doesn't own the caster, a card edited to point at another creature's area, a concentration spell's card and a request while the setting is off.

In Foundry (dfv world, dnd5e 6.1.1, with RSR on), Claude cast Syr's Lightning Bolt and Ice Storm through `useQuietly()`, placed areas through dnd5e's hook path, and checked: both read as instantaneous; the area got the card's id and the card showed the button; a click removed the area through the active GM on another browser, and the button went away; in a test combat Syr's turn end removed the Ice Storm area and Syr's older Javelin of Lightning area and kept the Fear area (concentration); Spirit Guardians' activities don't count. A first run showed regions have no `_stats`, which is why the card id flag replaced creation times. Also seen: a GM browser still running older files never answers the query, so the button waits until it is refreshed.

## 7zl. Settings menu, export and import (1.0.0)

Built on 2026-11-18 against Foundry v14 build 369.

### What was missing

Every setting was registered with `config: true`, so Foundry's Configure Settings window listed all 67 in one column in registration order. Finding the Monk's setting meant scrolling past the Bard's. A table that runs several worlds had to tick everything again in each one.

### The window

`game.settings.registerMenu()` adds a button to Foundry's settings list that opens an application of ours. `restricted: true` hides it from anyone without the Modify Configuration Settings permission, which by default means GMs and assistants.

The application extends `foundry.applications.api.CategoryBrowser`. Core's own Configure Settings window extends the same class: a search box and a column of tabs on the left, one tab's rows on the right, and a footer. We give it:

- `_prepareCategoryData()`: one category per entry in `GROUPS` (`settings.js`), labelled `SettingsMenu.Groups.<id>`.
- `_sortCategories()` returning 0, so the tabs keep the order of `GROUPS` instead of the alphabetical order the base class uses.
- Core's own row template, `templates/settings/config-category.hbs`. Each row is drawn by core's `formGroup` helper from a DataField, so checkboxes, the text field and the multi-select checkbox lists look and behave like the rest of Foundry. `settingEntry()` picks the field the same way core's `SettingsConfig._prepareCategoryData()` does: the setting's own DataField for the multi-selects, a `BooleanField` for toggles, a `StringField` for the effect names.
- Core's Reset button template as the sidebar footer, with Export and Import buttons added in `_onRender()`. Buttons with `data-action` are handled by ApplicationV2's own click listener.

The search box comes with `CategoryBrowser` and filters rows by name and hint.

Core gives the fields in its own window `flex: 1` through a rule on its id, `#settings-config`, which our window doesn't have, so our fields first took two thirds of each row and the titles wrapped after a word or two (found by the owner). Our CSS copies that rule, and a field holding only a checkbox shrinks to the checkbox (`width: auto`), so a toggle's title uses the rest of the row.

### Saving

The form handler (`saveForm()`) goes through the submitted values, keeps only our keys, skips values that didn't change and calls `game.settings.set()` for the rest. That runs each setting's `onChange` (`forgetSettings`), so the cache behind `setting()` in `util.js` empties as before. Keys, stored values and world scope are unchanged; only `config` went from true to false. Hidden settings still save and load normally. Core just doesn't draw them.

`recklessAsk` is a client setting each player chooses for themselves. Players can't open a GM-only menu, so it stays in Foundry's list with `config: true`.

### Export

`exportData()` reads every setting in `GROUPS` and turns multi-selects (Sets) into arrays. It adds the migration flags from `ADDED_CHOICES` and the module version. `foundry.utils.saveDataToFile()` downloads it. Client settings are left out, by the owner's choice. Export writes the saved values, so unsaved changes in the form aren't in the file.

### Import

The file comes from outside, so `readImport()` trusts nothing in it:

- The file must be an object with `kind: "crowleys-qol-settings"` and a `settings` object, or nothing happens and the GM is told it isn't one of ours.
- Only keys in `GROUPS` are taken. Anything else (a client setting, a migration flag, a typo, `__proto__`) is skipped as unknown.
- A toggle needs a real boolean (`"yes"` is refused), the effect names a string of 1000 characters or fewer, a multi-select an array whose entries are all among that setting's choices. One bad entry refuses that whole setting, so a half-applied list never happens. Duplicate entries are dropped.
- Unknown flag names in `flags` are listed as skipped too.

The GM then sees how many settings will be replaced and every skipped key with its reason (escaped, at most 20 listed), and confirms. `applyImport()` checks `game.user.isGM` again and saves each value through `game.settings.set()`.

The migration flags: `migrateSettings()` ticks each batch of rules added after release once per world. Importing a file saved before a batch existed would otherwise leave that batch unticked for good, since this world's flag is already set. So for each batch whose flag the file doesn't have as true, the batch's choices are added to the imported list, as the migration would have done. Files from 1.0.0 have every current flag set, so this only matters for batches added later.

### Limits

- Import saves the values right after the confirm. It doesn't fill the form for review first.
- A setting added in a later version and missing from the file keeps this world's value.

### Settings

None of its own.

### How it was checked

`tools/smoke.mjs` section 1b: every world setting sits in exactly one group, every group has a label, only `recklessAsk` stays in Foundry's list, the menu is GM only; export holds every setting and flag; import refuses files that aren't ours, takes valid values, and skips and reports unknown keys (`__proto__` included, with no prototype pollution), a client setting, a string where a boolean belongs and a made-up mastery; an old file gets newer rule batches; a player's import changes nothing; a GM's import saves and empties the cache.

## 7zk. Area targeting (1.0.0)

Built on 2026-11-18 against dnd5e 6.1.1 and Foundry v14 build 369.

### What was missing

dnd5e 6 places an area spell as a Region (`TemplatePlacement.fromActivity()`) and targets nobody. Core targets only through clicks, the T key, the Token HUD and `TokenLayer#setTargets()`. So after placing Fireball the player clicked every creature inside before the save card could use them.

There is a second problem. `Activity#use()` posts the cast card first and places the area afterwards in `_finalizeUsage()`. The card saves `system.targets` from the user's targets when it is posted, and its save tray in "targeted" mode (`buildTargetsList()`) lists that saved list. The save activity's damage button also passes `message.system.targets` to `rollDamage()`. So even targeting by hand after placing left the tray and the damage with the old creatures.

### What already existed

- Walled Templates 0.9.6 is installed. It auto-targeted on v13, but it patches `MeasuredTemplate`, which dnd5e 6 no longer creates, and it is verified only for v13.
- Smart Target 4.0.4 works on v14. Alt-clicking inside a region you own toggles the targets of every token in it, with no visibility or disposition check and nothing on placement. It doesn't conflict with ours.
- RSR 6.0.5 copies the cast card's `system.targets` into its quick-roll messages (`messageConfig()` in `native-workflow.js`), on `dnd5e.postUseActivity`, which fires after placement.

### How it works

`dnd5e.postCreateMeasuredTemplate` fires with the activity and the created regions, only on the browser that placed them. Our Self emanations fire it too (section 7zg), so they're covered.

For each region on the viewed scene, every token is tested with `TokenDocument#testInsideRegion(region)`. It reads the token's saved position (`_source`), so a token in the middle of a move counts where it will stop, and it needs no wait for core to fill `region.tokens`. A token counts when it has an actor, the user can see it (`token.object.visible`, so a hidden token is skipped for players and an invisible one where the user's vision can't detect it), and it isn't defeated.

Who counts comes from the activity's `target.affects`:

| affects | Targeted |
|---|---|
| `self`, `object`, `space` | Nothing; the targets are left alone |
| `enemy`, or Choose ticked | Tokens hostile to the caster (one FRIENDLY and the other HOSTILE, as Cutting Words reads it) |
| `ally`, `willing` | Tokens with the caster's disposition, the caster included |
| anything else (`creature`, `any`, empty) | Every creature |

A Self range area (cone, line, emanation) leaves out the caster's own token, since it starts from them. Fireball with the caster inside targets the caster.

The caster's token is `activity.getUsageToken()` when it is on the region's scene, else the token in the region's `flags.dnd5e.origin`, else the actor's prototype token disposition stands in, so "hostile" still means something.

`canvas.tokens.setTargets(ids)` replaces the user's targets, the same call core's targeting uses, so the targets are broadcast to other users. Shift+T over another token adds it as usual (core's `target` keybinding keeps the other targets while Shift is held; a Shift-click only targets with the Select Targets tool active).

Then the cast card. This user's newest `usage` message for the activity (`system.activity.uuid`, last 20 messages), which they wrote, gets `system.targets` set to dnd5e's own descriptors (`TargetsField.getDescriptors()`, found at `dnd5e.dataModels.chatMessage.fields`, with a copy of its logic as a fallback). The tray redraws from it and the save card's damage button uses it. Our update is sent inside the placement hook, before `postUseActivity`, so RSR's quick rolls, which start after a round trip of their own, copy the new list.

After that the card keeps following the user's targets, so a creature added with Shift+T, or one dropped, lands on the card as well. A `targetToken` hook for this user writes the current targets (`game.user.targets`) to the card, waiting 100 ms so one write covers a burst of changes. It stops when the same user posts another `usage` card, when `combatTurnChange` fires (the turn ended, theirs or anyone's) or when the card is deleted. The link lives in memory, so a reload ends it too. The owner chose this over a button on the card (2026-11-18): a card changing for a while after the cast worries nobody, and it saves a click.

### Limits

- Moving the area or the caster later retargets nothing. Out of combat the card follows the targets until the user's next activity card, which can be a long time.- A count ("up to three creatures") isn't enforced. Hover over each extra and press Shift+T to drop it.
- For a Self emanation the region is created after `postUseActivity` has fired, since our creation isn't awaited by dnd5e. With RSR quick rolls on, a damage roll RSR makes straight away for such a spell would carry the old targets. A spell that rolls nothing on cast is unaffected.
- A neutral caster has no hostile side, so a Choose area targets nobody.

### Settings

`areaTargetsEnabled`, on by default.

### How it was checked

`tools/smoke.mjs` section 12: a Fireball-like area targets every visible, living creature inside, the caster too, and replaces the cast card's targets with descriptors carrying AC; a Choose area and an enemy area target the two hostile creatures; an ally area targets the caster's side; a Self area leaves the caster out; a space area and an area on another scene change nothing; someone else's card is left alone; the setting turned off targets nothing; targets added after placing reach the card in one write; another user's targeting, the next activity card and a turn change each stop it. 182 checks pass. Untested in Foundry when built.

## 7zi. Initiative groups (0.11.0)

Built on 2026-11-18 against dnd5e 6.0.6 source and Foundry v14 build 369.

### What was missing

The owner runs mobs where every creature of a kind acts on the same turn. Foundry v14 has a `CombatantGroup` document embedded in each Combat (`client/documents/combatant-group.mjs`), and a Combatant has a `group` field. Nothing in core or dnd5e creates one, and core's turn order has no idea of groups: every combatant is still a turn of its own.

### What dnd5e already does with a group

- `Combatant5e#getInitiativeGroupingKey()` returns the group's id, so `Combat5e#rollInitiative()` rolls once per group and copies the result to the other members. `rollAll()` and `rollNPC()` roll only for `group.activeCombatant`.
- `Combatant5e._onUpdateOperation()` copies a member's new initiative onto its group, and core's `Combatant#_prepareGroup()` gives every member the group's initiative when it has one. So the group's value is the one that counts.
- `Combatant5e#getGroupingKey()` also returns the group's id, so `CombatTracker5e#renderGroups()` folds the members into one collapsible row named after the first creature.

dnd5e's own "Roll Once per Creature" and "Group Combatants" settings only cover copies of one creature (`Token5e#getGroupingKey()`: same base actor and disposition), and those copies still take separate turns.

So the module uses real `CombatantGroup` documents and adds the rest. Each group it makes carries the flag `crowleys-qol.group`, and only those groups get the turn skipping, sorting and tracker changes, so a group another module makes is left alone.

### The tracker

The owner chose the layout (2026-11-17). A tag icon sits after Hide, Defeated and Ping on each row. It marks or unmarks the row in this browser only, nothing saved. On a row already in a group the same spot shows the ungroup icon, which takes it out. Next to Roll All and Roll NPCs, Create puts every marked combatant into a new group, and Add asks which group with the same menu as Divine Smite's (`pickOption()`). Doing Create again with other marks makes another group. Buttons are drawn on `renderCombatTracker` for GMs only, and the clicks go through `onPageClick()`, which stops the click before the tracker's own `activateCombatant` action sees it.

A group of creatures with one name gets dnd5e's "{name} Group"; a mixed one gets "Group 1", "Group 2" and so on. On our groups' folded row the name is ours, with a pen button after it that asks for a new one (added after the owner's first test), and while it's the group's turn every member row is lit and the "1 of 3" count becomes the plain count, since the whole group is acting.

### Initiative

- Grouped before anyone rolled: the group has no value, and dnd5e rolls once for it. `rollNPC()` and `rollAll()` roll only the group's `activeCombatant`, and `_onUpdateOperation()` copies that roll onto the group. Core's `_prepareGroup()` would give the other members the value, but it only runs when a member is prepared, so they stayed empty until a reload (the owner saw this after the first test). `shareRoll()` on `updateCombatant` fixes it: when the updating GM's client sees a member's initiative change, it writes the same value onto the other members. It skips updates marked with the option `crowleys-qol.sync`, which are its own, so it never repeats.
- Grouped after rolling: the members' values are averaged. Each value's whole number is averaged and rounded to the nearest (14.5 becomes 15). With dnd5e's Dex tiebreaker on, the group keeps the highest member's decimal so ties with others still break.
- Joining after combat started: the newcomer takes the group's value, so the group keeps its place in the order. Before combat starts, joining averages everyone again.
- Leaving gives the creature back its own roll, and the members left are averaged again from theirs (the owner's choice after testing). A group left with one member is dissolved, and that member gets its own roll back too, also when a combatant is deleted. A creature that never rolled alone (the group rolled once) keeps the group's value.

Each member's roll from before it joined is saved on the combatant as the flag `ownInitiative`, `{ value, late }`. Averages always use these, never the averaged values, so averaging twice doesn't weight a group. Moving to another group keeps the saved roll. `late` marks a creature that joined after combat started and took the group's value; it isn't counted when the group is averaged again, so it can't move the group. Groups made before the flag existed fall back to the current values.

Members are updated with the group's value as well as the group itself, because dnd5e copies a member's updated initiative onto its group. dnd5e also copies a member update that has no initiative, which leaves the group's own value null (seen in Foundry, 2026-11-30), so `addToGroup()` reads the members' value when the group's is blank (`heldValue()`).

### Keeping members together

dnd5e's `_sortCombatants()` breaks a tie by base actor name and then name, so a goblin, a wolf and an ogre in one group with the same initiative could be split by another creature on that number. There is no hook for the sort, so `wrapSort()` replaces the method on `CONFIG.Combat.documentClass.prototype` with a wrapper that calls dnd5e's own one. When two tied combatants are in different groups (or one is alone), it compares the two groups' leaders (`activeCombatant`) instead, so a whole group sorts as one unit. Members within a group keep dnd5e's order. This is the only place the module wraps a method.

### One turn per group

Core's `nextTurn()` and `previousTurn()` build `{ round, turn }`, call the `combatTurn` hook with it, then save it; `nextRound()` and `previousRound()` do the same with `combatRound`. `skipGroup()` changes that data in place:

- Next Turn from a group member moves to the first combatant after the group (Skip Defeated still applies). Past the end it starts the next round. The world time advance is recomputed with `getTimeDelta()`.
- Previous Turn or Previous Round landing inside a group moves to its first member.

The hook runs on whichever client pressed the button, so a player ending their pet's turn skips the group too.

### Effects that end on a member's turn

Core still runs each skipped member's turn start and turn end events, but `ActiveEffect#isExpiryEvent()` only ends a "turn start" effect when its combatant is the current one, and a "turn end" effect when its combatant was the previous one. Skipped members are neither, so a Slow placed by the group's second goblin would never end. `expireGroupEffects()` runs on `combatTurnChange` on the active GM: when a group's turn starts it ends the other members' "turn start" effects whose duration has run out, and when it ends it does the same for "turn end" effects. The member core already handled is skipped. It follows `CONFIG.ActiveEffect.expiryAction` ("update" sets `duration.expired`, "delete" deletes).

### Turn prompts

`onTurnChange()` in `turn-prompts.js` asks `turnMembers()` for everyone acting on the turn that ended and the one that started. `promptsFor()` runs `findSources()` for each member and merges the results by spell item and cast level, so Moonbeam over three goblins is one prompt naming all three. The prompt saves `targets` (and `target`, the first, as 0.10.0 did). Pressing it posts one save card with every member as a target, or one damage roll for all of them; with automatic saves the GM's browser rolls each member's save. Features each creature has (Regeneration, Heroic Warrior) stay one per creature, since they're different items. Players get the prompt only when none of its creatures is hidden.

`ownTurn()` in `damage-bonus.js` also counts a group mate as on its own turn.

### Limits

- Core still fires each skipped member's own turn events at the moment the group's turn ends, so dnd5e's turn messages and use recovery for members after the first, and region turn behaviours on their tokens, happen then.
- Only the first member gets Foundry's turn marker on its token.
- Combat Tracker Dock and other tracker replacements don't get the buttons; the sidebar tracker does.
- Marks live in the GM's browser and are cleared by a reload.

### Settings

`initiativeGroupsEnabled`, on. With it off no buttons are drawn and every combatant takes its own turn again; groups already made still roll once and fold in the tracker, which is dnd5e's own behaviour.

### How it was checked

`tools/smoke.mjs` section 10: averaging and the tiebreaker decimal; Next Turn, Previous Turn, Previous Round, a wrapped round, Skip Defeated, another module's group and the setting off; group mates' effects ending; `ownTurn()`; a tied mixed group staying together; creating, joining before and after combat starts, leaving with the own roll given back, moving between groups, re-averaging the ones left (10, 14 and 18 grouped, the 18 leaves: it gets 18 back and the others become 12) and dissolving; the tracker buttons, marks, Create, Add with its menu, Leave, renaming and no buttons for players; one Moonbeam prompt for two goblins, one save card with both targets and a save each. 147 checks pass. Untested in Foundry when built.

## 7zj. Prompts at 0 hit points (0.10.3)

Built on 2026-11-18 against dnd5e 6.1.1, Foundry v14, Monster Manual 2025 and PHB 3.0.0. Section 7zi is 0.11.0 initiative groups, built in parallel on another branch, so this section skips that letter.

### What was missing

- **Undead Fortitude** (Monster Manual, `undead-fortitude`): the item has no activities, only the description. The GM had to notice the zombie dropped, work out the DC and roll.
- **Death Burst** (`death-burst`): one save activity with the damage and a 5 ft emanation. Complete, but its activation is "when it dies" and nothing runs it.
- **Relentless Rage** (PHB, `relentless-rage`): a save activity whose DC is `10 + (@item.uses.spent * 5)` and spends one use, plus a heal activity of `@classes.barbarian.levels * 2`. Complete, but nobody is told when it applies.

The identifiers and activity types came from the packs, dumped the way section 7ze describes. Activities are picked by type (`save`), never by id.

### Where the trigger comes from

`Actor5e#applyDamage()` runs `calculateDamage()`, then fires `dnd5e.preApplyDamage(actor, amount, updates, options)`, updates the actor, then fires `dnd5e.applyDamage(actor, amount, options)`. All three hooks get the same `options` object, so the module writes notes on it: the damage types that dealt more than 0 (from `dnd5e.calculateDamage`, after resistances) and the hit points and temporary hit points before the update (from `dnd5e.preApplyDamage`). The last hook sees the new hit points, so "dropped to 0" is before above 0 and now 0.

`applyDamage()` only works for a user who can update the actor, so the hook fires on the browser that applied the damage. That is usually the GM's. When a player applies damage to their own barbarian from the damage tray, the hook fires on the player's browser, which sends `dropReport` to the GM. The GM side only trusts that the creature is the sender's and is at 0 now. A player could send a made-up damage amount, but only for their own creature, and the only thing it changes is the DC of a prompt for that creature.

Critical Hits: the damage tray passes the damage message as `options.origin` (the context menu passes `options.originatingMessage`). A damage roll on it with `isCritical` counts. Damage typed into the token's hit point bar has no message, so it never counts as critical.

Hit points edited directly on the sheet don't go through `applyDamage()` and prompt nothing. That keeps the GM's manual fixes quiet.

### The prompts

Like turn prompts (section 7zf), a prompt is a whisper the GM's browser writes, with flags `dropPrompt` and a button. The GM query checks the author is a GM, it isn't done, its setting choice is ticked, the item belongs to the actor, and a player who presses it owns the creature and was whispered it.

- **Undead Fortitude**: skipped for radiant damage or a Critical Hit. The DC is 5 plus the damage `applyDamage()` reports (after resistances, temporary hit points included, which is the damage taken). Pressing it rolls the Constitution save on the GM's browser with no dialog. On a success the creature goes to 1 hit point. dnd5e then takes off the Dead status it placed at 0 (`updateDowned()` removes `autoDowned` effects once hit points are above 0).
- **Death Burst**: pressing it posts the save card with `useQuietly()` and `consume: false`, with every token within the emanation's size (5 ft) saved as targets, and no template. The damage and saves then run from the card as usual, and RSR quick rolls work.
- **Relentless Rage**: only while an effect from the `rage` item is on the barbarian (`sourceItem()`), since the PHB Rage effect has no status to look for. Skipped when the damage left over after 0 reaches the hit point maximum, which kills outright. Pressing it reads the DC from the save activity, rolls the save on the GM's browser, spends one use (each use raises the DC, success or not), and on a success sets the hit points to twice the Barbarian level (1 in the 2014 rules). A short rest resets the uses through the item's own recovery. Setting hit points above 0 also clears death saves (`preUpdateHP()`).

The whisper goes to the GMs and the creature's players, so a Relentless Rage prompt reaches the barbarian's player, and a monster's prompts reach only GMs.

### Settings

`dropPrompts`, a multi-select with Undead Fortitude, Death Burst and Relentless Rage, all on. The owner chose a new setting over more Turn Prompts ticks, and rolling the save on a button press over posting a card.

### Limits

- Needs a GM connected.
- A monster with Undead Fortitude that the GM sets to 0 by typing in the sheet gets no prompt.
- Death Burst posts once per drop. A creature brought back and dropped again gets a second prompt.

### How it was checked

`tools/smoke.mjs` section 11: dropping a zombie to 0 posts an Undead Fortitude prompt at DC 17 for 12 damage; radiant damage, a Critical Hit card and damage that leaves hit points post nothing; a prompt a player wrote, a player who doesn't own the creature, a second press and a creature already above 0 are refused; pressing it rolls a Constitution save at DC 17 and sets 1 hit point. Death Burst posts the card quietly with nothing spent and targets only the token within 5 ft. Relentless Rage posts nothing when not raging or when the damage kills outright; damage applied on the player's browser reaches the GM and whispers both; the player's press rolls DC 15, spends a use and sets 10 hit points for a level 5 barbarian. `dropReport` refuses a creature above 0 and a player who doesn't own it, and unticking every choice posts nothing. 129 checks pass. Untested in Foundry when built.

## 7zh. Spell areas go when concentration ends (0.10.2)

Built on 2026-11-18 against dnd5e 6.1.1 and Foundry v14.

### What was missing

dnd5e 6 places an area spell as a Region (`TemplatePlacement.fromActivity()`), and the caster's concentration effect doesn't know about it. When concentration ends (a failed save, the effect clicked off, another concentration spell, 0 hit points), the Moonbeam or Spirit Guardians area stays on the scene until someone deletes it, and turn prompts stop finding it because the caster no longer concentrates.

### Why dnd5e can't do it

`ActiveEffect5e._onDeleteOperation()` deletes `effect.getDependents()`, and `getDependents()` only keeps documents that share the effect's actor or item, read from `flags.dnd5e.dependents`. A Region lives on the scene, so it can't be listed there. dnd5e has no Region document class, so its dependent mixin doesn't apply either. The region does carry `flags.dnd5e.item` (the item's uuid), `flags.dnd5e.origin` (the usage token's uuid) and `flags.dnd5e.activity`.

### How it works

The concentration effect saves `flags.dnd5e.item` as `{ type, id, uuid, data }` (`createConcentrationEffectData()`). The uuid is the same `activity.item.uuid` that `fromActivity()` puts in the region's `flags.dnd5e.item`, so the two are compared as strings. `concentrationItemUuid()` in `items.js` reads it, and falls back to the actor's item with the saved id for an effect that has no uuid.

The hook runs `deleteActiveEffect` on every client, so the first check is `game.users.activeGM?.isSelf`, then the setting, then the concentrating status (`CONFIG.specialStatusEffects.CONCENTRATING`). One cheap hook, nothing per frame or per move. Only the active GM deletes the regions, so one client does the work and a player's permissions don't matter.

Before deleting, it looks at the actor's other effects. dnd5e's `use()` begins the new concentration first and ends the old one afterwards (`beginConcentrating()`, then `endConcentration()`), so a recast of the same spell ends an effect while another for the same item exists. Then nothing is deleted. The previous cast's region stays, as it did before.

It then goes through every scene in `game.scenes`, not only the one on the canvas, since a caster can leave the scene or the GM can switch scenes. A region matches when `flags.dnd5e.item` equals the uuid and the origin token, if it still resolves, has an actor with the same uuid as the effect's actor. A region whose token is gone still matches by item, and the item uuid already contains the caster's actor.

`turn-prompts.js` kept its own copy of "the item a concentration effect is for". It now calls `concentrationItem()` from `items.js`, which the new module's uuid helper uses too.

### Limits

- A player has to leave concentration through a client that reaches the GM. dnd5e already refuses to break concentration with no GM connected (`BreakWithoutGM`), so the active GM is always there when it matters.
- Areas of spells you don't concentrate on (Fireball) stay, as they did.
- Regions placed by hand, with no dnd5e flags, are never touched.

### Settings

`concentrationRegions`, on by default (the owner's choice).

### How it was checked

`tools/smoke.mjs` section 9: dropping a Moonbeam concentration deletes its regions on two scenes and keeps another caster's region, a region with no spell and a region whose origin token belongs to another actor; an effect saved with only the item id is matched; a non-concentration effect, a second concentration on the same spell, the setting off and a client that isn't the active GM each delete nothing. 109 checks pass. Untested in Foundry when built.

## 7zg. Self emanations on the caster (0.10.1)

Built on 2026-11-17 against dnd5e 6.1.1 and Foundry v14 build 369.

### What was missing

Spirit Guardians and other spells with a range of Self and an Emanation area always sit on their caster. dnd5e 6 still asks the player to place them. `TemplatePlacement._place()` in `dnd5e.mjs` calls core's `canvas.regions.placeRegions()` with `attachToToken: true` for emanations, and core attaches the region only to the token under the mouse when the player clicks (`#attachPlacementToToken()` in `client/canvas/layers/regions.mjs`). A click on empty ground places it loose, and it stays there when the caster moves.

### What already existed

dnd5e 6.1.1 has no setting to skip placement. Midi QoL 14.0.20 anchors Self cones and lines to the caster, through `dnd5e.preCreateActivityTemplate`, a hook dnd5e 6 no longer fires, and does nothing for emanations. CPR 2.0.2 and Gambit's Premades 3.0.5 have no placement code (Gambit's only resizes regions). RSR doesn't touch placement.

### How it works

`TemplatePlacement.fromActivity()` calls `Hooks.call("dnd5e.preCreateMeasuredTemplate", activity, config)` before placement and stops when a listener returns false. Our listener returns false only when all of these hold:

- the activity's area type maps to the `emanation` template (`CONFIG.DND5E.areaTargetTypes`, which is `radius`, shown as "Emanation"),
- its range is Self and it isn't ticked Stationary,
- the placement config has one shape with a size,
- `activity.getUsageToken()` (the controlled token of that actor, else its first active token) is on `canvas.scene`,
- `RegionDocument.canUserCreate(game.user)` (the `REGION_CREATE` permission) is true, and the game isn't paused for a player.

Otherwise dnd5e places it as usual, so it can show its own warnings.

`regionData()` builds the same data `fromActivity()` would: name `<item> [<user>]`, the user's colour, move restriction, `visibility: ALWAYS`, `highlightMode: "coverage"` and `flags.dnd5e` with `activity`, `dimensions`, `item`, `origin` and `spellLevel`. `turn-prompts.js` and dnd5e's `placeTemplateBehaviors()` (which adds the activity's region behaviors on `createRegion`) read those flags, so both work the same. The shape is what dnd5e's `#createShapeData()` makes for an emanation, with `base` set from the token's saved position and size (`token._source`, as core does when the mouse is over a token). Core keeps an attached region on its token's level and hidden state (`placeRegion()` refuses one that isn't), so `levels` is the token's level and `hidden` copies the token.

The region is created on the user's own browser, like dnd5e's. dnd5e's `dnd5e.createMeasuredTemplate` and `dnd5e.postCreateMeasuredTemplate` hooks are fired around the creation, so modules listening to them still see it.

The permission is read with `canUserCreate()`. A throwaway `RegionDocument` would be wrong here: building one with `attachment.token` set adds it to the token's `attachments.regions` in `prepareBaseData()` (`client/documents/region.mjs`).

### What changes for the player

No placing step, and the sheet stays open (dnd5e minimises windows while placing). Since `fromActivity()` returns null, the region is missing from `results.templates` in `dnd5e.postUseActivity`. Nothing in dnd5e or this module reads that list.

### Limits

- A listener to `dnd5e.preCreateMeasuredTemplate` registered after ours doesn't run for these spells, since `Hooks.call` stops at the first false.
- An emanation with a count above one is left to dnd5e.
- dnd5e 6.0.6 isn't on this PC, so the hook and region data were read from 6.1.1 only. `AbilityTemplate.fromActivity()` was deprecated in favour of `TemplatePlacement` "since DnD5e 6.0", so 6.0 should place regions the same way.

### Settings

`selfEmanationsEnabled`, on by default (the owner's choice).

### How it was checked

`tools/smoke.mjs` section 8: a Self emanation returns false from the hook and creates one Region attached to the caster's token with a 15 ft radius (300 px on 100 px squares of 5 ft), the token's base position and level, and dnd5e's flags; dnd5e's post hook fires with it; a Stationary emanation, one with a range in feet, a cylinder, a caster on another scene, a user without region permission and the setting turned off are all left to dnd5e. 101 checks pass. Untested in Foundry when built.

## 7zf. Turn prompts (0.10.0)

Roadmap entry 19, built on 2026-11-17 against dnd5e 6.1.1 and PHB 3.0.0 with the PHB 2.2.0 notes from the planning chat.

### What was missing

Several spells and features act when a creature starts or ends its turn: Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire, Hunger of Hadar, Searing Smite, Heat Metal's Reheat and a monster's Regeneration. The PHB items have the right save, damage and heal activities. dnd5e 6.1 places area spells as regions and its region behaviors can apply an effect on entering, but none of them rolls a save or deals damage. Foundry fires `tokenTurnStart` and `tokenTurnEnd` region events, and dnd5e registers no behavior for them. RSR has no turn hooks at all. So someone at the table has to remember each one, find the activity on the sheet and pick the right target.

Heroic Warrior (Champion 10) has no activity or effect at all.

### What each PHB item has

Read from the PHB 3.0.0 packs (dumped as in section 7ze) and the 2.2.0 notes:

| Spell or feature | Activities | Turn rule (2024) |
|---|---|---|
| Spirit Guardians | 3.0.0: "Spirit Guardians Save" (save, no slot) and "Cast Spell" (utility). 2.2.0: one save "Cast and Save" | Ends its turn within 15 ft |
| Moonbeam, Cloudkill | One save activity each | Ends its turn in the area |
| Wall of Fire | 3.0.0: two saves (wall and ring) plus an unnamed damage activity with 10 ft range. 2.2.0: the two saves only | Ends its turn inside or within 10 ft of the damaging side, damage with no save |
| Hunger of Hadar | "Start of Turn Damage" (damage), "End of Turn Save" (save) | Both |
| Searing Smite | "Start of Turn Save" (save, damage on a save is full), "Damage" (places "Seared") | The Seared creature's turn start |
| Heat Metal | "Reheat" (damage, Bonus Action, id `YPEmwJHX7g68307N`) | The caster's turn, while concentrating |
| Regeneration (Monster Manual) | One heal activity, condition "starts its turn with at least 1 Hit Point" | Turn start |

The activity ids differ between editions for some of these, so `promptActivity()` picks by type: the save activity, the damage activity (falling back to the save for 2.2.0 Wall of Fire, whose save rolls the same dice), the heal activity, and for Reheat the known id or else the damage activity whose activation is a Bonus Action.

### When it runs

Foundry v14 runs a combat's turn events on the active GM (`Combat#_manageTurnEvents`): it refreshes effect durations, fires the region turn events, then calls the `combatTurnChange` hook on every client with the previous and current turn. We listen there on the active GM only. Effect expiry has already run by then, so an expired Seared effect is gone before we look.

The hook also fires when the GM steps back a turn, so only a forward move counts (a later round, or a later turn in the same round). The previous combatant gets the turn end rows and the current one the turn start rows. A prompt is skipped when one with the same combat, round, turn, timing, activity and target is among the last 100 messages, so stepping back and forward again posts nothing new.

2014 Spirit Guardians, Moonbeam and Cloudkill hit at the start of a turn and the 2024 versions at the end, so those rows carry a timing for each `rulesVersion`. Defeated combatants and creatures with the Dead status get nothing.

### Finding the caster

- **Spirit Guardians** places no region in 2.2.0, so it is found by distance: every token on the scene whose actor concentrates on the spell, measured with `withinFeet()` (15 ft). Tokens with the same disposition as the caster's token are left out. The rules let the caster pick creatures to spare, which the module can't know, and the owner chose to skip the caster's side and prompt everyone else, neutrals included.
- **Area spells** read the regions dnd5e created. `TemplatePlacement.fromActivity()` in `dnd5e.mjs` stores `flags.dnd5e.item` (the spell's uuid), `activity` and `spellLevel` on each region. dnd5e never removes the region when concentration ends, so a region only counts while its caster still concentrates on that spell. A token is inside when `region.tokens` (kept by Foundry on every client) has it. Wall of Fire also counts a token within 10 ft: `nearRegion()` measures from each grid square the token covers to the nearest edge of `region.polygons`, adds half a square (a square's centre sits half a square in), and converts to feet. The module can't know which side is the damaging one, so the prompt text says so and the GM decides.
- **Searing Smite** reads the effect on the creature. dnd5e's effects tray stores the activity uuid in `system.origin.activity` (`EffectApplicationElement#_prepareEffectData`), and `sourceItem()` from `marks.js` turns that into the caster's item.
- **Heat Metal** checks the caster's own concentration at their turn start. Reheat hits the creature holding the object, which the module takes from the first saved target of the spell's newest damage roll in the last 100 messages.
- **Regeneration** needs the monster's `regeneration` item and at least 1 HP. Whether fire or acid stopped it is left to the GM, since it differs per monster.

Concentration is read from `actor.concentration.effects`: each effect's `flags.dnd5e.item.id` names the spell.

### The cast level

A prompt has to roll at the slot the spell was cast with. `activity.use()` passes the usage's `scaling` (levels above the spell's own) to `beginConcentrating()`, which saves it as `flags.dnd5e.scaling` on the concentration effect, and the effects tray saves the card's scaling on every effect it applies. Regions keep `spellLevel`. The prompt stores the scaling, and the press uses it two ways. A save card gets `spell.slot: "spell<level>"`, from which `_prepareUsageScaling()` works out the scaling with nothing spent, plus `system.scaling` on the message so the card's own damage button rolls at that level (`getAssociatedActivity({ scaled: true })` reads it). A damage or heal roll runs on `item.scaledClone(scaling)`, the same clone dnd5e builds for a message.

### The prompt and the press

The prompt is a GM-written whisper to the GMs and the caster's owners, or to the GMs only when the creature's token is hidden, so a player never learns of a hidden monster from it. Its flags hold the row key, the activity uuid, the target token uuid, the scaling and the turn. Players can't edit a message a GM wrote, so these flags can be trusted once the handler has checked the author is a GM. Anyone can post a chat message with the same flags and our button class, which is why that check matters.

The button sends `askGM("turnPrompt", { messageId })`. The handler refuses when the turn prompt setting for that row is off, the prompt is already done, the author isn't a GM, or the presser is a player who doesn't own the caster or wasn't sent the prompt. A press already running for that prompt is refused too. Then the GM's browser runs it:

- A save posts the activity's usage card with `consume: false`, `create.measuredTemplate: false` and `concentration.begin: false`, targeted at the creature. This is the same call Heat Metal's save button makes (section 7s). The card has the save button and the damage button, and dnd5e's damage tray applies half or none on a success, since dnd5e 6.1 reads the outcome of saves rolled from the card (`UsageMessageData#outcomes`).
- Damage or healing alone rolls `rollDamage()` with `configure: false` and the creature as the saved target, with no usage card.

Afterwards the prompt shows who ran it and loses its button.

The first test opened dnd5e's cast dialog on every press, with the right level already chosen. RSR's own `preUseActivity` hook turns the dialog on for any spell above level 0, so players can pick an upcast slot, and that overrode our `configure: false`. `useQuietly()` in `card-rolls.js` marks the usage config, and `keepQuiet()`, a `preUseActivity` hook registered on `ready` so it runs after RSR's, turns the dialog off again for marked uses only. Heat Metal's save button had the same problem and uses it too.

The owner chose one more option, `turnPromptsAutoSaves` (off). With it, after posting the card the GM's browser rolls the creature's saving throw with `system.origin` set to the card, as dnd5e's own save button does, so the tray still halves damage on a success. It then rolls the card's damage with `rollFromCard()`, which now takes `targets` so the roll is saved against the creature and not the GM's own targets. RSR's quick roll already rolls a save card's damage after `postUseActivity` (`runNativeUsage()` in its `native-workflow.js`), so a card with `flags.rsreforged.quickRoll` is left alone.

### Heroic Warrior

The PHB item is description only. At the Champion's turn start in combat (2024 rules), when `system.attributes.inspiration` is off and the actor has a `heroic-warrior` item, the GM's browser turns it on and whispers a line to the owners. There is nothing to press, so it has no prompt.

### Settings

One multi-select, `turnPrompts`, with a tick per row (the owner's choice over nine toggles), all ticked by default since a prompt rolls nothing on its own. A new setting needs no `migrateSettings()` batch. `turnPromptsAutoSaves` is off by default.

### Limits

- Entering an area mid-move is not covered. That needs movement tracking and a once-per-turn guard per creature, and stays parked.
- A region placed on another scene from the combatant's token is not seen.
- The damaging side of Wall of Fire and the creatures a Spirit Guardians caster spared are the GM's call.
- Heat Metal's target is a guess from the last damage roll. If that creature dropped the object, the GM ignores the prompt.

### How it was checked

`tools/smoke.mjs` section 7 builds a gridless scene and checks: a Moonbeam region finds the creature inside with the cast scaling and not one outside; a turn end whispers the GM and the caster's player; the same turn change twice posts one prompt; stepping back posts nothing; the handler refuses a player-written prompt, a player who doesn't own the caster, a player the prompt wasn't sent to and a second press; a press posts the card with consume off, `spell3` for a level 2 spell cast one level up, and the creature as target; automatic saves roll the save against the DC linked to the card and the damage against the creature, and skip the damage on an RSR quick-roll card; a region without concentration is ignored; Spirit Guardians finds a hostile creature at 5 ft and skips an ally and a creature at 20 ft; Wall of Fire finds a creature 10 ft away and skips one 15 ft away; activities are picked right for both editions; Heroic Warrior turns inspiration on; a marked use closes a dialog RSR opened. 89 checks pass. Untested in Foundry when built.

## 7ze. PHB 3.0.0 and both editions (0.9.19)

The owner installed dnd5e 6.1.1 and the Player's Handbook module 3.0.0 on 2026-11-17 and asked what needed fixing, then asked that tables still on PHB 2.2.0 keep working.

### Why both kinds of data exist at once

dnd5e copies an item onto an actor when it is added and never updates that copy later. A character made before the update keeps its 2.2.0 features, and one made after gets the 3.0.0 versions. A world can hold both. A table that hasn't updated has only 2.2.0 items, on dnd5e 6.0 or 6.1 (PHB 2.2.0 runs on both, PHB 3.0.0 needs dnd5e 6.1.0). So every lookup tries the 3.0.0 shape first and falls back to the 2.2.0 one. Nothing checks a version number.

### How the 3.0.0 data was read

The PHB packs are protected and compressed LevelDB. The packs were copied out of the module folder and opened with the `classic-level` package that ships inside Foundry (`resources/app/node_modules`), then dumped to JSON. That gave the real identifiers, activity ids and effect ids used below.

### What changed and what we do now

| Feature | PHB 2.2.0 | PHB 3.0.0 | Our code |
|---|---|---|---|
| Divine Strike, Primal Strike | Features `blessed-strikes-divine-strike`, `elemental-fury-primal-strike`; dice in class scale values | Features `divine-strike`, `primal-strike`; one damage activity per tier, gated by class level | `strikeInfo()` in `strike-dice.js` finds either identifier. It takes the unlocked damage activity with the highest `visibility.level.min` and fixed dice, else the old scale value |
| Dreadful Strikes, Dread Ambusher | Dice in subclass scale values (`scale.fey`, `scale.gloom`) | Two damage activities each, gated at ranger level 11 | Same as above |
| Dread Ambusher uses | On an activity, consumed with `activityUses` | On the item (`max(1, @abilities.wis.mod)`), consumed with `itemUses` | `useHolder()` accepts either |
| Cunning Strike, Devious Strikes | Effects embedded on the item | Poison, Trip, Knock Out and Obscure point at `Compendium.dnd5e.effects` uuids | `profileEffect()` (see below). A compendium effect copied onto a target records `_stats.compendiumSource`, as `shield.js` does |
| Staggering and Sundering Blow | Activities `I30qGlPDcyKwz65H`, `UmRlsf4QWW98I4FS` on Improved Brutal Strike | Activities `vcAdrcmUKQWA68QT`, `MP1qQsApCj19F2M5` on Brutal Strike, gated at barbarian level 13; Improved Brutal Strike is empty | `blowActivity()` looks on Brutal Strike first, then the Improved item. `MARKS` rows hold both ids in `activities`, so effects applied from either card still count. The Improved blows are offered from barbarian level 13 or with the Improved item. A 3.0.0 activity unlocks at that same level, so it needs no check of its own |
| Brutal Strike dice | `scale.barbarian.brutal-strike` | `scale.brutal-strike.damage` | `brutalDice()` reads the new path, then the old one, then 1d10 or 2d10 by level |
| Hunter's Mark with Foe Slayer | Ranger scale value whose name contains "mark" | No scale value; Foe Slayer is its own item | `huntersMarkDie()`: 1d10 with a `foe-slayer` item, else the scale value, else 1d6 |

dnd5e keys `actor.system.scale` by the identifier of the item that holds the scale value (`_prepareScaleValues()` in `dnd5e.mjs`). A scale value on a feature is therefore read as `@scale.<feature identifier>.<id>`, as Brutal Strike's own damage activity does.

### Level gates

dnd5e 6.1 hides an activity outside its level range in `get isHidden()`, comparing `visibility.level.min` and `max` with `relevantLevel` (`classes.<visibility.identifier>.levels`, or `details.level` with no identifier). We can't count on that getter in dnd5e 6.0, so `activityAvailable(activity, actor)` in `items.js` does the same comparison. An activity with no `visibility.level`, as all 2.2.0 activities are, always counts as available. It skips dnd5e's spell-level case, since only features call it.

### Effect profiles

An activity lists its effects as profiles. dnd5e 6 added `profile.getEffect()`, which returns the embedded effect, or a Promise from `fromUuid()` when the profile names a uuid. The older `profile.effect` getter calls `getEffect()`, logs a deprecation warning and goes away in dnd5e 6.2. For a compendium effect it hands back the Promise, and our code then called `toObject()` on a Promise and threw. `profileEffect(profile, item)` awaits `getEffect()` and falls back to the uuid or the item's embedded effect when the method is missing. Sundering Blow in 3.0.0 lists an effect id that isn't on the item, so `activityEffect()` in `brutal-strike.js` takes the first profile that resolves.

### Checked and left alone

Potent Spellcasting: 3.0.0 adds the Wisdom modifier itself through a `dnd5e.bonus` change, under the new identifier `potent-spellcasting`. Our `potentReasons()` looks for the 2.2.0 identifiers, so it only adds the modifier for old items and never doubles it. The Bardic Inspiration scale key is still `inspiration`. Aura of Protection's effect keeps the key `ownAuraInRoll()` reads. Warding Flare's level 6 activity replaces the level 1 one, and marking the attacker is right for both. The PHB item and effect ids in `marks.js` and `damage-type-feats.js` all still exist. Every dnd5e hook we use still fires in 6.1.1.

Reckless Attack's 3.0.0 effect gives Advantage on Strength attacks through a `dnd5e.advantage` change. dnd5e folds it into the roll's starting advantage, so our Reckless tag can't turn it off once the effect is on. Brutal Strike still gives up Advantage, since `forgo` overrides the base. Steady Aim's card now offers its own Speed 0 effect, which doubles ours if applied. Both are cosmetic.

### Sneak Attack's per-turn use

The 3.0.0 Sneak Attack item has one use with a "turn" recovery period. The owner chose to have our button spend it too, so the sheet agrees with the card. `markSneakAttackUsed()` in `sneak-attack.js` (shared with Cunning Strike) spends it when the item has uses left and the rogue is in a started combat. dnd5e only recovers turn uses through `recoverCombatUses()` when a combat turn changes, so a use spent outside combat would stay at 0 until the next fight, which is why it skips that case. A 2.2.0 item has no uses and is left alone.

### How it was checked

`tools/smoke.mjs` section 6 builds a 2.2.0-style and a 3.0.0-style item for each changed lookup and checks the dice, the use holder, the blow activity, the mark match and the Hunter's Mark die, plus the level gate and `profileEffect()` on their own. A profile whose `effect` getter throws proves the deprecated getter is never read. Three more check the Sneak Attack use in and out of combat. 53 checks pass. Untested in Foundry when built.

## 7zd. Speed, security and cleanup pass (0.9.18)

The owner asked for a review of performance and security, then a cleanup of repeated code and shorter comments (2026-11-15). No feature changed.

### What was slow

**Settings reads.** In Foundry v14 (build 369) `game.settings.get()` calls `WorldSettings#getSetting()`, which is a `find()` over every world Setting document. When a setting was never changed from its default, Foundry also builds a new Setting document on every read (`client/helpers/client-settings.mjs`, `client/documents/collections/world-settings.mjs`). Each button's `enabled()` read one setting, and `rulesVersion()`, `ruleOn()` and `masteryOn()` read more. Drawing one d20 card made 68 reads in the test harness.

`setting(key, namespace)` in the new `scripts/util.js` keeps each value in a Map. `forgetSettings()` empties the Map. It runs from the `onChange` of every setting we register, and from the `createSetting`, `updateSetting` and `deleteSetting` hooks, since dnd5e's `rulesVersion` and `attackRollVisibility` are cached too and have no `onChange` of ours. `settings.js` registers those hooks first in `init`, so the cache is empty before the aura marker's own setting hook reads anything. After the first card, drawing a card reads no setting.

Use `setting()`, `ticked(setting, entry)` or `ruleOn(key)` in new code. `migrateSettings()` still calls `game.settings.get()` directly, once at startup.

**Cards drawn twice.** dnd5e's `ChatMessage5e#renderHTML` calls Foundry's own render (which fires `renderChatMessageHTML`), rebuilds the card, then always fires `dnd5e.renderChatMessage`. The engine listened to both, so every ability's `findSource()` ran twice for each roll card. It now listens only to dnd5e's hook, which every card in a dnd5e world reaches. The "Apply anyway" line in `aura-marker.js` does the same.

**Aura markers.** `hasAura()` and `aurasAroundToken()` walked every item of every token's actor, on every token move and every actor update, on every client. They now use `featureItem()`, which reads dnd5e's `actor.identifiedItems` map, and the hooks ask `isMarkerGM()` first.

Smaller ones: the engine looks the roll up once per row, RSR's page watcher no longer builds an array for each added node, and `ruleOn()` no longer builds a Set on each call.

### What was unsafe

The case considered is a player who opens the browser console. A chat message's author can edit that message, its flags included. So anything a GM-side handler reads from a player's own message is the player's to change.

| Hole | What a player could do | Fix |
|---|---|---|
| Undo notes (`masteryUndo`) | Point their attack's `undoNote` flag at a message of their own whose `undo` flag named any token, effect or chat message. The GM's browser then moved the token, rewrote or deleted the effect, or deleted the message. | `runNoteUndo()` only honours a note whose `author.isGM` is true. Foundry refuses a message posted under another user's id (`BaseChatMessage.#canCreate`). |
| Push entries (`brutalUndo`, `damageFeatUndo`, `repellingUndo`) | Edit the used entry's `pushed.token` and `pushed.from` and move any token anywhere. | `pushToken()` saves the old spot in `flags.crowleys-qol.pushedFrom` on the token, where a player can't write. `pushBack()` moves a token back only to that spot. A GM's own note is trusted. |
| Automatic saves (`cunningStrikeSave`, `heatMetalSave`, `stunningStrikeSave`, `masteryTopple`) | The handlers ran with their setting off. With a home-made item carrying the right identifier, a player could have the GM roll saves for any creatures against a DC of their choosing and place the item's effect on a failure. | Each handler refuses unless its automatic setting, its feature's setting and the rules version are on. |
| Feature handlers (`brutalStrike`, `eldritchSmiteProne`, `repellingBlast`, the masteries' `checkRequest()`, `ac5eOnce`) | Ask for the effect with the feature switched off, or without having the feature. | They check the enable setting, the rules version and that the actor has the feature. |
| Buttons in chat HTML | Post a message whose HTML held a button with our class and any document's uuid as its source. A GM who clicked it ran `use()` on that document, and Bardic Inspiration's `use()` ends by deleting its source. | The engine keeps `DRAWN`, the set of buttons it drew itself. A click on any other button removes it. A refund button's entry must belong to that modifier and be refundable. |
| "Apply anyway" | Post a refusal line carrying any effect data for any creature, for a GM to click. | The line's author must own that creature. |
| Effect descriptions | Slow, Sap, Vex, the declared marks, Reckless, Steady Aim and Studied Attacks put actor, item and token names into description HTML as they were. | The names go through `escape()`. |
| Cutting Words undo | The undo gave a use back to whatever item the entry named. | Only the bard's own item. |

Checked and left alone: Foundry v14 runs tooltips (`data-tooltip`), dialog content and notifications through `foundry.utils.cleanHTML()`, an allow list with no event handler attributes, and sets window titles with `innerText`. AC5E flag values are never run as code.

### Limits that remain

- A GM-side handler that copies an effect from a player's own item (Protection's mark, and Cunning Strike, Stunning Strike, Heat Metal and Brutal Strike in their GM modes) places whatever that item's effect says. A player who edits their item changes what lands on the target. The GM sees it on the token.
- A player can clear the `<mastery>Done` flag on their own attack and use the mastery again. Each use still sends the GM a note.
- `markUsed` and `ac5eOnce` remove a once-only effect for any player who asks.
- A push made before 0.9.18 has no saved spot on the token, so the player's undo marker for Brutal Strike, Repelling Blast or Crusher no longer moves that token back. The GM's Undo note for a mastery Push still works.

### What moved

| File | Shared helpers |
|---|---|
| `util.js` (new) | `setting()`, `ticked()`, `ruleOn()`, `forgetSettings()`, `escape()`, `guard()` (a hook handler that logs an error and never stops the roll), `onPageClick()` (one capture listener for a button class) |
| `socket.js` | `ownSpeaker()`, `tokenFrom()`, `requestedToken()`: the checks most GM handlers start with |
| `rolls.js` | `USED`, `isHealing()`, `attackVisibility()`, `resultKnown()`, `misses()` (the last three came from `shield.js`), `sourceOf()`, `rolledEntry()`, `rollsUpdate()`, and the private `joinRoll()` behind `addBonusToRoll()` and `subtractFromRoll()` |
| `distance.js` | `userTargets()`, `oneTarget()` |
| `items.js` | `featureItem()` |
| `damage-bonus.js` | `struckToken()`, `combatOf()`, `ownTurn()` |
| `weapon-masteries.js` | `pickPushDistance()`, `pushBack()`, and one loop that registers the Slow, Sap and Vex handlers |
| `shield.js` | `shownChange()`: an entry's AC change for viewers allowed to see it |

`settings.js` registers the same settings in the same order through `register()`, `toggles()` and `choices()`. `main.js` registers the same modifiers and reactions in the same order from two lists. Each modifier's `enabled` is one line. The scripts went from 11,793 lines to 9,189. Comments are one or two lines, and the long explanations stay in this doc and in `CLAUDE.md`.

### Behaviour that changed on purpose

- `featureItem()` matches through `identifiedItems`. dnd5e's `Item5e#identifier` falls back to the item's name when its identifier is blank, so an imported "Pack Tactics" with no identifier now counts. Sharpshooter, Pack Tactics, Spell Sniper, Crossbow Expert and both auras were matched by `system.identifier` alone before.
- Reckless Attack and Brutal Strike find the actor's combat with `combatOf()`, the test "once per turn" already used.
- The `try`/`catch` around reading dnd5e's two settings is gone, and so are the checks that `CONST.ACTIVE_EFFECT_SHOW_ICON` exists. Both are always there in dnd5e 6 on Foundry v14.

### How it was checked

There is no Foundry in the session. Every file passed `node --check`, and every language key the code uses exists in `lang/en.json`. A Node test with jsdom and stubbed Foundry globals loaded the whole module, ran `init` (58 visible settings with their language keys, 22 GM queries), drew a Bardic Inspiration button on a fake check card, clicked it, and tried the forged cases in the table above. It still needs a test in Foundry on a plain dnd5e card and an RSR card, as GM and as a player.

That test now lives in the repo as `tools/smoke.mjs`, next to `tools/i18n-check.mjs` for the language keys. Run both with `npm test` in `tools/` (once, `npm install` there first for jsdom). The stubs are small: every die rolls a 4, and a setting's value comes from a Map. So the test shows the module's own logic holds together, and says nothing about how Foundry or dnd5e behave.

## 7zc. Parry and Combat Inspiration (0.9.17)

### What was missing

| Feature | Item | Missing |
|---|---|---|
| Parry, 2024 | Monster Manual `mmParry000000000`, identifier `parry`: one utility activity, reaction, condition "hit by a melee attack roll while holding a weapon", roll "Bonus AC" `@prof` | Adding the bonus to AC against that attack |
| Parry, 2014 | SRD `kfi26Jy0VLXv9TTm`, same identifier: a utility activity with no formula, "adds 2 to its AC" in the text | The same |
| Combat Inspiration | PHB `phbbrdCombatInsp`, identifier `combat-inspiration`: no activities, no effects | Everything |

dnd5e 6 has no code for either, and neither do RSR, Midi QoL, CPR or Gambit's Premades (searched 2026-11-15).

### Owner's choices (2026-11-15)

- Offense isn't doubled on a Critical Hit. The rule says to add the number rolled.
- When the bard who gave the die can't be found, the Combat Inspiration buttons still show.
- Parry doesn't check that the monster holds a weapon or sees the attacker. That is left to the GM.

### Parry

A reaction by the attacked creature, built on the Shield helpers (section 7q). `reactorsAmongTargets()` gives the button to the GM for monsters no player owns and to a player for a monster they own. Shield's `allForGM` isn't used, since Parry is a monster feature.

The attack must be melee. Monster natural weapons have the weapon type `natural`, which `isMeleeWeaponHit()` would miss, so `isMelee()` asks the attack's activity for its action type in the saved attack mode (`mwak` or `msak`) and refuses a ranged or thrown mode.

The Battle Master's Parry maneuver has the same identifier. `isParryItem()` skips class features, the `maneuver` subtype, and items with a heal activity.

`parryBonus()` evaluates the activity's roll formula with the monster's roll data when it is deterministic, so a monster's `@prof` gives its own Proficiency Bonus. The 2014 item has no formula, so the bonus comes from "adds N to its AC" in the description, else 2.

The GM side checks the feature and that it hasn't parried this attack, then calls `changeTargetAC()` with the bonus. The entry is `refundable`, since nothing was spent.

### Undo

`restoreTargetAC()` in `reactions.js` is the reverse of `changeTargetAC()`. It checks every changed target still has the AC Parry left, so a Shield or a second change on top is never lost, then puts back the ACs, the roll's `options.target` when it still matches, and marks the entry `refunded`, all in one update.

### Combat Inspiration

The holder's Bardic Inspiration effect is found the way the Bardic Inspiration button finds it (`inspirationEffect()`, the effect names in the `bardicEffectNames` setting). `combatDie()` then looks for the bard. dnd5e's effects tray copies the bard's "Inspired" effect with `system.origin.activity` set to the bard's activity and `_stats.duplicateSource` to the bard's effect, and older effects carry the bard's item in `origin`. `giverOf()` follows each in turn, skipping compendium uuids and the holder itself. A bard found without `combat-inspiration` hides the buttons.

**Defense** is a reaction like Shield, with `allForGM` so the GM can use it for an absent player. Shield's visibility rules apply: no button on a miss or Critical Hit the user can see, and a button on every attack when Attack Roll Visibility is "none". `prepare()` finds the die on the player's side, prompting if nothing names it. The GM side checks the effect is still on the creature, takes the die from the effect or the bard (`knownDie()`), or the player's pick when it is a Bardic Inspiration die, rolls it with Dice So Nice, raises the AC by the result with `changeTargetAC()`, and then deletes the effect. No undo: the die was rolled.

**Offense** is a roll modifier on the holder's own damage card, after the other damage add-ons. It needs attack damage that isn't a known miss, and in 2014 a weapon. The die is rolled as a new `DamageRoll` with the type and properties of the card's first damage roll and no `isCritical`, so dnd5e doesn't double it, and saved with `addRollToMessage()`. `inheritDice()` isn't called: Great Weapon Fighting and the like change weapon dice, not this one. The effect is deleted after the roll is saved.

### Limits

- dnd5e tracks no reaction use, so neither Parry nor Defense checks the creature still has its reaction.
- 2014 Defense is used before the creature knows whether it hits. The button still hides on a miss the user can see.
- Not tested in Foundry when built.

## 7zb. Piercer, Crusher and Slasher (0.9.16)

### What was missing

| Feat | PHB item | Missing |
|---|---|---|
| Piercer | `piercer`: no activities, no effects, "not automated" | Everything |
| Crusher | `crusher`: no activities, a "Crushed" effect with `transfer: true` and no changes | The push and the Advantage |
| Slasher | `slasher`: no activities, a "Slashed" effect (`transfer: false`, walking speed -10, one turn, ends at turn start) attached to nothing | Placing it, and the Disadvantage |

dnd5e 6 has no code for any of the three, and neither do RSR, Midi QoL or CPR (source check of 2026-11-10, section 8). The Tasha's versions read the same, so the module works in both rules.

### Owner's choices (2026-11-15)

- The Critical Hit part is its own icon. A world setting, *Critical Hits Without a Click* (`damageFeatsAutoCritical`, off), makes it happen by itself.
- Piercer rerolls the die furthest below its average, so a 2 on a d10 goes before a 1 on a d4.
- Crusher pushes straight away from the attacker, the same move as the Push mastery. The rule allows any unoccupied space; picking a square is left to the GM.
- Slasher copies the PHB "Slashed" effect as it is, which lowers walking speed only. *Slasher Lowers Every Speed* (`slasherAllSpeeds`, off) swaps its change for `system.attributes.movement.bonus` -10, the way Slow does it.

### Where the icons show

Every icon goes in the damage row. The engine draws one damage row per card, so each modifier looks at every roll on the message: `typedRolls()` lists the damage rolls whose `options.type` is the feat's type. `hitWith()` then needs damage from an attack (`isAttackDamage()`), no known miss (`knownMiss()`), and the feat item. The Critical Hit icons also need `isCritical` on one of those rolls or on the attack.

The once-per-turn flags are `piercerTurn`, `crusherTurn` and `slasherTurn` through `usedThisTurn()`, so outside combat the icons always show.

### Piercer

`worstDie()` walks every `Die` term of every piercing roll, Sneak Attack's dice included, since they are the attack's damage dice too. It picks the active result with the biggest `(faces + 1) / 2 - result`, ties to the bigger die.

The reroll works on a copy of the roll (`fromData(toJSON())`), so a failed save leaves the card alone. A new `1d<faces>` is rolled with the term's own modifiers, so a Great Weapon Fighting `min3` still counts. The old result gets `active: false` and `rerolled: true`, which is how Foundry marks a reroll and how the dice tooltip strikes it out. The new result goes right after it. `_total` and `_evaluated` are set by hand, the same internal pattern as `rerollD20()`.

The Critical Hit die is a new `DamageRoll` of `1d<faces>`, where faces comes from the first die of the first piercing roll (the weapon). It has no `isCritical`, since the feat adds one die and dnd5e would double it. `inheritDice()` gives it the same dice modifiers as the hit.

### Crusher and Slasher

Both go through one GM query, `damageFeat`, with a kind: `crusherPush`, `crusherCritical`, `slasher` or `slasherCritical`. The GM side checks the sender owns the attacker, runs `hitWith()` again, refuses a second use of that kind on the hit (unless undone), and checks the token is a saved target of the damage.

- `crusherPush` checks the size (no more than one size larger, from `CONFIG.DND5E.actorSizes` order) and calls `pushToken(attacker, target, 1)`. A wall stops it; the entry then has `done: false`, isn't refundable, and the player's side leaves the turn's use alone.
- The other three copy the feat's PHB effect (`item.effects.get()` by its PHB id, else the first effect, else a plain one named after the feat) onto the target with `untilYourNextTurn(attacker, "turnStart")`, `transfer: false`, `showIcon` always, `system.origin.item` the feat, and flags `damageFeat` and `damageFeatFrom`. A new hit of the same kind replaces the old effect.

The used entry stores `pushed` or `placed`, and its marker is an undo button. `damageFeatUndo` moves the token back with `action: "displace"` or deletes the effect, but only one carrying this message's `damageFeatFrom`. After it answers, the player's browser clears the turn flag when it still holds the current turn, so the feat can be used again.

### The marks

The two Critical Hit effects carry our `mark` flag, `crusher` or `slasher`. `marks.js` has a row for each with `flagOnly: true`, so only effects we placed count. Without it, the PHB "Crushed" effect (`transfer: true`) would sit on the Crusher owner and give everyone Advantage against them. The `crusher` row is `on: "target"`, Advantage on attacks against the bearer. The `slasher` row is `on: "self"`, Disadvantage on the bearer's own attacks; `fits()` keeps it off checks and saves. Neither is `once`: both last until the attacker's next turn starts.

The tags read "{target} took a Critical Hit from Crusher" and "{attacker} landed a Critical Hit on you with Slasher". `usedBy()` finds the attacker through `system.origin.item`.

### Without a click

`initDamageFeats()` listens to `createChatMessage`, and to `updateChatMessage` when `rolls` or RSR's flags change, since RSR can add damage to a card later. Only the message author's browser acts, and only for an owner. It asks each Critical Hit modifier's `findSource()` and runs its `use()`. A `Set` of message and modifier pairs stops the same one running twice while the first update is on its way.

### Limits

- Crusher doesn't check that the space is unoccupied, the same as Push.
- The Critical Hit icons need the hit to be a Critical Hit on the card. A crit forced later by a reroll shows them once the card redraws.
- Piercer has no undo, since the old die is gone.
- Tested by the owner in Foundry on 2026-11-15.

## 7za. Fighting styles, Elemental Adept and Healer (0.9.15)

### What was missing

| Feature | PHB item | Missing |
|---|---|---|
| Great Weapon Fighting | `great-weapon-fighting` (fighting style): no activities, no effects, "not automated" | Everything |
| Thrown Weapon Fighting | `thrown-weapon-fighting`: no activities, the note says to type +2 into the damage dialog | The +2 |
| Elemental Adept | `elemental-adept`: no activities, no effects, "not automated", and no record of the chosen type | Everything |
| Healer | `healer`: four heal activities (`1d6r1` to `1d12r1` plus proficiency) for Battle Medic | Rerolling 1s on healing spells |

dnd5e 6 has no minimum or reroll option for damage dice and no code for any of these feats. RSR, Midi QoL and CPR have none either (source check of 2026-11-10, section 8).

### Owner's choices (2026-11-15)

- Healer joins this release, since its item leaves the spell half undone.
- Elemental Adept asks for its type when the feat is added, and a dropdown on the feat's sheet changes it.
- Thrown Weapon Fighting and Elemental Adept read the same in the 2014 rules, so they work in both. Great Weapon Fighting is 2024 only, since the 2014 version rerolls 1s and 2s instead.

### Where the dice change

Foundry dice take modifiers in the formula: `min3` raises any lower result to 3, `min2` does the same for 2, `r1` rolls a 1 again once. Adding them to a roll's `Die` terms before it is evaluated is all the feats need.

1. `dnd5e.preRollDamageV2` fires before the dialog. `onPreDamage()` in `advantage.js` (the same place as the AC5E bonuses and Potent Spellcasting) asks `damageDiceReasons()` for reasons and stores them on the first roll's options. The dialog draws a tag for each, and clicking one sets `off` on it, as for every other tag.
2. Thrown Weapon Fighting's reason has `part: "2"`, so `applyParts()` adds it like any bonus.
3. `dnd5e.postDamageRollConfiguration` fires after the dialog (or straight away on a quick roll) with the built rolls, before they are evaluated. dnd5e has already applied critical dice in the roll's constructor (`configureDamage()`), so a modifier added here covers the doubled dice too. `applyDice()` adds the modifier to each `Die` term, skipping a term that already has one of that kind (a Battle Medic `r1`), and calls `Roll#resetFormula()` so the card shows `2d6min3`.
4. The formula keeps the modifier, so Savage Attacker's `reroll()` keeps it as well.
5. `rollExtraDamage()` calls `inheritDice()` before it evaluates, so Divine Smite, Hunter's Mark, Brutal Strike and the other buttons on a Great Weapon Fighting hit get `min3` too, as the 2024 text covers every damage die of the attack.

### Which attacks count

- **Great Weapon Fighting:** the weapon's action type is `mwak` (dnd5e makes a thrown attack `rwak`) and the attack mode is `twoHanded`, which dnd5e only offers for Two-Handed and Versatile weapons. With no mode (damage rolled from the sheet), a Two-Handed weapon still counts and a Versatile one doesn't.
- **Thrown Weapon Fighting:** a weapon with the `thr` property whose action type is `rwak` for this mode: the Thrown mode of a dagger, or a dart, which only has that mode.
- **Elemental Adept:** a spell item with a damage roll of the chosen type (`options.type`, or one of `options.types` before the dialog). The dice change only on rolls of that type, so Ice Storm's bludgeoning dice stay as they are for a cold adept.
- **Healer:** a spell item with a `healing` roll. Temporary hit points don't count, since the feat says hit points you restore.

### Ignoring resistance

dnd5e works out damage when someone applies it, in `Actor5e#calculateDamage()`. It fires `dnd5e.preCalculateDamage(actor, damages, options)` first, and `options.ignore.resistance` can hold a Set of types whose resistance doesn't count (`#changeIsIgnored()`). The damage tray uses the same option when someone clicks a resistance icon to ignore it.

The tray passes the source message in `options.originatingMessage`, but RSR's apply buttons don't (`_getApplyDamageOptions()` in RSR's `chat.js` only sets `multiplier`). Both pass each damage's `properties`, read from the roll's `options.properties`. So `applyDice()` adds the property `crowleys-qol-ignoreResistance` to the roll, and the hook ignores resistance for the types of damages carrying it. dnd5e only shows a property on the card when `CONFIG.DND5E.itemProperties` has a label for it, so ours stays hidden.

The tray copies its saved options for each calculation with `{ ...options }`, but `options.ignore` is still the tray's own object. The hook puts a new object with a new Set on the copy instead of adding to the old Set, so the tray shows the resistance as ignored without its saved choices changing. Immunity is not touched.

### The chosen type

The feat stores nothing, so the type is saved as `flags.crowleys-qol.adeptType` on that copy of the feat. The feat can be taken more than once, and each copy keeps its own type.

- `createItem`: when the user who added the feat is this user, a dialog with Acid, Cold, Fire, Lightning and Thunder opens.
- A feat added before 0.9.15 has no type. The first spell damage roll notices, opens the same dialog for an owner, and goes without the feat that once. The pre-roll hook can't wait for a dialog.
- `renderItemSheet5e`: a "Damage type" dropdown at the end of the feat's Details tab. It has no `name`, so the sheet's own form submit ignores it, and its change listener sets or clears the flag.

### Limits

- Only top-level dice in a formula get the modifier. Dice inside brackets like `(2d6)` don't. dnd5e's damage parts don't use brackets.
- A two-type spell like Chromatic Orb shows the Elemental Adept tag when its list holds the type. The dice change only if that type is the one picked in the dialog.
- The owner tested all four in Foundry on 2026-11-15 and they worked.

## 7z. Strike dice and Potent Spellcasting (0.9.14)

### What was missing

| Feature | PHB item (`dnd-players-handbook`) | Missing |
|---|---|---|
| Divine Strike | `blessed-strikes-divine-strike`: damage activity, `@scale.cleric.divine-strike`, necrotic or radiant | Once per turn, the weapon hit check, and the dice being part of the hit (a Critical Hit doesn't double them) |
| Primal Strike | `elemental-fury-primal-strike`: damage activity, `@scale.druid.elemental-fury`, four types | The same |
| Dreadful Strikes | `dreadful-strikes`: damage activity, `@scale.fey.dreadful-strike` psychic | The same, plus once per turn for each target |
| Dread Ambusher | `dread-ambusher`: activity "Dreadful Strike" that consumes its own use, `@scale.gloom.dreadful-strike` psychic | Once per turn and the hit check |
| Potent Spellcasting | Cleric: a damage activity that rolls the Wisdom modifier as its own roll. Druid: no activity | The modifier inside the cantrip's own damage |

dnd5e 6, RSR and Midi QoL have no code for any of these (source check of 2026-11-10, section 8). The owner chose to build the strikes anyway, as for Hunter's Mark: the dice land in the hit's roll and once per turn is tracked.

### How the strikes work

`strike-dice.js` holds a `DEFINITIONS` table, one row per feature: setting, feature identifier, scale path, damage types, turn flag and a hit check. `make()` turns each row into a roll modifier.

- **Where it shows.** Under a damage message that isn't a known miss. Divine Strike, Dreadful Strikes and Dread Ambusher need a weapon (`weaponOf()`). Primal Strike also accepts any non-spell attack, so a Wild Shape form's attack counts. That is a guess about how the form's attacks are stored, so tell the owner if a test shows otherwise.
- **The dice.** `scaleDice()` reads `actor.getRollData().scale...` and returns its formula when it is plain dice like `1d8`. No scale value yet (below the level that grants the dice) hides the button. The roll formula is the scale path itself (`@scale.cleric.divine-strike`), which dnd5e resolves, so `rollExtraDamage()` does the rest. The new roll copies the weapon roll's critical state, so a Critical Hit doubles it.
- **Damage type.** Divine Strike and Primal Strike open a small dialog with one button per type. The last pick is saved as an actor flag and shown first, which follows the PHB note on Primal Strike.
- **Once per turn.** `usedThisTurn()` and `markUsedThisTurn()` with one flag each. Dreadful Strikes stores `{ turn, targets }` in its flag, so a second target in the same turn is allowed and the first is not. With no target it counts as one target called `none`.
- **Dread Ambusher's use.** The PHB activity consumes `activityUses`. When the activity has its own maximum the use comes off the activity (`uses.spent`), otherwise off the item, as dnd5e's own consumption does. The button hides at zero uses.
- Everything is spent after the roll is saved, so a failure never costs a use.

### How Potent Spellcasting works

`potentReasons(activity)` runs from `onPreDamage()` in `advantage.js`, on `dnd5e.preRollDamageV2`. It applies to a level 0 spell when `item.system.classIdentifier` (dnd5e's own resolution of the class that granted the spell, through subclass parentage) is `cleric` or `druid`, and the actor has that class's Potent Spellcasting item. It adds the part `@abilities.wis.mod` to the first damage roll, using the same `applyParts()` as the AC5E bonuses, so the roll dialog shows a "bonus" tag that turns it off for that roll and the card shows the tag afterwards. A Wisdom modifier of 0 adds nothing. A cantrip with no class source (added by hand, or from a species) gets no bonus.

The cleric's PHB damage activity for Potent Spellcasting rolls the same modifier as a separate roll. A player who uses it as well gets the bonus twice, so the setting hint tells them what ours does.

### Not tested in Foundry when built

All five. Check on plain dnd5e and on RSR, as GM and as player.

## 7y. Eldritch Smite and Repelling Blast (0.9.13)

### What was missing

| Feature | PHB item (`dnd-players-handbook`) | Missing |
|---|---|---|
| Eldritch Smite (`phbinvEldritchSm`, identifier `eldritch-smite`) | Damage activity "Smite": spends 1 pact slot, `(1 + @spells.pact.level)d8` force, as its own card | Prone on a Huge or smaller target, once per turn, and the damage isn't part of the hit, so a Critical Hit doesn't double it |
| Repelling Blast (`phbinvRepellingB`, identifier `repelling-blast`) | Enchant activity "Make Repelling" whose effect only adds ", Repelling" to the cantrip's name | The 10 ft push |

dnd5e 6 and RSR have no code for either (source check of 2026-11-10, section 8). Midi QoL has none. CPR's changelog lists an Eldritch Smite and a Repelling Blast from older versions; CPR needs Midi QoL, supports dnd5e only up to 5.9.9 in its v14 build, and is off in `dfv`.

### How the pact weapon and the cantrip are known

Both features pick an item with an enchant activity. Pact of the Blade's "Forge Pact Weapon" puts a "Pact Weapon" enchantment on the chosen Simple or Martial melee weapon, and "Make Repelling" puts one on the cantrip. dnd5e sets an applied enchantment's `origin` to the enchant activity's uuid (`EnchantmentData` tracks it with `dnd5e.registry.enchantments.track(origin, uuid)`), and `isAppliedEnchantment` is true while it sits on an item with `transfer` on.

`enchantedBy(item, identifier)` in `items.js` looks through the item's effects for an applied, enabled enchantment whose origin activity belongs to an item with that identifier. It resolves the uuid with `fromUuidSync()`, and falls back to the `Item.<id>` part of the uuid on the same actor.

A player may never use the enchant activity and track the bond by hand. So, the owner's call to make if it is wrong:

- Eldritch Smite: when no weapon of the warlock carries the Pact Weapon enchantment, any melee weapon hit counts (not Unarmed Strike).
- Repelling Blast: when no cantrip carries the enchantment, Eldritch Blast counts, as it did in the 2014 rules.

### Eldritch Smite

The roll modifier `eldritchSmite` goes under the hit's damage, right after Divine Smite. It shows when the damage is from a pact weapon, the attack isn't a known miss, the warlock has the feature and a pact slot (`system.spells.pact.value` above 0 with a level), and it isn't used this turn (`usedThisTurn(actor, "eldritchSmiteTurn")`, combat only). The badge shows the slots left.

The click asks nothing (the owner's choice after testing: a dialog for every smite was one click too many). It follows Divine Smite: `rollExtraDamage()` builds the `DamageRoll` with type force and the hit's critical state, `addRollToMessage()` saves it to the card, and only after that the slot is spent and the turn marked.

Prone is a GM job, since the target is usually the GM's creature, and it happens straight away when the target is Huge or smaller (`sizeAbove(actor, "huge")`). The query `eldritchSmiteProne` sends the message id and the target token. The GM side checks the user owns the speaker, the newest Eldritch Smite entry asked for Prone and has no result yet, the token is a saved target and Huge or smaller. A target that is already Prone gets `proneResult: "already"` and nothing to undo. Otherwise one update sets `proneResult: "prone"` on the smite's entry and adds a second entry for the Prone (`kind: "prone"`, dnd5e's Prone icon from `CONFIG.statusEffects`, `proneToken`, `smiteIndex`, `refundable`), then `toggleStatusEffect("prone", { active: true })` runs. Saving first means a second request finds nothing to do. The 2024 text gives no save.

The Prone entry draws as its own marker with the Prone icon next to the smite's "+damage" marker, and because it is `refundable` it is the player's button for "I didn't want it Prone" (the owner asked for the Prone icon after testing, since the smite icon didn't say what the undo would do). `eldritchSmiteUndo` checks the owner and that the entry is an unrefunded Prone one, takes the status off with `toggleStatusEffect("prone", { active: false })`, marks it `refunded` and sets the smite entry's `proneResult` to `"undone"`. The damage and the slot stay.

#### The weapon dice thrown again on RSR cards

The owner's test showed the greatsword's damage dice rolling again when the smite was clicked. The saved message was right (the 2d6 kept its results, one 2d8 was added), so the dice were only shown again. RSR answers Dice So Nice's `diceSoNiceMessagePreProcess` hook for its quick-roll children (`claimNativeThrow()` in RSR's `native-dice.js`) and throws `message.rolls` as one pool. Dice So Nice raises that hook on an update that adds rolls too, so RSR threw the weapon's roll along with ours. This hit every button that adds a roll (Divine Smite, Sneak Attack and the rest) on RSR cards.

`addRollToMessage()` now checks for an RSR workflow child (`flags.rsreforged.workflowVersion` 2 with a `parentId`). It saves the rolls with `flags.dice-so-nice.skip` set, which makes Dice So Nice stop before calling the hook, throws only the new roll with `showForRoll()` (synchronised, with the message's whisper and blind), then sets the flag back to false. A message that already had `skip` set is left to its owner. Since 1.0.1 the flag stays on and every module write sets it (section 7zn).

### Repelling Blast

The roll modifier `repellingBlast` goes under the attack roll, after the masteries, because the push is on a hit and needs no damage. It reuses the Push mastery's rules from `weapon-masteries.js`: `showFor(roll, "hit")` (hidden on a visible miss, shown on every attack when Attack Roll Visibility is "none") and `activeUse()`, so the icon comes back after an undo. Every Eldritch Blast beam is its own attack message, so each beam gets its own push.

The click needs a target, refuses one larger than Large, and asks 5 or 10 feet like Push. The GM query `repellingBlast` checks the speaker's owner, that the attack is still with the Repelling cantrip, that no push is active on it, that the token is a saved target, Large or smaller and on the caster's scene. It moves the token with `pushToken()` (the shared Push move with its wall check, 1 or 2 grid spaces) and then saves the used entry itself, with the starting position. The GM saves the entry because only the GM side knows where the token started and whether a wall stopped it. A blocked push saves a "blocked" entry with nothing to undo.

#### Diagonal pushes

The owner's first test pushed only 5 ft when asking for 10. `pushToken()` moved the token `spaces * grid.size` pixels along the straight line from the attacker, so a diagonal push of two squares travelled about 1.4 squares and snapped back to one. On a square grid a diagonal square counts as one space (dnd5e 2024 measuring), so the direction is now scaled by its longer axis before the move: two spaces is two squares in any direction. Gridless and hex scenes keep the straight-line distance. The fix is in the shared `pushToken()`, so the Push mastery and Brutal Strike's Forceful Blow had the same bug and get the same fix.

The entry is `refundable`, so the marker is the player's undo button. `repellingUndo` moves the token back with `action: "displace"` and marks the entry `refunded`, like Brutal Strike's undo.

### Limits

- Eldritch Smite's undo only takes the Prone off. Giving back a pact slot and damage is left to the table.
- Prone needs a GM connected. Without one the damage is added and a warning says to ask the GM.
- Repelling Blast needs the GM viewing the scene, since walls are read from the canvas.
- A Pact of the Blade warlock who bonded a weapon by hand and also has the enchantment on an old weapon gets the icon only on the enchanted one.
- 2024 rules only. The 2014 Repelling Blast works on Eldritch Blast only and pushes any size, and nothing marks a 2014 pact weapon.
- Untested in Foundry when built.

## 7x. Stunning Strike (0.9.12)

### What was missing

| Feature | PHB item (`dnd-players-handbook`) | Missing |
|---|---|---|
| Stunning Strike (`phbmnkStunningSt`, identifier `stunning-strike`) | One save activity (`Xto99a8Zt46VLwaR`): Constitution, Monk DC, spends 1 Monk's Focus use (`itemUses`), effects "Stunned" (status `stunned`, 1 round, turnStart) and "Slowed" (Speed multiplied by 0.5), both linked with `onSave: false` | Both effects land only on a failure. A success gets no half Speed and no Advantage on the next attack. Nothing offers it after a hit, and once per turn is manual |

dnd5e 6, RSR, Midi QoL and CPR have no code for it (source check of 2026-11-10, section 8). CPR and Midi QoL are off in `dfv` anyway.

### The icon

The roll modifier `stunningStrike` goes under the damage of a hit, next to the other on-hit buttons. `findSource()` shows it when:

- the damage was rolled with a Monk weapon. dnd5e 6 has no Monk weapon flag (no `monk` anywhere in `dnd5e.mjs`), so `isMonkWeapon()` follows the 2024 rule: Unarmed Strike, any Simple melee weapon (`simpleM`), or a Martial melee weapon with the Light property (`martialM` with `lgt`). A thrown dagger counts, since the rule asks for a Monk weapon, not a melee attack.
- the attack isn't a known miss (`knownMiss()`), as for the other damage buttons;
- the monk has the feature and a Focus Point left. The Focus item is found through the activity's own consumption target (`findLinkedItem()`), falling back to identifier `monks-focus`. The badge shows the points left;
- Stunning Strike isn't used this turn (`usedThisTurn(actor, "stunningStrikeTurn")`, combat only).

The click needs a target (the first saved on the damage roll, else the one targeted now). It saves the used entry first, then spends the Focus Point (`changeSpent()`), then marks the turn. The order follows the engine rule: write the card before spending.

### Who rolls the save

Setting `stunningStrikeAutoSaves`, off by default like the Cunning Strike one.

- Off: the PHB activity's card is posted with `consume: false` (the point is already spent), the damage roll's saved targets, and our flag `stunningFrom` (the damage message id). The creature rolls from the card's save button. dnd5e stores the card as that save's `system.origin` (`BasicRoll.buildPost` reads `[data-message-id]` from the click), so `getOriginatingMessage()` on the save leads back to the card. The active GM's `createChatMessage` hook (`onSaveMessage()`) checks the card carries our flag, the activity is Stunning Strike, the saver is one of the card's targets and hasn't been handled (card flag `stunningDone`), then compares the total with the roll's DC.
- On: the query `stunningStrikeSave` sends only the message id and the target token. The GM side checks the user owns the speaker, the newest Stunning Strike entry has no result and isn't being rolled, and the token is a saved target, reads the DC from the activity, and rolls `rollSavingThrow()` with no dialog. No GM connected: the card is posted instead.

### The result

`applyOutcome()` reads the activity's effects like dnd5e's tray (`applicableEffects`), picks Stunned by its status and Slowed as the other one, and copies one onto the target:

- Failure: Stunned only, as the rule says. The PHB links Slowed to a failure too, and a Stunned creature doesn't need it.
- Success: Slowed, with our flag `mark: "stunningStrike"`.

Both get `untilYourNextTurn(monk, "turnStart")`, `system.origin.activity`, `_stats.duplicateSource` (so a later Apply in the card's tray updates our copy instead of adding a second), the flag `stunning` and `showIcon` ALWAYS. A new Stunning Strike replaces an old copy of the same kind. Without a PHB effect a plain one is built (status `stunned`, or `movement.multiplier` times 0.5). The result goes into the used entry, so its tooltip says what happened.

### The mark

Row `stunningStrike` in `MARKS`: `on: "target"`, Advantage, `once`, `keep`, and the new `flagOnly`. The Stunned copy comes from the same activity, so matching by activity id would have turned it into an Advantage mark and deleted it on the next attack. `flagOnly` rows only match through our `mark` flag. `keep` means the next attack sets `markSpent` instead of deleting, so the half Speed stays until the monk's turn. It has its own `conditionRules` tick (`STUNNING_RULES`, flag `stunningRulesAdded`), like every mark row.

### Limits

- No undo. It would have to give back a Focus Point and take effects off a creature the player doesn't own.
- In card mode the GM can still click Apply in the tray. That updates our copy, and on a failure also adds the PHB's Slowed, which does no harm.
- A save rolled some other way than the card's button (from the sheet) isn't linked to the card, so nothing is applied.
- Untested in Foundry when built.

## 7w. Brutal Strike (0.9.11)

### What was missing

| Feature | PHB item (`dnd-players-handbook`) | Missing |
|---|---|---|
| Brutal Strike (`phbbrbBrutalStri`, identifier `brutal-strike`) | One damage activity, `@scale.barbarian.brutal-strike` (1d10, 2d10 at 17), and the "Hamstrung" effect (`bg9jWpPRIJ0Q2vPY`, Speed -15, 1 turn) | The damage is its own card. Forceful Blow, giving up the Advantage and "no Disadvantage" are manual |
| Improved Brutal Strike (`phbbrbImpBrutalS`, identifier `improved-brutal-strike`) | Two utility activities, "Staggering Blow" (`I30qGlPDcyKwz65H`) and "Sundering Blow" (`UmRlsf4QWW98I4FS`), each with an empty tracker effect | The Disadvantage on the next save and the +5 on the next attack |

dnd5e 6 and RSR have no code for it (roadmap check of 2026-11-10), and CPR and Midi QoL are off in `dfv`.

### Declaring it before the roll

The rule: on a Reckless turn, give up every Advantage on one Strength attack that has no Disadvantage, and on a hit add the dice and an effect. Giving up Advantage is a choice made before the roll, so it lives in the attack dialog like Reckless.

- `brutalReasons()` runs in `reasonsForAttack()` after `recklessReasons()`. A Strength attack (`strengthAttack()` from `reckless-attack.js`) by a barbarian with the item gets an off `who: "brutal"` tag when there is a Reckless reason (on, or the grey ask tag) or a Reckless effect, on the barbarian's own turn, and Brutal Strike isn't used this turn.
- The tag has `forgo: true`. `applyReasons()` then sets `options.advantage` false whatever else gives Advantage, so the dialog highlights Normal.
- `asksBrutal()` opens the dialog, like `asksReckless()`, on RSR quick rolls too, behind the same client setting `recklessAsk`. So while Reckless is on and Brutal Strike is unused, each Strength attack opens the dialog (the plan's choice).
- `linkBrutal()` runs in `toggleReason()`. Turning the tag on also turns the Reckless ask tag on, since you can declare Reckless and give up its Advantage on the same first attack. Clicking Reckless off turns Brutal Strike off.

The plan also counts a later attack where the Reckless tag was clicked off. `brutalForgone()` accepts either: the Brutal tag on, or a Reckless reason (not the ask one) clicked off. Either way the roll must be normal (`advantageMode` NORMAL) with no Disadvantage reason on and no Disadvantage from before our reasons (`base.disadvantage`). The plan only named the clicked-off Reckless tag. The Brutal tag was added so the first attack of the turn can use it, and so a forgotten Faerie Fire Advantage can't slip through.

### The damage icon

The roll modifier `brutalStrike` sits under the damage. `findSource()` needs the attack from `attackFor()` to pass `brutalForgone()`, no known miss (`isFailure`), and the turn flag unused. The click checks there is a target (the first saved on the damage roll, else the one targeted now), opens `pickBlows()` (Cunning Strike's dialog style; the Improved two only with that item; one choice, two different ones at Barbarian 17), rolls `brutalDice()` with `rollExtraDamage()` (the weapon's damage type, doubled on a crit like the hit), adds it to the message with the chosen keys in the used entry, marks the turn, then asks the GM.

### GM side

The query `brutalStrike` takes only the message id and the target token. It checks the user owns the speaker, finds the newest Brutal Strike entry not yet applied, checks the target is one saved on the roll, keeps only effects the barbarian has (at most their limit, no repeats), and marks the entry applied before acting.

- Forceful Blow: `pushToken(attacker, target, 3)`, Push's own move split out of `weapon-masteries.js`. Three spaces, fewer if a wall is in the way. No size limit in the rule. The GM must be viewing the scene, as for Push.
- Hamstring Blow: a copy of the PHB "Hamstrung" effect, or a `movement.bonus` -15 like Slow when the item has none.
- Staggering and Sundering Blow: a copy of the effect each Improved activity applies (read through `applicableEffects`, never by name), with the flag `mark` naming its row.

All three get `untilYourNextTurn(barbarian, "turnStart")`, `system.origin.item`, the flag `brutalFrom` (the damage message) and `showIcon` ALWAYS. A new blow of the same kind replaces the old one. The entry then stores `pushed` and `placed` and becomes refundable, and `brutalUndo` pushes the target back and deletes only effects with that message's `brutalFrom`. The damage stays, and so does the once-per-turn use.

### The marks

`markOf()` now checks first for our `mark` flag, then for rows with an `activity` id in the effect's source uuids (dnd5e's effect tray sets `system.origin.activity`), then the old identifier match, skipping activity rows. Both Improved effects come from one item, so the identifier alone can't tell them apart. Applying them from the sheet's own activities counts the same.

- `staggeringBlow`: `on: "self"`, Disadvantage, `once`, `savesOnly`. `addMarkReasons()` takes kind `"save"` now, called from the save branch of `onPreRoll()`. A new `dnd5e.rollSavingThrow` hook (`onRollSave()`) sends its effect to `useUpMarks()`. The "no Opportunity Attacks" part is in the picker text only.
- `sunderingBlow`: `on: "target"`, mode 0, `bonus: "5"`, `once`, `others`. The reason carries `part: "5"`, so `applyParts()` adds it to the roll, the tag is a bonus tag, and `onRollAttack()` uses it up. `others` skips it when the attacker is the barbarian (`usedBy()`).

### Limits

- The RSR quick roll path opens the dialog the same way Reckless does, untested in Foundry when built.
- Undo puts back the effects only.
- Forceful Blow's free move toward the target is left to the player.
- 2014 Brutal Critical is a different feature and isn't touched.

## 7v. Reckless Attack, Steady Aim and Studied Attacks (0.9.10)

### What was missing

| Feature | PHB item (dnd5e 6.0.6, `dnd-players-handbook`) | Missing |
|---|---|---|
| Reckless Attack (`phbbrbRecklessAt`, identifier `reckless-attack`) | No activity. One effect, "Reckless", `transfer: false`, no changes, 1 round ending at `turnStart`. The 2014 item in `dnd5e.classfeatures` has the same identifier and no effect at all | Nothing places the effect, and an empty effect gives no Advantage to anyone |
| Steady Aim (`phbrgeSteadyAim0`, identifier `steady-aim`) | One utility activity, bonus action, no effects | The activity only posts a card. No Advantage, no Speed 0 |
| Studied Attacks (`phbftrStudiedAtt`, identifier `studied-attacks`) | No activity, no effect | Description only |

RSR, Midi QoL and Chris's Premades are off in `dfv`, and the roadmap check of 2026-11-10 found none of the three automated for dnd5e 6.

### Reckless Attack

New `modifiers/reckless-attack.js`. The owner's rule is that advantage is declared before the roll, and that the module asks on the first Strength attack of the turn by opening the attack dialog.

- `strengthAttack()` decides what counts. 2024: any attack roll using Strength. 2014: a melee weapon attack using Strength (`getActionType(mode) === "mwak"`). The ability is the roll's own (`config.ability`, or the activity's).
- `recklessReasons()` runs inside `reasonsForAttack()` in `advantage.js`, so a change of attack mode in the dialog works it out again. While a Reckless effect is on the barbarian (`recklessEffect()`, any effect whose source item is Reckless Attack, found through `markOf()`), a Strength attack gets a `who: "reckless"` Advantage reason. With no effect, and when `canDeclare()` allows it, the reason has `ask: true` and starts `off`, so it is a grey tag until clicked.
- `canDeclare()`: in a started combat with the barbarian in it, only on the barbarian's own turn and once per turn (actor flag `recklessTurn`, through `usedThisTurn()`). Outside combat, every Strength attack while Reckless is off.
- `asksReckless()` makes `onPreRoll()` set `dialog.configure = true`. A held skip-dialog key (dnd5e's `areKeysPressed()` for the three skip keys) wins. The client setting `recklessAsk` (on by default) turns the asking off for that player; the tag still shows when the dialog opens anyway.
- `onRecklessRoll()` runs from `onRollAttack()`. It records the turn as asked, and when the tag was on it places the effect with `placeReckless()`: a copy of the PHB item's effect (or a plain one for the 2014 item) with `system.origin.item` set to the Reckless item, `untilYourNextTurn(actor, "turnStart")` timing and `showIcon` ALWAYS.
- Attacks against the barbarian read the effect through a new `MARKS` row, `reckless`, `on: "target"`, Advantage. Turning the effect on by hand counts the same, as long as it comes from the Reckless item.

#### How the dialog opens on an RSR quick roll

RSR 6.0.5 quick rolls call `rollAttack(config, { configure: false }, ...)`, in both its older workflow (`activity.js`) and the native one (`native-workflow.js`). Its own `dnd5e.preRollAttackV2` hook also sets `dialog.configure = false` for its quick rolls. dnd5e's `BasicRoll.buildConfigure` calls the hooks in the order of `hookNames`, which for an attack is `attack`, `d20Test`, then the plain one, and only reads `dialog.configure` after all of them (`D20Roll.applyKeybindings` uses `??=`, so a value we set stays). Our `dnd5e.preRollD20TestV2` runs after RSR's attack hook, so setting it to `true` there opens the dialog and RSR waits for the roll. Closing the dialog returns no rolls, which RSR already treats as a cancelled attack. This is read from the source and has to be tried on both RSR workflows.

#### After the roll

With `lateAdvantage` on, `recklessLate` (a roll modifier, registered after Heroic Inspiration) shows under the barbarian's own attack when the roll carries the `ask` reason left off and Reckless isn't on yet. It calls `rollModeIntoD20()` with Advantage (a second d20, keep the higher; with Disadvantage already on the two cancel and the first d20 stands), saves a used entry and places the effect. The roll is the roller's own, so no GM query is needed.

### Steady Aim

New `modifiers/aimed-attacks.js`. `dnd5e.postUseActivity` on an item with identifier `steady-aim` places one effect on the rogue:

- a change `system.attributes.movement.multiplier` override `0`. dnd5e's `prepareMovement()` multiplies every speed by it, so all speeds read 0,
- `system.origin.activity` set to the activity, so the `MARKS` row `steadyAim` (`on: "self"`, Advantage, `once`, `keep`) finds it,
- `duration: { value: 0, units: "turns", expiry: "turnEnd" }` with `start.combatant` the rogue. Foundry v14 ends an effect when its remaining duration is 0 or less and its expiry event fires for that combatant, so it ends at the end of the rogue's turn. Outside combat any world time change ends it.

The next attack uses the mark up. A `keep` row isn't deleted: `spendMark()` sets the flag `markSpent`, and `marksOn()` skips spent effects, so the Advantage is gone and Speed 0 stays until the turn ends. The rule that the rogue must not have moved this turn is left to the player.

### Studied Attacks

`onStudiedRoll()` runs from `onRollAttack()` after the used marks are removed. When the attacker owns an item with identifier `studied-attacks`, exactly one creature is targeted, and the roll missed a known AC (`roll.options.target`, dnd5e's own test: not a crit, and below the AC or a natural 1), it places an effect on the fighter with flags `target` (token uuid) and `targetActor`, like Vex. Timing is `untilYourNextTurn(actor, "turnEnd")`, the same two-turn count Vex uses for "before the end of your next turn". A new miss against the same creature replaces the old mark.

The `MARKS` row `studiedAttacks` has `vsTarget`: `addMarkReasons()` only adds it when `aimedAt()` matches the attack's one target, and the reason carries the target's name (`studied: true`, tooltip `Why.MarkStudied`). It is `once`, so the next attack against that creature removes it.

#### When players can't see hit or miss

dnd5e saves the target's AC on every attack (`TargetsField.getDescriptors()` reads it from the token's actor), even when its Attack Roll Visibility setting is "none". So the player's browser can tell a miss, and an effect that only appears after a miss would tell the player too. The owner chose the way Shield and Cutting Words already work: nothing gives the result away.

`resultsHidden()` is true for a non-GM user while `attackRollVisibility` is "none" and the world setting `studiedAutomatic` (off by default) is off. Then `onStudiedRoll()` places nothing. Instead the roll modifier `studiedAttacks` (registered after `recklessLate`, `oncePerRoll`) draws a button under every attack against one creature (`message.system.targets`), hit or miss, so the button doesn't give the result away. The player clicks it when the GM says the attack missed. `placeStudied()` then puts on the same mark a known miss gets, and a used entry turns the button into a marker. The next attack against that creature gets its Advantage in the normal way, before the roll, quick rolls included.

The owner chose this over two earlier tries. A grey tag in the next attack's dialog forced the dialog open on every repeat attack, and Ready Set Roll's quick rolls never showed it. A button under the next attack would have added the second d20 after the roll. The button on the attack itself follows the rule's own order: you miss, then the next attack has Advantage. A player who forgets to click before the next attack doesn't get it, as at a table. A GM's roll, or a table with `studiedAutomatic` on, keeps the automatic mark on a miss.

### Settings

Three new `conditionRules` choices (`AIMED_RULES` in `marks.js`), ticked once in older worlds by `migrateSettings()` (flag `aimedRulesAdded`). The client setting `recklessAsk`. The world setting `studiedAutomatic`. The `lateAdvantage` hint now mentions Reckless.

### Limits

- Reckless placed outside combat lasts until world time moves, since there is no next turn to end it.
- The Reckless tag only asks on an attack that uses Strength. A Finesse weapon rolled with Dexterity gets no tag.
- Steady Aim's "haven't moved this turn" and Studied Attacks against several targets at once are left to the table.

## 7u. Firearm reload (0.9.9)

### The rule

Steinhardt's Guide to the Eldritch Hunt calls it Barrel X. X is how many shots fit before the gun must be reloaded. Each gun is Fast reload (an attack, an action or a bonus action) or Slow reload (an attack or an action), and needs a free hand. Artillery reloads with an action. The 2024 Dungeon Master's Guide has the same idea under the name Reload: a number of shots, then an action or a bonus action to reload.

### What already exists

| Where | What it does |
|---|---|
| dnd5e 6.0.6 | `CONFIG.DND5E.itemProperties` has `fir` (Firearm) and `rel` (Reload). No code reads either. `AttackActivity#rollAttack` takes one off the chosen ammunition item's quantity after every attack. It does not count shots per reload. |
| DMG 2024 module (`dnd-dungeon-masters-guide`, pack `equipment`) | Shotgun, Revolver, Hunting Rifle, Semiautomatic Pistol and Automatic Rifle have item uses equal to their Reload number. The attack activity costs 1 use. Two utility activities, "Reload (Action)" and "Reload (Bonus Action)", cost a negative number of uses, which gives them back. dnd5e refuses an activity whose cost can't be paid, so an empty gun can't fire. |
| Steinhardt's module (`sgeh-monkeydm` 8.0.0) | Its own weapon property `brl` and flags `barrelCount`, `emptyBarrels`, `reload`, `loadedAmmo`. Bullets are spent when reloading (loaded into the barrels) and not when firing. Adds "x/y Shots" and a "Reload Barrel" button to the item card, but only when the barrels were already empty when that card was made. Turned off in the owner's `dfv` world. |
| RSR, Midi QoL, Chris's Premades, Gambit's Premades | No reload code. |

In `dfv`, Vander Wickham's Shotgun is the DMG version. Alucard's Shotgun came from DDB and has no uses, so there is nothing to count on it.

So the counting is already done by item data. What's missing is a reload control under the attack that emptied the gun.

### What we add

An icon with a bullets image (core `icons/weapons/ammunition/ammunition-bullets-round.webp`) in our row under the attack roll. The badge on it is the number of shots still loaded. It shows when:

- the setting `firearmReloadEnabled` is on,
- the message is an attack whose item is a weapon on the roller's actor,
- `shotsOf()` finds shots and fewer are loaded than the weapon holds,
- the message is the newest attack made with that weapon (`latestAttackWith()` looks at the last 50 messages).

The last check keeps the icon off older cards. Without it every card that weapon ever fired from would show one.

Some firearms fire without an attack roll. Steinhardt's Spread Fire (the Blunderbuss) is a save activity that sprays a cone, so there is no attack message to put the icon under. The owner's first test hit this: the card showed "2/2 Shots" and a Dexterity save, and no icon. A second modifier, `firearmReloadCard` (`rollType: "usage"`), puts the same icon at the bottom of the weapon's own card when the activity used isn't an attack (`message.system.activity.type`). Both share `reloadSource()`, and "newest card" counts both kinds (`latestShotWith()` and `isShotCard()`): an attack message, or a usage card whose activity isn't an attack. An attack's own usage card is skipped, since its icon belongs under the attack roll.

`shotsOf()` has two sources. A weapon with `rel` or `fir` and item uses reads `uses.value` and `uses.max`. While `sgeh-monkeydm` is active, a weapon with `brl` or `art` reads `barrelCount` and `emptyBarrels` instead, using that module's own defaults of 1 when a flag is missing. Steinhardt's flags are ignored while its module is off, since nothing updates them then (and `getFlag` throws for an inactive module's scope).

### The click

The owner chose to run the weapon's own Reload activity, and to keep the reload free for item-use guns, since dnd5e already takes a bullet for each shot.

- `reloadActivities()` finds activities with an `itemUses` cost on the weapon itself and a negative value. That matches the DMG's two Reload activities without depending on their names.
- A plain click runs the one with activation `action`, a Shift-click the one with `bonus`. With only one, either click runs it. The call is `activity.use({}, { configure: false })`, which skips dnd5e's dialog and posts the activity's card. The click event is not passed, for the same reason as in `rollFromCard()`.
- A weapon with no Reload activity gets `system.uses.spent` set to 0 and a short chat line that copies the attack's whisper and blind settings.
- A Steinhardt barrel weapon calls that module's own card action, `UsageMessageData.metadata.actions.sgehReload`, with the attack's usage card data as `this` (or `{ activity }` when there is no usage card). It opens Steinhardt's ammunition dialog, spends bullets and posts its own chat line. This uses another module's internal action. If a later version renames it, the click warns and changes nothing.

Setting `reloadWithoutAmmo` (off by default, the owner's request after the first test) makes reloading Steinhardt guns through our icon free. The owner's rule: firing stays as it is and an empty gun still has to be reloaded, but reloading doesn't need bullets in the inventory. Steinhardt's reload can't do that, since its dialog only lists ammunition items and does nothing when there are none. With the setting on, the click sets Steinhardt's `emptyBarrels` flag to 0 with `item.setFlag("sgeh-monkeydm", ...)` (allowed because that module is active whenever we read its flags) and posts our own chat line. `loadedAmmo` is left alone, so a gun loaded earlier keeps firing that ammunition's properties. Steinhardt's own "Reload Barrel" card button still asks for bullets: the owner chose not to replace another module's action. DMG guns are unaffected, since their reload was already free.

Partial reloads work. A Shotgun with 1 of 2 shots spent and a Reload cost of -2 would land on -1 spent, and Foundry's `NumberField` clamps it to its `min` of 0 when the item is updated.

Afterwards the module compares the shots before and after. Only when more are loaded does it save a used entry (`text` like "2/2") on the attack message, which turns the icon into the usual faded marker. A closed dialog or a refused activity leaves the icon in place.

### Keeping the icon on the right card

Shots change after a card is drawn. Steinhardt's module marks a barrel empty in `dnd5e.postRollAttack`, after the attack message exists. A reload from the sheet changes the uses too, and a new attack makes the previous card no longer the newest. `initFirearmReload()` listens to `updateItem` (a change to `system.uses.spent` or Steinhardt's `emptyBarrels`) and `createChatMessage` (an attack), and after 150 ms redraws:

- every card on screen that shows a reload icon for that weapon,
- the weapon's newest card. For an attack that's the usage card the attack sits on as a summary row (`getOriginatingMessage()`), or the attack itself. A usage card is its own origin.

Redrawing is `ui.chat.updateMessage()`, the same call dnd5e uses to refresh an item card. It only redraws cards already in the chat log. For a message that isn't drawn, Foundry's `#updateMessage` would post it at the end of the log as if it had just become visible.

### Limits

- A firearm without item uses (like DDB's Shotgun) gets no icon. dnd5e doesn't store the Reload number anywhere except the description.
- Steinhardt's Twinned Barrel, Fan Fire and jams are left to its module.
- Who may reload, a free hand and the action economy are left to the table, as with every other button.

## 7t. Protection, Warding Flare and Shadowy Dodge (0.9.9)

### What was missing

All three give someone else's attack Disadvantage. In the 2024 PHB:

| Feature | PHB item | What it does today |
|---|---|---|
| Protection (fighting style, `phbfstProtection`) | "Protect", a reaction utility activity that targets one creature and applies the "Protected" effect | The effect has no changes. Its Foundry note says the Disadvantage is not automated |
| Warding Flare (Light cleric, `phbclcWardingFla`) | "Flare", a reaction that spends a use and places a 30 ft emanation | The use is spent. The note says the Disadvantage is not automated |
| Shadowy Dodge (Gloom Stalker 15, `phbrgrShadowyDod`) | A reaction that targets a space within 30 ft | A card only. No effect, no use limit |

dnd5e 6.0.6 and RSR have no code for any of them. Midi QoL and CPR are off in the owner's world.

### When they happen

The owner's rule is that Advantage and Disadvantage are declared before the roll, and the module never pops up a dialog because a creature was attacked. So the player uses the feature's own activity first, and the module turns that into a mark the attack reads. That reuses the 0.9.8 marks (section 7s) instead of a new system.

### Placing the mark

`dnd5e.postUseActivity` runs on the browser of the user who used the activity. `onUseActivity()` in `declared-reactions.js` checks the item's identifier and the tick in Condition Rules, then picks who gets the mark:

- Protection: the user's one target, the ally.
- Warding Flare: the user's one target, the attacker.
- Shadowy Dodge: the user's own creature.

The checks run earlier, in `checkUse()` on `dnd5e.preUseActivity`, which fires before the use dialog and before dnd5e spends anything. Returning false there cancels the use. It refuses with a warning when there isn't exactly one target (or the target is the reactor), when the protector holds no shield, and when the reactor's nearest token is farther from the target than the feature allows: 5 feet for Protection, 30 feet for Warding Flare. Both rules describe the reaction as taken against a creature that is already that close, and the owner asked for the range to count after testing. Until then the mark was placed with only a warning, and Flare's use was already spent when the warning came.

Flare's PHB activity also places a 30 ft emanation template, to show who is close enough. The mark goes on the target instead, so the template is only in the way. dnd5e's `_prepareUsageConfig()` sets `create.measuredTemplate` before the `dnd5e.preUseActivity` hook fires, so a hook on it sets that to false while the Warding Flare rule is ticked. The use dialog reads the same value, so its "place template" box starts unticked and the player can still tick it. The mark is an effect that ends at the start of the reactor's next turn (`untilYourNextTurn(reactor, "turnStart")`, the timing Slow and Shield use). Protection copies the PHB "Protected" effect from the activity (`getEffect()`) and sets `_stats.duplicateSource`, like the effects tray, so a later Apply click updates it instead of adding a second one. The other two get a plain effect named after the feature. Every mark has `system.origin.activity` set, which is how `markOf()` finds its row, and flags `declared` and `by` (the reactor's uuid). A new use replaces the reactor's older mark of the same kind.

A player can't change an effect on a creature they don't own, which is usual for Protection (an ally another player owns) and Warding Flare (the GM's monster). Then the GM query `declaredMark` places it. The GM side checks the use card: an activity card, posted in the last ten minutes, for an item with that identifier on an actor the sender owns, and not already used (flag `declaredMark`, set before the effect is created). So one use places one mark, and a player can't place one without spending what the activity costs.

### Reading the mark

Three rows in `MARKS`:

- `protection`, on the target: Disadvantage while the protector holds a shield and has a token within 5 feet of the target (`guardHolds()`). The protector is the actor of the item the effect came from. "Holds a shield" is dnd5e's own `ac.equippedShield`, found while it works out AC, with a fallback of an equipped shield item. In 2024 the mark lasts until the protector's next turn. In 2014 only the triggering attack has Disadvantage, so the row has `onceLegacy` and the attack uses it up.
- `wardingFlare`, on the bearer's own attack rolls (never its checks): used up by that attack.
- `shadowyDodge`, on the target: used up by the next attack against it.

`usedUpBy(mark)` decides whether a mark is used up and replaces the plain `once` checks, in both `useUpMarks()` and the GM's `markUsed`. Self marks now carry an `effect` to use up too (before 0.9.9 only target marks did). The tooltip names the protector ("Vander protects Ally with Protection, holding a shield within 5 feet") or the reactor ("Cleric used Warding Flare on you").

### The GM's grey tag

When the GM opens an attack dialog, `declaredOffers()` looks for a creature that could react: it has the feature (by identifier), a use left, isn't Incapacitated, its token is hostile to the attacker's (`isHostile()`), and:

- Protection: within 5 feet of the one target, holding a shield, not the attacker or the target, and the target isn't already protected.
- Warding Flare: within 30 feet of the attacker, and the attacker carries no Flare mark yet.
- Shadowy Dodge: it is the one target, with no Dodge mark yet.

Each is a `who: "offer"` reason with `off: true`, so it starts grey and changes nothing. Clicking it turns it on like any other tag: `applyReasons()` counts it, and the dialog picks Disadvantage. When the attack is rolled, `spendOffers()` (from `onRollAttack()`, GM only) spends a Warding Flare use with `changeSpent()`, and in 2024 places Protection on the target, so later attacks against it until the protector's next turn get Disadvantage too. Shadowy Dodge costs nothing. A tag the GM left off is dropped from the card.

`onPostBuildAttack()` works the reasons out again when the attack mode changes. It used to carry over only reasons clicked off; it now carries over the clicked state either way, so a tag the GM turned on stays on. `sameReason()` compares `by` too, so two protectors stay apart.

Players never get these tags. Ready Set Roll's quick rolls skip the dialog, so the tags stay off there.

### After the roll

The world setting `lateAdvantage` ("Allow Advantage and Disadvantage After the Roll", off by default) registers one reaction, `lateDeclared`, for all three features. Its button shows under an attack roll for the owner of a creature that could react, with the same checks as the tags (Protection near any target, Warding Flare within 30 feet of the attacker, Shadowy Dodge on a target). It hides on an attack the user can see already missed every target, on a roll that already has Disadvantage, and after one use on that roll. The GM gets it for creatures no player owns, as with every reaction.

The click goes through the reaction query. The GM side checks again, then calls `rollModeIntoD20(message, rollIndex, -1, ...)` in `rolls.js`, then spends Warding Flare's use, and in 2024 places Protection on the protected target. No activity card is posted in this case.

`rollModeIntoD20()` is the shared helper for later releases that add Advantage or Disadvantage after the roll (Reckless Attack, Steady Aim):

- On a normal roll it rolls one more d20, with the old die's modifiers except the keep ones (Halfling Lucky's `r1=1` stays), adds its results to the d20 term, marks the losing die `active: false, discarded: true`, and adds dnd5e 6's own `dis` (or `adv`) modifier, so the formula reads `1d20dis` like a roll made with Disadvantage.
- On a roll that had the opposite mode, the two cancel. The owner's rule: the first d20 rolled stands, and every other die is discarded.
- On a roll that already had this mode it does nothing.

`options.advantageMode` is set to the new mode, so dnd5e's `hasDisadvantage` and a later reroll (`rerollD20()`) agree with it. Like `rerollD20()`, it sets the finished roll's `_total` and `_evaluated` by hand, since Foundry has no public way to change a term of a finished roll. The new term is made with the die's own class (`D20Die.fromData()`), so dnd5e's critical checks keep working.

### Limits

- Out of combat, the mark has no turn to end on and stays until removed or used up. Protection can be deleted from the token's effects.
- Whether the reactor can see the attacker, and whether they still have their reaction this round, is left to the players. dnd5e tracks no reaction use.
- The tag and the late button need tokens on the same scene. Protection's 5 feet is measured from the protector's nearest token.
- Shadowy Dodge's teleport stays manual.
- Seeing the creature is left to the player. Range and the shield are checked when the activity is used, and Protection's shield and 5 feet again when the attack is rolled.

### Settings migration

Three new Condition Rules choices (`DECLARED_RULES`). `MARK_RULES` leaves them out, since worlds that already ran the 0.9.8 migration would never tick them. `migrateSettings()` ticks them once under the flag `declaredRulesAdded`.

## 7s. Marks that spells leave (0.9.8)

### What was missing

The PHB 2024 items for six spells put an effect on a creature, but each effect has no changes. It shows on the sheet and the token and does nothing. The Advantage or Disadvantage the spell describes was left to the players.

| Spell | Effect the PHB places | What we add |
|---|---|---|
| Faerie Fire | "Outlined" on each creature that fails the save | Advantage on attacks against it. Its Invisible stops helping it, and an outlined attacker gets no Advantage from its own Invisible |
| Guiding Bolt | "Guiding Bolt" (status `marked`) on the target that was hit | Advantage on the next attack against it by anyone, then the effect is removed |
| Shining Smite | "Shining" on the target | Advantage on attacks against it. The effect already makes the target immune to Invisible, which our `has()` respects |
| Blur | "Blurred" on the caster's own spell item, transferred and disabled | Disadvantage on attacks against the caster while the player has the effect turned on |
| Protection from Evil and Good | "Protected" on the warded creature | Disadvantage on attacks against it by an aberration, celestial, elemental, fey, fiend or undead |
| Heat Metal | "Heated Metal" on the creature that failed the save | Disadvantage on that creature's attacks and ability checks |

### Outlined shows an Invisible token

Dropping the Invisible reasons from rolls does not make the token visible. Foundry's vision reads `actor.statuses`, and dnd5e's `prepareResistImmune()` removes any condition listed in `system.traits.ci.value` from that set. Shining Smite's PHB effect already adds `invisible` there. The PHB Faerie Fire effect has no changes, so `onPreCreateEffect()` (on `preCreateActiveEffect`, registered in `initMarks()`) matches the new effect with `markOf()` and adds `{ key: "system.traits.ci.value", type: "add", value: "invisible" }` through `effect.updateSource()`, once. Effects made before 0.9.8 keep the roll rule only. The hook runs on whichever client creates the effect, which is the one that already has permission to.

### How an effect is matched to its spell

Three different features call their effect "Protected", so names are never used. `markOf()` finds the item the effect came from and compares its `system.identifier` with the table:

- An effect still on its item (Blur's transfer effect) has the item as its `parent`.
- An effect dnd5e applied from a chat card carries `system.origin.activity` (the activity's uuid on the caster's item) and `_stats.duplicateSource` (the source effect's uuid). dnd5e 6 sets both in `_prepareEffectData()` of the effects tray. The part of the uuid before `.Activity.` or `.ActiveEffect.` is the item, which `fromUuidSync()` returns.
- When the item can't be found (the caster was deleted, or the effect was dropped straight from the compendium), the PHB item id in any of those uuids (`phbsplFaerieFire` and so on) still matches.

Each row has its own tick in Condition Rules. Only effects that are active count, read from `actor.appliedEffects`.

### Where the reasons come from

- `addMarkReasons(reasons, actor, target, kind, ruleOn)` runs last in `attackReasons()` (kind `attack`) and in `checkReasons()` (kind `check`). It reads the roller's marks (Heat Metal on attacks and checks) and, for an attack with one target, the target's marks.
- Each reason is `{ key, mode, who: "mark", spell, target? }`. `spell` is the item's name for the tag ("Goblin: Faerie Fire", or "Heat Metal" on the roller's own roll).
- Protection from Evil and Good compares the attacker's `system.details.type.value` with its list. The reason keeps the type for the tooltip.
- Faerie Fire removes the target's Invisible Disadvantage reason and the attacker's Invisible Advantage reason when the one who is Invisible is outlined. When the attacker is the outlined one, a grey tag with mode 0 says why its Advantage is gone.
- `sameReason()` already compares `key`, `who`, `target` and `mode`, so a tag clicked off in the dialog stays off when a change of attack mode rebuilds the reasons.

### Guiding Bolt is used up

The reason keeps the effect's uuid in `effect`, like Sap and Vex. `onRollAttack()` (on `dnd5e.rollAttackV2`) sends mark effects to `useUpMarks()`. The effect sits on the target, which a player rarely owns, so the delete goes to the GM through the query `markUsed`. The GM side only deletes effects whose row is marked `once`, so the query can't be used to remove anything else. A tag clicked off in the dialog leaves the effect in place.

### Blur is placed on cast

The PHB Blur item has one utility activity with no effects, and its "Blurred" effect is a disabled transfer effect on the spell item with no changes. Casting it did nothing to the caster. `onPostUseActivity()` (on `dnd5e.postUseActivity`, registered in `initMarks()`) runs on the casting client when the item's identifier is `blur` and the Blur tick is on. It copies the item's effect onto the caster, enabled and not a transfer, with `_stats.duplicateSource` set to the item effect's uuid and `system.origin.activity` set, the same pattern as Shield's `applySpellEffects()`. That makes `markOf()` match the copy through the item part of the uuid. The copy keeps the item effect's 60 second duration but not its `turnStart` expiry: dnd5e's `_preCreate()` sets a special expiry's duration value to null, so the copy was inactive the moment it was created (found in testing). The item's own effect is never touched. A Blur item on an actor can have no effects at all (the owner's had none, found in testing); then the copy is built from the item's name and image, with the item's uuid as `duplicateSource`, which `markOf()` still resolves to the item.

dnd5e makes the concentration effect before the hook fires and puts it in `results.effects`. The copy gets `flags.dnd5e.dependentOn` set to that effect's uuid. dnd5e tracks documents with that flag in `dnd5e.registry.dependents` (`prepareData()`) and deletes them when the concentration effect ends, so ending concentration removes the Blurred icon. Because that didn't work in testing, the copy also saves the concentration uuid in `flags.crowleys-qol.concentration`, and `onDeleteEffect()` (on `deleteActiveEffect`, only on the client that deleted the effect) removes every copy carrying that uuid. It waits a second and deletes only copies still on the actor, because dnd5e deletes the dependents at the same moment and a second delete of a gone effect raises "ActiveEffect does not exist" (found in testing). Every cast deletes older copies first and adds a new one, since an old copy can be expired or left behind (an earlier version of this check skipped the cast when any enabled copy existed, so a stale copy blocked the new one). The token shows the icon because the copy is an enabled effect on the actor.

### Heat Metal's save button

The PHB Heat Metal item has three activities. "Cast and Heat" (2d8 fire, spends the slot) and "Reheat" (Bonus Action, no slot) only roll damage. The third, "On Damage Save" (id `dnd5eactivity000`), is a Constitution save with no activation type and no slot, and it alone carries the "Heated Metal" effect (`onSave: false`, one round, expires at `turnStart`). Players cast or reheat and never use the save, so the effect never reached the creature and `marks.js` had nothing to read (found in testing).

`modifiers/heat-metal.js` adds a button under the damage of either damage activity on an item whose identifier is `heat-metal`. It is 2024 only, like the item. It uses the Heat Metal tick of Condition Rules rather than a switch of its own, since without the effect the Disadvantage rule has nothing to read. `findSource()` also requires a save activity that has at least one effect, found by `saveActivity()`.

Card route, the default. The button calls `activity.use()` on the save activity with `consume: false`, `create: { measuredTemplate: false }` and `concentration: { begin: false }`, and no dialog. The last one matters. dnd5e's `_prepareUsageConfig()` starts concentration for an activity whose duration requires it, and starting it again would replace the live concentration effect and delete everything that depends on it. The card's targets would normally be the user's current targets (`TargetsField.getDescriptors()`), so the button passes the damage message's saved `system.targets` as the new card's targets, the way dnd5e's own roll buttons carry them from a card. The card then has its save button and effects tray as usual. The used marker is added only when `use()` returned results, so a refused use leaves the button on screen.

Automatic route, setting `heatMetalAutoSaves`. `masteryAutoSaves` and `cunningStrikeAutoSaves` are named for their own features, so Heat Metal has its own switch, off by default like Cunning Strike's. The button asks the GM's browser (`askGM("heatMetalSave", { messageId, activityUuid, targets })`). The handler refuses, by returning `false`, unless the sender owns the caster, the activity is a save on an item with identifier `heat-metal`, and the message is a damage roll from that same item. The targets come from the message's saved targets. The request's list is used only when the roll saved none, at most ten. The DC and ability are read from the activity, never from the request. Each target rolls `rollSavingThrow()` with no dialog. On a failure (or on a success for a profile with `onSave` set, which Heated Metal does not have) the effect is copied onto the target. A refusal makes the player's client post the card instead.

The copy follows the Shield pattern: enabled, `transfer: false`, `_stats.duplicateSource` set to the item effect's uuid, `system.origin.activity` and `origin` set to the activity, and `forApplication()` filling any roll data. Because the source effect sits on the caster's item, `markOf()` resolves it to the item and its `heat-metal` identifier, with the PHB item id in the uuids as backup. The timing is `untilYourNextTurn(caster, "turnStart")` from `weapon-masteries.js`. The PHB effect's own one round would count from the target's turn, but the spell says Disadvantage lasts until the start of the caster's next turn. A second failed save restarts a copy the target already has.

Two more pieces were added after the first test, both the owner's choice. The option `heatMetalOnDamage` (off by default) removes the click. `initHeatMetal()` listens to `createChatMessage`, and on the damage message's author's own client `onDamageCreated()` runs the same `start()` the button runs. It needs a Heat Metal damage activity on an item the user owns, the tick on, modern rules, at least one saved target (a roll with none keeps its button, since the save would have no one to be for) and no earlier used entry. Only the author acts, so two clients never both post the card.

The spell lets a creature that fails the save drop the object instead of taking Disadvantage. dnd5e can't know which, so after a failed automatic save `noteDrop()` whispers the target's owners and the GMs a line with an "It dropped the object" button. Heated Metal is already on by default, so the button is the shortcut for the unusual case. A capture listener on the page (`onDropClick()`) deletes the effect after checking the user owns it and `markOf()` says it is Heat Metal's, so the button can't remove anything else, then rewrites the note if the user may edit it. The note is posted inside a `try`, because `askGM()` reads a thrown error as a failure and the player's client would then post the card as well. The card route has no note, since the effects tray already leaves the choice to whoever clicks Apply.

Heated Metal also ends when the caster's concentration on Heat Metal ends, the owner's choice. The spell text lets the Disadvantage last until the start of the caster's next turn even if the spell ends first, so this is stricter than the rules. A `preCreateActiveEffect` hook (`onPreCreateEffect()`) gives every new Heated Metal, from our automatic save or from the card's effects tray, the flag `flags.crowleys-qol.heatMetalFrom` holding the uuid of the caster's concentration effect for that item (`concentrationOf()`, found through `actor.concentration.effects` and the `flags.dnd5e.item.id` dnd5e writes on that effect). A second failed save refreshes the flag on the copy it restarts. A `deleteActiveEffect` hook (`onDeleteEffect()`) on the active GM's client then deletes every effect carrying that uuid, searching world actors and the actors of tokens on every scene, since the copy sits on the target and may be an unlinked token's. It uses its own flag and not dnd5e's `flags.dnd5e.dependentOn` on purpose: dnd5e skips its own expiry for effects that have `dependentOn` (the Blur copy had trouble with it), and Heated Metal has to keep ending at the caster's next turn start. A Reheat reminder on the caster's turn went into the 0.10.0 turn prompts table in `docs/roadmap-plan.md`.

### Limits

- Seeing the target, blindsight and truesight aren't checked. Blur and the Invisible part of Faerie Fire depend on them, and the tag can be clicked off in the dialog.
- Blur's effect is placed by `onPostUseActivity()` (see Blur is placed on cast). If the Blur tick is off, nothing is placed and the player can still enable the item's effect by hand.
- Heat Metal's effect means the creature kept holding the object. Whether it dropped it is left to the table.
- Spells from other sources (DDB Importer, homebrew) count only when their identifier matches.

### Settings migration

`MARK_RULES` is a new entry in `ADDED_CHOICES` in `settings.js` with the hidden flag `markRulesAdded`, so a world that saved Condition Rules earlier gets the six ticks once.

## 7r. Sharpshooter and Pack Tactics (0.9.7)

### What was wrong or missing

- Since 0.7.0 the module draws a long range Disadvantage and, for ranged attacks, a nearby foe Disadvantage. Sharpshooter removes both for weapon attacks, so a Sharpshooter's card showed a wrong tag. Crossbow Expert and Spell Sniper were already skipped in `nearbyFoe()`.
- Pack Tactics is a monster feature whose description says Advantage when an ally is within 5 feet of the target. Nothing in dnd5e applies it.

### Sharpshooter

- Found by the item identifier `sharpshooter` on the attacker's actor, like `crossbow-expert` and `spell-sniper`. It only counts for weapon attacks (`activity.item.type === "weapon"`), so a spell attack still gets both Disadvantages.
- Long range: the 2014 and 2024 feats both say attacking at long range doesn't impose Disadvantage on ranged weapon attacks. In `distanceReasons()` the Disadvantage branch has an extra `!sharpshooterApplies()`. The "out of range" branch is untouched, since the feat doesn't extend the range.
- Nearby foe: only the 2024 feat names an enemy within 5 feet, so `nearbyFoe()` returns null for it when `rulesVersion()` is `modern`. In 2014 that rule belongs to Crossbow Expert.
- Cover isn't touched. The ruling was that dnd5e treats cover as a status on the target, and our module draws no cover tag.
- Tag: when the feat skips a reason, `distanceReasons()` draws a grey "ward" tag instead (`{ key: "sharpshooter", mode: 0, who: "feat", kind: "long" | "foe" }`). It changes no advantage and only appears when a long range or nearby foe Disadvantage would otherwise have been drawn. Without it a Sharpshooter saw nothing and couldn't tell whether the feat applied. `nearbyFoe()` now always returns the foe, and the caller decides between the Disadvantage and the tag. `kind` keeps the two tags apart in `sameReason()`.
- Setting: the `sharpshooter` choice in Condition Rules. Unticked, the feat does nothing and the Disadvantages show as before.

### Pack Tactics

- Found by the identifier `pack-tactics` on the attacker's actor. Runs inside the same-scene block of `distanceReasons()`, so it needs the attacker's token on the target's scene and exactly one target (the same single-target rule as the other target reasons).
- `packAlly()` walks the scene's tokens and returns the first one that isn't the attacker or the target, isn't hidden from players, has the attacker's disposition, has an actor that isn't Incapacitated or dead, and is within 5 feet of the target (`withinFeet()` from `distance.js`, measured from saved positions).
- The reason is `{ key: "packTactics", mode: 1, who: "pack", target, ally }`. `chipText()` shows "Pack Tactics" and the tooltip names the ally. `sameReason()` already compares `key`, `who`, `target` and `mode`, so a clicked-off tag survives the dialog's rebuilds.
- Disposition is the only definition of "ally". A neutral attacker counts neutral tokens as allies. Charmed allies and the like aren't checked.
- It applies to any attack roll, melee or ranged, as the feature says.

### Settings migration

`FEAT_RULES` (`sharpshooter`, `packTactics`) is a new entry in `ADDED_CHOICES` in `settings.js` with the hidden flag `featRulesAdded`. A world that saved Condition Rules earlier would otherwise show both unticked. The active GM's client ticks them once on `ready`, and a later untick sticks.

### Where to test

Foundry v14, dnd5e 6.0.x, the module's Condition Rules setting with both new rules ticked. See the test steps given with the release.

## 7q. Shield (0.9.6)

### What was missing

Shield (2024): "when you are hit by an attack roll", +5 AC until the start of your next turn, "including against the triggering attack". The 2014 text is the same for this purpose.

What dnd5e 6.0.6 does (checked 2026-11-10):

- The PHB spell (`Compendium.dnd-players-handbook.spells.Item.phbsplShield0000`, identifier `shield`) has a reaction activation and one utility activity. Using it spends the slot and posts a card whose effects tray offers "Imperceptible Barrier": `system.attributes.ac.bonus` add 5, 1 round, ending at the start of the caster's turn. The effect is stored disabled on the item; the tray's Apply creates an enabled copy (`disabled: false` in `EffectApplicationElement#_prepareEffectData`).
- Nothing goes back to the attack. dnd5e saved each target's AC on the attack message when it was rolled (`TargetsField.getDescriptors()`: `{ actor, ac, img, name, token }` in `message.system.targets`), and draws hit or miss from that saved number every time it draws the card. A Shield cast afterwards changes the actor's AC, not the saved one.
- dnd5e tracks no reaction use and prompts nobody. RSR 6.0.5 adds nothing here.

### How dnd5e draws hit or miss

`AttackMessageData#evaluatedTargets` in `dnd5e.mjs` compares the first roll on the message with each saved target: a miss when `ac` is null (total cover), or when the roll isn't a critical hit and its total is below `ac` or it is a natural 1. `_prepareTargetsContext()` shows the result to players unless the Attack Roll Visibility setting is "none" (its default), and the AC only when it is "all". The attack card's target pills come from that.

Two more places hold the AC:

- With exactly one target, `rollAttack()` also copies its AC into the roll as `options.target`. That colours the total green or red, and our own buttons read it (`rollTarget()`), as does RSR's tick or cross on its attack section.
- The activity card shows a summary of the attack message. dnd5e's `ChatMessage5e#_onUpdate` redraws that card (`#refreshOrigin()`) whenever the attack message's `system` changes.

RSR draws its own attack section on the activity card from the attack message's rolls, and redraws it from an `updateChatMessage` hook only when `rolls`, `flags`, `whisper` or `blind` changed. A change to `system` alone would leave RSR's section as it was until something else redrew the card.

So `changeTargetAC()` in `reactions.js` changes all three in one `message.update()`: `system.targets` (the whole array, since an ArrayField is replaced as a whole), the roll's `options.target` when there is one target and it still equals the old AC, and the used entry (a flag, which RSR's hook notices). Only the active GM's browser can update another user's attack message, which is why this runs on the GM side.

### How it works

`modifiers/shield.js`, registered with `registerReaction()`. Shield is the first reaction by the creature being attacked, so it needed a way to find reactors other than distance.

1. **Who gets the button.** `reactorsAmongTargets(message, user, has)` in `reactions.js` walks `message.system.targets`, finds each descriptor's actor (`targetActor()`: the token's actor first, since an unlinked token has its own, else the saved actor uuid) and keeps the actors this user may react with, by the same rule as `reactorsNear()`: a player gets actors they own, a GM gets actors no player owns. Shield passes `allForGM: true`, which offers the GM every targeted creature, player characters too. The owner chose that after testing as GM and finding no button on a player's paladin: the GM rolls the monster's attack and can cast Shield for a player who isn't at the keyboard. The GM side already accepts a GM for any actor (`mayReactWith()`), and the GM owns every actor, so dnd5e lets the GM's browser cast the spell. If both click, the second request is refused (Shield already on that attack), and a player whose card has already redrawn no longer has the button. Creatures that are Incapacitated or dead are left out (`cannotReact()`). A linked actor with two targeted tokens is one entry with both positions.
2. **When.** `appliesTo()`: an attack message with saved targets. `findSources()` then checks the creature can cast it now (`readyToShield()`): a Shield spell by identifier (so a DDB import works too, and copies dnd5e caches for another item's Cast activity are skipped), an activity to cast it with (the reaction one, else the first), prepared if it is a character's spell that needs preparing, a slot of the spell's level or higher or a Pact Magic slot that high (or a use left for an innate spell), Shield not already up (an active effect whose `system.origin.activity` or `_stats` source points into that spell), and no Shield from this creature on this attack yet. A target with no AC (total cover) doesn't count.
3. **Hidden results.** When this user can see hit or miss (GM, or Attack Roll Visibility not "none", dnd5e's own `displayResult` test), there is no button on an attack that missed every one of the creature's targeted tokens. When they can't see it, the button shows on every attack against the creature, and the slot is spent even if it would have missed. The owner chose this, the same as Cutting Words, so the button never tells a player whether the enemy hit. The button's label shows the creature's own AC and the new AC; only that creature's owner sees it.
4. **The cast** (`prepare()`, player side). It runs `activity.use()` on the player's own browser, so dnd5e's own dialog asks which slot, spends it and posts the spell's card. `use()` returns nothing when the dialog is closed, and then the reaction is cancelled with nothing changed. On a cast, `applySpellEffects()` puts the spell's effects on the caster the way the tray's Apply would: an enabled, non-transferred copy with `system.origin` set to the activity and the card, `_stats.duplicateSource` (or `compendiumSource`) naming the effect it came from, and its changes run through dnd5e's `ActiveEffect5e.forApplication()`. Because `_stats` matches what the tray looks for, a player who also clicks Apply on the card updates that copy instead of getting a second +5. If applying fails, the player is warned and can still use Apply. The effects are read with `getEffect()`, since dnd5e 6 deprecated the `effect` getter.

   The copy also gets different timing from the tray's, so it ends at the right time. Foundry v14's `ActiveEffect#_preCreate` sets `start` from `getEffectStart()`, which is whoever's turn it is, and Shield is cast on the attacker's turn. The registry (`ActiveEffectRegistry#refresh`) ends an effect once its duration has run out and its `turnStart` expiry fires for the combatant in `start.combatant` (`isExpiryEvent()`). With the PHB's 1 round and the attacker as that combatant, Shield would last until the start of the attacker's next turn: too long whichever of the two acts first in the round. So the copy gets `untilYourNextTurn(actor, "turnStart")` from `weapon-masteries.js`, the timing Slow and Sap use: the caster as `start.combatant` and a duration of one turn. One turn has passed by the caster's next turn, and the expiry fires then, at the start of that turn. Foundry's default `expiryAction` is "update", so the active GM's browser marks the effect `duration.expired`. That suppresses it (the +5 stops), and it stays on the sheet until it is applied again. Outside combat, one turn is reframed as world time. A copy from an earlier cast is switched back on with the same timing. The request to the GM carries only the spell card's id.
5. **The GM side** (`apply()`). After the usual reaction checks (section 7o: the reaction is on, the sender could see the message, the roll type, `appliesTo()`, the sender owns the actor, the spell belongs to the actor), it checks the spell is a spell with identifier `shield`, the creature can react, there is no Shield entry for it on this attack, and the card is real (`castCard()`): an activity card (`type: "usage"`) for that actor (`getAssociatedActor()`) and that spell (`getAssociatedItem()`), posted after the attack, and not already claimed by another Shield (`flags.crowleys-qol.shieldFor`). That last check means a player can't send the same card for a second attack without casting again. The card is claimed first, then `changeTargetAC(message, indexes, 5, entry)` raises the AC at every position in `targetIndexesOf(message, actor)`.
6. **The marker.** The used entry is `{ id: "shield", name, img, text: "+5", rollType: "d20", actorUuid, actorName, castId }` plus `acChanges` (`{ index, token, before, after }` for each target changed) and `rollTargetBefore` from `changeTargetAC()`. Its tooltip names the caster and gives the AC before and after, but only to viewers who may see that AC: GMs, the caster's owners, and everyone when Attack Roll Visibility is "all". Others see "+5 AC". Names in tooltips are escaped, since Foundry draws `data-tooltip` as HTML.
7. **Refusals.** The slot is already spent when the GM side decides. If it refuses (the attack already shows Shield for that creature, or the target is gone), the player gets the `Shield.Refused` warning, which says the spell was cast and asks the GM to check the hit. `refusedText(source)` is a new optional reaction field for that; other reactions keep the general warning.

### Why there is no undo

Undoing Shield would mean giving back a spell slot of whatever level the player picked in dnd5e's dialog (only the spell card's `system.deltas` records it), deleting the effect, and putting the saved AC back. A misclick is unlikely with dnd5e's slot dialog in between, where closing it cancels everything, so the owner's rule of never costing the player for nothing is met without an undo. `changeTargetAC()` records the old ACs (`acChanges`, `rollTargetBefore`) anyway, so a later reaction (Parry, Combat Inspiration) can offer one for its own resource.

### Limits

- Magic Missile: the spell's text also triggers on being "targeted by Magic Missile". That isn't an attack roll, so there is no attack card to put the button on. Cast Shield from the sheet.
- Don't also click Apply on the Shield card's effects tray after using the button. dnd5e would update our copy and give it its own timing (`start` from `getEffectStart()`, the attacker's turn), and the +5 would then last until the attacker's next turn. Shield cast from the sheet and applied with the tray has the same timing, which is dnd5e's and not ours to change.
- The effect only ends while a GM is logged in, since Foundry's registry marks expired effects on the active GM's browser.
- Shield cast from the sheet before clicking the button hides the button (Shield is up), and doesn't change an attack already on the card. Cast it with the button to have the card redrawn.
- Damage already rolled or applied for that attack stays as it is. dnd5e's damage card doesn't depend on hit or miss, so the GM decides whether to apply it.
- Whether the caster still has their reaction, and whether they can perform the spell's components, is left to the player. dnd5e tracks neither.
- A GM must be connected, since only the GM's browser can change the attack message. `useReaction()` runs `prepare()` before `askGM()`, which is where the "no GM" warning normally comes from, so `prepare()` checks `game.users.activeGM` itself before casting. With no GM the spell isn't cast and nothing is spent. A GM who disconnects between the cast and the request still leaves the slot spent and the card unchanged.
- Attacks with no saved targets (nothing targeted) get no button: there is no AC on the card to change.

### Later reactions this is built for

- **Parry** (monster, 0.9.17): the same `reactorsAmongTargets()`, then `changeTargetAC()` with the creature's bonus, on a melee hit.
- **Combat Inspiration's Defense** (Valor bard, 0.9.17): a reaction by the bard on an ally's behalf. It finds the ally among the targets and uses `changeTargetAC()` with the rolled die.

## 7p. Aura markers (0.9.1, Aura of Courage 0.9.2)

### What it is

One Active Effect per aura on each creature standing in it, so the token shows an icon for every aura that covers it. Each marker has `flags.crowleys-qol.auraMarker: true` and `auraKind` (`protection` or `courage`; a 0.9.1 marker without a kind is read as `protection` by `markerKind()`). Its image is the aura item's image.

- **Protection**: "In Aura of Protection (Aldric) +3". It has no `changes`. The save bonus is still added by `auraReasons()` when the save is rolled (section 7m), so the marker can't add the bonus a second time, and a save is never stuck with an old marker's number. Needs `auraOfProtection` on.
- **Courage** (0.9.2): "In Aura of Courage (Aldric)", 2024 rules with `auraOfCourage` on. It has one change, `{ key: "system.traits.ci.value", type: "add", value: "frightened" }`. Foundry v14 applies an "add" change to a SetField as a union (`SetField#_applyChangeAdd` returns `value.union(delta)`), so Frightened joins the creature's condition immunities and the sheet lists it. dnd5e then does the rest: `prepareResistImmune()` deletes every immune condition from `actor.statuses`, and `hasConditionEffect()` skips them, so Frightened's effects stop while the marker is on. The Frightened effect itself stays on the creature, which matches the feature ("that condition has no effect on that ally while there"). The PHB item's own "Courageous" effect has no changes and its note says nothing applies it, so it isn't used.

dnd5e doesn't stop an effect being applied to an immune creature. Its effects tray on a spell card creates the effect, and the immunity only hides the status afterwards, so before 0.9.4 a Fear cast on someone in the aura still put the Fear effect and its icon on them. Since 0.9.4 `onPreCreateEffect()` listens to `preCreateActiveEffect`, which runs in the browser of whoever applies the effect, before it is saved. When the target carries our Courage marker and the new effect has the Frightened status, an effect that is only Frightened (no other statuses, no changes, like Fear's) is refused by returning `false`; anything else is kept with Frightened taken out of its statuses (`updateSource`). Either way `announceImmune()` posts a chat line as the target and shows a notification. Frightened that was already on the creature when it entered the aura stays, since the feature says it "has no effect" there, which the immunity covers.

The chat line has an **Apply anyway** button (0.9.5) for an ability that gets past the immunity or a refusal that was a mistake. The line's flags `frightenedRefused` hold the target's uuid, whether the effect was `refused` or `stripped`, the line's text, and the effect's data as it was asked for (taken with `toObject()` before anything was stripped, so it still has Frightened and the caster's `flags.dnd5e.dependentOn`; dnd5e tracks concentration dependents from that flag when the effect is prepared, so Fear applied anyway still ends with Syrena's concentration). `onApplyAnyway()`:

- checks the clicking user owns the creature (the GM always does), since it changes that creature;
- for a refused effect, creates it from the stored data with the option `crowleys-qol.allowFrightened`, which `onPreCreateEffect()` lets through, unless an effect with the same name and origin and Frightened is already there;
- for a stripped effect, finds it by name and origin and adds Frightened back to its statuses;
- in both cases adds the change `{ key: "system.traits.ci.value", type: "subtract", value: "frightened", priority: 100 }` and the flag `frightenedAnyway`. Without it the marker's immunity would still make dnd5e ignore the condition. Foundry sorts changes by priority before applying them, lowest first, and a SetField's "subtract" is `value.difference(delta)`, so this runs after the marker's "add". The immunity comes back when the effect ends. While it's on, the creature isn't immune to other Frightened sources either, although new Frightened effects are still refused at creation;
- marks the line "Applied anyway by {user}" when that user may edit it.

`onRenderRefusal()` (on `renderChatMessageHTML` and `dnd5e.renderChatMessage`) removes the button for users who don't own the creature and once it has been used. The click goes through one capture listener on `window`, like the mastery Undo button. `frightenedReasons()` skips the Courage tag while a `frightenedAnyway` effect is on, so the Frightened Disadvantage applies.

The save card shows it too. dnd5e's save button on a spell card rolls with the message's `system.origin` set to that card (`SaveActivity#rollSave`). `dnd5e.preRollD20TestV2` gets that message config as its third argument, so `frightensOnFail()` finds the card's activity (`getAssociatedActivity()`), reads its applied effects (by `uuid` with `fromUuidSync`, or on the activity's own item, since dnd5e 6's `getEffect()` may be async and the hook can't wait), and checks for the Frightened status. When it does and `aurasAround(actor, COURAGE)` finds a paladin, `courageImmuneReasons()` adds an "Immune to Frightened (paladin)" tag. A save rolled any other way (from the sheet) has no origin, so no tag.

Courage's roll-time tag (section 7n) needed one change. With the immunity in place `has(actor, "frightened")` is false, so `frightenedReasons()` would draw nothing. It now also looks for a Frightened effect on an actor carrying our Courage marker (`courageMarked()`, `frightenedEffect()`) and still draws the tag naming the paladin.

### Why the GM places it

Creating or deleting an effect on an actor needs owner rights, and a player doesn't own the other party members. So only the active GM's browser (`game.users.activeGM?.isSelf`) writes markers. With no GM logged in, the icons stop updating. The roll bonus is unaffected.

### When it updates

`initAuraMarker()` in `aura-marker.js` listens for anything that could change who is in an aura:

- `createToken`, `deleteToken`, and `updateToken` when x, y, elevation, width, height, disposition, `actorLink` or `actorId` change.
- An unlinked paladin's own changes arrive as `updateToken` with `delta`, so those count when the token's actor is a paladin.
- `updateActor` for a paladin (Charisma, level).
- `createItem`, `updateItem`, `deleteItem` for items with identifier `aura-of-protection`, `aura-of-courage` or `paladin` (the class item, for the level 18 reach).
- `createActiveEffect`, `updateActiveEffect`, `deleteActiveEffect` on a paladin (Incapacitated or dead coming or going). Our own markers are skipped here, or each marker would trigger another refresh.
- `createSetting` and `updateSetting` for `auraMarker`, `auraOfProtection`, `auraOfCourage` and dnd5e's `rulesVersion`. A world setting changed for the first time creates its Setting document, hence both hooks.
- `ready` (every scene, plus `clearOrphans()`) and `canvasReady` (the scene the GM opened).

Each of these calls `schedule(scene)`. That's a `foundry.utils.debounce` of 150 ms per scene, so a token dragged across the map gives one refresh. Refreshes of the same scene are chained on a promise, so two can't both create a marker. Since 1.0.3 every scene's refresh shares one chain, and a linked actor is synced only by its home scene (section 7zp).

The refresh usually runs while the moved token is still sliding across the map. Foundry v14 writes the animated position into the TokenDocument on every frame, so `token.x` is the in-between position then, and only `token._source` holds where it was moved to. Since 0.9.3 `gapBetween()` measures from `_source` (`savedPosition()` in `distance.js`). Before that, a paladin dragged into or out of range left the markers as they were until something else triggered a refresh.

### Working out a scene

`wantedMarkers(scene)` returns the markers each actor should have, as `{ protection, courage }`. It first checks whether any token on the scene belongs to an actor with either aura and stops if none does, which is most scenes. Then for every token it calls `auraFor(token)`, which uses `aurasAroundToken()`, the same check the rolls use: same disposition, the paladin isn't Incapacitated or dead, within 10 ft or 30 ft at Paladin level 18. The roll path still finds its token with `attackerToken()`, which reads the player's selected token. That would be wrong on the GM's side, which is why the check was split to take a token. For Protection the best bonus wins; for Courage the first paladin found. A linked actor with several tokens on the scene gets the best of them.

`refreshScene()` then visits every actor with a token on the scene and calls `syncMarker()`, which handles each kind in turn: create, update or delete. The flag `auraKey` sums up what a marker shows (kind, paladin, feature, bonus, image), so an unchanged marker isn't written again. Extra markers of the same kind are deleted.

### Showing on the token

Foundry v14's `Token#_drawEffects` (`client/canvas/placeables/token.mjs`) draws an actor's `appliedEffects` whose `showIcon` is `ALWAYS`, or `CONDITIONAL` (the default) with a duration (`isTemporary`). The marker has no duration, so it sets `showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS`. dnd5e's own "Protected" effect on the paladin has no duration and the default `showIcon`, which is why it never showed.

### Tidying up

- A linked actor whose token is deleted is passed to the refresh as `extra`, so its marker comes off. If it still has a token on another scene, that scene is refreshed instead and decides.
- `clearOrphans()` removes markers from world actors with no token on any scene, on `ready` and when the setting is turned off. That covers tokens deleted while no GM was logged in.
- Turning `auraMarker` off refreshes every scene with nothing wanted, which deletes every marker. Turning `auraOfProtection` or `auraOfCourage` off removes only that kind.

### Limits

- Turning `auraMarker` off also removes Courage's Frightened immunity from the sheets. The roll-time tag still drops Frightened's disadvantage on attacks and checks.
- With no GM logged in, a creature that walks out of an Aura of Courage keeps the immunity until a GM logs in and the scene is refreshed.
- Courage follows the existing 0.8.5 rule: 2024 rules only.

- A linked actor with tokens on two scenes got the marker from whichever scene was refreshed last. Since 1.0.3 one home scene decides (section 7zp).
- Disabling the module leaves existing markers on the actors. Turn the setting off first to remove them.
- Token and paladin names go into the description, which is HTML, so they are escaped with `foundry.utils.escapeHTML`. The effect name is plain text.

## 7o. Reactions and Cutting Words (0.9.0)

### What was missing

Every button before 0.9.0 belongs to the person who made the roll. `actorUserCanActFor()` in `engine.js` only returns an actor when the user owns the speaker and may edit the message (`message.canUserModify(game.user, "update")`). Cutting Words turns that around: the bard's player wants to change a roll the GM made. Players can't edit the GM's messages, and the module never fakes GM rights.

What other packages do (checked 2026-11-10):

- dnd5e 6.0.x: the PHB 2024 item (`dnd-players-handbook.classes`, identifier `cutting-words`) has one utility activity, "Cut with Words", with a 60 ft range, that rolls `@scale.bard.inspiration` and spends a Bardic Inspiration use. It never touches the other creature's roll. The SRD 2014 item has the same identifier and a consumption target of `feat:bardic-inspiration`.
- RSR: nothing.
- Gambit's Premades 3.0.5 and CPR 2.0.2: both automate it, but only inside a Midi QoL workflow. Midi is off in dfv, and this module works without it.
- dnd5e doesn't track whether a creature has used its reaction this round, so we don't either.

### How a reaction works

`reactions.js` holds a registry like the roll modifier engine's. A reaction is a plain object registered in `main.js` with `registerReaction()`:

| Field | Where it runs | What it does |
|---|---|---|
| `id`, `rollTypes`, `rules`, `enabled()` | both | Same idea as a modifier. `rollTypes` is a list because Cutting Words works on d20 and damage rolls |
| `appliesTo(message, roll, rollType)` | both | Is this the kind of roll it reacts to? It must not depend on who is looking, since the GM's browser runs it again |
| `findSources(...)` | player | Which of this user's creatures can react, each as `{ actor, source }` |
| `prepare(...)` | player | Optional. Collects what only the player can answer (a die to roll when the sheet has none) or cancels |
| `apply(...)` | GM | Checks again, changes the roll, saves it, then spends the resource. Returns `false` to refuse |
| `undo(...)` | GM | Optional. Puts it back |

Step by step:

1. A card is drawn. `decorateRoll()` in `engine.js` builds the row as before, then adds `reactionButtons()`: one button for each `{ reaction, actor, source }` that `reactionSources()` returns. These don't need the roller's owner or edit rights. The engine still skips messages the user can't see (`message.isContentVisible`), which covers blind rolls and whispers.
2. `reactorsNear()` lists the creatures a user may react with: tokens on the roller's scene whose actor this user owns, one entry per actor at its nearest token, within range. A GM is only offered actors no player owns. Without that, the GM would see a button for every player's bard on every roll the GM makes. A `has` filter (does the actor have the feature?) runs before any measuring, since the GM may run dozens of tokens.
3. The click goes to `useReaction()`. It runs `prepare()`, then `askGM("reaction", { id, messageId, rollIndex, actorUuid, sourceUuid, data })`.
4. On the active GM's browser the `reaction` query handler looks the reaction up by id and re-checks everything it was sent: the reaction is on, the message exists and the sender could see it (`visibleTo()`: blind rolls are hidden from every player, a whisper needs the sender in it), the roll at that index is a d20 or damage roll the reaction accepts, `appliesTo()` agrees, the sender owns the actor (`testUserPermission(user, "OWNER")`, or is a GM), and the feature belongs to that actor. A `BUSY` set stops a double click from running twice at once. Then it calls `apply()`.
5. `socket.js` now passes a handler's answer on: `false` means refused, and `askGM()` returns false. Every older handler returns nothing, which still counts as done. The player sees "couldn't be used on that roll".

### Cutting Words

`modifiers/cutting-words.js`. The rules:

- 2024: when a creature the bard can see within 60 ft makes a damage roll, or succeeds on an ability check or attack roll, the bard spends a Bardic Inspiration use, rolls the die and subtracts it.
- 2014: any attack roll, ability check or damage roll, before the GM says whether it succeeded. A creature that can't hear the bard, or is immune to Charmed, is immune.

What we do:

- **Rolls:** attack messages, ability checks (`isAbilityCheck()`, so initiative is out) and damage rolls that aren't healing (`CONFIG.DND5E.healingTypes`). Never saves. Never a natural 20 or natural 1 attack, since nothing changes those results.
- **2024 "succeeds":** `findSources()` hides the button when the roll had a DC or AC, the total is below it, and this user can see that. Attacks follow dnd5e's Attack Roll Visibility setting (players see hit or miss unless it is "none"), checks follow dnd5e's own `message.shouldDisplayChallenge`. When the user can't tell, the button shows and the use is spent even if the roll had already failed. The owner chose that, so the button never tells a player whether the enemy hit. This check is on the player's side only, because the GM can always see the result and would otherwise refuse.
- **2014:** shown whether or not it succeeded. Hidden when the roller has Charmed in `system.traits.ci`. Hearing is left to the player.
- **Whose rolls:** only a creature hostile to the bard: one token Friendly and the other Hostile (`isHostile()`). Neutral and Secret tokens are on nobody's side. The owner chose hostile only.
- **The bard:** has the feature, isn't Incapacitated or dead, has a Bardic Inspiration use left (`findLinkedItem(actor, feature, "bardic-inspiration")`, which follows the activity's consumption target and falls back to the identifier), and has a token within 60 ft of the roller's token. Range is `gapIn()` in feet with half a foot of slack, the same as the advantage engine. Once per roll for each bard. A damage card counts as one roll.
- **The die:** the bard's `inspiration` scale value (`dieFromScale(..., { single: true })`). If the sheet has none, the player picks one in `prepare()`. The GM side uses the scale value whenever it exists and otherwise accepts only 1d6, 1d8, 1d10 or 1d12.
- **Who rolls:** the GM's browser rolls the die (`rollBonus()`). If the player's browser rolled and sent the number, the GM side would have to trust it. Dice So Nice shows the GM's throw to everyone.
- **d20 rolls:** `subtractFromRoll()` in `rolls.js`, the reverse of `addBonusToRoll()`: the old terms, a `-` operator, the die's terms. The breakdown reads "1d20 + 5 - 1d8". `_total` and `_evaluated` are set by hand like the other roll helpers (internal fields; Roll has no public way to add a term to a finished roll). dnd5e colours the total against the DC or AC again when it redraws the card.
- **Damage:** the die comes off the damage roll with the biggest total and never takes it below 0 (`floor: 0`). The marker shows what really came off. The owner chose this over spreading it across rolls, so the card stays easy to read.
- **Order:** the roll is saved first, then the use is spent (`changeSpent(bardic, 1)`), so a failure never costs the player a use.
- **Used entry:** `{ id: "cuttingWords", name, img, text: "-5", formula, result, rollType, actorUuid, actorName, itemUuid, refundable: true }`, plus `rollIndex`, `before`, `after`, `afterFormula` and `removed` from `subtractFromRoll()`. `rollType` tells the engine which row the marker goes in (`entryRollType()`; older entries still go by their modifier). `actorUuid` decides who gets the undo button.

### Undo

The owner asked for an undo for misclicks. The marker becomes an undo button for whoever owns the bard (`canUndo()`), which includes the GM. The click sends `reactionUndo` with the message and the entry's position. The GM side checks the sender owns the bard, then `undo()` restores the roll from `before` with `restoreRoll()`, marks the entry `refunded` and gives the use back.

Undo only works while nothing else has changed that roll: its total and formula must still match `after` and `afterFormula`. If a Bardic Inspiration was added on top afterwards, restoring `before` would wipe that out too, so the GM side refuses and the player is told the roll has changed.

### Limits

- Damage the GM already applied stays applied. Changing the card later doesn't change hit points. Use Cutting Words on damage before the GM applies it.
- Seeing the creature, still having a reaction, and (2014) the creature hearing the bard are left to the player.
- The roller needs a token on a scene. A roll from a sidebar actor with no token gets no button, since there is nothing to measure.
- The change happens on the GM's browser, so a GM must be connected. With none, the button only warns.

### Later reactions this is built for

Not built yet. They show the design fits:

- **Silvery Barbs:** a d20 that succeeded. The GM side rerolls the d20 and keeps the lower (a `rerollD20()` variant) and spends the caster's slot. Same `reaction` query.
- **Protection fighting style (2024):** an attack against an ally within 5 ft of the reactor. The GM side rolls a second d20 and keeps the lower. `appliesTo()` reads `message.system.targets`.
- **Shield:** an attack whose target is the reactor's own token. Built in 0.9.6 (section 7q): the cast runs in `prepare()` on the player's side, and the GM side still changes the attack card, since the saved AC is on a message only the GM may edit.
- **Interception and Uncanny Dodge:** they cut the damage one target takes. Changing the damage roll would cut it for every target, so these need dnd5e's per-target damage application instead, and may end up as reminders.

## 7n. Aura of Courage (0.8.5)

### What dnd5e already does

The PHB 2024 item (identifier `aura-of-courage`, level 10) has one utility activity and a "Courageous" effect with no changes. Its Foundry note says the effect is for tracking only and does not remove Frightened. So allies get nothing.

### What we add

The 2024 text: you and your allies in your Aura of Protection are immune to Frightened, and a Frightened ally entering the aura is unaffected while there. We do not remove the condition. We only drop its disadvantage.

1. `aurasAround(actor, identifier)` is the aura-finding loop lifted out of `auraReasons()`: same scene, same disposition, feature present, paladin not Incapacitated or dead, roller within `auraReach()` (10 ft, 30 ft from Paladin 18). The paladin is always inside their own aura. Aura of Protection and Aura of Courage both use it.
2. `frightenedReasons(actor)` replaces the old Frightened line in `attackReasons()` and `checkReasons()`. When the roller is Frightened, the rules are modern, the setting is on and an aura is around, it returns `{ key: "courage", who: "courage", mode: 0, paladin, feature }` instead of the disadvantage reason. Mode 0 changes no advantage. Otherwise the old disadvantage reason is returned.
3. The tag uses the new "ward" kind (green, shield icon) in the dialog and on the card.

### Limits

- Needs the Frightened rule in Condition Rules ticked, as before.
- Clicking the tag off in the dialog does nothing, since it has no mode. To get the disadvantage back, turn the setting off.
- The aura reach comes from Paladin class levels, not from the Aura of Protection item, so a paladin with Courage but no Protection item still counts.
- Saves have no Frightened rule, so none is touched.
- Computed when the roll is made. Setting `auraOfCourage` (on by default) turns it off.

## 7m. Aura of Protection (0.8.3)

### What dnd5e already does

The PHB 2024 item (`dnd-players-handbook.classes`, identifier `aura-of-protection`) has no activities and one transfer effect, "Protected". It adds `@abilities.cha.mod` to `system.bonuses.abilities.save`, which raises every save of the paladin who owns the item. Allies get nothing. The item's own Foundry note says the effect is only for the paladin and other characters should add the modifier by hand. The SRD 2014 item has the same identifier.

### What we add

`auraReasons(actor)` in `advantage.js` runs inside the existing `dnd5e.preRollD20TestV2` hook, in the saving throw branch. dnd5e's death saves and concentration saves call `rollSavingThrow()`, so their hook names include `savingThrow` and they get the aura too. The rules count both as saving throws.

1. Find the roller's token with `attackerToken()` (the same token lookup the distance rules use). No token on a scene means no aura, since there is nothing to measure.
2. Look at every token on that scene with the same `disposition`. Its actor counts when it has an item with identifier `aura-of-protection` and isn't Incapacitated or dead (`has()`, which also sees Incapacitated implied by Paralyzed, Stunned and so on).
3. The roller has to be within the aura: 10 ft, or 30 ft when the actor's Paladin class item has `system.levels` 18 or more. Distance comes from `gapBetween()` converted to feet, through the new `withinFeet()` helper. `within5()` now calls it too. Half a foot of slack covers metric scenes (two 1.5 m squares are 9.84 ft). The paladin is always inside their own aura.
4. The bonus is the paladin's Charisma modifier, at least +1. Auras don't stack (a creature picks one), so the highest one wins.
5. The reason goes in the roll's options like an AC5E bonus: `{ key: "auraOfProtection", who: "aura", mode: 0, part, feature, paladin, bonus, own }`. `applyParts()` adds `part` to the roll's parts, so the dialog tag can switch it off and on, and `cardChips()` draws it on the card with the "bonus" tag style. Mode 0 means it changes no advantage.

### The paladin's own saves

dnd5e's "Protected" effect already puts the paladin's Charisma modifier in their saves. Adding ours on top would count it twice. `ownAuraInRoll()` looks through the roller's `appliedEffects` for an effect whose parent item has the aura identifier and that changes `system.bonuses.abilities.save`. When there is one, the roller's Charisma modifier is taken off what we add:

- The paladin's own aura is the best one: nothing is added and no tag shows.
- Another paladin with a higher modifier is in range: only the difference is added, and the tag's tooltip says why.
- The paladin's modifier is 0 or less: the effect adds the bare modifier, the aura gives at least +1, so we add the gap.

When a paladin's item has no such effect (turned off, or imported without it), their own aura is added by us like anyone else's.

`ownAuraInRoll()` assumes the effect adds the Charisma modifier, as the PHB item does, and doesn't read the change's value. An effect edited to add something else would make the sum wrong.

### Limits

- "Ally" is read as "same token disposition". A neutral or secret token only helps others with the same disposition.
- The aura is worked out when the save is rolled. Moving tokens afterwards changes nothing on the card.
- dnd5e's own effect still adds the paladin's bonus while they are Incapacitated. We leave that alone, since it is dnd5e's effect.
- The 2014 rule says the paladin must be conscious. Unconscious implies Incapacitated, so the same check covers it.
- Setting `auraOfProtection` (on by default) turns it all off.
