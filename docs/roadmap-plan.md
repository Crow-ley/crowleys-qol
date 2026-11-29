# Roadmap plan after 0.9.5

Written 2026-11-10 and agreed with the owner the same day. Nothing here is built. This is the order for the next releases.

Renumbered the same day: while this was being planned, 0.9.4 and 0.9.5 went to two Aura of Courage changes, so every planned patch moved up by two. The first release is 0.9.6 and the patches now run to 0.9.17. The two minor versions, 0.10.0 and 0.11.0, did not move.

The candidate list came from the automation list of Chris's Premades (CPR) for v13. It was used for ideas only. No CPR code was read or copied.

Every candidate was checked against three things:

- dnd5e 6.0.6 source (`dnd5e.mjs`), by searching for the mechanic and reading the code around each hit.
- Ready Set Roll Reforged 6.0.5 source.
- The Player's Handbook 2024 item in the compendium (activities, effects, and the "Foundry Note" many items carry that says what is left to the player). Monster features came from the Monster Manual packs.

The full evidence, with item ids and line numbers, is in two notes files outside the repo, in the shared notes folder of the planning chat: `phb-items.md` and `source-check.md`.

## How to read this

- **Dropped** means dnd5e, RSR or the PHB item already produces the result, so the module's rule says leave it alone.
- **Kept** means a mechanical piece is missing. Each kept entry says what is missing and what the module would add.
- Releases run one at a time, one chat each. Every release edits `scripts/main.js`, `scripts/settings.js`, `lang/en.json`, `module.json`, `CLAUDE.md` and `docs/how-and-why.md`, so two release chats open together would overwrite each other.
- Each ability gets its own enable setting. Advantage rules are new ticks in `conditionRules`, ticked once in older worlds by `migrateSettings()`.
- 2024 rules first. A release notes where the 2014 rule is the same and comes for free.

## Timing rule the owner set

Advantage and disadvantage are declared before the roll. That covers Reckless Attack, Steady Aim, Protection, Warding Flare and Shadowy Dodge. The module never pops a dialog on someone because a creature was attacked.

One world setting, "Allow advantage and disadvantage after the roll" (off by default), adds a button under an already rolled attack for those same features, for tables that allow them late. When it adds disadvantage to a roll that had advantage, the first d20 rolled stands.

Features whose rules say "when you are hit" (Shield, the monster's Parry, Combat Inspiration's Defense) stay after the roll, since that is when they happen.

## Dropped

| Candidate | Handled by | Evidence |
|---|---|---|
| Legendary Resistance | dnd5e | A failed NPC save shows a Resist button that spends `resources.legres` and marks the save a success (`NPCData#resistSave`) |
| Foe Slayer | this module | `mark-and-hex.js` already reads the Ranger's `mark` scale value, which becomes a d10 at level 20 |
| Hellish Rebuke | PHB item | Save activity with scaling damage, slot spent |
| Agonizing Blast | PHB item | Enchantment adds `@abilities.cha.mod` to the cantrip's damage |
| Blessing of the Trickster | PHB item | Effect sets Stealth to advantage through dnd5e's roll mode |
| Danger Sense | PHB item | Effect sets Dexterity saves to advantage. Only the Incapacitated exception is manual |
| Heavy Armor Master | PHB item | Effect reduces the three damage types by proficiency bonus. Only the armor check is manual |
| Relentless Rage (the save and heal) | PHB item | Save activity with the rising DC, heal activity. Its trigger gets a prompt in 0.10.3 |
| Spiritual Weapon | PHB item | Summon activity, the summoned actor has its own attack |
| Wrathful Smite | PHB item | Save and damage activities, Frightened effect |
| Unarmed Fighting | PHB item | Separate attack activities for both dice. The grapple damage is a sheet activity |
| Sanctuary | PHB item | Tracker effect and a save activity for the attacker. What is left is the player's choice to retarget |
| Warding Bond | PHB item | Effect carries the AC, save and resistance bonuses. Sharing the damage would be a new system for one spell |
| Martial Advantage | not in 2024 | No 2024 monster has it. It only exists as a 2014 feature |
| Sunlight Sensitivity | owner's choice | Foundry has no "in sunlight" fact to read. The GM clicks Disadvantage in the dialog |
| Uncanny Dodge | dnd5e, owner's choice | The PHB note points at dnd5e's own half-damage control on the damage card |
| Interception, Deflect Attacks, Parry (maneuver) | PHB item, owner's choice | Each is a heal activity used after the damage is applied |

Not found anywhere: **Silvery Barbs**. It is a Strixhaven spell and is in no installed pack. It stays parked until a character has it.

## Releases, in order

### 0.9.6 Shield

**Model: Opus 5.5, high.** First reaction that acts on an attack against the reactor, with two new shared helpers.

An earlier card paired Shield with Protection as "0.9.2". It was never started, and that number went to the Aura of Courage effect. Protection is now in 0.9.9.

**Shield** (spell, both rules). The PHB item has the +5 AC effect, but nothing re-checks the attack that triggered it. We add a button on an attack roll for the owner of a creature it targets that has Shield and a slot. The click casts the spell on the player's side through its own activity, then the GM side raises that target's saved AC on the attack card so the card redraws hit or miss.

When dnd5e hides hit or miss from players, the button shows on every attack against the caster and the slot is spent either way (owner's choice, as with Cutting Words).

Fits: the reaction engine (`reactions.js`). New shared code: a way to find reactors among an attack's targets (today `reactorsNear()` only measures from the roller), and an AC re-check against a posted attack. 0.9.9 and 0.9.17 reuse both.

Files: `reactions.js`, new `modifiers/shield.js`.

### 0.9.7 Sharpshooter and Pack Tactics

**Model: Sonnet 5.5, high.** Two well-defined rules added to code that already measures everything they need.

- **Sharpshooter** (feat, both rules). The module's own distance rules give a Sharpshooter disadvantage at long range and next to a foe, which the feat removes. This is a wrong tag we draw today. We skip the long range reason for ranged weapon attacks, and in 2024 the nearby foe reason too, the same way Crossbow Expert and Spell Sniper are skipped. Cover is left alone: dnd5e treats it as a status on the target.
- **Pack Tactics** (monster, both rules). Description only everywhere. We add an advantage reason when the attacker has the feature (identifier `pack-tactics`) and a creature of the attacker's disposition that isn't Incapacitated is within 5 ft of the target.

Fits: the advantage engine (`advantage.js`, next to `nearbyFoe()`). Two new `conditionRules` ticks.

Files: `advantage.js`.

### 0.9.8 Marks that spells leave on a creature

**Model: Opus 5.5, medium.** One table-driven addition to the advantage engine, following the Sap and Vex pattern.

The PHB spells below already place an effect, but each effect is an empty tracker. We read the effect at roll time and turn it into a reason tag. Effects are matched by the item they came from (its identifier), never by name, because three different features call their effect "Protected".

| Spell | PHB effect | Reason we add |
|---|---|---|
| Faerie Fire | "Outlined" | Advantage on attacks against the creature. Its Invisible reasons stop counting |
| Guiding Bolt | "Guiding Bolt" (status `marked`) | Advantage on the next attack against it, then the effect is removed (the Vex way) |
| Shining Smite | "Shining" | Advantage on attacks against it |
| Blur | "Blurred" (arrives disabled) | Disadvantage on attacks against the bearer while the effect is on |
| Protection from Evil and Good | "Protected" | Disadvantage when the attacker is an aberration, celestial, elemental, fey, fiend or undead |
| Heat Metal | "Heated Metal" | Disadvantage on the bearer's own attacks and ability checks |

Fits: the advantage engine. New file `roll-mods/marks.js` with the table and a `markReasons()` that `attackReasons()` and `checkReasons()` call, so later releases add rows instead of editing `advantage.js`. Removing a used-up effect the roller doesn't own goes through a GM query, as `ac5eOnce` does.

Files: new `marks.js`, small hooks in `advantage.js`.

Limits to accept: seeing the target, blindsight and truesight are left to the player, as with the other target rules.

### 0.9.9 Protection, Warding Flare and Shadowy Dodge

**Model: Opus 5.5, high.** Three reactions with three ways in, and the shared "after the roll" setting. Built in 0.9.9 (How and Why 7t). `reactions.js` needed no change.

All three impose disadvantage on someone else's attack. The owner's rule is that this is declared before the roll, with no pop-up when a creature is attacked. So each one works through its own PHB activity:

| Feature | The player does | The module does |
|---|---|---|
| Protection (fighting style, 2024) | Uses "Protect" with the ally targeted | Places the PHB's "Protected" effect on the ally (through the GM when the player doesn't own it). Attacks against the ally get a disadvantage tag while the protector holds a shield and stays within 5 ft, until the protector's next turn |
| Warding Flare (Light cleric) | Uses "Flare" with the attacker targeted. The PHB activity spends the use | Places a mark on the attacker. Its next attack roll gets disadvantage and uses the mark up |
| Shadowy Dodge (Gloom Stalker 15) | Uses the feature | Places a mark on the ranger. The next attack against them gets disadvantage and uses the mark up. The teleport stays manual |

