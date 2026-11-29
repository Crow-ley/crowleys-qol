# Test pass 1.4.0: Foundry run of 1.3.1 to 1.4.0

Run on 2026-11-28 by Claude in the app's browser, in the owner's `dfv` world.

**Status:** every feature from 1.3.1 to 1.4.0 ran in Foundry except where "Not run" says otherwise. Four bugs were found and fixed (F1 Gift of the Protectors, F2 Charger, F3 Guardian of Faith, F5 Projected Ward), each rechecked in Foundry, with a smoke check each (1668 of 1668). F4, a clash with DDB Importer's own Arcane Ward, is fixed too: the Haversack's ward now takes priority (owner's choice). `module.json` stays 1.3.0.

## Setup

- Foundry v14 build 371, dnd5e 6.1.1, RSR 6.0.7 (activity, ability, skill and tool quick rolls on), PHB 3.0.0 items. Repo at commit a3ed3e7 (1.4.0 built, `module.json` 1.3.0).
- The repo's `module.json`, `LICENSE`, `README.md`, `scripts`, `styles` and `lang` were copied over the installed module. `game.modules.get("crowleys-qol").version` still reads 1.2.0, the manifest the server read when it started; the scripts are served fresh, and the new GM queries (`initiativeSwap`, `projectedWardSpend`, `charger`) are registered.
- I joined as Player4 (a GM user). Foundry's world `reload` socket reloaded the owner's Gamemaster window, which stayed the active GM and viewed QOL Test. It answered a forged `initiativeSwap` with `false`, so it runs the new code.
- Attack Roll Visibility "none", Challenge Visibility "player", rules "modern".
- Both tables resolve: the PHB "Wild Magic Surge" (1d100, 25 rows) and Tasha's "Wild Magic Eruption" (1d8, 8 rows).

## Checklist

Each row ends up pass, fail (with a finding), known limit or not run.

### 1.3.1 Evasion

- E1. Rogue 7 with Evasion passes a Dex save from a Fireball card: dnd5e's tray applies 0. Fails: half.
- E2. Avoidance (Monster Manual) on a Wisdom save with half damage.
- E3. Interpose Shield: Shield Master holding a shield passes a Dex save from a half-damage card: button, then the tray applies 0; undo brings half back. Evasion holder gets no button.
- E4. RSR's apply buttons skip all three (known limit).

### 1.3.2 The 0 HP rows and Bloodthirst

- Z1. Relentless Endurance: an Orc dropped to 0 gets the prompt; press sets 1 HP and spends the use. Killed outright: no prompt.
- Z2. Death Ward: damage to 0 leaves 1 HP and deletes the effect, through the tray and a player's apply.
- Z3. Gift of the Protectors: an ally of the warlock drops, prompt to the warlock's player; press sets 1 HP and spends.
- Z4. Dark One's Blessing: the warlock drops a hostile creature: prompt, press gives temp HP.
- Z5. Knock-out: a melee drop gives the attacker's player a prompt; press leaves 1 HP and Unconscious, the HUD toggle removes it, healing wakes it.
- Z6. Hunter's Mark move: the marked creature drops, prompt, the Move Mark card posts, and a player can apply its effect from the GM's card.
- Z7. Bloodthirst: an enemy becomes Bloodied within 30 ft of the rogue: one prompt.
- Z8. RSR's apply button on two creatures at once, one dropping to 0 with a drop feature (commit a3ed3e7).

### 1.3.3 Repeat saves

- R1. Hold Person: prompt at the creature's turn end, a success removes Paralyzed.
- R2. Slow on three creatures: one prompt, one card listing all three.
- R3. Ray of Enfeeblement: a creature that saved gets no prompt, one that failed does.
- R4. Heroism: temp HP at the start of the target's turn, also on the caster.
- R5. Phantasmal Killer card on a success.
- R6. Hold Monster, Blindness/Deafness, Hideous Laughter, Confusion, Crown of Madness resolve (console).

### 1.3.4 Strike dice

- S1. Divine Fury (Zealot 7, raging): `1d6 + 3`, type pick, once per turn.
- S2. Hand of Harm on an Unarmed Strike: Focus Point spent, die plus Wis necrotic.
- S3. Psionic Strike at 25 ft and 40 ft, Energy Die spent; a Soulknife gets none.
- S4. Celestial Revelation marker and button; deleting the marker hides it.
- S5. Radiant Soul tag on Sacred Flame or Fire Bolt, once per turn.
- S6. Elemental Affinity: the PHB sub-item adds Charisma itself, no tag; the fallback tag without it.

### 1.3.5 d20 add-ons and marks

- D1. Dark One's Own Luck on a failed save: 1d10, use spent.
- D2. Psi-Bolstered Knack on a failed Stealth check, spent only on a success; a Psi Warrior gets none.
- D3. Lucky Foot on a natural 1: reroll, 0 uses.
- D4. Tides of Chaos tag: Advantage, use spent.
- D5. Restore Balance grey tag on a GM roll with Advantage: Normal and a use spent; the late button.
- D6. Guided Strike: +10 on an ally's miss, Channel Divinity spent.
- D7. Repulsion Shield: attacker pushed 15 ft, charge spent, undo; automatic setting.
- D8. Compelled Duel: Disadvantage on the target's attack against others, none against the caster.

### 1.3.6 Movement

- M1. Spike Growth: one note per move count, undo lowers it, the mover's player presses it.
- M2. Booming Blade: a walk gives one note, the press rolls and ends the effect; a push gives none.
- M3. Charger: 10 ft straight then a hit: 1d8 or push with undo; a bent path shows nothing.
- M4. Guardian of Faith: entering and turn start save prompts; 60 damage gives the Dismiss note (tray and RSR).
- M5. Trampling Charge: one prompt naming both creatures run through.

### 1.4.0

- W1. Wild Magic Surge button after a slot spell, none on a second the same turn, automatic setting.
- W2. Tides of Chaos spent, then a slot spell: the table rolls and Tides comes back.
- W3. Wild Surge on Rage: the Eruption table once, public.
- A1. Arcane Ward made on an Abjuration cast, icon, damage taken by the ward, restored by a later cast.
- A2. Projected Ward on another creature's damage, through dnd5e's tray and RSR's button, and from a player.
- I1. Initiative Swap before combat starts and in round 1, gone afterwards; a player's swap.

## Method

Test actors are named QOL18, built from the book packs with the class item's `levels` set by hand and no advancement run: Rogue (Rogue 7 Soulknife, Evasion, Bloodthirst, Alert, Rapier), Knight (Fighter 7 Psi Warrior, Shield Master, Charger, Forge's Repulsion Shield equipped, Longsword, Chain Mail), Warlock (Warlock 5 Fiend, Dark One's Blessing and Own Luck, Gift of the Protectors, Radiant Soul, Sacred Flame, Fire Bolt, Hex, Dagger), Cleric (Cleric 7 War Domain, Guided Strike, Channel Divinity, Celestial Revelation, Relentless Endurance, Death Ward, Guardian of Faith, Compelled Duel, Spike Growth, Hunter's Mark, Heroism, Mace), Sorcerer (Sorcerer 6 Wild Magic, Wild Magic Surge, Tides of Chaos, Magic Missile, Fire Bolt, Shield), Clock (Sorcerer 6 Clockwork, Restore Balance, the Draconic Elemental Affinity item alone, Fire Bolt, Fireball), Wizard (Wizard 6 Abjurer, Arcane Ward, Projected Ward, Shield, Mage Armor, Magic Missile, Fireball), Caster (Wizard 9 with the ten repeat-save spells, Fireball, Booming Blade, Dagger), Barbarian (Barbarian 7 Zealot, Rage, Divine Fury, Tasha's Wild Surge, Relentless Endurance, Greataxe), Monk (Monk 6 Mercy, Hand of Harm, Monk's Focus, Lucky Foot), five goblins copied from the world's QOL Goblin Warrior (one with the Monster Manual's Avoidance). Every character is owned by Player5. Spells got `prepared` and `sourceClass` by hand, and hit points 60 (goblins 40). Save bonuses were set to +30 or -30 to force a pass or a failure.

