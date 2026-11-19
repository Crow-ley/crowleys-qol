# Foundry test pass for 1.0.0

Run on 2026-11-18 and 2026-11-19 in the `dfv` world: Foundry v14, dnd5e 6.1.1, Ready Set Roll Reforged on, module files copied from the repo (`module.json` 1.0.0, console line `Initializing Handy Haversack v1.0.0`). The browser was a GM user (Player4). The owner's Gamemaster window was the active GM and was refreshed first, because before the refresh it never answered a GM query (it timed out after 8 seconds). Tests ran on a scratch scene, with tokens from Test Actor (player owned), Marigold (barbarian 13, monk 5), Syrena Flova (bard 9), two Wolves and three imported monsters (Zombie, Magmin, Bandit Captain).

Result: no module bugs found. No module code changed, so there is no new smoke case and no new How and Why row.

## Passed

| Feature | What was checked |
|---|---|
| Settings menu | Opens with 15 tabs. Export gave 66 settings and 9 batch flags. Import skipped an unknown key and two bad values, refused a file of another kind and an array, and a round trip restored a changed setting. The Reset, Export and Import buttons render, but I did not click them; I called `exportData()`, `readImport()` and `applyImport()` directly. |
| Self emanations | Spirit Guardians cast by Test Actor placed a 15 ft emanation region attached to the caster's token. |
| Area targeting | Targeted the two hostile wolves inside the emanation, left out the wolf 50 ft away and the ally, and wrote both onto the cast card. Ice Storm (all creatures) targeted every token inside. |
| Initiative groups | Create averaged 12 and 8 to 10. Add and leave worked, the tracker shows the tag, group, rename and ungroup icons. Going forward skips the other group members, going back lands on the first member. |
| Turn prompts | One prompt covered the whole wolf group. Pressing it posted the save card with the wolves as targets and spent no slot. |
| Concentration regions | Deleting the concentration effect deleted the region. The owner's two regions on `Scene (2)` stayed. |
| Instant areas | The card's remove button deleted the Ice Storm region and the button went away. A second Ice Storm region was deleted when the caster's turn ended. |
| Prompts at 0 hit points | Relentless Rage (raging barbarian, DC 10) rolled the save, set 26 hit points and spent a use. Undead Fortitude on a Zombie asked for DC 25 for 20 damage and failed correctly. Death Burst on a Magmin posted its save card aimed at the creature 10 ft away. |
| Parry | A Bandit Captain's Parry raised its saved AC from 15 to 17. Undo put it back to 15. |
| Combat Inspiration | Defense raised Marigold's AC from 10 to 14 and removed the effect. Offense added 1d6 to her damage and removed the effect. |
| Strike dice | Primal Strike asked for a damage type and added 1d8. Eldritch Smite spent a pact slot, added 2d8, applied Prone, and its Prone undo removed it. |
| Reckless Attack | The off chip, once clicked, gave Advantage and placed the Reckless effect. |
| Steady Aim | Placed Speed 0 and the mark, which stayed after the first attack and gave Advantage. |
| Studied Attacks | A miss placed the mark against that creature and the next attack against it had Advantage. |
| Brutal Strike | The Brutal chip gave up Advantage, the hit got the button, 1d10 was added to the hit. Hamstring Blow placed Hamstrung, Forceful Blow pushed the wolf 3 spaces, and undo reversed both. |
| Stunning Strike | The icon spent the Focus Point and posted the save card. A failed save placed Stunned. |
| Repelling Blast | The cantrip pushed the wolf 2 spaces (10 ft) and undo moved it back. |
| Great Weapon Fighting | `min3` showed on the greatsword's dice. |

## Not checked

- Settings menu button clicks through the form (Reset Defaults, the file picker for Import).
- The light pass over older features beyond the above (Great Weapon Fighting shows; the rest were not rerun).

## Gaps checked on 2026-11-19 (second run)

| Feature | What was checked |
|---|---|
| Stunning Strike, successful save | With the wolf's Constitution save bonus raised by 20 on a scratch token, the success applied Slowed with the `stunningStrike` mark (Speed 40 to 20). The next attack against it had a `stunningStrike` Advantage reason. |
| Stunning Strike, repeat saves | Rolling more saves from the same card after a first failure changed nothing. A later success did not replace Stunned with Slowed. This looks like the intended once-per-card handling. |
| Staggering Blow | Placed the Staggered mark. The target's next save had Disadvantage (`staggeringBlow:-1`) and the mark was removed. |
| Sundering Blow | Placed the Sundered mark. An attack by another creature (Syrena) got the +5 part, and the mark was removed. |

Cleaned up the same way: scratch scene and tokens deleted, the 26 chat messages deleted, Marigold's Monk's Focus spent count, flags and effects put back. The Gamemaster window had no scene open afterwards, so Marigold's "In Aura of ..." marker effects were not recreated until that window opens `Scene (2)`.

## Things to know

- **Push needs the GM on the scene.** Forceful Blow did nothing while the Gamemaster window viewed another scene. The code warns on the GM's screen (`Push.ViewScene`) and the player's marker still reads as applied with `pushed: null`. It worked as soon as the GM window viewed the scene. This is documented in `pushToken()`, but the marker could say nothing was pushed. Left as is.
- **Dice rules are inherited by extra dice.** Great Weapon Fighting's `min3` also applied to the Eldritch Smite and Primal Strike dice (`2d8min3`, `1d8min3`). That is how `inheritDice()` was built in 0.9.15. Whether it should is a rules call for the owner.
- Foundry shows a red warning when the browser pane is narrower than 1024 px. It does not affect the module.

## Cleanup and a mistake of mine

Removed: the scratch scene (with its tokens and regions), the scratch combat, the three imported actors, and all 32 chat messages created during the test (the world's chat had no earlier messages). Restored: spell slots, pact slots, hit points, item uses, flags and effects of the test actors from a snapshot; the module's world settings (verified equal to the snapshot, 73 keys; two extra setting documents now exist at their default values from the import round trip); and the owner's combat `WhSRYSaOnYKT7zbB`, which my scratch combat had made inactive and is active again. `Scene (2)` still has its 2 regions and 13 tokens.

My restore script wrote the snapshot's prepared `system.uses` over the stored values. That replaced the formulas in `uses.max` with their numbers on five items. I found it on checking, recovered the originals from an older Foundry database file (`actors/000758.ldb`, copied and read, never written), and put the formulas back:

- Marigold: Rage `@scale.barbarian.rages`, Monk's Focus `@scale.monk.focus`
- Test Actor: Favored Enemy `@scale.ranger.favored-enemy`
- Syrena Flova: Bardic Inspiration `max(1, @abilities.cha.mod) + 4`, Virtuoso Skill `@abilities.cha.mod`

All other item `uses` values were compared with the older file and match. Items whose stored `spent` was `null` may now hold `0`, which behaves the same. Marigold and Test Actor have new aura marker effects with new ids and the same names and settings as before.

Worth a look by the owner: Marigold's recovery list for Rage and the other items above, in case anything else was edited in Foundry after the older database file was written (it dates from the evening of 2026-11-18, before any test change).
