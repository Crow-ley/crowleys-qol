# Test pass 1.1.0: code review findings and Foundry checklist

Reviewed on 2026-11-21 against the repo at commit 2caa2d6 (1.1.0 and its review tidy-ups are committed). No code was changed. Baseline `npm test` in `tools/`: 465 of 465 pass.

The review read every script by area and traced each finding through the module code, dnd5e 6 (`systems/dnd5e/dnd5e.mjs`), Foundry core and RSR. Nothing here was run in Foundry. Findings marked **(re-read)** were checked a second time against the source while this file was written. The bracketed ids (CORE, ADV, MAS, DMG, REA, CLS, TRN, SET) point to the full reports in the side-session notes folder `review-1.1.0`, outside the repo.

**Status (2026-11-21):** B1 to B21 are fixed as part of 1.1.0 (How and Why 7zza; the owner keeps the version at 1.1.0 until release). R2 to R15 are fixed too (How and Why 7zzb), R5 and R10 as the owner chose: buttons show on every roll while results are hidden, and Hunter's Prey asks for Colossus Slayer or Horde Breaker when added and after each rest. Shield now casts in one click with an undo. R1 is accepted (reason under R1). R0 is fixed in release prep (`download` names the 1.1.0 zip). The nits N1 to N32 and N34 are fixed or explained too (How and Why 7zzc), as are the three small findings from the Foundry run; N33 and N35 are done in release prep. Nothing is checked in Foundry yet. The checklist below says "Now:" for the old behaviour; after 1.1.0 each of those lines should show the expected result instead. The section "1.1.0 risk fixes and Shield" at the end adds lines for the newer fixes.

Severity: **bug** is wrong behaviour players will hit, **risk** is a plausible failure, a hole a player could use, or a dependency nobody has confirmed, **nit** is minor.

## Release blocker

**R0. `download` still names the 1.0.2 zip** (risk) **(re-read)** [SET-1]
`module.json:44`. `version` is 1.1.0 but `download` is `.../crowleys-qol-1.0.2.zip`. Publishing this manifest installs 1.0.2 code, and Foundry keeps offering an update it never delivers. Point it at the 1.1.0 zip before uploading.

## Bugs

**B1. Hew, Nick and Flurry of Blows roll a second attack** (bug, high) **(re-read)** [CORE-1, MAS-2, DMG-1]
`card-rolls.js:11-13` (`freeUse()`), `great-weapon-master.js:86-93`, `weapon-masteries.js:484-498`, `flurry-of-blows.js:65-71`.
On plain dnd5e, `activity.use()` runs `_triggerSubsequentActions` unless `subsequentActions === false` (dnd5e.mjs 18997). For an attack activity that calls `rollAttack` with a normal dialog (22792), and dnd5e does not await it. Our code then sees no attack on the card and rolls its own, so the player gets an extra attack dialog on top of our strike. With RSR quick rolls RSR sets `subsequentActions = false` itself, but rolls later in a promise nobody awaits. Flurry checks the `rsreforged.quickRoll` flag. Hew and Nick don't, so their card gets two attacks and two damage rolls.
Fix: `subsequentActions: false` in `freeUse()`, and the quickRoll check in Hew and Nick.

**B2. Card rolls and damage buttons treat a natural 20 below AC as a miss** (bug, high) **(re-read)** [CORE-2, CLS-7]
`card-rolls.js:51`, `damage-bonus.js:44-46` (`knownMiss()`).
dnd5e's `isFailure` is only `total < target` (dnd5e.mjs 72364). A natural 20 that falls short of the AC is a Critical Hit on the card, yet multi-ray, Flurry, Hew, Nick and Cleave roll no damage, and every damage button that calls `knownMiss()` hides itself. A natural 1 that meets the AC counts as a hit. `misses()` in `rolls.js` already gets this right and could replace both.

**B3. Damage buttons read the newest attack on the card, not the one behind this damage** (bug, high) **(re-read)** [CLS-1, MAS-6]
`damage-bonus.js:35-41` (`attackFor()`), used by `knownMiss()` and therefore by most damage buttons, plus maneuvers.js:85,113,362 and open-hand.js:46,134,248.
Clicking Attack twice on one plain dnd5e card (Extra Attack), a Flurry with a hit then a miss, or a Cleave miss from the same card: the first hit's damage is judged by the second attack. Its Maneuver, smite, Sneak Attack or Open Hand buttons vanish after a redraw. The GM refuses Open Hand on the first strike, a failed Topple save from it is never applied, and Sweeping compares the wrong attack total.

**B4. Once-per-turn limits reset when the tracker changes mid-turn** (bug, high) **(re-read)** [MAS-1]
`damage-bonus.js:134-137`. `currentTurnKey()` is `combat.id.round.turn`, and `turn` is an index. Deleting an earlier combatant, adding one with higher initiative or re-sorting changes the index while the same creature is acting, so Sneak Attack, smites, strike dice, Cleave and Nick come back the same turn. Keying on `combat.combatant.id` would fix it.

**B5. A forced Critical Hit is decided once and never revisited** (bug, high) [ADV-1]
`advantage.js:686-717`. Against a Paralyzed or Unconscious target within 5 ft, `forceCrit()` runs in the evaluate wrap only. A miss later turned into a hit (Precision Attack, Heroic Inspiration, Seeking Spell, late Reckless) stays a plain hit. The reverse: a forced crit pushed below AC by Cutting Words keeps `criticalSuccess`, and dnd5e's `evaluatedTargets` counts any critical roll as a hit.

**B6. Only the first effect of each mark row is considered** (bug, high) **(re-read)** [ADV-2]
`marks.js:130-139`. `marksOn()` drops a second effect for the same row before the target filters run. A fighter misses goblin A, then goblin B: the next attack on B gets no Studied Attacks Advantage, because only A's mark is tested. Two protectors with Protection on one ally: when the first walks away, the second's mark is ignored.

**B7. Maneuver and Open Hand outcomes ignore a save rerolled to a success** (bug, high) [CLS-2]
`maneuvers.js:332-335, 387-417`, `open-hand.js:199-202, 243-273`. The outcome is applied when the save message is created. If a failed save against Menacing Attack is turned into a success by Countercharm, Indomitable, Heroic Inspiration or Stroke of Luck, Frightened stays. Same for Prone, the Goaded mark and pushes.

**B8. Shield and Defensive Duelist only cover the first of two pending attacks** (bug, high) [REA-1]
`shield.js:120`, `defensive-duelist.js:111`. The GM rolls two attacks before the player reacts. Reacting on the first card raises that card's saved AC only. The second card still shows a hit, and its button is gone because `shieldUp()` / `ready()` hide it while the effect is up. By the rules Shield's +5 covers the triggering attack too.