Rolls and casts were started from the console with `activity.use()`; RSR forces the cast dialog open and I clicked its Cast button. Saves were rolled with the card's Save button (it rolls for every token the card targets). Module buttons and prompt buttons were clicked through their elements' `click()`, which the engine's window listener takes like a real click. "Tray" means the damage applied the way dnd5e's damage tray does it: `actor.applyDamage()` with the damage message as `originatingMessage` and the tray's multiplier (RSR cards don't draw dnd5e's tray). Effects were applied through the card's `effect-application` element (`_applyEffectToActor()`, what its Apply button calls).

## Results

### 1.3.1 Evasion

| Check | Result | Ran | Notes |
|---|---|---|---|
| E1 Evasion | pass | GM RSR, tray | Fireball (8d6 = 28) at the Rogue, Knight and Goblin A. Rogue's Dex save 51: tray multiplier 0.5 gave 0. A second save from the card at -9: multiplier 1 gave 14. With the Rogue Incapacitated: 28. |
| E2 Avoidance | pass | GM RSR, tray | Phantasmal Killer (4d10 = 30, Wis, half) at the Avoider. Pass: 0. Fail: 15. |
| E3 Interpose Shield | pass | GM RSR, tray | The Knight's passed Dex save showed the button (the Repulsion Shield counts as a held shield); the Rogue's (Evasion) and the goblin's showed none. Pressed: 14 became 0, entry `refundable`. Undo: 14 again, and the button doesn't come back (`oncePerRoll`, no `againAfterRefund`). The button only counts on the creature's newest save from the card, which is what `saveFrom()` reads. |
| E4 RSR's apply buttons | known limit, confirmed | GM RSR | `calculateDamage()` with only a multiplier (what RSR's buttons pass) left the Rogue's pass at 28. |

