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
  roll-mods/
    engine.js        finds d20 totals in chat, draws buttons and "used" markers, handles clicks
    rolls.js         read/modify/save a message's rolls (plain dnd5e and RSR), rulesVersion()
    dice.js          die-finding helpers (flags, class scale values, text, prompt)
    modifiers/       one file per ability
      bardic-inspiration.js
      tactical-mind.js
styles/crowleys-qol.css
lang/en.json
```

### Roll modifier engine

Abilities that change a d20 roll after it is in chat are plain objects registered with `registerRollModifier()` in `main.js`:

| Field | Purpose |
|---|---|
| `id` | Unique name, also stored on the message when used |
| `rules` | `["modern"]`, `["legacy"]` or both, matched against dnd5e's `rulesVersion` setting |
| `oncePerRoll` | Hide its button after it's used on that roll |
| `enabled()` | Optional, e.g. a setting toggle |
| `findSource(actor, { message, roll, rollIndex })` | Return `{ uuid, name, img, label? }` of the effect/item that grants it, or null |
| `use({ message, rollIndex, actor, source })` | Do the work. Use `rollBonus` and `addBonusToRoll` from `rolls.js` |
| `usedTooltip(entry)` | Optional hover text for the used marker |
| `refund({ message, entryIndex, entry, actor })` | Optional. Give back what `use` spent. The marker for an entry saved with `refundable: true` becomes a refund button until the entry has `refunded: true` |
| `refundTooltip(entry)` | Optional hover text for the refund button |

Used abilities are stored as a list at `flags.crowleys-qol.used` (`{ id, name, img, text, ... }`). `getUsedEntries()` also reads the 0.1.0 flag `flags.crowleys-qol.bardicInspiration`. Change an entry later with `updateUsedEntry()`; never reorder the list, since refund buttons store the entry's index.

Save the changed roll before spending the resource (deleting the effect, using an item use), so a failure never costs the player anything.

### Hard-won gotchas (don't undo these)

- **dnd5e 6 redraws cards after `renderChatMessageHTML`**, erasing anything added there. The engine also listens to `dnd5e.renderChatMessage`. Drawing must be idempotent (it checks for an existing `.crowleys-qol-mods` box).
- **dnd5e 6 attacks are separate hidden messages.** The item card shows `.card-summary[data-message-id]` rows. Decorate those using the message from `data-message-id`, and edit that message.
- **RSR draws its own `.rsr-multiroll` totals after render hooks finish.** A `MutationObserver` on `document.body` catches them. The owning message id is on `[data-rsr-message-id]`. Use the `.dice-total` without `.ignored`. Older RSR layouts store rolls in `flags.rsreforged.rolls` instead of `message.rolls`; `rolls.js` handles both.
- **Clicks:** dnd5e may copy card HTML (losing listeners) and the compact roll row swallows pointer events. Buttons carry everything in `data-` attributes, one capture-phase listener on `window` handles clicks, and it falls back to checking the click position against each button's `getBoundingClientRect()`. CSS forces `pointer-events: auto` and a z-index.
- **Hit/miss icon** only shows for users allowed to see attack results (dnd5e "Attack Roll Visibility"). The box only shifts right (`.crowleys-qol-shift`) when the icon is present.
- **Combining rolls** follows the same pattern as RSR's Add Bonus: `RollClass.fromTerms([...cloned terms, OperatorTerm("+"), ...bonus terms])`, copy `options`, delete `rsreforgedCriticalBase`, set `_total` and `_evaluated`.

## Roadmap

Only abilities dnd5e doesn't already automate (Guidance, Bless, Lucky's advantage are handled by the system). The goal is reminding players and skipping dice math, not enforcing timing rules, so buttons on the chat card after the roll are fine.

1. **0.2.1 Tactical Mind** (fighter, 2024): built. Check messages are `message.type === "check"` (initiative excluded via `system.type`), the DC is `roll.options.target`, Tactical Mind is found by identifier `tactical-mind`, Second Wind through Tactical Mind's `itemUses` consumption target or identifier `second-wind`, and uses are spent through `system.uses.spent`. Chris's Premades had a Tactical Mind automation on v13; its v14 build (2.0.2) doesn't. If it returns, owners can turn ours off with its setting.
2. **Cutting Words** (bard): button on enemy skill checks (and in 2024, attack and damage rolls if the owner wants them) for the bard's owner. Subtracts the bard's inspiration die and spends a Bardic Inspiration use. Players can't edit GM messages, so this needs a socket (`"socket": true` in module.json) where the GM's client applies the change. Only works on rolls the player can see.

Portent is out of scope. The owner decided against it, so don't build or suggest it.

Later possibilities: spending inspiration on GM-requested rolls (same socket), ammunition recovery after combat, turn-start reminders, a 2014 rules variant per ability.

Before building an ability, check it isn't already handled by dnd5e, RSR, Midi QoL or Chris's Premades (the owner's world uses all of these), and give each ability its own enable setting.

## Testing

There is no Foundry in this environment. Before handing files over:

- `node --check` every changed JS file and parse every JSON file.
- Confirm every `${I18N}.…` key used in code exists in `lang/en.json`.
- If the session can run a browser (Playwright/Chromium), smoke test the engine against a fake chat card with stubbed `game`, `Hooks`, `ChatMessage`, `Roll` and `CONFIG.Dice.D20Roll` globals.

Then ask the owner to test in their world on a plain dnd5e card and an RSR card, as both GM and player, before they commit.