**B9. Guarded Mind on an RSR quick-rolled save still shows the failing total** (bug, high) [REA-3]
`rolls.js:214-229` (`succeedRoll()`), `mage-slayer.js:36`. `succeedRoll()` sets only `_total`. RSR's `_renderMultiRoll()` rebuilds each total from the d20 and the other terms, so the card keeps the old total with a red cross. Plain dnd5e cards show the DC.

**B10. Bardic Inspiration changes death saves and initiative rolls without effect** (bug, high) **(re-read)** [REA-4]
`bardic-inspiration.js:13-16`. Every other d20 bonus skips `isSettledD20()` messages. Bardic Inspiration doesn't, so the die is spent and the card changes while dnd5e's death save tally and the combat tracker keep the old result.

**B11. Transmuted and Distant on a multi-ray spell only reach the first ray** (bug, high) [CLS-6]
`metamagic.js:169-175, 245-261`. Transmuted on Scorching Ray's first ray leaves rays 2 and 3 as fire, and `castUsed()` hides the button on them because the casting already used an option.

**B12. Heat Metal's GM handler ignores the player's targets** (bug, high) **(re-read)** [DMG-5]
`heat-metal.js:116-118, 141-142`. When the damage roll saved no targets, the handler calls `targetUuids(message)` on the GM's browser, which falls back to the GM's own targets, so the request's list is never used. With auto saves on, the creature the GM has targeted rolls the save.

**B13. Repelling Blast's undo marks itself refunded when the push-back failed** (bug, high) **(re-read)** [MAS-3]
`repelling-blast.js:116-117`. `pushBack()`'s false result (the target walked off since) is ignored and the entry becomes `refunded`, so nothing moves and the Repelling Blast button returns for a second push.

**B14. Hew's "reduced to 0 HP" check reads HP when the card is drawn** (bug, high) [DMG-2]
`great-weapon-master.js:63, 109-114`. dnd5e's damage tray applies damage without touching the message, so no redraw happens and the button doesn't appear after the creature drops. It does appear when the target was already at 0 before the hit.

**B15. "On your turn" features are offered on other creatures' turns** (bug, high) [DMG-3, DMG-4, MAS-15]
`strike-dice.js:157-168`, `great-weapon-master.js:59-68`. Divine Strike and Primal Strike say "once on each of your turns" but have no `ownTurn()` check, so they work on an opportunity attack and again on the caster's turn. Hew is a bonus action and is offered on an opportunity attack crit. Divine Smite (`divine-smite.js:18-22`) is also a bonus action with no turn check; that may be the owner's earlier choice, since timing is not enforced.

**B16. Precision Attack never offers Relentless** (bug, high) [CLS-3]
`precision-attack.js:22-35`. A level 15 Battle Master with 0 dice gets no Precision Attack button, though Relentless gives a d8.

**B17. Reset Initiative leaves an initiative group with its old value** (bug, high) [TRN-1]
`initiative-groups.js` (no handler). Reset clears the combatants only. Core copies the group's value back onto the members, and Roll All and Roll NPCs then skip the group.

**B18. Deleting the current combatant skips the next one's turn-start prompts** (bug, medium) [TRN-4]
`initiative-groups.js:200-203`. The next combatant starts at the same index, so `movedForward()` is false and no turnStart prompts or Heroic Warrior happen.

**B19. Call Lightning's prompt card always has no targets** (bug, high) [TRN-7]
`turn-prompts.js:395, 417`. The prompt text asks to target first, but `own` rows carry no targets, and `targets: []` replaces dnd5e's default. With auto saves on nothing rolls.

**B20. Changing the attack's ability in the dialog keeps Reckless** (bug, medium) [ADV-3]
`advantage.js:654-659`. Reasons are recomputed only when the attack mode changes. A rapier switched from Strength to Dexterity keeps Reckless Advantage and the Brutal Strike chip. The reverse switch never asks about Reckless.

**B21. Shield and Defensive Duelist outside combat never end** (bug, medium) [REA-2]
`weapon-masteries.js:826-839` (`untilYourNextTurn()`), called from `shield.js:192` and `defensive-duelist.js:126`. With no started combat the effect gets "1 turn" with no combat start, which works out as no end. The AC bonus stays until someone deletes it, and the reaction isn't offered again until then. Confirm by hand (checklist).

## Risks

**R1. GM handlers trust used entries a player can write on their own message** [CLS-5, DMG-7, MAS-12]
`maneuvers.js:298-384` (`maneuverSave`, `maneuverMark`, `maneuverSweep`), `open-hand.js:182-203` (`openHandSave`), `brutal-strike.js:230-261`, `stunning-strike.js:104-131`, `heat-metal.js:126-162`, the mastery handlers, `cunningStrikeSave`, `eldritchSmiteProne`, `repellingBlast`. A player who appends an entry to their own damage message, or posts their own attack with no saved targets, can have the GM roll saves with Prone, Frightened, Stunned or Hamstrung on any token, or sweep damage, with no die or Focus Point spent and no once-per-hit limit. Heat Metal records no "done", so it repeats. Same class as the accepted `markUsed` and `ac5eOnce` risk.
*Not fixed, accepted (1.1.0):* a player can create any chat message and edit their own, so the GM's browser has no record of which rolls really happened. The handlers already check what a player can't write (ownership, settings, saved targets, the GM's own notes, `pushBack()`'s token flags, done flags such as the new `heatMetalDone`). Closing the rest needs roll data the server vouches for, which Foundry doesn't keep for client-made messages. Every outcome shows in chat with the player's name, each feature has its own setting, and the cost equals a player telling the GM their target is Prone.

**R2. `dropReport` trusts the player's damage numbers** [TRN-9]
`damage-prompts.js:72-79`. The amount, radiant and crit values come from the player, and nothing limits one report per drop. A player who owns an Undead Fortitude creature can force DC 6 and report again and again.

**R3. Warding Flare's mark can go on any token** [ADV-7]
`declared-reactions.js:122-137`. The `declaredMark` handler checks neither range nor scene for the token the player names. Protection is still checked at roll time.

**R4. The player's Push undo skips the "walked off" check** **(re-read)** [MAS-7]
`weapon-masteries.js:757`. `undoMastery()` calls `pushBack(..., { trusted: true })` for the player's marker too, so a creature that moved or was pushed again is teleported back. The 1.1.0 check only guards Repelling Blast and the damage feats.

**R5. Hidden attack results leak through missing buttons** [DMG-6, CLS-8, CORE-6, REA-7]
`damage-bonus.js:44-46`, `card-rolls.js:50-51`, `maneuvers.js:113`, `open-hand.js:46`, plus Guarded Mind, Indomitable, Tactical Mind, Peerless Skill, Precision Attack and Countercharm's refusal. With Attack Roll Visibility "none", or DCs hidden, damage buttons vanish on a miss, card rolls skip the damage card, and failure-only buttons appear only on failures. Masteries already avoid this with `resultKnown()`.

