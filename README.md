# Handy Haversack of Creature Comforts

Quality-of-life tweaks and one-click class features for dnd5e.

The module id and install folder are still `crowleys-qol`.

This module is unofficial and not affiliated with Wizards of the Coast.

Quality of life features for the D&D 5e system in Foundry VTT. These are the small things that feel like they should already be in Foundry.

## Requirements

- Foundry VTT v14
- dnd5e system 6.0.0 or newer. Tested on dnd5e 6.1.1 with the Player's Handbook 3.0.0.
- Player's Handbook 2.2.0 and 3.0.0 features both work, on the same character too.

## Features

Every button shows up as a round image in a row under the roll in chat, and only for players who own the character. Hover a button to see what it does. A small number on a button is how many uses you have left. After you use one, a faded copy stays on the card with what it added.

### Settings menu

Every feature can be turned on or off. In Configure Settings, the module's *Open Settings* button (GM only) opens a window with a tab per class (Barbarian to Warlock) and per kind of feature (Spells, Feats, Weapons, Advantage and Conditions, Areas and Turn Prompts, Combat). The search box finds a setting by name. *Ask About Reckless Attack* is each player's own setting, so it stays in Foundry's list where players can reach it.

*Export* saves this world's settings to a JSON file, and *Import* loads one into another world. Import shows what it will change and lists anything in the file it doesn't recognise, which it skips. Only a GM can import. Added in version 1.0.0.

### Bardic Inspiration button

When a player makes a d20 roll (attack, save, ability check, skill, tool) and their character has a Bardic Inspiration effect, the effect's image shows up under the roll in chat. Click it and the module:

1. Rolls the Bardic Inspiration die
2. Adds it to that roll's total
3. Removes Bardic Inspiration from the actor

The die size comes from the bard who gave the inspiration when possible. If the module can't tell, it asks which die to roll.

**Settings**

- *Bardic Inspiration Button*: turn the feature on or off.
- *Bardic Inspiration Effect Names*: which effect names count. Defaults to `Bardic Inspiration, Inspired`.

### Tactical Mind button (2024 rules)

When a fighter with Tactical Mind fails an ability check (skills and tools count) and has a Second Wind use left, the Tactical Mind image shows up under the roll. Click it and the module rolls 1d10 and adds it to the check.

- If the roll has a DC, the Second Wind use is only spent when the check now succeeds.
- If the roll has no DC, the use is spent right away. The marker left on the roll becomes a refund button, so if the GM says the check still failed, one click gives the use back.

**Settings**

- *Tactical Mind Button*: turn the feature on or off.

### Peerless Skill button (2024 rules)

When a College of Lore bard with Peerless Skill fails an ability check or an attack roll and has a Bardic Inspiration use left, the Peerless Skill image shows up under the roll. Click it and the module rolls your Bardic Inspiration die and adds it.

