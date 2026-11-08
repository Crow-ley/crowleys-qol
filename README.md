# Crowley's QoL

Quality of life features for the D&D 5e system in Foundry VTT. These are the small things that feel like they should already be in Foundry.

## Requirements

- Foundry VTT v14
- dnd5e system 6.0.0 or newer, Tested in 6.0.5

## Current V0.1.0 Features

Every button shows up as a round image in a row under the roll in chat, and only for players who own the character. Hover a button to see what it does. A small number on a button is how many uses you have left. After you use one, a faded copy stays on the card with what it added.

### Bardic Inspiration button

When a player makes a d20 roll (attack, save, ability check, skill, tool) and their character has a Bardic Inspiration effect, the effect's image shows up under the roll in chat. Click it and the module:

1. Rolls the Bardic Inspiration die
2. Adds it to that roll's total
3. Removes Bardic Inspiration from the actor

The die size comes from the bard who gave the inspiration when possible. If the module can't tell, it asks which die to roll.

**Settings**

- *Bardic Inspiration Button*: turn the feature on or off.
- *Bardic Inspiration Effect Names*: which effect names count. Defaults to `Bardic Inspiration, Inspired`.

### Tactical Mind button (2024 rules)

When a fighter with Tactical Mind fails an ability check (skills and tools count) and has a Second Wind use left, the Tactical Mind image shows up under the roll. Click it and the module rolls 1d10 and adds it to the check.

- If the roll has a DC, the Second Wind use is only spent when the check now succeeds.
- If the roll has no DC, the use is spent right away. The marker left on the roll becomes a refund button, so if the GM says the check still failed, one click gives the use back.

**Settings**

- *Tactical Mind Button*: turn the feature on or off.

### Sneak Attack button

When a rogue rolls damage with a Finesse or Ranged weapon, the Sneak Attack image shows up under the damage roll. Click it and the module rolls your Sneak Attack dice and adds them to that damage as the weapon's damage type. On a critical hit the dice are doubled.

- In combat it only works once per turn, counted only in a combat your character is part of. Out of combat there is no limit.
- The button doesn't show when the attack had disadvantage or missed the target's AC.
- The module can't see whether an ally is next to the target, so you decide whether the attack qualifies.

**Settings**

- *Sneak Attack Button*: turn the feature on or off.

### Cunning Strike button (2024 rules)

Rogues with Cunning Strike get a second button next to Sneak Attack. Click it to choose which effects to use (one, or two with Improved Cunning Strike; Daze, Knock Out and Obscure with Devious Strikes). The effects' dice come off your Sneak Attack before it is rolled, and the rest is added to the damage like the normal Sneak Attack button. Poison needs a Poisoner's Kit in your inventory. Clicking Sneak Attack instead still rolls the full dice in one click.

After the damage, each effect starts:

- By default, the effect's own card is posted with a saving throw button (DC 8 + Dex + proficiency) and the condition for the GM to apply.
- With *Roll Saves Automatically* on, the GM's Foundry rolls each targeted creature's save and applies the condition on a failure. A GM has to be connected. Target the creature before you click.

**Settings**

- *Cunning Strike Button*: turn the feature on or off.
- *Cunning Strike: Roll Saves Automatically*: off by default.

### Multiple rays: Scorching Ray, Magic Missile, Eldritch Blast

Foundry rolls one ray, dart or beam when you cast these spells. After that, a button with the spell's image shows at the bottom of the spell's chat card, with a small number for how many are left (Scorching Ray at 3rd level makes 4 rays, for example). Each click rolls the next one without casting again or using another spell slot:

- Scorching Ray and Eldritch Blast roll an attack, then its damage (doubled on a critical hit, skipped on a known miss). Target the creature first, so you can split rays between enemies.
- Magic Missile rolls the next dart's damage.
- Shift-click rolls every one that is left at your current target. Alt gives advantage and Ctrl disadvantage on the attack.

**Settings**

- *Multiple Rays Button*: turn the feature on or off.

### Chromatic Orb leap (2024 rules)

When two or more of the orb's d8s show the same number, a leap button shows under that damage roll. Target a different creature within 30 feet and click it to roll a new attack and damage of the same type, without casting again. The number on the button is how many leaps the casting has left (one per slot level).

**Settings**

- *Chromatic Orb Leap Button*: turn the feature on or off.

## Installation

In Foundry's Setup screen, go to Add-on Modules, click Install Module, and paste this manifest URL:

```
https://github.com/Crow-ley/crowleys-qol/releases/latest/download/module.json
```

## License

MIT. See [LICENSE](LICENSE).