**R6. Two changes to one roll at once can lose one** [CORE-3]
`rolls.js:176-193, 264-282`, `reactions.js:281`. `rerollD20()` and `rollModeIntoD20()` read the rolls before waiting on Dice So Nice. A Heroic Inspiration click during a Countercharm reroll's animation saves over it, yet both markers stay and both resources are spent. The reaction lock is per actor, so two bards can Countercharm one save twice.

**R7. RSR's extra d20 goes stale or disappears** [CORE-4, REA-8, ADV-8]
`rolls.js:182, 248, 309`, `advantage.js:694-702`. Only with RSR's client setting "Always Roll Multiple Dice". Rerolls, `setD20()` and late advantage keep `options.rsreforgedAlternates`, so the card can show three totals. Our evaluate wrap is added before RSR's, so auto-fail, auto-crit and forced-success rolls show one d20.

**R8. Nick leaves the weapon in off-hand mode** [MAS-4]
`weapon-masteries.js:493-497`. dnd5e remembers the last attack mode per weapon. A later quick-rolled main attack with that weapon drops the ability modifier from its damage.

**R9. Cleave hits both creatures when the first is still targeted** [MAS-5]
`weapon-masteries.js:289-319`. `rollFromCard()` gets no targets, so the attack lists both. With two targets the hit is unknown, damage always rolls and can be applied to the first creature again.

**R10. Colossus Slayer shows for Horde Breaker hunters** [DMG-8]
`colossus-slayer.js:19`. The PHB Hunter's Prey item doesn't record which option was picked.

**R11. Recasting a concentration area leaves the first region** [TRN-8]
`concentration-regions.js:20-22`. The new concentration exists when the old one ends, so the old Moonbeam or Cloudkill region stays and keeps prompting.

**R12. Pressing a prompt changes the GM's targets** [TRN-5]
`turn-prompts.js:406-409` with `area-targets.js:38-44`. `aimAt()` sets the GM's targets, which rewrites the target list on the GM's followed area card (a Fireball placed earlier).

**R13. Fast Next Turn clicks** [TRN-3]
`turn-prompts.js:67`, `initiative-groups.js:193`. Both read `combat.combatant` after an await. Two quick clicks can post prompts for the wrong creature, post duplicates, or lose a turn's prompts.

**R14. A player rolling initiative for their own group splits it** [TRN-2]
`initiative-groups.js:95`. `shareRoll` runs only on the GM who made the update, and dnd5e's group write is refused for a player. The group then takes two turns a round.

**R15. RSR Manual Damage Mode "all" stops turn-prompt damage** [TRN-6]
`turn-prompts.js:436`. The card still carries the quickRoll flag, so automatic saves never roll the damage.

## Nits

