# Changelog

I make and test this module alone. I test it a lot, but one person misses things, so please send bug reports on [Discord](https://discord.gg/HXHdzXR6mC).

## 1.4.1 (unreleased)

New features:

- Wild Magic Surge Table and Wild Magic Eruption Table settings: name your own roll table (or paste its uuid) and it is used for the surge, Tides of Chaos and Wild Surge. Left empty, a world table with the book name is used, then the book's own.

Fixes:

- Aura markers now follow the scene you are viewing. Before, a map that was never activated got no new Aura of Protection, Courage, Devotion, Warding or Alacrity markers when tokens moved.
- Clicking a second button on a card while the first is still working is ignored. Before, the second click could leave a used marker with no damage behind it.
- Undo now puts back every document it can, even when one of them cannot be written, and logs which one failed.

## 1.4.0 (2026-12-01)

New features:

- Wild Magic Surge (Wild Magic): after a spell slot is consumed to cast a Sorcerer spell, a button rolls the d20, once per turn. On a 20 the Wild Magic Surge table is rolled as you. A setting rolls it without the click. It works with any wild magic table, as long as it is named "Wild Magic Surge".
- Tides of Chaos: on use, your next Sorcerer spell cast with a slot rolls on the table and Tides of Chaos comes back.
- Arcane Ward (Abjurer): the ward takes damage before you do, after your resistances. Your first Abjuration spell cast with a slot after a Long Rest makes the ward, and later ones restore twice the slot level. Your token shows the ward's hit points, and you get a short whisper each time it changes.
- Projected Ward (Abjurer): a button under damage for a creature within 30 feet of you. Your ward takes that creature's damage when it is applied.
- Wild Surge (Path of Wild Magic): using Rage rolls the Wild Magic Eruption table.
- Alert: a button on your combat tracker row swaps your Initiative with a willing ally, before combat starts or in round 1 before either of you has had a turn. Once per combat.
- Each has its own setting.
- Status effects on the token HUD: the status icons become a list of names in two columns, with a search box, a Clear all button that leaves Concentrating alone, and an End concentration button while the creature concentrates. It stays off while Monk's Little Details or Nik's DnD5e Tweaks changes the same icons.
- The token HUD shows the creature's AC and passive Perception above the token, or below it when hit points are the top bar. Only its owners and the GM see them.
- Both have a world setting and a setting each player can turn off for their own screen.
- Every button now has an undo in case of a mistaken click. It reverts the card, uses, slots, once-per-turn limits and effects. On by default. The GM can allow undo after a save or damage followed, allow any order, or keep undo to the GM alone.

Changes:

- The module now needs [libWrapper](https://foundryvtt.com/packages/lib-wrapper). Foundry offers to install it with the module.
- Cunning Strike and Brutal Strike: once you've picked as many options as you're allowed, picking another replaces the oldest one instead of greying the rest out.
- Conditions applied from a card's effects, such as Prone from Trip, now show on the token, not only on the sheet. It has its own setting.
- A creature added to an initiative group mid-combat takes the group's place again after a member was marked defeated.

## 1.3.6 (shipped in 1.4.0)

New features:

- Spike Growth: a creature moving through the thorns gets one whispered note per turn that counts the spaces it moved inside, pushes included. It goes to the GM, the caster's player and the mover's player, and rolls 2d4 per space once pressed. An undo takes spaces off.
- Booming Blade: when a creature sheathed in booming energy moves 5 feet or more by itself, a note rolls the Thunder damage and ends the spell on it.
- Charger: after a straight run of 10 feet or more at a creature, your melee weapon hit on your turn gets an icon that adds 1d8 or pushes the target 10 feet, with an undo. Once per turn.
- Guardian of Faith: an enemy that starts its turn or moves within 10 feet of the guardian gets the save prompt. The damage is counted on the guardian, and at 60 the GM gets a button to dismiss it.
- Trampling Charge (Monster Manual): after the Centaur uses it, each Medium or smaller creature whose space it moves through gets the save prompt, once.
- Spike Growth, Booming Blade, Guardian of Faith and Trampling Charge are in *Turn Prompts*. Charger and the Guardian count have their own settings.

## 1.3.5 (shipped in 1.4.0)

New features:

- Guided Strike (War Domain): a button under your missed attack adds +10 and spends a Channel Divinity use. A creature within 30 feet that isn't hostile to you gets it too, which takes your Reaction.
- Dark One's Own Luck (Fiend Patron): a button under your own check or save adds 1d10 and spends a use.
- Psi-Bolstered Knack (Soulknife): a failed check with a skill or tool you're proficient in gets a button that adds a Psionic Energy Die. The die is only spent if the check then succeeds.
- Tides of Chaos (Wild Magic): a tag in your own roll dialogs gives Advantage and spends the feature.
- Restore Balance (Clockwork Soul): when a creature within 60 feet of a Clockwork sorcerer rolls with Advantage or Disadvantage, the GM's roll dialog gets a grey tag that takes both away and spends a use. With Allow Advantage and Disadvantage After the Roll on, a button under the rolled d20 does the same and keeps the first die.
- Lucky Foot: a 1 on your check or save gets a button that rerolls it and uses up the foot.
- Compelled Duel: the dueled creature has Disadvantage on attacks against anyone but the caster. It can be turned off in *Condition Rules*.
- Repulsion Shield: when a Large or smaller creature within 5 feet hits you in melee, a button pushes it 15 feet and spends a charge, with an undo. A setting pushes without the click.
- Each has its own setting.

## 1.3.4 (shipped in 1.4.0)

New features:

- Divine Fury (Path of the Zealot): while raging, the first weapon or Unarmed Strike hit of your turn gets a button that adds 1d6 plus half your Barbarian level, Necrotic or Radiant.
- Hand of Harm (Warrior of Mercy): an Unarmed Strike hit gets a button, once per turn, that spends a Focus Point and adds a Martial Arts die plus your Wisdom modifier as Necrotic.
- Psionic Strike (Psi Warrior): a weapon hit on a creature within 30 feet gets a button, once per turn, that spends a Psionic Energy Die and adds it plus your Intelligence modifier as Force. A Soulknife doesn't get it.
- Celestial Revelation (Aasimar): using a transformation puts a 60 second marker on you. While it is on, an attack or spell hit gets a button, once per turn, that adds your proficiency bonus as Necrotic (Necrotic Shroud) or Radiant. Delete the marker to end the transformation early.
- Radiant Soul (Celestial Patron): a tag in the damage dialog adds your Charisma modifier to the first roll of a Radiant or Fire spell, once per turn. It applies to every target of the spell, so switch the tag off when it shouldn't.
- Elemental Affinity (Draconic Sorcery): a tag adds your Charisma modifier to one damage roll of a spell of the chosen type. The type is asked when the feature is added. A sheet with an Elemental Affinity: <type> item gets no tag, since that item adds the modifier itself.
- Each has its own setting.

## 1.3.3 (shipped in 1.4.0)

New features:

- Turn prompts for repeat saves at the end of a creature's turn: Hold Person, Hold Monster, Blindness/Deafness, Slow, Tasha's Hideous Laughter, Confusion, Crown of Madness, Ray of Enfeeblement and Phantasmal Killer. A success ends the spell on that creature.
- Heroism rolls its temporary hit points at the start of the target's turn.
- Each can be turned off in the *Turn Prompts* setting.

## 1.3.2 (shipped in 1.4.0)

New features:

- 0 HP prompts for Relentless Endurance, Gift of the Protectors, Dark One's Blessing and Bloodthirst (when an enemy becomes Bloodied). Gift of the Protectors is offered for any ally that drops, so press it only when the name is on the page.
- Knock out instead (2024): a melee drop whispers the attacker's player and the GM a button that leaves the creature at 1 HP and Unconscious until a Short Rest ends or it regains hit points.
- When a creature with Hunter's Mark or Hex drops to 0 HP, the caster's player gets a button that posts the spell's Move Mark or Curse New Creature card.
- Death Ward works on its own: damage that would take the creature to 0 HP leaves it at 1 and ends the spell. It has its own setting.
- The new prompts are in the *Prompts at 0 Hit Points and Bloodied* setting. Each can be turned off there.

## 1.3.1 (shipped in 1.4.0)

New features:

- Evasion (Rogue, Monk, Expert sidekick, monsters): a passed Dexterity save for half damage takes none, a failed one takes half. Not while Incapacitated. Monsters with Avoidance get the same for a save of any ability.
- Interpose Shield (Shield Master, 2024): a button under your passed Dexterity save for half damage makes the damage none while you hold a shield. It uses your Reaction, which Foundry doesn't track.
- Each has its own setting.

## 1.3.0 (2026-11-27)

New features:

- Turn prompts for Festering Blast, Grave Ground, Cacophonic Shield, Doomtide, Spellfire Storm, Elemental Suffusion, Inflict Doubt, Uncertain Footing, Caustic Brew and Gust of Wind. Area spells also prompt when something moves in.
- 0 HP prompts for Strength of the Grave and Unholy Resuscitation.
- Extra damage buttons for Polar Strikes, Pull of Death, Arcane Jolt, Lightning Launcher, Giant's Might, Genie's Wrath and Spirit Shroud.
- Damage tags for Alchemical Savant, Guided Precision, Arcane Firearm and Arcane Overload. Biting Cold, Arcane Necrosis, Overwhelming Necrosis, Searing Spellfire and Death Touch now ignore resistance.
- Advantage tags for Last Stand, Street Justice and Strike Fear (Terrify joins Cunning Strike).
- Save tags for Brave, Fey Ancestry, Dwarven Resilience, Poison Tolerant, Construct Resilience and Magic Resistance. Magic items that give the same Advantage count while worn and attuned.
- Bonus reactions under a failed roll: Flash of Genius, Arcane Omens, Spell Resistant, Steel Yourself and Sustained Symbiosis. They need a GM connected.
- More reactions: Unearthly Scream, Runic Shield, Prescient Intervention and Sentinel at Death's Door. Prescient Intervention only works with *Allow advantage and disadvantage after the roll* on.
- Buttons under a hit: Wails from the Grave, Flustering Strike and Fueled Spellfire. Unfailing Inspiration keeps the Bardic Inspiration die when the roll still fails.
- Arcane Archer: Arcane Shot adds its damage to the hit, posts the save and places the effect on a fail. Curving Shot attacks a second creature after a miss.
- Moving creatures: Thunderwave, Gust of Wind, Lightning Lure and Telekinetic now move a creature that fails its save. Gathered Swarm, Shield Bash and Thorn Whip move one from a button. These need a GM viewing the scene.
- Cold Caster's Frostbite and Thunder Pulse are buttons under the hit. Each has a setting to apply without the click.
- Lucky: a tag in your own roll dialogs gives Advantage and spends a Luck Point. The GM's attack dialog shows a grey tag when the target could spend one for Disadvantage.
- Mirror Image: a button under a hit on the caster rolls a d6 per duplicate. On a 3 or higher it's a miss and a duplicate goes. There's an undo.
- Armor of Agathys, Fire Shield and Death Armor: a button under a melee hit rolls the damage at the attacker. Each has a setting to roll it without the click.
- Every feature has its own setting. The settings window has a new Artificer tab.

## 1.2.0 (2026-11-23)

New features:

- Area spells prompt when a creature moves into them, once per turn: Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire, Cloud of Daggers, Evard's Black Tentacles, Wall of Thorns and Insect Plague.
- A Spirit Guardians caster who walks up to creatures gets a prompt for each one.
- Ctrl+Z on the move takes its prompt back.
- Turn prompts for Web, Sleet Storm and Jallarzi's Storm of Radiance.
- Setting *Turn Prompts: Entering an Area* (on).

Fixes:

- Pushes no longer count as the creature's own movement.
- A condition added with Apply anyway can be turned off from the token HUD again.

## 1.1.5 (shipped in 1.2.0)

New features:

- The Divine Smite button is now a Smite button that also lists Searing, Thunderous, Wrathful, Shining, Blinding, Staggering and Banishing Smite. It adds the spell's dice to the hit and applies the effect or posts the save.
- Banishing Smite only banishes at 50 Hit Points or fewer. The GM can override it.
- Rangers get a button for Ensnaring Strike and Hail of Thorns.
- Elemental Smite (Heroes of Faerûn) is in the Smite picker.
- Turn prompts for Blinding Smite, Wrathful Smite and Ensnaring Strike. A successful save against Searing, Blinding or Wrathful Smite ends it on that creature.

## 1.1.4 (shipped in 1.2.0)

New features:

- Lay on Hands: Remove Poison also removes Poisoned from the target, or from you with no target.
- Vitality of the Tree: Life-Giving Force's temporary hit points end when the Rage ends.
- Mindless Rage: immunity to Charmed and Frightened while raging, and both end when the Rage starts. New ones are refused with an Apply anyway button.
- Arcane Recovery and Natural Recovery open a slot picker. Closing it gives the use back.

## 1.1.3 (shipped in 1.2.0)

New features:

- Aura of Devotion: the paladin and allies in the aura are immune to Charmed. New Charmed effects are refused with an Apply anyway button.
- Aura of Warding: allies in the aura resist Necrotic, Psychic and Radiant damage.
- Aura of Alacrity: an ally that enters the aura or starts its turn there gets +10 ft Speed until the end of its next turn.
- Aura of Elemental Shielding (Heroes of Faerûn): allies in the aura resist the damage type the paladin picks after each rest.

## 1.1.2 (shipped in 1.2.0)

New features:

- Two-Weapon Fighting adds your ability modifier to off-hand damage.
- Crossbow Expert does the same for an off-hand Light crossbow.
- Surprising Strikes (Assassin) adds your Rogue level to Sneak Attack in round 1.
- Empowered Evocation adds your Intelligence modifier to one damage roll of a Wizard Evocation spell.
- Spellfire Flare (Heroes of Faerûn) gets a next blast button, like Scorching Ray.

## 1.1.1 (shipped in 1.2.0)

New features:

- Advantage and Disadvantage tags for Vow of Enmity, Feinting Attack, Assassinate, Grappler, Clairvoyant Combatant, Psychic Defenses, Multiattack Defense and Eldritch Strike.
- Vow of Enmity, Feinting Attack and Multiattack Defense put their effect on the targeted creature.
- Multiattack Defense also marks a creature that hits the ranger. You're asked which Defensive Tactics option you took.
- Eldritch Strike marks the creature on a weapon hit, or adds a button when hit and miss are hidden.
- After a feint, the Maneuver icon adds Feinting Attack's die to the hit for free.

## 1.1.0

New features:

- Battle Master maneuvers, added to a hit with one button. Ambush, Tactical Assessment and Commanding Presence get buttons under their checks.
- Great Weapon Master, Defensive Duelist and Mage Slayer.
- Sorcerer Metamagic: Empowered, Transmuted, Seeking, Distant, Heightened, Careful and Extended Spell.
- Flurry of Blows rolls its strikes from the card, and Open Hand Technique adds Addle, Push or Topple to a hit.
- Evoker Sculpt Spells.
- Countercharm rerolls a failed save against Charmed or Frightened with Advantage.
- Stroke of Luck turns a failed d20 into a 20.
- Vicious Mockery gives the creature's next attack Disadvantage.
- Nick makes the extra off-hand attack.
- Turn prompts for Cloud of Daggers, Evard's Black Tentacles, Wall of Thorns, Stinking Cloud, Insect Plague, Flaming Sphere, Call Lightning and Aura of Vitality.

Changes:

- Shield cast now skips cast prompt. Can now be undone.
- Shield and Defensive Duelist also cover an attack rolled before you used them.
- Heroic Inspiration shows on rolls the GM made for your character.
- Colossus Slayer asks which Hunter's Prey option you took and hides for Horde Breaker.
- Precision Attack can use Relentless.
- When the GM hides hit and miss or the DC, buttons for a miss or a failure show on every roll.
- Maneuver and Open Hand effects come off if the save is rerolled to a success.
- Transmuted and Distant Spell cover every ray.
- Push stops short of other creatures.
- Importing settings no longer skips a whole list over one unknown choice.

Fixes:

- Hew, Nick and Flurry of Blows no longer post a duplicate attack roll in chat.
- A natural 20 below the AC now counts as a hit.
- With several attacks on one card, damage buttons check the right one.
- Once-per-turn limits hold when the combat tracker changes mid-turn.
- Automatic Critical Hits update when a bonus or reroll changes the attack.
- Studied Attacks and Protection work with two marks on one creature.
- Switching the attack's ability in the dialog updates Reckless Attack.
- Guarded Mind shows the success on Ready Set Roll cards.
- Bardic Inspiration no longer shows on death saves or initiative.
- Effects such as Shield end after a round when placed outside combat.
- Reset Initiative clears initiative groups, and players can roll for their own group.
- Turn prompts are no longer lost or repeated when combatants are deleted or skipped quickly.
- Recasting a concentration spell removes its old area.
- Stricter checks on requests a player sends to the GM's Foundry.
- The settings window no longer opens twice.
- Names with special characters show correctly in tooltips.
- Aura icons no longer clash when a character is on several scenes.

## 1.0.2

- A turn prompt now targets the creatures it names when you press it, so BLFX and other animation modules play on those creatures. Before, the animation went to whatever token the GM had selected.

## 1.0.1

- Dice So Nice no longer throws a Ready Set Roll card's dice a second time when a button such as Eldritch Smite or a weapon mastery changes the card.

## 1.0.0

Now called Handy Haversack of Creature Comforts. The module id is still crowleys-qol, so existing worlds keep working.

- Placing an area spell targets the creatures inside it.
- Instant areas, such as Fireball, are removed when the caster's turn ends, or with a button on the cast card.
- New settings window with a tab per class and feature type, plus export and import.

## 0.11.0

- Initiative groups: a mob rolls once and takes one turn.
- Prompts at 0 hit points for Undead Fortitude, Death Burst and Relentless Rage.

## 0.10.2

- Areas such as Moonbeam and Spirit Guardians are removed when the caster stops concentrating.

## 0.10.1

- Self emanations like Spirit Guardians attach to the caster's token.

## 0.10.0

- Turn prompts for Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire, Hunger of Hadar, Searing Smite, Heat Metal and Regeneration.
- Heroic Warrior gives Heroic Inspiration at the start of the Champion's turn.

## 0.9.19

Works with the Player's Handbook 3.0.0 and dnd5e 6.1. Tested on dnd5e 6.1.1. Characters with PHB 2.2.0 features, or a mix of 2.2.0 and 3.0.0 features, still work.

Should continue to function on dnd5e 6.0.6. Let me know if any issues come up.

- Divine Strike, Primal Strike, Dreadful Strikes and Dread Ambusher buttons show on characters with 3.0.0 features, and on characters that mix an older feature with a 3.0.0 class or subclass.
- Cunning Strike's automatic saves apply Poison, Trip, Knock Out and Obscure with the 3.0.0 effects, and the condition's icon shows on the token.
- Brutal Strike's Staggering and Sundering Blows use the 3.0.0 effects.
- Hunter's Mark rolls a d10 with Foe Slayer.
- Fixed a caster of Heat Metal, Faerie Fire, Shining Smite or Protection from Evil and Good getting that spell's Advantage or Disadvantage tag on their own rolls. Their concentration effect was read as the spell's mark.
- Sneak Attack and Cunning Strike mark the 3.0.0 Sneak Attack item's use as spent for the turn in combat.
- PHB 3.0.0's Potent Spellcasting adds the Wisdom modifier to cantrip damage itself, so the module's tag now only shows for characters with the 2.2.0 feature.
- Brutal Strike's menu lists each blow's name with a short summary, and shows the full rule on hover and the damage dice at the top.
- The damage type choice for Divine Strike and Primal Strike, the Push distance, Elemental Adept's type and the "which die" question are now lists with one confirm button, laid out like Divine Smite's.
- The Advantage and Disadvantage tags under a roll get their own line, with the buttons together below them.
## 0.9.18

Faster chat cards, and the GM's side checks requests so a player can't forge the data they act on. No new features.

## 0.9.17

- Parry button for monsters: raises AC on a melee attack by the Parry bonus. Has an undo.
- Combat Inspiration for Valor bards: spend the die on AC (Defense) or on a hit's damage (Offense).

## 0.9.16

- Piercer, Crusher and Slasher icons under damage of their type, with extra effects on a critical hit.

## 0.9.15

- Great Weapon Fighting, Thrown Weapon Fighting, Elemental Adept and Healer change damage dice, shown as tags.

## 0.9.14

- Divine Strike, Primal Strike, Dreadful Strikes and Dread Ambusher add their dice to the hit.
- Potent Spellcasting adds Wisdom to cleric and druid cantrip damage.

## 0.9.13

- Eldritch Smite adds force damage to a pact weapon hit and can knock the target Prone.
- Repelling Blast pushes the target 5 or 10 ft.

## 0.9.12

- Stunning Strike: spends the Focus Point, posts the save and applies Stunned or the Slowed result.

## 0.9.11

- Brutal Strike: adds the dice and applies the effect you pick.

## 0.9.10

- Reckless Attack, Steady Aim and Studied Attacks.

## 0.9.9

- Protection, Warding Flare and Shadowy Dodge give Disadvantage to the next attack.
- Firearm reload button.
- Optional setting to allow Advantage and Disadvantage after the roll.

## 0.9.8

- Faerie Fire, Guiding Bolt, Shining Smite, Blur, Protection from Evil and Good and Heat Metal are read at roll time.
- Heat Metal save button.

## 0.9.7

- Sharpshooter removes the long range and nearby foe Disadvantage.
- Pack Tactics gives Advantage when an ally is next to the target.

## 0.9.6

- Shield button: casts the spell and raises your AC on that attack.

## 0.9.5

- "Apply anyway" button on the Aura of Courage immunity message.

## 0.9.4

- Creatures in an Aura of Courage can't be newly Frightened, and their saves show the immunity.

## 0.9.3

- Distances use saved token positions, so a token still sliding doesn't skew them.

## 0.9.2

- Aura of Courage token effect with Frightened immunity.

## 0.9.1

- Token icon for creatures in an Aura of Protection.

## 0.9.0

- Reactions on someone else's roll, starting with Cutting Words for Lore bards.

## 0.8.5

- Aura of Courage (2024): removes the Frightened Disadvantage for allies in range.

## 0.8.4

- Fixed Indomitable adding the Fighter level.

## 0.8.3

- Aura of Protection adds the paladin's Charisma modifier to every ally's saves in range.

## 0.8.2

- Fixed the leap button tooltip wording.
