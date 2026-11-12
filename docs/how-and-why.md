# Crowley's QoL: How and Why

The main doc is kept outside the repo. This file holds change log rows and sections written while it was out of reach. Copy them into the main doc.

## Change log

| Version | Change | Why |
|---|---|---|
| 0.9.7 | Sharpshooter and Pack Tactics in the advantage engine (`advantage.js`). New `hasFeature()`, `sharpshooterApplies()` and `packAlly()`. `distanceReasons()` skips the long range Disadvantage when Sharpshooter applies and adds a `who: "pack"` Advantage reason for Pack Tactics, and for Sharpshooter in the 2024 rules the nearby foe Disadvantage is skipped too. Where a reason is skipped a grey `who: "feat"` chip says so. Two new `conditionRules` choices, `sharpshooter` and `packTactics` (`FEAT_RULES`), ticked once in older worlds by `migrateSettings()` (flag `featRulesAdded`). Keys `Settings.ConditionRules.Sharpshooter`, `.PackTactics`, `Advantage.PackTactics`, `Advantage.Why.PackTactics`, `Advantage.Sharpshooter`, `Advantage.SharpshooterLongWhy`, `Advantage.SharpshooterFoeWhy`. See section 7r. | Our own 0.7.0 distance rules drew a Disadvantage chip that Sharpshooter removes, and dnd5e's Pack Tactics is description only. |
| 0.9.6 | Shield, a reaction by the creature being attacked: new `modifiers/shield.js`, registered in `main.js`. `reactions.js` gets `targetActor()`, `targetIndexesOf()` and `reactorsAmongTargets()` (this user's creatures among an attack's saved targets, the counterpart of `reactorsNear()`; option `allForGM` offers the GM player characters too, which Shield uses; the effect Shield applies gets `untilYourNextTurn()` timing so it ends at the start of the caster's next turn), the GM-side `changeTargetAC()` (raises saved target ACs on a posted attack and the roll's `options.target` with one target, records `acChanges` and `rollTargetBefore`), and an optional `refusedText(source)` field on a reaction. Setting `shieldEnabled`, keys `Shield.*`, `Settings.ShieldEnabled`. See section 7q. | Roadmap entry 7, planned as 0.9.4 before 0.9.4 and 0.9.5 went to Aura of Courage. dnd5e's PHB Shield has the +5 AC effect, but the attack that triggered it still shows a hit, since dnd5e saved the target's AC when the attack was rolled. |
| 0.9.5 | "Apply anyway" button on the immunity chat line (`aura-marker.js`). The line's flags (`frightenedRefused`: target uuid, `refused` or `stripped`, the line's text, the effect data as asked for) let `onApplyAnyway()` create the refused effect past the check (option `crowleys-qol.allowFrightened`) or put Frightened back on a stripped one. Either way the effect also gets a change subtracting Frightened from `system.traits.ci.value` at priority 100 and the flag `frightenedAnyway`. `onRenderRefusal()` hides the button from users who don't own the creature and after it's used. `frightenedReasons()` in `advantage.js` skips the Courage chip while a `frightenedAnyway` effect is on. Keys `AuraMarker.ApplyAnyway*`, `AppliedAnyway`. See section 7p. | The owner asked for a way past the refusal, for an ability that overrides the immunity or a mistake. |
| 0.9.4 | Aura of Courage's immunity is enforced and shown. `aura-marker.js`: a `preCreateActiveEffect` hook (`onPreCreateEffect()`) refuses a new effect with the Frightened status on an actor carrying our Courage marker, or strips Frightened from an effect that does more, and `announceImmune()` posts a chat line. `advantage.js`: `onPreRoll()` now takes the message config, and `courageImmuneReasons()` adds an "Immune to Frightened" chip (`who: "immune"`, "ward" style, mode 0) to a save whose activity applies Frightened (`frightensOnFail()`). Keys `AuraMarker.Refused`, `Stripped`, `RefusedNote`, `Advantage.CourageImmune`, `CourageImmuneWhy`. See section 7p. | The owner's test: Syrena's Fear landed on Test Actor while Test Actor's sheet listed Frightened immunity, and no card said so. dnd5e's effects tray creates the effect without checking `traits.ci`; the immunity only suppresses the status afterwards (`prepareResistImmune()`), so the Fear effect still sat on the sheet and token. |
| 0.9.3 | Distances are measured from each token's saved position (`token._source`): new `savedPosition()` in `distance.js`, `tokenCenter()` and `gapBetween()` use it, and `getOccupiedGridSpaceOffsets()` is given `_source` as its data. | The owner's recording showed the aura markers not following a dragged paladin. Foundry v14 copies a token's animated position into the TokenDocument on every frame of a move (`Token#animateFrame` in `client/canvas/placeables/token.mjs` merges the animation data into `this.document`), so `token.x` is somewhere along the slide. The marker refresh runs 150 ms after the update, mid-slide, and measured from there. Tested live: an animated paladin move left Test Actor's markers wrong until an unrelated move triggered another refresh, while an unanimated move worked. The same fix covers every distance rule rolled while a token is still sliding. |
| 0.9.2 | Aura of Courage gets its own token effect, "In Aura of Courage (paladin)", which adds Frightened to `system.traits.ci.value`, so the creature is immune and the sheet shows it. Markers now have a kind (`flags.crowleys-qol.auraKind`, `protection` or `courage`); `auraFor()` returns both, `syncMarker()` keeps one of each. The Protection marker no longer mentions Courage. `frightenedReasons()` still shows the Courage chip when the immunity has silenced a Frightened effect. Setting `auraMarker` renamed in the menu to "Paladin Aura Effects on Tokens" and no longer needs `auraOfProtection`. Keys `AuraMarker.ProtectionName/Description`, `AuraMarker.CourageName/Description` replace `Name`, `Description`, `Courage`. See section 7p. | The owner asked for every aura that applies something to show, Courage included, and for its immunity to land on the sheet. The feature text is "Immunity to the Frightened condition", which dnd5e models as a condition immunity. |
| 0.9.1 | Aura marker: every creature inside a paladin's Aura of Protection gets a token effect icon "In Aura of Protection (paladin) +X", placed and removed by the active GM's browser. New `aura-marker.js` (`auraFor()`, `wantedMarkers()`, `markerData()`, scheduling and hooks), `aurasAroundToken()` split out of `aurasAround()` in `advantage.js`, `AURA`, `COURAGE` and `auraBonus()` exported. Setting `auraMarker`, keys `AuraMarker.*` and `Settings.AuraMarker`. See section 7p. | The owner asked for an icon so players can see they are in the aura. The bonus was only visible on a save's chip after rolling. |
| 0.9.0 | Reactions on someone else's roll: new `reactions.js` (registry, shared checks, GM queries `reaction` and `reactionUndo`) and Cutting Words (`modifiers/cutting-words.js`), the first reaction. `engine.js` draws reaction buttons in the same row and sends their clicks and undos to `reactions.js`. `socket.js`: a handler that returns `false` now makes `askGM()` return false. `rolls.js`: `subtractFromRoll()` and `restoreRoll()`. `gapIn()` and `withinFeet()` moved from `advantage.js` to `distance.js`. Setting `cuttingWordsEnabled`, keys `CuttingWords.*`, `Reactions.*`, `Settings.CuttingWordsEnabled`. See section 7o. | Cutting Words is a bard's player acting on the GM's roll, which the engine couldn't do: it only drew buttons for the roller's owner, and players can't edit GM messages. Shield, Silvery Barbs and Protection need the same thing, so it is built once. dnd5e's item only rolls the die. Gambit's Premades and CPR need Midi QoL. |
| 0.8.5 | Aura of Courage: a Frightened creature inside an ally paladin's aura (feature `aura-of-courage`) loses the Frightened disadvantage on attacks and checks, and gets a chip naming the paladin. New `aurasAround()` (Aura of Protection now uses it too), `frightenedReasons()`, setting `auraOfCourage`, keys `Advantage.Courage*`, a "ward" chip style. See section 7n. | dnd5e's item only carries a note and an effect that nothing applies. |
| 0.8.4 | `fighterLevel()` in `indomitable.js` reads `actor.classes.fighter.system.levels` instead of `.levels`. | In dnd5e 6 a class item keeps its level in `system.levels`. Item5e has no `levels` getter (only Advancement classes do, `get levels()` in `dnd5e.mjs`), so the old read gave undefined and Indomitable added +0. `aura` code in `advantage.js` already used `system.levels`. No other class-item `.levels` reads exist in the scripts. |
| 0.8.3 | Aura of Protection: a paladin's Charisma modifier (at least +1) is added to the saves of same-disposition creatures within 10 ft (30 ft from Paladin level 18), as a bonus part with a chip in the roll dialog and on the card. New `auraReasons()`, `withinFeet()` and helpers in `advantage.js`, setting `auraOfProtection`, keys `Settings.AuraOfProtection` and `Advantage.Aura*`. See section 7m. | dnd5e's PHB item only gives the paladin their own bonus. Its own Foundry note tells allies to add the paladin's modifier by hand. |
| 0.8.2 | The Chromatic Orb leap button's tooltip reads "(leaps left: {left})" instead of "({left} leaps left)" (`lang/en.json`, `CROWLEYS_QOL.ChromaticOrb.Leap`). The count no longer depends on singular or plural wording. | With one leap left the old text read "1 leaps left". Putting the number after a label avoids a second key chosen by count, and nothing else in the sentence changes. |
| unreleased (after 0.5.0) | `targetUuids()` in `cunning-strike.js` reads `target.token` from `message.system.targets` and resolves it with `tokenDocument()`. | dnd5e 6 saves targets as `{ token, actor, name, ac }` descriptors with no `uuid` field, so the fallback to the damage message's saved targets always returned nothing. `attackTargets()` in `weapon-masteries.js` already did it this way. |

