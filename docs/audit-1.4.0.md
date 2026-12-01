# Review audit: crowleys-qol

109 files, 22925 lines, 1286 functions.

**4 blocking check(s) failed, 11 to review.** Blocking items are fixed before a release. Review items are fixed or given a line in REVIEW.md saying why they stay.

| Check | Level | Count | Rule |
|---|---|---|---|
| Same function name in more than one file | block | 75 | §1 |
| Near-duplicate function bodies | review | 47 | §1 |
| Unexported functions never referenced | review | 0 | §7 |
| Direct prototype assignment | block | 3 | §2 |
| libWrapper registrations outside one file | review | 0 | §2 |
| libWrapper OVERRIDE | block | 0 | §2 |
| Underscore (private) member used with no comment nearby | review | 2 | §2 |
| Writes to an evaluated roll's internals | block | 6 | §3 |
| GM-side action whose handler reaches no permission check | block | 2 | §4 |
| More than 12 GM-side actions, or registered in more than one file | review | 28 | §4 |
| `if (!game.user.isGM) return` guard (runs on every connected GM) | review | 10 | §5 |
| setTimeout / setInterval | review | 12 | §5 |
| forEach(async ...) (writes are not awaited) | block | 0 | §5 |
| More than one listener on a hook name | review | 25 | §6 |
| Hook registrations spread over many files | review | 56 | §6 |
| Files over 60 optional chains per 1,000 lines | review | 66 | §7 |
| Empty catch block with no comment saying why | block | 0 | §7 |
| eval / new Function | block | 0 | §7 |
| Version checks (single target version: no shims) | review | 0 | §7 |
| Commented-out code | review | 0 | §7 |
| Exported function with no doc comment | review | 53 | §7 |
| Files over 800 lines | review | 4 | §7 |
| Content the AI content policy requires to be human-made (confirm each by hand) | review | 3 | §0 |

## Same function name in more than one file (75)