The GM sees the tag in the roll dialog and on the card, and can click it off.

Two extras the owner asked for:

- **A quiet hint for the GM.** When the GM's attack dialog is open anyway and a creature could react (has the feature, is in range, has a use left), it shows a grey tag that is off, such as "Protection available (Vander)". Clicking it on applies the disadvantage and spends what the feature costs. It never opens a dialog by itself.
- **The button after the roll**, behind the shared setting described under "Timing rule". It is a reaction button under the rolled attack; the GM side rolls a second d20 and keeps the lower.

Fits: `marks.js` for the marks, the reaction engine and the 0.9.6 target helpers for the late button. New shared code: a hook table that reacts to an activity being used (`dnd5e.postUseActivity`, by item identifier), and a helper in `rolls.js` that rolls advantage or disadvantage into a posted d20.

Files: `marks.js`, `rolls.js`, `reactions.js`, `advantage.js` (the hint tag), new `modifiers/declared-reactions.js`.

**Added to 0.9.9 later (2026-11-14): firearm reload.** The owner asked for it and chose to ship it in this release instead of moving the plan. A reload icon under a firearm's newest attack while it has shots spent, in new `modifiers/firearm-reload.js` (How and Why 7u). The DMG firearms already count shots as item uses with Reload activities, so the click runs that activity. Steinhardt's Guide guns are read from that module's own flags while it is on.

### 0.9.10 Reckless Attack, Steady Aim and Studied Attacks

**Model: Opus 5.5, high.** Reckless Attack changes when the attack dialog opens, including on RSR quick rolls, and Brutal Strike depends on it. Built in 0.9.10 (How and Why 7v), in `modifiers/reckless-attack.js` and `modifiers/aimed-attacks.js`.

- **Reckless Attack** (barbarian, both rules). The PHB item has a "Reckless" tracker that isn't attached to any activity. The owner chose "ask on the first attack": on the barbarian's first Strength attack of their turn, when Reckless isn't on yet, the module opens the attack dialog with a Reckless tag, even when RSR would have skipped the dialog. Clicking the tag gives advantage and places the PHB effect until the start of the barbarian's next turn. While the effect is on, the barbarian's Strength attacks get an advantage reason, attacks against the barbarian get one too, and later attacks that turn roll without the dialog. Turning the effect on by hand counts the same. Outside combat it asks on each Strength attack while Reckless is off. A client setting turns the asking off.
- **Steady Aim** (rogue, 2024). The PHB activity only posts a card. When that activity is used we place an effect on the rogue: advantage on the next attack this turn, used up by it, with Speed 0 until the turn ends.
- **Studied Attacks** (fighter 13, 2024). Not automated. After a miss against a known AC we place a mark, and the fighter's next attack against that creature gets an advantage reason that uses the mark up.

How the RSR part works, read from RSR 6.0.5 and not yet tried: RSR passes `{ configure: false }` to `rollAttack`, dnd5e runs `dnd5e.preRollD20TestV2` before it looks at that switch, and that hook fires after RSR's own `preRollAttackV2` hook. Our hook sets `dialog.configure = true` for that one attack and RSR waits for the roll. The release chat tests this first, on both RSR workflows, and checks RSR's card looks the same after a dialog as after a quick roll.

With the shared "after the roll" setting on, Reckless Attack also gets a button under a rolled Strength attack that rolls a second d20 and keeps the higher.

Fits: the advantage engine, `marks.js`, the activity-use hook table and the roll helper from 0.9.9.

Files: `advantage.js`, `marks.js`, new `modifiers/reckless-attack.js`.

### 0.9.11 Brutal Strike and Improved Brutal Strike

**Model: Opus 5.5, high.** A picker with damage, forced movement and marks, tied to the Reckless state from 0.9.10. Built in 0.9.11 (How and Why 7w), in `modifiers/brutal-strike.js`. Besides the Reckless tag clicked off, a grey Brutal Strike tag in the dialog gives up the Advantage, so the first attack of the turn can use it too.

The PHB item has the damage activity and the Hamstring Blow effect. Forceful Blow is manual, and the Improved options are trackers that the note says automate nothing.

We add an icon under the damage of a Strength attack made while Reckless whose advantage the barbarian gave up (the Reckless tag clicked off, and no disadvantage). While Reckless is on and Brutal Strike is unused this turn, the attack dialog opens so the tag can be clicked off. The icon opens a picker of one effect, two at level 17:

- Forceful Blow: push 15 ft, through the Push mastery's GM-side move and its undo.
- Hamstring Blow: the PHB "Hamstrung" effect.
- Staggering Blow: mark for disadvantage on the target's next save.
- Sundering Blow: mark for +5 on the next attack against it by another creature.

The extra `@scale.barbarian.brutal-strike` dice go into the hit's own damage roll.

Fits: the Cunning Strike picker, the damage-bonus pattern, Push in `weapon-masteries.js`, `marks.js`.

Files: new `modifiers/brutal-strike.js`, `weapon-masteries.js` (push distance), `marks.js`.

### 0.9.12 Stunning Strike

**Model: Opus 5.5, medium.** One ability on the Cunning Strike save pattern.

The PHB activity spends Focus, rolls the save and applies Stunned on a failure. Both of its effects are set to apply on a failed save only, so a creature that succeeds never gets the halved Speed, and the advantage on the next attack against it isn't automated.

We add a button under a hit with a Monk weapon or Unarmed Strike, once per turn. It spends the Focus Point and either posts the PHB save card or has the GM roll the save (a setting, as for masteries and Cunning Strike). Failure applies Stunned. Success applies the halved Speed and a mark for advantage on the next attack against the target.

Fits: the Cunning Strike picker with GM saves, the once-per-turn helpers, `marks.js`.

Files: new `modifiers/stunning-strike.js`, `marks.js`.

### 0.9.13 Eldritch Smite and Repelling Blast

**Model: Opus 5.5, medium.** Two warlock buttons built from Divine Smite and Push.

- **Eldritch Smite** (2024). The PHB activity spends a pact slot and rolls the damage as its own card. Prone and once per turn are manual. We add a button under a pact weapon hit that spends the pact slot, adds `(1 + slot level)d8` force to the hit's roll and offers Prone on a Huge or smaller target.
- **Repelling Blast** (2024). The PHB item only renames the cantrip. We add a button under a hit with the enchanted cantrip that pushes a Large or smaller target 10 ft, with the Push undo.

Fits: `divine-smite.js` as the model for the slot and dice, Push and `placeEffect()` in `weapon-masteries.js`.

Files: new `modifiers/eldritch-smite.js` and `modifiers/repelling-blast.js`, `weapon-masteries.js`.

### 0.9.14 Strike dice and Potent Spellcasting

**Model: Sonnet 5.5, high.** Four buttons that repeat the Colossus Slayer pattern, plus one automatic bonus.

The PHB gives each strike a separate damage activity. The owner chose to build them anyway, as for Hunter's Mark: the dice land in the hit's own roll (so a Critical Hit doubles them and one click applies the lot) and once per turn is tracked.

- **Divine Strike** (cleric): `@scale.cleric.divine-strike`, necrotic or radiant, once per turn on a weapon hit.
- **Primal Strike** (druid): `@scale.druid.elemental-fury`, one of four types, once per turn.
- **Dreadful Strikes** (Fey Wanderer): `@scale.fey.dreadful-strike` psychic, once per turn for each target.
- **Dread Ambusher** (Gloom Stalker): `@scale.gloom.dreadful-strike` psychic, once per turn, spends the PHB activity's use.
- **Potent Spellcasting** (cleric and druid). The cleric's note tells the player to type the Wisdom modifier in by hand and the druid's says it is not automated. We add the modifier to that class's cantrip damage before the roll, as a part with a tag in the damage dialog.