## 7r. Sharpshooter and Pack Tactics (0.9.7)

### What was wrong or missing

- Since 0.7.0 the module draws a long range Disadvantage and, for ranged attacks, a nearby foe Disadvantage. Sharpshooter removes both for weapon attacks, so a Sharpshooter's card showed a wrong chip. Crossbow Expert and Spell Sniper were already skipped in `nearbyFoe()`.
- Pack Tactics is a monster feature whose description says Advantage when an ally is within 5 feet of the target. Nothing in dnd5e applies it.

### Sharpshooter

- Found by the item identifier `sharpshooter` on the attacker's actor, like `crossbow-expert` and `spell-sniper`. It only counts for weapon attacks (`activity.item.type === "weapon"`), so a spell attack still gets both Disadvantages.
- Long range: the 2014 and 2024 feats both say attacking at long range doesn't impose Disadvantage on ranged weapon attacks. In `distanceReasons()` the Disadvantage branch has an extra `!sharpshooterApplies()`. The "out of range" branch is untouched, since the feat doesn't extend the range.
- Nearby foe: only the 2024 feat names an enemy within 5 feet, so `nearbyFoe()` returns null for it when `rulesVersion()` is `modern`. In 2014 that rule belongs to Crossbow Expert.
- Cover isn't touched. The ruling was that dnd5e treats cover as a status on the target, and our module draws no cover chip.
- Chip: when the feat skips a reason, `distanceReasons()` draws a grey "ward" chip instead (`{ key: "sharpshooter", mode: 0, who: "feat", kind: "long" | "foe" }`). It changes no advantage and only appears when a long range or nearby foe Disadvantage would otherwise have been drawn. Without it a Sharpshooter saw nothing and couldn't tell whether the feat applied. `nearbyFoe()` now always returns the foe, and the caller decides between the Disadvantage and the chip. `kind` keeps the two chips apart in `sameReason()`.
- Setting: the `sharpshooter` choice in Condition Rules. Unticked, the feat does nothing and the Disadvantages show as before.

