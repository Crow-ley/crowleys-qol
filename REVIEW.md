# Review notes

Things the review audit (`tools/review-audit.mjs`) flags that stay as they are, and why.

## Forced save totals

`forceTotal()` in `scripts/roll-mods/rolls.js` sets a save's `_total` after it is evaluated: one below the DC for an automatic failure (Paralyzed, Stunned and the rest on Strength and Dexterity saves), the DC for Careful Spell and Sculpt Spells. dnd5e's damage tray decides half or full damage from the save's total against its DC, so a flag the tray never reads would leave those features doing nothing. The rolled total is kept in the roll's options (`rolled`, `forced`) and the card's tag shows it. Owner's choice, 2026-11-30.