- `on` ×14: scripts/roll-mods/modifiers/arcane-shot.js:38, scripts/roll-mods/modifiers/brutal-strike.js:28, scripts/roll-mods/modifiers/cold-caster.js:16, scripts/roll-mods/modifiers/eldritch-smite.js:15, scripts/roll-mods/modifiers/flurry-of-blows.js:18, scripts/roll-mods/modifiers/lucky.js:17, scripts/roll-mods/modifiers/maneuvers.js:46, scripts/roll-mods/modifiers/metamagic.js:30, scripts/roll-mods/modifiers/open-hand.js:35, scripts/roll-mods/modifiers/repelling-blast.js:15, scripts/roll-mods/modifiers/sculpt-spells.js:13, scripts/roll-mods/modifiers/stunning-strike.js:17, scripts/roll-mods/modifiers/thorn-whip.js:11, scripts/roll-mods/modifiers/thunder-pulse.js:12
- `ready` ×9: scripts/roll-mods/modifiers/arcane-ward.js:311, scripts/roll-mods/modifiers/declared-reactions.js:30, scripts/roll-mods/modifiers/defensive-duelist.js:114, scripts/roll-mods/modifiers/divination-adept.js:86, scripts/roll-mods/modifiers/gathered-whispers.js:100, scripts/roll-mods/modifiers/guided-strike.js:19, scripts/roll-mods/modifiers/restore-balance.js:17, scripts/roll-mods/modifiers/runic-shield.js:80, scripts/roll-mods/modifiers/sentinel-at-deaths-door.js:102
- `onUseActivity` ×8: scripts/roll-mods/modifiers/aimed-attacks.js:12, scripts/roll-mods/modifiers/declared-reactions.js:107, scripts/roll-mods/modifiers/feature-marks.js:138, scripts/roll-mods/modifiers/flurry-of-blows.js:54, scripts/roll-mods/modifiers/lay-on-hands.js:40, scripts/roll-mods/modifiers/slot-recovery.js:130, scripts/roll-mods/modifiers/strike-dice.js:350, scripts/roll-mods/save-moves.js:49
- `onSaveMessage` ×6: scripts/roll-mods/modifiers/arcane-shot.js:240, scripts/roll-mods/modifiers/maneuvers.js:444, scripts/roll-mods/modifiers/open-hand.js:262, scripts/roll-mods/modifiers/stunning-strike.js:136, scripts/roll-mods/save-moves.js:92, scripts/roll-mods/smite-spells.js:700
- `warn` ×6: scripts/roll-mods/modifiers/curving-shot.js:15, scripts/roll-mods/modifiers/declared-reactions.js:48, scripts/roll-mods/modifiers/feature-marks.js:38, scripts/roll-mods/modifiers/gathered-swarm.js:21, scripts/roll-mods/modifiers/lay-on-hands.js:20, scripts/roll-mods/modifiers/slot-recovery.js:53
- `saveActivity` ×5: scripts/roll-mods/modifiers/arcane-shot.js:55, scripts/roll-mods/modifiers/flustering-strike.js:16, scripts/roll-mods/modifiers/heat-metal.js:114, scripts/roll-mods/modifiers/maneuvers.js:74, scripts/roll-mods/modifiers/stunning-strike.js:21
- `openEntry` ×5: scripts/roll-mods/modifiers/arcane-shot.js:81, scripts/roll-mods/modifiers/maneuvers.js:109, scripts/roll-mods/modifiers/open-hand.js:61, scripts/roll-mods/modifiers/stunning-strike.js:106, scripts/roll-mods/smite-spells.js:584
- `applyOutcome` ×5: scripts/roll-mods/modifiers/arcane-shot.js:186, scripts/roll-mods/modifiers/maneuvers.js:281, scripts/roll-mods/modifiers/open-hand.js:222, scripts/roll-mods/modifiers/stunning-strike.js:164, scripts/roll-mods/smite-spells.js:531
- `onPreApplyDamage` ×4: scripts/roll-mods/guardian-of-faith.js:38, scripts/roll-mods/modifiers/arcane-ward.js:125, scripts/roll-mods/modifiers/rage-upkeep.js:88, scripts/roll-mods/smite-spells.js:841
- `retract` ×4: scripts/roll-mods/modifiers/arcane-shot.js:269, scripts/roll-mods/modifiers/maneuvers.js:485, scripts/roll-mods/modifiers/open-hand.js:304, scripts/roll-mods/smite-spells.js:766
- `taken` ×4: scripts/roll-mods/modifiers/countercharm.js:90, scripts/roll-mods/modifiers/divination-adept.js:93, scripts/roll-mods/modifiers/runic-shield.js:87, scripts/roll-mods/modifiers/sentinel-at-deaths-door.js:109
- `tooltip` ×4: scripts/roll-mods/modifiers/cutting-words.js:117, scripts/roll-mods/modifiers/defensive-duelist.js:105, scripts/roll-mods/modifiers/gathered-whispers.js:85, scripts/roll-mods/modifiers/parry.js:90
- `checkUse` ×4: scripts/roll-mods/modifiers/declared-reactions.js:82, scripts/roll-mods/modifiers/feature-marks.js:115, scripts/roll-mods/modifiers/lay-on-hands.js:31, scripts/roll-mods/modifiers/slot-recovery.js:115
- `onSaveUpdate` ×4: scripts/roll-mods/modifiers/maneuvers.js:509, scripts/roll-mods/modifiers/open-hand.js:330, scripts/roll-mods/save-moves.js:148, scripts/roll-mods/smite-spells.js:797
- `onTurnChange` ×3: scripts/roll-mods/aura-marker.js:374, scripts/roll-mods/instant-areas.js:41, scripts/roll-mods/turn-prompts.js:145
- `onPreCreateEffect` ×3: scripts/roll-mods/aura-marker.js:466, scripts/roll-mods/marks.js:269, scripts/roll-mods/modifiers/heat-metal.js:222
- `onDeleteEffect` ×3: scripts/roll-mods/concentration-regions.js:32, scripts/roll-mods/marks.js:306, scripts/roll-mods/modifiers/heat-metal.js:232
- `onApplyDamage` ×3: scripts/roll-mods/damage-prompts.js:92, scripts/roll-mods/guardian-of-faith.js:45, scripts/roll-mods/modifiers/arcane-ward.js:148
- `identifierOf` ×3: scripts/roll-mods/guardian-of-faith.js:21, scripts/roll-mods/move-damage.js:181, scripts/roll-mods/turn-prompts.js:212
- `onActorUpdate` ×3: scripts/roll-mods/guardian-of-faith.js:57, scripts/roll-mods/modifiers/great-weapon-master.js:124, scripts/roll-mods/smite-spells.js:861
- `castCard` ×3: scripts/roll-mods/instant-areas.js:72, scripts/roll-mods/modifiers/shield.js:286, scripts/roll-mods/spared.js:16
- `usedBy` ×3: scripts/roll-mods/marks.js:127, scripts/roll-mods/modifiers/mirror-image.js:45, scripts/roll-mods/modifiers/repulsion-shield.js:39
- `startSave` ×3: scripts/roll-mods/modifiers/arcane-shot.js:171, scripts/roll-mods/modifiers/maneuvers.js:262, scripts/roll-mods/smite-spells.js:431
- `onCast` ×3: scripts/roll-mods/modifiers/arcane-ward.js:224, scripts/roll-mods/modifiers/retaliation.js:177, scripts/roll-mods/modifiers/wild-magic.js:113
- `make` ×3: scripts/roll-mods/modifiers/bonus-reactions.js:19, scripts/roll-mods/modifiers/retaliation.js:119, scripts/roll-mods/modifiers/strike-dice.js:373
- `targetUuids` ×3: scripts/roll-mods/modifiers/cunning-strike.js:183, scripts/roll-mods/modifiers/heat-metal.js:119, scripts/roll-mods/turn-prompts.js:590
- `applyEffect` ×3: scripts/roll-mods/modifiers/cunning-strike.js:252, scripts/roll-mods/modifiers/heat-metal.js:182, scripts/roll-mods/modifiers/shield.js:258
- `placeEffect` ×3: scripts/roll-mods/modifiers/defensive-duelist.js:140, scripts/roll-mods/modifiers/stunning-strike.js:184, scripts/roll-mods/modifiers/weapon-masteries.js:614
- `changesOf` ×2: scripts/roll-mods/ac5e-flags.js:87, scripts/roll-mods/modifiers/mirror-image.js:14
- `signed` ×2: scripts/roll-mods/advantage.js:1022, scripts/roll-mods/aura-marker.js:118
- `immune` ×2: scripts/roll-mods/aura-marker.js:69, scripts/roll-mods/modifiers/rage-upkeep.js:45
- `wardOn` ×2: scripts/roll-mods/aura-marker.js:90, scripts/roll-mods/damage-prompts.js:331
- `syncMarker` ×2: scripts/roll-mods/aura-marker.js:220, scripts/roll-mods/modifiers/arcane-ward.js:260
- `onItemChange` ×2: scripts/roll-mods/aura-marker.js:453, scripts/roll-mods/modifiers/arcane-ward.js:293
- `knownMiss` ×2: scripts/roll-mods/damage-bonus.js:57, scripts/roll-mods/modifiers/declared-reactions.js:219
- `concentratingOn` ×2: scripts/roll-mods/damage-bonus.js:125, scripts/roll-mods/turn-prompts.js:203
- `usedThisTurn` ×2: scripts/roll-mods/damage-bonus.js:180, scripts/roll-mods/modifiers/sneak-attack.js:96
- `typeLabel` ×2: scripts/roll-mods/damage-dice.js:306, scripts/roll-mods/modifiers/metamagic.js:135
- `noteDamage` ×2: scripts/roll-mods/damage-prompts.js:75, scripts/roll-mods/modifiers/mage-slayer.js:106
- `noteDrop` ×2: scripts/roll-mods/damage-prompts.js:120, scripts/roll-mods/modifiers/heat-metal.js:247
- `tokenOf` ×2: scripts/roll-mods/damage-prompts.js:219, scripts/roll-mods/modifiers/arcane-ward.js:75
- `postPrompt` ×2: scripts/roll-mods/damage-prompts.js:231, scripts/roll-mods/turn-prompts.js:610
- `usesLeft` ×2: scripts/roll-mods/damage-prompts.js:442, scripts/roll-mods/modifiers/arcane-shot.js:51
- `spendUse` ×2: scripts/roll-mods/damage-prompts.js:446, scripts/roll-mods/modifiers/strike-dice.js:275
- `barbarianLevel` ×2: scripts/roll-mods/damage-prompts.js:553, scripts/roll-mods/modifiers/brutal-strike.js:32
- `panelOn` ×2: scripts/roll-mods/engine.js:216, scripts/token-hud.js:37
- `aimedAt` ×2: scripts/roll-mods/guardian-of-faith.js:69, scripts/roll-mods/marks.js:161
- `parseDice` ×2: scripts/roll-mods/hit-dice.js:16, scripts/roll-mods/modifiers/cunning-strike.js:88
- `combatantsOf` ×2: scripts/roll-mods/initiative-groups.js:56, scripts/roll-mods/initiative-swap.js:16
- `drawTracker` ×2: scripts/roll-mods/initiative-groups.js:487, scripts/roll-mods/initiative-swap.js:64
- `onCreate` ×2: scripts/roll-mods/initiative-groups.js:578, scripts/roll-mods/modifiers/rage-upkeep.js:172
- `refreshCards` ×2: scripts/roll-mods/instant-areas.js:134, scripts/roll-mods/modifiers/firearm-reload.js:205
- `sameActor` ×2: scripts/roll-mods/marks.js:131, scripts/roll-mods/modifiers/feature-marks.js:34
- `messageTarget` ×2: scripts/roll-mods/modifiers/aimed-attacks.js:73, scripts/roll-mods/modifiers/feature-marks.js:239
- `spendOwn` ×2: scripts/roll-mods/modifiers/arcane-ward.js:164, scripts/roll-mods/modifiers/lucky.js:48
- `victims` ×2: scripts/roll-mods/modifiers/arcane-ward.js:304, scripts/roll-mods/modifiers/sentinel-at-deaths-door.js:89
- `text` ×2: scripts/roll-mods/modifiers/charger.js:18, scripts/token-hud.js:45
- `visiblyPassed` ×2: scripts/roll-mods/modifiers/countercharm.js:95, scripts/roll-mods/rolls.js:131
- `sizeIndex` ×2: scripts/roll-mods/modifiers/damage-type-feats.js:39, scripts/roll-mods/turn-prompts.js:501
- `keyFor` ×2: scripts/roll-mods/modifiers/declared-reactions.js:24, scripts/roll-mods/modifiers/feature-marks.js:29
- ... and 15 more (see --json)