### Pack Tactics

- Found by the identifier `pack-tactics` on the attacker's actor. Runs inside the same-scene block of `distanceReasons()`, so it needs the attacker's token on the target's scene and exactly one target (the same single-target rule as the other target reasons).
- `packAlly()` walks the scene's tokens and returns the first one that isn't the attacker or the target, isn't hidden from players, has the attacker's disposition, has an actor that isn't Incapacitated or dead, and is within 5 feet of the target (`withinFeet()` from `distance.js`, measured from saved positions).
- The reason is `{ key: "packTactics", mode: 1, who: "pack", target, ally }`. `chipText()` shows "Pack Tactics" and the tooltip names the ally. `sameReason()` already compares `key`, `who`, `target` and `mode`, so a clicked-off chip survives the dialog's rebuilds.
- Disposition is the only definition of "ally". A neutral attacker counts neutral tokens as allies. Charmed allies and the like aren't checked.
- It applies to any attack roll, melee or ranged, as the feature says.

### Settings migration

`FEAT_RULES` (`sharpshooter`, `packTactics`) is a new entry in `ADDED_CHOICES` in `settings.js` with the hidden flag `featRulesAdded`. A world that saved Condition Rules earlier would otherwise show both unticked. The active GM's client ticks them once on `ready`, and a later untick sticks.

### Where to test

Foundry v14, dnd5e 6.0.x, the module's Condition Rules setting with both new rules ticked. See the test steps given with the release.

## 7q. Shield (0.9.6)

### What was missing

Shield (2024): "when you are hit by an attack roll", +5 AC until the start of your next turn, "including against the triggering attack". The 2014 text is the same for this purpose.

What dnd5e 6.0.6 does (checked 2026-11-10):

- The PHB spell (`Compendium.dnd-players-handbook.spells.Item.phbsplShield0000`, identifier `shield`) has a reaction activation and one utility activity. Using it spends the slot and posts a card whose effects tray offers "Imperceptible Barrier": `system.attributes.ac.bonus` add 5, 1 round, ending at the start of the caster's turn. The effect is stored disabled on the item; the tray's Apply creates an enabled copy (`disabled: false` in `EffectApplicationElement#_prepareEffectData`).
- Nothing goes back to the attack. dnd5e saved each target's AC on the attack message when it was rolled (`TargetsField.getDescriptors()`: `{ actor, ac, img, name, token }` in `message.system.targets`), and draws hit or miss from that saved number every time it draws the card. A Shield cast afterwards changes the actor's AC, not the saved one.
- dnd5e tracks no reaction use and prompts nobody. RSR 6.0.5 adds nothing here.

### How dnd5e draws hit or miss

`AttackMessageData#evaluatedTargets` in `dnd5e.mjs` compares the first roll on the message with each saved target: a miss when `ac` is null (total cover), or when the roll isn't a critical hit and its total is below `ac` or it is a natural 1. `_prepareTargetsContext()` shows the result to players unless the Attack Roll Visibility setting is "none" (its default), and the AC only when it is "all". The attack card's target pills come from that.

Two more places hold the AC:

- With exactly one target, `rollAttack()` also copies its AC into the roll as `options.target`. That colours the total green or red, and our own buttons read it (`rollTarget()`), as does RSR's tick or cross on its attack section.
- The activity card shows a summary of the attack message. dnd5e's `ChatMessage5e#_onUpdate` redraws that card (`#refreshOrigin()`) whenever the attack message's `system` changes.

RSR draws its own attack section on the activity card from the attack message's rolls, and redraws it from an `updateChatMessage` hook only when `rolls`, `flags`, `whisper` or `blind` changed. A change to `system` alone would leave RSR's section as it was until something else redrew the card.

So `changeTargetAC()` in `reactions.js` changes all three in one `message.update()`: `system.targets` (the whole array, since an ArrayField is replaced as a whole), the roll's `options.target` when there is one target and it still equals the old AC, and the used entry (a flag, which RSR's hook notices). Only the active GM's browser can update another user's attack message, which is why this runs on the GM side.

### How it works

`modifiers/shield.js`, registered with `registerReaction()`. Shield is the first reaction by the creature being attacked, so it needed a way to find reactors other than distance.

