# Animation and sound modules with 1.0.1

Run on 2026-11-20 in the `dfv` world: Foundry v14, dnd5e 6.1.1, Ready Set Roll Reforged 6.0.5 and Dice So Nice 6.4.5 on, Handy Haversack 1.0.1. The browser was a GM user (Player4) and the owner's Gamemaster window was the active GM. Claude turned on Sequencer 4.3.0, JB2A free 0.9.4, JB2A Patreon 0.9.2, Automated Animations 8.0.7, D&D5e Animations 3.3.0, PSFX 0.19.0 and BLFX asset pack 01 for the test (the owner's choice). DAS Animations was left off at the owner's request. The BLFX Animation Editor needs `blfx-assets-pack02`, which was not installed for this run (see the second run below).

The caster was a scratch actor copied from Deja (deleted afterwards) with Spirit Guardians, Fireball and Scorching Ray, 10 ft from a Wolf on `Scene (2)`. Every Sequencer effect and sound was logged through Sequencer's `createSequencerEffect`, `endedSequencerEffect` and `createSequencerSound` hooks.

Result: no conflicts and no Haversack errors. No module code changed.

## Passed

| Feature | What happened |
|---|---|
| Self emanations | Spirit Guardians went straight onto the caster's token. Automated Animations played its PSFX cast sound and the lasting Spirit Guardians aura attached to the token, because the region carries dnd5e's own `flags.dnd5e.activity` and was created by the casting user. |
| Turn prompts | At the end of the Wolf's turn the GM window posted the prompt. Pressing it posted the save card, and RSR rolled the damage from it. Neither replayed an animation or a sound, and no second slot was spent. |
| Area targeting and instant areas | Fireball played the beam and the explosion with their PSFX sounds. Haversack targeted the 7 tokens inside and tagged the area. The card's remove button deleted the area with no errors. |
| Next ray | The first Scorching Ray and the one from Haversack's next-ray button each played one ray and one sound. |
| Reroll in place | Heroic Inspiration rerolled the attack (3 to 1) and spent the inspiration. No animation or sound played, since the roll is changed on the existing message. |
| Concentration regions | Deleting the concentration effect deleted the area, and the aura ended a second later. |

## Not Haversack's

- DAS Animations 0.16.1 threw `Flag scope "dnd5e-combat" is not valid or not currently active` on every new chat message while it was on.
- JB2A free 0.9.4 with Sequencer 4.3.0 threw once in the `sequencer.ready` hook.

## Second run with the BLFX Animation Editor

Run later on 2026-11-20 after the owner installed `blfx-assets-pack02` 1.0.2. Claude turned on pack 02 and the BLFX Animation Editor 3.6.1 (Auto Recognition on, "Delete Template/Region" on Only Instantaneous). Automated Animations stayed on, so most spells played both modules' animations; that overlap is between the two of them. The browser was logged in as Gamemaster this time and was the active GM. Same scratch caster, deleted afterwards.

Result: no conflicts and no Haversack errors.

| Feature | What happened |
|---|---|
| Self emanations | Spirit Guardians played BLFX's cast swirl and its Spirit Guardians loop as well as the Automated Animations aura. BLFX's loop is attached to the region, so when the caster moved 100 px both loops moved with it. BLFX left the area alone, since the spell lasts minutes. |
| Turn prompts | The save card triggered no BLFX cast animation (BLFX has none on use for Spirit Guardians). The damage RSR rolled from it played BLFX's necrotic impact, once per roll in three of four runs. The first run played it twice and did not happen again under the same conditions; a plain dnd5e damage roll and a save card posted without Haversack each played it once. |
| Instant areas | Fireball: BLFX's cast swirl looped until the area was placed, then the impacts and explosion played. BLFX deleted the area about a second later, as its setting says. Haversack's remove button went away with it and nothing errored. Haversack's end-of-turn cleanup has nothing left to do for an area BLFX already removed. |
| Next ray | The first ray and the next-ray ray each played one BLFX ray and one sound. BLFX's came a few seconds after Automated Animations', probably waiting for Dice So Nice. |
| Heat Metal save button | The card spent nothing and BLFX played nothing (its Heat Metal animation is limited to damage activities). Automated Animations replayed its fire effect on the target, but it does the same when the "On Damage Save" activity is used from the item by hand, so that comes from how it handles that activity. |

Seen in passing: BLFX animates damage on the presser's own targets, and with none on the selected tokens. It ignores the card's targets. A GM pressing a turn prompt with nothing targeted got the impact on whatever token was selected, not on the creature in the area.

Fixed in 1.0.2 (How and Why 7zo): the press now targets the prompt's creatures on the GM's browser first. Checked the same day with `turn-prompts.js` copied into the installed module: with nothing targeted and Marigold selected, the press targeted the Wolf, and BLFX's necrotic impact played once, at the Wolf's centre (2650, 1650) instead of Marigold's (2750, 1650).

## Not checked

- Extra damage added to a hit (Sneak Attack, smites). It goes through the same message update as the reroll, so it plays nothing, and nothing animates the smite itself.
- The instant area removed at the end of the caster's turn, as opposed to the card button.