## Near-duplicate function bodies (47)

Bodies of 60+ tokens sharing 50%+ of their 4-token runs, variable names ignored.

- 9 alike, 172 lines (53%+): `findSources` scripts/roll-mods/modifiers/combat-inspiration.js:37-61; `findSources` scripts/roll-mods/modifiers/defensive-duelist.js:25-45; `findSources` scripts/roll-mods/modifiers/gathered-whispers.js:22-38; `findSources` scripts/roll-mods/modifiers/lucky.js:115-129; `findSources` scripts/roll-mods/modifiers/mirror-image.js:67-84; `findSources` scripts/roll-mods/modifiers/parry.js:26-46; `findSources` scripts/roll-mods/modifiers/repulsion-shield.js:77-92; `findSources` scripts/roll-mods/modifiers/retaliation.js:131-150; `findSources` scripts/roll-mods/modifiers/shield.js:26-44
- 5 alike, 157 lines (50%+): `onSaveMessage` scripts/roll-mods/modifiers/arcane-shot.js:240-264; `onSaveMessage` scripts/roll-mods/modifiers/maneuvers.js:444-476; `onSaveMessage` scripts/roll-mods/modifiers/open-hand.js:262-295; `onSaveMessage` scripts/roll-mods/modifiers/stunning-strike.js:136-161; `onSaveMessage` scripts/roll-mods/smite-spells.js:700-738
- 4 alike, 97 lines (52%+): `use` scripts/roll-mods/modifiers/maneuvers.js:541-559; `use` scripts/roll-mods/modifiers/peerless-skill.js:34-60; `use` scripts/roll-mods/modifiers/precision-attack.js:38-66; `use` scripts/roll-mods/modifiers/tactical-mind.js:28-49
- 5 alike, 76 lines (52%+): `findSources` scripts/roll-mods/modifiers/bonus-reactions.js:32-47; `findSources` scripts/roll-mods/modifiers/countercharm.js:24-40; `findSources` scripts/roll-mods/modifiers/divination-adept.js:22-33; `findSources` scripts/roll-mods/modifiers/guided-strike.js:50-66; `findSources` scripts/roll-mods/modifiers/restore-balance.js:82-95
- 4 alike, 69 lines (53%+): `onUseActivity` scripts/roll-mods/modifiers/aimed-attacks.js:12-33; `placeStudied` scripts/roll-mods/modifiers/aimed-attacks.js:47-61; `placeStruck` scripts/roll-mods/modifiers/feature-marks.js:211-224; `onUseActivity` scripts/roll-mods/modifiers/strike-dice.js:350-367
- 3 alike, 67 lines (54%+): `createMark` scripts/roll-mods/modifiers/declared-reactions.js:57-79; `createFeatureMark` scripts/roll-mods/modifiers/feature-marks.js:71-93; `placeReckless` scripts/roll-mods/modifiers/reckless-attack.js:56-76
- 3 alike, 66 lines (53%+): `apply` scripts/roll-mods/modifiers/parry.js:49-69; `coverEarlierAttack` scripts/roll-mods/modifiers/shield.js:166-183; `apply` scripts/roll-mods/modifiers/shield.js:71-97
- 3 alike, 65 lines (57%+): `retract` scripts/roll-mods/modifiers/arcane-shot.js:269-287; `retract` scripts/roll-mods/modifiers/maneuvers.js:485-506; `retract` scripts/roll-mods/modifiers/open-hand.js:304-327
- 3 alike, 53 lines (57%+): `findSource` scripts/roll-mods/modifiers/peerless-skill.js:16-32; `findSource` scripts/roll-mods/modifiers/precision-attack.js:15-36; `findSource` scripts/roll-mods/modifiers/tactical-mind.js:13-26
- 3 alike, 51 lines (50%+): `findSources` scripts/roll-mods/modifiers/arcane-ward.js:339-350; `findSources` scripts/roll-mods/modifiers/runic-shield.js:23-43; `findSources` scripts/roll-mods/modifiers/sentinel-at-deaths-door.js:27-44
- 2 alike, 51 lines (89%+): `pushFor` scripts/roll-mods/modifiers/repelling-blast.js:98-123; `pullFor` scripts/roll-mods/modifiers/thorn-whip.js:77-101
- 2 alike, 49 lines (55%+): `applyEffect` scripts/roll-mods/modifiers/heat-metal.js:182-208; `applyEffect` scripts/roll-mods/modifiers/shield.js:258-279
- 2 alike, 47 lines (60%+): `use` scripts/roll-mods/modifiers/flustering-strike.js:35-48; `use` scripts/roll-mods/modifiers/stunning-strike.js:60-92
- 3 alike, 43 lines (60%+): `use` scripts/roll-mods/modifiers/repelling-blast.js:47-62; `use` scripts/roll-mods/modifiers/thorn-whip.js:31-42; `use` scripts/roll-mods/modifiers/weapon-masteries.js:401-415
- 5 alike, 39 lines (51%+): `initDropPrompts` scripts/roll-mods/damage-prompts.js:54-63; `initGuardianOfFaith` scripts/roll-mods/guardian-of-faith.js:14-19; `initRageUpkeep` scripts/roll-mods/modifiers/rage-upkeep.js:188-194; `initSmiteSpells` scripts/roll-mods/smite-spells.js:979-986; `initTurnPrompts` scripts/roll-mods/turn-prompts.js:127-134
- 2 alike, 38 lines (54%+): `checkUse` scripts/roll-mods/modifiers/declared-reactions.js:82-104; `checkUse` scripts/roll-mods/modifiers/feature-marks.js:115-129
- 6 alike, 37 lines (53%+): `use` scripts/roll-mods/modifiers/cold-caster.js:37-43; `refund` scripts/roll-mods/modifiers/repelling-blast.js:69-73; `refund` scripts/roll-mods/modifiers/thorn-whip.js:49-53; `use` scripts/roll-mods/modifiers/thunder-pulse.js:34-40; `askUndo` scripts/roll-mods/modifiers/weapon-masteries.js:108-114; `undoReaction` scripts/roll-mods/reactions.js:270-275
- 4 alike, 36 lines (63%+): `findSource` scripts/roll-mods/modifiers/weapon-masteries.js:225-233; `findSource` scripts/roll-mods/modifiers/weapon-masteries.js:269-279; `findSource` scripts/roll-mods/modifiers/weapon-masteries.js:352-359; `findSource` scripts/roll-mods/modifiers/weapon-masteries.js:391-398
- 5 alike, 33 lines (80%+): `usedTooltip` scripts/roll-mods/modifiers/combat-inspiration.js:101-106; `tooltip` scripts/roll-mods/modifiers/defensive-duelist.js:105-111; `tooltip` scripts/roll-mods/modifiers/gathered-whispers.js:85-91; `tooltip` scripts/roll-mods/modifiers/parry.js:90-96; `usedTooltip` scripts/roll-mods/modifiers/shield.js:119-124
- 2 alike, 33 lines (54%+): `onUseActivity` scripts/roll-mods/modifiers/declared-reactions.js:107-124; `onUseActivity` scripts/roll-mods/modifiers/feature-marks.js:138-152
- 6 alike, 32 lines (53%+): `usedTooltip` scripts/roll-mods/modifiers/bardic-inspiration.js:34-37; `usedTooltip` scripts/roll-mods/modifiers/cunning-strike.js:77-84; `tooltip` scripts/roll-mods/modifiers/cutting-words.js:117-122; `usedTooltip` scripts/roll-mods/modifiers/maneuvers.js:561-564; `usedTooltip` scripts/roll-mods/modifiers/peerless-skill.js:71-74; `usedTooltip` scripts/roll-mods/modifiers/sneak-attack.js:38-43
- 6 alike, 32 lines (51%+): `findSource` scripts/roll-mods/modifiers/cold-caster.js:31-35; `findSource` scripts/roll-mods/modifiers/gathered-swarm.js:32-37; `findSource` scripts/roll-mods/modifiers/repelling-blast.js:40-44; `findSource` scripts/roll-mods/modifiers/savage-attacker.js:17-22; `findSource` scripts/roll-mods/modifiers/thorn-whip.js:25-29; `findSource` scripts/roll-mods/modifiers/thunder-pulse.js:28-32
- 2 alike, 29 lines (62%+): `use` scripts/roll-mods/modifiers/divine-smite.js:28-46; `use` scripts/roll-mods/modifiers/strike-spells.js:23-32
- 2 alike, 29 lines (52%+): `untilTurnEnds` scripts/roll-mods/modifiers/feature-marks.js:52-64; `untilYourNextTurn` scripts/roll-mods/modifiers/weapon-masteries.js:902-917
- 2 alike, 28 lines (58%+): `use` scripts/roll-mods/modifiers/flurry-of-blows.js:92-105; `use` scripts/roll-mods/modifiers/multi-ray.js:33-46
- 2 alike, 25 lines (51%+): `nearbyWith` scripts/roll-mods/modifiers/declared-reactions.js:153-162; `reactorsNear` scripts/roll-mods/reactions.js:107-121
- 2 alike, 24 lines (60%+): `expireGroupEffects` scripts/roll-mods/initiative-groups.js:246-257; `onTurnChange` scripts/roll-mods/turn-prompts.js:145-156
- 2 alike, 22 lines (72%+): `startSave` scripts/roll-mods/modifiers/arcane-shot.js:171-179; `startSave` scripts/roll-mods/modifiers/maneuvers.js:262-274
- 2 alike, 22 lines (100%+): `refund` scripts/roll-mods/modifiers/mage-slayer.js:58-68; `refund` scripts/roll-mods/modifiers/stroke-of-luck.js:48-58
- 2 alike, 21 lines (59%+): `usedTooltip` scripts/roll-mods/modifiers/arcane-shot.js:139-147; `usedTooltip` scripts/roll-mods/modifiers/maneuvers.js:216-227
- 2 alike, 20 lines (50%+): `onActorUpdate` scripts/roll-mods/guardian-of-faith.js:57-67; `onActorUpdate` scripts/roll-mods/smite-spells.js:861-869
- 2 alike, 19 lines (57%+): `pickPushDistance` scripts/roll-mods/modifiers/weapon-masteries.js:133-142; `pickWay` scripts/roll-mods/save-moves.js:34-42
- 2 alike, 18 lines (56%+): `findSource` scripts/roll-mods/modifiers/chromatic-orb.js:14-23; `findSource` scripts/roll-mods/modifiers/heat-metal.js:29-36
- 4 alike, 18 lines (58%+): `usedTooltip` scripts/roll-mods/modifiers/declared-reactions.js:327-330; `usedTooltip` scripts/roll-mods/modifiers/divination-adept.js:74-79; `lateTooltip` scripts/roll-mods/modifiers/lucky.js:67-70; `usedTooltip` scripts/roll-mods/modifiers/reckless-attack.js:116-119
- 2 alike, 18 lines (50%+): `findSource` scripts/roll-mods/modifiers/mark-and-hex.js:18-25; `findSource` scripts/roll-mods/modifiers/mark-and-hex.js:103-112
- 2 alike, 17 lines (55%+): `castCard` scripts/roll-mods/instant-areas.js:72-79; `latestShotWith` scripts/roll-mods/modifiers/firearm-reload.js:47-55
- 3 alike, 17 lines (56%+): `usedTooltip` scripts/roll-mods/modifiers/damage-type-feats.js:221-226; `usedTooltip` scripts/roll-mods/modifiers/open-hand.js:122-127; `usedTooltip` scripts/roll-mods/modifiers/stunning-strike.js:94-98
- 2 alike, 15 lines (55%+): `findSource` scripts/roll-mods/modifiers/d20-add-ons.js:25-32; `findSource` scripts/roll-mods/modifiers/d20-add-ons.js:131-137
- 2 alike, 15 lines (85%+): `withRollLock` scripts/roll-mods/rolls.js:197-204; `queued` scripts/roll-mods/save-moves.js:84-90
- 2 alike, 14 lines (66%+): `findSource` scripts/roll-mods/modifiers/aimed-attacks.js:88-94; `findSource` scripts/roll-mods/modifiers/feature-marks.js:254-260
- 2 alike, 14 lines (80%+): `use` scripts/roll-mods/modifiers/aimed-attacks.js:96-102; `use` scripts/roll-mods/modifiers/feature-marks.js:262-268
- 2 alike, 14 lines (56%+): `findSource` scripts/roll-mods/modifiers/flustering-strike.js:28-33; `findSource` scripts/roll-mods/modifiers/stunning-strike.js:51-58
- 2 alike, 12 lines (61%+): `markConcentration` scripts/roll-mods/concentration-regions.js:14-19; `markCard` scripts/roll-mods/instant-areas.js:64-69
- 2 alike, 12 lines (100%+): `messageTarget` scripts/roll-mods/modifiers/aimed-attacks.js:73-78; `messageTarget` scripts/roll-mods/modifiers/feature-marks.js:239-244
- 2 alike, 12 lines (79%+): `spendTides` scripts/roll-mods/modifiers/d20-add-ons.js:161-166; `spendOwn` scripts/roll-mods/modifiers/lucky.js:48-53
- 2 alike, 9 lines (79%+): `victims` scripts/roll-mods/modifiers/arcane-ward.js:304-308; `victims` scripts/roll-mods/modifiers/sentinel-at-deaths-door.js:89-92
- 2 alike, 8 lines (100%+): `usedTooltip` scripts/roll-mods/modifiers/repelling-blast.js:64-67; `usedTooltip` scripts/roll-mods/modifiers/thorn-whip.js:44-47

