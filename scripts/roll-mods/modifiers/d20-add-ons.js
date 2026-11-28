import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import {
  getRolls, rollBonus, addBonusToRoll, rerollD20, updateUsedEntry, isAbilityCheck, isSavingThrow, isSettledD20, shownTarget, visiblyPassed,
  rulesVersion, sourceOf, rolledEntry
} from "../rolls.js";
import { normalizeDie, promptForDie } from "../dice.js";
import { featureItem, changeSpent } from "../items.js";

// Dark One's Own Luck, Psi-Bolstered Knack and Lucky Foot (1.3.5, How and Why 7zzy): buttons under the holder's own d20.
// Tides of Chaos: a tag in the holder's own roll dialogs.

const KNACK_ACTIVITY = "lPsbFldwEL8ElBGY";

const text = (key, data = {}) => game.i18n.format(`${I18N}.AddOns.${key}`, data);
const usesOf = item => item?.system?.uses?.value ?? 0;

/** Fiend 6: 1d10 on a check or save, once per roll. */
export const darkOnesOwnLuck = {
  id: "darkOnesOwnLuck",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("darkOnesOwnLuckEnabled"),

  findSource(actor, { message, roll }) {
    if (!isAbilityCheck(message) && !isSavingThrow(message)) return null;
    if (isSettledD20(message) || visiblyPassed(message, roll)) return null;
    const feature = featureItem(actor, "dark-ones-own-luck");
    const uses = usesOf(feature);
    if (uses < 1) return null;
    return sourceOf(feature, text("Luck.Use", { name: escape(feature.name), uses }), { uses });
  },

  async use({ message, rollIndex, actor }) {
    const feature = featureItem(actor, "dark-ones-own-luck");
    if (usesOf(feature) < 1) return ui.notifications.warn(text("NoUses", { name: feature?.name ?? "" }));
    const bonus = await rollBonus("1d10", feature.name);
    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, { formula: "1d10" }));
    await changeSpent(feature, 1);
  },

  usedTooltip(entry) {
    return text("Luck.Used", { name: escape(entry.name), result: entry.result });
  }
};

/** The Soulknife's Psionic Power, which carries the Knack. The Psi Warrior's item shares its identifier. */
function knackFeature(actor) {
  for (const item of actor?.identifiedItems?.get("psionic-power") ?? []) {
    if ([...(item.system.activities ?? [])].some(activity => activity.id === KNACK_ACTIVITY || /bolstered/i.test(activity.name ?? ""))) return item;
  }
  return null;
}

function knackDie(actor) {
  return normalizeDie(actor.system?.scale?.soulknife?.die?.die);
}

/** Proficiency in the skill or tool the check used. */
function proficientCheck(actor, message) {
  const { skill, tool } = message.system ?? {};
  if (skill) return (actor.system?.skills?.[skill]?.value ?? 0) >= 1;
  if (tool) return (actor.system?.tools?.[tool]?.value ?? 0) >= 1;
  return false;
}

/** Soulknife 3: a Psionic Energy Die on a failed check with a proficient skill or tool, spent only on a success. */
export const psiBolsteredKnack = {
  id: "psiBolsteredKnack",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("psiBolsteredKnackEnabled"),

  findSource(actor, { message, roll }) {
    if (message.type !== "check" || !isAbilityCheck(message) || !proficientCheck(actor, message)) return null;
    const dc = shownTarget(message, roll);
    if (dc !== null && roll.total >= dc) return null;
    const feature = knackFeature(actor);
    const uses = usesOf(feature);
    if (uses < 1) return null;
    return sourceOf(feature, text(`Knack.${dc === null ? "UseNoDC" : "UseDC"}`, { name: text("Knack.Name"), uses }), { uses });
  },

  async use({ message, rollIndex, actor }) {
    const feature = knackFeature(actor);
    if (usesOf(feature) < 1) return ui.notifications.warn(text("NoUses", { name: feature?.name ?? "" }));
    const formula = knackDie(actor) ?? await promptForDie(text("Knack.Prompt"));
    if (!formula) return;
    const roll = getRolls(message)[rollIndex];
    const dc = shownTarget(message, roll);
    const name = text("Knack.Name");
    const bonus = await rollBonus(formula, name);
    const spend = dc === null || roll.total + bonus.total >= dc;
    // The entry names the Knack, since the item is Psionic Power
    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, {
      name, formula, itemUuid: feature.uuid, spent: spend, refundable: dc === null, refunded: false
    }));
    // Spent after the roll is saved, so a failure never costs a die
    if (spend) await changeSpent(feature, 1);
  },

  async refund({ message, entryIndex, entry, actor }) {
    const feature = knackFeature(actor);
    if (!feature || feature.uuid !== entry.itemUuid) throw new Error(`Psionic Power ${entry.itemUuid} not found`);
    await updateUsedEntry(message, entryIndex, { spent: false, refunded: true });
    await changeSpent(feature, -1);
  },

  usedTooltip(entry) {
    const key = entry.refunded ? "Refunded" : entry.spent ? "Spent" : "NotSpent";
    return text(`Knack.${key}`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  },

  refundTooltip(entry) {
    return text("Knack.Refund", { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};

/** The kept d20 shows a 1. */
function rolledOne(roll) {
  return roll?.terms?.[0]?.faces === 20 && roll.terms[0].total === 1;
}

/** Arcana Unleashed: reroll a 1 on a check or save, then its one use is gone. */
export const luckyFoot = {
  id: "luckyFoot",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("luckyFootEnabled"),

  findSource(actor, { message, roll }) {
    if (!isAbilityCheck(message) && !isSavingThrow(message)) return null;
    if (isSettledD20(message) || !rolledOne(roll)) return null;
    const item = featureItem(actor, "lucky-foot");
    if (usesOf(item) < 1) return null;
    return sourceOf(item, text("Foot.Use", { name: escape(item.name) }));
  },

  async use({ message, rollIndex, actor }) {
    const item = featureItem(actor, "lucky-foot");
    if (usesOf(item) < 1) return ui.notifications.warn(text("NoUses", { name: item?.name ?? "" }));
    await rerollD20(message, rollIndex, ({ previous, result }) => ({
      id: this.id, name: item.name, img: item.img, text: `${previous}→${result}`, previous, result
    }));
    await changeSpent(item, 1);
  },

  usedTooltip(entry) {
    return text("Foot.Used", { name: escape(entry.name), previous: entry.previous, result: entry.result });
  }
};

/** Wild Magic 3: an off Advantage tag in the holder's own d20 dialogs while the feature has its use. */
export function tidesReasons(actor) {
  if (!setting("tidesOfChaosEnabled") || rulesVersion() !== "modern") return [];
  const item = featureItem(actor, "tides-of-chaos");
  return usesOf(item) >= 1 ? [{ key: "tidesOfChaos", mode: 1, who: "tides", feature: item.name, item: item.uuid, off: true }] : [];
}

/** dnd5e.postD20TestRollConfiguration: the dialog was confirmed with the tag on. */
async function spendTides(rolls) {
  const reason = rolls?.[0]?.options?.[MODULE_ID]?.reasons?.find(each => each.who === "tides" && !each.off);
  if (!reason || typeof reason.item !== "string") return;
  const item = await fromUuid(reason.item);
  if (item?.isOwner && usesOf(item) > 0) await changeSpent(item, 1);
}

/** Called from main.js during "init". */
export function initAddOns() {
  Hooks.on("dnd5e.postD20TestRollConfiguration", guard("Tides of Chaos: spending its use", spendTides));
}