- If the roll has a DC (or the target's AC), the Bardic Inspiration use is only spent when the roll now succeeds.
- If the roll has no DC, the use is spent right away, and the marker becomes a refund button like Tactical Mind's.
- It doesn't show on a natural 20 or a natural 1 attack, since the die can't change those.

### Cutting Words button

When a creature hostile to a College of Lore bard (opposite token disposition) makes an attack roll, an ability check or a damage roll within 60 feet of the bard's token, the bard's player gets a Cutting Words image under that roll, even on the GM's card. Click it and the module rolls your Bardic Inspiration die, takes it off the creature's roll, and spends a Bardic Inspiration use. Added in version 0.9.0.

- With the 2024 rules there is no button on an attack or check you can already see failed. If you can't tell (the GM hides hit and miss, or the DC), the button shows and the use is spent either way.
- With the 2014 rules it shows on any of those rolls, and not on a creature immune to Charmed.
- On damage the die comes off the biggest damage roll on the card, and never below 0. Use it before the GM applies the damage, since damage already applied stays applied.
- It doesn't show on saving throws, initiative, healing, or a natural 20 or natural 1 attack.
- A GM must be connected: the GM's Foundry checks the request, rolls the die and changes the roll.
- Clicking the "-5" marker undoes it and gives the use back, as long as nothing else has changed that roll since.
- Whether the bard can see the creature and still has their reaction is up to you.

### Shield button

When an attack roll targets your creature and it has the Shield spell ready with a slot to cast it, a Shield image shows up under the attack roll, even on the GM's card. Click it and dnd5e asks which slot to use, casts Shield, and the module puts the +5 AC effect on your creature and raises its AC on that attack, so the card shows hit or miss again. Closing dnd5e's slot window cancels it and spends nothing. Added in version 0.9.6.

- If you can see the attack already missed, there is no button. If the GM hides hit and miss, the button shows on every attack against you and the slot is spent either way.
- The +5 AC effect ends at the start of the caster's next turn in combat (a GM has to be logged in). Don't also click Apply on the spell's card: dnd5e's own timing would keep it until the attacker's next turn.
- It doesn't show while Shield is already up, or once you've cast it on that attack. There is no undo, since it would have to give the slot back.
- A GM must be connected: the GM's Foundry checks the request and changes the attack card.
- The GM sees the button too, on player characters as well, so the GM can cast Shield for a player who isn't at the keyboard.
- Damage already rolled for that attack stays on the card, so the GM decides whether to apply it.
- Magic Missile isn't an attack roll, so cast Shield against it from the sheet.

### Parry button

When a melee attack roll targets a monster with the Parry feature, the GM gets a Parry image under the attack roll. Click it and the monster's AC on that attack goes up by its Parry bonus (its Proficiency Bonus in the 2024 Monster Manual, usually 2 for older monsters), so the card shows hit or miss again. Added in version 0.9.17.

- No button on an attack the GM can see already missed, or on a Critical Hit.
- Whether the monster holds a weapon and can see the attacker is up to the GM.
- Clicking the used marker undoes it.
- Players who own a monster with Parry get the button for it too.

### Combat Inspiration buttons

A creature holding a Bardic Inspiration die from a College of Valor bard can spend it two more ways. Added in version 0.9.17.

- Defense: when an attack roll targets the creature, a button under it rolls the die and adds it to the creature's AC against that attack. Same rules as Shield: no button on a miss you can see, and the GM gets it too.
- Offense: after the creature hits, a button under its damage adds the die to the damage. It isn't doubled on a Critical Hit. With the 2014 rules it only shows on weapon damage.
- Either one uses up the Bardic Inspiration effect.
- The buttons hide when the bard who gave the die is known and doesn't have Combat Inspiration.
- A GM must be connected for Defense.

### Protection, Warding Flare and Shadowy Dodge

Each of these gives someone else's attack Disadvantage. You use them before the attack is rolled, through the feature's own button on your sheet, and the module puts an effect on the right creature that the attack reads. Added in version 0.9.9.

- Protection (fighting style): target the ally, then use Protect. Attacks against that ally get Disadvantage while you hold a shield within 5 feet of them, until the start of your next turn. With the 2014 rules only the next attack gets it.
- Warding Flare (Light cleric): target the attacker, then use Flare. Its next attack roll gets Disadvantage, and the feature's use is spent by dnd5e. The 30 ft area the Player's Handbook version places is skipped, since the effect goes on your target. Tick it in dnd5e's use window if you still want it.
- Protection needs a shield and the ally within 5 feet, and Warding Flare needs the attacker within 30 feet. Otherwise the feature isn't used, nothing is spent, and a message says why.
- Shadowy Dodge (Gloom Stalker): use it, and the next attack roll against you gets Disadvantage. Moving your token is up to you.
- The GM sees the Disadvantage as a chip in the roll dialog and on the card, and can click it off.
- When the GM's attack dialog is open and one of these could be used (the creature has the feature, a use left, a shield for Protection, and is close enough), a grey chip such as "Protection available (Vander)" shows. Clicking it turns on the Disadvantage, and the use is spent when the attack is rolled. Nothing pops up on its own.
- *Allow Advantage and Disadvantage After the Roll* (off by default) adds a button under an attack that was already rolled, for tables that allow it late. The GM's Foundry rolls a second d20 and keeps the lower. If the attack had Advantage, the two cancel and the first d20 rolled stands.
- Each one has a tick in *Condition Rules*. A world that saved that list before 0.9.9 gets them ticked once.

### Reckless Attack, Steady Aim and Studied Attacks

Added in version 0.9.10.

- Reckless Attack (barbarian): on your first Strength attack of your turn, the attack dialog opens with a grey Reckless chip, even when Ready Set Roll would roll without it. Click the chip to attack recklessly. That attack and your Strength attacks until your next turn have Advantage, and attacks against you have Advantage too. Leave it off to attack normally, and the rest of the turn rolls as usual. Outside combat it asks on each Strength attack until Reckless is on. Turning on the Reckless effect yourself counts the same. With the 2014 rules only melee weapon attacks count.
- *Ask About Reckless Attack* is each player's own setting. Turn it off and the dialog won't open by itself; the chip still shows when you open it.
- Steady Aim (rogue, 2024): use it from your sheet. Your next attack roll this turn has Advantage, and your Speed is 0 until the end of the turn. The rule that you haven't moved this turn is left to you.
- Studied Attacks (fighter, 2024): when you miss a creature, your next attack against it before the end of your next turn has Advantage. It only counts when one creature is targeted and its AC is known. When dnd5e hides hit or miss from players, a Studied Attacks button shows under every attack against one creature instead, hit or miss. Click it when the GM says you missed, and your next attack against that creature has Advantage. *Studied Attacks: Automatic When Hidden* (off by default) marks misses automatically anyway, though the effect that appears then tells the player the attack missed.
- With *Allow Advantage and Disadvantage After the Roll* on, an attack where Reckless was asked and left off gets a button that attacks recklessly after the roll: a second d20, keep the higher.
- Each one has a tick in *Condition Rules*. A world that saved that list before 0.9.10 gets them ticked once.

### Brutal Strike

Added in version 0.9.11. Barbarian, 2024 rules.

- While Reckless is on (or the dialog is asking about it), your Strength attack dialog shows a grey Brutal Strike chip. Click it to give up every Advantage on that attack. It also declares Reckless if you hadn't yet. Clicking the Reckless chip off on a later attack works too. The attack can't have Disadvantage.
- On a hit, a Brutal Strike icon shows under the damage. Click it to add 1d10 (2d10 at level 17) to the hit and pick an effect: Forceful Blow (push 15 feet), Hamstring Blow (Speed -15 feet). From level 13, Staggering Blow (Disadvantage on its next save) and Sundering Blow (+5 to the next attack against it by someone else). At level 17 you pick two different ones. Once per turn.
- The GM's Foundry pushes the creature and places the effects, so a GM has to be logged in. The used marker can undo the effects; the damage stays.
- Staggering and Sundering Blow have ticks in *Condition Rules*. A world that saved that list before 0.9.11 gets them ticked once.

### Stunning Strike

Added in version 0.9.12. Monk, 2024 rules.

- When a monk hits with a Monk weapon (a Simple melee weapon, or a Martial melee weapon with Light) or an Unarmed Strike, a Stunning Strike icon shows under the damage while a Focus Point is left. The badge shows the Focus Points left. Once per turn.
- The click spends the Focus Point and posts the Stunning Strike save card for the creature hit. When it rolls its Constitution save from that card, the GM's Foundry applies the result. With *Stunning Strike: Roll Saves Automatically* on, the GM's Foundry rolls the save right away instead.
- Failure: Stunned until the start of the monk's next turn. Success: its Speed is halved and the next attack roll against it has Advantage, until the start of the monk's next turn. The Player's Handbook item only covered the failure.
- A GM has to be logged in. The Advantage has its own tick in *Condition Rules*, ticked once in worlds that saved that list before 0.9.12.

### Eldritch Smite and Repelling Blast

Added in version 0.9.13. Warlock invocations, 2024 rules.

- When a warlock hits with their pact weapon, an Eldritch Smite icon shows under the damage while a Pact Magic slot is left. The badge shows the slots left. Once per turn.
- The click spends the slot and adds 1d8 Force damage plus 1d8 per slot level to the hit itself, so a Critical Hit doubles it. A Huge or smaller target is knocked Prone at once by the GM's Foundry, so a GM has to be logged in for the Prone part. A Prone marker with the Prone icon shows next to the smite's damage marker. If you didn't want it Prone, click it to take the Prone off; the damage and the slot stay.
- The pact weapon is the weapon carrying Pact of the Blade's enchantment (the feature's Forge Pact Weapon activity). If no weapon carries it, any melee weapon counts.
- A hit with the cantrip carrying the Repelling Blast enchantment gets an icon under the attack roll. Pick 5 or 10 feet and the GM's Foundry pushes a Large or smaller target straight away from you, stopping at walls. If no cantrip carries the enchantment, Eldritch Blast counts. The used marker moves the target back.
- When players can't see hit or miss, the Repelling Blast icon shows on every attack, as the weapon mastery buttons do.
- *Eldritch Smite Button* and *Repelling Blast Button*: turn each one on or off.