## Direct prototype assignment (3)

- scripts/roll-mods/initiative-groups.js:144  `prototype._sortCombatants = sort;`
- scripts/roll-mods/initiative-groups.js:161  `prototype.resetAll = resetAll;`
- scripts/roll-mods/initiative-groups.js:272  `prototype._manageTurnEvents = manage;`

## libWrapper registrations outside one file (0)

0 registration(s) in 0 file(s).


## Underscore (private) member used with no comment nearby (2)

4 use(s) of underscore members on other objects in total (not counted: _id, _stats, _source, and 3 underscore name(s) this module defines itself).

- scripts/roll-mods/initiative-groups.js:144  `prototype._sortCombatants = sort;`
- scripts/roll-mods/initiative-groups.js:272  `prototype._manageTurnEvents = manage;`

## Writes to an evaluated roll's internals (6)

14 write(s) in 4 file(s); 8 are in rolls.js, the one file allowed to hold them.

- scripts/roll-mods/advantage.js:961  `if (dc !== null && roll.total >= dc) roll._total = dc - 1;`
- scripts/roll-mods/advantage.js:971  `roll._total = dc;`
- scripts/roll-mods/modifiers/damage-type-feats.js:119  `roll._total = roll.total - die.value + value;`
- scripts/roll-mods/modifiers/damage-type-feats.js:120  `roll._evaluated = true;`
- scripts/roll-mods/modifiers/metamagic.js:234  `roll._total = roll.total + change;`
- scripts/roll-mods/modifiers/metamagic.js:235  `roll._evaluated = true;`