- **N1** `initiative-groups.js:94-123`: with Initiative Groups turned off mid-combat, members still share rerolls and still sort together while skipping stops. [SET-7] **Fixed: `shareRoll()` and the sort wrapper check `on()`.**
- **N2** `advantage.js:697-737`: a Paralyzed creature picked for Careful or Sculpt shows the DC as its total, keeps the auto-fail chip, and Careful's hover says it rolled DC - 1. [ADV-4] **Fixed: the auto-fail is skipped when a Careful or Sculpt reason is on.**
- **N3** `advantage.js:833, 846`: after Distant Spell the card chip still says "Out of range"; the reason keeps `who: "range"`. [ADV-5] **Fixed: the range chip shows the feature's name when `distant`.**
- **N4** `marks.js:238-243`: with Faerie Fire unticked, its effect still grants Invisible immunity (no `ruleOn` check, unlike Blur). [ADV-6] **Fixed: `ruleOn("faerieFire")` in the hook.**
- **N5** `rolls.js:185-189`: Countercharm's reroll gets Advantage on a save that had both Advantage and Disadvantage; by the rules they still cancel. [REA-5] **Fixed: `rerollOptions()` also reads `options.disadvantage`.**
- **N6** `engine.js:216`: `oncePerRoll` counts refunded entries, so Stroke of Luck or Guarded Mind never returns after a refund. [REA-9] **Fixed: modifier field `againAfterRefund`, set on Stroke of Luck, Guarded Mind and the Maneuver picker (Peerless Skill and Tactical Mind keep their added die after a refund, so they stay hidden).**
- **N7** `countercharm.js:43-48`: the GM side doesn't refuse an automatically failed save; `heroicInspiration` does. [REA-10] **Fixed: `apply()` refuses `autoFail.forced`.**
- **N8** `heroic-inspiration.js:47-49`: with no GM online the player gets two warnings, "no GM" then "Refused". [REA-6] **Fixed: the Refused warning only shows when a GM exists.**
- **N9** `heroic-inspiration.js:53`: the only `usedTooltip` that doesn't escape `entry.name` (Foundry's `cleanHTML()` limits it to markup). [CORE-5] **Fixed: the name is escaped.**
- **N10** `mage-slayer.js:84-102`: the Concentration Breaker note is written before the damage update; a cancelled update lets the next prompt within 10 seconds take the Disadvantage. [REA-11] **Fixed: a `dnd5e.applyDamage` listener deletes the note once the update and its prompt are done.**
- **N11** `precision-attack.js:14-27`: with no known AC, Precision Attack is still offered after a maneuver was used on the damage. [CLS-4] **Fixed: `maneuverOnDamageOf()` hides Precision Attack when the AC is unknown and the damage carries a maneuver.**
- **N12** `maneuvers.js:374-382`: Sweeping's damage card follows the GM's chat mode, so a private GM roll hides it from the player. [CLS-9] **Fixed: Sweeping's card is created with the attack's whisper and blind, not through `toMessage()`.**
- **N13** `maneuvers.js:212-218`: Sweeping compares scene units with 5 and 10, wrong on metric scenes. [CLS-10] **Fixed: `withinFeet()` converts scene units.**
- **N14** `maneuvers.js:59-61, 96-99`: Relentless is unlimited outside a started combat. [CLS-11] **Not fixed, on purpose: outside a started combat the module tracks no turns, so every once-per-turn feature behaves the same way. Giving Relentless its own rule outside combat would be a new rule for one feature, so it waits for the owner to ask.**
- **N15** `maneuvers.js:475-488`: Ambush skips a combatant in an initiative group, since the averaged value doesn't match the roll. [CLS-12] **Fixed as a warning: Ambush says the tracker's initiative was left alone when it doesn't match the roll. Raising a group's averaged value has no clear rule, so nothing more was built.**
- **N16** `maneuvers.js:167-176`: a refused Sweeping leaves a maneuver entry, so `oncePerRoll` hides the picker for that hit. [CLS-13] **Fixed: a refused entry is marked `refunded` and the picker has `againAfterRefund`.**
- **N17** `spared.js:77-82`: Careful and Sculpt zero damage only after a recorded successful save; damage applied before the save is full. [CLS-14] **Not fixed, on purpose: damage applied before the save is rolled has no outcome to read, and treating every named creature as a success at that moment would also spare creatures whose save was never meant to be forced, with no way to tell the two apart in `dnd5e.preCalculateDamage`. The table fix is to roll the saves first, which the card's save tray already does. A guess can still be built if the owner asks.**
- **N18** `open-hand.js:226-240`: `openHandUndo` doesn't check the Open Hand setting. [CLS-15] **Fixed: `openHandUndo` goes through `on()`.**
- **N19** `weapon-masteries.js:587-597, 761-768`: two Slows on one creature share an effect, so the first undo removes both; Topple's undo removes any Prone. [MAS-8] **Fixed: the Slow, Sap and Vex undo carries the attacker and leaves another attacker's restart alone, and an automatic Topple flags its Prone and the undo removes only that. A Topple done by the card button places no Prone through us, so it has nothing to undo.**
- **N20** `weapon-masteries.js:187-203`: the Graze damage card offers Divine Smite and Eldritch Smite when the attack had no single target. [MAS-9] **Fixed: `isMeleeWeaponHit()` refuses the Graze card, which also keeps Hew and the maneuvers off it.**
- **N21** `weapon-masteries.js:447`: Nick is offered under an attack already made in off-hand mode. [MAS-10] **Fixed: Nick is the reminder under an off-hand attack.**
- **N22** `repelling-blast.js:83-108`: no busy lock, so two requests at once push twice. [MAS-11] **Fixed: busy set per message.**
- **N23** `weapon-masteries.js:644`: `pushToken()` saves `from` from the animated position instead of `_source`. [MAS-13] **Fixed: `from` comes from `_source`.**
- **N24** `damage-bonus.js:121-124`: `combatOf()` matches unlinked tokens by base actor id, so an out-of-combat twin counts as in combat. [MAS-14] **Fixed: the base-id match only applies to actors that aren't tokens.**
- **N25** `great-weapon-master.js:93, 102-106`: Heavy Weapon Mastery is offered on Hew's own attack; the `hew` flag is set but never read. [DMG-9] **Already fixed with the B-series (`heavyHit()` reads the usage card's `hew` flag).**
- **N26** `great-weapon-master.js:63`: Hew reads the damage roll's crit flag only, so it misses a crit attack with damage rolled Normal, or a Stroke of Luck 20. [DMG-10] **Already fixed with the B-series (the check reads the attack roll's `isCritical`, which covers a crit attack with Normal damage and a Stroke of Luck 20).**
- **N27** `initiative-groups.js:82`: the dnd5e Dex tiebreaker setting is cached and never refreshed. [TRN-10] **Fixed: `averaged()` reads dnd5e's setting live.**
- **N28** `turn-prompts.js:374-403`: an old prompt still posts its card after concentration ended or the target left. [TRN-11] **Fixed: `stillHeld()` closes a prompt whose concentration spell ended.**
- **N29** `damage-prompts.js:67-68`: the player's browser sends `dropReport` for every drop to 0, even with no relevant feature. [TRN-12] **Fixed: the player's browser reports only when `dropFeatures()` finds a feature.**
- **N30** `initiative-groups.js:143-150`: a group ending the round raises it through `combatTurn`, so `combatRound` listeners never see it. [TRN-13] **Fixed: `skipGroup()` fires `combatRound` itself when it raises the round.**
- **N31** `settings-menu.js:189-195`, `settings.js:141-152`: one unknown choice in an imported list skips the whole list (a 1.1.0 export into 1.0.5 drops Condition Rules and Turn Prompts). [SET-3] **Fixed: a list keeps its known choices, each dropped one is named, and the migration filters removed choices first.**
- **N32** `settings-menu.js:32-43, 97-109, 219`: the menu can open twice, and saving an unchanged window reverts changes saved from the other. [SET-4] **Fixed: fixed window id and saves compared against the values the window was drawn with. The import's `this.render()` still discards unsaved edits, as before.**
- **N33** `README.md:359`: Nick still called "a reminder"; concentration regions has no section; `CHANGELOG.md` stops at 1.0.2. [SET-5] **Fixed in release prep: Nick, Concentration areas and the 1.1.0 changelog entry.**
- **N34** `marks.js:54-56`: a future mark row added without its own rules list joins the 0.9.8 batch and is never ticked in older worlds. [SET-6] **Fixed: `MARK_RULES` is a literal list and a smoke check requires every row in one batch.**
- **N35** `.github/workflows/release.yml`: only runs on GitHub Releases, names the zip `module.zip`, never updates `download`. Built zips in the repo root are untracked and not in `.gitignore`. [SET-2] **Fixed in release prep: the workflow is replaced by `tools/build-release.ps1`, and release zips are git-ignored.**

## Checked and found correct

Crit doubling of added damage rolls and the maneuver die, resources spent after the roll is saved, the Sneak Attack and Cunning Strike shared use with PHB 3.0.0's per-turn use, `masteryHandler`'s false, done and busy logic, Eldritch Smite's undo of only its own Prone, the `DRAWN` check and the 1.1.0 `viaGM` filter, the `reaction`, `reactionUndo` and `heroicInspiration` handlers, `succeedRoll()` and `setD20()` doing no await between read and save, the settings cache clearing on every client, every world setting in one group, migration batches only adding ticks, import skipping `__proto__`, wrong types and unknown keys, and the 1.0.11 turn prompt rows (identifiers, `trigger` activity, region, summon and concentration lookups) against PHB 3.0.0.

# Foundry checklist

Run each line as GM and as a player, on a plain dnd5e card (RSR off) and on an RSR quick-rolled card, unless the line says otherwise. Each section leads with the niche cases found above. "Now:" says what the code is expected to do today.

## Before anything

- [ ] F12 shows `Initializing Handy Haversack v1.1.0` after Ctrl+F5.
- [ ] Before release, the manifest on burnbininn.live names the 1.1.0 zip in `download` (R0).

## Card attacks: Hew, Nick, Flurry, multi-ray, Cleave