### Strike dice and Potent Spellcasting

Added in version 0.9.14. 2024 rules.

- Divine Strike (cleric), Primal Strike (druid), Dreadful Strikes (Fey Wanderer ranger) and Dread Ambusher (Gloom Stalker ranger) each show a button under a weapon hit. Primal Strike also works on a Wild Shape attack. The click adds the feature's dice to the hit itself, so a Critical Hit doubles them. Divine Strike asks Necrotic or Radiant, and Primal Strike asks Cold, Fire, Lightning or Thunder, with your last pick already selected.
- Each is once per turn in a combat you are fighting in. Dreadful Strikes is once per turn for each target. Dread Ambusher spends one use of the feature.
- Potent Spellcasting adds your Wisdom modifier to the damage of cantrips that a Cleric or Druid class granted you. It shows as a chip in the damage dialog, and clicking the chip leaves it out of that roll. The Player's Handbook 3.0.0 feature adds the modifier itself, so the chip only shows for characters with the 2.2.0 feature.
- *Divine Strike Button*, *Primal Strike Button*, *Dreadful Strikes Button*, *Dread Ambusher Button* and *Potent Spellcasting*: turn each one on or off.

### Fighting styles, Elemental Adept and Healer

Added in version 0.9.15. Each one shows as a chip in the damage dialog, and clicking the chip leaves it out of that roll. The chip also shows on the damage card.

- Great Weapon Fighting (2024 rules): a 1 or 2 on a damage die counts as a 3 when you attack in melee with a Two-Handed weapon, or a Versatile weapon used two-handed. Extra dice this module's buttons add to that hit (Divine Smite, Hunter's Mark and the like) count too.
- Thrown Weapon Fighting: +2 damage on a ranged attack with a Thrown weapon, such as a thrown dagger or a dart.
- Elemental Adept: a 1 on your spells' damage dice of your chosen type counts as a 2, and targets' Resistance to that type doesn't count when the damage is applied, from dnd5e's damage buttons or Ready Set Roll's. Immunity still counts. The module asks for the type when the feat is added to a character. To change it, open the feat's Details tab. With the feat taken twice, each copy has its own type.
- Healer (2024 rules): a 1 on a healing spell's die is rolled again once, and the new roll stands. The feat's own Battle Medic activities already did this.
- *Great Weapon Fighting*, *Thrown Weapon Fighting*, *Elemental Adept* and *Healer*: turn each one on or off.

