# Crowley's QoL

Foundry VTT module for the dnd5e system that adds the small quality of life features the owner (Crowley, GitHub `Crow-ley`) thinks Foundry should already have. It is headed for Foundry's official package listing, so it has to follow Foundry's package rules and AI policy.

- Foundry VTT v14, dnd5e 6.0+ (tested on 6.0.5). 2024 ("modern") rules first. A 2014 ("legacy") option may come later.
- Module id `crowleys-qol`. Never change it.
- Repo: https://github.com/Crow-ley/crowleys-qol

## How we work

**The owner makes every commit.** Never run `git commit`, `git push`, `git tag` or create releases yourself. Write or edit the files, then walk the owner through the git steps.

When giving terminal steps:

- Give PowerShell commands, not Git Bash or MSYS2 commands. Use Windows paths like `C:\Users\weebo\Downloads`, and PowerShell commands (`Expand-Archive`, `Copy-Item`, `Remove-Item`, `Get-ChildItem`) instead of `unzip`, `cp`, `rm`, `ls`. Git itself runs in PowerShell the same way.
- Always start with `cd C:\Users\weebo\crowleys-qol`.
- Give one command per code block, so pasting never runs two lines together.
- Explain in a sentence what each new git command does. The owner is learning.
- Never suggest `--force` without first checking what is on GitHub (`git fetch origin`, then `git log --oneline main..origin/main`). The owner sometimes edits the README on the GitHub website, so the fix is usually `git pull --rebase origin main`.

Local paths on the owner's machine:

- Repo: `C:\Users\weebo\crowleys-qol`
- Installed copy Foundry loads: `C:\Users\weebo\AppData\Local\FoundryVTT\Data\modules\crowleys-qol` (a separate copy, not a link; update it to test)
- dnd5e source: `C:\Users\weebo\AppData\Local\FoundryVTT\Data\systems\dnd5e`
- Ready Set Roll Reforged source: `...\Data\modules\rsreforged`

To test, the owner presses Ctrl+F5 in Foundry and checks the F12 console for `Initializing Crowley's QoL v<version>`, which confirms the newest files loaded.

## The learning doc

There is a "Crowley's QoL: How and Why" doc that explains every file, every decision, and every bug we hit, so the owner can explain the code themselves. Foundry's AI policy requires authors to understand and maintain all their code, and the doc doubles as design notes if a reviewer asks.

Every change needs a matching doc update: what changed, why, and any Foundry or dnd5e behaviour it depends on. Add a row to its change log. If the doc isn't reachable from this session, write the explanation into `docs/how-and-why.md` in the repo instead and tell the owner.

## Writing style

All prose (chat replies, doc text, README, comments) avoids the tells in Wikipedia's "Signs of AI writing" guide. Treat these as hard rules: no em dashes, no "not X but Y" constructions, no lists of three for rhythm, no words like "delve", "seamless", "robust", "leverage", no summary sentence at the end of a reply. Plain and direct.

## Versions and releases

- Bump `version` in `module.json` for every change that goes to the owner.
- Patch numbers (0.2.1, 0.2.2, ...) for single features and fixes. Adding one ability like Tactical Mind is a patch.
- Minor jumps (0.3.0 up to 0.9.0) are saved for big changes, such as a new system the abilities share (the roll modifier engine was one) or a large batch of features. Ask the owner when it isn't clear.
- Releases are made by the owner on GitHub with a tag like `v0.2.1`. `.github/workflows/release.yml` copies the tag into `module.json`, zips `module.json scripts styles lang LICENSE README.md`, and attaches `module.json` and `module.zip`.
- Only release versions players would notice. Internal refactors can be committed without a release.
- The README is owner-maintained. Keep its feature list current when a feature ships, and don't overwrite the owner's edits.

## Foundry rules this module follows

- Namespace everything: settings `crowleys-qol.*`, flags `flags.crowleys-qol`, CSS classes `crowleys-qol-*`, language keys `CROWLEYS_QOL.*`.
- All player-facing text comes from `lang/en.json` via `game.i18n`.
- Register settings in the `init` hook.
- Never edit Foundry, dnd5e or other modules' files. Add behaviour through hooks and the DOM.
- Respect permissions. Only owners of an actor see its buttons. Only users allowed to edit a message (`message.canUserModify(game.user, "update")`) can change it. Never fake GM rights.
- Prefer public API. Where internals are used (`roll._total`, `roll._evaluated`), say so in a comment and in the doc.
- Keep backwards compatibility with data older versions saved on chat messages.
- Don't copy code from other modules (RSR is GPL). Reading it to learn how it works is fine.

## Architecture

