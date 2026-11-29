# Other official books audit (2026-11-22)

What the official books installed in Foundry offer beyond the Player's Handbook, matched against the patterns Handy Haversack already has and the releases planned on the road to 1.2.0. Nothing here is built. Each release chat reads the items again, drops anything the item already does, and asks the owner the design questions.

## How this was checked

- Every Item pack of the books below was copied out of Foundry's data folder and read as LevelDB. Level comes from the class or subclass ItemGrant advancement that grants the feature, spell level from the spell.
- Scope rule (owner, 2026-11-22): levels 1 to 10, no Portent. 2014 content counts when no 2024 version of the same feature exists (owner, 2026-11-22, added after the first pass). Features past level 10 are listed at the end, not in the tables.
- Left out when the item already does the work: an active effect that dnd5e applies by itself (Inflict Doubt and Disruptive Tune change `system.rolls.attack.mode` and `system.attributes.concentration.roll.mode`), an activity that rolls and spends the use with nothing left to the table, and a feature that only casts a spell without a slot.
- Many book items have an empty `system.identifier`. dnd5e then derives it from the name (`formatIdentifier(name)` in `dnd5e.mjs`, which `identifiedItems` uses), so `featureItem()` finds `Power of Shadow` as `power-of-shadow`. The identifier column shows the stored value, or the derived one in brackets.
- Pack ids are Foundry compendium keys. The `_id` is given where the pack text matters for a lookup.

| Book | Module | Rules | What was found |
|---|---|---|---|
| Heroes of Faerûn | `dnd-heroes-faerun` | 2024 | Subclasses, feats, 19 spells. Most matches below |
| Forge of the Artificer | `dnd-forge-artificer` | 2024 | The 2024 Artificer, four subclasses, Dragonmarks |
| Arcana Unleashed | `dnd-arcana-unleashed` | 2024 | Arcane Archer, school wizards, feats, 33 spells |
| Horrors Within (Ravenloft) | `dnd-ravenloft-horrors-within` | 2024 | Grave, Hollow Warden, Phantom, Shadow Sorcery, Undead Patron, Dark Gifts |
| Dungeon Master's Guide | `dnd-dungeon-masters-guide` | 2024 | Blessings, charms, hazards, monster features. No class features, nothing matched |
| Tasha's Cauldron of Everything | `dnd-tashas-cauldron` | 2014 | Read in full. Anything with a 2024 version elsewhere is left to that version. The rest is in "Tasha's Cauldron: 2014 features with no 2024 version" |
| Phandelver and Below, Tomb of Annihilation, Deadfall | adventure modules | mixed | Loot, blessings, backgrounds. Nothing matched |
| Heroes of the Borderlands | `dnd-heroes-borderlands` | unknown | The folder holds only `assets`. No `module.json` and no packs, so there is nothing to read |

## The best ten

Ranked by value for the size of the change. Sizes: row (a table row on an existing system), small (a row plus a short check), new code (a new modifier or helper).

| # | Pick | Items | Pattern | Size | Where |
|---|---|---|---|---|---|
| 1 | Eight spell rows for turn prompts | Festering Blast, Grave Ground, Cacophonic Shield, Doomtide, Spellfire Storm, Elemental Suffusion, Inflict Doubt, Uncertain Footing | `turn-prompts.js` `ROWS` | row each (one needs a new `find`) | New release after 1.1.5, or beside 1.1.3 |
| 2 | Aura of Elemental Shielding | Noble Genies paladin 7 | `aura-marker.js` | small | 1.1.3 |
| 3 | Dropping to 0 hit points | Strength of the Grave (Shadow Sorcery 3), Unholy Resuscitation in Necrotic Husk (Undead Patron 10) | `damage-prompts.js` | small | 1.1.4 or a new patch |
| 4 | Bonus to a failed roll by someone nearby | Flash of Genius (Artificer 7), Arcane Omens (origin feat), Spell Resistant (feat), Sustained Symbiosis (Symbiotic Being, Dark Gift) | Countercharm and Cutting Words machinery | new code, one file per feature on shared helpers | New patch |
| 5 | Arcane Shot | Arcane Archer fighter 3, eight options | `maneuvers.js` | new code, the largest of the ten | New patch |
| 6 | Once-per-turn dice rows | Polar Strikes (Winter Walker 3), Pull of Death (Grave 3), Arcane Jolt (Battle Smith 9), Lightning Launcher (Armorer 3) | `strike-dice.js` `DEFINITIONS` | row each (Pull of Death also covers spells) | New patch |
| 7 | Damage parts with a tag | Alchemical Savant (Alchemist 5), Guided Precision (Cartographer 5), Arcane Firearm (Artillerist 5), Arcane Overload (origin feat) | `damage-dice.js`, Potent Spellcasting | small each | Same patch as 6 |
| 8 | Elemental Smite with the smite picker | Noble Genies paladin 3 | 1.1.5 Smite picker | small, rides on 1.1.5 | Built in 1.1.5 |
| 9 | Ignore Resistance | Biting Cold (Winter Walker 3), Arcane Necrosis (Undead Patron 6), Overwhelming Necrosis (Necromancer 6), Searing Spellfire (feat), Death Touch (Touch of Death, Dark Gift) | Elemental Adept in `damage-dice.js` | small, one table | Same patch as 6 |
| 10 | Rogue and attack-roll rows | Strike Fear (Scion of the Three 9), Wails from the Grave (Phantom 3), Street Justice (feat), Last Stand (Purple Dragon Commandant, feat) | Cunning Strike, Sneak Attack, advantage engine | row to small | New patch |

### Best from the 2014 pack

These come from the Tasha's section further down. Each is a 2014 feature with no 2024 version in any installed book.

| # | Pick | Items | Pattern | Size |
|---|---|---|---|---|
| A | Spirit Shroud | Spirit Shroud, spell 3 (cleric, paladin, wizard) | Hunter's Mark and Hex dice while concentrating (`mark-and-hex.js`) | small |
| B | Giant's Might and Runic Shield | Rune Knight 3 and 7 | Strike dice row, and a reaction that rerolls an attack on an ally (`rerollD20()`) | row, and new code |
| C | Genie's Wrath | The Genie warlock 1 | Strike dice row with a flat proficiency bonus and a type chosen per patron (Hunter's Prey's option flag) | small |
| D | Tasha's Caustic Brew | Spell 1 | Turn prompt row on the effect, damage at the start of the target's turn | row, with a check |
| E | Unfailing Inspiration | College of Eloquence 6 | `bardic-inspiration.js` keeps the die on a failed roll | small |

## Releases the picks could ride on