### Piercer, Crusher and Slasher

Added in version 0.9.16. Works with the 2024 feats and the older ones from Tasha's, which read the same. Each feat puts an icon under an attack's damage of its type, once per turn in a combat you are fighting in.

- Piercer: rerolls the piercing die that is furthest below its average, and the new roll stands.
- Crusher: pushes the target 5 feet straight away from you, if it is no more than one size larger than you. A wall stops it. The GM must be viewing the scene.
- Slasher: lowers the target's Speed by 10 feet until the start of your next turn, using the Player's Handbook "Slashed" effect.
- On a Critical Hit each feat gets a second icon: Piercer adds one more die of the weapon's size, Crusher gives attack rolls against the target Advantage, and Slasher gives the target Disadvantage on its attack rolls, both until the start of your next turn.
- Clicking the used marker of Crusher or Slasher undoes it and gives back the turn's use. The damage stays.
- *Piercer*, *Crusher* and *Slasher*: turn each one on or off. *Critical Hits Without a Click* makes the Critical Hit part happen by itself. *Slasher Lowers Every Speed* lowers flying, swimming and the rest too, the way the Slow mastery does.

### Firearm Reload button

After you fire a gun that has shots spent, a bullets image shows up under that attack roll. A gun that fires without an attack roll, like a Blunderbuss with Spread Fire, gets it at the bottom of its card instead. The number on it is how many shots are still loaded. Click it to reload. Added in version 0.9.9.

- Guns with the Reload or Firearm property count when they track shots as item uses, the way the Dungeon Master's Guide firearms do (a Shotgun has 2 uses, and each attack spends one). The click runs the gun's own "Reload (Action)" activity. Shift-click runs "Reload (Bonus Action)". A gun with no Reload activity is refilled directly, with a short line in chat.
- Reloading these guns costs no bullets, since dnd5e already takes one bullet from your ammunition for every shot.
- Steinhardt's Guide to the Eldritch Hunt guns (Barrel and Artillery weapons) count while the Steinhardt's Guide module is turned on. The click opens that module's own reload, which asks for the ammunition and loads bullets into the barrels.
- The image only shows under the newest attack made with that gun, and it goes away once the gun is full again.
- An empty gun can't fire: dnd5e refuses the attack when no uses are left.
- A gun without item uses (like one imported from D&D Beyond) gets no button, since Foundry doesn't know how many shots it holds.

**Settings**

- *Firearm Reload Button*: turn the feature on or off.
- *Reload Without Ammunition*: off by default. When on, the button refills a Steinhardt's Guide gun without needing bullets in your inventory. You still have to reload when it's empty. Steinhardt's own Reload Barrel button still asks for ammunition.

### Turn prompts

Added in version 0.10.0. In combat, when a creature starts or ends its turn where a spell or feature affects it, the GM and the caster's player get a whispered chat line with a button. Nothing rolls until someone presses it, and pressing it spends no spell slot or use.

- Spirit Guardians: a creature that ends its turn within 15 feet of the caster. Creatures with the same token disposition as the caster are left out, since the caster picks who it spares.
- Moonbeam and Cloudkill: a creature that ends its turn in the spell's area.
- Wall of Fire: a creature that ends its turn in the wall or within 10 feet of it. Only the side the caster chose deals damage, so the GM decides.
- Hunger of Hadar: the cold damage at the start of a turn in the area, and the Dexterity save at the end.
- Searing Smite: the burning creature's damage and save at the start of its turn.
- Heat Metal: a Reheat button at the start of the caster's turn while they concentrate on it.
- Regeneration: a monster with Regeneration and at least 1 Hit Point gets a button to heal at the start of its turn.
- Heroic Warrior (2024 rules): a Champion who starts a turn without Heroic Inspiration gets it, with no button needed.

Area spells count while the caster still concentrates on them, and use the area dnd5e placed when the spell was cast. With the 2014 rules, Spirit Guardians, Moonbeam and Cloudkill prompt at the start of a turn instead. A prompt about a hidden creature only goes to the GM. A GM must be connected.

**Settings**

- *Turn Prompts*: tick the spells and features you want prompts for. All are on by default.
- *Turn Prompts: Roll Saves Automatically*: off by default. Off, the button posts the spell's save card for that creature and the save and damage are rolled from the card. On, the GM's browser also rolls the creature's save and the damage, and the damage tray applies half on a successful save.

### Self emanations follow the caster

Added in version 0.10.1. Spirit Guardians and other spells with a range of Self and an Emanation area go straight onto the caster's token when cast, with no placing step, and move with the caster. An activity ticked Stationary, or a caster with no token on the scene you're viewing, still gets dnd5e's usual placement.

**Settings**

- *Place Self Emanations on the Caster*: on by default.

### Area targeting

