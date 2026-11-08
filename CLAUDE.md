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
  socket.js          askGM() / registerSocketHandler(): player requests that the active GM's client carries out
  roll-mods/
    engine.js        finds d20 and damage rolls in chat, draws the row of buttons and "used" markers, handles clicks
    rolls.js         read/modify/save a message's rolls (plain dnd5e and RSR), rulesVersion(), message type checks, rerollD20()
    dice.js          die-finding helpers (flags, class scale values, text, prompt)
    items.js         findLinkedItem() (the item a feature spends uses of) and changeSpent()
    card-rolls.js    rollFromCard(): another attack/damage from an activity's card, linked by system.origin, spends nothing
    damage-bonus.js  rollExtraDamage(), attackFor(), targets, concentration, once-per-turn helpers for damage buttons
    modifiers/       one file per ability
      bardic-inspiration.js
      tactical-mind.js
      peerless-skill.js    Lore bard: Bardic Inspiration die on a failed check or attack, use spent only on success
      precision-attack.js  Battle Master: Superiority Die on a missed attack, always spent
      indomitable.js       fighter: reroll a failed save plus Fighter level (rerollD20)
      heroic-inspiration.js any character: reroll a d20 while the sheet's inspiration is on (rerollD20)
      sneak-attack.js    also exports sneakAttackFor(), rollSneakDice() and the once-per-turn helpers
      cunning-strike.js  picker next to Sneak Attack, posts the PHB strike activity or asks the GM to roll saves
      divine-smite.js    slot picker on melee hits, radiant damage added to the hit, spends the slot
      mark-and-hex.js    Hunter's Mark and Hex dice while concentrating, target must carry the caster's effect
      colossus-slayer.js 1d8 once per turn when the target is below its HP maximum
      savage-attacker.js rerolls the weapon's damage roll and keeps the higher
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

Used abilities are stored as a list at `flags.crowleys-qol.used` (`{ id, name, img, text, ... }`). `getUsedEntries()` also reads the 0.1.0 flag `flags.crowleys-qol.bardicInspiration`. Change an entry later with `updateUsedEntry()`; never reorder the list, since refund buttons store the entry's index.

Save the changed roll before spending the resource (deleting the effect, using an item use), so a failure never costs the player anything.

### Hard-won gotchas (don't undo these)