```
scripts/
  main.js            entry point: settings, then registers each roll modifier
  constants.js       MODULE_ID, I18N prefix
  settings.js        game.settings.register calls
  socket.js          askGM() / registerSocketHandler(): player requests that the active GM's client carries out, as Foundry User queries (0.8.1)
  roll-mods/
    engine.js        finds d20 and damage rolls in chat, draws the row of buttons and "used" markers, handles clicks
    reactions.js     reactions on someone else's roll (0.9.0): registry, reactorsNear(), isHostile(), GM queries reaction and reactionUndo
    rolls.js         read/modify/save a message's rolls (plain dnd5e and RSR), rulesVersion(), message type checks, rerollD20(), subtractFromRoll(), restoreRoll()
    dice.js          die-finding helpers (flags, class scale values, text, prompt)
    items.js         findLinkedItem() (the item a feature spends uses of) and changeSpent()
    card-rolls.js    rollFromCard(): another attack/damage from an activity's card, linked by system.origin, spends nothing (optional damage config and flags)
    distance.js      gapBetween() tokens in scene units (nearest occupied squares, at saved positions since 0.9.3), savedPosition(), gapIn() and withinFeet() (moved from advantage.js in 0.9.0), speakerToken(), tokenDocument(), tokenCenter()
    damage-bonus.js  rollExtraDamage(), attackFor(), targets, concentration, once-per-turn helpers for damage buttons
    advantage.js     advantage engine (0.6.0): condition reasons on dnd5e.preRollD20TestV2, dialog and card chips, auto-fail saves, uses up Sap and Vex; distance rules (0.7.0): prone by distance, auto-crit, range, nearby foe, Dodging, Hiding; AC5E bonus parts, crit thresholds and damage bonuses (0.8.0); Aura of Protection on saves (0.8.3); Aura of Courage drops Frightened disadvantage (0.8.5)
    aura-marker.js   token effects on creatures in a paladin's aura, placed by the active GM: Protection icon (0.9.1), Courage with Frightened immunity (0.9.2)
    ac5e-flags.js    reads plain AC5E flags from effects (parseKey, parseValue, ac5eReasons), uses up "once" effects, GM handler ac5eOnce (0.8.0)
    modifiers/       one file per ability
      bardic-inspiration.js
      tactical-mind.js
      peerless-skill.js    Lore bard: Bardic Inspiration die on a failed check or attack, use spent only on success
      cutting-words.js     Lore bard reaction (0.9.0): Bardic Inspiration die off a hostile creature's attack, check or damage within 60 ft, GM side
      precision-attack.js  Battle Master: Superiority Die on a missed attack, always spent
      indomitable.js       fighter: reroll a failed save plus Fighter level (rerollD20)
      heroic-inspiration.js any character: reroll a d20 while the sheet's inspiration is on (rerollD20)
      sneak-attack.js    also exports sneakAttackFor(), rollSneakDice() and the once-per-turn helpers
      cunning-strike.js  picker next to Sneak Attack, posts the PHB strike activity or asks the GM to roll saves
      divine-smite.js    slot picker on melee hits, radiant damage added to the hit, spends the slot
      mark-and-hex.js    Hunter's Mark and Hex dice while concentrating, target must carry the caster's effect
      colossus-slayer.js 1d8 once per turn when the target is below its HP maximum
      savage-attacker.js rerolls the weapon's damage roll and keeps the higher
      weapon-masteries.js Graze, Topple, Cleave, Slow, Push, Sap, Vex, Nick (reminder icon) under attack rolls; GM query handlers; effectMastery(), placeEffect(), untilYourNextTurn()
      chromatic-orb.js   leap button under orb damage with matching d8s
      multi-ray.js       next ray/dart/beam button on Scorching Ray, Magic Missile, Eldritch Blast cards
styles/crowleys-qol.css
lang/en.json
```

### Roll modifier engine

Abilities that change a roll after it is in chat are plain objects registered with `registerRollModifier()` in `main.js`. Buttons appear in registration order.

| Field | Purpose |
|---|---|
| `id` | Unique name, also stored on the message when used |
| `rollType` | `"d20"` (default) or `"damage"`: which roll on the message the button goes under. `"usage"`: the button goes at the bottom of an activity's own card (`message.type === "usage"`), `rollIndex` is -1 |
| `rules` | `["modern"]`, `["legacy"]` or both, matched against dnd5e's `rulesVersion` setting |
| `oncePerRoll` | Hide its button after it's used on that roll |
| `enabled()` | Optional, e.g. a setting toggle |
| `findSource(actor, { message, roll, rollIndex })` | Return `{ uuid, name, img, label?, uses? }` of the effect/item that grants it, or null. `uses` (a number) is drawn as a badge on the button |
| `use({ message, rollIndex, actor, source, event })` | Do the work. `event` is the click (Shift, Alt, Ctrl). d20 bonuses use `rollBonus` and `addBonusToRoll`; extra damage builds a `CONFIG.Dice.DamageRoll` and uses `addRollToMessage` (all in `rolls.js`) |
| `usedTooltip(entry)` | Optional hover text for the used marker |
| `refund({ message, entryIndex, entry, actor })` | Optional. Give back what `use` spent. The marker for an entry saved with `refundable: true` becomes a refund button until the entry has `refunded: true` |
| `refundTooltip(entry)` | Optional hover text for the refund button |

`registerRowExtra(fn)` (0.6.0) adds elements at the start of every roll row for every viewer, owner or not: `fn(message, roll, rollIndex, rollType)` returns a list of elements. The advantage engine's `cardChips()` is the only one so far.