- [ ] Plain dnd5e, one target: Flurry of Blows, Hew and Nick each post one card with one attack and no extra Attack Roll dialog. Now: a dialog opens too (B1).
- [ ] RSR quick roll: Hew and Nick give exactly one attack and one damage. Now: two of each (B1).
- [ ] Scorching Ray against AC 30 until a natural 20 shows: critical damage rolls. Natural 1 against AC 5: no damage. Now: reversed (B2).
- [ ] Hit A, then Cleave B with A still targeted: the Cleave attack lists only B (R9).
- [ ] After Nick, quick-roll a normal attack with the same weapon next turn: ability modifier on damage (R8).
- [ ] Nick under an attack rolled by hand in off-hand mode: only the faded reminder (N21).
- [ ] Hew after a non-crit hit takes a goblin to 0 through the tray: Hew appears. Now: not until a redraw (B14). Hit on a creature already at 0: no Hew.
- [ ] Hew on an opportunity attack crit on another creature's turn: no button (B15). Twice on your own turn: first damage card only.
- [ ] Heavy Weapon Mastery under Hew's own hit: no button (N25).

## Damage buttons and once per turn

- [ ] Plain dnd5e, Extra Attack: click Attack twice on one card, first hits, second misses. Sneak Attack, smites and Maneuver stay under the first damage after a reload. Now: gone (B3).
- [ ] In combat after Sneak Attack, delete an earlier combatant or add one with higher initiative: no second Sneak Attack this turn. Now: it comes back (B4).
- [ ] Divine Strike or Primal Strike on an opportunity attack on another creature's turn: no button (B15).
- [ ] Attack Roll Visibility "none", as player, miss and roll damage: same buttons as on a hit. Now: they vanish (R5).
- [ ] Heat Metal with auto saves, nothing targeted at the damage roll, player targets A, GM targets B, player clicks: A saves. Now: B (B12).
- [ ] Colossus Slayer for a Horde Breaker ranger: note whether it shows (R10).
- [ ] Divine Strike at cleric 14 (3.0.0): 2d8 and a type picker. A 2.2.0 item next to a 3.0.0 class: 2d8.
- [ ] Dread Ambusher until 0 uses: button gone at 0. Dreadful Strikes on two creatures: once each.
- [ ] Savage Attacker on a crit: same die count after, higher kept. After Hunter's Mark's roll: only the weapon roll changes.
- [ ] Piercer with Great Weapon Fighting: rerolled die keeps min3. Piercer crit die: one extra die, not doubled.
- [ ] Crusher push into a wall: "blocked", use still free. Undo a push: token back, use returned.
- [ ] Brutal Strike plus Sneak Attack on one hit: two extra rolls; undo removes Hamstrung or Staggered and pushes back.
- [ ] Stunning Strike card mode and auto mode: Stunned on a fail, Slowed copy with Advantage on a success, one per hit.
- [ ] Eldritch Smite crit on a Large target: doubled d8s, Prone marker undoes only that Prone. Gargantuan: no Prone.
- [ ] Divine Smite with the free use, then a 2nd-level slot against Undead: 2d8 then 4d8 in the hit's own roll.
- [ ] Cunning Strike Trip with auto saves on a Huge target: no save. Knock Out spending every die: no damage added.
- [ ] PHB 3.0.0 rogue in combat: Sneak Attack spends the item's per-turn use; outside combat it doesn't.
- [ ] Elemental Adept (fire) against fire resistance: full damage, 1s show as 2.
- [ ] Chromatic Orb at level 1: one leap. Scorching Ray at level 2: counts down from 3, Shift rolls the rest.
- [ ] Firearm: fire twice, reload from the newest icon: icon leaves older cards, uses back to max.

## Weapon masteries

- [ ] Push a goblin, move it by hand, player clicks the Push undo: refused, goblin stays. Now: it jumps back (R4).
- [ ] Repelling Blast 10 ft, move the target, click undo: refused, no new Repelling Blast button. Now: marked refunded and the button returns (B13).
- [ ] Two attackers Slow one goblin, the first undoes: the second Slow stays (N19).
- [ ] Graze with no target: no smites under the Graze card (N20).
- [ ] Push and Repelling Blast while the GM views another scene: player warned, GM told to view the scene, button stays.
- [ ] Attack Roll Visibility "none", player misses with a Topple weapon: button shown; GM gets a "Missed" note with Undo.
- [ ] Slow, Sap and Vex undo each: effect removed or restored, button returns once.
- [ ] Masteries off in settings, then a pending Push click: refused.

## Advantage engine and marks

- [ ] Hold Person target, Battle Master misses from 5 ft, Precision Attack makes it hit: Critical Hit. Now: plain hit (B5).
- [ ] Forced crit on a Paralyzed target that hits by 1 to 3, then Cutting Words: now a miss. Now: still a crit hit (B5).
- [ ] Studied Attacks: miss A, miss B, attack B: Advantage chip. Now: none (B6). Two protectors on one ally, first walks away: Disadvantage from the second (B6).
- [ ] Reckless barbarian switches a rapier to Dexterity in the dialog: Reckless chip goes. Now: kept (B20).
- [ ] Paralyzed creature in Careful or Sculpt rolls a high Dex save: sensible total and chips (N2).
- [ ] Distant Spell: card chip label (N3). Faerie Fire unticked: Invisible stays on a new Faerie Fire (N4).
- [ ] Warding Flare at a monster 40 ft away: refused (R3).
- [ ] Guiding Bolt: chip, effect deleted through the GM. Close the dialog without rolling: effect stays.
- [ ] Vicious Mockery: the mocked monster's next attack has Disadvantage, effect deleted; its checks get nothing.
- [ ] Distracting Strike: the fighter's own attack keeps the mark, an ally's gets Advantage and uses it.
- [ ] Goading Attack: attacking the fighter gives no chip, someone else Disadvantage, no target no chip.
- [ ] RSR quick roll, first Strength attack on the barbarian's turn: dialog opens with the Reckless chip. Second attack: no ask. Shift held: no dialog.
- [ ] Brutal Strike chip on: normal roll, Brutal button on damage.
- [ ] autoThrown dagger: out of reach picks Thrown, in reach picks melee. Mode changed in the dialog: chips follow, a chip clicked off stays off.
- [ ] Steady Aim: Speed 0 and Advantage once; Speed 0 stays after.
- [ ] Aura of Protection chip on an ally's save; aura icons follow token moves. Aura of Courage refuses Frightened with "Apply anyway".
- [ ] AC5E `attack.advantage` with `once`: chip, effect deleted. With AC5E active: nothing from us.
- [ ] Unlinked goblins: Vex and Sap from one apply to the right token only.
- [ ] Condition Rules unticked mid-session: chips stop without a reload.

## Reactions and rerolls

