# Changelog

I make and test this module alone. I test it a lot, but one person misses things, so please send bug reports on [Discord](https://discord.gg/HXHdzXR6mC).

## 1.3.0 (2026-11-27)

New features:

- Turn prompts for Festering Blast, Grave Ground, Cacophonic Shield, Doomtide, Spellfire Storm, Songal's Elemental Suffusion, Inflict Doubt, Uncertain Footing and Tasha's Caustic Brew. The area spells also prompt when a creature moves in.
- Prompts when a creature drops to 0 hit points for Strength of the Grave (Shadow Sorcery) and Unholy Resuscitation (Undead Patron).
- Extra damage buttons on a hit: Polar Strikes (Winter Walker), Pull of Death (Grave Domain, spells too), Arcane Jolt (Battle Smith), Lightning Launcher (Armorer), Giant's Might (Rune Knight), Genie's Wrath (Genie warlock, the patron is asked once) and Spirit Shroud.
- Damage tags in the roll dialog: Alchemical Savant, Guided Precision, Arcane Firearm and Arcane Overload.
- Damage that ignores resistance: Biting Cold, Arcane Necrosis, Overwhelming Necrosis, Searing Spellfire and Death Touch.
- Each one has its own setting. The settings window has a new Artificer tab.
- Last Stand (Purple Dragon Commandant): Advantage on attacks while Bloodied.
- Street Justice: allies have Advantage against a creature the feat's holder grapples.
- Strike Fear (Scion of the Three 9): Terrify joins the Cunning Strike picker, and you have Advantage against the creature it frightened.
- Wails from the Grave (Phantom): a button under a Sneak Attack hit rolls half the Sneak Attack dice as Necrotic at a second creature within 30 ft.
- Flustering Strike (Fairy Trickster): a button under a hit spends a use and posts the Wisdom save card.
- Unfailing Inspiration (College of Eloquence): the Bardic Inspiration die stays when the roll still fails.
- Bonus reactions under a failed roll: Flash of Genius (Artificer), Arcane Omens, Spell Resistant, Steel Yourself (Survivor) and Sustained Symbiosis (Symbiotic Being, spends a Hit Die). Each needs a GM connected.
- Fueled Spellfire (Spellfire Adept): a button under a spell's Radiant damage spends up to two Hit Dice and adds them, once per turn.
- Unearthly Scream (Gathered Whispers) adds your Proficiency Bonus to your AC against an attack, with an undo.
- Runic Shield (Rune Knight): the attacker rerolls a hit on another creature within 60 ft.
- Prescient Intervention (Divination Adept): Advantage or Disadvantage on a roll within 60 ft, after the roll. Only with *Allow advantage and disadvantage after the roll* on.
- Sentinel at Death's Door (Grave cleric): halve the damage of a hit on the cleric or a Bloodied creature within 60 ft, with an undo.
- Save tags: Brave, Fey Ancestry, Dwarven Resilience, Poison Tolerant and Construct Resilience against their conditions, and Magic Resistance on saves against spells and magic items. Magic items that grant the same Advantage count while worn and attuned.
- Arcane Shot (Arcane Archer): an icon under a ranged hit with an Ammunition weapon lists the options you know, once per turn. It adds the option's damage to the hit, spends a use and posts the save card, and a failed save places the option's effect. Bursting Shot hits every creature within 10 ft of the target. Setting *Arcane Shot: GM Rolls the Save* (off).
- Curving Shot (Arcane Archer): a button under a missed Ammunition attack attacks another creature within 60 ft of the first.
- Gathered Swarm (Swarmkeeper): an icon under a hit adds 1d6 Piercing, moves the target 15 ft on a failed save, or moves you 5 ft. You pick the direction.
- Shield Bash (Shield Master): an icon under a melee hit within 5 ft posts the save card. Pick push or Prone first.
- Thunderwave, Gust of Wind, Lightning Lure and Telekinetic's shove now move a creature that fails its save from their card. Telekinetic asks toward or away when you use it. Gust of Wind also prompts the save at the end of a turn in the Line.
- Thorn Whip: an icon under a hit pulls the target 5 or 10 ft toward you, with an undo.
- Cold Caster's Frostbite: an icon under a Cold damage hit gives the target -1d4 on its next save.
- Thunder Pulse (Armorer): an icon under the pulse's hit gives the creature Disadvantage on attacks against anyone but you until your next turn. Cold Caster and Thunder Pulse each have a setting to apply without the click.
- Each one has its own setting. Moves need a GM viewing the scene.
- Lucky: a Lucky tag in your own roll dialogs gives Advantage and spends a Luck Point. The GM's attack dialog shows a grey tag when the target could spend one for Disadvantage. With *Allow advantage and disadvantage after the roll* on, buttons under rolled d20s do both.
- Mirror Image: a button under a hit on the caster rolls a d6 for each duplicate. On a 3 or higher the card shows a miss and one duplicate goes, with an undo. No button for an attacker that is Blinded or has Blindsight or Truesight.
- Armor of Agathys: casting it marks the caster until their Temporary Hit Points run out. A button under a melee hit on them rolls the Cold damage at the attacker, at the slot's level.
- Fire Shield: a button under a melee hit from within 5 ft rolls the Flame Eruption at the attacker, Fire from a warm shield and Cold from a chill one.
- Death Armor (Heroes of Faerûn): the same button on the creature it was cast on, once per turn.
- Armor of Agathys, Fire Shield and Death Armor each have a setting to roll the damage without the click.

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