Fits: the damage-bonus pattern (`rollExtraDamage()`, `usedThisTurn()`), and the damage part code the AC5E flags already use.

Files: new `modifiers/strike-dice.js` and `modifiers/potent-spellcasting.js`, `damage-bonus.js`.

### 0.9.15 Great Weapon Fighting, Thrown Weapon Fighting and Elemental Adept

**Model: Opus 5.5, medium.** Small rules, but they change dice before the roll and one reaches into how damage is applied.

- **Great Weapon Fighting** (2024). "Not automated" in the PHB, and dnd5e has no minimum for damage dice. We add Foundry's `min3` modifier to every damage die of a melee attack made two-handed, including the dice our own buttons add.
- **Thrown Weapon Fighting** (2024). The PHB note says to type +2 in. We add the +2 part when the attack mode is thrown.
- **Elemental Adept** (2024). "Not automated". We add `min2` to the dice of the chosen type on the character's spells and make damage of that type ignore resistance when applied (`dnd5e.preCalculateDamage`). The PHB item stores no type, so the module asks once and saves the answer on that copy of the feat (owner's choice).
- **Healer** (2024), rerolling 1s on healing dice, belongs here if its PHB item turns out to be unhandled. It wasn't in the research list, so the release chat checks first.

Fits: needs a small new helper for dice modifiers before a damage roll (`dnd5e.preRollDamageV2`), shared by all of them and by `rollExtraDamage()`.

Files: new `roll-mods/damage-dice.js`, `damage-bonus.js`.

### 0.9.16 Piercer, Crusher and Slasher

**Model: Opus 5.5, medium.** Three feats on existing patterns, each with a once-per-turn part and a Critical Hit part.

- **Piercer.** "Not automated". Button under piercing damage, once per turn: reroll the lowest die and keep the new result (the Savage Attacker pattern). On a Critical Hit one more damage die is added.
- **Crusher.** The PHB has a tracker only. Button under a bludgeoning hit, once per turn: move the target 5 ft (the Push move and undo). On a Critical Hit a mark gives advantage on attacks against the target until the start of the attacker's next turn.
- **Slasher.** The PHB has the effect that lowers Speed by 10, attached to nothing. Button under a slashing hit, once per turn, that places it. On a Critical Hit a mark gives the target disadvantage on its attacks.

Fits: `savage-attacker.js`, Push and `placeEffect()`, `marks.js`.

Files: new `modifiers/damage-type-feats.js`, `weapon-masteries.js`, `marks.js`.

### 0.9.17 Parry and Combat Inspiration

**Model: Opus 5.5, medium.** Two "when you are hit" reactions on the Shield helpers from 0.9.6.

- **Parry** (monster). The PHB activity rolls the bonus but nothing adds it to AC. Reaction for the GM on a melee hit against the monster: raise its AC against that attack.
- **Combat Inspiration** (Valor bard). Description only. Defense is a reaction for the creature holding the die: roll it and add it to AC against the hit. Offense is a damage button for the holder that adds the die to the hit. Both spend the Bardic Inspiration effect, as `bardic-inspiration.js` does.

Fits: the reaction engine with the 0.9.6 helpers; the Offense half fits the damage-bonus pattern.

Files: new `modifiers/parry.js` and `modifiers/combat-inspiration.js`.

### 0.10.0 Turn prompts

**Model: Opus 5.5, high.** A new shared system, hence the minor version.

dnd5e places area spells as regions, and a region can apply an effect on entering. No region behavior rolls a save or deals damage, and nothing happens at the start or end of a turn in an area. The PHB spells have the right save and damage activities; someone has to remember to use them.

The new system runs on the active GM's client when a combatant's turn starts or ends. It checks a table of known features and whispers a prompt to the GM and to the player who owns the caster (owner's choice). The prompt has a button either of them can press. It runs the right activity against that creature without spending anything. Nothing rolls unasked. A player's press goes through a GM query, since the creature saving is usually the GM's.

First table:

| Feature | When | Prompt |
|---|---|---|
| Spirit Guardians | a creature ends its turn within the caster's emanation | the spell's save and damage |
| Moonbeam, Cloudkill, Wall of Fire | a creature ends its turn inside the spell's region | the spell's save and damage |
| Hunger of Hadar | turn start inside the region, and turn end | the "Start of Turn Damage" and "End of Turn Save" activities |
| Searing Smite | the "Seared" creature's turn start | the "Start of Turn Save" activity |
| Regeneration (monster) | turn start with at least 1 HP | the monster's heal activity |
| Heroic Warrior (Champion 10) | the fighter's turn start without Heroic Inspiration | turns inspiration on, no prompt needed |
| Heat Metal | the caster's turn start while concentrating on it | a Reheat button that runs the "Reheat" activity (added 2026-11-11, owner's choice; the 0.9.8 save button then follows the new damage) |

Entering an area mid-move is left for a later patch. It needs movement tracking and a once-per-turn guard for each creature.

Fits: nothing existing. It borrows the GM note with a button from `weapon-masteries.js` (`noteForGM()`), `rollFromCard()` for running an activity without its cost, and the aura distance code for Spirit Guardians, which places no region.

Files: new `roll-mods/turn-prompts.js`, `card-rolls.js`, `socket.js` users.

### 0.10.3 Dropping to 0 hit points

Planned as 0.10.1; 0.10.1 went to Self emanations on the caster (2026-11-17).

**Built on 2026-11-18** in `roll-mods/damage-prompts.js` (How and Why 7zj). The owner chose a new multi-select `dropPrompts` and a button that rolls the save and sets the hit points, for Undead Fortitude and Relentless Rage. Death Burst posts its save card.

**Model: Opus 5.5, medium.** A second trigger for the prompt system from 0.10.0.

- **Undead Fortitude.** Description only. When damage that isn't radiant and isn't a Critical Hit drops the creature to 0, the GM gets a prompt to roll its Constitution save against DC 5 plus the damage. On a success it is set to 1 HP.
- **Death Burst.** The PHB save activity is complete, only the trigger is manual. Prompt for the GM when the creature drops to 0.
- **Relentless Rage.** Same: the PHB activities are complete. Prompt for the barbarian's player when a raging barbarian drops to 0.

Fits: the 0.10.0 prompt system, triggered from `dnd5e.applyDamage`.

Files: `turn-prompts.js` (or a sibling `damage-prompts.js`).

### 0.11.0 Initiative groups

Added 2026-11-17 at the owner's request, built 2026-11-18 (How and Why 7zi). Battle Master moved to 0.12.0 and area targeting to 0.12.1. On 2026-11-18 the owner made area targeting 1.0.0 and moved Battle Master after it.

The owner runs mobs on one turn. The GM marks combatants with a tag icon on each tracker row and groups them with Create and Add buttons next to Roll All. Built on Foundry's `CombatantGroup` documents, which dnd5e already rolls once for and folds into one tracker row. We add the buttons, averaging, one turn per group (the `combatTurn` hook), keeping tied groups together (`_sortCombatants` wrapped), group mates' effect expiry, and turn prompts that cover the whole group. Owner's choices (2026-11-17): version 0.11.0, the average rounded to the nearest whole number with the highest Dex tiebreaker decimal kept, late joiners after combat starts take the group's value.

Files: new `roll-mods/initiative-groups.js`, `turn-prompts.js`, `damage-bonus.js`.

### 1.0.0 Target creatures in a placed area

Planned as 0.11.1, then 0.12.1. The owner made it the 1.0.0 release ahead of Battle Master (2026-11-18).

**Built on 2026-11-18** in `roll-mods/area-targets.js` (How and Why 7zk). Owner's choices: every creature inside, except hostile ones only when the activity lets the caster choose (`target.affects.choice`) or says enemies, and the caster's side for allies; only tokens the user can see; the cast card's `system.targets` updated too, since dnd5e posts the card before placing the area; its own setting, on. Walled Templates 0.9.6 patches v13 templates only, and Smart Target 4.0.4 only targets a region on an Alt-click, so neither does this on v14.

**Model: Opus 5.5, medium.** Added 2026-11-11 at the owner's request. It can move up the list if the owner wants it sooner.