## GM-side action whose handler reaches no permission check (2)

43 GM-side action(s) in 28 file(s). An action passes when its handler, or a function it calls (three levels deep), calls one of: testUserPermission, isOwner, canUserModify; or when its table entry declares `requires:`. Passing means a check exists, not that it covers every target: read each handler once. Skipped as a dispatcher, not an action: scripts/socket.js:17.

- scripts/roll-mods/ac5e-flags.js:182  "ac5eOnce"
- scripts/roll-mods/marks.js:321  "markUsed"

## More than 12 GM-side actions, or registered in more than one file (28)

Actions and the check each reaches: "ac5eOnce" (none); "dropReport" (testUserPermission); "dropPrompt" (mayPress → testUserPermission); "initiativeSwap" (testUserPermission); "clearInstantArea" (ownSpeaker → testUserPermission); "markUsed" (none); "arcaneShotSave" (ownSpeaker → testUserPermission); "projectedWardSpend" (testUserPermission); "brutalStrike" (ownSpeaker → testUserPermission); "brutalUndo" (ownSpeaker → testUserPermission); "charger" (ownSpeaker → testUserPermission); "chargerUndo" (ownSpeaker → testUserPermission); "coldCaster" (ownSpeaker → testUserPermission); "cunningStrikeSave" (ownSpeaker → testUserPermission); "damageFeat" (ownSpeaker → testUserPermission); "damageFeatUndo" (ownSpeaker → testUserPermission); "declaredMark" (testUserPermission); "eldritchSmiteProne" (ownSpeaker → testUserPermission); "eldritchSmiteUndo" (ownSpeaker → testUserPermission); "featureMark" (testUserPermission); "heatMetalSave" (testUserPermission); "heroicInspiration" (ownSpeaker → testUserPermission); "layOnHandsPoison" (testUserPermission); "maneuverSave" (openRequest → ownSpeaker → testUserPermission); "maneuverMark" (openRequest → ownSpeaker → testUserPermission); "maneuverSweep" (openRequest → ownSpeaker → testUserPermission); "openHandAddle" (request → ownSpeaker → testUserPermission); "openHandSave" (request → ownSpeaker → testUserPermission); "openHandUndo" (ownSpeaker → testUserPermission); "repellingBlast" (pushFor → ownSpeaker → testUserPermission); "repellingUndo" (ownSpeaker → testUserPermission); "stunningStrikeSave" (ownSpeaker → testUserPermission); "thornWhip" (pullFor → ownSpeaker → testUserPermission); "thornWhipUndo" (ownSpeaker → testUserPermission); "thunderPulse" (ownSpeaker → testUserPermission); "mastery" (checkRequest → ownSpeaker → testUserPermission); "masteryUndo" (ownSpeaker → testUserPermission); "reaction" (mayReactWith → testUserPermission); "reactionUndo" (mayReactWith → testUserPermission); "smiteEffect" (openRequest → ownSpeaker → testUserPermission); "smiteSave" (openRequest → ownSpeaker → testUserPermission); "smiteAreaSaves" (openRequest → ownSpeaker → testUserPermission); "turnPrompt" (mayPress → testUserPermission).

- scripts/roll-mods/ac5e-flags.js (1)
- scripts/roll-mods/damage-prompts.js (2)
- scripts/roll-mods/initiative-swap.js (1)
- scripts/roll-mods/instant-areas.js (1)
- scripts/roll-mods/marks.js (1)
- scripts/roll-mods/modifiers/arcane-shot.js (1)
- scripts/roll-mods/modifiers/arcane-ward.js (1)
- scripts/roll-mods/modifiers/brutal-strike.js (2)
- scripts/roll-mods/modifiers/charger.js (2)
- scripts/roll-mods/modifiers/cold-caster.js (1)
- scripts/roll-mods/modifiers/cunning-strike.js (1)
- scripts/roll-mods/modifiers/damage-type-feats.js (2)
- scripts/roll-mods/modifiers/declared-reactions.js (1)
- scripts/roll-mods/modifiers/eldritch-smite.js (2)
- scripts/roll-mods/modifiers/feature-marks.js (1)
- scripts/roll-mods/modifiers/heat-metal.js (1)
- scripts/roll-mods/modifiers/heroic-inspiration.js (1)
- scripts/roll-mods/modifiers/lay-on-hands.js (1)
- scripts/roll-mods/modifiers/maneuvers.js (3)
- scripts/roll-mods/modifiers/open-hand.js (3)
- scripts/roll-mods/modifiers/repelling-blast.js (2)
- scripts/roll-mods/modifiers/stunning-strike.js (1)
- scripts/roll-mods/modifiers/thorn-whip.js (2)
- scripts/roll-mods/modifiers/thunder-pulse.js (1)
- scripts/roll-mods/modifiers/weapon-masteries.js (2)
- scripts/roll-mods/reactions.js (2)
- scripts/roll-mods/smite-spells.js (3)
- scripts/roll-mods/turn-prompts.js (1)

## `if (!game.user.isGM) return` guard (runs on every connected GM) (10)

26 use(s) of game.user.isGM against 49 of activeGM.

- scripts/roll-mods/guardian-of-faith.js:126  `if (!game.user.isGM) return;`
- scripts/roll-mods/initiative-groups.js:122  `if (!game.user.isGM) return false;`
- scripts/roll-mods/initiative-groups.js:166  `if (!game.user.isGM || !combat) return;`
- scripts/roll-mods/modifiers/declared-reactions.js:170  `if (!game.user?.isGM || !attacker || !token) return [];`
- scripts/roll-mods/modifiers/declared-reactions.js:198  `if (!game.user?.isGM) return;`
- scripts/roll-mods/modifiers/restore-balance.js:56  `if (!game.user?.isGM) return;`
- scripts/roll-mods/modifiers/weapon-masteries.js:863  `if (!game.user.isGM) return;`
- scripts/roll-mods/smite-spells.js:904  `if (!game.user.isGM) return;`
- scripts/settings-menu.js:239  `if (!game.user.isGM) return 0;`
- scripts/token-hud.js:208  `if (!game.user.isGM || !setting("statusPanelEnabled")) return;`

## setTimeout / setInterval (12)

