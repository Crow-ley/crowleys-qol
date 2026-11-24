# Test pass 1.2.0: code review findings and Foundry checklist

Reviewed on 2026-11-22 against the repo at commit aa9b316 (1.1.1 to 1.2.0, `git log --oneline 3833675..HEAD`). No code was changed. Baseline `npm test` in `tools/`: 930 of 930 pass.

Checked against dnd5e 6.1.1 (`systems/dnd5e/dnd5e.mjs`), Foundry core build 369 (`resources/app/client` and `common`), Player's Handbook 3.0.0 and Heroes of Faerûn 2.0.1. The PHB and HoF packs were copied to the scratchpad and read with classic-level, so the item findings below come from the real items. Only PHB 3.0.0 item shapes were read; a world still holding PHB 2.2.0 items may differ. Nothing here was run in Foundry. Findings marked **(re-read)** were traced a second time against the source while this file was written.

**Status (2026-11-22):** B1 to B5 are fixed as part of 1.2.0 (How and Why 7zzj; `module.json` stays at 1.1.0 until release), and N11's `featureMark` smoke cases are added. The owner then picked R1 to R8 and N1 to N8, fixed too (How and Why 7zzk). R9 is fixed after all at the owner's request (How and Why 7zzl). 978 of 978 smoke checks pass. R0 (release prep), N9 and N10 are left. Nothing is checked in Foundry yet; the checklist lines marked B1 to B5 should now show the expected result.

**Foundry run (2026-11-23):** results and new findings F1 to F9 are in "Foundry run, 2026-11-23" at the end of this file. F1 to F8 were fixed the same day (How and Why 7zzm) and need checking in Foundry again; F9 is not a module bug. B1 to B5, R2, R3, N2, N5 and N6 behave as fixed; R9 worked only when the damage reached `applyDamage()` with its message on the active GM's browser (F5, since fixed).

Severity: **bug** is wrong behaviour players will hit, **risk** is a plausible failure, a hole a player could use, or a dependency nobody has confirmed, **nit** is minor.

## Release prep

**R0. `module.json` and the changelog still describe 1.1.0** (risk)
`module.json:5` says `"version": "1.1.0"` and `module.json:44` names `crowleys-qol-1.1.0.zip`. That matches the owner's rule of no version bump until release. `tools/build-release.ps1` only checks that the two agree (lines 9-14), so run now it would happily build `crowleys-qol-1.1.0.zip` from 1.2.0 code. Change both to 1.2.0 first. `CHANGELOG.md` has six sections from 1.1.1 to 1.2.0, each "(not released yet)". Since only 1.2.0 ships, decide whether to fold them into one 1.2.0 entry before building. The README's feature list needs the 1.1.1 to 1.2.0 features too.

## Bugs

**B1. Elemental Smite is never offered to a PHB 3.0.0 paladin** (bug, high) **(re-read)**
`smite-spells.js:206-209` (`channelDivinity()`), `smite-spells.js:212-221` (`elementalOptions()`), `items.js:12-24` (`findLinkedItem()`).
The HoF Elemental Smite activities consume `itemUses` with target `channel-divinity`. The PHB 3.0.0 paladin's Channel Divinity has identifier `channel-divinity-paladin` (the cleric's is `channel-divinity-cleric`). dnd5e re-links an identifier target only when it finds an item by that identifier (dnd5e.mjs 22252-22256), so the target stays `channel-divinity`. `findLinkedItem()` tries the id, then the identifier, then the fallback `channel-divinity`, and finds nothing. `elementalOptions()` returns an empty list, so the Elemental Smite dropdown never appears. The smoke test passes because its stand-in item is identified `channel-divinity` (smoke.mjs 5590).
Fix: try `channel-divinity-paladin` after `channel-divinity`, and give the smoke test the real identifier.

**B2. Multiattack Defense marks each attacker only once per combat** (bug, high) **(re-read)**
`feature-marks.js:179`, with `isMarkFrom()` at `feature-marks.js:41-43`.
Core's `CONFIG.ActiveEffect.expiryAction` is `"update"` (client/config.mjs 2057), so a mark that runs out gets `duration.expired: true` and stays on the actor. dnd5e deletes expired effects only when the actor is out of combat (dnd5e.mjs 8353) or leaves it (94933). `isMarkFrom()` only checks `disabled`. On the attacker's next turn the expired mark still counts as "already marked", the loop skips, and no new mark is placed. The expired one is suppressed, so no Disadvantage either.
Fix: skip only live marks in that check (`effect.active`, as `marksOn()` does at `marks.js:147`). `createFeatureMark()` already deletes the old one before creating.

**B3. Aura of Alacrity's second grant stays switched off** (bug, high) **(re-read)**
`aura-marker.js:331`, `aura-marker.js:346` (`grantAlacrity()`).
Same cause as B2. The first grant expires at the ally's turn end and stays with `duration.expired: true`, because the ally is in combat. The next grant finds it and calls `existing.update(data)`. `data.duration` has `value`, `units` and `expiry` but no `expired`, so the merge keeps `expired: true` and the +10 ft stays suppressed. Each ally gets Alacrity once per combat. `shield.js:264` and `heat-metal.js:189` already pass `expired: false` for this reason.
Fix: add `expired: false` to the duration in the update, or delete and create.

**B4. Feinting Attack rolls its die twice** (bug, medium) **(re-read)**
`feature-marks.js:126` (`onUseActivity()`), `maneuvers.js:230` (`addFeintDie()`).
The PHB Feinting Attack activity (`Utu8uaZOMepShbyw`) is a damage activity named "Extra Damage". After use, dnd5e runs `_triggerSubsequentActions` unless `subsequentActions === false` (dnd5e.mjs 18997), and for a damage activity that opens `rollDamage` (23934). So feinting posts the Superiority Die as a damage roll right away: a dialog on plain dnd5e, an automatic card with RSR quick rolls. When the attack hits, the Maneuver button adds the die again for free. A GM who applies the feint's card deals the die twice.
Fix: in `checkUse()` (`dnd5e.preUseActivity`, which gets `usageConfig` as its second argument) set `usageConfig.subsequentActions = false` for Feinting Attack. Check in Foundry whether RSR's quick roll still rolls the card's damage after that, and if so skip the free die when the feint card already has a damage roll.

**B5. Ensnaring Strike keeps its concentration after a failed save is rerolled to a success** (bug, low)
`smite-spells.js:755-779` (`retract()`), `smite-spells.js:566-573` (`endOnSuccess()`).
A success on the first save ends the spell through `endOnSuccess()`. When a failure is later turned into a success (Indomitable, Heroic Inspiration, Countercharm), `retract()` removes the Restrained effect but never calls `endOnSuccess()`, so the ranger keeps concentrating on a spell that ended and can't hold another.
Fix: call `endOnSuccess(def, caster, item)` in `retract()` when the definition has `endsOnSave`.

## Risks

**R1. Smite GM handlers take the player's used entry as proof the slot was paid** (risk)
`smite-spells.js:584-595` (`openRequest()`), handlers `smiteEffect` (598), `smiteSave` (632), `smiteAreaSaves` (659).
A player can edit their own damage message. An entry `{ id: "divineSmite", spell: "staggering-smite", follow: "save" }` with no slot spent gets the GM to roll the save and place Stunned. `castLevel()` clamps the level, and the effects come from the caster's own item, so nothing foreign is placed. This is the same class as `stunningStrikeSave` and the maneuvers (How and Why 7zd), but a slot is worth more than a Focus Point.
Suggestion: in combat, also require the caster's `divineSmiteTurn` flag to equal `currentTurnKey(actor)`, which only the cast sets.

**R2. Gridless scenes miss a creature that walks through an area** (risk) **(re-read)**
`movement.js:38-51` (`movePath()`, `firstEntry()`).
Foundry adds in-between squares with `grid.getDirectPath()` (token.mjs 1353-1390). On a gridless scene that returns only the two ends (common/grid/gridless.mjs 184-192). A token dragged in one straight line from one side of a Moonbeam to the other has no point inside, so no entry prompt. Square and hex grids are fine.
Suggestion: on gridless scenes, sample each segment every half grid size before testing.