Used abilities are stored as a list at `flags.crowleys-qol.used` (`{ id, name, img, text, ... }`). `getUsedEntries()` also reads the 0.1.0 flag `flags.crowleys-qol.bardicInspiration`. Change an entry later with `updateUsedEntry()`; never reorder the list, since refund buttons store the entry's index.

Save the changed roll before spending the resource (deleting the effect, using an item use), so a failure never costs the player anything.

### Reactions (0.9.0)

A reaction is a player's own creature acting on someone else's roll, usually the GM's (How and Why 7o). Registered with `registerReaction()` in `main.js`; `engine.js` draws its buttons in the same row after the roller's own, for any viewer who can see the roll.

| Field | Where | Purpose |
|---|---|---|
| `id`, `rules`, `enabled()` | both | As for modifiers |
| `rollTypes` | both | List: `["d20"]`, `["damage"]` or both |
| `appliesTo(message, roll, rollType)` | both | Kind of roll it reacts to. Must not depend on the viewer, since the GM side runs it again |
| `findSources({ message, roll, rollIndex, rollType, user, used })` | player | `[{ actor, source }]` for this user's creatures, usually from `reactorsNear(rollerToken, user, feet, has)` |
| `prepare({ message, rollIndex, actor, source, event })` | player | Optional. Data for the GM (a picked die), or null to cancel |
| `apply({ message, rollIndex, roll, rollType, actor, source, data, user })` | GM | Re-check, change and save the roll, then spend. Return false to refuse |
| `undo({ message, entryIndex, entry, actor, user })` | GM | Optional. The marker of a `refundable` entry becomes an undo button for the owner of `entry.actorUuid` |

A click sends `askGM("reaction", { id, messageId, rollIndex, actorUuid, sourceUuid, data })`; the handler checks the reaction is on, the sender could see the message (`visibleTo()`: blind refused for players, whispers need the sender), the roll type, `appliesTo()`, ownership and that the source belongs to the actor, then calls `apply()`. Reaction entries carry `rollType` (which row the marker goes in) and `actorUuid`. A GM is only offered actors no player owns.

### Hard-won gotchas (don't undo these)