- scripts/roll-mods/advantage.js:879  `setTimeout(() => {`
- scripts/roll-mods/area-targets.js:48  `pending = setTimeout(() => {`
- scripts/roll-mods/damage-prompts.js:138  `if (!drops.has(uuid)) await new Promise(resolve => setTimeout(resolve, 250));`
- scripts/roll-mods/guardian-of-faith.js:41  `setTimeout(() => trayApplying.delete(actor.uuid), 5000);`
- scripts/roll-mods/marks.js:313  `setTimeout(() => {`
- scripts/roll-mods/modifiers/arcane-ward.js:64  `setTimeout(() => release(item.uuid, hold), 5000);`
- scripts/roll-mods/modifiers/arcane-ward.js:428  `Hooks.once("ready", () => { quiet(); setTimeout(quiet, 5000); });`
- scripts/roll-mods/rolls.js:162  `const wait = new Promise(resolve => { timer = setTimeout(resolve, 4000); });`
- scripts/roll-mods/smite-spells.js:845  `setTimeout(() => trayApplying.delete(actor.uuid), 5000);`
- scripts/util.js:40  `setTimeout(() => { logCopy = null; }, 0);`
- scripts/util.js:203  `watch = setInterval(() => { if (!box.isConnected) finish(null); }, 500);`
- scripts/util.js:228  `setTimeout(show, 200);`

## More than one listener on a hook name (25)

- `createChatMessage` ×19: scripts/roll-mods/area-targets.js, scripts/roll-mods/damage-bonus.js, scripts/roll-mods/modifiers/arcane-shot.js, scripts/roll-mods/modifiers/cold-caster.js, scripts/roll-mods/modifiers/damage-type-feats.js, scripts/roll-mods/modifiers/feature-marks.js, scripts/roll-mods/modifiers/firearm-reload.js, scripts/roll-mods/modifiers/heat-metal.js, scripts/roll-mods/modifiers/maneuvers.js, scripts/roll-mods/modifiers/metamagic.js, scripts/roll-mods/modifiers/open-hand.js, scripts/roll-mods/modifiers/repulsion-shield.js, scripts/roll-mods/modifiers/retaliation.js, scripts/roll-mods/modifiers/stunning-strike.js, scripts/roll-mods/modifiers/weapon-masteries.js, scripts/roll-mods/save-moves.js, scripts/roll-mods/smite-spells.js, scripts/roll-mods/turn-prompts.js, scripts/util.js
- `ready` ×14: scripts/main.js, scripts/roll-mods/advantage.js, scripts/roll-mods/aura-marker.js, scripts/roll-mods/card-rolls.js, scripts/roll-mods/engine.js, scripts/roll-mods/modifiers/arcane-ward.js, scripts/roll-mods/modifiers/feature-marks.js, scripts/roll-mods/move-damage.js, scripts/token-hud.js
- `updateChatMessage` ×12: scripts/roll-mods/damage-bonus.js, scripts/roll-mods/modifiers/arcane-shot.js, scripts/roll-mods/modifiers/damage-type-feats.js, scripts/roll-mods/modifiers/feature-marks.js, scripts/roll-mods/modifiers/maneuvers.js, scripts/roll-mods/modifiers/metamagic.js, scripts/roll-mods/modifiers/open-hand.js, scripts/roll-mods/modifiers/repulsion-shield.js, scripts/roll-mods/modifiers/retaliation.js, scripts/roll-mods/save-moves.js, scripts/roll-mods/smite-spells.js, scripts/roll-mods/turn-prompts.js
- `dnd5e.postUseActivity` ×12: scripts/roll-mods/marks.js, scripts/roll-mods/modifiers/aimed-attacks.js, scripts/roll-mods/modifiers/arcane-ward.js, scripts/roll-mods/modifiers/declared-reactions.js, scripts/roll-mods/modifiers/feature-marks.js, scripts/roll-mods/modifiers/flurry-of-blows.js, scripts/roll-mods/modifiers/lay-on-hands.js, scripts/roll-mods/modifiers/retaliation.js, scripts/roll-mods/modifiers/slot-recovery.js, scripts/roll-mods/modifiers/strike-dice.js, scripts/roll-mods/modifiers/wild-magic.js, scripts/roll-mods/save-moves.js
- `updateActor` ×8: scripts/roll-mods/aura-marker.js, scripts/roll-mods/damage-prompts.js, scripts/roll-mods/guardian-of-faith.js, scripts/roll-mods/modifiers/great-weapon-master.js, scripts/roll-mods/modifiers/retaliation.js, scripts/roll-mods/smite-spells.js
- `dnd5e.preApplyDamage` ×7: scripts/roll-mods/damage-prompts.js, scripts/roll-mods/guardian-of-faith.js, scripts/roll-mods/modifiers/arcane-ward.js, scripts/roll-mods/modifiers/mage-slayer.js, scripts/roll-mods/modifiers/rage-upkeep.js, scripts/roll-mods/smite-spells.js
- `combatTurnChange` ×5: scripts/roll-mods/area-targets.js, scripts/roll-mods/aura-marker.js, scripts/roll-mods/initiative-groups.js, scripts/roll-mods/instant-areas.js, scripts/roll-mods/turn-prompts.js
- `dnd5e.applyDamage` ×5: scripts/roll-mods/damage-prompts.js, scripts/roll-mods/guardian-of-faith.js, scripts/roll-mods/modifiers/arcane-ward.js, scripts/roll-mods/modifiers/mage-slayer.js, scripts/roll-mods/smite-spells.js
- `dnd5e.postD20TestRollConfiguration` ×4: scripts/roll-mods/advantage.js, scripts/roll-mods/modifiers/d20-add-ons.js, scripts/roll-mods/modifiers/lucky.js, scripts/roll-mods/modifiers/restore-balance.js
- `deleteActiveEffect` ×4: scripts/roll-mods/concentration-regions.js, scripts/roll-mods/marks.js, scripts/roll-mods/modifiers/heat-metal.js, scripts/roll-mods/modifiers/rage-upkeep.js
- `dnd5e.preUseActivity` ×4: scripts/roll-mods/modifiers/declared-reactions.js, scripts/roll-mods/modifiers/feature-marks.js, scripts/roll-mods/modifiers/lay-on-hands.js, scripts/roll-mods/modifiers/slot-recovery.js
- `createItem` ×3: scripts/roll-mods/aura-marker.js, scripts/roll-mods/damage-dice.js, scripts/roll-mods/feature-options.js
- `createActiveEffect` ×3: scripts/roll-mods/aura-marker.js, scripts/roll-mods/modifiers/rage-upkeep.js, scripts/roll-mods/reactions.js
- `preCreateActiveEffect` ×3: scripts/roll-mods/aura-marker.js, scripts/roll-mods/marks.js, scripts/roll-mods/modifiers/heat-metal.js
- `dnd5e.preCalculateDamage` ×3: scripts/roll-mods/damage-dice.js, scripts/roll-mods/modifiers/evasion.js, scripts/roll-mods/spared.js
- `dnd5e.restCompleted` ×3: scripts/roll-mods/feature-options.js, scripts/roll-mods/modifiers/arcane-ward.js, scripts/roll-mods/modifiers/bonus-reactions.js
- `dnd5e.rollAttackV2` ×2: scripts/roll-mods/advantage.js, scripts/roll-mods/card-rolls.js
- `dnd5e.preRollDamageV2` ×2: scripts/roll-mods/advantage.js, scripts/roll-mods/modifiers/retaliation.js
- `dnd5e.postDamageRollConfiguration` ×2: scripts/roll-mods/advantage.js, scripts/roll-mods/damage-dice.js
- `dnd5e.renderChatMessage` ×2: scripts/roll-mods/aura-marker.js, scripts/roll-mods/engine.js
- `createSetting` ×2: scripts/roll-mods/aura-marker.js, scripts/settings.js
- `dnd5e.createMeasuredTemplate` ×2: scripts/roll-mods/concentration-regions.js, scripts/roll-mods/instant-areas.js
- `renderItemSheet5e` ×2: scripts/roll-mods/damage-dice.js, scripts/roll-mods/feature-options.js
- `renderCombatTracker` ×2: scripts/roll-mods/initiative-groups.js, scripts/roll-mods/initiative-swap.js
- `updateItem` ×2: scripts/roll-mods/modifiers/arcane-ward.js, scripts/roll-mods/modifiers/firearm-reload.js