Added in version 1.0.0. Placing the area of a spell or feature, such as Fireball, targets the creatures inside it that you can see, and the cast card's save button and damage use them. When the spell lets the caster choose who is affected, only creatures hostile to the caster are targeted. To add another creature, hover over it and press Shift+T. Spells for allies target the caster's side. Areas that start from the caster, such as cones and emanations, leave the caster out. Creatures marked defeated are skipped. Targets you add or drop afterwards update the cast card too, until you use another ability or the combat turn changes.

**Settings**

- *Target Creatures in a Placed Area*: on by default.

### Instant areas

Added in version 1.0.0. The area of an instantaneous spell or ability, such as Fireball, Lightning Bolt or a dragon's breath, is removed when its caster's turn ends in combat. The cast card also gets a button that removes the area it placed, which works outside combat too. Only its owner and the GM see it. Areas of concentration spells and spells that last, such as Cloudkill or Wall of Fire, stay. A GM must be connected.

**Settings**

- *Remove Instant Areas at the End of the Turn*: on by default.
- *Remove Area Button on the Cast Card*: on by default.

### Initiative groups

Added in version 0.11.0. For running a mob of creatures that all act on one turn. The GM gets a tag icon on each row of the combat tracker, after the Hide, Defeated and Ping icons, and two buttons next to Roll All and Roll NPCs.

- Click the tag on each creature you want together, then click Group the Marked Combatants. Mark another set and click it again for a second group, and so on. A group can mix any creatures: an enemy type, NPCs, pets.
- To add creatures to a group that already exists, for example when reinforcements arrive, mark them and click Add the Marked Combatants to a Group. A small menu asks which group.
- On a creature already in a group, the same icon shows an ungroup symbol and takes it out of the group.
- Click the pen next to a group's name to rename it.

Grouped before initiative is rolled, the group rolls once. Grouped after, the members' rolls are averaged and rounded to the nearest whole number. A creature that joins once combat has started takes the group's initiative, so the group keeps its place. A creature taken out of a group gets its own roll back, and the rest of the group is averaged again. The group takes one turn together: Next Turn moves past all of it. Turn prompts cover the whole group at once, with one prompt naming every member in the area and one save card for them all.

**Settings**

- *Initiative Groups*: on by default.

### Prompts at 0 hit points

Added in version 0.10.3. When damage applied from a chat card or the token's hit point bar drops a creature to 0, the GM gets a whispered chat line with a button.

- Undead Fortitude: unless the damage was Radiant or from a Critical Hit. The button rolls the creature's Constitution save against 5 plus the damage taken, and on a success sets it to 1 hit point.
- Death Burst: the button posts the creature's Death Burst save card, aimed at everyone within 5 feet, with nothing spent.
- Relentless Rage: while the barbarian is raging, the barbarian's player gets the button too. It rolls the Constitution save, spends a use so the next DC is 5 higher, and on a success sets the hit points to twice the Barbarian level (1 with the 2014 rules).

A GM must be connected.

**Settings**

- *Prompts at 0 Hit Points*: tick the features you want prompts for. All are on by default.

### Precision Attack button (2024 rules)

When a Battle Master misses with an attack roll and has a Superiority Die left, the Precision Attack image shows up under the roll. Click it and the module rolls one Superiority Die (the size comes from your fighter level), adds it to the attack, and spends the die. As in the rules, the die is spent even if the attack still misses.

- The button shows when the attack missed the target's AC, or when there is no AC to compare with (nothing was targeted), since only you know then whether it missed.
- It doesn't show on a natural 20 or a natural 1.

### Indomitable button (2024 rules)

When a fighter with Indomitable fails a saving throw and has a use left, the Indomitable image shows up under the roll. Click it and the module rerolls the save, adds your Fighter level, keeps the new result, and spends a use. With advantage or disadvantage the whole save is rolled again with the same mode. Death saves don't get the button.

### Heroic Inspiration button (2024 rules)

While a character has Heroic Inspiration (the star on the character sheet), a Heroic Inspiration image shows up under every d20 roll they make. Click it and the module rerolls the d20, keeps the new result, and turns the inspiration off. The reroll keeps the roll's modifiers and bonuses already added. Initiative and death saves don't get the button.

If you reroll an attack after its damage was already rolled, the damage doesn't change. A reroll that turns into a critical hit needs the damage rolled again.

**Settings**

- *Peerless Skill Button*, *Precision Attack Button*, *Indomitable Button*, *Heroic Inspiration Button*, *Cutting Words Button*, *Shield Button*, *Parry Button*, *Combat Inspiration Buttons*: turn each one on or off.

### Sneak Attack button

When a rogue rolls damage with a Finesse or Ranged weapon, the Sneak Attack image shows up under the damage roll. Click it and the module rolls your Sneak Attack dice and adds them to that damage as the weapon's damage type. On a critical hit the dice are doubled.

- In combat it only works once per turn, counted only in a combat your character is part of. Out of combat there is no limit.
- The button doesn't show when the attack had disadvantage or missed the target's AC.
- The module can't see whether an ally is next to the target, so you decide whether the attack qualifies.
- The Player's Handbook 3.0.0 Sneak Attack feature tracks its own use per turn. In combat, the button marks that use as spent too.

**Settings**

- *Sneak Attack Button*: turn the feature on or off.

