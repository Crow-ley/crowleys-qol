import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, pickOption } from "../../util.js";
import { speakerToken, withinFeet } from "../distance.js";
import { isDamageMessage, addRollToMessage, sourceOf, rolledEntry } from "../rolls.js";
import { dieFromScale } from "../dice.js";
import { featureItem } from "../items.js";
import { rollExtraDamage, isAttackDamage, knownMiss, damageTargets, concentratingOn, hasEffectFrom, struckToken } from "../damage-bonus.js";

// Hunter's Mark and Hex dice into the hit's roll while concentrating, on the marked target.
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
      return sourceOf(spell, game.i18n.format(`${I18N}.${i18n}.Use`, { name: escape(spell.name), formula: die(actor) }));
    },

    async use({ message, rollIndex, actor, source: spell }) {
      const roll = await rollExtraDamage(actor, message, rollIndex, die(actor), { type, flavor: spell.name });
      await addRollToMessage(message, roll, rolledEntry(id, spell, roll));
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.${i18n}.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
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

/* Spirit Shroud (Tasha's, How and Why 7zzp): every attack hit within 10 ft while concentrating */

const SHROUD_TYPES = ["radiant", "necrotic", "cold"];

/** The spell's concentration effect, which carries the slot increase and the damage type picked. */
function shroudEffect(actor, spell) {
  return [...(actor.concentration?.effects ?? [])].find(effect => String(effect.origin ?? "").startsWith(spell.uuid));
}

/** One d8 at 3rd level, plus one for every two slot levels above 3rd. */
function shroudDice(actor, spell) {
  const level = (spell.system.level ?? 3) + (shroudEffect(actor, spell)?.getFlag("dnd5e", "scaling")?.increase ?? 0);
  return `${Math.max(1, Math.floor((level - 1) / 2))}d8`;
}

/** The type chosen when the spell was cast, asked on the first hit and kept on the concentration effect. Null cancels. */
async function shroudType(actor, spell) {
  const effect = shroudEffect(actor, spell);
  const saved = effect?.getFlag(MODULE_ID, "shroudType");
  if (SHROUD_TYPES.includes(saved)) return saved;
  const type = await pickOption({
    title: spell.name,
    icon: "fa-ghost",
    intro: escape(game.i18n.format(`${I18N}.SpiritShroud.Pick`, { name: spell.name })),
    options: SHROUD_TYPES.map(key => ({ value: key, label: game.i18n.localize(CONFIG.DND5E.damageTypes?.[key]?.label ?? key) })),
    initial: SHROUD_TYPES[0],
    confirm: game.i18n.localize(`${I18N}.SpiritShroud.Confirm`)
  });
  if (type && effect?.isOwner) await effect.setFlag(MODULE_ID, "shroudType", type);
  return type ?? null;
}

export const spiritShroud = {
  id: "spiritShroud",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("spiritShroudEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
    const spell = concentratingOn(actor, "spirit-shroud");
    if (!spell) return null;
    // Within 10 feet of the caster, when both tokens are known
    const from = speakerToken(message);
    const to = struckToken(message);
    if (from && to && from.parent === to.parent && !withinFeet(from, to, 10)) return null;
    return sourceOf(spell, game.i18n.format(`${I18N}.SpiritShroud.Use`, { name: escape(spell.name), formula: shroudDice(actor, spell) }));
  },

  async use({ message, rollIndex, actor, source: spell }) {
    const item = concentratingOn(actor, "spirit-shroud");
    if (!item) return;
    const type = await shroudType(actor, item);
    if (!type) return;
    const roll = await rollExtraDamage(actor, message, rollIndex, shroudDice(actor, item), { type, flavor: item.name });
    await addRollToMessage(message, roll, rolledEntry("spiritShroud", spell, roll, { type }));
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.SpiritShroud.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};