dnd5e 6 places an area spell's template as a Region (`TemplatePlacement.fromActivity`, flags `dnd5e.activity` and `dnd5e.origin`, attached to the caster's token for an emanation) but targets nobody, so the player clicks each creature before the save or damage card can use them. This came up with Faerie Fire: an outlined creature only helps if players can see and target it.

We add targeting on placement. On `createRegion` with a `dnd5e.activity` flag, the client of the user who placed it targets the tokens inside (`region.tokens`), releasing earlier targets. It skips tokens that user can't see, so hidden creatures don't leak. The owner asked for enemies, meaning tokens hostile to the caster, by disposition as Cutting Words does. Most area spells also hit allies, so the release chat asks whether "every creature" should be a setting choice and whether the caster is skipped. It's a one-time target when the area is placed. Nothing follows a moved or attached area.

Check first: Walled Templates 0.9.6 and Smart Target 4.0.3 are installed. Walled Templates had auto-targeting for measured templates on v13. Confirm whether either works with dnd5e 6 regions on v14 before building.

Fits: a new `area-targets.js`, its own enable setting.

### 1.0.5 Battle Master maneuvers

Planned as 0.11.0; 0.11.0 went to initiative groups (2026-11-17). Planned as 0.12.0 until the owner made area targeting 1.0.0 and moved maneuvers after it (2026-11-18). Planned as 1.1.0 until the owner made every feature below a 1.0.x patch leading up to 1.1.0 (2026-11-20).

**Model: Opus 5.5, high.** A large batch on the Cunning Strike picker.

**Built on 2026-11-20** in `modifiers/maneuvers.js` (How and Why 7zq), not checked in Foundry yet. The PHB has twenty maneuver items, Pushing Attack and Commanding Presence included. Owner's choices: every maneuver that adds the die goes in the picker (the eight on-hit ones plus Lunging, Feinting and Riposte as plain rows); saves post the PHB card and the GM's browser applies a failure, with setting `maneuverAutoSaves` for the GM rolling straight away; Relentless is a box in the picker, ticked and locked when no dice are left; Ambush also shows on Initiative and raises the tracker's value. Commanding Presence joined Ambush and Tactical Assessment as a d20 button. Sweeping Attack checks the attack total against the second creature's AC on the GM's side and posts a damage card for it.

Combat Superiority already tracks the dice. Each maneuver is its own PHB item, and most roll the die as a separate card. Seven of the eighteen checked are complete as items; the rest leave a piece manual (Trip Attack's Prone isn't linked to its save, Evasive Footwork's effect has no AC change, the die for Ambush and Tactical Assessment is never added to the roll).

The owner chose to cover every on-hit maneuver. We add a Maneuver icon under a weapon hit that lists the on-hit maneuvers the fighter knows (Disarming, Distracting, Goading, Maneuvering, Menacing, Pushing, Sweeping, Trip, and the like). Picking one spends a die, adds it to the hit's own damage roll, then posts the maneuver's save card or has the GM roll the save. Marks cover Distracting Strike and Goading Attack. Ambush and Tactical Assessment become d20 buttons like Precision Attack. Relentless (level 15) offers a d8 once per turn in place of a die.

The research covered eighteen maneuvers. Pushing Attack and Commanding Presence were not among them, so the release chat reads those two items first.

Fits: the Cunning Strike picker with GM saves, `precision-attack.js`, `marks.js`, Push.

Files: new `modifiers/maneuvers.js`, `marks.js`.

### The road to 1.1.0 (chosen 2026-11-20)

The owner asked for a longer list on 2026-11-20 and took most of it. Every release is a 1.0.x patch in the order below, and the last one is 1.1.0 (owner, 2026-11-20). Left out: automatic cover, opportunity attacks, ammunition recovery after combat and the searchable status list. Polearm Master and Sentinel react to a creature moving, so they wait with opportunity attacks.

Nothing below is built or checked against the installed PHB items yet. Each release chat reads the item first, as for earlier abilities, drops anything dnd5e or the PHB already does, and confirms the version number with the owner. One release per chat, as before, since each edits `main.js`, `settings.js`, `lang/en.json`, `module.json`, CLAUDE.md and the learning doc.

| Version | Release | What is probably missing | Fits | Model |
|---|---|---|---|---|
| 1.0.4 | Nick extra attack button | Built on 2026-11-20 (How and Why change log, 3 smoke checks). Not checked in Foundry yet | `weapon-masteries.js`, `rollFromCard()` | Built |
| 1.0.5 | Battle Master maneuvers | Built on 2026-11-20 (How and Why 7zq, 22 smoke checks). Not checked in Foundry yet | `modifiers/maneuvers.js`, `marks.js` | Built |
| 1.0.6 | Great Weapon Master, Defensive Duelist, Mage Slayer | Built on 2026-11-20 (How and Why 7zr, 38 smoke checks). Not checked in Foundry yet. The PHB Great Weapon Master item has no once-per-turn limit, so the extra damage is every Heavy hit, and Hew became a button too. Dual Wielder and Tavern Brawler need nothing | `modifiers/great-weapon-master.js`, `modifiers/defensive-duelist.js`, `modifiers/mage-slayer.js` | Built |
| 1.0.7 | Sorcerer Metamagic | Built on 2026-11-20 (How and Why 7zs, 25 smoke checks). Not checked in Foundry yet. Empowered, Transmuted, Seeking, Distant, Heightened, Careful and Extended in one picker per place; Quickened, Twinned and Subtle need nothing beyond the PHB's spend | `modifiers/metamagic.js`, `advantage.js` save tags and `forceSucceed()` | Built |
| 1.0.8 | Flurry of Blows and Open Hand Technique | Built on 2026-11-21 (How and Why 7zt, 20 smoke checks). Not checked in Foundry yet. The PHB data matched the design. The first strike is rolled only when exactly one creature is targeted; otherwise the card's button waits. The PHB Flurry of Blows (on Monk's Focus) only spends a Focus Point, and the Open Hand Technique item has three activities with a manual trigger: Addle places an "Addled" effect with no changes, Push is a Strength save that moves nothing, Topple is a Dexterity save whose Prone needs a click in the effects tray. dnd5e cannot tell a Flurry attack from any other Unarmed Strike. **Owner's design (2026-11-20):** the monk picks Flurry of Blows from Monk's Focus as usual (dnd5e's activity list, opened from Favorites or a Tidy 5e pin). On that use the module posts an Unarmed Strike card with nothing spent and rolls the first strike at the target; the card gets a next-strike button at the bottom, like Eldritch Blast's beams, for the rest (two strikes, three with the Heightened Flurry activity at monk 10). Strikes rolled this way carry a Flurry flag, and only their hits get an Open Hand icon with a picker of Addle, Push and Topple, one per hit. Addle: a copy of the PHB Addled effect on the target until the start of its next turn, with an undo. Push: posts the Push save card; on a failed save the GM's browser asks 5, 10 or 15 ft (owner's choice) and moves the token with `pushToken()`, with the usual undo. Topple: posts the Topple save card and applies Prone on a failed save, as Stunning Strike applies Stunned. Saves: the card is posted, and a setting (off by default, like Stunning Strike's) has the GM's browser roll them. | `modifiers/flurry-of-blows.js`, `modifiers/open-hand.js` | Built |
| 1.0.9 | Evoker Sculpt Spells | Built on 2026-11-21 (How and Why 7zu, 14 smoke checks). Not checked in Foundry yet. The PHB item is description only. A button on an Evocation save spell's cast card picks up to 1 + the cast level creatures, allies ticked first (owner's choice); their saves from the card succeed and half damage becomes none. Careful Spell's code moved into the shared `spared.js`. 2024 only, Wizard tab (owner's choices) | `modifiers/sculpt-spells.js`, `spared.js` | Built |
| 1.0.10 | Radiant Strikes | Checked 2026-11-21 and dropped: the PHB item already has a transfer effect adding 1d8 radiant to melee weapon attack damage (`system.bonuses.mwak.damage`). No code, no version bump | none | Dropped |
| 1.0.11 | Vicious Mockery and more turn prompts | Built on 2026-11-21 (How and Why 7zv, 22 smoke checks). Not checked in Foundry yet. The PHB Mocked effect is empty, so a `marks.js` row gives the mocked creature's next attack Disadvantage and deletes the effect. Turn prompt rows for Cloud of Daggers, Evard's Black Tentacles, Wall of Thorns (its Traversal Save), Stinking Cloud and Insect Plague; none of them rolls on its own. Create Bonfire and Sickening Radiance aren't in the PHB and were dropped (owner's choice). Flaming Sphere prompts creatures ending their turn within 5 ft of the summoned sphere (owner's choice). Call Lightning and Aura of Vitality prompt at the start of the caster's turn while concentrating | `marks.js`, the `ROWS` table in `turn-prompts.js` | Built |
| 1.0.12 | Countercharm and Stroke of Luck | Countercharm: reroll with Advantage on a failed save against Charmed or Frightened, whose cause is hard to read from the card. Stroke of Luck (rogue 20): a failed d20 test becomes a 20. Checked 2026-11-21: both PHB items (`countercharm` `phbbrdCountercha`, `stroke-of-luck` `phbrgeStrokeOfLu`) are a description plus an empty utility activity. **Owner's choices (2026-11-21):** Stroke of Luck's 20 on an attack is a Critical Hit; Countercharm only on saves whose card is known to apply Charmed or Frightened (no button on saves with no readable cause, such as GM-requested ones); both offered to the GM for creatures no player owns when they have the feature; with hidden save results, Countercharm shows on every save from a Charmed or Frightened card, like Cutting Words | Reaction engine and `rerollD20()`, the roll modifier engine | Built on 2026-11-21 (How and Why 7zw, 28 smoke checks). Not checked in Foundry yet. `modifiers/countercharm.js`, `modifiers/stroke-of-luck.js`, `setD20()` in `rolls.js` |
| 1.1.0 | Inspiration on GM-requested rolls | Built on 2026-11-21 (How and Why 7zx, 18 smoke checks). Not checked in Foundry yet. The button needed the right to edit the message, which only its author or a GM has, so a roll the GM made for a player's character (a request card button the GM pressed, a save tray, the sheet, our auto-save settings) showed the player nothing. Rolls the player clicks already worked. The engine now shows modifiers with `viaGM: true` to an owner who can't edit, and the click asks the GM's browser to reroll and spend (owner's choice, 2026-11-21) | `askGM()`, `heroic-inspiration.js`, `engine.js` | Built |

