# Compatibility check: DMG 3.0.0 and RSR 6.0.5

Checked 2026-11-19 against module 1.0.0. Read only, no code changed.

## Versions on this PC

| Package | Installed | Latest | Notes |
|---|---|---|---|
| Dungeon Master's Guide (`dnd-dungeon-masters-guide`) | 3.0.0 (updated by the owner on 2026-11-19, packs dated 15:51) | 3.0.0 (needs Foundry 14 and dnd5e 6.1.1) | First checked at 2.0.0, then again after the update. See "DMG 3.0.0 packs" below. |
| Monster Manual (`dnd-monster-manual`) | 1.4.0 (2026-08-29) | not checked | Unchanged since the turn prompts and 0 HP prompts were built. |
| Player's Handbook | 3.0.0 | | Covered by 0.9.19. |
| dnd5e | 6.1.1 | | Meets DMG 3.0.0's minimum. |
| Ready Set Roll Reforged (`rsreforged`) | 6.0.5 | 6.0.5 (its GitHub manifest) | Same version the module was last read against for 0.10.0. |

## DMG

The installed 2.0.0 packs were read with Foundry's own `classic-level` from a copy in the scratchpad. 3.0.0 was judged from its release notes (premium content discussion #1885, 2026-11-19).

### Items our code reads, checked in DMG 2.0.0

| What | DMG data | Our code | Result |
|---|---|---|---|
| Revolver, Shotgun, Hunting Rifle, Semiautomatic Pistol, Automatic Rifle | `rel` property, `uses.max` set (6, 2, 5, 15, 30), attack spends 1 use, utility activities "Reload (Action)" (action) and "Reload (Bonus Action)" (bonus) each spend minus the max | `shotsOf()` reads `rel`/`fir` and `uses.max` (`scripts/roll-mods/modifiers/firearm-reload.js:30-34`); `reloadActivities()` finds activities with a negative `itemUses` target and an empty target (`:58-61`); `byActivation()` picks by `action`/`bonus` (`:63-65`) | Fine |
| Laser Pistol, Laser Rifle, Antimatter Rifle | `rel`, `uses.max` 50, 30, 2, no Reload activities | Falls back to setting `system.uses.spent` to 0 with a chat line (`firearm-reload.js:121-124`) | Fine, works as designed |
| Zombie's Undead Fortitude (`undead-fortitude`) | Monster feat, a Con save activity with no DC | We roll the Con save ourselves at DC 5 plus the damage (`scripts/roll-mods/damage-prompts.js:18`, `:172`), not from the activity | Fine |
| Bastion Defender (Knight) Parry (`parry`) | Feat with no type, a utility reaction with no roll formula, text "adds 2 to its AC" | `isParryItem()` passes it; `parryBonus()` finds no formula, reads 2 from the text (`scripts/roll-mods/modifiers/parry.js:116-139`) | Fine |
| Pack Tactics on Wolf, Dire Wolf, Lion | Passive feat | Read by identifier only (`advantage.js`) | Fine |
| Unarmed Strike (`unarmed-strike`) | Weapon item | Read by identifier in `damage-bonus.js` and `stunning-strike.js` | Fine |
| Shield (`shield`) on Bastion Defenders | Equipment (the armour shield) | The Shield spell shares the identifier. `hasShield()` lets the armour through as a first filter (`scripts/roll-mods/modifiers/shield.js:110-112`), then `shieldSpells()` keeps spells only (`:131-134`) and `apply()` refuses anything but a spell (`:64`) | Fine, no button for a creature that only carries a shield |

No other identifier our scripts name (74 checked) appears in the DMG packs. Regeneration and Death Burst are not in the DMG; they come from the Monster Manual, which hasn't changed.

### What DMG 3.0.0 changes

The release notes list magic item fixes and journal work. They do not mention firearms, Reload, monster stat blocks, identifiers or activity layouts. The items they touch that are worth a second look:

- Flame Tongue and Dragon Scale Mail now enchant themselves. `enchantedBy()` in `items.js` only matches enchantments whose origin is a Pact of the Blade or Repelling Blast activity, so a self-enchantment won't be taken for a pact weapon. Fine, as far as the notes show.
- Dwarven Thrower's attack now includes its extra force damage. Thrown Weapon Fighting adds +2 to the damage of a ranged attack with a Thrown weapon, so it will apply to the Dwarven Thrower as it should. Fine.
- "Item visibility set to work with new system features such as anti-magic areas." Unknown. This is a dnd5e 6.1 feature. If it uses the same activity `visibility` data that `activityAvailable()` in `items.js` reads for level gates, a DMG item could show or hide an activity our code picks. Nothing we look up is a DMG magic item today, so the risk is small.
- Nothing else in the list (Staff of Power, Hammer of Thunderbolts, speed upgrades, rings, potions) is read by our code.

### DMG 3.0.0 packs

Read the same way after the owner updated, and compared with the 2.0.0 dump.

| What | Result |
|---|---|
| Firearms (all eight): properties, uses, activities, activation types, consumption | Identical to 2.0.0. Fine |
| Item identifiers (610 in both) | Identical list. Fine |
| The five items our code reads (`pack-tactics`, `parry`, `shield`, `unarmed-strike`, `undead-fortitude`): type, owner, activities, save DC | Identical to 2.0.0. Parry's text still reads "adds 2 to its AC". Fine |
| Activity `visibility` | New. 644 activities, all on magic items, now carry `requireMagic`, `requireIdentification` and `requireAttunement`, with `level` min and max left empty. Firearm activities have none |

dnd5e 6.1.1 hides an activity when one of those flags fails (an unidentified or unattuned item, or no magic in an anti-magic area). `activityAvailable()` (`scripts/roll-mods/items.js:55-62`) reads only `visibility.level`, so with the level empty it returns true for these. That is no problem today: none of our code picks an activity off a DMG magic item. Firearm reloads, turn prompts, 0 HP prompts and the strike features all use weapon, spell, class or monster activities with no such flags. A later feature that picks an activity off a magic item should check these flags too, or call dnd5e's own check once 6.0 support ends.

## RSR 6.0.5

The installed copy is 6.0.5, the newest release, and the same version 0.10.0 was checked against. Each point the module depends on is still in the source:

| Point | Where in RSR | Our code | Result |
|---|---|---|---|
| `.rsr-multiroll` and `.rsr-damage` sections | `templates/rsr-multiroll.html:1`, `templates/rsr-damage.html:1` | `engine.js` MutationObserver | Fine |
| `[data-rsr-message-id]` | `src/utils/native-render.js:418`, `:455` | `engine.js` | Fine |
| `workflowVersion` 2 with `parentId` | `src/utils/hooks.js:138`, `src/utils/native-dice.js:71` | `rolls.js` Dice So Nice skip | Fine |
| `diceSoNiceMessagePreProcess` | `src/utils/hooks.js:152`, `src/utils/native-dice.js:65` | `rolls.js` | Fine |
| `rsreforgedCriticalBase` | `src/utils/native-critical.js:24`, `:54`, `src/utils/bonus.js:306` | Deleted when we combine rolls | Fine |
| `representedActions` | `src/utils/native-render.js:62`, `:85` | Why `multi-ray.js` and `card-rolls.js` exist | Fine |
| `dnd5e.preRollAttack` hook | `src/utils/hooks.js:163` | Reckless Attack runs after it | Fine |
| `dnd5e.preUseActivity` cast dialog | `src/utils/hooks.js:130-144` (`processActivity`) | `useQuietly()` / `keepQuiet()` in `card-rolls.js` | Fine, also passed the 1.0.0 test pass |

Since the version is unchanged there is nothing new to diff.

## Suggested next steps

No fix is needed, so there is no new version number. The 3.0.0 recheck found nothing to change.

Optional, not scheduled: teach `activityAvailable()` the three new `visibility` flags (requireMagic, requireIdentification, requireAttunement) before any feature picks an activity off a magic item. That would be a patch (1.0.1) with a case in `tools/smoke.mjs`, and only worth doing alongside the feature that needs it.