1. **Who gets the button.** `reactorsAmongTargets(message, user, has)` in `reactions.js` walks `message.system.targets`, finds each descriptor's actor (`targetActor()`: the token's actor first, since an unlinked token has its own, else the saved actor uuid) and keeps the actors this user may react with, by the same rule as `reactorsNear()`: a player gets actors they own, a GM gets actors no player owns. Shield passes `allForGM: true`, which offers the GM every targeted creature, player characters too. The owner chose that after testing as GM and finding no button on a player's paladin: the GM rolls the monster's attack and can cast Shield for a player who isn't at the keyboard. The GM side already accepts a GM for any actor (`mayReactWith()`), and the GM owns every actor, so dnd5e lets the GM's browser cast the spell. If both click, the second request is refused (Shield already on that attack), and a player whose card has already redrawn no longer has the button. Creatures that are Incapacitated or dead are left out (`cannotReact()`). A linked actor with two targeted tokens is one entry with both positions.
2. **When.** `appliesTo()`: an attack message with saved targets. `findSources()` then checks the creature can cast it now (`readyToShield()`): a Shield spell by identifier (so a DDB import works too, and copies dnd5e caches for another item's Cast activity are skipped), an activity to cast it with (the reaction one, else the first), prepared if it is a character's spell that needs preparing, a slot of the spell's level or higher or a Pact Magic slot that high (or a use left for an innate spell), Shield not already up (an active effect whose `system.origin.activity` or `_stats` source points into that spell), and no Shield from this creature on this attack yet. A target with no AC (total cover) doesn't count.
3. **Hidden results.** When this user can see hit or miss (GM, or Attack Roll Visibility not "none", dnd5e's own `displayResult` test), there is no button on an attack that missed every one of the creature's targeted tokens. When they can't see it, the button shows on every attack against the creature, and the slot is spent even if it would have missed. The owner chose this, the same as Cutting Words, so the button never tells a player whether the enemy hit. The button's label shows the creature's own AC and the new AC; only that creature's owner sees it.
4. **The cast** (`prepare()`, player side). It runs `activity.use()` on the player's own browser, so dnd5e's own dialog asks which slot, spends it and posts the spell's card. `use()` returns nothing when the dialog is closed, and then the reaction is cancelled with nothing changed. On a cast, `applySpellEffects()` puts the spell's effects on the caster the way the tray's Apply would: an enabled, non-transferred copy with `system.origin` set to the activity and the card, `_stats.duplicateSource` (or `compendiumSource`) naming the effect it came from, and its changes run through dnd5e's `ActiveEffect5e.forApplication()`. Because `_stats` matches what the tray looks for, a player who also clicks Apply on the card updates that copy instead of getting a second +5. If applying fails, the player is warned and can still use Apply. The effects are read with `getEffect()`, since dnd5e 6 deprecated the `effect` getter.

   The copy also gets different timing from the tray's, so it ends at the right time. Foundry v14's `ActiveEffect#_preCreate` sets `start` from `getEffectStart()`, which is whoever's turn it is, and Shield is cast on the attacker's turn. The registry (`ActiveEffectRegistry#refresh`) ends an effect once its duration has run out and its `turnStart` expiry fires for the combatant in `start.combatant` (`isExpiryEvent()`). With the PHB's 1 round and the attacker as that combatant, Shield would last until the start of the attacker's next turn: too long whichever of the two acts first in the round. So the copy gets `untilYourNextTurn(actor, "turnStart")` from `weapon-masteries.js`, the timing Slow and Sap use: the caster as `start.combatant` and a duration of one turn. One turn has passed by the caster's next turn, and the expiry fires then, at the start of that turn. Foundry's default `expiryAction` is "update", so the active GM's browser marks the effect `duration.expired`. That suppresses it (the +5 stops), and it stays on the sheet until it is applied again. Outside combat, one turn is reframed as world time. A copy from an earlier cast is switched back on with the same timing. The request to the GM carries only the spell card's id.
5. **The GM side** (`apply()`). After the usual reaction checks (section 7o: the reaction is on, the sender could see the message, the roll type, `appliesTo()`, the sender owns the actor, the spell belongs to the actor), it checks the spell is a spell with identifier `shield`, the creature can react, there is no Shield entry for it on this attack, and the card is real (`castCard()`): an activity card (`type: "usage"`) for that actor (`getAssociatedActor()`) and that spell (`getAssociatedItem()`), posted after the attack, and not already claimed by another Shield (`flags.crowleys-qol.shieldFor`). That last check means a player can't send the same card for a second attack without casting again. The card is claimed first, then `changeTargetAC(message, indexes, 5, entry)` raises the AC at every position in `targetIndexesOf(message, actor)`.
6. **The marker.** The used entry is `{ id: "shield", name, img, text: "+5", rollType: "d20", actorUuid, actorName, castId }` plus `acChanges` (`{ index, token, before, after }` for each target changed) and `rollTargetBefore` from `changeTargetAC()`. Its tooltip names the caster and gives the AC before and after, but only to viewers who may see that AC: GMs, the caster's owners, and everyone when Attack Roll Visibility is "all". Others see "+5 AC". Names in tooltips are escaped, since Foundry draws `data-tooltip` as HTML.
7. **Refusals.** The slot is already spent when the GM side decides. If it refuses (the attack already shows Shield for that creature, or the target is gone), the player gets the `Shield.Refused` warning, which says the spell was cast and asks the GM to check the hit. `refusedText(source)` is a new optional reaction field for that; other reactions keep the general warning.

### Why there is no undo

Undoing Shield would mean giving back a spell slot of whatever level the player picked in dnd5e's dialog (only the spell card's `system.deltas` records it), deleting the effect, and putting the saved AC back. A misclick is unlikely with dnd5e's slot dialog in between, where closing it cancels everything, so the owner's rule of never costing the player for nothing is met without an undo. `changeTargetAC()` records the old ACs (`acChanges`, `rollTargetBefore`) anyway, so a later reaction (Parry, Combat Inspiration) can offer one for its own resource.

### Limits

- Magic Missile: the spell's text also triggers on being "targeted by Magic Missile". That isn't an attack roll, so there is no attack card to put the button on. Cast Shield from the sheet.
- Don't also click Apply on the Shield card's effects tray after using the button. dnd5e would update our copy and give it its own timing (`start` from `getEffectStart()`, the attacker's turn), and the +5 would then last until the attacker's next turn. Shield cast from the sheet and applied with the tray has the same timing, which is dnd5e's and not ours to change.
- The effect only ends while a GM is logged in, since Foundry's registry marks expired effects on the active GM's browser.
- Shield cast from the sheet before clicking the button hides the button (Shield is up), and doesn't change an attack already on the card. Cast it with the button to have the card redrawn.
- Damage already rolled or applied for that attack stays as it is. dnd5e's damage card doesn't depend on hit or miss, so the GM decides whether to apply it.
- Whether the caster still has their reaction, and whether they can perform the spell's components, is left to the player. dnd5e tracks neither.
- A GM must be connected, since only the GM's browser can change the attack message. `useReaction()` runs `prepare()` before `askGM()`, which is where the "no GM" warning normally comes from, so `prepare()` checks `game.users.activeGM` itself before casting. With no GM the spell isn't cast and nothing is spent. A GM who disconnects between the cast and the request still leaves the slot spent and the card unchanged.
- Attacks with no saved targets (nothing targeted) get no button: there is no AC on the card to change.

### Later reactions this is built for

- **Parry** (monster, 0.9.17): the same `reactorsAmongTargets()`, then `changeTargetAC()` with the creature's bonus, on a melee hit.
- **Combat Inspiration's Defense** (Valor bard, 0.9.17): a reaction by the bard on an ally's behalf. It finds the ally among the targets and uses `changeTargetAC()` with the rolled die.

## 7p. Aura markers (0.9.1, Aura of Courage 0.9.2)

### What it is

One Active Effect per aura on each creature standing in it, so the token shows an icon for every aura that covers it. Each marker has `flags.crowleys-qol.auraMarker: true` and `auraKind` (`protection` or `courage`; a 0.9.1 marker without a kind is read as `protection` by `markerKind()`). Its image is the aura item's image.

- **Protection**: "In Aura of Protection (Aldric) +3". It has no `changes`. The save bonus is still added by `auraReasons()` when the save is rolled (section 7m), so the marker can't add the bonus a second time, and a save is never stuck with an old marker's number. Needs `auraOfProtection` on.
- **Courage** (0.9.2): "In Aura of Courage (Aldric)", 2024 rules with `auraOfCourage` on. It has one change, `{ key: "system.traits.ci.value", type: "add", value: "frightened" }`. Foundry v14 applies an "add" change to a SetField as a union (`SetField#_applyChangeAdd` returns `value.union(delta)`), so Frightened joins the creature's condition immunities and the sheet lists it. dnd5e then does the rest: `prepareResistImmune()` deletes every immune condition from `actor.statuses`, and `hasConditionEffect()` skips them, so Frightened's effects stop while the marker is on. The Frightened effect itself stays on the creature, which matches the feature ("that condition has no effect on that ally while there"). The PHB item's own "Courageous" effect has no changes and its note says nothing applies it, so it isn't used.

dnd5e doesn't stop an effect being applied to an immune creature. Its effects tray on a spell card creates the effect, and the immunity only hides the status afterwards, so before 0.9.4 a Fear cast on someone in the aura still put the Fear effect and its icon on them. Since 0.9.4 `onPreCreateEffect()` listens to `preCreateActiveEffect`, which runs in the browser of whoever applies the effect, before it is saved. When the target carries our Courage marker and the new effect has the Frightened status, an effect that is only Frightened (no other statuses, no changes, like Fear's) is refused by returning `false`; anything else is kept with Frightened taken out of its statuses (`updateSource`). Either way `announceImmune()` posts a chat line as the target and shows a notification. Frightened that was already on the creature when it entered the aura stays, since the feature says it "has no effect" there, which the immunity covers.

The chat line has an **Apply anyway** button (0.9.5) for an ability that gets past the immunity or a refusal that was a mistake. The line's flags `frightenedRefused` hold the target's uuid, whether the effect was `refused` or `stripped`, the line's text, and the effect's data as it was asked for (taken with `toObject()` before anything was stripped, so it still has Frightened and the caster's `flags.dnd5e.dependentOn`; dnd5e tracks concentration dependents from that flag when the effect is prepared, so Fear applied anyway still ends with Syrena's concentration). `onApplyAnyway()`:

- checks the clicking user owns the creature (the GM always does), since it changes that creature;
- for a refused effect, creates it from the stored data with the option `crowleys-qol.allowFrightened`, which `onPreCreateEffect()` lets through, unless an effect with the same name and origin and Frightened is already there;
- for a stripped effect, finds it by name and origin and adds Frightened back to its statuses;
- in both cases adds the change `{ key: "system.traits.ci.value", type: "subtract", value: "frightened", priority: 100 }` and the flag `frightenedAnyway`. Without it the marker's immunity would still make dnd5e ignore the condition. Foundry sorts changes by priority before applying them, lowest first, and a SetField's "subtract" is `value.difference(delta)`, so this runs after the marker's "add". The immunity comes back when the effect ends. While it's on, the creature isn't immune to other Frightened sources either, although new Frightened effects are still refused at creation;
- marks the line "Applied anyway by {user}" when that user may edit it.

`onRenderRefusal()` (on `renderChatMessageHTML` and `dnd5e.renderChatMessage`) removes the button for users who don't own the creature and once it has been used. The click goes through one capture listener on `window`, like the mastery Undo button. `frightenedReasons()` skips the Courage chip while a `frightenedAnyway` effect is on, so the Frightened Disadvantage applies.

The save card shows it too. dnd5e's save button on a spell card rolls with the message's `system.origin` set to that card (`SaveActivity#rollSave`). `dnd5e.preRollD20TestV2` gets that message config as its third argument, so `frightensOnFail()` finds the card's activity (`getAssociatedActivity()`), reads its applied effects (by `uuid` with `fromUuidSync`, or on the activity's own item, since dnd5e 6's `getEffect()` may be async and the hook can't wait), and checks for the Frightened status. When it does and `aurasAround(actor, COURAGE)` finds a paladin, `courageImmuneReasons()` adds an "Immune to Frightened (paladin)" chip. A save rolled any other way (from the sheet) has no origin, so no chip.