- **dnd5e 6 redraws cards after `renderChatMessageHTML`**, erasing anything added there. The engine also listens to `dnd5e.renderChatMessage`. Drawing must be idempotent (it checks whether the anchor's next sibling is already a `.crowleys-qol-mods` row).
- **dnd5e 6 attacks and damage are separate hidden messages.** The item card shows `.card-summary[data-message-id]` rows. Decorate those using the message from `data-message-id`, and edit that message.
- **dnd5e 6 draws each roll as `<button class="dice-roll">` inside `section.icon-row`.** Our row goes after that section (0.3.0). Before that our buttons sat inside dnd5e's roll button, which is where the swallowed clicks of 0.1.x came from. Never put our buttons back inside `.dice-roll`.
- **RSR draws its own sections after render hooks finish.** A `MutationObserver` on `document.body` catches `.rsr-multiroll` (d20, row goes after it) and `.rsr-damage` (damage, row goes after its `.dice-roll`). The owning message id is on `[data-rsr-message-id]`. Older RSR layouts store rolls in `flags.rsreforged.rolls` instead of `message.rolls`; `rolls.js` handles both.
- **Clicks:** dnd5e may copy card HTML (losing listeners). Buttons carry everything in `data-` attributes, one capture-phase listener on `window` handles clicks, and it falls back to checking the click position against each button's `getBoundingClientRect()`. CSS forces `pointer-events: auto` and a z-index.
- **Damage on dnd5e 6:** the card total is the sum of every `DamageRoll` in `message.rolls`, and damage is applied per roll by `options.type`. Extra damage is a new roll appended to the message, never merged into the weapon's roll. `isCritical: true` on a new `DamageRoll` makes dnd5e double its dice. Find the attack with `message.getOriginatingMessage().getAssociatedRolls("attack")`, the weapon with `message.getAssociatedItem()`.
- **RSR hides the usage card's Attack and Damage buttons** once it shows that roll (`representedActions` in RSR's `native-render.js`). That's why multi-ray spells need our own button. Extra rolls from a card go through `rollFromCard()`, which calls the activity's `rollAttack`/`rollDamage` with `{ data: { system: { origin: usage.id } } }` and no dialog. Never pass the click event to dnd5e there: `BasicRoll.buildPost` takes `system.origin` from `event.target.closest("[data-message-id]")`, which can be a different message's summary row.
- **Cast level** is `item.getRollData().item.level` on `message.getAssociatedItem({ scaled: true })`. `item.system.level` is the spell's base level. Count rolls already made from a card with `usage.getAssociatedRolls("attack" | "damage")`.
- **Socket:** `"socket": true` in module.json only takes effect after the world is relaunched, not on Ctrl+F5. Only `game.users.activeGM` acts on a request, and every handler must re-check what it was sent (actor ownership with `testUserPermission(user, "OWNER")`, that the activity belongs to that actor, the DC read from the activity). The `userId` in a request is sent by the player's client and can't be fully trusted.
- **Cunning Strike data:** the PHB Cunning Strike and Devious Strikes items have one activity per effect (save activities with the condition's Active Effect, Withdraw is utility), found by activity name. Dice costs are only in the description, so they live in `STRIKES` in `cunning-strike.js`. Sneak Attack and Cunning Strike share one "Sneak Attack used" check per roll and per turn.
- **Once per turn** for any damage button: `usedThisTurn(actor, flag)` / `markUsedThisTurn(actor, flag)` in `damage-bonus.js`, one actor flag each (`sneakAttackTurn`, `divineSmiteTurn`, `colossusSlayerTurn`, `savageAttackerTurn`). Only a started combat with the actor as a combatant counts.
- **Whose mark is it:** effects dnd5e applies from a concentration spell carry `flags.dnd5e.dependentOn` (the caster's concentration effect uuid). `hasEffectFrom()` checks that, then `system.origin.activity`. Hunter's Mark's status is `marked`, Hex's is `cursed`. Concentration spells are `actor.concentration.items`.
- **Targets of a damage roll:** `message.system.targets` (`{ actor, token }` uuids saved when it was rolled), else `game.user.targets`. Colossus Slayer reads the target's HP on the player's side; the owner accepted that the button showing hints at enemy HP.
- **Rerolling a d20** (Indomitable, Heroic Inspiration) uses `rerollD20()` in `rolls.js`. It builds a fresh `new RollClass("1d20", {}, { ...options, configured: false })`, so dnd5e's own `configureModifiers()` applies the original's advantage mode, Halfling Lucky, Reliable Talent and thresholds again. It keeps `terms.slice(1)` (earlier bonuses), passes the original options to `fromTerms` (so `configured: true` stops a second configuration and the DC colouring survives), and sets `_total` and `_evaluated` by hand like the combining pattern below. It reads `terms[0].total` for the old d20, a dnd5e/Foundry detail. Rerolling an attack leaves its already-rolled damage alone.
- **Dice scale values** have a number as well as a die: the Battle Master's `superiority` is 4d8 at level 3. `.formula` is `4d8`, `.die` is `d8`. A maneuver rolls one die, so `dieFromScale(actor, "superiority", { single: true })` reads `.die`. The bard's `inspiration` is one die either way.
- **Messages a reroll or bonus skips:** initiative checks and death saves (`isSettledD20`). dnd5e already acted on those results (combat tracker, death save tally). Indomitable excludes death saves with `isSavingThrow`.
- **Peerless Skill** is a College of Lore feature (level 14) and covers attacks as well as checks; it spends Bardic Inspiration (found through its activity's consumption target, `findLinkedItem`). Precision Attack spends Combat Superiority the same way. Both skip a natural 20 or natural 1 attack (`roll.isCritical` / `roll.isFumble`).
- **Combining rolls** follows the same pattern as RSR's Add Bonus: `RollClass.fromTerms([...cloned terms, OperatorTerm("+"), ...bonus terms])`, copy `options`, delete `rsreforgedCriticalBase`, set `_total` and `_evaluated`.

## Roadmap

Only abilities dnd5e doesn't already automate (Guidance, Bless, Lucky's advantage are handled by the system). The goal is reminding players and skipping dice math, not enforcing timing rules, so buttons on the chat card after the roll are fine.

1. **0.2.1 Tactical Mind** (fighter, 2024): built. Check messages are `message.type === "check"` (initiative excluded via `system.type`), the DC is `roll.options.target`, Tactical Mind is found by identifier `tactical-mind`, Second Wind through Tactical Mind's `itemUses` consumption target or identifier `second-wind`, and uses are spent through `system.uses.spent`. Chris's Premades had a Tactical Mind automation on v13; its v14 build (2.0.2) doesn't. If it returns, owners can turn ours off with its setting.
2. **0.3.0 Sneak Attack** (rogue, both rules) and the icon row layout: built. Button on Finesse or Ranged weapon damage, once per turn in a started combat the rogue is a combatant in (actor flag `flags.crowleys-qol.sneakAttackTurn` = `combatId.round.turn`; until 0.3.2 any started combat counted, so a forgotten encounter locked it), hidden when the attack had disadvantage or missed a known AC. Dice from the class scale value whose key contains "sneak". The ally-adjacent rule is left to the player. CPR 2.0.2 has 2024 Sneak Attack code, but it needs CAT and only supports dnd5e up to 5.9.9.
3. **0.3.1 Multiple rays and Chromatic Orb leap**: built. Next ray/dart/beam button on Scorching Ray (`level + 1`), Magic Missile (`level + 2`) and Eldritch Blast (`floor((cantripLevel + 1) / 6) + 1`) cards, Shift-click rolls all. Chromatic Orb (2024) leap button under damage with matching d8s, max leaps = cast level. Witch Bolt was left out on purpose: its Player's Handbook item already has a slot-free "Bonus Action Damage" activity on the sheet.
4. **0.3.2 Cunning Strike** (rogue 2024): built. Second icon next to Sneak Attack opens a picker (1 effect, 2 with Improved Cunning Strike, Devious Strikes options at 14), rolls `(dice - cost)d6`, then posts each effect's PHB activity card. Optional setting (off): the GM's client rolls the targets' saves and applies the effect over the module socket. First use of the socket, which Cutting Words can reuse.
5. **0.4.0 Damage bonuses** (2024): built. Divine Smite (spell slot, pact slot or the Paladin's Smite free use, picker with a Fiend/Undead box, once per turn), Hunter's Mark and Hex (while concentrating, target must carry the caster's effect), Colossus Slayer (target below max HP, once per turn), Savage Attacker (reroll the weapon roll, keep the higher, once per turn). All add to the hit's own damage roll instead of dnd5e's separate cards.
5b. **0.4.0 d20 rerolls and bonuses** (2024): built. Peerless Skill (Lore bard, checks and attacks), Precision Attack (Battle Master, miss against a known AC or no AC, hidden on natural 1 and 20), Indomitable (failed save, plus Fighter level), Heroic Inspiration (any d20 while the sheet's inspiration is on). dnd5e 6.0.6, RSR 6.0.5, Midi QoL 14.0.20 and CPR 2.0.2 handle none of them (checked 2026-11-07; CPR's "Indomitable Might" is the barbarian feature). Rerolls replace the d20 and keep the whole roll's advantage mode, a choice the owner made over letting the player pick one die.
6. **Cutting Words** (bard): button on enemy skill checks (and in 2024, attack and damage rolls if the owner wants them) for the bard's owner. Subtracts the bard's inspiration die and spends a Bardic Inspiration use. Players can't edit GM messages, so this needs the GM socket (`socket.js`, added in 0.3.2) where the GM's client applies the change. Only works on rolls the player can see.

Portent is out of scope. The owner decided against it, so don't build or suggest it.

Later possibilities: spending inspiration on GM-requested rolls (same socket), ammunition recovery after combat, turn-start reminders, a 2014 rules variant per ability.

Before building an ability, check it isn't already handled by dnd5e, RSR, Midi QoL or Chris's Premades, and give each ability its own enable setting. All four are installed, but in the `dfv` world (checked 2026-11-02) only RSR is switched on; CPR, Midi QoL and CAT are off.

## Testing

There is no Foundry in this environment. Before handing files over:

- `node --check` every changed JS file and parse every JSON file.
- Confirm every `${I18N}.…` key used in code exists in `lang/en.json`.
- If the session can run a browser (Playwright/Chromium), smoke test the engine against a fake chat card with stubbed `game`, `Hooks`, `ChatMessage`, `Roll`, `CONFIG.Dice.D20Roll` and `CONFIG.Dice.DamageRoll` globals.

Then ask the owner to test in their world on a plain dnd5e card and an RSR card, as both GM and player, before they commit.