**R3. Aura of Alacrity only sees an ally that is still inside at the next refresh** (risk)
`aura-marker.js:308-324` (`enterAlacrity()`).
Entering is worked out by comparing who stood inside at the last refresh (debounced 150 ms) with now. An ally that walks through the aura in one move, or in and out before the refresh, gets nothing. 1.2.0's `registerMoveWatcher()` and `firstEntry()` already give the whole path.
Suggestion: move the entry check to a move watcher.

**R4. Every Rage end builds a token actor for every unlinked token in the world** (risk)
`rage-upkeep.js:94-100` (`everyActor()`), called from `vanishTemporary()` on each Rage end, whatever the settings.
`token.actor` on an unlinked token creates its synthetic actor. A world with many scenes of monsters pays that each time a barbarian's Rage ends, on the GM's browser.
Suggestion: read the flag from `token.delta` source data first and only touch `token.actor` when it is there, or keep the list of creatures granted on the barbarian.

**R5. Smite effects are placed with no duration** (risk)
`smite-spells.js:476-516` (`placeEffects()`).
Blinding Smite's Blinded (damage activity effect `5FPaEGhqJ5yPP2Ln`), Searing Smite's Seared and Wrathful Smite's Frightened come from spells without Concentration in PHB 3.0.0, and the copies get no duration. They end only through the turn prompt's save with `turnPromptsEndOnSave`. With that setting off, or the row unticked, Blinded never ends. The spells last 1 minute.
Suggestion: when the spell has no Concentration, give the copy the spell's own duration (`item.system.duration`). Check what dnd5e's effects tray does for the same effect first, so both behave alike.

**R6. Two more GM handlers keep their claim on the player's own card** (risk)
`feature-marks.js:141-157` (`featureMark`), `lay-on-hands.js:54-68` (`layOnHandsPoison`).
Both refuse a card that already has their flag (`featureMark`, `layOnHandsDone`) or is older than 10 minutes, and both write that flag onto the usage card. The card's author can delete the flag again, or post a fresh `usage` message for the item, and ask once more: a second mark on another creature, or Poisoned removed from a second creature, for one use. Same class as R1 and the accepted risk in How and Why 7zd. The feature is the player's own, so the gain is small.
Suggestion: keep the claim on the GM side too (an in-memory set of card ids, or a flag on the paladin or fighter actor).

**R7. A moving area doesn't count as entering** (risk)
`movement.js` watches token moves only. Moonbeam and Cloudkill say a creature also saves "when the area moves into its space", and Cloudkill drifts each turn. Moving the region by hand prompts nobody. Worth a line in the README or the How and Why, or a later region update watcher.

**R8. PHB activities that do the same job are still on the sheet** (risk)
Assassinate has its own "Surprising Strikes" damage activity, Empowered Evocation an "Extra Damage" activity, Mindless Rage an "Apply" activity, Aura of Warding a "Grant Resistances" activity. A player who clicks those as well as getting the module's automation adds the damage twice (the resistances and immunities only repeat). Worth a line in the README.

**R9. Banishing Smite reads hit points before the hit's damage is applied** (risk)
`smite-spells.js:539-546` (`applyOutcome()`, case `banish`).
The 50 HP check reads `hp.value` when the save lands, as the owner chose, with a GM note to change it either way. With `smiteAutoSaves` on, `castOnHit()` asks the GM to roll the save straight after adding the dice, before anyone clicks Apply on the damage card. With the card, saves are usually rolled before Apply too. So in the common path a 70 HP creature hit for 30 is called "too healthy", and the GM banishes by hand from the note.
Suggestion: compare `hp.value - total damage on the message` while the target's HP is unchanged since the roll, or decide in a `dnd5e.applyDamage` listener for that damage message.

## Nits

**N1.** `rage-upkeep.js:90` and `:107` delete a flag with the `-=` key. v14 still accepts it but logs a compatibility warning each time (common/utils/helpers.mjs 453-474, until v16). Use `foundry.data.operators.ForcedDeletion` or `_del`.

**N2.** A Spirit Guardians caster who reaches three creatures in one move gets three prompts and three save cards (`turn-prompts.js:318-336`). Turn-end prompts merge them into one.

**N3.** `divine-smite.js:55` takes `identifiedItems.get("divine-smite").first()`, which can be the cached copy a Cast activity keeps. `spellItem()` in `smite-spells.js:75` skips those.

**N4.** Assassinate's Advantage (`advantage.js:353`, `notYetActed()`) needs round 1. A creature that joins in round 2 and hasn't acted yet also "hasn't taken a turn in the combat".

**N5.** Banishing Smite on a target above 50 HP keeps the paladin concentrating on nothing (`smite-spells.js:539-546`).

**N6.** `dropOldVows()` (`feature-marks.js:89-98`) on a player's browser only reaches actors that player owns. A vow placed directly on an owned creature leaves an older vow on an unowned one. Rare.

**N7.** `payOptions()` (`smite-spells.js:113`, `:121`) spends from the slot count read when the picker opened. A slot spent elsewhere while the dialog is open is overwritten. Divine Smite did the same before 1.1.5.

**N8.** The Life-Giving Force flag only drops when a larger grant comes through `applyDamage()` (`rage-upkeep.js:83-91`). Temporary hit points typed on the sheet keep the flag, and the next Rage end zeroes them.

**N9.** A Hunter with Hunter's Prey and Defensive Tactics gets two dialogs after every rest (`feature-options.js` `onRestCompleted()`). As the rules allow; just noting it for testing.

**N10.** `tools/lag-probe.js` and `media/` are untracked in the working tree. Neither ships, since the zip lists its folders by name.

