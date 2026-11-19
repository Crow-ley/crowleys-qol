# Changelog

Everything added since 0.8.1, the last version published to the manifest.

## 1.0.0

- Placing a spell's area targets the creatures inside it that you can see. When the spell lets you choose who is affected, only hostile creatures are targeted, and you can add others with Shift+T. Areas that start from you, such as cones and emanations, leave you out.
- The cast card's save button and damage use those creatures, instead of whoever was targeted before the cast. Targets you add or drop afterwards are added to the card too, until you use another ability or the turn ends.
- Can be turned off in the settings.

### Instant areas

- The area of an instantaneous spell or ability, such as Fireball, Lightning Bolt or a breath weapon, is removed when its caster's turn ends in combat. Areas of concentration spells and spells that last stay.
- The cast card gets a button that removes the area it placed, for its owner and the GM, in or out of combat.
- Each can be turned off in the settings.

### Settings menu

- The settings moved into their own window, opened from the module's *Open Settings* button in Configure Settings. Each class and each kind of feature has a tab, and a search box finds a setting by name. Your saved choices are kept.
- *Ask About Reckless Attack* stays in Foundry's own list, since each player sets it for themselves.
- *Export* saves the world's settings to a file, and *Import* loads that file into another world. Anything in the file the module doesn't recognise is listed and skipped. Only a GM can import.

## 0.11.0

### Initiative groups

- Initiative groups. In the combat tracker the GM marks combatants with the new tag icon on each row and groups them with the new button next to Roll All, or adds them to an existing group with the button beside it. Groups can mix any creatures, and you can have as many as you like.
- A group rolls initiative once. Grouping creatures that already rolled averages their rolls, and a creature joining once combat has started takes the group's value.
- Taking a creature out of a group gives it back its own roll, and the rest of the group is averaged again.
- Rename a group with the pen button next to its name in the tracker.
- A group takes one turn together: Next Turn moves past the whole group.
- Turn prompts cover the whole group at once: one prompt names every member in the area, and one save card targets them all.
- Can be turned off in the settings.
### Prompts at 0 hit points

- When damage drops a creature to 0 hit points, the GM gets a button for its Undead Fortitude save, its Death Burst, or a raging barbarian's Relentless Rage. Relentless Rage also goes to the barbarian's player. Undead Fortitude and Relentless Rage roll the save and set the hit points on a success. Each can be turned off in the settings.

## 0.10.2

- When a caster stops concentrating, the areas placed for that spell, such as Moonbeam and Spirit Guardians, are removed from every scene. Can be turned off in the settings.

## 0.10.1

- Setting descriptions cut to one or two lines each.
- Spirit Guardians and other Self emanations go straight onto the caster's token and move with it, with no placing step. Activities ticked Stationary still ask where to place them. Can be turned off in the settings.

## 0.10.0

- Turn prompts: at the start or end of a creature's turn in combat, the GM and the caster's player get a button that runs the right save, damage or healing for that creature, with nothing spent. Covers Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire, Hunger of Hadar, Searing Smite, Heat Metal's Reheat and monster Regeneration.
- Heroic Warrior gives a Champion Heroic Inspiration at the start of each turn they don't have it.
- New setting to have the GM's browser roll the creature's save and the damage straight away.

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
