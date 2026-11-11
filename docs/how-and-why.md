# Crowley's QoL: How and Why

The main doc is kept outside the repo. This file holds change log rows and sections written while it was out of reach. Copy them into the main doc.

## Change log

| Version | Change | Why |
|---|---|---|
| 0.8.4 | `fighterLevel()` in `indomitable.js` reads `actor.classes.fighter.system.levels` instead of `.levels`. | In dnd5e 6 a class item keeps its level in `system.levels`. Item5e has no `levels` getter (only Advancement classes do, `get levels()` in `dnd5e.mjs`), so the old read gave undefined and Indomitable added +0. `aura` code in `advantage.js` already used `system.levels`. No other class-item `.levels` reads exist in the scripts. |
| 0.8.3 | Aura of Protection: a paladin's Charisma modifier (at least +1) is added to the saves of same-disposition creatures within 10 ft (30 ft from Paladin level 18), as a bonus part with a chip in the roll dialog and on the card. New `auraReasons()`, `withinFeet()` and helpers in `advantage.js`, setting `auraOfProtection`, keys `Settings.AuraOfProtection` and `Advantage.Aura*`. See section 7m. | dnd5e's PHB item only gives the paladin their own bonus. Its own Foundry note tells allies to add the paladin's modifier by hand. |
| 0.8.2 | The Chromatic Orb leap button's tooltip reads "(leaps left: {left})" instead of "({left} leaps left)" (`lang/en.json`, `CROWLEYS_QOL.ChromaticOrb.Leap`). The count no longer depends on singular or plural wording. | With one leap left the old text read "1 leaps left". Putting the number after a label avoids a second key chosen by count, and nothing else in the sentence changes. |
| unreleased (after 0.5.0) | `targetUuids()` in `cunning-strike.js` reads `target.token` from `message.system.targets` and resolves it with `tokenDocument()`. | dnd5e 6 saves targets as `{ token, actor, name, ac }` descriptors with no `uuid` field, so the fallback to the damage message's saved targets always returned nothing. `attackTargets()` in `weapon-masteries.js` already did it this way. |

## 7m. Aura of Protection (0.8.3)

### What dnd5e already does

The PHB 2024 item (`dnd-players-handbook.classes`, identifier `aura-of-protection`) has no activities and one transfer effect, "Protected". It adds `@abilities.cha.mod` to `system.bonuses.abilities.save`, which raises every save of the paladin who owns the item. Allies get nothing. The item's own Foundry note says the effect is only for the paladin and other characters should add the modifier by hand. The SRD 2014 item has the same identifier.

### What we add

`auraReasons(actor)` in `advantage.js` runs inside the existing `dnd5e.preRollD20TestV2` hook, in the saving throw branch. dnd5e's death saves and concentration saves call `rollSavingThrow()`, so their hook names include `savingThrow` and they get the aura too. The rules count both as saving throws.

1. Find the roller's token with `attackerToken()` (the same token lookup the distance rules use). No token on a scene means no aura, since there is nothing to measure.
2. Look at every token on that scene with the same `disposition`. Its actor counts when it has an item with identifier `aura-of-protection` and isn't Incapacitated or dead (`has()`, which also sees Incapacitated implied by Paralyzed, Stunned and so on).
3. The roller has to be within the aura: 10 ft, or 30 ft when the actor's Paladin class item has `system.levels` 18 or more. Distance comes from `gapBetween()` converted to feet, through the new `withinFeet()` helper. `within5()` now calls it too. Half a foot of slack covers metric scenes (two 1.5 m squares are 9.84 ft). The paladin is always inside their own aura.
4. The bonus is the paladin's Charisma modifier, at least +1. Auras don't stack (a creature picks one), so the highest one wins.
5. The reason goes in the roll's options like an AC5E bonus: `{ key: "auraOfProtection", who: "aura", mode: 0, part, feature, paladin, bonus, own }`. `applyParts()` adds `part` to the roll's parts, so the dialog chip can switch it off and on, and `cardChips()` draws it on the card with the "bonus" chip style. Mode 0 means it changes no advantage.

### The paladin's own saves

dnd5e's "Protected" effect already puts the paladin's Charisma modifier in their saves. Adding ours on top would count it twice. `ownAuraInRoll()` looks through the roller's `appliedEffects` for an effect whose parent item has the aura identifier and that changes `system.bonuses.abilities.save`. When there is one, the roller's Charisma modifier is taken off what we add:

- The paladin's own aura is the best one: nothing is added and no chip shows.
- Another paladin with a higher modifier is in range: only the difference is added, and the chip's tooltip says why.
- The paladin's modifier is 0 or less: the effect adds the bare modifier, the aura gives at least +1, so we add the gap.

When a paladin's item has no such effect (turned off, or imported without it), their own aura is added by us like anyone else's.

`ownAuraInRoll()` assumes the effect adds the Charisma modifier, as the PHB item does, and doesn't read the change's value. An effect edited to add something else would make the sum wrong.

### Limits

- "Ally" is read as "same token disposition". A neutral or secret token only helps others with the same disposition.
- The aura is worked out when the save is rolled. Moving tokens afterwards changes nothing on the card.
- dnd5e's own effect still adds the paladin's bonus while they are Incapacitated. We leave that alone, since it is dnd5e's effect.
- The 2014 rule says the paladin must be conscious. Unconscious implies Incapacitated, so the same check covers it.
- Setting `auraOfProtection` (on by default) turns it all off.