### 1.3.2 The 0 HP rows and Bloodthirst

| Check | Result | Ran | Notes |
|---|---|---|---|
| Z1 Relentless Endurance | pass | GM | Barbarian at 60 took 65: prompt to the GMs and Player5. Press: 1 HP, use 1 to 0. 200 damage (killed outright): no prompt. Use spent: no prompt. |
| Z2 Death Ward | pass (GM) | GM | The Cleric's card, effect applied to the Rogue. 80 damage at 60 HP: 1 HP, "Protection from Death" deleted, whispered line. |
| Z3 Gift of the Protectors | pass, **F1** | GM | Barbarian dropped: prompt for the Warlock. Press: 1 HP, the Protect activity's use 1 to 0. A press on an older prompt after the creature was back above 0 did nothing and spent nothing. The killed-outright drop also prompted (F1). |
| Z4 Dark One's Blessing | pass | GM RSR, tray | The Warlock's dagger damage card dropped Goblin B: prompt, press gave 9 temporary hit points (Warlock 5 + Cha 4). A direct `applyDamage()` with no card on Goblin C 10 ft from the Warlock prompted too (the 10 ft fallback). |
| Z5 Knock-out | pass | GM RSR, tray | Same melee drop: prompt naming the Warlock, whispered to the GMs and Player5. Press: 1 HP and Unconscious with the fixed id `dnd5eunconscious`, one hour, flag `knockOut`. Healing 5: Unconscious gone. A second knock-out, then `toggleStatusEffect("unconscious", { active: false })` (the HUD's call): gone. |
| Z6 Hunter's Mark move | pass (GM half) | GM | The Cleric's mark on Goblin C, Goblin C dropped: prompt. Press: a Move Mark usage card authored by the Gamemaster, no slot spent, concentration kept. |
| Z7 Bloodthirst | pass | GM | Goblin B 40 to 15 within 30 ft of the Rogue: one prompt. Press: uses 2 to 1. A further hit while Bloodied: no prompt. |

### 1.3.3 Repeat saves

A scratch combat on QOL Test: Caster 20, an initiative group of Goblin A, Goblin D and the Avoider, Knight 4. The Caster's concentration limit was raised to 6 so one caster could hold every spell. Effects applied from each cast card's tray.

| Check | Result | Ran | Notes |
|---|---|---|---|
| R1 Hold Person | pass | GM RSR | Goblin A Paralyzed. At the group's turn end: "Goblin A ends its turn under QOL18 Caster's Hold Person". Press: a save card by the Gamemaster targeting Goblin A, nothing spent. Save 37: Paralyzed gone. Next round no Hold Person prompt. |
| R2 Slow on three | pass | GM RSR | One prompt naming the Avoider, Goblin A and Goblin D, one card targeting all three. Saves 31, 44, -24: Slowed came off the two that passed, stayed on Goblin D. |
| R3 Ray of Enfeeblement | pass | GM RSR | Goblin D passed (Brief Enfeeblement), the Avoider failed (Enervated). Only the Avoider was prompted, in both rounds. |
| R4 Heroism | pass | GM RSR | Cast on the Knight and the Caster. Prompts at the Caster's own turn start and at the Knight's. The Knight's press rolled a `temphp` healing card (4) by the Gamemaster targeting the Knight; the tray gave 4 temporary hit points. |
| R5 Phantasmal Killer | pass, known limit | GM RSR | Goblin D's prompt text says to skip the damage on a success. Press: save card, and RSR quick-rolled `4d10` = 29 on it. Save 46: "Fears Manifested" deleted, concentration kept. The damage message says `onSave: half`, as How and Why 7zzw expects. |
| R6 the other five | pass (Blindness/Deafness run; the rest console) | GM RSR | Blindness/Deafness (no concentration in PHB 3.0.0): prompt at the group's turn end, a success removed Blindness. Hold Monster, Hideous Laughter, Confusion and Crown of Madness: the actor's PHB item matches the row's identifier and `promptActivity(item, "save")` finds the Save activity with its effect. |

### 1.3.4 Strike dice

The characters were added to the scratch combat and each test ran on that creature's own turn (`combat.update({ turn })`). Attack bonuses were raised by 20 so the hits landed.

| Check | Result | Ran | Notes |
|---|---|---|---|
| S1 Divine Fury | pass | GM RSR | Barbarian 7 raging (the Rage card's effect applied). Greataxe hit: button "add 1d6 + 3". Picker Necrotic or Radiant, Radiant: `1d6[Divine Fury] + 3[Divine Fury]` radiant added to the hit's message. Second hit that turn: no button. |
| S2 Hand of Harm | pass | GM RSR | Monk 6 Mercy, PHB Unarmed Strike (a Critical Hit): `2d8[Hand of Harm] + 3[Hand of Harm]` necrotic, Monk's Focus 6 to 5. No dialog. |
| S3 Psionic Strike | pass | GM RSR | Knight's Longsword hit at 25 ft: button `1d8 + 2`, force added, Psionic Power 6 to 5. At 40 ft: no button. The Soulknife Rogue's Rapier hit: no Psionic Strike button. |
| S4 Celestial Revelation | pass | GM RSR | Heavenly Wings from the sheet placed "Celestial Revelation: Heavenly Wings" (flag `revelation: radiant`, 60 s). Mace hit: `3[Celestial Revelation]` radiant. Marker deleted and the turn flag cleared: no button on the next hit. |
| S5 Radiant Soul | pass | GM RSR | Sacred Flame damage `2d8 + 4` with `radiantSoul` on; Fire Bolt the same turn `2d10` with no tag. |
| S6 Elemental Affinity | pass | GM RSR | Asked on adding the parent item (picked Fire, flag `affinityType: fire`). Parent item alone: Fire Bolt `2d10 + 4` with the `elementalAffinity` tag. With the PHB "Elemental Affinity: Fire" sub-item added: `2d10 + 4` from dnd5e's own bonus and no tag, so the modifier is counted once. |

### 1.3.5 d20 add-ons and marks

| Check | Result | Ran | Notes |
|---|---|---|---|
| D1 Dark One's Own Luck | pass | GM RSR | Warlock's Wis save 7 against DC 20: button "add 1d10 (4 left)". Click: `+ 1d10[Dark One's Own Luck]`, 7 to 14, uses 4 to 3. |
| D2 Psi-Bolstered Knack | pass | GM RSR | Rogue (Soulknife) Stealth 21 against DC 50: +7, still a failure, Psionic Power stays 6, entry `spent: false`. A failure by one, then the button: a success, Psionic Power 6 to 5. The Knight (Psi Warrior) failing Stealth: no button. |
| D3 Lucky Foot | pass | GM RSR | A natural 1 forced through `CONFIG.Dice.randomUniform`. Dex check: button, rerolled (1 to 1 by chance), uses 1 to 0. Use reset, Dex save: 1 to 15. The item stays with 0 uses. |
| D4 Tides of Chaos | pass | GM RSR | Sorcerer's Fire Bolt dialog: the grey "Tides of Chaos" tag. Clicked on: Advantage highlighted, roll `2d20adv`, use 1 to 0. |
| D5 Restore Balance, the tag | pass | GM RSR | Goblin A's attack with Advantage, rolled in the GM's dialog with the Clock 60 ft away: "Restore Balance available (QOL18 Clock)" tag. Clicked: Normal highlighted, roll `1d20`, uses 4 to 3. |
| D5 Restore Balance, late button | see the player pass | | Clock is owned by Player5, and reactions offer the GM only creatures no player owns. |
| D6 Guided Strike | see the player pass | | Same reason. |
| D7 Repulsion Shield | pass (automatic and undo) | GM RSR | *Repulsion Shield: Push Automatically* on. A first try with the Warlock on the push line: nothing moved, nothing spent, no entry, as designed. Goblin B's next Scimitar hit on the Knight: pushed 10 ft (the Clock's token stood at the third square), entry "10 ft", charges 4 to 3. Undo: the goblin back at 1900, charges 4. One try in between saved the push flags (`pushedFrom`, `pushedTo`) on the goblin but left it in place, spent nothing and wrote no entry (N3). |
| D8 Compelled Duel | pass | GM RSR | The tray's "Compelled" effect on Goblin A. Its attack on the Rogue: `compelledDuel` Disadvantage. On the Cleric: none. |

### 1.3.6 Movement

My scratch combat was made the active one for this part, since Foundry only records moves for tokens in the active combat (`movement.recorded`). The owner's combat was made active again at cleanup.

| Check | Result | Ran | Notes |
|---|---|---|---|
| M1 Spike Growth | pass (GM) | GM, console moves | The Cleric's cast with dnd5e's placement step stubbed to a 400 by 300 rectangle. Goblin D walked 3 spaces in: one note "moved 15 ft ... 6d4"; 2 more spaces: the same note at 5; `revertRecordedMovement()` of the last move (Ctrl+Z): back to 3; undoing the whole turn crossed the note out. Press: one `6d4` piercing card by the Gamemaster targeting Goblin D. One more space after the press: a new note with 1. The mover's player pressing is in the player pass. |
| M2 Booming Blade | pass | GM RSR | The tray's "Booming Energy" on Goblin A. One walked square: one note; a second move added none. Press: `2d8` thunder by the Gamemaster, the effect deleted. With a new effect, a `pushToken()` of 1 space (recorded as `fall`): no note. RSR quick-rolled the move damage activity's `2d8` on the cast card itself; the extra card is RSR's doing. |
| M3 Charger | **fail, F2** (push and undo pass through the query) | GM RSR | The Knight on its own turn, a 15 ft straight walk ending next to Goblin C, then a Longsword hit: the Charger button showed (with Shield Bash and Psionic Strike). Picking either option did nothing (F2). The GM query `charger` sent from the console pushed Goblin C 10 ft with an undo entry, and the entry's undo moved it back. |
| M4 Guardian of Faith | pass for the prompts, **fail, F3** for the pool | GM RSR, tray | The summon (placement stubbed) put a Large Guardian at 1900,600. Goblin A teleporting into 10 ft: "moved into ... Guardian of Faith. Post the save". Its next turn start within 10 ft: "starts its turn within 10 feet". Press: the save card by the Gamemaster, RSR rolled the 20 radiant. One tray apply of 20 was counted as 40 dealt (F3). The same card again: no further count. An apply with no card (RSR's path) after that: nothing, since the newest card was counted. |
| M5 Trampling Charge | pass | GM | A Monster Manual Centaur Trooper used Trampling Charge (card stamped `trampleTurn`), then walked through Goblin B's and Goblin C's spaces: one prompt naming both. |

### 1.4.0

| Check | Result | Ran | Notes |
|---|---|---|---|
| W1 Wild Magic Surge button | pass | GM RSR | Magic Missile with a slot: the card has the d20 button. Click: a plain `1d20` (17) as the Sorcerer. A third slot spell the same turn: flag `surge` saved, no button. A cantrip: no flag, no button. With the d20 forced to 20: the PHB "Wild Magic Surge" table drawn publicly as the Sorcerer (1d100). |
| W1 automatic setting | pass | GM RSR | *Wild Magic Surge: Roll Automatically* on, turn flag cleared: the `1d20` (13) rolled with the cast, entry "13", no button. Set back to off. |
| W2 Tides of Chaos | pass | GM RSR | Tides spent in the attack dialog (D4), then Magic Missile with a slot: the table drawn (1d100, public), Tides 0 to 1, entry "!", no d20 button. |
| W3 Wild Surge (Tasha's) | pass | GM RSR | The Rage card's effect applied to the Barbarian: one public "Wild Magic Eruption" draw by the Gamemaster (the active GM). |
| A1 Arcane Ward, making it | pass | GM RSR | Abjurer 6 (Int 18) cast Shield with a 1st-level slot: Create Ward 1 to 0, ward 16/16, token effect "Arcane Ward (16/16)", whispered "Arcane Ward is up with 16 hit points". |
| A1 Arcane Ward, damage | **fail with DDB Importer, F4** | GM | 10 damage: ward 16 to 6, hit points 60, icon "(6/16)", line "takes 10 damage". The next 10: ward 6 to 0, but the wizard kept 60 hit points (expected 56). After Mage Armor at 2nd level (ward 0 to 4, line "regains 4"), 10 more left 58 (expected 54). DDB Importer's own Arcane Ward enhancer is on in this world and took the same damage again (F4). |
| I1 Initiative Swap | pass (GM) | GM | A new unstarted encounter: the swap icon only on the Alert Rogue's row. The picker listed the Cleric (18) and the Knight (9), not Goblin B. Picking the Cleric: Rogue 18, Cleric 12, a line by the Gamemaster, Combat flag `initiativeSwaps`, icon gone. Flag cleared, the Rogue moved to last and the combat started: the icon stayed through the first two turns of round 1 and was gone in round 2. |

### Rechecks after the fixes

F1 to F3 were fixed in the repo, copied into the installed module, and every window reloaded (the world `reload` socket reloads the other windows, not the one that sends it, so my tab was reloaded by hand). DDB Importer's Arcane Ward enhancer was switched off for the rest of the run (F4).

| Check | Result | Ran | Notes |
|---|---|---|---|
| F1 Gift of the Protectors | pass | GM | Barbarian at 60 took 200: no prompt. At 60 took 65: the prompt. |
| F2 Charger, 1d8 | pass | GM RSR, button | Run, hit, button, "Charge" with the first option: `1d8[Charger]` slashing added to the hit, turn flag set. |
| F2 Charger, push | pass | GM RSR, button | Next round: the push option moved Goblin C from 1700,900 to 1700,1100, entry "10 ft". The undo marker put it back. |
| F3 Guardian of Faith | pass | GM, tray from my tab (not the active GM) | 20 on a fresh Guardian card took the pool from 20 to 40 (the active GM counted the drop), and a second 20 took it to 60: whispered "has dealt 60 damage and vanishes. Dismiss the guardian" to the GMs. Dismiss deleted the token. |
| A1 Arcane Ward without DDB's enhancer | pass | GM | Ward 10, 14 damage: ward 0, hit points 60 to 56. Ward 3 with 5 temporary hit points, 6 damage: ward 0, temporary 2. Full ward, 5 damage: ward 11, hit points unchanged. |
| Z8 RSR's apply button, two targets | pass | GM RSR | A Fireball card targeting the Wizard (ward 16) and the Barbarian (5 hit points), both tokens selected, RSR's full-damage button: Wizard 60 to 50 and ward 0 ("takes 16 damage"), Barbarian 0 with its Relentless Endurance prompt (21 past 0, not killed outright). This run can't show the notes stayed apart, since mixed notes (5 or 60 hit points before) would have prompted too; the follow-up's smoke case covers that. |

### Player pass

A second tab joined as Player5 (a player, no GM rights), who owns every QOL18 character. Attack Roll Visibility "none", so Player5 can't see hit or miss.

| Check | Result | Ran | Notes |
|---|---|---|---|
| D6 Guided Strike | pass | Player5 RSR | The Rogue (attack bonus lowered) missed Goblin B with -1 against AC 15, the Cleric 20 ft away. Player5 saw "QOL18 Cleric uses Guided Strike: +10". Click: `+ 10[Guided Strike]` = 9 (still a miss), Channel Divinity 3 to 2. |
| D5 Restore Balance, late button | pass | GM roll, Player5 click | *Allow advantage and disadvantage after the roll* on. Goblin A (Invisible) attacked the Cleric with `2d20adv` (11, 9). Player5's button: Normal, the first d20 (11) kept, uses 3 to 2. Setting off again afterwards. |
| D7 Repulsion Shield, click | pass | GM roll, Player5 click | Goblin B's hit on the Knight (28 against 19): Player5's button pushed it 15 ft (1600 to 1300), charges 4 to 3. Player5's undo: back at 1600, charges 4. |
| A2 Projected Ward | pass after F5 | GM roll, Player5 | Goblin A hit the Clock (10 ft from the Wizard). Player5's Projected Ward button (one creature in range, no picker): flag `projectedWard` on the ward item, entry with an undo. Player5 applied the damage the tray's way: the Clock kept 60 hit points, ward 16 to 11, "takes 5 damage for QOL18 Clock". The entry kept its undo (F5). After the fix: ward 16 to 13, the line written by the Gamemaster, entry `absorbed: 3`, `refundable: false`. |
| I1 Initiative Swap | pass | Player5 | A new unstarted encounter viewed in Player5's tab: the icon only on the Rogue. The picker offered only the Cleric (Goblin B is hostile). Rogue 7 and Cleric 19 became 19 and 7. |
| M1 Spike Growth, the mover's player | pass | Player5 move and press | The Rogue moved 10 ft into the area from Player5's tab: a note to Player5 with "4d4". Player5's press: `4d4` by the Gamemaster, note done. |
| Z2 Death Ward, a player's apply | pass | Player5 | Death Ward on the Knight, Player5 applied 70 to the Knight at 40: 1 hit point, the effect gone, the line written by Player5. |
| Z6 Move Mark card | not a module issue | Player5 | The Gamemaster's Move Mark card has an effects tray for the GM and none for Player5. dnd5e (`UsageMessageData`, dnd5e.mjs line 90842) shows a player the tray only when the world allows it and the card targets a token that player owns. An enemy never qualifies, so the GM applies the mark, as with the original cast. |
| W1 Wild Magic Surge | pass | Player5 RSR | Player5's Magic Missile cast: the button on the card; click: `1d20` = 19 as the Sorcerer by Player5. |

### Plain card pass

RSR's activity quick roll off, Attack and Damage from the usage card's own buttons, then back on.

| Check | Result | Ran | Notes |
|---|---|---|---|
| Strike dice on a plain card | pass | GM plain | Knight's Longsword (attack dialog, Normal) and damage (dialog, Normal) from the card: Shield Bash and Psionic Strike buttons under the damage. Psionic Strike added `1d8 + 2` force, Psionic Power 5 to 4. |
| Wild Magic Surge on a plain card | pass | GM plain | Magic Missile with a slot: the multi-ray and Wild Magic Surge buttons on the card. |
| Evasion through dnd5e's tray | not run | GM plain | The plain Fireball card's tray showed no targets in my tab, with the Rogue targeted or selected, so its Apply did nothing. The emulated tray call (E1) is the same `applyDamage()` call. |

## Findings

**F1. Gift of the Protectors prompts for a creature killed outright** (bug, fixed)
`damage-prompts.js` `postOtherPrompts()`. The invocation says "reduced to 0 Hit Points but not killed outright". A Barbarian at 60 taking 200 got the prompt.
Fix: `postOtherPrompts()` takes the drop's `overflow` (already worked out in `onApplyDamage()`) and skips Gift when it reaches the creature's hit point maximum. A drop a player applied reaches the GM through `noteDrop()`, which can't read the damage, so that path still prompts and the player decides. Smoke check added. Checked in Foundry: pass.

**F2. Charger's button does nothing** (bug, fixed)
`charger.js` `use()` read `picked.value`, but `pickOption()` without a checkbox returns the value itself. Neither the 1d8 nor the push ran, with no warning. The smoke test only sent the GM query directly.
Fix: `use()` reads `picked`. Smoke check through `use()` with the picker's answer. Checked in Foundry: both options pass.

**F3. Guardian of Faith counts a hit twice when a second GM applies it** (bug, fixed)
`guardian-of-faith.js`. A GM browser that isn't the active GM counted the tray's damage on `dnd5e.applyDamage`, and the active GM's `updateActor` fallback counted the same drop before the card's `guardianCounted` flag arrived. One 20-damage hit was counted as 40 dealt. Seen with Player4 (a second GM) applying; with one GM the tray runs on the active GM's browser.
Fix: only the active GM counts on `dnd5e.applyDamage`; another browser's apply reaches it as a drop. Smoke check added. Checked in Foundry: pass.

**F4. Arcane Ward and DDB Importer's Arcane Ward enhancer both take the damage** (conflict, fixed)
DDB Importer's setting *allow-arcane-ward-enhancer* is on in this world. Its `preUpdateActor` hook runs on the browser that applies the damage and moves hit point loss into the same PHB Arcane Ward item, after our `dnd5e.preApplyDamage` already did. With both on, overflow past the ward vanished: 10 damage on a 6-point ward left the wizard untouched instead of 4 lower, and a later hit gave hit points back. Its `dnd5e.activityConsumption` hook also restores the ward on Abjuration casts, beside ours (read in its source, not seen: the one restore I saw added 4, not 8). DDB reads the setting when the page loads, so changing it needs every window reloaded.
I switched DDB's setting off for the run and back on at cleanup. With it off, our ward worked (A1).
Fix (owner's choice, 2026-11-28: the Haversack takes priority): `quietDdbWard()` in `arcane-ward.js` turns DDB's setting off on the active GM's browser while our Arcane Ward is on (2024 rules), and shows the GM a lasting notice to reload every window once. It runs at `ready`, again five seconds later and on `userConnected`, since a window that just loaded may not count itself as the active GM yet, and again when someone turns either setting back on. Smoke checks added (1672 of 1672). Checked in Foundry: after a reload the owner's window turned DDB's setting off 13 seconds in; after one more reload DDB's ward hooks were gone in my tab.

**F5. A player's Projected Ward payment leaves the card's undo** (bug, fixed)
`arcane-ward.js` `spendProjected()`. A player who owns the wizard paid on their own browser but can't edit the GM's damage card, so the entry kept `refundable: true` and its "waiting" hover. Its undo would then have marked the projection taken back after the ward had paid.
Fix: when this browser can't edit the card, the GM's browser pays through `projectedWardSpend`, which marks the entry. Smoke check added. Checked in Foundry: pass.

## Nits and observations

- N1. Interpose Shield's undo leaves no button to press again on that save (`oncePerRoll` without `againAfterRefund`). A second press would only give back the same result. Fixed: `againAfterRefund`, so the button comes back.
- N2. RSR quick-rolls Booming Blade's first damage activity (the moving damage) on the cast card. That roll is RSR's; the module's note rolls the same dice when the creature moves. Fixed: `quietBoom()` stops the cast from rolling that activity while the Booming Blade turn prompt is ticked.
- N3. One Repulsion Shield automatic push saved `pushedFrom` and `pushedTo` on the goblin without moving it, wrote no entry and spent nothing. It came a second after I moved the token beside it, and every later try worked. Not reproduced. Cause: when core blocks a move from its first step it drops the movement fields and still saves the rest of the update. Fixed: `displace()` puts the flags back when the move is refused.
- N4. A creature in two started combats loses its own-turn buttons: `ownTurn()` reads the first started combat holding it. My Knight sat in a second test encounter and Charger, Psionic Strike and Shield Bash all vanished. This predates 1.3.1. The owner's world keeps three started combats, so a creature left in a forgotten encounter would hit it. Fixed: `combatOf()` takes the combat where the creature is acting, then the active one.
- Test conditions, not module bugs: in v14 a plain `token.update({ x, y })` stops at a hostile token in the path, so some of my setup moves went nowhere until I used `move()` with `displace`. Deleting a combat wipes its tokens' recorded moves. Foundry only records moves for the active combat, so my scratch combat had to be the active one.
- Something in the world removed every chat message older than a few minutes, twice during the run (the owner's 23 messages from before the run went the first time). I didn't delete them. The 1.2.0 and 1.3.0 runs saw the same.

## Not run, and why

- Interpose Shield on a player's own save, and on a save the GM rolled for a player's creature.
- Projected Ward with RSR's apply button (no card), and from a player who owns the warded creature but not the wizard (`projectedWardSpend`'s refusals are smoke-tested).
- Real pointer drags. Every move was `TokenDocument#move()` from a console, as in the earlier runs.
- Hold Monster, Hideous Laughter, Confusion and Crown of Madness as full turns (R6 was read from the console).
- Hex's Curse New Creature (only Hunter's Mark's move ran), Guided Strike on the cleric's own attack, and Celestial Revelation's Necrotic Shroud.
- A real click on dnd5e's damage tray. Every "tray" result above is the tray's own `applyDamage()` call with the multiplier set by hand.
- "Untick, reload, stays unticked" for the new batches.

## Cleanup

Deleted the 16 QOL18 actors, their 16 tokens, the summoned Guardian of Faith actor and token, the Spike Growth region, my three scratch combats and the 48 chat messages from the run (12 written by the Gamemaster window, 30 by Player4, 6 by Player5). Deleted the two setting documents my run created (`wildMagicSurgeAutomatic`, `repulsionShieldAutomatic`), set *Allow advantage and disadvantage after the roll* back to off, turned RSR's activity quick roll back on, set DDB Importer's *allow-arcane-ward-enhancer* back on and reloaded the owner's window so its hook comes back. World time is back to 372 (the scratch combat's rounds had moved it to 390). The owner's combat `nt5PlUQrmT3RptjE` is active again.

Compared with the snapshot taken at the start: the same 87 actors and their effects, 468 world items, the 27 tokens on QOL Test at the same spots with the same effects and hit points, no regions on QOL Test, every other scene's tokens and regions, and the three combats at their old round and turn. The world has 0 messages.

Changed during the run, not by me: a Breastplate the Gamemaster window added to Deja at 00:41 UTC (a crafting check from before my snapshot finished), the `dice-clutch-testing` module switched off in `core.moduleConfiguration`, `sets-and-tiers.palette` changed, and the caches of Harvesting, Sequencer and Dice Clutch. The 23 messages from before the run were removed by something else in the world (see the observations).