- [ ] GM rolls two attacks at the wizard, player Shields from the first: both cards show +5. Now: the second still hits, no button (B8). Same for Defensive Duelist.
- [ ] Shield and Defensive Duelist with no combat started: the effect gets an end. Now: no end, not offered again (B21).
- [ ] Guarded Mind on an RSR quick-rolled failed Wis save: card shows the DC and success. Now: old total and a cross (B9). Undo restores roll and use.
- [ ] Bardic Inspiration on a death save and on initiative: no button. Now: shown and spent (B10).
- [ ] Countercharm on a save that had both Advantage and Disadvantage: normal reroll (N5). By an ally at 30 ft: one reroll; at 35 ft: none.
- [ ] Heroic Inspiration on a GM-rolled save for the player's character: player sees it, GM browser rerolls, inspiration off, double click refused. GM blind roll or GM-only whisper: no button. Auto-failed Paralyzed save: no button. No GM online: one warning (N8).
- [ ] Heroic Inspiration clicked during Countercharm's dice animation: both rerolls kept, or the second refused (R6). Two bards Countercharm one save fast: one marker (R6).
- [ ] Stroke of Luck on a missed attack with Advantage: kept die is 20, Critical Hit, use spent; refund restores both; button doesn't return (N6).
- [ ] Hidden DCs: Indomitable, Tactical Mind, Guarded Mind appear only on failures (R5).
- [ ] Cutting Words, then the attacker's Heroic Inspiration: subtraction kept, Cutting Words undo refused. On damage: biggest roll, floor 0, undo returns the use.
- [ ] Parry: AC up by its bonus, undo restores; not on ranged attacks.
- [ ] Combat Inspiration Defense: AC up by the die, effect deleted. Offense on a crit: undoubled.
- [ ] Mage Slayer hit on a concentrating caster: Disadvantage on that save only.
- [ ] RSR "Always Roll Multiple Dice": after Countercharm or late Reckless the card shows two totals, and a Paralyzed creature's Dex save shows two d20s (R7).

## Battle Master, Metamagic, Monk, Sculpt Spells

- [ ] Menacing Attack card mode, failed save rerolled to a success by Countercharm: Frightened comes off. Now: stays (B7).
- [ ] Heightened Flurry with Shift, first strike hits, a later one misses, Topple on the first strike, fail the save: Prone. Now: refused or never applied (B3).
- [ ] Level 15 Battle Master with 0 dice misses: Precision Attack offers Relentless (B16).
- [ ] No target: Trip Attack on the damage, then no Precision Attack under the attack (N11).
- [ ] Scorching Ray with Transmuted to cold on ray 1: rays 2 and 3 cold too. Now: fire (B11).
- [ ] Sweeping with Private GM Roll as the GM's mode: the player sees the sweep card (N12). Metric scene, 3 squares away: refused (N13).
- [ ] Trip Attack auto saves: Prone, one die spent. Card mode with the save rolled twice: applied once. Pushing on a Huge creature: "too big", no save card.
- [ ] Relentless box ticked: d8 rolled, no die spent, box gone for the turn.
- [ ] Ambush on Initiative raises the tracker; repeat for a grouped combatant (N15).
- [ ] Flurry without RSR: one card, strike 1 rolled, button shows the rest. With RSR: RSR rolls strike 1.
- [ ] Open Hand Addle then undo. Push with auto saves at 15 ft then undo; move it first and undo: refused.
- [ ] Fireball with Sculpt on two allies and Careful on a third: all succeed and take 0 from the tray.
- [ ] Damage applied before a spared creature rolls its save: note the damage (N17).
- [ ] Heightened on one target: Disadvantage only on that save. Careful then Heightened or Transmuted: refused; Empowered still offered.
- [ ] Extended: Advantage on the concentration save. Empowered on a crit with Elemental Adept: total right. Seeking then Heroic Inspiration: two entries, one Sorcery Point.
- [ ] Open Hand off mid-session, press an undo marker: refused (N18).

## Turn prompts, damage prompts, areas

- [ ] Player targets two creatures and presses the Call Lightning prompt: the card targets them. Now: no targets (B19).
- [ ] Recast Cloudkill elsewhere, end a turn in the first cloud: no prompt from it. Now: the old region stays (R11).
- [ ] GM places a Fireball, then presses a Cloud of Daggers damage prompt: the Fireball card keeps its own targets (R12).
- [ ] Two quick Next Turn clicks with PCs in a 2024 Moonbeam: no duplicate or missing prompts (R13).
- [ ] Delete the current combatant while the next one stands in Stinking Cloud: the next one gets its prompt. Now: none (B18).
- [ ] RSR Manual Damage Mode "all" with auto saves, Cloudkill prompt: damage still rolls once (R15).
- [ ] Wall of Thorns turn end inside: "Traversal Save" card. Flaming Sphere within 5 ft: Dex save, caster keeps concentration, no template.
- [ ] Aura of Vitality turn start: "Start of Turn Heal" prompt. Call Lightning at 4th level: 4d10, no template.
- [ ] Black Tentacles and Insect Plague: prompt at turn end.
- [ ] Two group goblins end their turn in Moonbeam: one prompt naming both.
- [ ] A player presses a prompt not whispered to them, or twice fast: refused, runs once.
- [ ] Undead Fortitude: radiant, crit, then normal damage: no prompt, no prompt, prompt at DC 5 + damage.
- [ ] Relentless Rage twice: DC 10 then 15, HP twice the Barbarian level. Not raging: no prompt.
- [ ] Death Burst: card targets creatures within its size. GM on another scene: no targets.
- [ ] Instant areas: Fireball removed at its caster's turn end, not on Previous Turn; remove button for its owner only.
- [ ] Area targets: hidden tokens left out, caster left out of a Self emanation, enemy areas skip allies.
- [ ] Spirit Guardians attaches to the caster's token; Stationary falls back to dnd5e.
- [ ] Concentration ends: Moonbeam and Spirit Guardians regions vanish on every scene.
- [ ] Turn Prompts and Drop Prompts off mid-session, press an old prompt: refused.

## Initiative groups

- [ ] Group 3 goblins, roll, Reset Initiative, Roll NPCs: the group rolls again. Now: skipped with its old value (B17).
- [ ] A player groups and rolls for their own two summons: one value, one turn. Now: check F12 for a CombatantGroup permission error (R14).
- [ ] Initiative Groups off mid-combat, reroll a member: the others don't copy it (N1).
- [ ] Next Turn from a group's first member goes past the group; Previous Turn returns to its first member.
- [ ] Vex or Sap on a group member ends with the group's turn.
- [ ] Leave a group: own roll back, the rest averaged again, a group of one dissolved.
- [ ] Two GMs connected: each prompt and cleanup happens once.

## Settings

- [ ] Open the settings menu twice, change a box in one, save, save the other unchanged: the change survives. Now: reverted (N32).
- [ ] Export then import the same file: 79 settings, nothing skipped.
- [ ] Import with `conditionRules` holding `"madeUp"`: only that value dropped. Now: the whole list is skipped (N31).
- [ ] Import with `"__proto__": {"x": 1}` and `"autoThrown": "yes"`: both skipped, no console error.
- [ ] Import with `"flags": {}` and Vicious Mockery unticked: it comes back ticked; with `"mockeryRulesAdded": true` it stays off.
- [ ] Player: no settings menu button; Ask About Reckless Attack is there and saves.
- [ ] GM turns Sneak Attack off: the player's next card shows no button without a reload.
- [ ] Reset then Save: every box back to its default.
- [ ] Search "turn": only matching rows, Export and Import still visible.
- [ ] Fresh world, first GM login: `game.settings.get("crowleys-qol","mockeryRulesAdded")` is true and Condition Rules fully ticked.

