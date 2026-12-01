# Handy Haversack of Creature Comforts

Quality-of-life tweaks and one-click class features for the dnd5e system in Foundry VTT. The module id and install folder are still `crowleys-qol`.

This module is unofficial and not affiliated with Wizards of the Coast.

## Requirements

- Foundry VTT v14
- dnd5e 6.0.0 or newer. Tested on 6.1.1 with the Player's Handbook 3.0.0. Player's Handbook 2.2.0 and 3.0.0 features both work, on the same character too.
- [libWrapper](https://foundryvtt.com/packages/lib-wrapper). Foundry offers to install it with the module.

## Installation

In Foundry's Setup screen, go to Add-on Modules, click Install Module, and paste this manifest URL:

```
https://burnbininn.live/modules/crowleys-qol/module.json
```

## How it works

Buttons are round images in a row under a roll in chat, shown only to the character's owners. Hover one to see what it does. A number on it is the uses left. A used button leaves a faded marker with what it added, and some markers undo or refund when clicked.

Features that change someone else's creature need a GM logged in, because the GM's Foundry makes the change. Those say so below.

When the GM hides hit and miss or the DC from players, buttons meant for a miss or a failed roll show on every roll, so a missing button never gives the result away.

Some Player's Handbook items keep an activity that does by hand what this module now does. Don't use these, or the bonus is added twice: Assassinate's *Surprising Strikes*, Empowered Evocation's *Extra Damage*, Mindless Rage's *Apply* and Aura of Warding's *Grant Resistances*. Feinting Attack's activity is still how you feint. With its Condition Rule on, it stops rolling the die, and the Maneuver button adds the die to the hit.

## Settings

Every feature can be turned off. In Configure Settings, *Open Settings* (GM only) opens a window with a tab per class and per kind of feature, and a search box. *Export* saves the world's settings to a JSON file, and *Import* loads one into another world, skipping anything it doesn't recognise. Only a GM can import. *Ask About Reckless Attack* is each player's own setting, so it stays in Foundry's list.

## Features

### Bardic Inspiration

A creature with a Bardic Inspiration effect gets a button under its d20 rolls. It rolls the die, adds it to the roll and removes the effect. The die size comes from the bard who gave it, or the module asks.

Settings: *Bardic Inspiration Button*, *Bardic Inspiration Effect Names* (default `Bardic Inspiration, Inspired`).

### Tactical Mind (2024 rules)

When a fighter fails an ability check with a Second Wind use left, a button adds 1d10. If the check has a DC, the use is only spent when the check now succeeds. Without a DC it is spent at once, and the marker refunds it.

Setting: *Tactical Mind Button*.

### Peerless Skill (2024 rules)

When a Lore bard fails an ability check or attack roll, a button adds the Bardic Inspiration die. The use is spent the same way as Tactical Mind's. Not on a natural 20 or 1.

### Cutting Words

When a creature hostile to a Lore bard (opposite token disposition) makes an attack roll, ability check or damage roll within 60 feet of the bard, the bard's player gets a button under it. It rolls the Bardic Inspiration die, takes it off the roll and spends a use. On damage it comes off the largest damage roll, never below 0, so use it before the damage is applied.

- 2024 rules: no button on a roll you can see already failed. When the GM hides the result, the button shows and the use is spent either way.
- 2014 rules: any of those rolls, but not against a creature immune to Charmed.
- Not on saves, initiative, healing, or a natural 20 or 1.
- The marker undoes it while nothing else has changed the roll.
- Needs a GM. Whether the bard can see the creature and has a reaction left is up to you.

### Countercharm (2024 rules)

When a bard with Countercharm, or a creature within 30 feet of one, fails a saving throw from a card that applies Charmed or Frightened, the bard's player gets a button under the save. It rerolls the save with Advantage, and the new roll stands. Nothing is spent, since dnd5e tracks no reactions.

- Only saves whose card is known to apply Charmed or Frightened. Saves with no readable cause, such as ones the GM requests, get no button.
- When the GM hides the DC, the button shows on every save from such a card.
- The GM is offered it for bards no player owns.
- Needs a GM. Whether the bard can hear the creature and has a reaction left is up to you.

Setting: *Countercharm Button*.

### Stroke of Luck (2024 rules)

A rogue with Stroke of Luck gets a button under a failed attack, ability check or saving throw. It turns the d20 into a 20 and spends the feature's use. On an attack the 20 is a Critical Hit. Damage already rolled isn't redone. Not on initiative or death saves. The marker undoes it while nothing else has changed the roll.

Setting: *Stroke of Luck Button*.

### Shield

When an attack targets your creature and it has Shield ready with a slot, a button shows under the attack. One click casts it with your lowest slot that can (a Pact Magic slot only when no other is left). The module puts the +5 AC effect on your creature until the start of its next turn and redraws the attack's hit or miss.

- The marker undoes a misclick: the AC goes back, the effect comes off and the slot is returned.
- An attack rolled before you cast it, while Shield is still up, gets an "already up" button that adds the +5 with no new slot. Defensive Duelist works the same way.
- No button on a miss you can see. When hit and miss are hidden, it shows on every attack and the slot is spent either way.
- Don't also click Apply on the spell's card. Damage already rolled stays on the card.
- The GM gets the button for every targeted creature.
- Magic Missile isn't an attack roll, so cast Shield against it from the sheet.
- Needs a GM.

### Parry

The GM gets a button under a melee attack against a monster with Parry. It raises the monster's AC on that attack by its Parry bonus. Not on a miss the GM can see or a Critical Hit. The marker undoes it. Players who own the monster get the button too.

### Combat Inspiration

A creature holding a College of Valor bard's Bardic Inspiration die can spend it two more ways:

- Defense: under an attack against it, the die is added to its AC. Works like Shield and needs a GM.
- Offense: under its damage after a hit, the die is added to the damage. Not doubled on a Critical Hit. With the 2014 rules, weapon damage only.

Either one uses up the effect. The buttons hide when the bard who gave the die is known and doesn't have Combat Inspiration.

Settings: *Peerless Skill Button*, *Cutting Words Button*, *Shield Button*, *Parry Button*, *Combat Inspiration Buttons*.

### Protection, Warding Flare and Shadowy Dodge

Use these from your sheet before the attack. The module marks the right creature and the attack gets Disadvantage.

- Protection: target the ally, then use it. Attacks against that ally have Disadvantage until the start of your next turn, while you hold a shield within 5 feet of them. With the 2014 rules, only the next attack.
- Warding Flare: target the attacker, within 30 feet. Its next attack has Disadvantage. The 30 foot area from the Player's Handbook is skipped unless you tick it in the use window.
- Shadowy Dodge: the next attack against you has Disadvantage.
- Without the shield or the distance, nothing is spent and a message says why.
- When one of these could be used, the GM's attack dialog shows a grey tag such as "Protection available (Vander)". Clicking it turns the Disadvantage on and spends the use when the attack is rolled.
- *Allow Advantage and Disadvantage After the Roll* (off by default) adds a button under an attack already rolled. The GM's Foundry rolls a second d20 and keeps the lower. If the attack had Advantage, the first d20 stands.

### Reckless Attack, Steady Aim and Studied Attacks

- Reckless Attack: your first Strength attack each turn opens the roll dialog with a Reckless tag, even on Ready Set Roll's quick rolls. Click it and that attack and your Strength attacks until your next turn have Advantage, and so do attacks against you. Outside combat it asks on each Strength attack until Reckless is on. With the 2014 rules, melee weapon attacks only. Turn off *Ask About Reckless Attack* and the dialog won't open by itself.
- Steady Aim (2024 rules): your next attack this turn has Advantage, and your Speed is 0 until the turn ends. Not moving first is up to you.
- Studied Attacks (2024 rules): after you miss a single target whose AC is known, your next attack against it before the end of your next turn has Advantage. When hit and miss are hidden, a button under every single-target attack does the same when you click it. *Studied Attacks: Automatic When Hidden* (off by default) marks misses anyway, which tells the player it missed.
- With *Allow Advantage and Disadvantage After the Roll* on, an attack where Reckless was left off gets a button to attack recklessly after the roll.

### Brutal Strike (2024 rules)

- On a Reckless turn, your Strength attack dialog shows a Brutal Strike tag. It gives up every Advantage on that attack and declares Reckless.
- On a hit, a button adds 1d10 (2d10 at level 17) and asks for an effect: Forceful Blow (push 15 feet) or Hamstring Blow (Speed -15 feet), and from level 13 Staggering Blow (Disadvantage on its next save) or Sundering Blow (+5 to the next attack against it by someone else). At level 17 you pick two. Once per turn.
- Needs a GM. The marker undoes the effects. The damage stays.

### Stunning Strike (2024 rules)

- After a hit with a Monk weapon or an Unarmed Strike, once per turn while you have a Focus Point. The click spends it and posts the Constitution save card. The GM's Foundry applies the result when the save is rolled from that card.
- Failure: Stunned. Success: Speed halved and the next attack against it has Advantage. Both last until the start of the monk's next turn.
- *Stunning Strike: Roll Saves Automatically* has the GM's Foundry roll the save. Needs a GM.

### Flurry of Blows and Open Hand Technique (2024 rules)

- Use Flurry of Blows from Monk's Focus as usual. The module posts an Unarmed Strike card with nothing spent and rolls the first strike at your target. A button on the card rolls the next one: two strikes, three with the Heightened version at monk level 10. Shift-click rolls every strike left.
- A Warrior of the Open Hand gets an icon under each Flurry strike that hits: Addle, Push or Topple, one per hit. Addle stops the creature's Opportunity Attacks until the start of its next turn. Push and Topple post the save card; on a failed save the GM picks 5, 10 or 15 feet for Push, and Topple knocks it Prone. Addle and Push can be undone from the marker. A failed save later turned into a success takes the push or Prone back.
- *Open Hand Technique: Roll Saves Automatically* has the GM's Foundry roll the save. Needs a GM.

Settings: *Flurry of Blows Strikes*, *Open Hand Technique Button*.

### Eldritch Smite and Repelling Blast (2024 rules)

- Eldritch Smite: after a pact weapon hit, once per turn while you have a Pact Magic slot. It spends the slot and adds 1d8 Force plus 1d8 per slot level to the hit, doubled on a Critical Hit. A Huge or smaller target is knocked Prone (needs a GM). Click the Prone marker to take it off again.
- The pact weapon is the one with Pact of the Blade's enchantment, or any melee weapon if none has it.
- Repelling Blast: under the attack of the cantrip with the Repelling Blast enchantment, or Eldritch Blast if none has it. Pick 5 or 10 feet and a Large or smaller target is pushed straight away, stopping at walls. The marker moves it back. When hit and miss are hidden, it shows on every attack.

Settings: *Eldritch Smite Button*, *Repelling Blast Button*.

### Strike dice and Potent Spellcasting (2024 rules)

- Divine Strike, Primal Strike, Dreadful Strikes and Dread Ambusher: a button under a weapon hit (Primal Strike also on Wild Shape attacks) adds the feature's dice to the hit, doubled on a Critical Hit. Divine Strike and Primal Strike ask for the damage type and remember your last pick. Once per turn in combat, Dreadful Strikes once per turn for each target. Dread Ambusher spends a use.
- Potent Spellcasting: adds your Wisdom modifier to the damage of Cleric and Druid cantrips, as a tag in the damage dialog you can click off. Only for the Player's Handbook 2.2.0 feature, since the 3.0.0 one adds it itself.

Settings: *Divine Strike Button*, *Primal Strike Button*, *Dreadful Strikes Button*, *Dread Ambusher Button*, *Potent Spellcasting*.

### Fighting styles, Elemental Adept and Healer

Each shows as a tag in the damage dialog and on the card. Click the tag to leave it out of that roll.

- Great Weapon Fighting (2024 rules): a 1 or 2 on a damage die counts as a 3 on a two-handed melee attack, dice this module adds included.
- Thrown Weapon Fighting: +2 damage on a ranged attack with a Thrown weapon.
- Elemental Adept: a 1 on your spells' damage dice of the chosen type counts as a 2, and Resistance to that type is ignored. Immunity still counts. The module asks for the type when the feat is added. Change it on the feat's Details tab. Each copy of the feat has its own type.
- Healer (2024 rules): a 1 on a healing spell's die is rolled again once.
- Two-Weapon Fighting: your ability modifier on off-hand attack damage, which dnd5e leaves out unless it is negative.
- Crossbow Expert (2024 rules): the same for an off-hand attack with a Light crossbow.
- Empowered Evocation (2024 rules): your Intelligence modifier on one damage roll of a Wizard Evocation spell, once per cast.

Settings: *Great Weapon Fighting*, *Thrown Weapon Fighting*, *Elemental Adept*, *Healer*, *Two-Weapon Fighting*, *Crossbow Expert*, *Empowered Evocation*.

### Piercer, Crusher and Slasher

The 2024 feats and Tasha's versions. A button under damage of the feat's type, once per turn in combat.

- Piercer: rerolls the piercing die furthest below its average.
- Crusher: pushes the target 5 feet if it is no more than one size larger than you. Walls stop it, and the GM must be viewing the scene.
- Slasher: the target's Speed drops by 10 feet until the start of your next turn.
- On a Critical Hit each gets a second button until the start of your next turn: Piercer adds one more die, Crusher gives attacks against the target Advantage, Slasher gives the target Disadvantage on its attacks.
- The Crusher and Slasher markers undo the effect and give back the turn's use. The damage stays.

Settings: *Piercer*, *Crusher*, *Slasher*, *Critical Hits Without a Click* (the critical part happens by itself), *Slasher Lowers Every Speed* (flying, swimming and the rest too).

### Great Weapon Master, Defensive Duelist and Mage Slayer

The 2024 feats.

- Great Weapon Master: a button under a Heavy weapon hit on your turn adds your proficiency bonus as extra damage of the weapon's type. It works on every hit. Hew puts a second button under a melee Critical Hit, or a hit on a creature that is already at 0 hit points. It attacks the creature you target with the same weapon, and it takes your bonus action.
- Defensive Duelist: when a melee attack hits a creature holding a Finesse weapon, its owner can add the proficiency bonus to AC against that attack, and the feat's effect lasts until the start of their next turn. The marker under the attack undoes it. Needs a GM.
- Mage Slayer: Guarded Mind turns a failed Intelligence, Wisdom or Charisma save into a success and spends the feat's use, with an undo. Concentration Breaker gives Disadvantage on the concentration save of a creature a Mage Slayer just damaged.

Settings: *Great Weapon Master Buttons*, *Defensive Duelist Button*, *Mage Slayer Buttons*.

### Metamagic (2024 rules)

A Metamagic button opens a picker of the options the sorcerer knows and can pay for, and spends the Sorcery Points from Font of Magic.

- Under spell damage: Empowered Spell rerolls the lowest damage dice, as many as you pick up to your Charisma modifier. Transmuted Spell changes Acid, Cold, Fire, Lightning, Poison or Thunder damage to another of those types.
- Under a spell attack: Seeking Spell rerolls the d20 of a miss. Distant Spell covers a target that was out of range but inside twice the range (30 feet for a Touch spell), and the out-of-range warning tells you when it would.
- On the spell's card, before the saves: Heightened Spell gives one target Disadvantage on its saves from that card. Careful Spell picks creatures that succeed on their saves automatically and take no damage where they would take half. Extended Spell gives Concentration saves for the spell Advantage. Doubling the duration is up to you.
- One option per casting, as the rules say. Empowered and Seeking can be added to another.

Settings: *Metamagic* (one box per option).

### Sculpt Spells (2024 rules)

An Evoker casting an Evocation spell with a saving throw gets a Sculpt Spells button on the spell's card. Pick up to 1 plus the spell's level creatures (allies start ticked). Their saves from that card succeed automatically, and they take no damage where they would take half. Target the creatures first, or place the area and let the module target them.

Settings: *Sculpt Spells*.

### Firearm Reload

Once a gun has shots spent, a bullets button shows under its newest attack, or at the bottom of its card for a gun with no attack roll like a Blunderbuss with Spread Fire. The number is the shots still loaded. Click it to reload.

- Guns that track shots as item uses, like the Dungeon Master's Guide firearms: the click runs the gun's "Reload (Action)" activity, and Shift-click runs "Reload (Bonus Action)". It costs no bullets, since dnd5e already takes one per shot.
- Steinhardt's Guide to the Eldritch Hunt guns, while that module is on: the click opens its own reload.
- Guns without item uses, such as D&D Beyond imports, get no button.

Settings: *Firearm Reload Button*, *Reload Without Ammunition* (off by default, refills Steinhardt's guns without bullets in your inventory).

### Turn prompts

In combat, when a creature's turn starts or ends in a spell's effect, the GM and the caster's player get a whispered chat line with a button. It posts the save card or rolls the damage, with no slot or use spent.

- Spirit Guardians: ends its turn within 15 feet of the caster. Creatures on the caster's side are left out.
- Moonbeam and Cloudkill: ends its turn in the area.
- Wall of Fire: ends its turn in the wall or within 10 feet. The GM decides which side burns.
- Hunger of Hadar: damage at the start of the turn, save at the end.
- Searing Smite: damage and save at the start of the turn.
- Blinding Smite and Wrathful Smite: save at the end of the Blinded or Frightened creature's turn.
- Ensnaring Strike: damage at the start of the Restrained creature's turn.
- Heat Metal: Reheat at the start of the caster's turn.
- Regeneration: heals at the start of the monster's turn while it has at least 1 Hit Point.
- Cloud of Daggers: damage when a creature ends its turn in the cube.
- Evard's Black Tentacles and Insect Plague: ends its turn in the area.
- Wall of Thorns: the Traversal Save when it ends its turn in the wall.
- Stinking Cloud: starts its turn in the cloud.
- Flaming Sphere: ends its turn within 5 feet of the sphere.
- Call Lightning: at the start of the caster's turn, a button posts another bolt's save card. Target the creatures near the point first.
- Aura of Vitality: at the start of the caster's turn, a button rolls the healing to apply to one creature in the aura.
- Web and Sleet Storm: starts its turn in the area. Jallarzi's Storm of Radiance: ends its turn in it.
- Heroic Warrior (2024 rules): Heroic Inspiration at the start of the turn, with no button.

Area spells count while the caster concentrates. With the 2014 rules, Spirit Guardians, Moonbeam and Cloudkill prompt at the start of the turn. Prompts about a hidden creature go to the GM only. Needs a GM. A success on the save for Searing, Blinding or Wrathful Smite ends that spell on the creature (*Turn Prompts: End the Spell on a Success*).

**Entering an area (2024 rules).** In a started combat, a creature that moves into Spirit Guardians, Moonbeam, Cloudkill, Wall of Fire (the wall itself), Cloud of Daggers, Evard's Black Tentacles, Wall of Thorns, Insect Plague, Web, Sleet Storm or Storm of Radiance gets the same prompt as it moves, once per turn. A creature that entered on its turn isn't asked again when that turn ends. Being pushed or teleported in counts. A Spirit Guardians caster who walks up to creatures gets one prompt for all of them. Ctrl+Z on the move crosses the prompt out. Dragging the token back by hand doesn't, since the creature did move. Only tokens in the combat tracker count. Moving the area itself (Moonbeam moved by its caster, Cloudkill drifting) prompts nobody, so ask for those saves by hand.

Settings: *Turn Prompts*, *Turn Prompts: Entering an Area*, *Turn Prompts: Roll Saves Automatically* (off by default, the GM's Foundry also rolls the save and the damage).

### Self emanations

Spirit Guardians and other Self-range emanations attach to the caster's token when cast, with no placing step. An activity ticked Stationary, or a caster with no token on the scene you're viewing, is placed as usual.

Setting: *Place Self Emanations on the Caster*.

### Concentration areas

When a caster stops concentrating on a spell, the areas dnd5e placed for it, such as Moonbeam or Spirit Guardians, are deleted on every scene. Casting the spell again removes the first area and keeps the new one. Needs a GM.

Setting: *Remove Spell Areas When Concentration Ends*.

### Area targeting

Placing an area, such as Fireball's, targets the creatures inside that you can see, and the cast card's save and damage use them. When the caster chooses who is affected, only hostile creatures are targeted. Spells for allies target the caster's side. Areas starting from the caster leave the caster out, and defeated creatures are skipped. Targets you change afterwards update the card until you use another ability or the turn changes.

Setting: *Target Creatures in a Placed Area*.

### Instant areas

The area of an instantaneous spell or ability, such as Fireball or a breath weapon, is removed when the caster's turn ends in combat. The cast card also gets a remove button for its owner and the GM. Concentration areas and areas that last, such as Cloudkill, stay. Needs a GM.

Settings: *Remove Instant Areas at the End of the Turn*, *Remove Area Button on the Cast Card*.

### Initiative groups

For a mob that acts on one turn. GM only.

- Click the tag icon on each combat tracker row you want together, then Group the Marked Combatants, next to Roll All. Add the Marked Combatants to a Group adds them to an existing group. The same icon takes a member out, and the pen renames a group.
- Grouped before rolling, the group rolls once. Grouped after, the rolls are averaged. A creature that joins later takes the group's initiative, and one that leaves gets its own roll back.
- The group takes one turn. Turn prompts cover it with one prompt and one save card.

Setting: *Initiative Groups*.

### Prompts at 0 hit points

When applied damage drops a creature to 0, the GM gets a whispered button.

- Undead Fortitude: unless the damage was Radiant or a Critical Hit. Rolls the Constitution save against 5 plus the damage, and on a success sets 1 hit point.
- Death Burst: posts its save card aimed at everyone within 5 feet, with nothing spent.
- Relentless Rage: while raging, the barbarian's player gets the button too. It rolls the save, spends a use so the next DC is 5 higher, and on a success sets the hit points to twice the Barbarian level (1 with the 2014 rules).

Needs a GM.

Setting: *Prompts at 0 Hit Points*.

### Precision Attack (2024 rules)

When a Battle Master misses, or attacks with nothing targeted, a button adds one Superiority Die and spends it, even if the attack still misses. With Relentless and no dice left it rolls Relentless's d8 instead, and Shift-click uses Relentless while dice remain. Not on a natural 20 or 1.

### Indomitable (2024 rules)

When a fighter fails a save with a use left, a button rerolls it with the same Advantage or Disadvantage, adds the Fighter level and spends a use. Not on death saves.

### Heroic Inspiration (2024 rules)

While the sheet's inspiration star is on, a button under any d20 roll rerolls the d20, keeps the roll's bonuses and turns the inspiration off. Not on initiative or death saves. Damage already rolled doesn't change, so a reroll that becomes a Critical Hit needs the damage rolled again.

The button also shows on rolls the GM made for your character, such as a save the GM rolled from a card. The GM's browser does the reroll there, so a GM has to be connected.

Settings: *Precision Attack Button*, *Indomitable Button*, *Heroic Inspiration Button*.

### Battle Master maneuvers (2024 rules)

A Maneuver button under a Battle Master's weapon hit lists the maneuvers they know that add the Superiority Die: Disarming, Distracting, Goading, Maneuvering, Menacing, Pushing, Sweeping and Trip, plus Lunging, Feinting and Riposte for when you used them. Picking one adds the die to the hit and spends it, one maneuver per attack.

- Trip, Menacing, Goading, Pushing and Disarming post their save card. When the target fails, the GM's Foundry applies Prone, Frightened or Goaded, or pushes it 15 feet. If the save is later turned into a success (Countercharm, Indomitable, Stroke of Luck), the effect is taken back.
- Distracting Strike gives the next attack against the target by someone else Advantage. A Goaded creature has Disadvantage on attacks against anyone but you.
- Sweeping Attack deals the die to a second creature you target, if the attack total would hit it.
- Relentless shows as a box in the list, for its free d8 once per turn.

Ambush, Tactical Assessment and Commanding Presence get a button under the checks they cover. On an Initiative roll, Ambush also raises your place in the combat tracker.

Settings: *Battle Master Maneuvers Button*, *Maneuvers: Roll Saves Automatically*, *Ambush, Tactical Assessment and Commanding Presence Buttons*.

### Sneak Attack

A button under Finesse or Ranged weapon damage adds your Sneak Attack dice, doubled on a Critical Hit. Once per turn in a combat your character is in, with no limit outside combat. Hidden when the attack had Disadvantage or missed a known AC. Whether an ally is next to the target is up to you. The Player's Handbook 3.0.0 feature's per-turn use is marked spent too. An Assassin with Surprising Strikes adds the Rogue level to the same roll in round 1 of a combat (2024 rules).

Settings: *Sneak Attack Button*, *Surprising Strikes*.

### Cunning Strike (2024 rules)

A second button next to Sneak Attack lets you pick effects: one, two with Improved Cunning Strike, and Daze, Knock Out and Obscure with Devious Strikes. Their dice come off the Sneak Attack roll. Poison needs a Poisoner's Kit. Each effect then posts its save card (DC 8 + Dex + proficiency). With *Cunning Strike: Roll Saves Automatically* on, the GM's Foundry rolls the saves and applies the conditions instead. Target the creature first.

Setting: *Cunning Strike Button*.

### Smite (2024 rules)

A Smite button on melee weapon and Unarmed Strike damage. Its picker lists Divine Smite and your prepared smite spells: Searing, Thunderous, Wrathful, Shining, Blinding, Staggering and Banishing Smite. Pick the spell, then the free Paladin's Smite use, a spell slot of its level or higher, or a Pact Magic slot. The spell's dice go into the hit, doubled on a Critical Hit, and the slot is spent. Once per turn. Target the creature first.

- Divine Smite: a Fiend or Undead box adds 1d8 and is ticked for you when it applies.
- Searing, Shining and Blinding Smite put their effect on the creature.
- Thunderous, Wrathful, Staggering and Banishing Smite post their save card, and the GM's Foundry applies a failure: pushed 10 feet and Prone, Frightened, Stunned until the end of your next turn, or banished. Banishing Smite banishes only if the hit leaves the creature at 50 Hit Points or fewer. Above that, it waits until the GM applies the hit's damage from the card, then checks again. The GM gets a note with a button to change the result either way. When it doesn't banish, or the GM brings the creature back, your concentration ends. With *Smite Spells: GM Rolls the Saves* on, the GM's Foundry rolls the save too.
- Shining and Banishing Smite start your concentration.
- Elemental Smite (Heroes of Faerûn): after Divine Smite, pick Dao's Crush, Djinni's Escape, Efreeti's Fury or Marid's Surge for a Channel Divinity use. For Efreeti's Fury and Marid's Surge, target the other creatures as well.

### Strike spells (2024 rules)

A ranger's button on weapon damage for Ensnaring Strike, and on a Ranged weapon hit also for Hail of Thorns. It spends a slot and posts the save card at that level. Hail of Thorns covers the creature hit and each creature within 5 feet of it. A Large or larger creature has Advantage on the save against Ensnaring Strike, and a success ends the spell. With *Strike Spells: GM Rolls the Saves* on, the GM's Foundry rolls the saves. Shares the once per turn with the Smite button.

### Hunter's Mark and Hex (2024 rules)

While you concentrate on the spell, a button on attack damage adds 1d6 Force for Hunter's Mark (1d10 with Foe Slayer) or 1d6 Necrotic for Hex. With a target, only when it carries your mark or curse.

### Colossus Slayer (2024 rules)

A Hunter ranger's button on weapon damage adds 1d8 once per turn when the target is below its hit point maximum. When Hunter's Prey is added, and after every rest, the module asks whether the ranger took Colossus Slayer or Horde Breaker, and Horde Breaker hides the button. The choice can also be changed on the feature's Details tab.

### Savage Attacker (2024 rules)

A button on weapon damage, once per turn, rolls the weapon's damage again and keeps the higher.

Settings: *Smite Button: Divine Smite*, *Smite Button: Smite Spells*, *Smite Button: Elemental Smite*, *Smite Spells: GM Rolls the Saves*, *Strike Spells Button*, *Strike Spells: GM Rolls the Saves*, *Hunter's Mark Button*, *Hex Button*, *Colossus Slayer Button*, *Savage Attacker Button*.

### Multiple rays

Scorching Ray, Magic Missile, Eldritch Blast and Spellfire Flare (Heroes of Faerûn) roll one ray, dart, beam or blast when cast. A button at the bottom of the card rolls the next one without another slot, and its number is how many are left. Rays roll an attack and then damage, doubled on a Critical Hit and skipped on a known miss. Change targets between clicks to split them. Shift-click rolls all that are left. Alt gives Advantage and Ctrl Disadvantage.

Setting: *Multiple Rays Button*.

### Chromatic Orb leap (2024 rules)

When two or more of the orb's d8s match, a button under the damage rolls a new attack and damage against a different target within 30 feet, without another slot. Its number is the leaps left.

Setting: *Chromatic Orb Leap Button*.

### Weapon masteries (2024 rules)

Target the creature before attacking. The mastery's icon shows under the attack roll of a weapon you have mastered.

- Graze: on a miss, damage equal to the ability modifier. Faded at +0 or less.
- Topple: on a hit, a Constitution save (DC 8 + modifier + proficiency) or Prone. The GM's Foundry rolls it.
- Cleave: on a melee hit, attacks a second creature within 5 feet of the first and within your reach, without the ability modifier. Once per turn. Shift-click skips the distance check.
- Slow: on a hit, Speed -10 feet until the start of your next turn. It doesn't stack.
- Push: on a hit, 5 or 10 feet straight away, Large or smaller, stopping short of walls and other creatures.
- Sap: on a hit, Disadvantage on its next attack before the start of your next turn.
- Vex: on a hit, Advantage on your next attack against it before the end of your next turn.
- Nick: with another Light weapon equipped, makes the extra off-hand attack at the creature you target. Once per turn. Otherwise it's a reminder to hover.

Slow, Push, Sap, Vex and Topple's automatic save need a GM. Their markers undo them, and the GM gets an Undo note each time. When dnd5e hides hit and miss from players, every mastery shows on every attack. If one is used when the result says it shouldn't apply, the GM gets an Undo note.

Settings: *Weapon Mastery Buttons*, *Weapon Masteries: Roll Topple Saves Automatically* (on by default), *Weapon Masteries for NPCs* (off by default).

### Advantage and Disadvantage

The module adds what dnd5e leaves out, before the roll. Each reason shows as a tag in the roll dialog, where a click leaves it out, and on the card. Ready Set Roll's quick rolls get them too. Rules about the target need exactly one creature targeted.

Conditions:

- Your attacks have Disadvantage while you are Blinded, Frightened, Poisoned, Prone or Restrained, or Grappled (2024 rules) and attacking anyone but the grappler. They have Advantage while you are Invisible.
- Attacks against a Blinded, Paralyzed, Petrified, Restrained, Stunned or Unconscious creature have Advantage, and against an Invisible one Disadvantage.
- Frightened creatures have Disadvantage on ability checks.
- 2014 rules: Exhaustion level 3, and Heavily Encumbered with the encumbrance rules on, give Disadvantage on attacks.
- Paralyzed, Petrified, Stunned and Unconscious creatures fail Strength and Dexterity saves.

Distance, with your token and the target on the same scene:

- A Prone target: Advantage within 5 feet, Disadvantage farther away.
- A hit on a Paralyzed or Unconscious target within 5 feet is a Critical Hit.
- Past normal range: Disadvantage. Out of range: a warning, but the attack still rolls.
- Weapons you can stab or throw switch between melee and Thrown by distance.
- A ranged attack with an enemy within 5 feet has Disadvantage, unless you have Crossbow Expert or 2024 Spell Sniper.
- Attacks against a Dodging creature have Disadvantage.
- While Hiding, your attack has Advantage and Hiding comes off. Attacks against a Hiding creature have Disadvantage.
- Sharpshooter removes the long range Disadvantage, and with the 2024 rules the nearby enemy one. Pack Tactics gives Advantage while an ally is within 5 feet of the target.

Spell effects:

- Faerie Fire: Advantage on attacks against the creature, and Invisible no longer helps it.
- Guiding Bolt: Advantage on the next attack against it.
- Shining Smite: Advantage on attacks against it.
- Blur: Disadvantage on attacks against the caster while they concentrate.
- Protection from Evil and Good: aberrations, celestials, elementals, fey, fiends and undead have Disadvantage attacking the target.
- Vicious Mockery: Disadvantage on the mocked creature's next attack before the end of its next turn.
- Heat Metal: Disadvantage on the holder's attacks and ability checks. A save button under the spell's damage applies it on a failed save. *Heat Metal: Roll Saves Automatically* and *Heat Metal: Save When the Damage Is Rolled* automate that, and a failed automatic save gets an "It dropped the object" button.

Whether the attacker can see the target is up to you: click the tag off.

When an update adds rules to *Condition Rules*, *Weapon Mastery Buttons* or *Turn Prompts*, the GM's Foundry ticks the new ones once in worlds that saved the list before. Untick any you don't want and they stay off.

### Effects from DDB Importer (AC5E flags)

The module reads the simple Automated Conditions 5e flags that DDB Importer writes: Advantage or Disadvantage on attacks, saves and checks, bonuses such as -1d4 or 1d8 radiant damage, and critical thresholds. An effect on the target counts when exactly one creature is targeted. Effects marked "once" are used up. Flags with conditions are skipped. Nothing is read while Automated Conditions 5e is active.

### Aura of Protection

Creatures with the paladin's token disposition within 10 feet (30 feet from Paladin level 18) add the paladin's Charisma modifier, at least +1, to their saves, death and concentration saves included. Not while the paladin is Incapacitated. Overlapping auras use the highest bonus. An icon on each token in the aura shows it, which needs a GM.

### Aura of Courage (2024 rules)

Frightened creatures in an ally paladin's aura roll attacks and checks without the Frightened Disadvantage. Each creature in the aura gets a token effect with immunity to Frightened, and a new Frightened effect on it is refused with a chat line. That line's "Apply anyway" button applies it regardless. Needs a GM.

### Level 7 paladin auras (2024 rules)

Each needs a GM connected and reaches as far as the paladin's Aura of Protection.

- **Aura of Devotion:** the paladin and allies in the aura get a token effect with Immunity to Charmed. A new Charmed effect on them is refused with a chat line and an "Apply anyway" button, as for Aura of Courage. A save against something that charms gets an "Immune to Charmed" tag.
- **Aura of Warding:** allies in the aura get a token effect with Resistance to Necrotic, Psychic and Radiant damage.
- **Aura of Alacrity:** in combat, an ally that enters the aura (walking straight through counts) or starts its turn there gets +10 ft Speed until the end of its next turn, even after it leaves. Once per turn.
- **Aura of Elemental Shielding** (Heroes of Faerûn): allies in the aura resist the damage type the paladin chose. The paladin picks it when asked after adding the feature or after a rest, and can change it in the dropdown on the feature's Details tab at the start of their turn.

Settings: *Condition Rules*, *Automatic Strength and Dexterity Save Failures*, *Show Advantage Reasons on Chat Cards*, *Pick Thrown by Distance*, *Read AC5E Effect Flags*, *Aura of Protection*, *Paladin Aura Effects on Tokens* (turning it off also removes Aura of Courage's immunity), *Aura of Courage*, *Aura of Devotion*, *Aura of Warding*, *Aura of Alacrity*, *Aura of Elemental Shielding*. All on by default.

### Sheet upkeep (2024 rules)

Four class features the Player's Handbook items leave half done. Each has its own setting, on by default.

- **Lay on Hands: Remove Poison.** The activity spends 5 points and also takes the Poisoned condition off the creature you target, or off you when you target no one. Two or more targets stop the use before any points are spent. A creature you don't own needs a GM connected.
- **Vitality of the Tree.** The temporary hit points Life-Giving Force gives vanish when the barbarian's Rage ends. Apply them from the chat card as usual. Vitality Surge's stay. A GM must be connected when the Rage ends.
- **Mindless Rage.** A raging Berserker gets a token effect with immunity to Charmed and Frightened, and both conditions end when the Rage starts. A new Charmed or Frightened effect is refused with a chat line and an Apply anyway button, as for Aura of Courage. Needs a GM.
- **Arcane Recovery and Natural Recovery.** Using the feature opens a picker with a number box for each level of expended slot. The combined levels can be at most half your Wizard (or Druid) level rounded up, with no slot of level 6 or higher. Pact Magic slots are left out. Closing the picker gives the use back.

Settings: *Lay on Hands: Remove Poison*, *Vitality of the Tree: Life-Giving Force*, *Mindless Rage*, *Arcane Recovery*, *Natural Recovery*.

### More class and subclass features

Each has its own setting, on by default unless noted. The settings window has a tab per class, and a new Artificer tab.

**Turn and 0 hit point prompts.** Festering Blast, Grave Ground, Cacophonic Shield, Doomtide, Spellfire Storm, Songal's Elemental Suffusion, Inflict Doubt, Uncertain Footing, Tasha's Caustic Brew and Gust of Wind (save at the end of a turn in the Line) join the turn prompts. Strength of the Grave (Shadow Sorcery) and Unholy Resuscitation (Undead Patron) join the prompts at 0 hit points.

**Extra damage buttons on a hit.** Polar Strikes (Winter Walker), Pull of Death (Grave Domain, spells too), Arcane Jolt (Battle Smith), Lightning Launcher (Armorer), Giant's Might (Rune Knight), Genie's Wrath (Genie warlock, the patron is asked once) and Spirit Shroud. Wails from the Grave (Phantom) rolls half the Sneak Attack dice as Necrotic at a second creature within 30 feet. Flustering Strike (Fairy Trickster) spends a use and posts the Wisdom save card.

**Damage tags in the roll dialog.** Alchemical Savant, Guided Precision, Arcane Firearm and Arcane Overload add their damage, and a click leaves one out. Biting Cold, Arcane Necrosis, Overwhelming Necrosis, Searing Spellfire and Death Touch ignore resistance.

**Advantage and Disadvantage tags.** Last Stand (Purple Dragon Commandant) gives Advantage on attacks while Bloodied. Street Justice gives allies Advantage against a creature the holder grapples. Strike Fear (Scion of the Three 9) adds Terrify to the Cunning Strike picker and gives Advantage against the creature it frightened. Save tags: Brave, Fey Ancestry, Dwarven Resilience, Poison Tolerant and Construct Resilience against their conditions, and Magic Resistance on saves against spells and magic items. Magic items that grant the same Advantage count while worn and attuned.

**Reactions and bonuses.** Needs a GM connected.

- Unfailing Inspiration (College of Eloquence): the Bardic Inspiration die stays when the roll still fails.
- Under a failed roll: Flash of Genius (Artificer), Arcane Omens, Spell Resistant, Steel Yourself (Survivor) and Sustained Symbiosis (Symbiotic Being, spends a Hit Die).
- Fueled Spellfire (Spellfire Adept): under a spell's Radiant damage, spends up to two Hit Dice and adds them, once per turn.
- Unearthly Scream (Gathered Whispers) adds your Proficiency Bonus to your AC against an attack, with an undo.
- Runic Shield (Rune Knight): the attacker rerolls a hit on another creature within 60 feet.
- Prescient Intervention (Divination Adept): Advantage or Disadvantage on a roll within 60 feet, after the roll. Only with *Allow advantage and disadvantage after the roll* on.
- Sentinel at Death's Door (Grave cleric): halves the damage of a hit on the cleric or a Bloodied creature within 60 feet, with an undo.

**Arcane Archer.** Arcane Shot: an icon under a ranged hit with an Ammunition weapon lists the options you know, once per turn. It adds the option's damage, spends a use and posts the save card, and a failed save places the effect. Bursting Shot hits every creature within 10 feet of the target. Curving Shot: a button under a missed Ammunition attack attacks another creature within 60 feet of the first. Settings: *Arcane Shot: GM Rolls the Save* (off).

**Moving a creature.** Needs a GM viewing the scene.

- Thunderwave, Gust of Wind, Lightning Lure and Telekinetic's shove move a creature that fails its save from their card. Telekinetic asks toward or away when you use it.
- Gathered Swarm (Swarmkeeper): an icon under a hit adds 1d6 Piercing, moves the target 15 feet on a failed save, or moves you 5 feet.
- Shield Bash (Shield Master): an icon under a melee hit within 5 feet posts the save card. Pick push or Prone first.
- Thorn Whip: an icon under a hit pulls the target 5 or 10 feet toward you, with an undo.

**Cold Caster and Thunder Pulse.** Cold Caster's Frostbite: an icon under a Cold damage hit gives the target -1d4 on its next save. Thunder Pulse (Armorer): an icon under the pulse's hit gives the creature Disadvantage on attacks against anyone but you until your next turn. Each has a setting to apply without the click (off).

**Lucky (2024 rules).** A Lucky tag in your own roll dialogs gives Advantage and spends a Luck Point. The GM's attack dialog shows a grey tag when the target could spend one for Disadvantage. With *Allow advantage and disadvantage after the roll* on, buttons under rolled d20s do both.

**Mirror Image (2024 rules).** A button under a hit on the caster rolls a d6 for each duplicate. On a 3 or higher the card shows a miss and one duplicate goes, with an undo. No button for an attacker that is Blinded or has Blindsight or Truesight. Needs a GM.

**Armor of Agathys, Fire Shield and Death Armor.** Casting Armor of Agathys marks the caster until their Temporary Hit Points run out. A button under a melee hit on the holder rolls the damage at the attacker: Cold at the slot's level for Agathys, Fire or Cold for Fire Shield (a hit from within 5 feet), and Death Armor (Heroes of Faerûn) once per turn. Each has a setting to roll the damage without the click (off). Needs a GM.

## License

MIT. See [LICENSE](LICENSE).