Courage's roll-time chip (section 7n) needed one change. With the immunity in place `has(actor, "frightened")` is false, so `frightenedReasons()` would draw nothing. It now also looks for a Frightened effect on an actor carrying our Courage marker (`courageMarked()`, `frightenedEffect()`) and still draws the chip naming the paladin.

### Why the GM places it

Creating or deleting an effect on an actor needs owner rights, and a player doesn't own the other party members. So only the active GM's browser (`game.users.activeGM?.isSelf`) writes markers. With no GM logged in, the icons stop updating. The roll bonus is unaffected.

### When it updates

`initAuraMarker()` in `aura-marker.js` listens for anything that could change who is in an aura:

- `createToken`, `deleteToken`, and `updateToken` when x, y, elevation, width, height, disposition, `actorLink` or `actorId` change.
- An unlinked paladin's own changes arrive as `updateToken` with `delta`, so those count when the token's actor is a paladin.
- `updateActor` for a paladin (Charisma, level).
- `createItem`, `updateItem`, `deleteItem` for items with identifier `aura-of-protection`, `aura-of-courage` or `paladin` (the class item, for the level 18 reach).
- `createActiveEffect`, `updateActiveEffect`, `deleteActiveEffect` on a paladin (Incapacitated or dead coming or going). Our own markers are skipped here, or each marker would trigger another refresh.
- `createSetting` and `updateSetting` for `auraMarker`, `auraOfProtection`, `auraOfCourage` and dnd5e's `rulesVersion`. A world setting changed for the first time creates its Setting document, hence both hooks.
- `ready` (every scene, plus `clearOrphans()`) and `canvasReady` (the scene the GM opened).