## 1.1.0 risk fixes and Shield

Run as GM and as a player, on a plain dnd5e card and an RSR quick-rolled card, unless the line says otherwise.

- [ ] Shield, one click: a wizard with no 1st-level slots left and a 2nd-level slot clicks Shield under an attack. No dialog opens, the 2nd-level slot is spent, the card's AC goes up by 5 and the Shield effect is on the wizard.
- [ ] Shield, pact slot last: a warlock-wizard with a regular slot and a pact slot spends the regular slot first; with only the pact slot left, it spends that.
- [ ] Shield undo: right after the cast the marker in the button's place is an undo. Click it: the AC goes back, the Shield effect is gone, the slot is back, and the Shield button returns.
- [ ] Shield undo refused: change the target's AC on that card by another means first (Parry, a second Shield), then undo: refused with a warning, nothing changes.
- [ ] Shield undo from someone else: a player who doesn't own the wizard sees no undo; the GM's undo works.
- [ ] Shield on RSR: with RSR's cast dialog setting on, the cast still opens no dialog.
- [ ] R6: click Heroic Inspiration while a Countercharm reroll's dice are still rolling. Both rerolls show in the card in order, or the second is refused; never two markers with one reroll. Two bards Countercharm one save at once: one marker.
- [ ] R7 (RSR Always Roll Multiple Dice on): after a reroll, Stroke of Luck or late Reckless the card shows at most two totals; late Advantage keeps RSR's second die and throws no new one; a Paralyzed creature's auto-failed Dex save shows two d20s.
- [ ] R3: Warding Flare targeting a monster 40 ft away (or on another scene) is refused on the GM side: no mark on it, the player sees the Refused warning.
- [ ] R4: push a goblin, move it by hand, the player clicks the Push undo: refused warning, goblin stays, marker is still an undo; the GM's Undo on the whispered note still moves it back.
- [ ] R8: Nick an off-hand attack with a shortsword, then next turn quick-roll a normal shortsword attack: one-handed mode, ability modifier on damage, and the dialog preselects one-handed.
- [ ] R9: hit A, keep A targeted, target B and click Cleave: the Cleave attack card lists only B with B's hit or miss, and its damage tray lists only B.
- [ ] R2: a player drops their own Undead Fortitude zombie to 0, then sends `dropReport` again from F12: one prompt at DC 5 + the damage, the second report refused. Radiant damage from a card: no prompt.
- [ ] R11: cast Cloudkill, recast it elsewhere: the first cloud vanishes, the second stays, and a creature ending its turn at the first spot gets no prompt.
- [ ] R12: as GM place a Fireball (its card lists the creatures inside), then press a Cloud of Daggers damage prompt: the Fireball card keeps its own targets.
- [ ] R13: two quick Next Turn clicks with PCs in a 2024 Moonbeam and a grouped mob: one turnEnd prompt per creature passed, no duplicates, none for the wrong creature, group mates' turn effects end on their own turn.
- [ ] R14: the GM groups two summons a player owns; the player rolls the group's initiative: both members and the group show one value and take one turn (F12 on the player may still show dnd5e's group permission error).
- [ ] R15: RSR Roll Damage Manually set to "all", `turnPromptsAutoSaves` on, Cloudkill prompt: the saves roll and the damage rolls once. With the setting at "never": RSR rolls the damage and the prompt adds none.
- [ ] R5, damage buttons: Attack Roll Visibility "none", as a player, miss with a rogue and roll damage: Sneak Attack (and smites, maneuvers) still show. Flurry or Hew on a hidden miss still rolls its damage card. The GM still sees the miss and gets no buttons there.
- [ ] R5, Open Hand: with results hidden, use Open Hand on a Flurry strike that missed: the GM side applies it (no refusal warning).
- [ ] R5, failure-only buttons: Challenge Visibility hiding DCs, the GM rolls a Wis save for a fighter-bard that passed: Indomitable, Tactical Mind (on a check), Peerless Skill and Guarded Mind all show. Guarded Mind's hover names no DC; using it leaves the roll alone and spends the use, and its undo gives the use back. Indomitable rerolls and the total never drops. Tactical Mind and Peerless Skill spend the use with no "still failed" message.
- [ ] R5, visible results: with DCs shown, none of those buttons appear on a save that passed.
- [ ] R10: add Hunter's Prey to a ranger: a question asks Colossus Slayer or Horde Breaker. Pick Horde Breaker: no Colossus Slayer button on a hit against a hurt target. The Details tab has an "Option" dropdown; switch it to Colossus Slayer and the button is back.
- [ ] R10, rests: finish a Short Rest, then a Long Rest, as the ranger's player: each asks whether to change the option, on that player's browser only. Cancel keeps the old choice.
- [ ] R10, old characters: a ranger whose Hunter's Prey has no choice still gets the Colossus Slayer button.

## 1.1.0 nit fixes

Run as GM and as a player, on a plain dnd5e card and an RSR quick-rolled card, unless the line says otherwise.

- [ ] N2: a Paralyzed creature picked for Careful Spell rolls a high Dex save: the card shows its own total, no failure chip.
- [ ] N3: Distant Spell on an out-of-range spell attack: the card chip names Distant Spell.
- [ ] N6: Stroke of Luck, refund it, then change the roll so it fails again: the button is back. Same for Guarded Mind.
- [ ] N12: with the GM on Private GM Roll, a player's Sweeping Attack damage card is visible to the player.
- [ ] N13: a metric scene, second creature 3 squares from the first: Sweeping refuses. One square: accepted.
- [ ] N16: no Superiority Die scale value and no GM online: Sweeping is refused, and Trip is still offered on that hit.
- [ ] N19: two attackers Slow one goblin, the first undoes: the second Slow stays. Topple a goblin that was already Prone from something else, then undo: it stays Prone.
- [ ] N23 and the Foundry run: Push a goblin 10 ft toward the ogre's square: it stops 5 ft short.
- [ ] N28: leave a Moonbeam prompt unpressed, break concentration, press it: nothing is rolled and the note says it ended.
- [ ] N29: a player's zombie with no Undead Fortitude drops to 0 with no GM online: no warning.
- [ ] N30: the last group in the order ends the round with Next Turn: a `combatRound` listener (for example a macro) fires.
- [ ] N31: import a file holding one unknown choice in Condition Rules: the rest is taken and the confirmation names the dropped one.
- [ ] N32: open the settings menu twice (one window), change a box in another way (an import) and save the old window untouched: the change survives.
- [ ] Reaction labels: two attacks at the wizard, Shield on the second: the first card's button reads the "already up" text without a reload.
- [ ] Graze with Attack Roll Visibility "none": the hover says "if the attack missed".

