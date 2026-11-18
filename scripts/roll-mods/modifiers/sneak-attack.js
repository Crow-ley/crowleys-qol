import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { isDamageMessage, addRollToMessage, getUsedEntries, sourceOf, rolledEntry } from "../rolls.js";
import { dieFromScale } from "../dice.js";
import { rollExtraDamage, attackFor, damageTypeLabel, usedThisTurn as usedThisTurnFor, markUsedThisTurn, currentTurnKey } from "../damage-bonus.js";
import { featureItem, changeSpent } from "../items.js";

// Sneak Attack (rogue, both rules): once per turn, extra dice of the weapon's type on a hit with a
// Finesse or Ranged weapon. Whether an ally stands next to the target is left to the player. The
// button hides when the attack had disadvantage or missed a known AC.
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
      name: feature.name, formula, type: damageTypeLabel(roll?.options?.type)
    }));
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another card's button may have been used this turn since this one was drawn
    if (usedThisTurn(actor)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.SneakAttack.AlreadyUsed`, { name: feature.name }));
      return;
    }
    const roll = await rollSneakDice(actor, message, rollIndex, dieFromScale(actor, "sneak"));
    await addRollToMessage(message, roll, rolledEntry(this.id, feature, roll, { type: roll.options.type }));
    // Remembered after the roll is saved, so a failure never uses up the turn
    await markSneakAttackUsed(actor);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.SneakAttack.Used`, {
      name: entry.name, formula: entry.formula, result: entry.result, type: damageTypeLabel(entry.type)
    });
  }
};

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
  if (attack?.hasDisadvantage || attack?.isFailure === true) return null;
  if (usedThisTurn(actor)) return null;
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
export function usedThisTurn(actor) {
  return usedThisTurnFor(actor, "sneakAttackTurn");
}

export async function markSneakAttackUsed(actor) {
  await markUsedThisTurn(actor, "sneakAttackTurn");
  // PHB 3.0.0's item has one use a turn; dnd5e only recovers it in combat, so spend it only there
  const feature = featureItem(actor, "sneak-attack");
  const uses = feature?.system?.uses;
  if (currentTurnKey(actor) && uses?.max > 0 && uses.value > 0) await changeSpent(feature, 1);
}
