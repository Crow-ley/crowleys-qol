import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, addRollToMessage, getUsedEntries, sourceOf, rolledEntry, rulesVersion } from "../rolls.js";
import { dieFromScale } from "../dice.js";
import { rollExtraDamage, attackFor, seenMiss, damageTypeLabel, usedThisTurn, markUsedThisTurn, currentTurnKey, inFirstRound } from "../damage-bonus.js";
import { featureItem, changeSpent } from "../items.js";

// Sneak Attack: once per turn on a Finesse or Ranged hit, hidden with disadvantage or a known miss.
export const sneakAttack = {
  id: "sneakAttack",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("sneakAttackEnabled"),

  findSource(actor, { message, roll }) {
    const sneak = sneakAttackFor(actor, message);
    if (!sneak) return null;
    const { feature, formula } = sneak;
    return sourceOf(feature, game.i18n.format(`${I18N}.SneakAttack.${roll?.isCritical ? "UseCrit" : "Use"}`, {
      name: escape(feature.name), formula: withSurprising(actor, formula), type: damageTypeLabel(roll?.options?.type)
    }));
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another card's button may have been used this turn since this one was drawn
    if (sneakAttackUsedThisTurn(actor)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.SneakAttack.AlreadyUsed`, { name: feature.name }));
      return;
    }
    const surprising = surprisingStrikes(actor);
    const roll = await rollSneakDice(actor, message, rollIndex, withSurprising(actor, dieFromScale(actor, "sneak")));
    await addRollToMessage(message, roll, rolledEntry(this.id, feature, roll, { type: roll.options.type, ...(surprising ? { surprising } : {}) }));
    // Remembered after the roll is saved, so a failure never uses up the turn
    await markSneakAttackUsed(actor);
  },

  usedTooltip(entry) {
    const used = game.i18n.format(`${I18N}.SneakAttack.Used`, {
      name: escape(entry.name), formula: entry.formula, result: entry.result, type: damageTypeLabel(entry.type)
    });
    return entry.surprising ? `${used} ${game.i18n.format(`${I18N}.SneakAttack.UsedSurprising`, { level: entry.surprising })}` : used;
  }
};

/** Assassinate's Surprising Strikes (How and Why 7zze): the Rogue level, when a Sneak Attack lands in round 1. 0 when it doesn't apply. */
export function surprisingStrikes(actor) {
  if (!setting("surprisingStrikesEnabled") || rulesVersion() !== "modern" || !inFirstRound(actor)) return 0;
  if (!featureItem(actor, "assassinate")) return 0;
  const level = actor.classes?.rogue?.system?.levels ?? actor.system?.classes?.rogue?.levels ?? 0;
  return Number.isFinite(level) && level > 0 ? level : 0;
}

/** Sneak Attack dice with the Surprising Strikes level joined on. Dice may be empty when Cunning Strike spent them all. */
export function withSurprising(actor, dice) {
  const level = surprisingStrikes(actor);
  if (!level) return dice;
  return dice ? `${dice} + ${level}` : String(level);
}

/** Used-entry ids that mean this roll already got its Sneak Attack. */
const SNEAK_ATTACK_ENTRIES = ["sneakAttack", "cunningStrike"];

/** The Sneak Attack feature and dice like "3d6" when the actor can add them to this damage roll, else null. */
export function sneakAttackFor(actor, message) {
  if (!isDamageMessage(message)) return null;

  const feature = actor.identifiedItems?.get("sneak-attack")?.first();
  if (!feature) return null;
  const formula = dieFromScale(actor, "sneak");
  if (!formula) return null;
  if (!qualifyingWeapon(message.getAssociatedItem?.())) return null;

  const attack = attackFor(message)?.roll;
  if (attack?.hasDisadvantage || seenMiss(attack)) return null;
  if (sneakAttackUsedThisTurn(actor)) return null;
  if (getUsedEntries(message).some(entry => SNEAK_ATTACK_ENTRIES.includes(entry.id))) return null;
  return { feature, formula };
}

/** Sneak Attack dice as a damage roll of the weapon's type, ready for addRollToMessage(). */
export async function rollSneakDice(actor, message, rollIndex, formula) {
  return rollExtraDamage(actor, message, rollIndex, formula, {
    flavor: game.i18n.localize(`${I18N}.SneakAttack.Flavor`)
  });
}

/** A Finesse weapon or a Ranged weapon. */
function qualifyingWeapon(item) {
  if (item?.type !== "weapon") return false;
  if (item.system.properties?.has("fin")) return true;
  return ["simpleR", "martialR"].includes(item.system.type?.value);
}

/** Sneak Attack and Cunning Strike share one use per turn. */
export function sneakAttackUsedThisTurn(actor) {
  return usedThisTurn(actor, "sneakAttackTurn");
}

export async function markSneakAttackUsed(actor) {
  await markUsedThisTurn(actor, "sneakAttackTurn");
  // PHB 3.0.0's item has one use a turn; dnd5e only recovers it in combat, so spend it only there
  const feature = featureItem(actor, "sneak-attack");
  const uses = feature?.system?.uses;
  if (currentTurnKey(actor) && uses?.max > 0 && uses.value > 0) await changeSpent(feature, 1);
}