## Foundry run, 2026-11-21 (Claude in the app's browser)

Run in the dfv world on a "QOL Test" scene with throwaway characters (QOL Test Fighter, Sorcerer, Wizard, Monk, Bard, Rogue, Ranger) and Monster Manual monsters, as GM (Player3) and player (Player5, then Player2). dnd5e 6.1.1, RSR 6.0.5 with activity quick rolls on, Attack Roll Visibility "none", Challenge Visibility "player". Module buttons were clicked in the page (mouse clicks at first; later a click on the button element itself, because the browser pane kept changing size and screen clicks landed in the wrong place). Rolls and setup (attacks, saves, damage to monsters) were started from the console.

### Passed

- Nick on RSR: one off-hand attack and one damage, no second attack (B1). Plain dnd5e Flurry of Blows: one strike, no extra attack dialog (B1).
- Maneuvers: picker lists the known maneuvers and Relentless, Trip adds the die, posts the save card, a failed save gives Prone; Stroke of Luck turning that save into a success takes Prone off and marks the entry "rerolled" (B7).
- Great Weapon Master: Heavy Weapon Mastery adds the proficiency bonus; Hew appears once the target drops to 0 through damage applied after the roll (B14), Hew rolls one attack and one damage on RSR (B1), Heavy Weapon Mastery is not offered on Hew's own damage.
- Defensive Duelist and Shield: AC raised on the attack, the effect placed; a second attack rolled before the reaction gets "already up" with no second effect or slot (B8). Shield casts in one click with no dialog and spends the lowest slot; its undo restores AC, removes the effect, returns the slot and brings the Shield button back.
- Metamagic: Transmuted to cold on Scorching Ray ray 1 converts ray 2 when it is rolled, "carried", no Sorcery Point spent (B11).
- Area targeting: a placed Fireball targets the seven creatures inside and writes them on the card; Sculpt Spells offers 1 + level creatures with allies ticked, spared creatures' saves succeed and their half damage becomes 0.
- Flurry of Blows on RSR and plain dnd5e, Open Hand Topple (card mode, a passed save is recorded "saved"), strike 2 from the card button.
- Heroic Inspiration on a save the GM rolled for the player's character: only that button shows for the player, the GM's browser rerolls, inspiration is spent.
- Initiative groups: Create from marked rows averages initiative; Reset Initiative clears the group and Roll NPCs rolls it again (B17); the group takes one turn.
- Turn prompts: Cloud of Daggers prompts at the end of the grouped ogre's turn, whispered to GMs and the caster's player; the press rolls the damage at the ogre; two fast Next Turn clicks post one prompt (B13); recasting the cloud removes the old region (R11).
- Sneak Attack once per turn keyed on the combatant: deleting an earlier combatant does not bring it back (B4).
- Stroke of Luck on an attack (Critical Hit) and its refund; Countercharm on a failed save against Charm Person (reroll with Advantage); Cutting Words on an attack; Parry on a melee hit (+2 AC); Indomitable; Guarded Mind (after the fix below); Vicious Mockery gives the goblin's next attack Disadvantage and removes Mocked.
- Push and the player's undo: refused after the goblin was moved by hand (R4), works when it still stands where it was pushed.
- Hunter's Prey (R10): asked when added (player's browser), Horde Breaker hides Colossus Slayer, a Short Rest asks again on the resting browser only, Colossus Slayer brings the button back, Details tab dropdown shows the choice.
- Undead Fortitude prompt at DC 5 + damage, the press rolls the save on the GM's browser.
- Settings menu opens with all tabs, Export, Import and Reset.
- No module errors in either browser's console during the run.

### Found and fixed during the run

- **Guarded Mind threw on every use** ("Roll.fromTerms with an array of terms which are either all evaluated, or none evaluated"). The B9 fix built its gap as an unevaluated NumericTerm. Now the gap is an evaluated `Roll`, so the card shows the DC on plain and RSR cards. Nothing was spent by the failed attempt. The smoke stub's `fromTerms` doesn't check evaluation, which is why the tests passed.
- **Countercharm never appeared against Frightened from a class feature** (Menacing Attack). PHB class features link their condition to dnd5e's effect compendium, and `appliesStatus()` read the compendium's index entry, which had no statuses. The module now adds `statuses` to the ActiveEffect compendium index and reads it as an array or a Set. Re-tested: Countercharm shows and rerolls on a failed save against Menacing Attack (the Aura of Courage chip uses the same check).
- Colossus Slayer's setting hint still said to turn it off for Horde Breaker rangers; it now describes the Hunter's Prey question.

### New findings

- **Countercharm missed Frightened from class features**: fixed, see "Found and fixed during the run".
- **Push can land a creature on another token** (nit). The goblin pushed 10 ft ended on the ogre's square; Push only tests walls. **Fixed (1.1.0 nits): `pushToken()` skips a landing square another non-dead token holds and tries the shorter distance.**
- **Graze hover says "the attack missed"** when hit or miss is hidden from the player (nit, a small leak). **Fixed: the hover reads "if the attack missed" unless the user can see the miss.**
- **Reaction labels go stale until the card redraws** (nit). After Shield or Defensive Duelist on one attack, an earlier attack's button keeps the "cast it" text until something redraws that card; the click still does the "already up" path. **Fixed: `initReactions()` redraws the attacks against that creature when its Shield or Defensive Duelist effect appears or ends.**
- **Hidden-DC half of R5 can't come up for players** (note). A player only gets d20 buttons on rolls they can edit, which are their own, and dnd5e always shows the author their DC. The hidden attack result half works (Precision Attack, Maneuver and Stroke of Luck shown on hidden misses).

### Other modules

- **BLFX** (`boss-loot-assets-premium`) deletes an instantaneous spell's area one second after it is placed (its "delete template" setting, instantaneous only). Area targeting runs at placement, before that, so targets are still found. Instant Areas' remove button and turn-end cleanup then have nothing left to do. Concentration areas (Cloud of Daggers) are kept.
- **BLFX and Automated Animations (JB2A)** both animate the same unarmed strikes and the same Cloud of Daggers area in this world, so some actions show two animations. The module's own attacks (Hew, Nick, Flurry strikes) animate once per module at the right target; turn prompt damage sets the GM's targets first, as designed for BLFX.
- dnd5e 6.1's display-only grouping of identical monsters in the tracker is separate from the module's initiative groups and doesn't interfere.