## Hook registrations spread over many files (56)

159 registration(s) of 57 hook name(s) in 56 file(s).

- scripts/main.js (2)
- scripts/roll-mods/advantage.js (12)
- scripts/roll-mods/area-targets.js (5)
- scripts/roll-mods/aura-marker.js (13)
- scripts/roll-mods/card-rolls.js (3)
- scripts/roll-mods/concentration-regions.js (2)
- scripts/roll-mods/damage-bonus.js (2)
- scripts/roll-mods/damage-dice.js (5)
- scripts/roll-mods/damage-prompts.js (7)
- scripts/roll-mods/engine.js (2)
- scripts/roll-mods/feature-options.js (3)
- scripts/roll-mods/guardian-of-faith.js (3)
- scripts/roll-mods/initiative-groups.js (6)
- scripts/roll-mods/initiative-swap.js (1)
- scripts/roll-mods/instant-areas.js (3)
- scripts/roll-mods/marks.js (3)
- scripts/roll-mods/modifiers/aimed-attacks.js (1)
- scripts/roll-mods/modifiers/arcane-shot.js (2)
- scripts/roll-mods/modifiers/arcane-ward.js (9)
- scripts/roll-mods/modifiers/bonus-reactions.js (1)
- scripts/roll-mods/modifiers/cold-caster.js (1)
- scripts/roll-mods/modifiers/d20-add-ons.js (1)
- scripts/roll-mods/modifiers/damage-type-feats.js (2)
- scripts/roll-mods/modifiers/declared-reactions.js (2)
- scripts/roll-mods/modifiers/evasion.js (1)
- scripts/roll-mods/modifiers/feature-marks.js (6)
- scripts/roll-mods/modifiers/firearm-reload.js (2)
- scripts/roll-mods/modifiers/flurry-of-blows.js (1)
- scripts/roll-mods/modifiers/great-weapon-master.js (1)
- scripts/roll-mods/modifiers/heat-metal.js (3)
- scripts/roll-mods/modifiers/lay-on-hands.js (2)
- scripts/roll-mods/modifiers/lucky.js (1)
- scripts/roll-mods/modifiers/mage-slayer.js (3)
- scripts/roll-mods/modifiers/maneuvers.js (2)
- scripts/roll-mods/modifiers/metamagic.js (2)
- scripts/roll-mods/modifiers/open-hand.js (2)
- scripts/roll-mods/modifiers/rage-upkeep.js (5)
- scripts/roll-mods/modifiers/repulsion-shield.js (2)
- scripts/roll-mods/modifiers/restore-balance.js (1)
- scripts/roll-mods/modifiers/retaliation.js (5)
- scripts/roll-mods/modifiers/slot-recovery.js (2)
- scripts/roll-mods/modifiers/strike-dice.js (1)
- scripts/roll-mods/modifiers/stunning-strike.js (1)
- scripts/roll-mods/modifiers/weapon-masteries.js (1)
- scripts/roll-mods/modifiers/wild-magic.js (1)
- scripts/roll-mods/move-damage.js (2)
- scripts/roll-mods/movement.js (1)
- scripts/roll-mods/reactions.js (1)
- scripts/roll-mods/save-moves.js (3)
- scripts/roll-mods/self-emanations.js (1)
- scripts/roll-mods/smite-spells.js (5)
- scripts/roll-mods/spared.js (1)
- scripts/roll-mods/turn-prompts.js (4)
- scripts/settings.js (1)
- scripts/token-hud.js (3)
- scripts/util.js (1)

## Files over 60 optional chains per 1,000 lines (66)

Whole module: 133 per 1,000 lines (3045 uses). dnd5e is at 33.

- scripts/roll-mods/guardian-of-faith.js: 375 per 1,000 (136 lines)
- scripts/roll-mods/damage-prompts.js: 286 per 1,000 (556 lines)
- scripts/roll-mods/modifiers/flurry-of-blows.js: 232 per 1,000 (112 lines)
- scripts/roll-mods/modifiers/sculpt-spells.js: 216 per 1,000 (102 lines)
- scripts/roll-mods/movement.js: 216 per 1,000 (204 lines)
- scripts/roll-mods/modifiers/rage-upkeep.js: 210 per 1,000 (195 lines)
- scripts/roll-mods/area-targets.js: 209 per 1,000 (115 lines)
- scripts/roll-mods/modifiers/feature-marks.js: 205 per 1,000 (307 lines)
- scripts/roll-mods/modifiers/reckless-attack.js: 198 per 1,000 (121 lines)
- scripts/roll-mods/smite-spells.js: 198 per 1,000 (987 lines)
- scripts/roll-mods/save-moves.js: 195 per 1,000 (174 lines)
- scripts/roll-mods/damage-dice.js: 192 per 1,000 (395 lines)
- scripts/roll-mods/modifiers/heat-metal.js: 191 per 1,000 (262 lines)
- scripts/roll-mods/initiative-swap.js: 187 per 1,000 (123 lines)
- scripts/roll-mods/modifiers/sneak-attack.js: 187 per 1,000 (107 lines)
- scripts/roll-mods/instant-areas.js: 184 per 1,000 (141 lines)
- scripts/roll-mods/turn-prompts.js: 183 per 1,000 (815 lines)
- scripts/roll-mods/damage-bonus.js: 183 per 1,000 (208 lines)
- scripts/roll-mods/modifiers/stunning-strike.js: 183 per 1,000 (219 lines)
- scripts/roll-mods/distance.js: 176 per 1,000 (125 lines)
- scripts/roll-mods/modifiers/evasion.js: 173 per 1,000 (127 lines)
- scripts/roll-mods/marks.js: 172 per 1,000 (326 lines)
- scripts/roll-mods/modifiers/retaliation.js: 168 per 1,000 (256 lines)
- scripts/roll-mods/modifiers/firearm-reload.js: 159 per 1,000 (227 lines)
- scripts/roll-mods/modifiers/wild-magic.js: 159 per 1,000 (164 lines)
- scripts/roll-mods/move-damage.js: 158 per 1,000 (184 lines)
- scripts/roll-mods/modifiers/d20-add-ons.js: 157 per 1,000 (172 lines)
- scripts/roll-mods/modifiers/parry.js: 150 per 1,000 (140 lines)
- scripts/roll-mods/advantage.js: 146 per 1,000 (1302 lines)
- scripts/roll-mods/modifiers/maneuvers.js: 146 per 1,000 (597 lines)
- scripts/roll-mods/modifiers/mirror-image.js: 137 per 1,000 (139 lines)
- scripts/roll-mods/modifiers/open-hand.js: 136 per 1,000 (339 lines)
- scripts/roll-mods/modifiers/lucky.js: 133 per 1,000 (158 lines)
- scripts/roll-mods/modifiers/arcane-shot.js: 132 per 1,000 (296 lines)
- scripts/roll-mods/modifiers/mage-slayer.js: 130 per 1,000 (146 lines)
- scripts/roll-mods/modifiers/strike-dice.js: 130 per 1,000 (431 lines)
- scripts/roll-mods/modifiers/eldritch-smite.js: 126 per 1,000 (174 lines)
- scripts/roll-mods/modifiers/declared-reactions.js: 126 per 1,000 (341 lines)
- scripts/roll-mods/modifiers/great-weapon-master.js: 125 per 1,000 (144 lines)
- scripts/roll-mods/initiative-groups.js: 120 per 1,000 (610 lines)
- scripts/roll-mods/modifiers/brutal-strike.js: 119 per 1,000 (319 lines)
- scripts/roll-mods/modifiers/slot-recovery.js: 118 per 1,000 (161 lines)
- scripts/roll-mods/modifiers/restore-balance.js: 117 per 1,000 (128 lines)
- scripts/roll-mods/reactions.js: 117 per 1,000 (333 lines)
- scripts/roll-mods/modifiers/arcane-ward.js: 113 per 1,000 (441 lines)
- scripts/roll-mods/modifiers/weapon-masteries.js: 113 per 1,000 (918 lines)
- scripts/roll-mods/modifiers/shield.js: 112 per 1,000 (294 lines)
- scripts/roll-mods/modifiers/metamagic.js: 110 per 1,000 (509 lines)
- scripts/roll-mods/modifiers/aimed-attacks.js: 107 per 1,000 (112 lines)
- scripts/roll-mods/modifiers/cutting-words.js: 100 per 1,000 (160 lines)
- scripts/token-hud.js: 95 per 1,000 (221 lines)
- scripts/roll-mods/modifiers/bonus-reactions.js: 94 per 1,000 (170 lines)
- scripts/roll-mods/modifiers/combat-inspiration.js: 94 per 1,000 (202 lines)
- scripts/roll-mods/modifiers/repulsion-shield.js: 90 per 1,000 (144 lines)
- scripts/roll-mods/modifiers/thorn-whip.js: 89 per 1,000 (112 lines)
- scripts/roll-mods/modifiers/countercharm.js: 89 per 1,000 (101 lines)
- scripts/roll-mods/modifiers/cunning-strike.js: 89 per 1,000 (270 lines)
- scripts/roll-mods/aura-marker.js: 84 per 1,000 (651 lines)
- scripts/roll-mods/modifiers/defensive-duelist.js: 84 per 1,000 (155 lines)
- scripts/roll-mods/ac5e-flags.js: 82 per 1,000 (184 lines)
- ... and 6 more (see --json)