- **dnd5e 6 redraws cards after `renderChatMessageHTML`**, erasing anything added there. The engine also listens to `dnd5e.renderChatMessage`. Drawing must be idempotent (it checks whether the anchor's next sibling is already a `.crowleys-qol-mods` row).
- **dnd5e 6 attacks and damage are separate hidden messages.** The item card shows `.card-summary[data-message-id]` rows. Decorate those using the message from `data-message-id`, and edit that message.
- **dnd5e 6 draws each roll as `<button class="dice-roll">` inside `section.icon-row`.** Our row goes after that section (0.3.0). Before that our buttons sat inside dnd5e's roll button, which is where the swallowed clicks of 0.1.x came from. Never put our buttons back inside `.dice-roll`.
- **RSR draws its own sections after render hooks finish.** A `MutationObserver` on `document.body` catches `.rsr-multiroll` (d20, row goes after it) and `.rsr-damage` (damage, row goes after its `.dice-roll`). The owning message id is on `[data-rsr-message-id]`. On checks and saves RSR swaps dnd5e's `.icon-row` for its own section after our render hook drew a row, so each row carries `data-roll-message-id` and `data-roll-type`, an RSR row removes any other row for that roll in the same `.chat-message`, and a dnd5e row gives way to one already there (0.5.0; before that the card showed every button twice). Older RSR layouts store rolls in `flags.rsreforged.rolls` instead of `message.rolls`; `rolls.js` handles both.
- **Clicks:** dnd5e may copy card HTML (losing listeners). Buttons carry everything in `data-` attributes, one capture-phase listener on `window` handles clicks, and it falls back to checking the click position against each button's `getBoundingClientRect()` within the clicked `.chat-message` only (0.8.1; before that every click anywhere measured every button in the chat log). CSS forces `pointer-events: auto` and a z-index.
- **Damage on dnd5e 6:** the card total is the sum of every `DamageRoll` in `message.rolls`, and damage is applied per roll by `options.type`. Extra damage is a new roll appended to the message, never merged into the weapon's roll. `isCritical: true` on a new `DamageRoll` makes dnd5e double its dice. Find the attack with `message.getOriginatingMessage().getAssociatedRolls("attack")`, the weapon with `message.getAssociatedItem()`.
- **RSR hides the usage card's Attack and Damage buttons** once it shows that roll (`representedActions` in RSR's `native-render.js`). That's why multi-ray spells need our own button. Extra rolls from a card go through `rollFromCard()`, which calls the activity's `rollAttack`/`rollDamage` with `{ data: { system: { origin: usage.id } } }` and no dialog. Never pass the click event to dnd5e there: `BasicRoll.buildPost` takes `system.origin` from `event.target.closest("[data-message-id]")`, which can be a different message's summary row.
- **Cast level** is `item.getRollData().item.level` on `message.getAssociatedItem({ scaled: true })`. `item.system.level` is the spell's base level. Count rolls already made from a card with `usage.getAssociatedRolls("attack" | "damage")`.
- **GM requests** (`socket.js`): since 0.8.1 `askGM()` is Foundry's `User#query` (`CONFIG.queries["crowleys-qol.<action>"]`, registered in `init`). The server stamps the real sender, so the `user` a handler gets is verified (up to 0.8.0 a module socket carried a `userId` the player's client chose; `"socket": true` is gone from module.json). `askGM()` awaits the GM's answer and returns false when the handler threw or returned `false` (a refusal, since 0.9.0; returning nothing counts as done), so callers only mark a use after it worked. Only `game.users.activeGM` acts, and every handler still re-checks what it was sent (actor ownership with `testUserPermission(user, "OWNER")`, that the activity belongs to that actor, the DC read from the activity). Names that go into chat or dialog HTML are escaped with `foundry.utils.escapeHTML` (token and actor names are player data).
- **Cunning Strike data:** the PHB Cunning Strike and Devious Strikes items have one activity per effect (save activities with the condition's Active Effect, Withdraw is utility), found by activity name. Dice costs are only in the description, so they live in `STRIKES` in `cunning-strike.js`. Sneak Attack and Cunning Strike share one "Sneak Attack used" check per roll and per turn.
- **Once per turn** for any damage button: `usedThisTurn(actor, flag)` / `markUsedThisTurn(actor, flag)` in `damage-bonus.js`, one actor flag each (`sneakAttackTurn`, `divineSmiteTurn`, `colossusSlayerTurn`, `savageAttackerTurn`). Only a started combat with the actor as a combatant counts.
- **Whose mark is it:** effects dnd5e applies from a concentration spell carry `flags.dnd5e.dependentOn` (the caster's concentration effect uuid). `hasEffectFrom()` checks that, then `system.origin.activity`. Hunter's Mark's status is `marked`, Hex's is `cursed`. Concentration spells are `actor.concentration.items`.
- **Targets of a damage roll:** `message.system.targets` (`{ actor, token }` uuids saved when it was rolled), else `game.user.targets`. Colossus Slayer reads the target's HP on the player's side; the owner accepted that the button showing hints at enemy HP.
- **Rerolling a d20** (Indomitable, Heroic Inspiration) uses `rerollD20()` in `rolls.js`. It builds a fresh `new RollClass("1d20", {}, { ...options, configured: false })`, so dnd5e's own `configureModifiers()` applies the original's advantage mode, Halfling Lucky, Reliable Talent and thresholds again. It keeps `terms.slice(1)` (earlier bonuses), passes the original options to `fromTerms` (so `configured: true` stops a second configuration and the DC colouring survives), and sets `_total` and `_evaluated` by hand like the combining pattern below. It reads `terms[0].total` for the old d20, a dnd5e/Foundry detail. Rerolling an attack leaves its already-rolled damage alone.
- **Dice scale values** have a number as well as a die: the Battle Master's `superiority` is 4d8 at level 3. `.formula` is `4d8`, `.die` is `d8`. A maneuver rolls one die, so `dieFromScale(actor, "superiority", { single: true })` reads `.die`. The bard's `inspiration` is one die either way.
- **Buttons re-enable after every click** (0.5.0, `finally` in `onButtonClick`). A use that stops early with a warning ("target first") leaves the button on screen, and it used to stay disabled until the card redrew.
- **Weapon masteries:** dnd5e stores the mastery on the attack message (`system.mastery`, also `roll.options.mastery`) only when the attacker has mastered that weapon. NPCs rarely have it, hence the `npcMasteries` setting that reads `weapon.system.mastery`. Saved targets are `system.targets` descriptors `{ token, actor, name, ac }` (no `uuid` field). GM-side handlers take only a message id and a target token uuid, re-check ownership and the mastery from the message, and set a `${mastery}Done` flag on the message so each mastery applies once per attack. Push posts a chat line from the GM side (`announce()`, copies the attack's whisper and blind). Slow had one too; the owner tried it and asked for it to go, since the effect on the target is enough. Graze at a +0 or lower modifier is a passive reminder saying why, not a missing button. When dnd5e's `attackRollVisibility` is "none" and the user isn't a GM, `showFor()` shows every mastery regardless of hit or miss (the owner's choice, so buttons don't leak the result). GM handlers apply even on a miss and, when the result was wrong, `noteForGM()` whispers the GMs a note whose `flags.crowleys-qol.undo` (`push` from-position, `slow` previous effect data, `topple`, `graze` message id, `cleave` attack id) drives the Undo button (`initMasteryNotes()`). Graze and Cleave run on the player's client, so a `createChatMessage` hook on the active GM checks them through `flags.crowleys-qol.attack` / `cleaveFrom`. Push always offers 5/10 ft and moves 1 or 2 grid spaces, whatever the scene's units. Push and Slow get a GM Undo note on every use (`applied: true` note text), and their used entries are `refundable`, so the player's marker is an undo button that sends `masteryUndo`; the GM finds the note through the attack's `undoNote.<key>` flag. `runNoteUndo()` is shared by both buttons: it undoes, marks the note "Undone.", resets `${key}Done` and marks the used entry `refunded`. Push and Slow skip `oncePerRoll` and use `activeUse()` instead, so the button comes back after an undo.
- **Effects that end on the attacker's turn** (Slow, Sap, Vex): Foundry v14 ends an effect when `duration.remaining <= 0` AND its `duration.expiry` event fires for the combatant in `start.combatant`. `untilYourNextTurn(actor, "turnStart" | "turnEnd")` sets `start.combatant` to the attacker's combatant and `duration: { value: 1, units: "turns" }`, or 2 turns for `"turnEnd"` (Vex): Foundry counts every combatant's turn, and with the attacker last in initiative the new round can count one turn before the attacker's own turnEnd fires, so 1 turn could end Vex at the end of the turn it was made. Effect changes live in `system.changes` as `{ key, type: "add", value }`.
- **Sap, Vex and the GM undo kinds** (0.6.0): Slow, Sap and Vex are built by `effectMastery(key, marker)` and placed GM-side by `placeEffect(holder, data, matches)`, which restarts a matching effect. Sap goes on the target (`flags.crowleys-qol.mastery: "sap"`), Vex on the attacker with `target` (token uuid) and `targetActor` flags, one per target. Their notes use undo `kind: "effect"` with `holder` (token or actor uuid). `undoMastery()` still reads 0.5.0's `kind: "slow"` (with `token`). `masteryUndo` accepts push, slow, sap, vex. The effects do nothing alone: `advantage.js` reads them on the next attack and `dnd5e.rollAttackV2` deletes the effect behind every reason that wasn't clicked off.
- **Advantage engine** (0.6.0, `advantage.js`): every attack, check, skill, tool and save calls `dnd5e.preRollD20TestV2` (all have `d20Test` in `hookNames`; initiative, with `initiativeDialog`, is skipped on purpose). Reasons go in `roll.options["crowleys-qol"] = { reasons: [{ key, mode, who, status?, target?, effect?, off? }], base: { advantage, disadvantage }, autoFail? }`; `applyReasons()` sets `options.advantage/disadvantage` from `base` plus the reasons that aren't `off`, and dnd5e's `D20Roll.applyKeybindings` (right after the hooks) turns both into `advantageMode`, cancelling to normal when both are set. Roll options are saved with the message, so `cardChips()` reads them later. Target rules only with exactly one target. `has()` mirrors `hasConditionEffect` (immunity via `system.traits.ci`, `exhaustion-N` by level). Grappled skips the grappler found from the effect's `origin` (dnd5e's Grapple activity sets it); no origin counts against everyone. The dialog chip edits `app.config.rolls[i].options` (the dialog's own config, which `_finalizeRolls` deep-clones on submit), resets `advantageMode` (picks the highlighted button), then `app.rebuild()` and `render({ parts: ["buttons"] })`. Auto-fail: `dnd5e.postD20TestRollConfiguration` wraps that one roll's `evaluate()` and `forceFail()` sets `_total` to DC - 1 (internal, like addBonusToRoll) and `autoFail.forced`, which makes the engine draw no buttons under it. dnd5e has no hook between evaluate and posting.
- **Token positions mid-move** (0.9.3): Foundry v14 copies the animated position into the TokenDocument on every frame of a move (`Token#animateFrame`), so `token.x`/`token.y` are wrong until the slide ends. Distances use `savedPosition(token)` (`token._source`) in `distance.js`, and `getOccupiedGridSpaceOffsets(token._source)`. Read positions that way in new code too.
- **Distance rules** (0.7.0, `distanceReasons()` in `advantage.js`): measured from `attackerToken(actor)` (the actor's own token if unlinked, else the user's controlled token, else `getActiveTokens()[0]`) to the single target with `gapBetween`, converted with `dnd5e.utils.convertLength`; "within 5 ft" allows 5.5 ft for metric squares. Range comes from `attackRange(activity, mode)`: a weapon reads `item.system.range` (value/long for ranged or thrown, reach or 5 ft for melee) unless `activity.range.override`; other activities read `activity.range`, where dnd5e has already copied long range into `value`, so spells have no long range; Touch is 5 ft, Self is skipped. Ranged means `activity.getActionType(attackMode)` starts with "r". The attack mode can change in the dialog after `preRollD20TestV2`, so attack data always stores `mode`, and `dnd5e.postBuildAttackRollConfig` recomputes the reasons when the built roll's `options.attackMode` differs, keeping reasons clicked off (`sameReason`), and redraws the buttons on a `setTimeout`. During `_finalizeRolls` the mode matches, so the button the player clicked keeps its `advantageMode`. Out of range warns and draws a grey `warn` chip (mode 0), the owner's choice over blocking. Auto-crit is a mode-0 `who: "crit"` reason; `forceCrit()` runs in the same evaluate wrap as `forceFail()` and, on a hit against `options.target` that isn't a natural 1, sets `options.criticalSuccess` and `d20.options.criticalSuccess` to the d20's result (public roll options; dnd5e's `isCritical` and RSR's `getCritTypeForDie` both read them). Nearby foe: opposite `disposition`, not `hidden`, not Invisible, Hiding, Incapacitated or dead; Crossbow Expert and 2024 Spell Sniper by item identifier. Dodging follows dnd5e's own `hasConditionEffect` exception (Incapacitated or a `noMovement` condition). Hiding is dnd5e's `hiding` status; the attacker's comes off in `dnd5e.rollAttackV2` (`consume: "hiding"`), the owner's choice. New rules are ticked once in older worlds by `migrateSettings()` (`ADDED_CHOICES`, flag `distanceRulesAdded`). `pickAttackMode()` (setting `autoThrown`, the owner's idea) sets `config.attackMode` in the pre-roll hook for weapons with the `thr` property and at least one melee mode in `system.attackModes`: `thrown` (or `thrown-offhand` after `offhand`) when the single target is out of reach, the first melee mode (or `offhand` after `thrown-offhand`) when in reach. Both the dialog (its Attack Mode field reads `config.attackMode`) and quick rolls (`buildConfig` reads `process.attackMode`) use it, and dnd5e then remembers it as the weapon's last mode.
- **AC5E flags** (0.8.0, `ac5e-flags.js`, How and Why 7l): reads `flags.automated-conditions-5e.[grants.]{attack,save,check,damage}.{advantage,disadvantage,bonus,criticalThreshold}` (and the `flags.ac5e.` prefix) from `effect.system.changes` on `actor.appliedEffects`, never from actor flags (DDB's change type `ac5e` does nothing without AC5E). Values split on `;`; accepted: condition empty, `true` or a positive integer; `bonus=<formula>` (digits, d, + - * / ( ), [flavour], then `Roll.validate`); `set=1..20` for thresholds; `once`. Anything else skips the change. Never `eval`. `grants.` only for attack and damage with one target; `grants.save`/`grants.check` skipped (no known caller). Reasons are `who: "ac5e"` with `kind`, `source` (effect name; `effect` is Sap/Vex's uuid), `uuid`, `part`, `threshold`, `once`, `grants`. Bonuses go into `roll.parts` via `applyParts()`, which tracks its own parts in `data.parts`; thresholds via `base.criticalSuccess` in `applyReasons()`. Damage uses `dnd5e.preRollDamageV2`, first roll only, `data.damage: true` (no advantage), plus `renderDamageRollConfigurationDialog` chips. `onPostBuildAttack` keeps the old AC5E reasons. `consumeOnce()` runs on `postD20TestRollConfiguration`/`postDamageRollConfiguration`: delete, or disable when the parent is an Item; not owned goes to the GM query `ac5eOnce`, which only touches effects with a `once` change on a `grants.` key (0.8.1; a non-grants effect sits on the roller, who owns it, so a request for one is bogus). Everything is off while AC5E is active (`ac5eFlagsOn()`), setting `ac5eFlags`.
- **Aura markers** (0.9.1, `aura-marker.js`, How and Why 7p): one ActiveEffect per aura kind (`flags.crowleys-qol.auraMarker`, `auraKind` `protection`/`courage`, none means protection). Protection has no `changes`; the bonus stays in `auraReasons()` at roll time. Courage (0.9.2) adds `frightened` to `system.traits.ci.value` (a SetField "add" is a union in v14), so dnd5e drops the status and the sheet shows the immunity; `frightenedReasons()` still draws the Courage chip from the silenced Frightened effect. dnd5e never checks `traits.ci` when applying an effect, so `preCreateActiveEffect` (`onPreCreateEffect()`, 0.9.4) refuses new Frightened effects on a Courage-marked actor (or strips the status) and posts a chat line with an "Apply anyway" button (0.9.5: creates past the check with option `crowleys-qol.allowFrightened`, adds a priority-100 `subtract` of `frightened` from `traits.ci.value` and flag `frightenedAnyway`, which also turns off the Courage chip); saves from a card whose activity applies Frightened get an "Immune to Frightened" chip (`frightensOnFail()` via the message config's `system.origin`). Only the active GM writes markers. Foundry v14 draws an effect on a token only when `showIcon` is `ALWAYS`, or `CONDITIONAL` with a duration, so the marker sets `CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS`. The GM side measures from each token with `aurasAroundToken()`, never `attackerToken()` (that reads the user's selected token). Effect hooks skip our own markers, or every marker would trigger another refresh. Refreshes are debounced and chained per scene.
- **Push** moves the token on the GM's side with `update({ x, y, action: "displace" })` (forced movement) after `CONFIG.Canvas.polygonBackends.move.testCollision` finds no wall, trying 10 ft then 5 ft. Wall data comes from the canvas, so the GM must be viewing that scene.
- **Cleave's damage** uses `rollDamage({ ability: "none" })`: dnd5e sets `@mod` from that ability, and "none" has no modifier. A negative modifier keeps the real ability. The Cleave attack carries `flags.crowleys-qol.cleave` so it can't Cleave again.
- **Messages a reroll or bonus skips:** initiative checks and death saves (`isSettledD20`). dnd5e already acted on those results (combat tracker, death save tally). Indomitable excludes death saves with `isSavingThrow`.
- **Peerless Skill** is a College of Lore feature (level 14) and covers attacks as well as checks; it spends Bardic Inspiration (found through its activity's consumption target, `findLinkedItem`). Precision Attack spends Combat Superiority the same way. Both skip a natural 20 or natural 1 attack (`roll.isCritical` / `roll.isFumble`).
- **Dice So Nice 6 animates rolls added to a message** (its `updateChatMessage` hook compares the `rolls` count before and after). So `addRollToMessage()` never calls `showForRoll` unless the rolls live in RSR's flag, and `rollExtraDamage()` doesn't either (0.6.1; before that, extra damage dice showed twice). Bonuses and rerolls that replace a roll keep their own `showForRoll`, since the count doesn't change.
- **Combining rolls** follows the same pattern as RSR's Add Bonus: `RollClass.fromTerms([...cloned terms, OperatorTerm("+"), ...bonus terms])`, copy `options`, delete `rsreforgedCriticalBase`, set `_total` and `_evaluated`.

## Roadmap

Only abilities dnd5e doesn't already automate (Guidance, Bless, Lucky's advantage are handled by the system). The goal is reminding players and skipping dice math, not enforcing timing rules, so buttons on the chat card after the roll are fine.

1. **0.2.1 Tactical Mind** (fighter, 2024): built. Check messages are `message.type === "check"` (initiative excluded via `system.type`), the DC is `roll.options.target`, Tactical Mind is found by identifier `tactical-mind`, Second Wind through Tactical Mind's `itemUses` consumption target or identifier `second-wind`, and uses are spent through `system.uses.spent`. Chris's Premades had a Tactical Mind automation on v13; its v14 build (2.0.2) doesn't. If it returns, owners can turn ours off with its setting.
2. **0.3.0 Sneak Attack** (rogue, both rules) and the icon row layout: built. Button on Finesse or Ranged weapon damage, once per turn in a started combat the rogue is a combatant in (actor flag `flags.crowleys-qol.sneakAttackTurn` = `combatId.round.turn`; until 0.3.2 any started combat counted, so a forgotten encounter locked it), hidden when the attack had disadvantage or missed a known AC. Dice from the class scale value whose key contains "sneak". The ally-adjacent rule is left to the player. CPR 2.0.2 has 2024 Sneak Attack code, but it needs CAT and only supports dnd5e up to 5.9.9.
3. **0.3.1 Multiple rays and Chromatic Orb leap**: built. Next ray/dart/beam button on Scorching Ray (`level + 1`), Magic Missile (`level + 2`) and Eldritch Blast (`floor((cantripLevel + 1) / 6) + 1`) cards, Shift-click rolls all. Chromatic Orb (2024) leap button under damage with matching d8s, max leaps = cast level. Witch Bolt was left out on purpose: its Player's Handbook item already has a slot-free "Bonus Action Damage" activity on the sheet.
4. **0.3.2 Cunning Strike** (rogue 2024): built. Second icon next to Sneak Attack opens a picker (1 effect, 2 with Improved Cunning Strike, Devious Strikes options at 14), rolls `(dice - cost)d6`, then posts each effect's PHB activity card. Optional setting (off): the GM's client rolls the targets' saves and applies the effect over the module socket. First use of the socket, which Cutting Words can reuse.
5. **0.4.0 Damage bonuses** (2024): built. Divine Smite (spell slot, pact slot or the Paladin's Smite free use, picker with a Fiend/Undead box, once per turn), Hunter's Mark and Hex (while concentrating, target must carry the caster's effect), Colossus Slayer (target below max HP, once per turn), Savage Attacker (reroll the weapon roll, keep the higher, once per turn). All add to the hit's own damage roll instead of dnd5e's separate cards.
5b. **0.4.0 d20 rerolls and bonuses** (2024): built. Peerless Skill (Lore bard, checks and attacks), Precision Attack (Battle Master, miss against a known AC or no AC, hidden on natural 1 and 20), Indomitable (failed save, plus Fighter level), Heroic Inspiration (any d20 while the sheet's inspiration is on). dnd5e 6.0.6, RSR 6.0.5, Midi QoL 14.0.20 and CPR 2.0.2 handle none of them (checked 2026-11-07; CPR's "Indomitable Might" is the barbarian feature). Rerolls replace the d20 and keep the whole roll's advantage mode, a choice the owner made over letting the player pick one die.
5c. **Replacing WM5E and AC5E** (owner chose all four phases, 2026-11-08). Research notes: `side-session-notes/.../masteries-and-conditions-research.md` (outside the repo) and How and Why section 7i. WM5E's licence forbids reuse, so masteries are built from the 2024 rules only. AC5E is MIT, but we still write our own.
    - **0.5.0 Phase A, masteries without the engine**: built. Graze, Topple, Cleave, Slow, Push, Nick reminder. One multi-select setting `masteries`, plus `masteryAutoSaves` and `npcMasteries`.
    - **0.6.0 Phase B, advantage engine**: built (How and Why 7j). One hook, `dnd5e.preRollD20TestV2`; reasons as clickable chips in the roll dialog and chips on the card (`advantageCardChips`). Attacker Blinded, Frightened, Poisoned, Prone, Restrained, 2024 Grappled (not against the grappler), Invisible; target Blinded, Paralyzed, Petrified, Restrained, Stunned, Unconscious, Invisible; legacy Exhaustion 3 and Heavily Encumbered from dnd5e's own `attackDisadvantage`/`physicalAttackDisadvantage` sets; Frightened checks. One multi-select `conditionRules`. Str/Dex saves of Paralyzed, Petrified, Stunned, Unconscious creatures forced to fail (`autoFailSaves`), as the owner chose. Sap and Vex with the Slow undo pattern, added to `masteries`. A saved pre-0.6.0 list leaves them unticked, so `migrateSettings()` in `settings.js` (on `ready`, active GM only) ticks them once and sets the hidden `sapVexAdded` flag so a later untick sticks. The owner missed them unticked in testing, hence the fix.
    - **0.7.0 Phase C, distance rules**: built (How and Why 7k). Prone target by distance, auto-crit within 5 ft of a Paralyzed or Unconscious target (forced, the owner's choice), long range, out of range (warn only), a foe next to a ranged attacker, Dodging target, Hiding attacker (removed after the attack) and target. Six new `conditionRules` ticks. dnd5e 6.0.6 and RSR handle none of them (checked 2026-11-08). Unseen attackers by vision are not covered; only the Hiding status.
    - **0.8.0 Phase D, AC5E flags from DDB Importer**: built (How and Why 7l). Plain values only, all four kinds, `once` supported (both the owner's choices, 2026-11-08). Setting `ac5eFlags`. In dfv only "Freyja's Allure" on Syrena Flova uses one today.
5d. **0.8.3 Aura of Protection** (paladin, both rules): built (How and Why 7m). dnd5e's PHB item only has a transfer effect on the paladin's own saves, so `auraReasons()` in `advantage.js` adds the best same-disposition paladin's Charisma modifier (min +1) within 10 ft (30 ft at Paladin 18) to saves, death and concentration saves included, as a bonus part. `ownAuraInRoll()` takes off what the paladin's own "Protected" effect already added. Setting `auraOfProtection`. 0.9.1 adds a token icon on creatures in the aura (`aura-marker.js`, setting `auraMarker`). Spell auras (Spirit Guardians and the like) are dnd5e's emanation regions and its Apply Active Effect region behavior, and Wild Shape is its Transform activity, so neither is ours to build.
5e. **0.8.5 Aura of Courage** (paladin 10, 2024 only): built (How and Why 7n). dnd5e's PHB item has only a note and an unused "Courageous" effect. `aurasAround()` (shared with Aura of Protection) finds the paladins, `frightenedReasons()` swaps the Frightened disadvantage for a mode-0 `who: "courage"` chip on attacks and checks. The Frightened effect is left alone. Setting `auraOfCourage`. 0.9.2 adds an "In Aura of Courage" token effect with Frightened immunity (`aura-marker.js`).
6. **0.9.0 Reactions and Cutting Words** (bard, both rules): built (How and Why 7o). New shared `reactions.js` for a player's creature acting on someone else's roll through the GM query. Cutting Words on attack rolls, ability checks and damage of a creature hostile to the bard (opposite token dispositions, the owner's choice) within 60 ft. 2024: hidden on a roll the player can see failed; when hit or miss or the DC is hidden, shown and spent either way (owner's choice, nothing leaks). 2014: any of those rolls, not on a creature immune to Charmed. The GM's browser rolls the die and subtracts it with `subtractFromRoll()`; damage comes off the biggest damage roll, floor 0 (owner's choice). Undo for the bard's owner while the roll's total and formula still match what Cutting Words left. dnd5e 6.0.x only rolls the die; Gambit's Premades and CPR need Midi QoL (checked 2026-11-10). dnd5e tracks no reaction use, so neither do we. Later reactions planned to fit: Silvery Barbs, Protection fighting style, Shield (player side, needs a "no GM" `apply`), Interception and Uncanny Dodge (per-target damage, maybe reminders).

Portent is out of scope. The owner decided against it, so don't build or suggest it.

Later possibilities: spending inspiration on GM-requested rolls (same socket), ammunition recovery after combat, turn-start reminders, a 2014 rules variant per ability.

Before building an ability, check it isn't already handled by dnd5e, RSR, Midi QoL or Chris's Premades, and give each ability its own enable setting. All four are installed, but in the `dfv` world (checked 2026-11-02) only RSR is switched on; CPR, Midi QoL and CAT are off.

## Testing

There is no Foundry in this environment. Before handing files over:

- `node --check` every changed JS file and parse every JSON file.
- Confirm every `${I18N}.…` key used in code exists in `lang/en.json`.
- If the session can run a browser (Playwright/Chromium), smoke test the engine against a fake chat card with stubbed `game`, `Hooks`, `ChatMessage`, `Roll`, `CONFIG.Dice.D20Roll` and `CONFIG.Dice.DamageRoll` globals.

Then ask the owner to test in their world on a plain dnd5e card and an RSR card, as both GM and player, before they commit.