### Cunning Strike button (2024 rules)

Rogues with Cunning Strike get a second button next to Sneak Attack. Click it to choose which effects to use (one, or two with Improved Cunning Strike; Daze, Knock Out and Obscure with Devious Strikes). The effects' dice come off your Sneak Attack before it is rolled, and the rest is added to the damage like the normal Sneak Attack button. Poison needs a Poisoner's Kit in your inventory. Clicking Sneak Attack instead still rolls the full dice in one click.

After the damage, each effect starts:

- By default, the effect's own card is posted with a saving throw button (DC 8 + Dex + proficiency) and the condition for the GM to apply.
- With *Roll Saves Automatically* on, the GM's Foundry rolls each targeted creature's save and applies the condition on a failure. A GM has to be connected. Target the creature before you click.

**Settings**

- *Cunning Strike Button*: turn the feature on or off.
- *Cunning Strike: Roll Saves Automatically*: off by default.

### Divine Smite button (2024 rules)

Paladins with the Divine Smite spell get a button on melee weapon and Unarmed Strike damage. Click it to choose how to pay: the free Paladin's Smite use, a spell slot, or a Pact Magic slot, each shown with its damage. A box for Fiend or Undead targets adds 1d8 and is ticked for you when the target is one. The radiant damage is added to the hit (doubled on a critical hit) and the slot is spent. It's a Bonus Action, so in combat it works once per turn.

### Hunter's Mark and Hex buttons (2024 rules)

While you concentrate on Hunter's Mark or Hex, a button on your attack damage adds the spell's die: 1d6 Force for Hunter's Mark (1d10 with Foe Slayer), 1d6 Necrotic for Hex. If the hit has a target, the button only shows when that target carries your mark or curse.

### Colossus Slayer button (2024 rules)

Hunter rangers get a button on weapon damage that adds 1d8 once per turn, when the target is missing hit points. Rangers who picked Horde Breaker instead can turn it off in the settings.

### Savage Attacker button (2024 rules)

Characters with the Savage Attacker feat get a button on weapon damage, once per turn. It rolls the weapon's damage again and keeps the higher total.

**Settings**

- *Divine Smite Button*, *Hunter's Mark Button*, *Hex Button*, *Colossus Slayer Button*, *Savage Attacker Button*: turn each one on or off.

### Multiple rays: Scorching Ray, Magic Missile, Eldritch Blast

Foundry rolls one ray, dart or beam when you cast these spells. After that, a button with the spell's image shows at the bottom of the spell's chat card, with a small number for how many are left (Scorching Ray at 3rd level makes 4 rays, for example). Each click rolls the next one without casting again or using another spell slot:

- Scorching Ray and Eldritch Blast roll an attack, then its damage (doubled on a critical hit, skipped on a known miss). Target the creature first, so you can split rays between enemies.
- Magic Missile rolls the next dart's damage.
- Shift-click rolls every one that is left at your current target. Alt gives advantage and Ctrl disadvantage on the attack.

**Settings**

- *Multiple Rays Button*: turn the feature on or off.

### Chromatic Orb leap (2024 rules)

When two or more of the orb's d8s show the same number, a leap button shows under that damage roll. Target a different creature within 30 feet and click it to roll a new attack and damage of the same type, without casting again. The number on the button is how many leaps the casting has left (one per slot level).

**Settings**

- *Chromatic Orb Leap Button*: turn the feature on or off.

### Weapon masteries (2024 rules)

When a character attacks with a weapon they have mastered, the mastery's icon shows under the attack roll. dnd5e already records which mastery the attack used; these buttons do what it says. Target the creature before you attack, so the module knows who was hit.

- Graze: on a miss, deal damage equal to the attack's ability modifier, of the weapon's damage type. The number on the button is the damage. With a modifier of +0 or less Graze deals nothing, so a faded icon says so instead.
- Topple: on a hit, the target makes a Constitution save (DC 8 + ability modifier + proficiency) or falls Prone. The GM's Foundry rolls the save and applies Prone.
- Cleave: on a melee hit, target a second creature within 5 feet of the first and within your reach, then click to attack it. Its damage has no ability modifier (unless the modifier is negative). Once per turn. Shift-click skips the distance check.
- Slow: on a hit, the target's Speed drops by 10 feet until the start of your next turn. A second hit starts it over instead of stacking.
- Push: on a hit, choose 5 or 10 feet and the target (Large or smaller) is pushed one or two spaces straight away from you, on scenes in feet or meters. It stops at walls.
- Sap: on a hit, the target has Disadvantage on its next attack roll before the start of your next turn. The module adds it to that attack and then removes it.
- Vex: on a hit that deals damage, you have Advantage on your next attack roll against that creature before the end of your next turn. The module adds it to that attack and then removes it.
- Nick: a reminder icon. Hover it to read the rule.

Slow, Push, Sap and Vex, and Topple's automatic save, need a GM connected. Push posts a short line in chat once it is applied.

After you use Push, Slow, Sap or Vex, its faded marker on the attack becomes an undo button. Click it and the GM's Foundry moves the creature back or removes the effect, and the button comes back so you can choose again. The GM also gets a private message with an Undo button every time one is used.