## Exported function with no doc comment (53)

- `initAc5eFlags` scripts/roll-mods/ac5e-flags.js:181
- `initAdvantage` scripts/roll-mods/advantage.js:1284
- `initAreaTargets` scripts/roll-mods/area-targets.js:12
- `initAuraMarker` scripts/roll-mods/aura-marker.js:612
- `stopSpendingNoAmmo` scripts/roll-mods/card-rolls.js:45
- `initQuietUse` scripts/roll-mods/card-rolls.js:61
- `initConcentrationRegions` scripts/roll-mods/concentration-regions.js:7
- `inFirstRound` scripts/roll-mods/damage-bonus.js:168
- `markUsedThisTurn` scripts/roll-mods/damage-bonus.js:185
- `initDamageDice` scripts/roll-mods/damage-dice.js:381
- `initDropPrompts` scripts/roll-mods/damage-prompts.js:54
- `userTargets` scripts/roll-mods/distance.js:19
- `createGroup` scripts/roll-mods/initiative-groups.js:400
- `swapped` scripts/roll-mods/initiative-swap.js:20
- `canSwapNow` scripts/roll-mods/initiative-swap.js:39
- `initInstantAreas` scripts/roll-mods/instant-areas.js:10
- `initAimedAttacks` scripts/roll-mods/modifiers/aimed-attacks.js:109
- `initArcaneWard` scripts/roll-mods/modifiers/arcane-ward.js:425
- `initDeclaredReactions` scripts/roll-mods/modifiers/declared-reactions.js:337
- `initEvasion` scripts/roll-mods/modifiers/evasion.js:20
- `initFeatureMarks` scripts/roll-mods/modifiers/feature-marks.js:293
- `initGreatWeaponMaster` scripts/roll-mods/modifiers/great-weapon-master.js:141
- `initHeatMetal` scripts/roll-mods/modifiers/heat-metal.js:91
- `isRemovePoison` scripts/roll-mods/modifiers/lay-on-hands.js:14
- `initLayOnHands` scripts/roll-mods/modifiers/lay-on-hands.js:73
- `initMageSlayer` scripts/roll-mods/modifiers/mage-slayer.js:94
- `initMetamagic` scripts/roll-mods/modifiers/metamagic.js:321
- `isDuplicate` scripts/roll-mods/modifiers/mirror-image.js:18
- `initRageUpkeep` scripts/roll-mods/modifiers/rage-upkeep.js:188
- `initSlotRecovery` scripts/roll-mods/modifiers/slot-recovery.js:157
- `markSneakAttackUsed` scripts/roll-mods/modifiers/sneak-attack.js:100
- `initCelestialRevelation` scripts/roll-mods/modifiers/strike-dice.js:369
- `feet` scripts/roll-mods/modifiers/weapon-masteries.js:128
- `getReaction` scripts/roll-mods/reactions.js:20
- `undoReaction` scripts/roll-mods/reactions.js:270
- `isD20` scripts/roll-mods/rolls.js:11
- `isAttackMessage` scripts/roll-mods/rolls.js:72
- `isDamageMessage` scripts/roll-mods/rolls.js:88
- `wayLabel` scripts/roll-mods/save-moves.js:29
- `initSelfEmanations` scripts/roll-mods/self-emanations.js:6
- `familyOn` scripts/roll-mods/smite-spells.js:50
- `fitsHit` scripts/roll-mods/smite-spells.js:86
- `registerSpared` scripts/roll-mods/spared.js:11
- `initSpared` scripts/roll-mods/spared.js:72
- `initTurnPrompts` scripts/roll-mods/turn-prompts.js:127
- `insideRegion` scripts/roll-mods/turn-prompts.js:516
- `registerSettingsMenu` scripts/settings-menu.js:9
- `panelOn` scripts/token-hud.js:37
- `clearAll` scripts/token-hud.js:84
- `drawPanel` scripts/token-hud.js:114
- `initTokenHud` scripts/token-hud.js:216
- `ticked` scripts/util.js:14
- `clearPickerAnchor` scripts/util.js:150

## Files over 800 lines (4)

- scripts/roll-mods/advantage.js: 1302 lines
- scripts/roll-mods/smite-spells.js: 987 lines
- scripts/roll-mods/modifiers/weapon-masteries.js: 918 lines
- scripts/roll-mods/turn-prompts.js: 815 lines

## Content the AI content policy requires to be human-made (confirm each by hand) (3)

The script cannot tell who made these. UI labels, descriptions, images, video and audio must be human-made; SVG counts as code; translations need a human reviewer who speaks the language.

- lang/en.json: about 1636 strings
- 37 image in media/
- 1 video in media/
