# Changelog

## 1.2.0 (not released yet)

New features:

- Area spells also prompt when a creature moves into them: Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire, Cloud of Daggers, Evard's Black Tentacles, Wall of Thorns and Insect Plague. Once per turn, as the spells say, so a creature that entered on its turn doesn't save again when that turn ends.
- A Spirit Guardians caster who walks up to creatures gets a prompt for each of them.
- Undoing the move with Ctrl+Z takes its prompt back. A creature dragged back by hand has really moved, so its prompt stays.
- New turn prompts for Web, Sleet Storm and Jallarzi's Storm of Radiance.
- Setting *Turn Prompts: Entering an Area* (on).

Fixes:

- Pushes (Push, Forceful Blow, Repelling Blast, Crusher, Open Hand Technique, Thunderous Smite) are recorded as forced movement in the creature's movement history.
- An effect given its condition with Apply anyway can be turned off from the token HUD again.

## 1.1.5 (not released yet)

New features:

- The Divine Smite button is now a Smite button. Its picker also lists Searing, Thunderous, Wrathful, Shining, Blinding, Staggering and Banishing Smite. The spell's dice go into the hit and the slot is spent, then its effect is placed or its save card posted.
- Banishing Smite only banishes at 50 Hit Points or fewer, and the GM gets a note to change that either way.
- A new button for the ranger's Ensnaring Strike and Hail of Thorns.
- Elemental Smite from Heroes of Faerûn joins the Smite picker after Divine Smite.
- Turn prompts for Blinding Smite, Wrathful Smite and Ensnaring Strike. A success on Searing, Blinding or Wrathful Smite's save ends the spell on that creature.

## 1.1.4 (not released yet)

New features:

- Lay on Hands: Remove Poison also takes the Poisoned condition off the creature you target, or off you when you target no one.
- Vitality of the Tree: the temporary hit points a creature got from Life-Giving Force vanish when the barbarian's Rage ends.
- Mindless Rage: a raging Berserker is immune to Charmed and Frightened, and both conditions end when the Rage starts. A new one is refused with an Apply anyway button.
- Arcane Recovery and Natural Recovery open a slot picker. Choose the expended slots to restore, up to half your class level in combined levels and none of level 6 or higher. Closing the picker gives the use back.

## 1.1.3 (not released yet)

New features:

- Aura of Devotion gives the paladin and allies in the aura Immunity to Charmed. A new Charmed effect on them is refused with a chat line and an Apply anyway button, and saves against Charmed show a chip.
- Aura of Warding gives allies in the aura Resistance to Necrotic, Psychic and Radiant damage.
- Aura of Alacrity gives an ally +10 ft Speed when it enters the aura or starts its turn there, until the end of its next turn.
- Aura of Elemental Shielding from Heroes of Faerûn gives allies in the aura the resistance the paladin picked. The type is asked when the feature is added and after a rest, and can be changed on the feature's Details tab.

## 1.1.2 (not released yet)

New features:

- Two-Weapon Fighting adds your ability modifier to the damage of an off-hand attack.
- Crossbow Expert adds it to an off-hand attack with a Light crossbow.
- Assassin Surprising Strikes adds your Rogue level to a Sneak Attack in round 1 of a combat.
- Empowered Evocation adds your Intelligence modifier to one damage roll of a Wizard Evocation spell.
- Spellfire Flare from Heroes of Faerûn gets the next blast button, like Scorching Ray.

## 1.1.1 (not released yet)

New features:

- Advantage and Disadvantage chips for Vow of Enmity, Feinting Attack, Assassinate, Grappler, Clairvoyant Combatant, Psychic Defenses, Multiattack Defense and Eldritch Strike.
- Using Vow of Enmity, Feinting Attack or Multiattack Defense with a creature targeted puts its effect on that creature.
- Multiattack Defense marks a creature that hits the ranger. The ranger is asked which Defensive Tactics option they took.
- Eldritch Strike marks the creature on a weapon hit, or gives a button when the GM hides hit and miss.
- After a feint, the Maneuver icon adds Feinting Attack's die to the hit with nothing more spent.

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
- Fixed a caster of Heat Metal, Faerie Fire, Shining Smite or Protection from Evil and Good getting that spell's Advantage or Disadvantage chip on their own rolls. Their concentration effect was read as the spell's mark.
- Sneak Attack and Cunning Strike mark the 3.0.0 Sneak Attack item's use as spent for the turn in combat.
- PHB 3.0.0's Potent Spellcasting adds the Wisdom modifier to cantrip damage itself, so the module's chip now only shows for characters with the 2.2.0 feature.
- Brutal Strike's menu lists each blow's name with a short summary, and shows the full rule on hover and the damage dice at the top.
- The damage type choice for Divine Strike and Primal Strike, the Push distance, Elemental Adept's type and the "which die" question are now lists with one confirm button, laid out like Divine Smite's.
- The Advantage and Disadvantage chips under a roll get their own line, with the buttons together below them.
## 0.9.18

Faster chat cards, and the GM's side checks requests so a player can't forge the data they act on. No new features.

## 0.9.17

- Parry button for monsters: raises AC on a melee attack by the Parry bonus. Has an undo.
- Combat Inspiration for Valor bards: spend the die on AC (Defense) or on a hit's damage (Offense).

## 0.9.16

- Piercer, Crusher and Slasher icons under damage of their type, with extra effects on a critical hit.

## 0.9.15

- Great Weapon Fighting, Thrown Weapon Fighting, Elemental Adept and Healer change damage dice, shown as chips.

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