Each of these calls `schedule(scene)`. That's a `foundry.utils.debounce` of 150 ms per scene, so a token dragged across the map gives one refresh. Refreshes of the same scene are chained on a promise, so two can't both create a marker.

The refresh usually runs while the moved token is still sliding across the map. Foundry v14 writes the animated position into the TokenDocument on every frame, so `token.x` is the in-between position then, and only `token._source` holds where it was moved to. Since 0.9.3 `gapBetween()` measures from `_source` (`savedPosition()` in `distance.js`). Before that, a paladin dragged into or out of range left the markers as they were until something else triggered a refresh.

### Working out a scene

`wantedMarkers(scene)` returns the markers each actor should have, as `{ protection, courage }`. It first checks whether any token on the scene belongs to an actor with either aura and stops if none does, which is most scenes. Then for every token it calls `auraFor(token)`, which uses `aurasAroundToken()`, the same check the rolls use: same disposition, the paladin isn't Incapacitated or dead, within 10 ft or 30 ft at Paladin level 18. The roll path still finds its token with `attackerToken()`, which reads the player's selected token. That would be wrong on the GM's side, which is why the check was split to take a token. For Protection the best bonus wins; for Courage the first paladin found. A linked actor with several tokens on the scene gets the best of them.

`refreshScene()` then visits every actor with a token on the scene and calls `syncMarker()`, which handles each kind in turn: create, update or delete. The flag `auraKey` sums up what a marker shows (kind, paladin, feature, bonus, image), so an unchanged marker isn't written again. Extra markers of the same kind are deleted.

### Showing on the token

Foundry v14's `Token#_drawEffects` (`client/canvas/placeables/token.mjs`) draws an actor's `appliedEffects` whose `showIcon` is `ALWAYS`, or `CONDITIONAL` (the default) with a duration (`isTemporary`). The marker has no duration, so it sets `showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS`. dnd5e's own "Protected" effect on the paladin has no duration and the default `showIcon`, which is why it never showed.

### Tidying up

- A linked actor whose token is deleted is passed to the refresh as `extra`, so its marker comes off. If it still has a token on another scene, that scene is refreshed instead and decides.
- `clearOrphans()` removes markers from world actors with no token on any scene, on `ready` and when the setting is turned off. That covers tokens deleted while no GM was logged in.
- Turning `auraMarker` off refreshes every scene with nothing wanted, which deletes every marker. Turning `auraOfProtection` or `auraOfCourage` off removes only that kind.

### Limits

- Turning `auraMarker` off also removes Courage's Frightened immunity from the sheets. The roll-time chip still drops Frightened's disadvantage on attacks and checks.
- With no GM logged in, a creature that walks out of an Aura of Courage keeps the immunity until a GM logs in and the scene is refreshed.
- Courage follows the existing 0.8.5 rule: 2024 rules only.