The road to 1.2.0 makes every release a 1.1.x patch and the last 1.2.0. Picks 2 and 8 fit releases already planned. The rest are new patches the owner can number 1.1.6 and up, in any order; none depends on 1.1.3 to 1.1.5.

| Slot | Contents | Model |
|---|---|---|
| 1.1.3 (planned) | Add Aura of Elemental Shielding next to Devotion, Warding and Alacrity | Opus 5.5, medium, as already planned |
| 1.1.5 (planned) | Add Elemental Smite to the Smite picker work | Opus 5.5, high, as already planned |
| 1.2.0 (planned) | Opportunity attack features of these books (see the movement table) | Opus 5.5, high, as already planned |
| New: spell rows and 0 HP | Picks 1 and 3 | Sonnet 5.5, high: tables on a pattern that exists, with smoke cases |
| New: strike dice, damage parts, Ignore Resistance | Picks 6, 7 and 9 | Sonnet 5.5, high |
| New: bonus reactions | Pick 4 | Opus 5.5, medium: four features on one shared helper |
| New: Arcane Shot | Pick 5 | Opus 5.5, high: a picker, saves and effects |
| New: rogue and attack-roll rows | Pick 10 | Sonnet 5.5, medium |

## Multi-ray spells (`multi-ray.js` `SPELLS`)

Spellfire Flare is already in. Nothing else in these books fires one blast per slot level or per level step as separate attack rolls on its own card.

| Item | Why it was checked | Verdict |
|---|---|---|
| Elminster's Effulgent Spheres (Heroes, `effulgent-spheres`, level 6) | Spheres fire as separate bonus action attacks | Level 6 spell, out of scope, and it is a bonus action per sphere, which is a different shape |
| Blade of Disaster (Heroes, level 9) | Two attacks per turn | Out of scope |

## Turn prompts (`turn-prompts.js` `ROWS`)

The existing rows cover the shapes needed: `emanation` (distance from a concentrating caster), `region` (a dnd5e region carrying `flags.dnd5e.item`), `effect` (Searing Smite's pattern, an effect whose `sourceItem()` is the spell) and `own` (the caster's own turn while concentrating). The identifiers below are what `ROWS` would match.

