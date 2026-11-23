# Test pass 1.2.0: code review findings and Foundry checklist

Reviewed on 2026-11-22 against the repo at commit aa9b316 (1.1.1 to 1.2.0, `git log --oneline 3833675..HEAD`). No code was changed. Baseline `npm test` in `tools/`: 930 of 930 pass.

Checked against dnd5e 6.1.1 (`systems/dnd5e/dnd5e.mjs`), Foundry core build 369 (`resources/app/client` and `common`), Player's Handbook 3.0.0 and Heroes of Faerûn 2.0.1. The PHB and HoF packs were copied to the scratchpad and read with classic-level, so the item findings below come from the real items. Only PHB 3.0.0 item shapes were read; a world still holding PHB 2.2.0 items may differ. Nothing here was run in Foundry. Findings marked **(re-read)** were traced a second time against the source while this file was written.

**Status (2026-11-22):** B1 to B5 are fixed as part of 1.2.0 (How and Why 7zzj; `module.json` stays at 1.1.0 until release), and N11's `featureMark` smoke cases are added. The owner then picked R1 to R8 and N1 to N8, fixed too (How and Why 7zzk). R9 is fixed after all at the owner's request (How and Why 7zzl). 978 of 978 smoke checks pass. R0 (release prep), N9 and N10 are left. Nothing is checked in Foundry yet; the checklist lines marked B1 to B5 should now show the expected result.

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
- [ ] Aura of Elemental Shielding: enable Fire Shielding on the item; allies in the aura resist fire. Switch to Cold: the markers follow.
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