**Waiting for movement tracking:** opportunity attack prompts, Polearm Master and Sentinel (parked by the owner on 2026-11-22, after area saves on entering shipped in 1.2.0). **Not now (owner, 2026-11-20):** automatic cover, opportunity attacks, ammunition recovery and the searchable status list. Movement tracking became 1.2.0 on 2026-11-22 (below).

## The road to 1.2.0 (chosen 2026-11-22)

Planned with the owner on 2026-11-22.

**Scope rule (owner, 2026-11-22):** focus on features used at levels 1 to 10, the levels most tables play. A higher-level feature joins only alongside a low-level one (Staggering and Banishing Smite ride along in the smite picker). Features that exist only past level 10 wait ("Past level 10" under Parked).

**Numbering (owner, 2026-11-22):** every release is a 1.1.x patch and the last is 1.2.0, as for the road to 1.1.0. One release per chat, since each edits `main.js`, `settings.js`, `lang/en.json`, `module.json`, CLAUDE.md and the learning doc. `module.json` keeps its version until the owner releases.

**How the list was checked:** every candidate was read in the PHB 3.0.0 packs (`dnd-players-handbook`, activities, effects and the Foundry Note) and in dnd5e 6's `dnd5e.mjs`. Levels come from the class and subclass ItemGrant advancements. Each release chat reads the items again before building, drops anything already handled, and asks the owner the open design questions.