| Book, item | Identifier, pack id | Lvl | Shape | What the item does | What stays with the table | Size | Slot |
|---|---|---|---|---|---|---|---|
| Heroes, Cacophonic Shield | `cacophonic-shield`, `dnd-heroes-faerun.options` (`hofCacophonicShi`) | 3 | Self emanation, 10 ft, concentration. `emanation` row, `when: IN_AREA`, `use: "save"` | Save activity (3d6 thunder, Deafened) and the Shielded and Deafened effects | A save when a creature enters or ends its turn in the area. The caster can exempt creatures, and the row leaves out the caster's side like Spirit Guardians | row | Pick 1 |
| Heroes, Doomtide | `doomtide`, same pack (`hofDoomtide00000`) | 4 | 20-ft Sphere region, concentration. `region` row | "Cast and Save" activity and a "Doomed" effect (-1d6 on saves until the target's turn ends) | Saves on entering and ending a turn inside, once per turn. The sphere moves 10 ft as a Bonus Action, which dnd5e does not track | row | Pick 1 |
| Heroes, Spellfire Storm | `spellfire-storm`, same pack (`hofSpellfireStor`) | 4 | 20-ft Cylinder region, concentration. `region` row | "Cast and Save" activity (4d10 radiant) | Save on first entry in a turn and on ending a turn there. The spell-dissipates check on casting is manual | row | Pick 1 |
| Heroes, Songal's Elemental Suffusion | `elemental-suffusion`, same pack (`hofSongalsElemen`) | 5 | The caster's own turn start while concentrating. `own` row, `use: "save"` | "Per Turn Save" activity (2d6, Prone) | The pulse itself, aimed at creatures the caster chooses in 15 ft. The prompt takes the presser's targets as Call Lightning does | row | Pick 1 |
| Arcana Unleashed, Festering Blast | `[festering-blast]`, `dnd-arcana-unleashed.spells` (`aunFesteringBlzT`) | 4 | Effect from the spell (Poisoned). `effect` row, two timings: start of the target's turn damage, end of its turn repeat save | "Ongoing Poison Damage" and "Repeat Save" activities | Both prompts. The effect itself is dnd5e's | row, two rows with different `when` and `use` | Pick 1 |
| Arcana Unleashed, Grave Ground | `grave-ground` (`aunGraveGroundcR`) | 5 | Region, concentration, enemies only. `region` row | "Grave Ground Save" activity | A save when an enemy enters or ends its turn there. The squares are up to four 10-ft squares, so the area is a region dnd5e may not place for this spell: check the activity's template first | row, with a check | Pick 1 |
| Arcana Unleashed, Inflict Doubt | `inflict-doubt` (`aunInflictDoubTp`) | 3 | Effect from the spell, repeat save at the target's turn end. `effect` row, `when: END`, `use: "save"` | Effect (Disadvantage on D20 Tests) through dnd5e's own roll-mode changes | The repeat save | row | Pick 1 |
| Arcana Unleashed, Uncertain Footing | `uncertain-footing` (`aunUncertainForz`) | 2 | Same as Inflict Doubt | Effect "Hampered" (Speed multiplier 0.5) | The repeat save. "Can't take the Dash action" is the table's | row | Pick 1 |
| Horrors Within, Wrath of the Wild | Derived `wrath-of-the-wild`, `dnd-ravenloft-horrors-within.options` (`rhwHWWrathofth3C`) | Hollow Warden 3 | The ranger's own turn start while transformed. Needs a new check that the transformation effect is on, like `self` with an effect test | "Unnerving Aura" save activity (`turnStart`) | The prompt at each turn start, aimed at creatures the ranger chooses in 10 ft | small | Pick 1, last |

Checked and dropped: Inflict Doubt and Disruptive Tune need no mark rows, because their effects already change roll modes. Dirge (Heroes, level 6) and Lightning Ring (Arcana, level 8) are the same shape as Cacophonic Shield but past level 10. Enervation (Arcana, 5) and Spirit Lantern (Arcana, 5) have bonus action activities the item already provides.

## Spell marks read at roll time (`marks.js` `MARKS`)

Few of these need a mark, because the book authors put real changes on most effects.

| Item | Identifier, pack id | Lvl | Shape | Automated by the item | Left to the table | Size | Slot |
|---|---|---|---|---|---|---|---|
| Heroes, Elminster's Elusion | `elusion`, `dnd-heroes-faerun.options` (`hofElminstersElu`) | 2 | Self mark. Advantage on saves against spells or magical effects, and a successful save takes no damage where half applied | An empty tracker effect for 10 minutes | Both halves. Advantage needs a save-side reading of the card's item type (the way 1.1.1's Psychic Defenses reads it). Half to none needs a `dnd5e.preCalculateDamage` hook like `spared.js` | small, two parts | New patch |
| Forge, Guardian: Thunder Pulse | `thunder-pulse` (`efaThunderPulse0`) | Armorer 3 | Self mark, Disadvantage on attacks against anyone but the armorer, row like `goadingAttack` with `notVs` | The effect "Thunderous Disadvantage" (until the armorer's next turn start) | Placing it on a hit, and the Disadvantage | small, row plus a hit-triggered placement | Pick 10 slot |
| Heroes, Cold Caster | `cold-caster` (`hofColdCaster000`) | general feat | On a Cold damage hit, once per turn, the target subtracts a die from its next save before the end of the caster's next turn | An activity "Negate Creature's Defense" that does nothing to the target | The effect on the target and the save penalty. The effect form Doomtide uses (`system.bonuses.abilities.save` with a negative die) would do it | small, a placed effect like Stunning Strike's | New patch |
| Heroes, Harper Teamwork (Withering Wordplay) | `harper-teamwork` (`hofHarperTeamwor`) | feat | After the Help action on an attack, the enemy has Disadvantage on its next save | A reminder effect | Detecting the Help action, which dnd5e does not log | skip | |

## Damage dice and damage parts (`damage-dice.js`, Potent Spellcasting)

| Item | Identifier, pack id | Lvl | What it adds | Already in the item | Left to the table | Size |
|---|---|---|---|---|---|---|
| Forge, Alchemical Savant | `alchemical-savant`, `dnd-forge-artificer.options` (`efaalcAlchemical`) | Alchemist 5 | Intelligence modifier (minimum +1) on one acid, fire or poison damage roll or one healing roll of a spell cast through Alchemist's Supplies | Activities that roll a bonus, no tie to the cast | Gating on the spell's damage type and on the focus. A tag on the first matching roll of a cast, which the player can switch off when the focus was something else | small |
| Forge, Guided Precision | `guided-precision` (`efacarGuidedPrec`) | Cartographer 5 | Intelligence modifier on one damage roll of a Cartographer spell, or on a hit against a creature carrying the caster's Faerie Fire. Once per turn | An activity that spends the 1-per-turn use | Gating on the Cartographer spell list and Faerie Fire's mark. `marks.js` already knows Faerie Fire | small |
| Forge, Arcane Firearm | `arcane-firearm` (`efaartArcaneFire`) | Artillerist 5 | A d8 added to one damage roll of an Artificer spell cast through the firearm | An activity that rolls 1d8 | Which item is the firearm (a wand, staff, rod or Martial ranged weapon the player carved). The d8 is rolled by hand. A tag with a die, with the firearm check left to the player | small |
| Arcana, Arcane Overload | `[arcane-overload]`, `dnd-arcana-unleashed.feats` (`aunArcaneOverlB1`) | origin feat (Crucible Storm Chaser) | Proficiency bonus on one damage roll of an Evocation spell, once per Long Rest | An activity "Power Surge" that spends the use | Adding it to the right roll and gating on the Evocation school | row, with `system.school` |
| Heroes, Spellfire Adept (Fueled Spellfire) | `spellfire-adept` (`hofSpellfireAdep`) | general feat | Roll up to two Hit Dice and add the total to one radiant damage roll of a spell, once per turn, Hit Dice spent | An activity that spends one Hit Die | The roll, the second die, once per turn | new code: a picker for the die count and a Hit Dice spend. Shared with Evocation Adept |
| Arcana, Evocation Adept (Fueled Evocation) | `evocation-adept` (`aunEvocationAdep`) | feat, level 4+ | The same for an Evocation spell, any damage type | Two activities (smallest or largest Hit Die) with a scaling formula | As above | New code, shared with Spellfire Adept |

Not worth building: Chemical Mastery (Alchemist 15), Improved Defender (Battle Smith 15) and Ominous Strikes (Hollow Warden 15).

## Ignore Resistance (Elemental Adept in `damage-dice.js`)

`damage-dice.js` already sets dnd5e's `IGNORE_RESISTANCE` roll property on `dnd5e.preCalculateDamage` for Elemental Adept's type. Each row below is a fixed type and a scope, so one table covers them.

| Item | Identifier, pack id | Lvl | Type and scope | Left to the table |
|---|---|---|---|---|
| Heroes, Frigid Explorer (Biting Cold) | `frigid-explorer`, `dnd-heroes-faerun.options` (`hofWiwFrigidExpl`) | Winter Walker 3 | Cold, from weapon attacks, Ranger spells and Ranger features | The type override by hand |
| Ravenloft, Grave Touched (Arcane Necrosis) | derived `grave-touched`, `dnd-ravenloft-horrors-within.options` (`rhwUPGraveToucq1`) | Undead Patron 6 | Necrotic, from attacks, Warlock spells and Warlock features. Also lets the warlock change a damage spell's type to Necrotic once per turn, which is a second row of the same kind as Transmuted Spell | The override. The type change is a button under spell damage |
| Arcana, Grave Power (Overwhelming Necrosis) | `grave-power`, `dnd-arcana-unleashed.subclasses` (`aunGravePower000`) | Necromancer 6 | Necrotic, from Wizard spells and Wizard features, while holding the spellbook | The item's own note says to apply it by hand |
| Heroes, Spellfire Adept (Searing Spellfire) | `spellfire-adept` | general feat | Radiant, any damage roll | Applied by hand |
| Ravenloft, Touch of Death (Death Touch) | `touch-of-death`, `dnd-ravenloft-horrors-within.options` (`rhwTouchofDeathA`) | Dark Gift | Necrotic, from the Chill Touch it grants | Applied by hand |

Size: small (one table, one setting). The "while holding the spellbook" and "Warlock spells" scopes need a source check on the damage message's item.

## Once-per-turn strike dice (`strike-dice.js` `DEFINITIONS`)

The row shape is `{ id, setting, identifiers, scale, byLevel, types, flag, hit, spends?, yourTurn? }`.

| Item | Identifier, pack id | Lvl | Dice, condition | What the item does | Leaves | Size |
|---|---|---|---|---|---|---|
| Heroes, Frigid Explorer (Polar Strikes) | `frigid-explorer`, `dnd-heroes-faerun.options` | Winter Walker 3 | 1d4 Cold, 1d6 at Ranger 11. Weapon hit, once per turn. Scale value `scale.frigid-explorer.die` | A "Polar Strike" damage activity. The item's note says to track the limit by hand | The button and the once-per-turn flag | row (`hit: weaponHit`, `types: ["cold"]`) |
| Ravenloft, Circle of Mortality (Pull of Death) | derived `circle-of-mortality`, `dnd-ravenloft-horrors-within.options` (`rhwCSCircleofMOG`) | Grave 3 | `@scale.circle-of-mortality.death-die` Necrotic, 1d6 at 11. Once per turn, on a spell damage or an attack hit, against a creature missing any hit points | A "Pull of Death" damage activity | The button, the missing-hit-points test (Colossus Slayer already reads target HP), and the spell damage case, which `weaponHit` and `attackHit` do not cover | small |
| Forge, Arcane Jolt | `arcane-jolt`, `dnd-forge-artificer.options` (`efabatArcaneJolt`) | Battle Smith 9 | 2d6 Force on a magic weapon hit, once per turn, spends one of Intelligence-modifier uses. Also "Restorative Energy" (2d6 healing to one creature in 30 ft) | Two activities, damage and heal, with the use consumed | The button, a magic-weapon test, and the once-per-turn flag. The Steel Defender hit is out of scope | row with `spends: true` (as Dread Ambusher), plus a magic check |
| Forge, Infiltrator: Lightning Launcher | `lightning-launcher` (`efaLightningLaun`) | Armorer 3 | Extra 1d6 Lightning on a hit with the launcher, once per turn | An "Extra Damage" activity | The button and the once-per-turn flag. Needs the hit to come from that weapon | row with an item check |

Dropped: Hungering Might (Hollow Warden 7), a heal under Bloodied and transformed, once per turn. The item has a level-gated activity for it.

## Subclass features the same shape as ones already built

| Item | Pack id | Lvl | Pattern | Item automates | Left to the table | Size | Slot |
|---|---|---|---|---|---|---|---|
| Heroes, Strike Fear | `strike-fear`, `dnd-heroes-faerun.options` (`hofSotStrikeFear`) | Scion of the Three 9 | A Cunning Strike option, cost 1d6, Wis save, Frightened (`STRIKES` in `cunning-strike.js`) | "Terrify" save activity with its effect, and a "Cunning Sneak Attack" damage activity | Fitting it into the picker. Today `STRIKES` lists only the PHB's six | row | Pick 10 |
| Ravenloft, Wails from the Grave | derived `wails-from-the-grave`, `dnd-ravenloft-horrors-within.options` (`rhwPRWailsfromLz`) | Phantom 3 | A button under Sneak Attack damage that rolls half the Sneak Attack dice (rounded up) as Necrotic to a second creature within 30 ft of the first. Dexterity-modifier uses | A damage activity with `ceil(@scale.rogue.sneak-attack.number / 2)` dice that spends a use | Tying it to a Sneak Attack that just landed and to the second target. Small gain over the activity | small, low value | Optional |
| Heroes, Elemental Smite | `elemental-smite`, `dnd-heroes-faerun.options` (`hofOngElementalS`) | Noble Genies 3 | Right after Divine Smite, spend Channel Divinity for Dao's Crush (grapple), Djinni's Escape, Efreeti's Fury (2d4 fire) or Marid's Surge (Strength save, push). Four activities that consume Channel Divinity | The activities, with effects | The trigger (after a Divine Smite entry on the hit) and a second picker | small on top of the 1.1.5 picker, once that picker exists | 1.1.5 |
| Arcana, Arcane Shot | `arcane-shot` (`aunArcaneShot000`) and each option, `dnd-arcana-unleashed.subclasses` | Arcane Archer 3 | The Maneuvers pattern (`maneuvers.js`): one picker under a ranged hit with an Ammunition weapon, once per turn, the Arcane Shot Die (d6, d8 at 10, d10 at 15) added to the hit, one use spent, save posted from the option's activity, effect applied on a fail | Per option: an activity with the save, the die formula (`@scale.arcane-archer.arcane-shot.die`) and consumption of the Arcane Shot item; effects for Banishing, Beguiling, Enfeebling, Grasping and Shadow | The picker and the once-per-turn rule. Piercing Shot and Seeking Shot replace the attack roll, so they stay on the sheet. Ever-Ready Shot (10) refills one use at Initiative | new code | Pick 5 |
| Arcana, Curving Shot | `curving-shot` (`aunCurvingShot00`) | Arcane Archer 7 | A button after a missed Ammunition attack that posts another attack against a creature within 60 ft of the first, like Nick and Hew (`rollFromCard()`) | A bonus action utility activity | The second attack | small, rides with Arcane Shot | Pick 5 |
| Ravenloft, Path to the Grave | derived `path-to-the-grave` (`rhwCSPathtotheCb`) | Grave 3 | Cleric Channel Divinity curse until the next turn: Disadvantage on the target's attacks and saves, and any hit by the cleric or an ally can end it for extra damage equal to the cleric level | A curse activity with an effect and an "End Curse Early" damage activity | The Disadvantages (an effect only) and a button under any hit on the cursed target, for allies as well. The end-early button needs the cursed target recognised on someone else's hit | new code. Checked 2026-11-27: the effect gives Disadvantage on saves and death saves only, not on attacks | Later |
| Heroes, Bloodthirst | `bloodthirst`, `dnd-heroes-faerun.options` (`hofSotBloodthirs`) | Scion of the Three 3 | When an enemy within 30 ft becomes Bloodied but not killed, the rogue can teleport next to it and attack. A prompt in the shape of `damage-prompts.js` | An "Expend Use" activity | The trigger. Needs a Bloodied-threshold watch on `dnd5e.applyDamage`, the 0 HP drop's sibling | new code, shares a trigger with Sentinel at Death's Door | Built in 1.3.2 (How and Why 7zzv) |

## Save buttons like Heat Metal

| Item | Identifier, pack id | Lvl | Shape | Item automates | Left to the table | Size |
|---|---|---|---|---|---|---|
| Heroes, Fairy Trickster (Flustering Strike) | `fairy-trickster`, `dnd-heroes-faerun.options` (`hofFairyTrickste`) | general feat | An icon under any hit, spends one of proficiency-bonus uses, Wis save or Disadvantage on saves until the end of the attacker's next turn. The Stunning Strike pattern with a feat's use | Two save activities (Charisma or Dexterity) that spend the use, and an effect | The icon under a hit, the target on the card, the effect on a fail | small |

## Reactions (`reactions.js`, Shield, Cutting Words, Countercharm)

| Item | Identifier, pack id | Lvl | Shape | Item automates | Left to the table | Size | Notes |
|---|---|---|---|---|---|---|---|
| Forge, Flash of Genius | `flash-of-genius`, `dnd-forge-artificer.options` (`efaFlashofGenius`) | Artificer 7 | A reaction under a failed check or save by the artificer or a creature within 30 ft: add Intelligence modifier (minimum +1), Intelligence-modifier uses. The creature must see it | A reaction utility that spends a use | Adding the bonus to the roll, the 30 ft and sight check, GM side. Reuse Countercharm's `reactorsNear()` and `addBonusToRoll()`. The Cartographer's Ingenious Movement (9, a 30-ft teleport on the same reaction) stays on the sheet | new code | Biggest of the four. |
| Arcana, Arcane Omens | derived `arcane-omens`, `dnd-arcana-unleashed.feats` (`aunArcaneOmensJK`) | origin feat (Seer Apprentice) | Reaction under a failed save by the user or a creature within 30 ft: add 1d4. Proficiency-bonus uses | A reaction activity that spends a use, no roll | The bonus | new code, same helper as Flash of Genius with a die instead of a modifier | Level 1 feature, so it runs from the first session |
| Arcana, Spell Resistant (Magic Resistant) | `spell-resistant` (`aunSpellResistan`) | feat, level 4+ | Roll modifier under the user's own failed save against a spell or magical effect: add a die. Proficiency-bonus uses | An activity that rolls the die and spends a use. The note says to add it to the save by hand | The add, and a test that the save came from a spell card | small, a roll modifier like Indomitable | The pack text hides the die in an inline roll, so read its formula when building. What counts as a magical effect needs an owner decision, since a save card shows the source item only |
| Ravenloft, Symbiotic Being (Sustained Symbiosis) | `symbiotic-being` (`rhwSymbioticBein`) | Dark Gift | Roll modifier under the user's own failed save: spend a Hit Die, add the roll. Proficiency-bonus uses | Two reaction activities (smallest or largest Hit Die) that spend die and use | The add | small, shares the Hit Dice spend with Fueled Spellfire | |
| Arcana, Divination Adept (Prescient Intervention) | `divination-adept` (`aunDivinationAde`) | feat, level 4+ | Reaction: Advantage or Disadvantage on a d20 within 60 ft, once per Long Rest, back after a Divination spell | A reaction activity and a "Restore Use" activity | Applying it after the roll. That is `rollModeIntoD20()` and falls under the owner's `lateAdvantage` setting | small on top of the late advantage machinery, off by default with that setting | Timing rule: after the roll only behind the late advantage setting |
| Ravenloft, Gathered Whispers (Unearthly Scream) | `gathered-whispers` (`rhwGatheredWhisp`) | Dark Gift | Reaction when hit: add proficiency bonus to AC, which can turn the hit into a miss. Raise the saved AC like Parry and Defensive Duelist (`changeTargetAC()`), undoable | A reaction activity with a use | The AC change | small, a Defensive Duelist copy | |
| Ravenloft, Sentinel at Death's Door | derived `sentinel-at-deaths-door`, `dnd-ravenloft-horrors-within.options` (`rhwCSSentinelaOa`) | Grave 6 | Reaction when the cleric or a Bloodied creature within 60 ft is hit: halve the damage (round down), and cancel Critical Hit effects. Wisdom-modifier uses | A reaction utility that spends a use | Halving the damage roll, like Cutting Words on damage but dividing, and the critical rider | new code, medium | Not on the owner's dropped list: that list covers Interception and Deflect Attacks, whose PHB items already heal. This one halves |
| Arcana, Instinctive Charm | `instinctive-charm` (`aunInstinctiveCh`) | Enchanter 10 | Reaction when hit by an attacker within 30 ft: Wis save, on a fail the attack misses or redirects | A save activity and a "Restore Use" activity | The miss, and redirecting to another target | new code, low priority | |
| Heroes, Song of Defense | `song-of-defense` (`hofBldSongofDefe`) | Bladesinger 10 | Reaction while Bladesong is on: spend a slot, reduce the damage by five times the slot level | A reaction activity that spends the slot | Reducing the damage. No pattern today reduces damage after it lands | new code | Skip for now |

## Dropping to 0 hit points (`damage-prompts.js`)

| Item | Identifier, pack id | Lvl | Shape | Item automates | Left to the table | Size |
|---|---|---|---|---|---|---|
| Ravenloft, Power of Shadow (Strength of the Grave) | derived `power-of-shadow`, `dnd-ravenloft-horrors-within.options` (`rhwSSPowerofShNG`) | Shadow Sorcery 3 | Charisma save, DC 5 plus the damage taken. On a success, hit points become Charisma modifier plus Sorcerer level. Once until a Long Rest. Same shape as Undead Fortitude with a different ability and a use | A "Strength of the Grave" save activity and a "Heal on Success" activity that spends the use | The trigger, the roll and the hit point set. Reuse the `fortitude` use with a configurable ability, healing amount and use spend, plus the critical and radiant exceptions the row does not have | small |
| Ravenloft, Necrotic Husk (Unholy Resuscitation) | derived `necrotic-husk` (`rhwUPNecroticHYI`) | Undead Patron 10 | On dropping to 0, not killed outright: a 30-ft Emanation Con save for 2d10 plus Charisma modifier Necrotic, and the warlock drops Exhaustion and stands up on a hit point amount. Short Rest use | An activity with consumption of exhaustion, hit points and the use | The trigger. Death Burst's `use: "card"` posts the card from the item, so the row is the same, with the warlock's own hit point change left to the activity | small |

Boon of Desperate Resilience (Heroes epic boon) and Persistent Wrath (Hollow Warden 15) are past level 10.

## Advantage engine and conditions (`advantage.js`, `marks.js`)

Cheap rows once the 1.1.1 feature-rule machinery is in.

| Item | Identifier, pack id | Lvl | Rule | Item automates | Size |
|---|---|---|---|---|---|
| Heroes, Street Justice (Headlock) | `street-justice`, `dnd-heroes-faerun.options` (`hofStreetJustice`) | general feat | Allies have Advantage against a creature the feat's holder grapples. The Grappler rule in `FEATURE_RULES` already finds the grappler from the Grappled effect's origin, so this is the same lookup with the holder as the grappler and the attacker as someone else | Nothing, the effect is empty | row |
| Heroes, Purple Dragon Commandant (Last Stand) | `purple-dragon-commandant` (`hofPurpleDragonC`) | general feat | Advantage on attack rolls while Bloodied (hit points at or below half). A `who: "feature"` tag on the attacker's rolls | Nothing | row |
| Heroes, Lords' Alliance Agent (Reassert Honor) | `lords-alliance-agent` (`hofLordsAlliance`) | origin feat | Advantage on the next attack against an enemy that damaged an ally within 5 ft, until the end of the next turn | A reminder effect | skip, the trigger needs damage tracking per ally |

## Features that wait for movement tracking (1.2.0)

| Item | Identifier, pack id | Lvl | What needs movement or opportunity attacks |
|---|---|---|---|
| Heroes, Zhentarim Ruffian (Exploit Opening) | `zhentarim-ruffian`, `dnd-heroes-faerun.options` (`hofZhentarimRuff`) | origin feat | Roll damage dice twice for an Opportunity Attack and take either |
| Heroes, Zhentarim Tactics (Retaliate) | `zhentarim-tactics` (`hofZhentarimTact`) | general feat | Opportunity Attack against a creature that just hit the holder in melee |
| Ravenloft, Wrath of the Wild (Prowling Retribution) | `wrath-of-the-wild` | Hollow Warden 3 | Opportunity Attack against a creature within 5 ft that damaged the ranger or an ally while transformed |
| Heroes, Tyro of the Gauntlet (Stand as One) | `tyro-of-the-gauntlet` (`hofTyrooftheGaun`) | origin feat | A reaction that stops a push or pull on an adjacent ally. Fits where `pushToken()` is called |
| Heroes, Cacophonic Shield, Doomtide and Spellfire Storm | see the turn prompt table | 3 to 4 | The "enters the area mid-move" saves, which turn prompts cannot see |

## Tasha's Cauldron: 2014 features with no 2024 version

Every Tasha's item was checked for a 2024 twin by name and by rename. These have one and are left to it: the Artificer and its Alchemist, Armorer, Artillerist, Battle Smith and Cartographer (Forge of the Artificer), Bladesinging (Heroes of Faerûn, now Bladesinger), Phantom (Horrors Within), Aberrant Mind, Clockwork Soul, Way of Mercy, Circle of Stars, Fey Wanderer, Oath of Glory, Psi Warrior and Soulknife (PHB 2024 under new names where renamed), the Summon spells and Mind Sliver (PHB), Blade of Disaster (Heroes), and the feats Chef, Crusher, Fey-Touched, Piercer, Poisoner, Shadow-Touched, Skill Expert, Slasher, Telekinetic and Telepathic (PHB).

What is left has no 2024 version in any installed book: sixteen subclasses (Astral Self, Beast, Creation, Eloquence, Order Domain, Peace Domain, Rune Knight, Order of Scribes, Spores, Swarmkeeper, Fathomless, Genie, Twilight Domain, Watchers, Wild Magic barbarian, Wildfire), eleven spells (Booming Blade, Green-Flame Blade, Lightning Lure, Sword Burst, Intellect Fortress, Spirit Shroud, Summon Shadowspawn, Tasha's Caustic Brew, Tasha's Mind Whip, Tasha's Otherworldly Guise, Dream of the Blue Veil) and five feats (Artificer Initiate, Eldritch Adept, Fighting Initiate, Gunner, Metamagic Adept). The items are in `dnd-tashas-cauldron.tcoe-character-options`, with `rules: 2014` in their source data. Most identifiers are empty in the pack, so dnd5e derives them from the name, and a few derived names collide with PHB ones (Divine Strike, Potent Spellcasting). Everything below is a 2014 reading, so a modifier registers for both rules and lets the item on the sheet be the gate, as 0.9.16 did for Piercer, Crusher and Slasher. A `rules: ["legacy"]` gate would hide the button at a table on the modern rules that still added a Tasha's subclass.

### Strike dice and damage riders

| Item | Identifier, pack id | Lvl | Shape | Item automates | Left to the table | Size |
|---|---|---|---|---|---|---|
| Rune Knight, Giant's Might | derived `giants-might` (`tcoerunGiantsMig`) | Fighter 3 | Once per turn, one weapon or unarmed hit deals the `@scale.rune-knight.die` (1d6, 1d8 at 10) extra damage while the bonus action benefit lasts. Strike dice row with the "Imbued Might" effect as the gate | A damage activity and the effect. The type is picked on the roll | The button on the hit, the once-per-turn rule, and tying the dice to the effect being on | row |
| Genie, Genie's Wrath | `genies-wrath` (`tcoeGeniesWrath0`) | Warlock 1 | Once per turn on any attack roll hit, extra damage equal to the proficiency bonus, type by patron: dao bludgeoning, djinni thunder, efreeti fire, marid cold | No activity at all, text only | The whole feature. Needs a patron choice stored like Hunter's Prey (`registerFeatureOption()`), then a flat `@prof` part instead of dice | small |
| Swarmkeeper, Gathered Swarm | `gathered-swarm` (`tcoeGatheredSwar`) | Ranger 3 | Once per turn right after a hit: 1d6 piercing, or a Strength save to move the target 15 ft, or move yourself 5 ft. Same shape as Open Hand's picker | A damage and a save activity | The picker under the hit, the once-per-turn flag, the 15-ft move (`pushToken()` moves away from the attacker only, so a free direction needs a different move) | new code |
| Order Domain, Divine Strike | derived `divine-strike` (`tcoeordDivineStr`) | Cleric 8 | 1d8 psychic once per turn on a weapon hit (2d8 at 14) | A damage activity, scale `order-domain.die` | The button. The existing `divineStrike` row in `strike-dice.js` matches this slug, offers necrotic and radiant, and reads `scale.cleric.divine-strike`, so the 2014 Order item needs its own scale path and the type fixed to psychic | row, with the check |
| Twilight Domain, Divine Strike | derived `divine-strike` (`tcoetwiDivineStr`) | Cleric 8 | The same with radiant | A damage activity | As above, type fixed to radiant | row |
| Peace Domain, Potent Spellcasting | derived `potent-spellcasting` (`tcoepeaPotentSpe`) | Cleric 8 | Wisdom modifier on cleric cantrip damage | Nothing | `potent-spellcasting.js` reads only `blessed-strikes-potent-spellcasting`, so this 2014 item is not found. Add its slug and check `system.classIdentifier` | row |
| Spirit Shroud (spell) | `spirit-shroud` (`tcoeSpiritShroud`) | Spell 3, concentration | Extra 1d8 radiant, necrotic or cold (chosen at casting) on every attack the caster makes against a creature within 10 ft, plus 1d8 per two slot levels above 3. Like Hunter's Mark's dice, but every hit and keyed to distance, not to a marked target. A hit stops the target regaining hit points until the caster's next turn | A damage activity and a Slowed effect (-10 ft Speed) that dnd5e applies to each creature on its own | The extra dice on each hit, the type, the no-healing note | small, built on `mark-and-hex.js` |

### Reactions, marks and effects

| Item | Identifier, pack id | Lvl | Shape | Item automates | Left to the table | Size |
|---|---|---|---|---|---|---|
| Rune Knight, Runic Shield | derived `runic-shield` (`tcoerunRunicShie`) | Fighter 7 | A reaction when another creature within 60 ft is hit: the attacker rerolls the d20 and uses the new roll. Proficiency-bonus uses. Same engine as Countercharm, with `rerollD20()` on a hostile attack | A reaction utility that spends the use | The reroll, GM side | new code, small on the Countercharm helpers |
| Form of the Beast, Tail | derived `form-of-the-beast` (`tcoebeaFormOfThe`) | Beast barbarian 3 | A reaction when hit by an attack roll from a creature within 10 ft: roll a die (the pack text hides it behind an inline roll) and add it to AC, which can turn the hit into a miss. Parry and Defensive Duelist pattern (`changeTargetAC()`) | Bite, Claws and Tail attack activities only | The reaction. Bite's heal (proficiency bonus, once per turn, below half hit points) and Claws' extra attack stay on the sheet | small, a Parry copy |
| College of Eloquence, Unfailing Inspiration | derived `unfailing-inspiration` (`tcoeeloUnfailing`) | Bard 6 | The Bardic Inspiration die stays when the roll still fails. `bardic-inspiration.js` deletes the effect on use, so the delete waits on the final result when it is known | Nothing | Keeping the die | small |
| College of Eloquence, Unsettling Words | derived `unsettling-words` (`tcoeeloUnsettlin`) | Bard 3 | Bonus action, spends a Bardic Inspiration, the target subtracts the die from its next save before the bard's next turn. The Doomtide effect form (`system.bonuses.abilities.save` negative die) does it | A utility activity, no effect | The effect, placed after rolling the die | small |
| Intellect Fortress (spell) | `intellect-fortress` (`tcoeIntellectFor`) | Spell 3, concentration | Advantage on Intelligence, Wisdom and Charisma saves for the bearer | A resistance effect only (psychic) | The advantage. A save-side mark row, shared with Watcher's Will below | small |
| Oath of the Watchers, Channel Divinity: Watcher's Will | `channel-divinity-watchers-will` (`tcoeWatchersWill`) | Paladin 3 | The same advantage for the paladin and chosen creatures for a minute | A tracker effect that does nothing | The advantage | small, same row type as Intellect Fortress |
| Gunner (feat) | `gunner` (`tcoeFeatGunner00`) | feat | No Disadvantage on ranged attacks within 5 ft of a hostile creature. The nearby foe rule in `advantage.js` already skips Crossbow Expert and, in 2024, Spell Sniper | Nothing | The skip | row (one identifier) |

### Prompts and areas

| Item | Identifier, pack id | Lvl | Shape | Item automates | Left to the table | Size |
|---|---|---|---|---|---|---|
| Tasha's Caustic Brew (spell) | `tashas-caustic-brew` (`tcoeTashasCausti`) | Spell 1, concentration | Effect "Covered in Caustic Brew", 2d4 acid at the start of each of the target's turns. `effect` row, `when: START`, `use: "damage"` | A save activity and a tracker effect. The Foundry note says nothing applies the damage | The damage, and the repeated damage each turn. Check the save activity carries the damage part `rollDamage` needs | row, with a check |
| Circle of Spores, Halo of Spores | derived `halo-of-spores` (`tcoespoHaloOfSpo`) | Druid 2 | Reaction when a creature moves within 10 ft or starts its turn there: Con save or `@scale.spores-circle.die` necrotic. The start-of-turn half is a turn prompt by distance from the druid with no concentration. The "moves into" half waits for 1.2.0 | Damage and save reaction activities | The prompt on turn start | small now, the rest with movement tracking |
| Twilight Domain, Twilight Sanctuary | derived `channel-divinity-twilight-sanctuary` (`tcoetwiTwilightS`) | Cleric 2 | At the end of a creature's turn inside the 30-ft sphere, the cleric grants 1d6 plus cleric level temporary hit points or ends Charmed or Frightened. A turn-end prompt by distance while the sphere lasts, which needs a feature effect to say it is on | A utility and a heal activity | The prompt | small |
| Booming Blade (cantrip) | `booming-blade` (`tcoeBoomingBlade`) | Cantrip | The target takes thunder damage when it moves 5 ft or more willingly before the caster's next turn. The "Booming Energy" effect marks it | Two damage activities and the effect | The movement trigger | Built in 1.3.6 (`move-damage.js`) |
| Lightning Lure (cantrip) | `lightning-lure` (`tcoeLightningLur`) | Cantrip | A failed Strength save pulls the target up to 10 ft toward the caster, then 1d8 lightning if within 5 ft. A GM-side move toward the caster, mirror of `pushToken()` | A save activity | The pull and the conditional damage | new code |

### Feats and class features that need no work

| Item | Why |
|---|---|
| Emboldening Bond (Peace 1) | The "Bonded" effect carries the d4 on every attack, check and save already. Only the once-per-turn limit is left to the table |
| Silver Tongue (Eloquence 3), Bolstering Magic (Wild Magic 6) | Effects the sheet applies, or a table roll with nothing to compute |
| Green-Flame Blade, Sword Burst, Tasha's Mind Whip | Activities already roll everything. Choosing the second target or the one action is the table's |
| Metamagic Adept, Eldritch Adept, Fighting Initiate, Artificer Initiate | They grant options from other lists. A Metamagic Adept sorcerer could be offered `metamagic.js` options if those are matched by item identifier (check in the release chat) |
| Unstable Backlash (Wild Magic 10), Wild Surge (Wild Magic 3) | A random table roll, nothing to compute |
| Fungal Infestation, Spreading Spores (Spores 6, 10), Cauterizing Flames (Wildfire 10), Guardian Coil (Fathomless 6) | Summons, a cube area on a bonus action, or damage reduction after the fact. No pattern fits |

## Found in the 1.3.0 chat

- Death Armor (Heroes of Faerûn spell 2, `death-armor`): built in 1.3.0 as a third retaliation row next to Fire Shield.
- Repulsion Shield (Forge of the Artificer, `repulsion-shield`): a reaction and a charge to push a Large or smaller attacker 15 ft after a melee hit from within 5 ft. Built in 1.3.5 (`repulsion-shield.js`), with a setting to push without the click.
- Lucky Foot (Arcana Unleashed, `lucky-foot`): reroll a 1 on a save or check, then the foot is gone. Built in 1.3.5 (`d20-add-ons.js`): the reroll spends its one use and the item stays.
- Avoidance (Monster Manual, `avoidance`) and the monster and Tasha's sidekick Evasion (`evasion`): built in 1.3.1 with the PHB Evasion in `evasion.js`.
- Leading Evasion (College of Dance 11, `leading-evasion`): Evasion that can be shared with creatures within 5 ft. Above level 10, left out.
- Mounted Combatant's Leap Aside (PHB feat): Evasion for the mount's Dexterity save while ridden. Needs the rider found from the mount. Not built.
- Ring of Evasion (DMG, `ring-of-evasion`): a Reaction and a charge turn a failed Dexterity save into a pass. A Stroke of Luck style button. Not built yet.
- Aura of Evasion (Arcana Unleashed spell) and Circle of Power (PHB spell): an aura gives Evasion or no damage on a pass to everyone inside. Both need the aura's creatures found at save time. Not built.

## Looked at and left out

- Items that already do the work: Bladesong, Spellfire Burst, Group Recovery, Team Tactics, Hunter's Rime, Fortifying Soul, Battle Ready, Eldritch Cannon, Steel Defender and every Greater Mark and Dragonmark that casts a spell without a slot.
- Alter Self and Polymorph features (Wondrous Alteration, Shape-Shifter), summon spells (Summon Dinosaur, Summon Plant, Battle Familiar), teleport features (Benign Transposition), bastion and infusion items, and the Experimental Elixir table.
- Past level 10: Shared Resilience (Banneret 15), Elemental Rebuke (Noble Genies 15), Chilling Retribution (Winter Walker 11), Aura of Malevolence (13), Death's Master (Necromancer 14), Honed Spellfire (14), Spell-Storing Item (Artificer 11), Chemical Mastery (15), Improved Defender (15), Ancient Might (15), Frozen Haunt (15), Divine Reaper (17), Dirge (spell 6), Lightning Ring (spell 8), Moment of Prescience (spell 8) and Aura of Evasion (spell 7). They go in the "Past level 10" parking row in `docs/roadmap-plan.md` when the focus widens.
- Portent: none of these books has it, and it stays out.

## Questions for the release chats

1. Spell Resistant and Arcane Omens: does the button show on every failed save, or only on saves from a spell card? A save from a monster feature has no readable source.
2. Arcane Shot: the picker lists only the options the fighter knows, which is a character choice dnd5e records as ItemChoice advancement. Check that `identifiedItems` finds each option by `identifier` once taken. Answered in 1.2.6: a taken option is an ordinary actor item with its own identifier, so `identifiedItems` finds it.
3. Cold Caster and Thunder Pulse: place the effect automatically on the hit, or add a button as Stunning Strike did? Answered in 1.2.6 (owner): a button, with a setting each to apply without the click.
4. Where to put these in the numbering. The picks beyond 1.1.3, 1.1.5 and 1.2.0 add patches before 1.2.0.
5. Tasha's features: register for both rules and let the item on the sheet decide, as 0.9.16 did, or gate on `legacy`? The first is assumed above.
6. The memory note "no 2014 rules work" is refined to: skip 2014 only where a 2024 version exists. Updated the same session.

## 1.3.4 strike dice (checked 2026-11-27)

- Built: Divine Fury (PHB, Zealot), Hand of Harm (PHB, Mercy), Psionic Strike (PHB, Psi Warrior, an activity of Psionic Power), Celestial Revelation (PHB, Aasimar), Radiant Soul (PHB, Celestial patron).
- Elemental Affinity (Draconic Sorcery): its five sub-items carry a transfer effect that adds `@abilities.cha.mod` to spell damage of their type. Built only as a fallback tag for a sheet without a sub-item, with the type asked like Hunter's Prey (owner's choice).
- Skipped as 2014 twins: Tasha's Hand of Harm and Tasha's Psionic Strike (the Soulknife and Psi Warrior items there).
- No other installed book has an item named Divine Fury, Radiant Soul, Celestial Revelation or Elemental Affinity.

## 1.3.6 movement (checked 2026-11-28)

- Built: Spike Growth (PHB, and the Lizardfolk Geomancer's copy in the Monster Manual), Booming Blade (Tasha's, no 2024 twin), Charger (PHB), Guardian of Faith (PHB) and Trampling Charge (Monster Manual, the Centaur Trooper).
- Left out, the item does the work: the Monster Manual's Charge, Aquatic Charge (Forge) and Tactical Charge are moves only, and Pounce is a legendary move followed by a Rend attack. Nothing rolls after the move.
- Left out, the item does the work: every beast and monster rider that reads "moved 20+ feet straight toward it immediately before the hit" (Boar, Elk, Warhorse, Giant Goat, Gorgon, Peryton, Primeval Owlbear, Animated Boulder, Wereboar, the PHB Beast of the Land's Beast's Strike, Arcana Unleashed's Spirit Trice) has its own "Moving Attack" or "Charging Attack" activity with the extra dice and Prone. The GM picks that activity.
- Skipped as 2014 twins: Tasha's Guardian of Faith, the Tasha's Primal Beast of the Land's Charge, the Unicorn's Charge and the Galeb Duhr's Rolling Charge.
- Seen and not built: the DMG hazards (Brown Mold, Poisonous Gas, Webs, Vicious Vine, the Fire-Casting Statue) are not spells or features. The Fire Elemental's Water Susceptibility needs water on the map.

## 1.4.0 bigger pieces (checked 2026-11-28)

- Built: Wild Magic Surge and Tides of Chaos's forced roll (PHB, Wild Magic Sorcery), Arcane Ward and Projected Ward (PHB, Abjurer), Alert's Initiative Swap (PHB feat).
- Built from Tasha's, no 2024 twin: the Path of Wild Magic barbarian's Wild Surge, which rolls the Wild Magic Eruption table (`tcoe-tables`) when Rage starts. Its Bolstering Magic and Magic Awareness already work from their activities.
- Skipped as a 2014 twin: Tasha's Wild Magic Surge table (`tcoeWildMagicSur`, 50 rows), the 2014 sorcerer table.
- Left out by the levels 1 to 10 rule: Controlled Chaos (Wild Magic 14) and Spell Resistance (Abjurer 14).
- Abjuration Adept (Arcana Unleashed feat) gives temporary hit points on an Abjuration slot cast through its own heal activity, so it needs nothing.
- No other installed book has an Arcane Ward, a Wild Magic Surge or an Initiative Swap.