dnd5e's Attack Roll Visibility setting hides hit or miss from players by default. Buttons that only showed on a hit or a miss would give the result away, so in that case players see every mastery button on every attack. Whatever they click is applied. If the attack's result says it shouldn't have been (Graze on a hit, the others on a miss), the GM gets a private note with an Undo button that takes it back: the pushed creature returns, Slow or Prone comes off, or the Graze damage card or Cleave attack is deleted. When players can see the result, buttons only show when they apply.

**Settings**

- *Weapon Mastery Buttons*: tick which masteries get a button.
- *Weapon Masteries: Roll Topple Saves Automatically*: on by default. Off posts a save button for the GM instead.
- *Weapon Masteries for NPCs*: off by default. On gives NPC weapons with a mastery the buttons too.

If your world saved the *Weapon Mastery Buttons* list before version 0.6.0, the GM's Foundry ticks Sap and Vex once when the world loads. Untick them afterwards if you don't want them; they stay off.

### Advantage from conditions

dnd5e applies some conditions to rolls but leaves others out, mostly anything about the creature you attack. The module adds those before the roll:

- Your attacks have Disadvantage while you are Blinded, Frightened, Poisoned, Prone or Restrained, or Grappled (2024 rules) and attacking anyone but the creature grappling you. They have Advantage while you are Invisible.
- Attacks against a Blinded, Paralyzed, Petrified, Restrained, Stunned or Unconscious creature have Advantage. Attacks against an Invisible creature have Disadvantage. Target the creature before you attack. With two or more creatures targeted, the target's conditions are left out.
- Frightened creatures have Disadvantage on ability checks.
- 2014 rules: Exhaustion level 3 gives Disadvantage on attacks. With the encumbrance rules on, Heavily Encumbered gives Disadvantage on Strength, Dexterity and Constitution attacks.
- A Paralyzed, Petrified, Stunned or Unconscious creature fails Strength and Dexterity saves. The save is still rolled, then its total is set one below the DC, and the card says "Fails automatically".

From version 0.7.0 the module also measures between your token and your target:

- Attacks against a Prone creature have Advantage from within 5 feet and Disadvantage from farther away.
- A hit on a Paralyzed or Unconscious creature from within 5 feet is a Critical Hit. A miss stays a miss. The card shows a "Critical Hit" chip, and the damage roll defaults to Critical.
- Ranged attacks past a weapon's normal range have Disadvantage. A target beyond long range (or beyond reach for a melee attack) gets a warning and a grey "Out of range" chip, but the attack still rolls. Thrown weapons count as ranged when the attack mode is Thrown.
- Weapons that can be stabbed or thrown (dagger, handaxe, javelin, spear) pick their attack mode from the distance: Thrown when your target is out of reach, melee when it is within reach. The roll dialog's Attack Mode list shows the pick, so you can still change it.
- Ranged attacks have Disadvantage while an enemy you can see is within 5 feet of you and isn't Incapacitated. Crossbow Expert (with a crossbow in the 2024 rules, any ranged weapon in 2014) and 2024 Spell Sniper (with spells) ignore this. Enemies are tokens with the opposite disposition to yours.
- Attacks against a Dodging creature have Disadvantage, unless it is Incapacitated or its Speed is 0.
- While you have dnd5e's Hiding status your attacks have Advantage, and Hiding comes off once you attack. Attacks against a Hiding creature have Disadvantage.

From version 0.9.7 two feats and features that change those rules are covered:

- Sharpshooter removes the long range Disadvantage from weapon attacks, and in the 2024 rules the Disadvantage from an enemy within 5 feet. A target beyond long range still gets the "Out of range" warning, and spells don't count. A grey "Sharpshooter" chip shows when the feat removed a Disadvantage.
- Pack Tactics (a monster feature) gives Advantage on an attack while an ally of the attacker is within 5 feet of the target and isn't Incapacitated. Allies are tokens with the attacker's disposition, and it needs exactly one target.

From version 0.9.8 the effects six Player's Handbook spells leave on a creature count too. The spells' own effects do nothing by themselves in dnd5e:

- Faerie Fire: Advantage on attacks against an outlined creature, and being Invisible doesn't help it. A newly outlined creature also loses the Invisible status, so its token shows to everyone.
- Guiding Bolt: Advantage on the next attack against the creature it hit, by anyone. That attack removes the effect.
- Shining Smite: Advantage on attacks against the creature.
- Blur: Disadvantage on attacks against you. Casting Blur puts a Blurred effect on your token, and it goes away when your concentration ends.
- Protection from Evil and Good: Disadvantage on attacks against the protected creature by aberrations, celestials, elementals, fey, fiends and undead.
- Heat Metal: Disadvantage on the attacks and ability checks of a creature with the Heated Metal effect. The PHB spell keeps that effect on a save activity players never use, so a Heat Metal save button appears under the spell's damage. It posts the save card for the same targets, and a failed save applies Heated Metal until the start of your next turn. *Heat Metal: Roll Saves Automatically* has the GM's Foundry roll the saves instead, and *Heat Metal: Save When the Damage Is Rolled* starts the save with no click. After a failed automatic save, the GM and the target's owner get a note with an "It dropped the object" button, since the spell lets the creature drop the object instead. Heated Metal also comes off when your concentration on Heat Metal ends.