| Version | Release | What is missing in the PHB data | Owner's choices | Fits | Model |
|---|---|---|---|---|---|
| 1.1.1 | Marks and tags | Each item has an empty tracker effect or nothing, and none applies Advantage or Disadvantage. Vow of Enmity (Vengeance 3): tracker effect "Vow of Enmity", Advantage on the paladin's attacks against it. Feinting Attack (Battle Master 3): tracker effect, Advantage on the next attack against that target this turn; the maneuver picker only adds the die. Assassinate (Assassin 3): Advantage on attacks in round one against a creature that hasn't taken a turn (the combat tracker knows). Grappler (feat 4): Advantage against a creature the attacker grapples (the Grappled effect's origin, which `grapplers()` in `advantage.js` reads). Clairvoyant Combatant (Great Old One 6): tracker effect from its save, Disadvantage on the bonded creature's attacks against the warlock and Advantage on the warlock's attacks against it. Psychic Defenses (Aberrant 6): Advantage on saves to avoid or end Charmed or Frightened (`appliesStatus()` as Countercharm reads it). Multiattack Defense (Hunter 7, Defensive Tactics): tracker effect, Disadvantage on that creature's later attacks against the ranger this turn. Eldritch Strike (Eldritch Knight 10): tracker effect "Struck", Disadvantage on the next save against the fighter's spell before the end of the fighter's next turn | All eight, automatic like the other marks (2026-11-22). Eldritch Strike places the mark on any weapon hit | `marks.js` rows, `advantage.js`, new `conditionRules` ticks with a migration flag | Built 2026-11-22 (How and Why 7zzd, 701 smoke checks), not checked in Foundry yet. Owner's choices: Eldritch Strike automatic when hit and miss show, a button when hidden; Feinting through the PHB activity, then its die free on the hit; Vow of Enmity, Feinting and Multiattack Defense placed by the module on use; Multiattack Defense also automatic on every hit, with the Defensive Tactics option asked like Hunter's Prey |
| 1.1.2 | Damage parts | The PHB notes say to type the number into Situational Bonus. Two-Weapon Fighting (fighting style, level 1 to 2): the ability modifier on the damage of an off-hand Light weapon attack (`offhand` attack mode). Crossbow Expert (feat 4): the same for its dual wielding. Assassinate's Surprising Strikes (Assassin 3): Rogue level as extra damage when Sneak Attack hits in round one. Empowered Evocation (Evoker 10): Intelligence modifier on one damage roll of a Wizard Evocation spell | All four (2026-11-22) | Damage parts with a tag, like Potent Spellcasting (`onPreDamage()` in `advantage.js`); Surprising Strikes joins the Sneak Attack button | Sonnet 5.5, high: four parts on a pattern that already exists |
| 1.1.3 | Paladin auras at level 7. **Built 2026-11-22** (How and Why 7zzf, 765 of 765 smoke checks), not checked in Foundry yet; Aura of Elemental Shielding (Heroes of Faerûn) added | Each item has the right effect but nothing places it on allies in the aura. Aura of Devotion (Devotion 7): Charmed immunity, effect "Devoted". Aura of Warding (Ancients 7): Necrotic, Psychic and Radiant resistance. Aura of Alacrity (Glory 7): +10 ft Speed for an ally that enters the aura or starts its turn there | All three (2026-11-22). Alacrity's +10 ft lasts until the end of the ally's next turn, even after it leaves the aura. Devotion handles new Charmed effects the way Aura of Courage handles Frightened | `aura-marker.js` (new `auraKind` values on the same queue); Alacrity is a timed effect with `untilYourNextTurn()`, placed on entering or at turn start | Opus 5.5, medium: Devotion and Warding are markers like Courage, Alacrity needs a turn-start and entering trigger |
| 1.1.4 | Sheet upkeep. **Built 2026-11-22** (How and Why 7zzg, 825 of 825 smoke checks), not checked in Foundry yet | Lay on Hands (Paladin 1): Remove Poison spends 5 points but leaves Poisoned on. Vitality of the Tree (World Tree 3): Life-Giving Force's temporary hit points stay after Rage ends. Mindless Rage (Berserker 6): its Charmed and Frightened immunity effect isn't turned on with Rage, and Charmed or Frightened doesn't end. Arcane Recovery (Wizard 1) and Natural Recovery (Land 6): the activity spends its use, and the player restores the slots by hand | All four (2026-11-22) | Activity hooks (`dnd5e.postUseActivity`), effect hooks on the Rage effect, a `pickOption()`-style slot picker (combined level up to half the class level rounded up, no slot of level 6 or higher) | Sonnet 5.5, high: small pieces, the slot picker has a few rules to get right |
| 1.1.5 | Smite and strike spells. **Built 2026-11-22** (How and Why 7zzh, 894 of 894 smoke checks), not checked in Foundry yet; Elemental Smite (Heroes of Faerûn) added. Owner's choices: the ranger spells on their own icon, prompt rows for Blinding, Wrathful and Ensnaring, Banishing's 50 HP read when the save lands with a GM note to change it, a success on a repeat save ends the spell (setting, on) | Each spell rolls its damage as a separate card. Searing, Thunderous, Wrathful Smite (spell level 1), Shining (2), Blinding (3), Staggering (4) and Banishing (5) Smite, Ensnaring Strike and Hail of Thorns (ranger, level 1) | **One Smite icon** (2026-11-22): the Divine Smite icon becomes a picker of Divine Smite and every smite spell the character can cast; the spell's dice go into the hit's own roll and its slot is spent. **Wrathful Smite joins** so every smite works the same way, though its PHB item already works on its own (the owner's exception to the dropped list). **Saves:** the PHB save card is posted, and a new setting (off) has the GM's browser roll the saves and apply the result, as for maneuvers and Stunning Strike. Turn prompt rows for the lasting parts: Blinding and Wrathful end-of-turn saves, Ensnaring's start-of-turn damage (Searing already has one) | `divine-smite.js`, `rollExtraDamage()`, `pushToken()` for Thunderous, the save-card pattern from `maneuvers.js` and `save-links.js` | Opus 5.5, high: nine spells, a reworked existing button, saves with effects |
| 1.2.0 | Movement tracking | Nobody is told when a creature leaves or enters a reach, or walks into an area. Opportunity attack prompts, Polearm Master's Reactive Strike (feat 4, entering reach), Sentinel (feat 4: Guardian after a hit on someone else, Halt's Speed 0 through its PHB "Halted" effect), saves for area spells entered mid-move | **Yes, as 1.2.0** (2026-11-22). Design: Foundry v14 records each token's moves while in combat and clears the record when the turn changes (`movementHistory`, `combat.mjs` clears it). The module never adds distance up itself; it reads each move's path from the `moveToken` hook and checks whether it crossed out of (or into) a reach or area. A move undone with Ctrl+Z arrives with method `"undo"` (`revertRecordedMovement()`), and the prompt it raised is taken back and marked. A creature dragged back by hand has really moved, so its prompt stays. Prompts are whispered notes with a button, like turn prompts. Nothing rolls on its own and no dialog opens. Distance spent stays with Foundry's and dnd5e's ruler. **Built 2026-11-22 as area saves on entering only** (How and Why 7zzi): the owner set opportunity attacks, Polearm Master and Sentinel aside for now. Web, Sleet Storm and Storm of Radiance got rows; Grease waits (no concentration) | New shared `roll-mods/movement.js`, the turn prompt notes (`turn-prompts.js` helpers), `distance.js`, the reaction engine for Sentinel's Guardian | Opus 5.5, high: a new shared system; the release chat decides with the owner whether it needs more than one chat |

## The road to 1.3.0 (chosen 2026-11-23)

Planned with the owner on 2026-11-23, after 1.2.0 was released.

**Picked (owner, 2026-11-23):** a speed pass, the cheap rows and the new code from `docs/other-books-audit.md`, and the parked PHB items (Lucky, Mirror Image, Armor of Agathys, Fire Shield). Movement reactions (opportunity attacks, Reactive Strike, Sentinel) stay parked. The levels 1 to 10 rule stands.

**Numbering (owner, 2026-11-23):** every release a 1.2.x patch, the last one 1.3.0. `module.json` stays at 1.2.0 until the owner releases. One release per chat.

**Before building:** grep on 2026-11-23 found none of the audit's picks in `scripts/`. Each release chat reads the items in their packs again (LevelDB, see CLAUDE.md "Other official books count too"), drops anything already handled, and asks the owner the open questions listed in its row.

| Version | Release | Contents | Open questions for the release chat | Fits | Model |
|---|---|---|---|---|---|
| 1.2.1 | Speed pass | The owner runs `tools/lag-probe.js` in the F12 console during a session that lags and pastes `lagReport()`. The chat fixes the slowest hooks it names and commits the probe. **Done 2026-11-24** (How and Why 7zzn): the probe ran in the owner's world from this session. The module costs under 1 ms a card and no hook was slow. The lag measured is core's chat drawing. Fixed the probe's two bugs and named `guard()` handlers; the owner then deleted the probe | Which scenes or actions lag; is the probe worth keeping in `tools/` | Whatever the report names | Opus 5.5, high: unknown cause across many files |
| 1.2.2 | Prompt rows | Turn prompt rows for Festering Blast, Grave Ground, Cacophonic Shield, Doomtide, Spellfire Storm, Elemental Suffusion, Inflict Doubt, Uncertain Footing and Tasha's Caustic Brew (start of the target's turn, on the effect). Cacophonic Shield, Doomtide and Spellfire Storm also get 1.2.0's `enters`. Dropping to 0: Strength of the Grave (Shadow Sorcery 3, Undead Fortitude's shape with Charisma, a use and a heal) and Unholy Resuscitation (Undead Patron 10, Death Burst's shape) | One row needs a new `find`; which one | `ROWS` in `turn-prompts.js`, `dropFeatures()` in `damage-prompts.js` | Sonnet 5.5, high |
| 1.2.3 (built 2026-11-24, How and Why 7zzp) | Dice and damage rows | Strike dice: Polar Strikes (Winter Walker 3), Pull of Death (Grave 3, spells too), Arcane Jolt (Battle Smith 9), Lightning Launcher (Armorer 3), Giant's Might (Rune Knight 3), Genie's Wrath (Genie 1, type by patron through an option flag). Damage parts with a tag: Alchemical Savant, Guided Precision, Arcane Firearm, Arcane Overload. Ignore Resistance: Biting Cold, Arcane Necrosis, Overwhelming Necrosis, Searing Spellfire, Death Touch. Spirit Shroud (spell 3) on the Hunter's Mark pattern | Genie's Wrath type: from the patron item or asked like Hunter's Prey | `strike-dice.js` `DEFINITIONS`, `damage-dice.js`, `mark-and-hex.js` | Sonnet 5.5, high |
| 1.2.4 | Tags and hit riders | Strike Fear (Scion of the Three 9), Wails from the Grave (Phantom 3), Street Justice (allies against the holder's grappled creature), Last Stand (Advantage while Bloodied), Unfailing Inspiration (Eloquence 6, the die stays on a failed roll), Flustering Strike (Fairy Trickster, Stunning Strike's save-card shape) | Flustering Strike: button or automatic on the hit | `FEATURE_RULES` in `advantage.js`, Cunning Strike and Sneak Attack, `bardic-inspiration.js`, `stunning-strike.js` | Sonnet 5.5, medium |
| 1.2.5 (built 2026-11-26, How and Why 7zzr) | Bonus reactions | Flash of Genius (Artificer 7, Int modifier), Arcane Omens (origin feat, 1d4), Spell Resistant (feat, a die on a save against a spell), Sustained Symbiosis and Fueled Spellfire (a Hit Die spent and added; one shared Hit Dice helper), Gathered Whispers (AC like Defensive Duelist), Runic Shield (Rune Knight 7, the attacker rerolls), Divination Adept (behind `lateAdvantage`), Sentinel at Death's Door (Grave 6, halves a hit's damage). **Built 2026-11-26** (1186 of 1186 smoke checks, not checked in Foundry yet). Owner's answers: spell cards or items with the Magical property count; Sentinel halves the crit dice too; the DMG and Forge species and monster tags, the magic items and Survivor's Steel Yourself joined. Added 2026-11-26 (owner): save tags Brave (Frightened), Fey Ancestry (Charmed) and Dwarven Resilience (Poisoned), Advantage on saves to avoid or end the condition in the Psychic Defenses shape (`psychicReasons()`), and the Monster Manual's Magic Resistance (Advantage on saves against spells). All four PHB and MM items are text only | Arcane Omens, Spell Resistant and Magic Resistance: every failed save or only saves from a spell card (one answer covers all three) | `reactions.js`, Countercharm and Cutting Words helpers, `rerollD20()`, `changeTargetAC()`, `rollModeIntoD20()` | Opus 5.5, medium: many features on shared helpers |
| 1.2.6 (built 2026-11-27, How and Why 7zzs) | Arcane Shot and moving riders | Arcane Shot (Arcane Archer 3, eight options, picker of known options like maneuvers). Gathered Swarm (Swarmkeeper 3) and Lightning Lure (cantrip), which need a move in a free direction and a pull toward the caster beside `pushToken()`. Added 2026-11-26 (owner), on the same moves: Thunderwave (10 ft push on a failed save), Thorn Whip (10 ft pull on a hit), Shield Master's Shield Bash (5 ft push or Prone, the PHB save activity places an empty "Shield Bashed" effect), Telekinetic's shove (5 ft toward or away), Gust of Wind (15 ft) and Grasp of Hadar (10 ft pull). None of the PHB items moves the token. **Built 2026-11-27** (1235 of 1235 smoke checks, not checked in Foundry yet). Owner's answers: Curving Shot, Cold Caster and Thunder Pulse joined; Cold Caster and Thunder Pulse are buttons with a setting to apply without the click; the player picks the way on use (swarm direction, toward or away, push or Prone). Grasp of Hadar is in no installed book and was dropped. Ever-Ready Shot needed nothing. Gust of Wind's end-of-turn save became a turn prompt row | Cold Caster and Thunder Pulse style effects: automatic on the hit or a button; Gathered Swarm's direction: GM picks or away only | `maneuvers.js` picker, `pushToken()` | Opus 5.5, high: a picker, saves, effects and a new move |
| 1.3.0 (built 2026-11-27, How and Why 7zzt) | Parked PHB items | Lucky (a dialog tag, a grey GM offer tag on attacks against the holder, the `lateAdvantage` button), Mirror Image (the d6 per duplicate under an attack on the caster, Shield's target-side button), Armor of Agathys and Fire Shield (a reminder button for the target's owner on a melee hit). Death Armor (Heroes of Faerûn) joined as a third retaliation row. Owner (2026-11-27): Agathys gets a marker placed on cast, removed when its temporary hit points run out, and Agathys and Fire Shield each get a setting to roll without the click | Armor of Agathys has no effect to detect: read the temporary hit points, or a mark placed on cast | Advantage engine, `reactions.js` target side | Opus 5.5, medium |

