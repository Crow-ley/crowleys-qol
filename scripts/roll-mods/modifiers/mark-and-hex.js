import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { isDamageMessage, addRollToMessage, sourceOf, rolledEntry } from "../rolls.js";
import { dieFromScale } from "../dice.js";
import { featureItem } from "../items.js";
import { rollExtraDamage, isAttackDamage, knownMiss, damageTargets, concentratingOn, hasEffectFrom } from "../damage-bonus.js";

// Hunter's Mark and Hex (2024): a die on every attack hit against the creature the spell was cast
// on. The PHB spells roll it on its own card. This adds it to the hit's own damage roll while the
// caster concentrates. With a known target, only if it carries this caster's effect.
function concentrationDamage({ id, identifier, status, type, setting: key, i18n, die }) {
  return {
    id,
    rollType: "damage",
    rules: ["modern"],
    oncePerRoll: true,
    enabled: () => setting(key),

    findSource(actor, { message }) {
      if (!isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
      const spell = concentratingOn(actor, identifier);
      if (!spell) return null;
      const targets = damageTargets(message);
      if (targets.length && !targets.some(target => hasEffectFrom(target, status, actor, spell))) return null;
      return sourceOf(spell, game.i18n.format(`${I18N}.${i18n}.Use`, { name: spell.name, formula: die(actor) }));
    },

    async use({ message, rollIndex, actor, source: spell }) {
      const roll = await rollExtraDamage(actor, message, rollIndex, die(actor), { type, flavor: spell.name });
      await addRollToMessage(message, roll, rolledEntry(id, spell, roll));
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.${i18n}.Used`, { name: entry.name, formula: entry.formula, result: entry.result });
    }
  };
}

/** 1d10 with Foe Slayer (its own item in PHB 3.0.0), else the 2.2.0 ranger "mark" scale value, else 1d6. */
export function huntersMarkDie(actor) {
  if (featureItem(actor, "foe-slayer")) return "1d10";
  return dieFromScale(actor, "mark") ?? "1d6";
}

export const huntersMark = concentrationDamage({
  id: "huntersMark",
  identifier: "hunters-mark",
  status: "marked",
  type: "force",
  setting: "huntersMarkEnabled",
  i18n: "HuntersMark",
  die: huntersMarkDie
});

export const hex = concentrationDamage({
  id: "hex",
  identifier: "hex",
  status: "cursed",
  type: "necrotic",
  setting: "hexEnabled",
  i18n: "Hex",
  die: () => "1d6"
});