Whether the attacker can see the creature (Blur, Faerie Fire) is left to you: click the chip off in the roll dialog.

Distance rules need your token on the same scene as the target. With a linked character that has several tokens, select the one that is attacking.

Advantage and Disadvantage together cancel out, as the rules say. In the roll dialog each reason shows as a small chip above the buttons. Click one to ignore it for that roll, for example when the source of your fear is out of sight. The button you click still decides the roll. In chat, the same reasons show as chips under the roll. Ready Set Roll's quick rolls skip the dialog but still get the reasons.

When a version adds rules to *Condition Rules*, a world that saved the list earlier gets the new ones ticked once, by the GM's Foundry when the world loads. Untick any you don't want and they stay off. The versions that added rules:

- 0.7.0: the distance rules
- 0.9.7: Sharpshooter and Pack Tactics
- 0.9.8: the six spells
- 0.9.9: Protection, Warding Flare and Shadowy Dodge
- 0.9.10: Reckless Attack, Steady Aim and Studied Attacks
- 0.9.11: Staggering and Sundering Blow
- 0.9.12: Stunning Strike
- 0.9.16: Crusher and Slasher's critical hit effects

### Effects from DDB Importer (AC5E flags)

From version 0.8.0 the module reads the simple flags DDB Importer writes for the Automated Conditions 5e module, so those effects work without it:

- Advantage or Disadvantage on attacks, saves and ability checks (skills and tools too).
- A plain bonus such as -1d4 on those rolls, or 1d8 radiant on damage.
- A critical threshold such as "crits on 19 or higher".

An effect on the target that grants something to attacks against it counts when exactly one creature is targeted. Each one shows as a chip named after the effect, in the roll dialog (click to ignore it) and on the card. Effects marked "once" are used up by the roll; the GM's Foundry removes one on a creature you don't own. Flags with conditions, such as "only against spells", are skipped and left to you. Nothing is read while Automated Conditions 5e itself is active.

### Aura of Courage

With the 2024 rules, a Frightened creature inside an ally paladin's aura (a paladin with the Aura of Courage feature, the same token disposition, within 10 feet or 30 feet from Paladin level 18, not Incapacitated) rolls attacks and ability checks without the Frightened disadvantage. The Frightened condition stays on the creature. A chip names the paladin. dnd5e only has a note on the feature. Added in version 0.8.5.

From version 0.9.2 every creature in an Aura of Courage, the paladin included, also gets an "In Aura of Courage (Aldric)" effect on its token. It gives Immunity to the Frightened condition, so the character sheet lists it, and a Frightened creature keeps the condition but it does nothing while the effect is on. The effect comes off when the creature leaves the aura. A GM has to be logged in for it to update.

From version 0.9.4 a creature with that effect can't be newly Frightened. A Frightened effect applied to it, from a spell card like Fear or from the token's status menu, is refused, and a chat line says the creature is immune. An effect that does more than frighten keeps the rest. A saving throw against something that frightens on a failure shows an "Immune to Frightened" chip on the card.

From version 0.9.5 that chat line has an "Apply anyway" button, for an ability that gets past the immunity or a refusal that was a mistake. Only the GM and the creature's owners see it. It applies the effect with the Frightened condition after all, and the condition works while that effect lasts even inside the aura.

### Aura of Protection

dnd5e adds a paladin's Aura of Protection only to the paladin's own saves. From version 0.8.3 the module adds it to everyone in the aura: any creature whose token has the same disposition as the paladin's and is within 10 feet (30 feet from Paladin level 18) adds the paladin's Charisma modifier, at least +1, to its saving throws, death saves and concentration saves included. The aura stops while the paladin is Incapacitated. When two paladins' auras overlap, the higher bonus counts. A chip names the paladin in the roll dialog (click to ignore it) and on the card.

From version 0.9.1 every creature in the aura, the paladin included, also gets an effect icon on its token, such as "In Aura of Protection (Aldric) +3". It comes off when the creature leaves the aura or the paladin is Incapacitated. The GM's Foundry places and removes these icons, so a GM has to be logged in for them to update. The icon is only a reminder: the bonus is worked out when the save is rolled, wherever the token stands then.

**Settings**

- *Condition Rules*: tick which rules apply. All are on by default.
- *Automatic Strength and Dexterity Save Failures*: on by default.
- *Show Advantage Reasons on Chat Cards*: on by default.
- *Pick Thrown by Distance*: on by default.
- *Read AC5E Effect Flags*: on by default.
- *Aura of Protection*: on by default.
- *Paladin Aura Effects on Tokens*: on by default. Turning it off removes every aura effect, including Aura of Courage's Frightened immunity (the roll chips still work).
- *Aura of Courage*: on by default.

## Installation

In Foundry's Setup screen, go to Add-on Modules, click Install Module, and paste this manifest URL:

```
https://burnbininn.live/modules/crowleys-qol/module.json
```

## License

MIT. See [LICENSE](LICENSE).