**Left out of this road:** Path to the Grave and Bloodthirst (audit "Later"), Instinctive Charm (low priority), Song of Defense (no damage reduction pattern), Reassert Honor (needs damage tracking per ally), the movement group, the moved-region watcher for Moonbeam and Cloudkill (test pass 1.2.0), Grease, and the "not now" list (cover, ammunition recovery, status list).

## The road to 1.4.0 (chosen 2026-11-27)

Planned with the owner on 2026-11-27, after 1.3.0 was released.

**Numbering:** every release a 1.3.x patch, the last one 1.4.0. `module.json` stays at 1.3.0 until the owner releases. One release per chat. The levels 1 to 10 rule stands.

**Before building:** a grep on 2026-11-27 found none of these features in `scripts/` (the only hit, Knock Out, is Cunning Strike's). Each release chat reads the items in their packs again, drops anything already handled, and asks the owner the open questions in its row.

| Version | Release | Contents | Open questions for the release chat | Fits | Model |
|---|---|---|---|---|---|
| 1.3.1 | Evasion | Evasion (Rogue 7, Monk 7): on a Dex save for half, a success takes none and a failure half. Shield Master's Interpose Shield (feat 4): no damage on a successful Dex save for half while holding a shield | Interpose Shield: automatic or a reaction button, since it spends the Reaction | `spared.js`'s `dnd5e.preCalculateDamage` hook, `holdsShield()` | Sonnet 5.5, high |
| 1.3.2 (built 2026-11-27, How and Why 7zzv) | At 0 hit points and Bloodied | Relentless Endurance (Orc), Death Ward (spell 4), Gift of the Protectors (invocation 9), Dark One's Blessing (Fiend 3, temporary hit points when the warlock drops an enemy), the 2024 knock-out button on a melee drop (1 HP and Unconscious), a prompt to move Hunter's Mark or Hex when its target drops. Owner (2026-11-27): Bloodthirst (Scion of the Three 3) joins with a prompt when an enemy within 30 ft becomes Bloodied, and Path to the Grave is checked in the same chat | Answered 2026-11-27: Death Ward automatic, Gift prompts for any ally (names aren't recorded), the knock-out prompt goes to the attacker's player and the GM, the Mark card is the spell's own activity, Bloodthirst prompts on becoming Bloodied. Built 1397 of 1397 smoke checks, not checked in Foundry yet. Path to the Grave was checked and left out: its effect has no attack Disadvantage and End Curse Early is a `marks.js` row plus a damage button | `damage-prompts.js` (`dropFeatures()`, the `dnd5e.applyDamage` watch), a Bloodied watch beside it, `isBloodied()` | Opus 5.5, medium: many rows and two new triggers |
| 1.3.3 | Repeat saves | Hold Person and Hold Monster (checked), Blindness/Deafness, Slow and Tasha's Hideous Laughter (not checked yet), Heroism's temporary hit points at each turn start | Which of the unchecked spells really need a row | `turn-prompts.js` rows with `endsOnSave` | Sonnet 5.5, high |
| 1.3.4 (built 2026-11-27, How and Why 7zzx; Elemental Affinity only a fallback tag, its items already add Charisma) | Strike dice | Divine Fury (Zealot 3, first hit while raging), Hand of Harm (Mercy 3, spends Focus), Radiant Soul (Celestial 6, Cha on a fire or radiant spell), Elemental Affinity (Draconic 6, Cha on spells of the chosen type), Celestial Revelation (Aasimar 3, proficiency bonus while transformed), Psionic Strike (Psi Warrior 3, spends a die) | Elemental Affinity's type: asked like Hunter's Prey or read from the item | `strike-dice.js` `DEFINITIONS`, `registerFeatureOption()` | Sonnet 5.5, high |
| 1.3.5 (built 2026-11-27, How and Why 7zzy; 1549 of 1549 smoke checks, not checked in Foundry yet; owner: Repulsion Shield a button plus a setting, Lucky Foot spends its use, Guided Strike only for creatures not hostile to the cleric) | d20 add-ons and marks | Guided Strike (War 3, +10 on a missed attack, also an ally's within 30 ft), Dark One's Own Luck (Fiend 6, +1d10 on a check or save), Psi-Bolstered Knack (Soulknife 3, a die on a failed check), Tides of Chaos (Wild Magic 3, an Advantage tag before the roll), Lucky Foot (Arcana Unleashed, reroll a 1 on a save or check), Compelled Duel (Disadvantage on attacks against anyone but the caster), Repulsion Shield (Forge, 15 ft push after a melee hit from within 5 ft). Owner (2026-11-27): Restore Balance (Clockwork 3) joins as both a grey GM offer tag before the roll and a button after it behind `lateAdvantage` | Repulsion Shield: a button or a setting to push without the click, like Agathys | Tactical Mind's pattern, the reaction engine, `marks.js` like Goading Attack, `retaliation.js` with `pushToken()`, the offer tags in `declared-reactions.js` | Opus 5.5, medium: many features on shared helpers |
| 1.3.6 (built 2026-11-28, How and Why 7zzz; 1607 of 1607 smoke checks, not checked in Foundry yet; owner: Spike Growth and Booming Blade roll once after the move, Guardian of Faith a Dismiss button at 60; Charge, Pounce and the beasts' charge riders left out, their items do the work) | Movement | Spike Growth (2d4 per 5 ft moved inside), Booming Blade (Tasha's), Charger and the Monster Manual's Charge, Pounce and Trampling Charge (a straight move before the hit), Guardian of Faith (entering or starting within 10 ft, a 60 damage pool). Owner (2026-11-27): opportunity attacks, Reactive Strike and Sentinel stay parked | Spike Growth: a prompt per move or damage rolled on its own | `movement.js` path squares, `enters` rows | Opus 5.5, high: new uses of the move watcher |
| 1.4.0 (built 2026-11-28, How and Why 8a; 1663 of 1663 smoke checks, not checked in Foundry yet) | Bigger pieces | Wild Magic Surge (roll the PHB table after a Sorcerer slot spell), Arcane Ward (Abjurer 3, a hit point pool that absorbs damage), an Initiative Swap button for Alert. Joined (owner, 2026-11-28): Projected Ward (Abjurer 6), Tides of Chaos's forced roll and Tasha's Wild Surge on Rage. Controlled Chaos is level 14 and left out | Answered 2026-11-28: the 2024 rule rolls the table on a d20 of 20 (this row said 1); the d20 is a card button with a setting to roll without the click; the ward shows as a token icon plus a whispered line, and is made and restored on Abjuration slot casts; the swap is open until round 1 starts | New code; the swap fits `initiative-groups.js`'s tracker buttons | Opus 5.5, high |

**Left out of this road:** movement reactions (opportunity attacks, Reactive Strike, Sentinel), Grease, the moved-region watcher for Moonbeam and Cloudkill, CPR's cover check (cover is "not now") and its crit and fumble table (no official book).

### Ideas the road was built from (2026-11-26)

Taken by the owner as listed on 2026-11-26. Found by going through the 747 modern automations in Chris's Premades' changelog (its v14 build 2.0.2 ships only about 90), dropping what is built, dropped, parked or done by dnd5e, then reading the PHB 3.0.0 and Monster Manual items. Every item below is text only, an empty effect or a manual activity in its pack. Each release chat reads the items again before building. Suggested first: Evasion, the 0 hit point rows and the repeat saves, since they come up at most tables and add rows to existing code.

| Group | Features | What the pack has | Fits |
|---|---|---|---|
| Evasion | Evasion (Rogue 7, Monk 7), Shield Master's Interpose Shield (feat 4) | Evasion has no activity or effect | `spared.js`'s `dnd5e.preCalculateDamage` hook: on a Dex save for half, a success takes none and a failure half |
| At 0 hit points | Relentless Endurance (Orc), Death Ward (spell 4), Gift of the Protectors (invocation 9); Dark One's Blessing (Fiend 3: temporary hit points when the warlock drops an enemy); the 2024 knock-out rule (a "knock out instead" button on a melee drop: 1 HP and Unconscious); a prompt to move Hunter's Mark or Hex when its target drops | Relentless Endurance and Dark One's Blessing: a heal activity with a manual trigger. Death Ward: an empty "Protection from Death" effect | `damage-prompts.js` (`dropFeatures()`, the `dnd5e.applyDamage` watch) |
| Strike dice | Divine Fury (Zealot 3, first hit while raging), Hand of Harm (Mercy 3, spends Focus), Radiant Soul (Celestial 6, Cha on a fire or radiant spell), Elemental Affinity (Draconic 6, Cha on spells of the chosen type), Celestial Revelation (Aasimar 3, proficiency bonus while transformed), Psionic Strike (Psi Warrior 3, spends a die) | Separate damage activities, or nothing (Elemental Affinity) | `strike-dice.js` `DEFINITIONS`; Elemental Affinity's type through `registerFeatureOption()` |
| d20 add-ons | Guided Strike (War 3: +10 on a missed attack, also an ally's within 30 ft), Dark One's Own Luck (Fiend 6: +1d10 on a check or save), Psi-Bolstered Knack (Soulknife 3: die on a failed check), Tides of Chaos (Wild Magic sorcerer 3: Advantage tag before the roll) | Utility activities that only spend | Tactical Mind's pattern, the reaction engine for Guided Strike on an ally |
| Repeat saves | Hold Person and Hold Monster (end-of-turn save, checked), probably Blindness/Deafness, Slow and Tasha's Hideous Laughter (not checked); Heroism's temporary hit points at each turn start | One save activity, nothing rolls the repeat | `turn-prompts.js` rows with `endsOnSave` |
| Movement | Spike Growth (2d4 per 5 ft moved inside), Booming Blade (Tasha's), Charger and the Monster Manual's Charge, Pounce and Trampling Charge (a straight move before the hit), Guardian of Faith (entering or starting within 10 ft, 60 damage pool) | Damage or save activities, or a utility that spends | `movement.js` path squares, `enters` rows |
| Marks | Compelled Duel (Disadvantage on attacks against anyone but the caster) | Empty "Compelled" effect | `marks.js`, like Goading Attack |
| Bigger pieces | Wild Magic Surge (roll the PHB table after a Sorcerer slot spell), Arcane Ward (Abjurer 3, a hit point pool that absorbs damage), an Initiative Swap button for Alert | Nothing, or utility activities | New code; the swap fits `initiative-groups.js`'s tracker buttons |

**Left as they are (2026-11-22):** N14 (Relentless unlimited outside a started combat) and N17 (damage applied before a spared creature's save) from `docs/test-pass-1.1.0.md`, for the reasons written there. The owner can still ask for either.

## Parked: fits, not scheduled

| Candidate | What is missing | Fits |
|---|---|---|
| Silvery Barbs | Not in any pack | Reaction engine, a keep-the-lower `rerollD20()` |
| Eldritch Hex | Description only | Advantage engine, low value |
| Gear checks for fighting styles and armor | The PHB effects for Defense (wearing armor), Dueling (one weapon), Fast Movement and Roving (no heavy armor) are switched off by hand | Later, as an optional setting (owner, 2026-11-22): making players equip and unequip weapons in combat is too much work for most tables |
| Past level 10 | Persistent Rage (15), Perfect Focus (15), Superior Inspiration (18), Boon of Fate (19): refills when Initiative is rolled. Survivor (18): death saves of 18 and 19 count as 20. Supreme Healing (17): maximum healing dice. Corona of Light (17), Spell Resistance (14), Smite of Protection (15) | Checked 2026-11-22. Waiting for the level 1 to 10 focus to end (owner, 2026-11-22) |
| Automatic cover | Half and three-quarters cover from walls and tokens are applied by hand | dnd5e 6 has cover statuses. Reading wall and token lines is the hard part, and other modules may already do it. Not now (owner, 2026-11-20) |
| Ammunition recovery after combat | Half the spent ammunition comes back by hand | Combat end hook, item quantity. Not now (owner, 2026-11-20) |
| Searchable status list | A condition is found by scanning the token HUD's grid of icons | See Ideas below. Not now (owner, 2026-11-20) |
| 2014 variants | Per ability, as CLAUDE.md already says | |

## Ideas, not decided

The owner's ideas from 2026-11-11. They're on the roadmap but have no release yet.

- **Status conditions in the right-click menu.** Was scheduled for 1.1, then left out by the owner (2026-11-20). Rework the token's right-click status list so a condition can be found by searching instead of scanning the grid of icons. Check first what Foundry v14 and dnd5e 6 draw there, and whether another installed module already adds a search.
- **Removing areas that are no longer needed.** Built: concentration areas in 0.10.2, instant areas in 1.0.0 (How and Why 7zm). Delete a spell's placed region when its concentration ends, and give an easy way to clear an area like Fireball's once it has been rolled. dnd5e 6.0.x places the region with `flags.dnd5e.activity`, `item` and `origin` but no `dependentOn`, so ending concentration leaves it on the map. Its own concentration cleanup (`getDependents()`) only covers documents linked that way.

## Decisions the owner made (2026-11-10)

| Question | Decision |
|---|---|
| Strike dice the PHB rolls as a separate card (Divine Strike, Primal Strike, Dreadful Strikes, Dread Ambusher, Eldritch Smite) | Build them, into the hit's own roll |
| Interception, Deflect Attacks, Parry maneuver, Uncanny Dodge | Leave dropped |
| Reckless Attack | Before the roll, never by default after. Ask on the first Strength attack of the turn by opening the attack dialog with a tag, RSR quick rolls included |
| Shield when hit or miss is hidden from players | Show the button on every attack against the caster, spend the slot either way |
| Protection, Warding Flare, Shadowy Dodge | Declared before the roll by using the feature. Plus a quiet grey tag for the GM, plus a button after the roll |
| Buttons after the roll for advantage and disadvantage | One setting for all of them, including Reckless Attack, off by default. The first d20 stands when advantage and disadvantage cancel |
| Turn prompts | Whisper the GM and the caster's player, with a button. Nothing rolls unasked |
| Version numbers | Patches count past 0.9.11. Turn prompts are 0.10.0 and maneuvers 0.11.0 |
| Elemental Adept's damage type | Ask once and save it on the feat |
| Sunlight Sensitivity | Dropped |
| The earlier "Shield and Protection (0.9.2)" card | Never started. Replaced by 0.9.6 and 0.9.9 |
| Maneuvers | Every on-hit maneuver in one release |
| Order | No preference by class, so the order above stands |
