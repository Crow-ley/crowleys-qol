# Test pass 1.2.4: Foundry run of 1.2.1 to 1.2.4

Run on 2026-11-24 by Claude in the app's browser, in the owner's `dfv` world. No module code was changed.

## Setup

- Foundry v14 build 369, dnd5e 6.1.1, RSR 6.0.5 (activity quick roll on unless a row says plain), PHB 3.0.0 items. Repo at commit f734547 (1.2.4).
- The repo's `scripts`, `styles`, `lang` and `module.json` were copied over the installed module. I joined as Player4 (a GM user) and sent Foundry's world `reload` socket once, which reloaded the owner's Gamemaster window too. That window stayed the active GM, so GM queries, turn prompts, 0 HP prompts and `migrateSettings()` ran there.
- Version: I did not read the console line itself. `main.js` prints `game.modules.get("crowleys-qol").version`, and that read `1.1.0` in my tab, not the `1.2.0` the task expected. The server reads `module.json` only when it starts, so it still holds the manifest it started with. The code was new: my tab had every 1.2.x setting registered, and the owner's window wrote the 1.2.2 and 1.2.4 batch flags at the moment of the reload (see below).
- Tasha's Cauldron and Ravenloft: Horrors Within are installed but not switched on in this world. Their items (Genie's Wrath, Giant's Might, Spirit Shroud, Caustic Brew, Unfailing Inspiration, Wails from the Grave, Circle of Mortality, Power of Shadow, Necrotic Husk, Grave Touched) were read from the LevelDB packs on disk and created on the test actors from that data. Heroes of Faerûn, Arcana Unleashed and Forge of the Artificer items came from their packs in the world.
- Test actors are named QOL15 and were deleted afterwards. They were built without dnd5e's advancement; class items carry the levels, so scale values come from the class.

## Results