- A linked actor with tokens on two scenes gets the marker from whichever scene was refreshed last.
- Disabling the module leaves existing markers on the actors. Turn the setting off first to remove them.
- Token and paladin names go into the description, which is HTML, so they are escaped with `foundry.utils.escapeHTML`. The effect name is plain text.

## 7o. Reactions and Cutting Words (0.9.0)

### What was missing

Every button before 0.9.0 belongs to the person who made the roll. `actorUserCanActFor()` in `engine.js` only returns an actor when the user owns the speaker and may edit the message (`message.canUserModify(game.user, "update")`). Cutting Words turns that around: the bard's player wants to change a roll the GM made. Players can't edit the GM's messages, and the module never fakes GM rights.

What other packages do (checked 2026-11-10):

- dnd5e 6.0.x: the PHB 2024 item (`dnd-players-handbook.classes`, identifier `cutting-words`) has one utility activity, "Cut with Words", with a 60 ft range, that rolls `@scale.bard.inspiration` and spends a Bardic Inspiration use. It never touches the other creature's roll. The SRD 2014 item has the same identifier and a consumption target of `feat:bardic-inspiration`.
- RSR: nothing.
- Gambit's Premades 3.0.5 and CPR 2.0.2: both automate it, but only inside a Midi QoL workflow. Midi is off in dfv, and this module works without it.
- dnd5e doesn't track whether a creature has used its reaction this round, so we don't either.

### How a reaction works

`reactions.js` holds a registry like the roll modifier engine's. A reaction is a plain object registered in `main.js` with `registerReaction()`:

| Field | Where it runs | What it does |
|---|---|---|
| `id`, `rollTypes`, `rules`, `enabled()` | both | Same idea as a modifier. `rollTypes` is a list because Cutting Words works on d20 and damage rolls |
| `appliesTo(message, roll, rollType)` | both | Is this the kind of roll it reacts to? It must not depend on who is looking, since the GM's browser runs it again |
| `findSources(...)` | player | Which of this user's creatures can react, each as `{ actor, source }` |
| `prepare(...)` | player | Optional. Collects what only the player can answer (a die to roll when the sheet has none) or cancels |
| `apply(...)` | GM | Checks again, changes the roll, saves it, then spends the resource. Returns `false` to refuse |
| `undo(...)` | GM | Optional. Puts it back |

Step by step:

1. A card is drawn. `decorateRoll()` in `engine.js` builds the row as before, then adds `reactionButtons()`: one button for each `{ reaction, actor, source }` that `reactionSources()` returns. These don't need the roller's owner or edit rights. The engine still skips messages the user can't see (`message.isContentVisible`), which covers blind rolls and whispers.
2. `reactorsNear()` lists the creatures a user may react with: tokens on the roller's scene whose actor this user owns, one entry per actor at its nearest token, within range. A GM is only offered actors no player owns. Without that, the GM would see a button for every player's bard on every roll the GM makes. A `has` filter (does the actor have the feature?) runs before any measuring, since the GM may run dozens of tokens.
3. The click goes to `useReaction()`. It runs `prepare()`, then `askGM("reaction", { id, messageId, rollIndex, actorUuid, sourceUuid, data })`.
4. On the active GM's browser the `reaction` query handler looks the reaction up by id and re-checks everything it was sent: the reaction is on, the message exists and the sender could see it (`visibleTo()`: blind rolls are hidden from every player, a whisper needs the sender in it), the roll at that index is a d20 or damage roll the reaction accepts, `appliesTo()` agrees, the sender owns the actor (`testUserPermission(user, "OWNER")`, or is a GM), and the feature belongs to that actor. A `BUSY` set stops a double click from running twice at once. Then it calls `apply()`.
5. `socket.js` now passes a handler's answer on: `false` means refused, and `askGM()` returns false. Every older handler returns nothing, which still counts as done. The player sees "couldn't be used on that roll".

### Cutting Words

`modifiers/cutting-words.js`. The rules:

- 2024: when a creature the bard can see within 60 ft makes a damage roll, or succeeds on an ability check or attack roll, the bard spends a Bardic Inspiration use, rolls the die and subtracts it.
- 2014: any attack roll, ability check or damage roll, before the GM says whether it succeeded. A creature that can't hear the bard, or is immune to Charmed, is immune.

What we do:

- **Rolls:** attack messages, ability checks (`isAbilityCheck()`, so initiative is out) and damage rolls that aren't healing (`CONFIG.DND5E.healingTypes`). Never saves. Never a natural 20 or natural 1 attack, since nothing changes those results.
- **2024 "succeeds":** `findSources()` hides the button when the roll had a DC or AC, the total is below it, and this user can see that. Attacks follow dnd5e's Attack Roll Visibility setting (players see hit or miss unless it is "none"), checks follow dnd5e's own `message.shouldDisplayChallenge`. When the user can't tell, the button shows and the use is spent even if the roll had already failed. The owner chose that, so the button never tells a player whether the enemy hit. This check is on the player's side only, because the GM can always see the result and would otherwise refuse.
- **2014:** shown whether or not it succeeded. Hidden when the roller has Charmed in `system.traits.ci`. Hearing is left to the player.
- **Whose rolls:** only a creature hostile to the bard: one token Friendly and the other Hostile (`isHostile()`). Neutral and Secret tokens are on nobody's side. The owner chose hostile only.
- **The bard:** has the feature, isn't Incapacitated or dead, has a Bardic Inspiration use left (`findLinkedItem(actor, feature, "bardic-inspiration")`, which follows the activity's consumption target and falls back to the identifier), and has a token within 60 ft of the roller's token. Range is `gapIn()` in feet with half a foot of slack, the same as the advantage engine. Once per roll for each bard. A damage card counts as one roll.
- **The die:** the bard's `inspiration` scale value (`dieFromScale(..., { single: true })`). If the sheet has none, the player picks one in `prepare()`. The GM side uses the scale value whenever it exists and otherwise accepts only 1d6, 1d8, 1d10 or 1d12.
- **Who rolls:** the GM's browser rolls the die (`rollBonus()`). If the player's browser rolled and sent the number, the GM side would have to trust it. Dice So Nice shows the GM's throw to everyone.
- **d20 rolls:** `subtractFromRoll()` in `rolls.js`, the reverse of `addBonusToRoll()`: the old terms, a `-` operator, the die's terms. The breakdown reads "1d20 + 5 - 1d8". `_total` and `_evaluated` are set by hand like the other roll helpers (internal fields; Roll has no public way to add a term to a finished roll). dnd5e colours the total against the DC or AC again when it redraws the card.
- **Damage:** the die comes off the damage roll with the biggest total and never takes it below 0 (`floor: 0`). The marker shows what really came off. The owner chose this over spreading it across rolls, so the card stays easy to read.
- **Order:** the roll is saved first, then the use is spent (`changeSpent(bardic, 1)`), so a failure never costs the player a use.
- **Used entry:** `{ id: "cuttingWords", name, img, text: "-5", formula, result, rollType, actorUuid, actorName, itemUuid, refundable: true }`, plus `rollIndex`, `before`, `after`, `afterFormula` and `removed` from `subtractFromRoll()`. `rollType` tells the engine which row the marker goes in (`entryRollType()`; older entries still go by their modifier). `actorUuid` decides who gets the undo button.

### Undo

The owner asked for an undo for misclicks. The marker becomes an undo button for whoever owns the bard (`canUndo()`), which includes the GM. The click sends `reactionUndo` with the message and the entry's position. The GM side checks the sender owns the bard, then `undo()` restores the roll from `before` with `restoreRoll()`, marks the entry `refunded` and gives the use back.

Undo only works while nothing else has changed that roll: its total and formula must still match `after` and `afterFormula`. If a Bardic Inspiration was added on top afterwards, restoring `before` would wipe that out too, so the GM side refuses and the player is told the roll has changed.

### Limits

- Damage the GM already applied stays applied. Changing the card later doesn't change hit points. Use Cutting Words on damage before the GM applies it.
- Seeing the creature, still having a reaction, and (2014) the creature hearing the bard are left to the player.
- The roller needs a token on a scene. A roll from a sidebar actor with no token gets no button, since there is nothing to measure.
- The change happens on the GM's browser, so a GM must be connected. With none, the button only warns.

### Later reactions this is built for

Not built yet. They show the design fits:

- **Silvery Barbs:** a d20 that succeeded. The GM side rerolls the d20 and keeps the lower (a `rerollD20()` variant) and spends the caster's slot. Same `reaction` query.
- **Protection fighting style (2024):** an attack against an ally within 5 ft of the reactor. The GM side rolls a second d20 and keeps the lower. `appliesTo()` reads `message.system.targets`.
- **Shield:** an attack whose target is the reactor's own token. Built in 0.9.6 (section 7q): the cast runs in `prepare()` on the player's side, and the GM side still changes the attack card, since the saved AC is on a message only the GM may edit.
- **Interception and Uncanny Dodge:** they cut the damage one target takes. Changing the damage roll would cut it for every target, so these need dnd5e's per-target damage application instead, and may end up as reminders.

## 7n. Aura of Courage (0.8.5)

### What dnd5e already does

The PHB 2024 item (identifier `aura-of-courage`, level 10) has one utility activity and a "Courageous" effect with no changes. Its Foundry note says the effect is for tracking only and does not remove Frightened. So allies get nothing.

### What we add

The 2024 text: you and your allies in your Aura of Protection are immune to Frightened, and a Frightened ally entering the aura is unaffected while there. We do not remove the condition. We only drop its disadvantage.

1. `aurasAround(actor, identifier)` is the aura-finding loop lifted out of `auraReasons()`: same scene, same disposition, feature present, paladin not Incapacitated or dead, roller within `auraReach()` (10 ft, 30 ft from Paladin 18). The paladin is always inside their own aura. Aura of Protection and Aura of Courage both use it.
2. `frightenedReasons(actor)` replaces the old Frightened line in `attackReasons()` and `checkReasons()`. When the roller is Frightened, the rules are modern, the setting is on and an aura is around, it returns `{ key: "courage", who: "courage", mode: 0, paladin, feature }` instead of the disadvantage reason. Mode 0 changes no advantage. Otherwise the old disadvantage reason is returned.
3. The chip uses the new "ward" kind (green, shield icon) in the dialog and on the card.

### Limits

- Needs the Frightened rule in Condition Rules ticked, as before.
- Clicking the chip off in the dialog does nothing, since it has no mode. To get the disadvantage back, turn the setting off.
- The aura reach comes from Paladin class levels, not from the Aura of Protection item, so a paladin with Courage but no Protection item still counts.
- Saves have no Frightened rule, so none is touched.
- Computed when the roll is made. Setting `auraOfCourage` (on by default) turns it off.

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
