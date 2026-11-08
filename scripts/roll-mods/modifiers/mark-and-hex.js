import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addRollToMessage } from "../rolls.js";
import { dieFromScale } from "../dice.js";
import { rollExtraDamage, isAttackDamage, knownMiss, damageTargets, concentratingOn, hasEffectFrom } from "../damage-bonus.js";

/**
 * HUNTER'S MARK and HEX (2024 rules)
 *
 * Both are concentration spells that add a die to every attack hit against
 * the creature they were cast on: 1d6 Force for Hunter's Mark, 1d6
 * Necrotic for Hex. The Player's Handbook spells put an effect on that
 * creature ("Hunter's Mark" with the marked status, "Hexed <ability>" with
 * the cursed status) and have a separate damage activity that rolls the die
 * on its own card.
 *
 * This button adds the die to the hit's own damage roll instead. It shows
 * while the caster concentrates on the spell. When the hit has a known
 * target, only if that target carries this caster's effect; with no target,
 * it shows and the player decides.
 */
function concentrationDamage({ id, identifier, status, type, setting, key, die }) {
  return {
    id,
    rollType: "damage",
    rules: ["modern"],
    oncePerRoll: true,

    enabled() {
      return game.settings.get(MODULE_ID, setting);
    },

    findSource(actor, { message }) {
      if (!isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
      const spell = concentratingOn(actor, identifier);
      if (!spell) return null;

      const targets = damageTargets(message);
      if (targets.length && !targets.some(target => hasEffectFrom(target, status, actor, spell))) return null;

      return {
        uuid: spell.uuid,
        name: spell.name,
        img: spell.img,
        label: game.i18n.format(`${I18N}.${key}.Use`, { name: spell.name, formula: die(actor) })
      };
    },

    async use({ message, rollIndex, actor, source: spell }) {
      const roll = await rollExtraDamage(actor, message, rollIndex, die(actor), { type, flavor: spell.name });
      await addRollToMessage(message, roll, {
        id,
        name: spell.name,
        img: spell.img,
        text: `+${roll.total}`,
        formula: roll.formula,
        result: roll.total
      });
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.${key}.Used`, { name: entry.name, formula: entry.formula, result: entry.result });
    }
  };
}

/**
 * Hunter's Mark's die comes from the ranger's "mark" scale value when the
 * class has one (Foe Slayer turns it into a d10 at level 20), else 1d6.
 */
export const huntersMark = concentrationDamage({
  id: "huntersMark",
  identifier: "hunters-mark",
  status: "marked",
  type: "force",
  setting: "huntersMarkEnabled",
  key: "HuntersMark",
  die: actor => dieFromScale(actor, "mark") ?? "1d6"
});

export const hex = concentrationDamage({
  id: "hex",
  identifier: "hex",
  status: "cursed",
  type: "necrotic",
  setting: "hexEnabled",
  key: "Hex",
  die: () => "1d6"
});