**N11.** `tools/smoke.mjs` has no forged-request case for the `featureMark` handler (wrong key, a non-usage card, a card older than 10 minutes, a holder out of reach, a sender who doesn't own the reactor). CLAUDE.md asks for one per new GM handler. The other four new handlers have cases.

## Checked and found correct

- Every dynamic lang key the new code builds (204 keys: feature mark texts, both feature option sets, chip and mark tooltips, damage dice chips, aura marker names and descriptions, smite outcomes, elemental options, banish note, turn prompt texts, movement undo lines, slot recovery, Lay on Hands, Rage upkeep, every new setting's Name and Hint, the new Condition Rules and Turn Prompts choices). Every new world setting sits in one `GROUPS` tab, and each batch has its `ADDED_CHOICES` flag.
- Placeholders in the new lang strings match what the code passes to `format()` (spot-checked across feature marks, smite outcomes, banish note, elemental options, turn prompt texts, slot recovery, aura markers).
- No new code writes to a roll message without `updateRollMessage()` (grep of the added lines for `.update(`, `setFlag(`, `unsetFlag(`). The `smiteDone`, `featureMark` and `layOnHandsDone` flags go on usage cards with `setFlag`, as `maneuverDone`, `openHandDone` and `stunningDone` already do.
- `guard()` (`util.js:103-113`) hands a synchronous `false` back to the hook, so the `dnd5e.preUseActivity` refusals in `feature-marks.js`, `lay-on-hands.js` and `slot-recovery.js` stop the use before anything is spent.
- Turn prompt whispers leave players out when any named creature is hidden (`recipients()`, `turn-prompts.js:399-402`), and that covers entry prompts too.
- Off-hand damage: dnd5e leaves `@mod` off only when the modifier is positive (dnd5e.mjs 22702), which is what `offhandModifier()` reads.
- `moveToken` reaches the GM's browser for a player's move: `operation._movement` is defined enumerable (token.mjs 2014) and carries `passed`, `history`, `recorded` and `method`. `passed.waypoints` gets in-between squares (1863-1866), teleport actions get none (1370). `testInsideRegion()` reads every position field it is given (3237-3248).
- Undo: the recorded history before a move is `history.recorded.waypoints.length`, the first move of a turn also records its origin (1786-1793), and an undo cuts `_movementHistory` back to the first waypoint of that move (731), so `takeBack()`'s length test holds.
- `untilTurnEnds()`'s zero-turn duration is temporary (`isTemporary`, active-effect.mjs 225) and ends at that combatant's turn end (active-effect-registry.mjs 131-137).
- Ensnaring Strike's save activity inherits Concentration from the spell (dnd5e `_setOverride`, 22270), and Banishing Smite's damage activity carries it, so `concentrate()` finds an activity for both. Staggering Smite has no Concentration in PHB 3.0.0, so its damage activity's flag is never used.
- `system.canPrepare` and a numeric `system.prepared` exist in 6.1.1 (34833, 34700).
- Life-Giving Force: `applyDamage()` from a damage card passes `originatingMessage` (57108), and its activity is the PHB heal activity aimed at another creature; Vitality Surge is left out.
- PHB 3.0.0 shapes: Lay on Hands' Remove Poison id `K6UeXQwTyDHWvis8`, Natural Recovery's "Recover Spell Slots" (activation `shortRest`) apart from "Cast Spell", Arcane Recovery's item use refund, Defensive Tactics' single activity, Vow of Enmity's effect, Eldritch Strike's "Struck" effect, every smite and strike spell's activities and effects. Spellfire Flare's blast count (one per slot level) and Djinni's Escape (until the end of your next turn) match the HoF text.

# Foundry checklist

For the owner, in the `dfv` world. Each line: try it as GM and as a player who owns the character, once on a plain dnd5e card and once with RSR quick rolls on. Tick the four boxes in your head: GM plain, GM RSR, player plain, player RSR. Lines marked with a finding number show the old behaviour until that finding is fixed.

## Before anything

- [ ] Ctrl+F5, then F12 shows `Initializing Handy Haversack v1.1.0` (v1.2.0 after R0).
- [ ] The settings menu shows the new settings in the Barbarian, Paladin, Ranger, Rogue, Wizard, Cleric and Druid, Feats and Areas tabs. Export, then import the file back: nothing reported as skipped.
- [ ] In an older world the new Condition Rules (eight) and Turn Prompts (six) arrive ticked once; untick one, reload, it stays unticked.

## 1.1.1 Marks and chips

- [ ] Vow of Enmity: target one creature within 30 ft, use the feature. The creature shows the vow; the paladin's attacks on it have the Advantage chip, another character's don't. Out of range or no target: refused with nothing spent. Vow a second creature: the first vow ends.
- [ ] Feinting Attack: target a creature within 5 ft, use it. Attack it: Advantage chip, then on a hit the Maneuver button adds the die with nothing spent. Watch for a separate damage card from the feint itself (B4).
- [ ] Multiattack Defense: GM hits a Hunter with Defensive Tactics. The attacker's next attack on the Hunter that turn has Disadvantage, its attack on someone else doesn't. Next round hit the Hunter again: a new mark should appear (B2). Set the option to Escape the Horde: no mark.
- [ ] Defensive Tactics and Hunter's Prey options: asked when the item is added and after a rest, dropdown on the Details tab.
- [ ] Clairvoyant Combatant: after a failed save, the warlock has Advantage against the creature, the creature has Disadvantage against the warlock only.
- [ ] Grappler: grapple a creature, attack it: Advantage chip. Someone else attacking it gets none.
- [ ] Assassinate: round 1, attack a creature later in initiative: Advantage. One that has acted: none.
- [ ] Psychic Defenses: a save against a Charmed or Frightened effect has Advantage.
- [ ] Eldritch Strike: hit with a weapon while results show, then cast a save spell on the creature: Disadvantage chip, used up after one save. With Attack Roll Visibility "none" for players, a button under the attack places the mark instead.

## 1.1.2 Damage parts

- [ ] Two-Weapon Fighting: off-hand attack with a Light weapon, damage dialog shows the chip and the modifier is in the roll. Negative modifier: no chip.
- [ ] Crossbow Expert: off-hand hand crossbow attack without the fighting style adds the modifier.
- [ ] Surprising Strikes: round 1 Sneak Attack shows `+ Rogue level`; round 2 doesn't. Cunning Strike that spends every die still rolls the level.
- [ ] Empowered Evocation: first damage roll of a Wizard Evocation spell has the Int chip; Scorching Ray's second ray doesn't.
- [ ] Spellfire Flare: next blast button, count equals the slot level.

## 1.1.3 Paladin auras

- [ ] Aura of Devotion: allies within 10 ft get the marker with Charmed immunity. Apply Charmed: refused with an Apply anyway line; Apply anyway works.
- [ ] Aura of Warding: marker gives Necrotic, Psychic and Radiant resistance; damage of those types is halved.
- [ ] Aura of Elemental Shielding: pick Fire in the dropdown on the feature's Details tab (or when asked on adding it); allies in the aura resist fire only. Switch to Cold: the markers follow.
- [ ] Aura of Alacrity (combat started): an ally walking into the aura gets +10 ft until the end of its next turn, once per turn. Same ally next round: gets it again (B3). Starting its turn inside also grants it. An ally dragged straight through the aura and out the other side gets it too (R3).

## 1.1.4 Sheet upkeep

- [ ] Lay on Hands Remove Poison: target a poisoned ally (owned and unowned by the player), use it: Poisoned comes off, 5 points spent. No target: cures the paladin. Two targets: refused, nothing spent.
- [ ] Mindless Rage: start Rage while Frightened: Frightened ends and an immunity effect appears. Apply Frightened during Rage: refused with Apply anyway. End Rage: the immunity effect goes.
- [ ] Vitality of the Tree: give an ally Life-Giving Force temporary hit points, end Rage: they go to 0 with a notice. A larger grant from something else first: they stay.
- [ ] Arcane Recovery: spend slots, short rest, use it: the picker shows only expended levels 1 to 5, Recover is greyed out over the budget, slots come back with a chat line. Close the picker: the use comes back. Nothing expended: refused, nothing spent.
- [ ] Natural Recovery: same picker from "Recover Spell Slots"; "Cast Spell" opens no picker.

## 1.1.5 Smite and strike spells

- [ ] Smite icon on a melee hit lists Divine Smite and each prepared smite spell with a slot. Unprepared smites don't show. Picking a spell switches the slot rows and dice.
- [ ] Divine Smite with the Fiend or Undead box, free use, spell slot and pact slot: dice and spend as before 1.1.5.
- [ ] Searing, Shining, Blinding Smite: dice in the hit, effect placed on the creature hit with no save. Concentration spells end the oldest concentration when at the limit, as the picker warned.
- [ ] Thunderous, Wrathful, Staggering, Banishing Smite: save card posted (setting off) or GM rolls (`smiteAutoSaves` on). Failure: pushed 10 ft and Prone, Frightened, Stunned until the end of the paladin's next turn, banished. Reroll a failure to a success with Heroic Inspiration: the outcome comes off.
- [ ] Banishing Smite on a creature that drops from 70 to 40 HP: the save waits and, once the damage card is applied, it is banished (R9). Above 50 after the damage: not banished and the paladin's concentration ends (N5). The GM note's button banishes, which begins it again, or brings back, which ends it.
- [ ] Ensnaring Strike on any weapon hit (not Unarmed Strike): a Large target saves with Advantage. Success ends the concentration. Failure, then reroll to success: check the concentration ends too (B5).
- [ ] Hail of Thorns on a ranged weapon hit: save card names the target and creatures within 5 ft; with `strikeAutoSaves` the GM rolls the saves and the damage halves on a success.
- [ ] One smite or strike spell per turn in combat, shared between both icons.
- [ ] Elemental Smite (HoF Genie paladin with the PHB Channel Divinity): the dropdown should appear after Divine Smite (B1). Each option: Crush places Grappled and Restrained, Escape gives the paladin the form until the end of its next turn, Fury adds 2d4 fire and hits a second targeted creature within 30 ft, Surge saves for the target and targeted creatures within 10 ft.
- [ ] Turn prompts: Blinding and Wrathful at the target's turn end, Ensnaring damage at its turn start. A success on Searing, Blinding or Wrathful's prompt save ends the effect; with `turnPromptsEndOnSave` off it stays.

## 1.2.0 Movement and entering areas

Run these on a square grid, then repeat two of them on a gridless scene (R2).

- [ ] A player drags their token into Moonbeam, Cloudkill, Spirit Guardians, Black Tentacles, Cloud of Daggers, Wall of Thorns, Insect Plague, Web, Sleet Storm, Storm of Radiance: one entry prompt each. Dragging through and out the other side in one move also prompts.
- [ ] Leave and re-enter on the same turn: no second prompt. End the turn inside a once-per-turn area after entering: no turn-end prompt. Wall of Fire: entering prompts, ending the turn there prompts again.
- [ ] The Spirit Guardians caster walks up to two enemies: one prompt naming both (N2), none for allies.
- [ ] Ctrl+Z on the move: the prompt is crossed out and its button refused. Move again into the area: a new prompt.
- [ ] Thunderous Smite pushes a creature into Moonbeam: entry prompt.
- [ ] Misty Step (teleport) over an area without landing in it: no prompt.
- [ ] Setting `turnPromptsOnEnter` off: no entry prompts, and an old entry prompt's button is refused.
- [ ] A hidden enemy reached by Spirit Guardians: the prompt goes to the GM only.

# Foundry run, 2026-11-23 (Claude in the app's browser)

Run in the `dfv` world: Foundry v14 build 369, dnd5e 6.1.1, RSR 6.0.5 (activity quick rolls on), PHB 3.0.0 items, Attack Roll Visibility "none", Challenge Visibility "player". The repo's `module.json`, `scripts`, `styles` and `lang` were copied into the installed module first. The browser was Player4 (a GM user). The active GM was the owner's Gamemaster window, so every GM query ran there and its console was not visible to me. To load the copied files there, I sent Foundry's world `reload` socket once at the start, which reloaded the owner's open Foundry windows.

Test data: throwaway characters built from the PHB 3.0.0 and Heroes of Faerûn packs (QOL12 Paladin 17, Hunter 9, Fighter 10 Battle Master, Rogue 9, Warlock 10, Wizard 13, Barbarian 6, Druid 6), tokens named QOL12 on the QOL Test scene with monsters from the earlier run's QOL actors, and a scratch combat. Rolls, targeting and feature uses were started from the console; module buttons were clicked in the page. The characters were built without dnd5e's advancement: spell `sourceClass`, slots, uses, walking speed and attack bonuses were set by hand. Between casts I cleared turn flags (`divineSmiteTurn`), refilled slots and changed save bonuses and hit points, and many smites were cast on another creature's turn. "Plain" means a usage card with RSR's activity quick roll turned off and the roll made from the card, "RSR" means the same with quick rolls on.

Combinations: GM plain, GM RSR, player plain, player RSR. Each line below says which ones ran.

## Results

| Checklist line | Result | Ran | Notes |
|---|---|---|---|
| Ctrl+F5 and the console line | pass | GM | `crowleys-qol \| Initializing Handy Haversack v1.1.0` (still 1.1.0 until R0). The new GM queries (`featureMark`, `smiteEffect`, `smiteSave`, `smiteAreaSaves`, `layOnHandsPoison`) are registered, and the owner's Gamemaster window answered a forged `featureMark` with `false`, so it runs the new code too. |
| Settings menu tabs, export and import | pass | GM | The new settings show in Barbarian (2), Paladin (8), Ranger (2), Rogue (1), Wizard (2), Cleric and Druid (1), Feats (2) and Areas and Turn Prompts (2). `exportData()` gave 99 settings; `readImport()` of that file skipped nothing. I did not apply the import, to leave the world's setting documents alone. |
| New Condition Rules and Turn Prompts arrive ticked once | pass (in part) | GM | The world already holds `chipRulesAdded`, `smitePromptsAdded` and `movePromptsAdded` set, with all eight new rules and all six new prompts ticked. The "untick, reload, stays unticked" half passed later, with Player4 as the active GM (see the player pass section). |
| Vow of Enmity | pass | GM RSR | Goblin 10 ft away got the vow mark, Channel Divinity 3 to 2. The paladin's attack had `vowOfEnmity` Advantage, the fighter's attack on the same goblin had none. The Mage 50 ft away: refused, "Nothing was spent", Channel Divinity unchanged. No target: refused, unchanged. A second vow on Goblin B removed the first. |
| Feinting Attack | pass (B4 fixed) | GM plain, GM RSR | The feint spends one Superiority Die, places the mark and posts no damage roll or dialog, on plain and on RSR. The attack had `feintingAttack` Advantage and used up the mark. On the hit, the icon reads "add the Superiority Die you spent on the feint", adds `1d10[Feinting Attack]` and spends nothing. |
| Aura of Devotion | pass | GM | Fighter 5 ft from the paladin got "In Aura of Devotion" with Charmed immunity. `toggleStatusEffect("charmed")` was refused with the chat line; Apply anyway gave Charmed and lifted the immunity, and the line now says "Applied anyway by Player4". |
| Aura of Warding | pass | GM | 10 necrotic took 5 hit points, 10 slashing took 10. |
| Aura of Elemental Shielding | **fail** | GM | See F1 below: allies always resist all five types. |
| Multiattack Defense | pass (B2 fixed) | GM plain | Round 1: Goblin A hit the Hunter (19 against AC 13), the active GM placed the mark on the goblin; its next attack on the Hunter had `multiattackDefense` Disadvantage, its attack on the fighter none. At its turn end the mark stayed with `duration.expired`. Round 2: a new hit placed a new live mark, and the next attack had Disadvantage again. With the option set to Escape the Horde a hit placed nothing. |
| Defensive Tactics and Hunter's Prey options | pass | GM | Adding both items asked both questions; the answers were saved as `defensiveTactics: multiattack` and `huntersPrey: colossus`. A short rest asked both again (two dialogs, as N9 says), Cancel kept the choices. The Details tab shows the "Defensive Tactics option" dropdown with the saved value. |
| Clairvoyant Combatant | pass | GM plain | Applied from the card's effects tray to Goblin B. The warlock's attack on it had `clairvoyantCombatant` Advantage; the goblin's attack on the warlock had Disadvantage, its attack on the fighter none. The save itself was not rolled (the tray applies the effect either way). |
| Grappler | pass | GM plain | Goblin B grappled through the PHB Unarmed Strike's Grapple/Shove activity and the tray. The fighter's attack had `grappler` Advantage; the paladin's attack on it had no grappler chip. |
| Assassinate | pass | GM plain | Round 1, the rogue's turn: the attack on Goblin A (later in initiative) had `assassinate` Advantage, the attack on the Captain (acted first) had none. |
| Psychic Defenses | pass | GM RSR | The druid's Charm Person on the warlock; the save rolled from the card had `psychicDefenses` Advantage. Frightened was not tried. |
| Eldritch Strike | pass (GM) | GM plain | A shortsword hit (20 against 15) placed "Eldritch Strike: QOL12 Goblin A" on the fighter. The goblin's save from the fighter's Toll the Dead card had `eldritchStrike` Disadvantage; a second save from the same card had none. The player button half is in the player pass below. |
| Surprising Strikes | pass | GM plain | Round 1: Sneak Attack offered `5d6 + 9` and rolled `5d6[Sneak Attack] + 9[Sneak Attack]` with `surprising: 9`. With the rogue at level 14, Withdraw plus Knock Out left 0d6 and the roll was `14[Sneak Attack]`. Round 2 is in the next table rows. |
| Surprising Strikes, round 2 | pass | GM plain | Round 2: the button offered `7d6` with no level added. |
| Two-Weapon Fighting | pass | GM plain | Off-hand shortsword damage: the dialog shows the "Two-Weapon Fighting +3" chip and the formula `1d6 + 3`; with the dialog skipped the roll is also `1d6 + 3` with the reason saved. At Str and Dex 8 the roll is `1d6 - 1` with no chip. |
| Crossbow Expert | pass | GM plain | With the Two-Weapon Fighting feat removed, off-hand hand crossbow damage is `1d6 + 3` with a `crossbowExpert` reason; main hand has no reason. With both feats only the Two-Weapon Fighting reason appears, so the modifier is added once. |
| Empowered Evocation | **fail** | GM RSR | The first Scorching Ray damage has the Int chip (`2d6 + 3`). The second ray, rolled from the module's next-ray button, also got `2d6 + 3` with the `empoweredEvocation` reason. See F2. |
| Spellfire Flare | pass | GM RSR | Cast at level 2: the first blast rolled with the card, the button said "1 of 2 left", one click rolled the second and the button went away. |
| Aura of Alacrity | pass (B3, R3 fixed) | GM | The test actors needed a walking speed first (they had none, so +10 showed nothing). Starting its turn 5 ft from the paladin gave the Hunter "Aura of Alacrity (QOL12 Paladin)" (`movement.bonus` +10, 2 turns, walk 30 to 40). On Goblin A's turn the druid walked in: granted for 1 turn. Out and back in on the same turn: the same effect, not touched again. The barbarian dragged in one straight move from 20 ft on one side to 20 ft on the other got it (the recorded path passed through the aura). Round 3: the druid's earlier grant had run out (`expired: true`, walk 30); walking in again set `expired: false` and walk 40. |
| Lay on Hands: Remove Poison | pass (GM) | GM RSR | Hunter targeted and Poisoned: cured, pool 85 to 80. Hunter and fighter targeted: refused, pool unchanged. No target with the paladin Poisoned: the paladin cured, pool 75. The player half (an ally the player doesn't own) is in the player pass. |
| Mindless Rage | pass | GM | Rage started while Frightened: Frightened ended and "Mindless Rage" appeared with Charmed and Frightened immunity. Frightened applied during Rage: refused with the Apply anyway line. Rage ended: the immunity effect went. The Rage effect was created as the effects tray's copy from the console, because the Rage card's tray Apply did nothing when clicked from the console (no error; not looked into further). |
| Vitality of the Tree | pass on plain, **fail on RSR** | GM plain, GM RSR | Plain: the dnd5e damage tray's Apply gave the fighter 10 temporary hit points with `lifeGiving` set; a larger grant of 20 on the Hunter dropped its flag; ending Rage set the fighter to 0 and left the Hunter at 20. No chat line appeared on my side (the notice goes to the GM's screen, which I couldn't see). RSR: see F3. |
| Arcane Recovery | pass | GM | All slots full: refused, nothing spent, no card. With levels 1, 2, 3 and 6 expended, the picker listed levels 1 to 3 only, "Up to 7 levels". 9 chosen: Restore greyed out. 7 chosen: restored 2 × 1st, 1 × 2nd, 1 × 3rd with a chat line, the use spent, level 6 untouched. Cancel gave the use back (0 during the picker, 1 after). |
| Natural Recovery | pass | GM | "Recover Spell Slots" opened the same picker, "Up to 3 levels" for Druid 6. "Cast Spell" opened none. |
| Smite picker | pass | GM RSR | Under a longsword hit the Smite button lists Divine Smite and the seven smite spells. With Wrathful Smite unprepared it is left out. Picking Searing Smite switches the rows to its slots with `1d6` to `5d6`. |
| Divine Smite | pass (free use, slot, Fiend or Undead box) | GM RSR | The Divine Smite spell given a 1/long rest use: "Free (Paladin's Smite)" listed first; free use with the box rolled `3d8[Divine Smite]`, spent the use and no slot. A second hit on the same turn had no Smite button. Pact slots not tried (no warlock paladin). Note: the free row reads the Divine Smite spell's own uses. My paladin was built without advancement, so whether a real PHB paladin's Divine Smite carries that use was not checked. |
| Searing, Shining, Blinding Smite | pass | GM RSR | Searing placed "Seared", Shining (level 3, `3d6`) placed "Shining" and began concentration, Blinding (`3d8`) placed Blinded. No save card for any. Each copy lasts 60 seconds (R5). Casting Banishing Smite later ended the Shining concentration and removed "Shining" from the Captain. I did not read the picker's "ends concentration" hint text. |
| Thunderous, Wrathful, Staggering, Banishing Smite | pass | GM RSR, card and GM-rolled | Thunderous (card): the save from the card failed, Goblin B pushed 2000 to 2200 and Prone. Wrathful (card) on the fighter: Frightened on a failure. Staggering (`smiteAutoSaves` on): the GM rolled, Stunned until the paladin's turn end. Reroll to a success: Stroke of Luck turned the fighter's failed Wrathful save into 22 and Frightened came off, outcome "rerolled". Heroic Inspiration rerolled the d20 too (15 to 3, still a failure), so its success case was not seen; it runs the same `updateChatMessage` path. |
| Banishing Smite (R9, N5) | pass in part here; R9 and N5 pass in the active-GM rerun below | GM RSR | Ogre at 70 HP, failed save: outcome "waiting" and the GM note "banished when this hit's damage is applied, if that brings it to 50 or fewer". Applying the 38 damage with RSR's button took it to 32 but nothing changed: see F5. The note's Banish anyway placed "Banished" and kept concentration; Bring back removed it and ended concentration; Banish anyway again began concentration again. Ogre already at 32 HP: failed save, banished at once with the note "failed the save at 32 Hit Points and is banished". On a successful save the outcome is "saved" and the paladin keeps concentrating on the spell (see F6). |
| Ensnaring Strike (B5) | pass (B5 fixed) | GM RSR | The ranger's icon offers only Ensnaring Strike on a melee hit. The Large Ogre's save had `ensnaringLarge` Advantage; its success ended the concentration. The fighter failed (Restrained), Stroke of Luck made it 18: Restrained came off and the ranger's concentration ended. RSR also quick-rolled the save card's `1d6` damage when the card was posted. |
| Hail of Thorns | pass | GM RSR, `strikeAutoSaves` on | Shortbow hit on Goblin B: the save card named Goblin B, the paladin, the fighter and the Ogre (all within 5 ft); the GM rolled all four Dex saves and RSR rolled the `1d10` once. Half damage on a success is left to dnd5e's tray and was not checked. |
| One smite or strike spell per turn | pass (paladin) | GM RSR | After a smite the next hit that turn had no Smite button. Sharing the flag between both icons on one actor was not tried (no character with both). |
| Elemental Smite (B1) | pass (B1 fixed) | GM RSR, `smiteAutoSaves` on | With PHB 3.0.0's `channel-divinity-paladin` the dropdown lists Crush, Escape, Fury and Surge. Crush: "Crushed (Grappled & Restrained)" on the target, Channel Divinity 3 to 2. Escape: "Semi-Incorporeal Form" on the paladin, 2 turns to turnEnd. Fury: `2d4[Efreeti's Fury]` in the hit and a separate damage card at the second targeted creature (the Captain, 15 ft away), Channel Divinity spent. Surge: the GM rolled Str saves for the target and the Ogre within 10 ft (the Captain at 15 ft left out); both failed, pushed 15 ft and Prone. |
| Smite turn prompts | pass, **with F4** | GM | Captain's turn start: Searing prompt. Its turn end: Blinding and Wrathful prompts, whispered to the GMs and the paladin's owner. Blinding's "Post the save" card, save 44: Blinded removed. With `turnPromptsEndOnSave` off, Wrathful's save 41 left Frightened on. Goblin A's turn start: Ensnaring damage prompt. But the Hunter got one too at its own turn start: see F4. |
| Entering an area, each spell | pass (GM-moved only) | GM | Each area was cast with the real `activity.use()`; only dnd5e's placement step (`TemplatePlacement.place`) was stubbed in my tab to return a fixed spot. Goblin B walking in got one prompt each for Moonbeam, Cloudkill, Evard's Black Tentacles, Cloud of Daggers ("Roll the damage"), Insect Plague, Web, Sleet Storm, Jallarzi's Storm of Radiance and Wall of Thorns (walked through it). Spirit Guardians below. Goblin A walking straight through Moonbeam and out the other side got one prompt. |
| Leave and re-enter, once per turn, Wall of Fire | pass | GM | Goblin A re-entering Moonbeam on the same turn: no second prompt. The Mage entering Moonbeam on its own turn and ending it there: no turn-end prompt. The fighter walking into Wall of Fire: an entry prompt, then at its turn end "ends its turn in or within 10 feet of ... Wall of Fire". |
| Spirit Guardians caster walking up (N2) | pass | GM | The wizard's one move reached six enemies: one prompt naming all of them. No ally was newly reached on either walk, so the ally filter was not exercised (the druid stood within 15 ft before the move started). Two of the six were tokens from the 1.1.0 run standing on the scene outside any combat; the spell's text covers them, so this is expected. |
| Ctrl+Z on the move | pass | GM | `revertRecordedMovement()` (what Ctrl+Z calls, here for the whole turn's record): the prompt became "Taken back: QOL12 Captain's move was undone." with no button. Walking in again: a new prompt. |
| Thunderous Smite pushes into Moonbeam | pass | GM RSR | The GM-rolled save failed, Goblin A pushed from 800 to 1000 into Moonbeam: entry prompt. |
| Misty Step style teleport over an area | pass | GM | A `blink` move from one side of Moonbeam to the other: no prompt. A `blink` landing inside: a prompt, as entering. |
| `turnPromptsOnEnter` off | pass | GM | The Captain walking in: no prompt. Pressing an older entry prompt's button: refused with "That prompt was already used, its setting is off...". |
| Hidden enemy reached by Spirit Guardians | pass | GM | With QOL12 Mage hidden, the prompt naming it was whispered to Gamemaster, Player3 and Player4 (all GM users); Player5, who owns the wizard, was left out. |
| Gridless scene (R2) | pass (R2 fixed) | GM | A scratch gridless scene with its own started combat, not viewed by the owner's GM window. Goblin G dragged in one straight line through Moonbeam (Foundry gave the move one waypoint, the end): entry prompt. The wizard walking Spirit Guardians up to it: "moved Spirit Guardians onto QOL12 Goblin G". |

## Player pass and the active-GM reruns

Partway through, every other Foundry window disconnected (the owner's Gamemaster window included). I then ran two tabs: Player5 (owns the QOL12 characters, Attack Roll Visibility "none") and Player4, which became the active GM, so its console was visible from then on.

| Checklist line | Result | Ran | Notes |
|---|---|---|---|
| Vow of Enmity as a player | pass | player RSR | Goblin A (not owned): the GM placed the vow through `featureMark`, Channel Divinity spent, and the paladin's older vow on Goblin B ended (N6). |
| Lay on Hands as a player | pass | player RSR | The QOL Test Ranger (owned by Player2 and Player3, not Player5), Poisoned: cured through `layOnHandsPoison`, pool 75 to 70. The owned fighter: cured, 70 to 65. |
| Eldritch Strike button | pass | player plain | The attack's hit was hidden from the player: the button "click if the GM says this attack hit QOL12 Goblin A" appeared; clicking it placed the mark on the fighter and the button went. As GM the mark is placed with no button. |
| Smite spells as a player | pass | player RSR | Searing Smite on Goblin A placed "Seared" through `smiteEffect`. Thunderous Smite with `smiteAutoSaves` on: the GM rolled the save (-3), Goblin A pushed and Prone. My first two player attempts seemed to stop after the dice; they were waiting on Dice So Nice while the player tab was a background tab, and finished once it came to the front. |
| Banishing Smite R9, rerun as active GM | logic passes when the hook gets the damage message; not on RSR cards (F5) | GM, damage through `applyDamage()` with the damage message | Ogre at 70: failed save, "waiting"; 27 damage applied on the active GM's browser took it to 43: "Banished", note "this hit's damage brought QOL12 Ogre to 43 Hit Points, so it is banished". Ogre at 300: 27 damage left 273: "tooHealthy", concentration ended, note "Banish anyway begins it again" (N5). |
| New Condition Rules stay unticked | pass | GM (active) | With Player4 the active GM, Grappler (Condition Rules) and Web (Turn Prompts) were unticked and the tab reloaded: both stayed unticked. Both were ticked again afterwards. |
| Push onto an occupied square | not a Haversack bug | GM | Thunderous Smite from 800 with the Captain at 1000: `pushToken()` stopped at 900 as designed (`pushedTo` 900), then Sequencer (`sequencer.js` `updateDocument`, an animation module's push) moved the goblin on to 1000, onto the Captain. A direct `pushToken()` call moved it once. |

Combinations not run: most "player plain" cases, any entering move made from a player's browser (every move came from the GM tab), dnd5e's own damage tray clicked for R9 (I called `applyDamage()` with the message, as the tray does), Divine Smite with a pact slot, the shared once-per-turn flag on a character with both icons, a Heroic Inspiration reroll that turns into a success, Psychic Defenses against Frightened, half damage on Hail of Thorns successes, and the Vitality of the Tree notice on the GM's screen. The "Gap pass (2026-11-23)" section at the end of this file ran these; the entering move was made from the player's console instead of a real drag.

## Findings from the Foundry run

**F1. Aura of Elemental Shielding always grants all five resistances** (bug)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). The type is now an item flag picked from a dropdown on the Details tab, asked when the feature is added and after a rest (owner's choice).
`aura-marker.js:132` (`shieldTypes()`) counts every effect on the feature that isn't `disabled`. The HoF item's five shielding effects belong to its "Apply Resistance" activity, and dnd5e forces `disabled = false` on every effect linked to an activity (`prepareBaseData()`, dnd5e.mjs 7093: `if ( this.isOnActivity ) this.parent.transfer = this.parent.disabled = false`). Turning four of them off on the sheet changes the stored data but not `effect.disabled`, so allies get Acid, Cold, Fire, Lightning and Thunder resistance whatever the paladin picks. The checklist's "enable Fire Shielding, switch to Cold" can't be done. The pick needs another source, such as a feature option like Hunter's Prey, or the effect the paladin last applied from the activity.

**F2. Empowered Evocation is added to every roll of a cast** (bug)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). `empoweredAlready()` reads the rolls of the damage messages.
`damage-dice.js:45-49` (`empoweredAlready()`): `cast.getAssociatedRolls("damage")` returns chat messages, and the code reads `roll.options` on each message, which is undefined, so it never finds the earlier roll. Scorching Ray's second ray (from the next-ray button) got `2d6 + 3` with the `empoweredEvocation` reason, as did the first. It needs `messages.flatMap(message => message.rolls)`. The smoke stub probably returns rolls there.

**F3. Life-Giving Force isn't recorded when RSR applies the temporary hit points** (bug with RSR)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). `preUpdateActor` matches the new amount to a Life-Giving Force roll in the last 20 messages.
RSR's "apply temporary hit points" and "apply healing" buttons on a temphp roll call `actor.applyTempHP()` (rsreforged `src/utils/chat.js` 1340-1353), not `applyDamage()`, so `dnd5e.preApplyDamage` never fires and `lifeGiving` is never set. Those temporary hit points then outlast the Rage. dnd5e's own damage tray works. A `preUpdateActor` check on the temporary hit point change, tied to a Life-Giving Force message, could cover RSR.

**F4. Ensnaring Strike's damage prompt also goes to the ranger** (bug)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). `fromEffect()` skips Concentrating effects.
`turn-prompts.js:235-246` (`fromEffect()`) takes any effect whose `sourceItem()` is the spell. The ranger's own "Concentrating: Ensnaring Strike" effect matches, so at the start of each of the ranger's turns a prompt says "QOL12 Hunter starts its turn Restrained by QOL12 Hunter's Ensnaring Strike". Searing, Blinding and Wrathful are not concentration spells in PHB 3.0.0, so only Ensnaring shows it. Skipping concentration effects (or the caster) there fixes it.

**F5. With RSR, Banishing Smite's automatic check after the damage never runs** (risk)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). The active GM's browser also checks on `updateActor`, using the hit points dnd5e puts in `options.dnd5e.hp`, so RSR's buttons and other browsers count. The first drop after the failed save counts as the hit's damage.
R9's check listens to `dnd5e.applyDamage` on the active GM's browser and needs `options.originatingMessage`. RSR's apply buttons pass only `{ multiplier }` (`_getApplyDamageOptions()`, chat.js 1386-1397), so damage applied with RSR's buttons, which the owner's world uses, is never matched, and damage applied from a player's or another GM's browser isn't heard at all (as the code comment says). Through dnd5e's tray on the active GM's browser it works. The GM note's Banish anyway still covers it by hand.

**F6. A successful save against Banishing Smite keeps the paladin concentrating** (nit)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). Banishing Smite has `endsOnSave`, so a success (or a reroll to one) ends the concentration.
The outcome is "saved" and nothing ends the concentration, the same situation N5 fixed for the too-healthy case.

**F7. Push is recorded as the creature's own walk** (risk)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). `displace()` moves the token with `TokenDocument#move()` and action `displace`, for every caller of `pushToken()` and `pushBack()`. Check in Foundry that a push still slides (it passes `speedMultiplier: 1`) and shows as `displace` in the movement record.
`pushToken()` (`weapon-masteries.js:686`) sends `action: "displace"` in the update, but v14's TokenDocument has no `action` field (it is `movementAction`), so the key is dropped and every push is recorded as `walk`. Seen: the push shows as `walk` in the creature's movement record. Inferred, not tried: its owner's Ctrl+Z could undo it, and a walking move can be stopped by a hostile token in the way. Entry prompts still fire. The same applies to every caller (Push, Forceful Blow, Repelling Blast, Crusher, Open Hand, Thunderous Smite, Marid's Surge). In v14 a forced move goes through the movement options: `token.move([{ x, y, action: "blink" }])` was recorded as `blink` in my tests, so `"displace"` there should work too (not tried).

**F8. "Applied anyway" conditions can't be removed from the token HUD** (nit, since 0.9.5)
**Fixed 2026-11-23** (How and Why 7zzm, not checked in Foundry again yet). The recreated effect keeps the condition's fixed id when it was that condition alone. Check: Apply anyway on a refused Charmed, then turn Charmed off from the token HUD.
`onApplyAnyway()` creates the Charmed (or Frightened) effect without the status's static id, and core's `toggleStatusEffect()` looks only for that id, so turning it off from the HUD does nothing. Deleting the effect on the sheet works.

**F9. Notes on test conditions** (not module bugs)
Foundry's own token animation threw `Cannot set properties of undefined (setting 'last')` twice on my tab, after which that tab's moves failed until a reload. RSR quick-rolls the damage of save cards the module posts (Ensnaring Strike's `1d6`, Toll the Dead), as it does for any card. Some other module adds a "thinking" status to tokens in combat.

## Recheck of F1 to F8 (2026-11-23, later the same day)

Run in the same `dfv` world with the repo's `module.json`, `scripts` and `lang` copied into the installed module first; console `Initializing Handy Haversack v1.1.0`. The browser was Player4, which was the active GM, so every GM query ran in the tab I could see. Test data: throwaway actors named QOL13 (paladin, ally, wizard, barbarian, smiter, ranger) and three extra tokens on QOL Test. Rolls and casts were started from the console (RSR quick rolls on, its cast dialog clicked); module buttons and RSR's apply buttons were clicked in the page. The token HUD would not open in this pane, so F8's last step called `actor.toggleStatusEffect("charmed", { active: false })`, which is what the HUD calls.

- F1: **pass.** Adding Aura of Elemental Shielding asked for the type. Fire gave the ally only Fire resistance, and the Details tab dropdown switched it to Cold only (effect "In Aura of Elemental Shielding: Cold", `traits.dr` = cold).
- F2: **pass.** Scorching Ray at level 2: first ray `2d6 + 3` with the `empoweredEvocation` reason, second ray from the next-ray button `2d6` with no reason.
- F3: **pass.** Life-Giving Force on the ally, then RSR's apply-temp button: 6 temporary hit points with flag `lifeGiving` `{ by }`. Deleting the Rage effect set the temporary hit points to 0 and cleared the flag.
- F4: **pass.** Ranger's Ensnaring Strike failed save: Goblin got Restrained ("Ensnared"), the ranger kept concentration. At the ranger's own turn start no prompt. At the goblin's turn start the whispered prompt "starts its turn Restrained by QOL13 Ranger's Ensnaring Strike".
- F5: **pass.** Paladin 9, Banishing Smite on an Ogre at 68 HP, failed save: "waiting". Damage from another message through `applyDamage()` with that message as `originatingMessage` (as dnd5e's tray passes) left the entry "waiting". RSR's apply button with only the hit's slashing 9 took it from 65 to 56: outcome `tooHealthy`, concentration ended, note with Banish anyway. A second cast at 56 HP, failed save, then RSR's total-damage button (7 + 29): 20 HP, outcome `banished`, "Banished" on the Ogre, concentration kept.
- F6: **pass.** Banishing Smite with a Charisma save of 42: outcome `savedEnded` and the paladin's "Concentrating" effect was gone.
- F7: **fail on the slide, pass on the record.** With a started combat in view, `TokenDocument#move({ action: "displace" })` is recorded as `displace`, not `walk`. But the token jumps: sampling `token.object.x` every 25 ms went 1700, 1700, 2300 (a push of 600 px). `speedMultiplier: 1`, no animation option and `movementSpeed: 6` all jumped, while a plain `token.update({ x })` in the same tab slid over about 1.5 s. Core's `displace` action has `teleport: true` and `visualize: false` (`CONFIG.Token.movement.actions.displace`), and teleports are not animated. So `displace()` in `weapon-masteries.js:692-696` fixes the record and loses the slide. A non-teleport action such as `fall` (`teleport: false`, `measure: false`) might keep both; not tried. The push also moved 6 spaces for `pushToken(att, gob, 10)`, so the third argument is not feet; I didn't look into that.
- F7, fixed again the same day: `displace()` now moves with action `fall` (How and Why 7zzm, "Pushes recorded as walks"). In Foundry a real `pushToken()` on QOL Zombie slid (y 800, 737, 675, 617, 600), the `moveToken` hook saw `fall/fall`, and `pushBack()` restored the spot. **Pass.** Side effect: the record says `fall`, not `displace`.
- F8: **pass** (HUD step called through `toggleStatusEffect`). Charmed on the ally in Aura of Devotion was refused with the Apply anyway line. Apply anyway created "Charmed" with the id `dnd5echarmed0000` (the condition's fixed id), and `toggleStatusEffect("charmed", { active: false })` removed it.

Side note, not a bug: RSR's damage card has one "full damage" button per damage type plus one on the total row. The first one on a card with a smite die applies only the weapon's damage.

Cleanup: deleted the six QOL13 actors, their tokens and the Goblin, Ogre and Goblin tokens I added, the scratch combat, and the 48 chat messages created since the run began. The owner's combat `nt5PlUQrmT3RptjE` is active and viewed again. Counts match the earlier snapshot: 81 actors, 14 tokens on QOL Test, 3 combats, 1 region. No effect naming QOL13 remains. I changed no world settings. My `ui.combat.initialize` call only changed this tab's viewed combat.

## Cleanup

Deleted: the eight QOL12 actors, their 13 tokens on QOL Test, the scratch gridless scene, both scratch combats, and the 40 chat messages Player4 and Player5 wrote. Removed the four setting documents my run created (`smiteAutoSaves`, `strikeAutoSaves`, `turnPromptsOnEnter`, `turnPromptsEndOnSave`), so they are back at their defaults; every other module, RSR and dnd5e world setting matches the snapshot taken before the run. The owner's combat `nt5PlUQrmT3RptjE` is active again. QOL Test is back to its 14 tokens and the one Cloud of Daggers region; the QOL Test Ranger I poisoned for the Lay on Hands test was cured by it. A later check found "Aura of Alacrity (QOL12 Paladin)" left on the old QOL Test Bard, Monk and Rogue (the paladin walked past them); those three effects were deleted, and no effect naming QOL12 remains on any actor. World counts match the snapshot: 81 actors, 442 items, 83 scenes.

The 39 chat messages that were in the world before the run, and the GM-written prompts, saves and notes from my run, were already gone when I cleaned up, while the owner's windows were disconnected. I didn't delete them.

## Gap pass (2026-11-23)

This pass filled the gaps the earlier runs listed under "Combinations not run": the player side on plain dnd5e cards, dnd5e's own damage tray, and a few single cases. It ran in the `dfv` world (Foundry v14 build 369, dnd5e 6.1.1, RSR 6.0.5, PHB 3.0.0 items) with the repo's `module.json`, `scripts`, `styles` and `lang` copied into the installed module first. The console showed `Initializing Handy Haversack v1.1.0`. No module code was changed.

**Setup.** Two tabs in the app's browser: Player4 (a GM user, the active GM when the run began) and Player5 (a player, role 1, owns the test characters, no GM rights). RSR's world setting "activity quick roll" was switched off for the whole run, so every card is a plain dnd5e card with the Attack and Damage buttons on the usage card. Test data: throwaway actors named QOL14 (Smiter: Paladin 5 / Warlock 2 class items with the Divine, Searing, Banishing, Ensnaring, Hail, Wrathful and Thunderous spells prepared, slots set by hand including a level 5 override; Rogue copied from the old QOL Test Rogue; Warlock with Psychic Defenses; Caster with Fear and Moonbeam; Barbarian 6 with Rage and Vitality of the Tree; an Ogre and four Goblins copied from the earlier run's monsters), their tokens on QOL Test, and a scratch combat on that scene (rounds advanced from the GM tab to reset the once-per-turn flag). The player tab started every roll and clicked every button on the cards with real mouse clicks. Setup, targeting and casting for the GM-side items used the console.

Labels in the table: **real** is a trusted mouse click on the page element (the tool's clicks arrive as real input events), **console** is a call from the console.

| Checklist line | Result | Ran | Notes |
|---|---|---|---|
| Sneak Attack, player | pass | Player5, plain, real | Rapier hit from the sheet's Inventory tab (the attack dialog, then Damage from the card, Critical Hit). The Sneak Attack button under the damage added `20d6[Sneak Attack]` (68) on the critical hit and set `sneakAttackTurn` to the combat, round and combatant. |
| Weapon mastery, player | pass | Player5, plain, real | The same Rapier attack showed the Vex button. One click placed "Vex (Weapon Mastery)" on the rogue, set `vexDone`, saved the GM's `undoNote` and turned the marker into an undo button. |
| Heroic Inspiration, player | pass | Player5, plain, real | A click rerolled the attack's d20 from 20 to 5 (the entry reads "20→5"), the roll total changed and the sheet's inspiration went off. |
| Smite icon, player | pass | Player5, plain, real | Under a Longsword hit the damage card showed two icons: the Smite icon (tooltip "Smite: cast one of Divine Smite, Searing Smite, Thunderous Smite, Wrathful Smite, Banishing Smite") and the ranger's strike icon. The picker listed the five smite spells and, for Banishing Smite, only the level 5 slot, `5d10`. |
| Banishing Smite with dnd5e's damage tray | pass | Player5 cast, Player4 GM, plain, real | The player cast Banishing Smite through the Smite icon (`5d10[Banishing Smite]` = 35 force on top of 9, slot 2 to 1, concentration begun, save card posted). In the GM tab the Ogre's Charisma save from the card (real click) was 11 against DC 14 and the entry read "waiting". Then dnd5e's own tray Apply (real click) took the 44 damage: Ogre 52 to 8, outcome `banished`, a "Banished" effect on the Ogre, the paladin's concentration kept, and the GM note "this hit's damage brought QOL14 Ogre to 8 Hit Points, so it is banished". |
| Divine Smite with a pact slot | pass | Player5, plain, real | With spell slots 1, 2 and 5 at 0, the picker listed Divine, Searing, Thunderous and Wrathful Smite (Banishing left out) and one slot row, "Pact slot, level 1 (2 left)", `2d8`. Cast: `2d8[Divine Smite]` = 12 radiant in the hit, pact 2 to 1, the other slots untouched. |
| One spell per turn across both icons | pass | Player5, plain, real | After Banishing Smite (Smite icon) the next hit that turn showed neither icon. In the next round both icons were back; Ensnaring Strike from the ranger icon (picker hint "Casting this ends your concentration on Concentrating: Banishing Smite", the Ogre's Banished effect went, slot 4 to 3) and the next hit that turn again showed neither icon. Both directions share `divineSmiteTurn`. |
| Heroic Inspiration reroll that turns a failed smite save into a success | pass, dice fixed | Player5, plain, real | The paladin hit the Rogue token and cast Wrathful Smite (`1d6` = 4); the rogue's player rolled the save from the card (real click, no dialog). To make the first roll a failure and the reroll a success I set `CONFIG.Dice.randomUniform` in that tab (first roll natural 1: total 3 against DC 14, outcome `effect`, Frightened on the rogue; reroll set to 18: total 20) and put the original function back afterwards. The Heroic Inspiration click (real) gave "1→18", spent the inspiration, changed the smite entry to `rerolled` (`failedWith: effect`) and removed Frightened. The state landed about five seconds after the click, so an early read showed the old values. |
| Psychic Defenses against Frightened | pass | Player5, plain, real | The GM cast Fear (console `use()`, the cast dialog's button clicked) at the Warlock, which owns the PHB Psychic Defenses item. The player's Save click on the card rolled with `psychicDefenses` Advantage (reason `PsychicAvoid`, two d20s, 18 kept and 10 dropped, total 20) and the card shows the "Psychic Defenses" chip. |
| Hail of Thorns half damage on a success | pass | Player5 cast, Player4 GM, plain, real | A Shortbow hit on Goblin 1 (the dialog's "Ogre next to you" disadvantage was cancelled by clicking Advantage) showed only the strike icon; Hail of Thorns at level 1. The card named Goblin 1, the Smiter, Goblin 2 and Goblin 3. The GM's Save click rolled all four: Goblin 2 passed (33, Dexterity save bonus +30 set by me), the other three failed against DC 14. After Damage from the card (`1d10` = 2 on the second roll; the first roll was 1) dnd5e's tray listed Goblin 1 -2, Smiter -2, Goblin 2 -1, Goblin 3 -2, and its Apply (real) left them at 8, 68, 9 and 8 hit points (from 10, 70, 10, 10). |
| Entering move by the player (Moonbeam) | pass for the prompt, real drag not run | Player5 console `token.move()`, Player4 GM | Moonbeam was cast from the Caster (console `use()`, Cast Spell clicked, area placement stubbed in my tab: `TemplatePlacement.prototype._place` returned a circle at 1300,800 radius 100 and was restored). In the player tab a real `left_click_drag` of the Rogue token did not move it, and neither did ArrowRight key presses (the tool's drag has no intermediate pointer moves; my first attempts were also blocked by a goblin on the next square, which I moved). I moved the token from Player5's console: (1000,800) to (1100,800) gave no prompt (outside), (1100,800) to (1200,800) gave "QOL14 Rogue moved into QOL14 Caster's Moonbeam. Post the save" with flags `turnPrompt` and `moved`, whispered to Gamemaster, Player3 and Player4 and not visible to Player5. At that moment the owner's Gamemaster window was the active GM and wrote the prompt, so the GM side ran there. |
| Vitality of the Tree notice on the GM's screen | pass, with an active-GM patch | Player4 GM, console for the Rage and the activity, tray Apply real | The Rage effect was a console copy of the item's effect (see the note on the tray below). Life-Giving Force (`activity.use()`, Roll clicked) gave the Warlock 7 temporary hit points through dnd5e's tray Apply (real click), with the flag `lifeGiving` `{ by: barbarian }`. The notice goes only to the active GM's browser, and an owner window took that role during the run (Gamemaster, then Player3 stayed online after the owner said they had closed their windows). So I patched `game.users.activeGM` in the Player4 tab only (an own-property getter, deleted afterwards) and deleted the Rage effect from the console: temporary hit points 7 to 0, flag cleared, and a blue info toast at the top of the screen read "QOL14 Barbarian's Rage ended: the temporary hit points QOL14 Warlock got from Life-Giving Force vanished." The toast is not a chat line. |

**Findings.** None (no G1). Every button did what its tooltip said and no step threw a visible error. The console buffer only keeps the newest messages and is full of other modules' deprecation warnings, so I did not watch it during the run; a filter for `crowleys` at the end returned nothing in either tab.

**Not run, and why.**
- A real drag of a token into the area. The automation's drag never produced a move, and the arrow keys did not either, so the entering move came from the player's console. The prompt, the whisper list and the player's side of the movement record are covered; the pointer-drag path (Foundry's own ruler and drag handling) is not.
- The Vitality of the Tree notice on the real active GM's screen. Another window (Player3) stayed the active GM, so the toast was seen on my tab with the patch described above.
- The Rage card's effects tray Apply for the barbarian. It applies to the card's saved targets (it put Rage on the Warlock when that token was targeted when the card was posted) and did nothing for a card with no targets and no controlled token. I put the Rage effect on from the console instead. This is dnd5e's tray behaviour for a self ability, not something the module touches, but it means the earlier note "the tray's Apply did nothing" has a cause: nothing was targeted or controlled.
- The Smite and strike icons with RSR quick rolls on, and the GM-rolled variants (`smiteAutoSaves`, `strikeAutoSaves`). The earlier runs covered those as GM; this pass stayed on plain cards.

**Other things seen.**
- The attack dialog shows an "Out of range" chip when a melee attack is aimed at a target more than 5 ft away, and the "Ogre next to you" chip on a ranged attack from beside an enemy. Both are the existing distance rules.
- The Hail of Thorns card includes the caster when the caster stands within 5 ft of the target, as before.
- The game paused itself once in the player tab and I unpaused it. The world was unpaused when I started and when I finished.
- The Player4 tab reloaded on its own while I was waiting for the owner's window to close (my console helpers were gone and the startup dialogs came back). The world data was intact.

**Cleanup.** Deleted the ten QOL14 actors, their ten tokens, the Moonbeam region, the scratch combat and the 33 chat messages created during the run. The rsreforged "activity quick roll" setting is back to true, and no setting document was created. The world clock had moved from 366 to 390 seconds with the scratch combat's rounds, so I set it back to 366. Compared with the snapshot taken at the start: the same 81 actors, 442 items, 83 scenes, 14 tokens and 1 region on QOL Test, the same 3 combats (the owner's `nt5PlUQrmT3RptjE` is active and viewed again in both tabs), the same per-actor effects, and all 488 world setting documents (same ids, keys and values). The world has 0 chat messages, as at the start.