| Feature | Result | Ran | Notes |
|---|---|---|---|
| Batch flags tick the new rows | pass (ticked once; "untick, reload, stays unticked" not run) | GM | On the reload the owner's window set `bookPromptsAdded`, `bookDropPromptsAdded` and `tagRulesAdded` (modified 05:31 UTC, the reload time). All nine 1.2.2 turn prompt rows, both 0 HP rows and the three 1.2.4 Condition Rules are ticked. |
| Cunning Strike: Terrify | pass | GM RSR | Rogue 9 with the HoF Strike Fear item: the Cunning Strike picker lists Terrify (1d6) under Poison, Trip and Withdraw. Picking it rolled `4d6[Sneak Attack]` and posted the Terrify save card at the target. |
| Strike Fear | pass | GM RSR | The first Strike Fear item had lost its effect when I created it (a batch create on a fresh actor; one item at a time kept it, so later items were made one by one). The Terrify card from the picker therefore had no tray, and I posted a second Terrify card from the recreated item. After that card's tray applied "Strike Fear: Terrify" (Frightened) to Goblin A, the rogue's attack on Goblin A had the `strikeFear` Advantage tag ("QOL15 Goblin A: Strike Fear"); the attack on Goblin B had none. |
| Wails from the Grave | pass | GM RSR | Ravenloft item (2024). The icon shows under the damage message only after Sneak Attack or Cunning Strike was used on it. With Goblin B (10 ft from Goblin A) targeted: one usage card and one damage roll `(ceil(5 / 2))d6` = 13 necrotic at Goblin B, uses 4 to 3, the icon replaced by a used marker. RSR quick-rolled nothing extra. |
| Street Justice | pass | GM RSR | Goblin B Grappled with origin the Holder (Street Justice feat). The rogue's shortbow attack on Goblin B had `streetJustice` Advantage; the Holder's own attack and Goblin A's attack (other side) had none. |
| Last Stand | pass | GM RSR | Holder with Purple Dragon Commandant, 40 HP (dnd5e `hp.bloodied` is 50, a percent). At 40 and 21 HP no tag; at 20 HP `lastStand` Advantage. |
| Unfailing Inspiration | pass (GM) | GM RSR | Bard 6 with the Tasha's item inspired the rogue through the Inspire card's tray. An attack at -14 against AC 15 plus `1d8` = -9: entry `kept: true`, the Inspired effect stayed, the marker reads "The roll still failed, so Unfailing Inspiration keeps the die", and the button went. An attack that hit: the effect was deleted as before. |
| Flustering Strike | pass | GM RSR | Holder with the HoF Fairy Trickster feat, longsword hit: one icon "spend a use (3 left)". The click posted the "Save Using Charisma" card at the target with flag `flustering`, uses 3 to 2, marker in place of the icon. See N1 for the activity it picks. |
| Polar Strikes | pass | GM RSR | Ranger 5 with Frigid Explorer (HoF): `1d4` from the item's own scale value, cold. Once per target per turn: a second hit on Goblin C that turn had no icon, a hit on Goblin B did. Flag `polarStrikesTurn` holds the turn and the target list. |
| Pull of Death | pass | GM RSR | Cleric 3 with the Ravenloft Circle of Mortality, `1d4` necrotic from its scale. No icon against Goblin C at full hit points, an icon at 19 of 20. Next turn: an icon under Toll the Dead's damage (spell branch); none under Cure Wounds healing. Once per turn. |
| Arcane Jolt | pass | GM RSR | Artificer 9 (Forge): no icon on a plain longsword; with `magicalBonus` 1 and Magical, `2d6` force from the item's scale, uses 4 to 3. A card drawn before the turn flag was saved still showed the icon; a fresh hit that turn had none. |
| Lightning Launcher | pass | GM RSR | The Forge weapon item: its "Attack (Improved)" hit (level 9) showed `1d6` lightning, added once. |
| Giant's Might | pass | GM RSR | Fighter 3 with the Tasha's Rune Knight subclass and Giant's Might: no icon until "Imbued Might" was applied from the item's Use activity. Then `1d6[Giant's Might]` with the weapon's own type (slashing). |
| Genie's Wrath patron | pass | GM | Adding the Tasha's item asked "which genie is your patron?". Cancel left no flag, and the hit's button then offered the four types (picked thunder). The Details tab dropdown set `patron: efreeti`, after which the hit added `2[Genie's Wrath]` fire with no question. `@prof` resolved to 2. |
| Genie's Wrath on a spell attack | **fail** | GM RSR | See F2: no icon under an Eldritch Blast hit. |
| Spirit Shroud | **fail at higher levels** | GM RSR | Cast at 3rd: under a longsword hit on Goblin C (10 ft) the icon offered `1d8`, the first click asked Radiant, Necrotic or Cold, cold was saved on the concentration effect (`shroudType`) and the next hit used it with no question. No icon against Goblin A, out of 10 ft. Cast at 5th and 7th: still `1d8` (F3). |
| Damage parts on a cast | pass (RSR) | GM RSR | Artificer 9 with Alchemical Savant, Guided Precision, Arcane Firearm and Arcane Overload, Fire Bolt and Scorching Ray as Artificer spells. Fire Bolt rolled `2d10 + 4 + 4 + 1d8 + 4` with all four tags, Guided Precision and Arcane Overload uses 1 to 0. Scorching Ray at 2nd: the first ray got all four; the second ray from the next-ray button rolled `2d6` with no tag. |
| Biting Cold | pass for spells, **fail for Polar Strikes** | GM RSR | Ray of Frost as a Ranger spell at a cold-resistant goblin: tag `bitingCold`, the roll carried the ignore-resistance property and `calculateDamage()` returned 9 cold at multiplier 1. The Polar Strikes die has no property, so it is resisted (F1). |
| Arcane Necrosis, Overwhelming Necrosis, Death Touch | pass | GM RSR | Goblin resistant to necrotic. Toll the Dead as a Warlock spell with Ravenloft Grave Touched: `arcaneNecrosis`, 7 of 7 taken. As a Wizard spell with Arcana Unleashed Grave Power: `overwhelmingNecrosis`, 10 of 10. Chill Touch with the world's Touch of Death feat: `deathTouch`, 4 of 4. |
| Searing Spellfire | pass | GM RSR | Guiding Bolt with the HoF Spellfire Adept feat at a radiant-resistant goblin: `searingSpellfire`, 11 of 11 taken. |
| Elemental Adept (shared hook) | pass | GM RSR | Before the feat, Fire Bolt's 9 fire did 4 to a fire-resistant goblin. Adding the PHB feat asked the type (fire saved as `adeptType`); the next Fire Bolt rolled `2d10min2` with the `elementalAdept` tag and did 5 of 5. |
| Damage parts, tag switched off | pass, **with F5** | GM plain | RSR quick roll off, Fire Bolt card's Damage button: the dialog showed the four tags and `2d10 + 4 + 4 + 1d8 + 4`. Clicking Guided Precision off gave `2d10 + 4 + 1d8 + 4`; the roll left Guided Precision's use at 1 and spent Arcane Overload's. Clicking Damage again on the same card offered Guided Precision again, but also Alchemical Savant and Arcane Firearm, which the first roll already carried (F5). |
| Turn prompts on effects | pass | GM | Effects copied onto goblins the way dnd5e's tray copies them (activity origin, `duplicateSource`, concentration where the spell has it). Prompts from the owner's window, whispered to the GMs: Festering Blast damage at Goblin A's turn start and its Constitution save at the turn end, Inflict Doubt and Uncertain Footing saves at Goblin B's turn end, Caustic Brew damage at Goblin C's turn start. Pressing them rolled `2d10` poison and `2d4` acid (Caustic Brew's damage comes from its save activity), and posted "Repeat Save" for Festering Blast and "Cast Spell" for the other two. Successful saves from those cards removed all three effects. Caustic Brew prompted only once: see N2. |
| Elemental Suffusion | pass | GM | The caster concentrating on Songal's Elemental Suffusion got a prompt at its turn start; pressing it with two goblins targeted posted "Per Turn Save" at both. |
| Turn prompts in areas | pass | GM | Regions created with `flags.dnd5e.item` for Grave Ground, Doomtide and Spellfire Storm, Cacophonic Shield by concentration. At turn ends: Goblin A in Grave Ground prompted, the rogue (the caster's side) did not (`foes`). The Holder in Doomtide did (no `foes`, as built). Goblin B got Cacophonic Shield (10 ft from the caster) and Doomtide, Goblin C Spellfire Storm. Presses posted "Grave Ground Save", Cacophonic Shield's "Save" and the others' "Cast and Save". |
| Entering areas | pass | GM, console moves | With the scratch combat active (so Foundry records the moves), Goblin C walking in got entry prompts for Grave Ground, Cacophonic Shield, Doomtide and Spellfire Storm (one move each; a move through other tokens was refused by Foundry and is not counted). Re-entering on the same turn was not run. `revertRecordedMovement()` crossed out all four with "Taken back". |
| Strength of the Grave | pass | GM, player | Shadow Sorcery 3 with the Ravenloft Power of Shadow, 30 HP. 40 damage: prompt "Charisma save, DC 45", the roll of 34 failed and spent nothing. 32 damage: DC 37, success, hit points 6 (Charisma 3 plus Sorcerer 3), use 1 to 0. No use left: no prompt. As Player5 (owner): their damage sent the drop to the owner's window, the prompt was whispered to the GMs and Player5, and Player5's press gave 6 hit points. |
| Unholy Resuscitation | **fail** | GM | Undead Patron Warlock 10 with Necrotic Husk. 100 damage (killed outright): no prompt. 60 damage from 50: the prompt appeared, but pressing it posted nothing and left the creature at 0 HP with no Exhaustion and the use unspent (F4). |
| Hunter's Prey and the other option users | pass | GM | Adding Hunter's Prey asked its question, and a short rest asked again. A short rest for the Genie warlock asked nothing (`askAfterRest: false`). |
| Settings menu | pass | GM | Tabs Artificer (5), Cleric and Druid (5), Fighter (7), Ranger (8), Rogue (8), Warlock (5), Wizard (4), Spells (6), Feats (20) hold the new settings. Condition Rules lists Street Justice, Last Stand and Strike Fear; Turn Prompts the nine new rows; Prompts at 0 Hit Points the two new ones. `exportData()` gave 119 settings including all 20 new ones; `readImport()` of it skipped none (I didn't read its accepted list). The import was not applied. |
| 1.2.1 named handlers | pass | GM | Hook handlers carry names like `crowleys-qol: damage bonus uses`. At the end, the console's `crowleys` errors held only F4's `GM action dropPrompt failed` (the buffer keeps the newest messages only). |
| Bardic Inspiration as a player with hidden results | pass | Player5 RSR | Attack Roll Visibility "none": the rogue's missed attack (-22) plus `1d8` = -19, the entry has no `kept`, and the Inspired effect went, so nothing leaked. |
| Wails from the Grave, plain card | pass | GM plain | Rapier hit from the card, Sneak Attack `5d6`, then Wails at Goblin B: one usage card and one `(ceil(5 / 2))d6` necrotic roll from `rollFromCard()`, uses 3 to 2. |
| Last Stand switched off | pass | GM plain | Second pass, a ranger at 20 of 40 HP with Purple Dragon Commandant. The attack dialog showed the "Purple Dragon Commandant" Advantage tag with Advantage picked; clicking it off moved the pick to Normal, and the roll was `1d20` with `lastStand(off)`. |
| Polar Strikes and Flustering Strike, plain | pass | GM plain | Same ranger, damage from the card: both icons showed. Polar Strikes added `1d4` cold; Flustering Strike posted "Save Using Charisma" at the target, uses 3 to 2. |
| Biting Cold switched off | pass | GM plain | Ray of Frost's damage dialog showed "Frigid Explorer (Cold)"; clicked off, the roll had no ignore-resistance property and the cold-resistant target took 3 of 6. |
| Undead Fortitude and Death Burst (older 0 HP rows) | pass | GM | A zombie copy dropped by 23: "Constitution save, DC 28", the press gave 1 hit point. A goblin with the MM Death Burst dropped to 0: the press posted the save card (nobody stood in its area). |

## Findings

**F1. Biting Cold doesn't cover the Polar Strikes die** (bug, low)
`damage-dice.js` `inheritDice()` (line 241) and `resistReasons()` (line 72); the die is added by `rollExtraDamage()` from `strike-dice.js`.
Biting Cold covers "Ranger features", and Polar Strikes is one. The die added by the Polar Strikes icon only inherits the reasons already on the hit's roll. A slashing longsword roll has no cold, so it gets no `bitingCold` reason, and the cold die carries no ignore-resistance property.
Steps: Ranger 5 with Frigid Explorer hits a cold-resistant creature with a longsword and adds Polar Strikes. The die's `options.properties` is empty, and `calculateDamage()` on the card gave 1 cold from a die of 2. Read from the code: the same gap applies to any die the module adds whose type a row covers (Searing Spellfire covers every radiant source, so a Divine Smite die from a Spellfire Adept paladin would be resisted too). Only the Polar Strikes case was run.
Fix idea: when `rollExtraDamage()` adds a die of a type a `RESIST_ROWS` row covers for that feature (`features: true`), add the property to the new roll too.
Fixed 2026-11-24: `inheritFeatureResist()`, How and Why 7zzp.

**F2. Genie's Wrath never shows under a spell attack** (bug, medium)
`strike-dice.js` `attackHit()` (line 81), used by the Genie's Wrath row (line 72).
The feature says "when you hit with an attack roll". `attackHit()` leaves out spell attacks. That suits Divine and Primal Strike, but Eldritch Blast is a Genie warlock's usual attack.
Steps: Warlock with Genie's Wrath, Eldritch Blast hits on the warlock's turn with no Genie's Wrath used yet. No icon. A longsword hit the same turn shows it.
Fix idea: give the row a hit test that accepts any attack damage (`isAttackDamage()`), spells included.
Fixed 2026-11-24: Genie's Wrath uses `isAttackDamage()`, 7zzp.

**F3. Spirit Shroud always adds 1d8** (bug, medium)
`mark-and-hex.js` `shroudDice()` (line 75).
It reads `getFlag("dnd5e", "scaling")?.increase`, but dnd5e 6.1.1 stores `flags.dnd5e.scaling` on the concentration effect as a plain number (4 for a 7th-level cast). `.increase` is undefined, so every cast counts as 3rd level. The smoke test's stub returns `{ increase: 2 }` (`tools/smoke.mjs` line 6574), which hid it.
Steps: cast Spirit Shroud with a 5th or 7th-level slot and hit a creature within 10 ft. The icon says `1d8`; it should say `2d8` and `3d8`.
Fix idea: read the number (`Number(getFlag("dnd5e", "scaling")) || 0`) and make the stub return a number.
Fixed 2026-11-24: reads a number, 7zzp.

**F4. Unholy Resuscitation's press does nothing** (bug, high)
`damage-prompts.js` `postBurst()` (line 220).
It passes `consume: true` to `activity.use()`. dnd5e 6.1.1 then runs `config.consume ??= {}; config.consume.action ??= ...` (dnd5e.mjs 19149-19150), which throws "Cannot create property 'action' on boolean 'true'". `useQuietly()` returns nothing, the handler answers false, and the prompt stays open. The smoke test's stub activity accepts any usage (`tools/smoke.mjs` line 1431).
Steps: an Undead Patron warlock with Necrotic Husk drops to 0 without dying outright. Press the prompt's button. No card, hit points stay at 0, no Exhaustion, the use stays. Calling `activity.use({ consume: true, ... })` from the console shows the error.
Fix idea: leave `consume` out (dnd5e fills it in) or pass `consume: { resources: true }`, keeping `create`, `concentration` and `subsequentActions` from `freeUse()`.
Fixed 2026-11-24: `consume: { resources: true }`, 7zzo.

**F5. On plain dnd5e cards, every damage roll of a cast gets the once-per-cast tags** (bug, medium)
`damage-dice.js` `carriedAlready()` (line 46), used for Empowered Evocation, Alchemical Savant, Guided Precision, Arcane Firearm and Arcane Overload.
It finds the cast card from `message.data.system.origin`. The module's own rolls (`rollFromCard()`) set that before the dialog, and the RSR quick-roll pass above worked, so RSR's path finds the card too. dnd5e's own Damage button on the card doesn't: `BasicRoll.buildPost()` fills `system.origin` from the click target only when the roll is posted (dnd5e.mjs 72313-72316). So during the dialog and `preRollDamageV2` the card is unknown, and every roll of the cast is offered the bonus again. Guided Precision and Arcane Overload are held back only while their use is spent.
Steps: RSR activity quick roll off. An Artificer with Alchemical Savant and Arcane Firearm casts Fire Bolt, clicks Damage on the card and rolls, then clicks Damage again. The second dialog shows both tags again. Not run, read from the code: on a plain-card Scorching Ray, where each ray's damage comes from the card's own button, every ray would get them, and Empowered Evocation too (the 1.2.0 run's F2 recheck used only the next-ray button).
Fix idea: when `message.data.system.origin` is missing, fall back to `config.event?.target?.closest("[data-message-id]")?.dataset.messageId`, where dnd5e reads it from.
Fixed 2026-11-24: `castIdOf()` falls back to the click's card, 7zzp.

## Nits

**N1. Flustering Strike picks the save activity with the higher DC** (nit)
`flustering-strike.js` `saveActivity()` (line 16). The feat raises Dexterity or Charisma, and the DC uses the raised score. A character with Dexterity 16 who raised Charisma 13 to 14 gets the Dexterity DC. With equal DCs (my test, both 11) it takes the first, "Save Using Charisma". The item records no choice, so a feature option like Hunter's Prey would settle it.

**N2. Caustic Brew's prompt may fire only once** (risk, item data)
The Tasha's Caustic Brew effect lasts 1 round with expiry at turn start. In my run the effect was a hand copy of the item's effect (as the tray copies it, created during another creature's turn in round 2). Goblin C got the prompt at its round 2 turn start; at its round 3 turn start the effect was marked expired and no prompt came. I didn't pin down which turn start a tray-applied copy would expire on. The spell lasts until the acid is scraped off, so with this duration the row stops prompting early. The fix is in the item's effect (or the row could ignore `duration.expired` for this spell).

**N3. Flustering Strike spends the use before the card is posted** (nit)
`flustering-strike.js` line 44. If `useQuietly()` fails, the use is gone with no card. CLAUDE.md asks for the change to be saved before anything is spent.
Fixed 2026-11-24: the use is spent after the card, 7zzq.

## Not tested, and why

- Wails from the Grave's warnings (no second target, a target past 30 ft): Sneak Attack is once per turn and the run had no spare turn for it.
- A real pointer drag into an area: moves came from the console, as in the 1.2.0 gap pass.
- Spirit Shroud's type question as a player, and the player side of the strike dice. They run the same code as the GM side.
- Plain cards for the rest of the strike dice (only Polar Strikes ran plain), Spirit Shroud, Genie's Wrath and the turn-prompt presses. The plain pass covered Wails, Polar Strikes, Flustering Strike, the damage-part tags and the Last Stand and Biting Cold tags.
- Terrify with Cunning Strike's "Roll Saves Automatically" on, and Surprising Strikes (`withSurprising()`): the Cunning Strike change only added a row, and Surprising Strikes passed in the 1.2.0 run.
- The older `trigger` rows (Wall of Thorns, Call Lightning, Aura of Vitality, Ensnaring Strike) after `promptActivity()` learned the `special` activation type. Read from the code, they still find their empty-activation activity first.
- "Untick, reload, stays unticked" for the new batches: it needs the owner's window, the active GM, to reload.
- Arcane Jolt and Pull of Death on the Steel Defender, Guided Precision's Faerie Fire clause: left manual by design.
- Doomtide's moving sphere and Spellfire Storm's end check, which 7zzo leaves to the table.
- Regions were created from the console with `flags.dnd5e.item` instead of dnd5e's placement, and turn-prompt effects were copied the way the tray copies them. The prompt code only reads those fields.

## Cleanup

Deleted the twelve QOL15 actors and their tokens, the three regions, the scratch combat, the 35 chat messages left from the run, `Data\qol15-tmp` and my `localStorage` keys. The owner's combat `nt5PlUQrmT3RptjE` is active again, RSR's activity quick roll is back on, and world time is back to 366. QOL Test has its 18 tokens and the one Cloud of Daggers region. The world has 82 actors, 468 items, 83 scenes and 3 combats, as at the start. No setting I touched differs from the start.

A short second pass (plain cards and the older 0 HP rows) made four more QOL15 actors; they, their tokens and its 10 chat messages were deleted, RSR's quick roll set back on, and every world setting document compared equal to a snapshot taken before that pass.

Two things changed that I didn't do on purpose:
- The world had 24 chat messages at the start. At cleanup they and most of my own were already gone; I deleted only the 35 of mine that were left. The 1.2.0 run saw the same.
- `core.combatTrackerConfig` was written by the Gamemaster user at 06:01 UTC, while I was deleting the scratch combat and activating the owner's combat. Its turn marker image changed from `modules/pf2e-gatewalkers/assets/token/gatewalkers-turn-marker.webp` to empty, and new fields appeared (opacity, scale, animation speed). I left it alone. If the owner didn't change it, setting the image again in the combat tracker settings restores it.
