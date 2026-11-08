import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addRollToMessage, getUsedEntries } from "../rolls.js";
import { dieFromScale } from "../dice.js";
import { rollExtraDamage, attackFor, usedThisTurn as usedThisTurnFor, markUsedThisTurn } from "../damage-bonus.js";

/**
 * SNEAK ATTACK (rogue, 2014 and 2024 rules)
 *
 * Once per turn, a rogue who hits with a Finesse or Ranged weapon deals
 * extra damage if they had advantage, or if an ally is next to the target
 * and they didn't have disadvantage.
 *
 * The button goes on the weapon's damage roll. Clicking it rolls the
 * rogue's Sneak Attack dice as an extra damage roll of the weapon's damage
 * type (doubled on a critical hit) and adds it to the same card.
 *
 * We can't see whether an ally stands next to the target, so the button
 * shows on any qualifying hit and leaves that call to the player. It hides
 * when the attack had disadvantage or missed a known AC, since Sneak Attack
 * can never apply then.
 *
 * Cunning Strike (cunning-strike.js) is Sneak Attack with some dice traded
 * for effects, so it shares the checks and the dice roll below.
 */
export const sneakAttack = {
  id: "sneakAttack",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "sneakAttackEnabled");
  },

  /** The character's Sneak Attack feature, if this damage roll qualifies. */
  findSource(actor, { message, roll }) {
    const sneak = sneakAttackFor(actor, message);
    if (!sneak) return null;

    const key = roll?.isCritical ? "UseCrit" : "Use";
    return {
      uuid: sneak.feature.uuid,
      name: sneak.feature.name,
      img: sneak.feature.img,
      label: game.i18n.format(`${I18N}.SneakAttack.${key}`, {
        name: sneak.feature.name,
        formula: sneak.formula,
        type: damageTypeLabel(roll?.options?.type)
      })
    };
  },

  /** Roll the Sneak Attack dice and add them to the card as extra damage. */
  async use({ message, rollIndex, actor, source: feature }) {
    // Check again: another card's button may have been used this turn since this one was drawn.
    if (usedThisTurn(actor)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.SneakAttack.AlreadyUsed`, { name: feature.name }));
      return;
    }

    const formula = dieFromScale(actor, "sneak");
    const roll = await rollSneakDice(actor, message, rollIndex, formula);
    await addRollToMessage(message, roll, {
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total,
      type: roll.options.type
    });

    // Remembered after the roll is saved, so a failure never uses up the turn.
    await markSneakAttackUsed(actor);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.SneakAttack.Used`, {
      name: entry.name,
      formula: entry.formula,
      result: entry.result,
      type: damageTypeLabel(entry.type)
    });
  }
};

/** Used-entry ids that mean this roll already got its Sneak Attack. */
const SNEAK_ATTACK_ENTRIES = ["sneakAttack", "cunningStrike"];

/**
 * Can this actor add Sneak Attack to this damage roll right now?
 * @returns {{ feature: Item, formula: string }|null}  The Sneak Attack feature and dice, like "3d6".
 */
export function sneakAttackFor(actor, message) {
  if (!isDamageMessage(message)) return null;

  const feature = actor.identifiedItems?.get("sneak-attack")?.first();
  if (!feature) return null;
  const formula = dieFromScale(actor, "sneak");
  if (!formula) return null;

  if (!qualifyingWeapon(message.getAssociatedItem?.())) return null;

  const attack = attackFor(message)?.roll;
  if (attack?.hasDisadvantage) return null;
  if (attack?.isFailure === true) return null; // missed the target's AC
  if (usedThisTurn(actor)) return null;

  // Sneak Attack and Cunning Strike each count as this roll's one Sneak Attack.
  if (getUsedEntries(message).some(entry => SNEAK_ATTACK_ENTRIES.includes(entry.id))) return null;
  return { feature, formula };
}

/**
 * Roll Sneak Attack dice as a damage roll of the weapon's type, ready to add
 * to the card with addRollToMessage(). Not saved here.
 * @param {string} formula  Like "3d6", or fewer dice after Cunning Strike.
 * @returns {Promise<Roll>}
 */
export async function rollSneakDice(actor, message, rollIndex, formula) {
  return rollExtraDamage(actor, message, rollIndex, formula, {
    flavor: game.i18n.localize(`${I18N}.SneakAttack.Flavor`)
  });
}

/** Sneak Attack needs a Finesse weapon or a Ranged weapon. */
function qualifyingWeapon(item) {
  if (item?.type !== "weapon") return false;
  if (item.system.properties?.has("fin")) return true;
  return ["simpleR", "martialR"].includes(item.system.type?.value);
}

/** Has this actor already used Sneak Attack this turn? Always false outside combat. */
export function usedThisTurn(actor) {
  return usedThisTurnFor(actor, "sneakAttackTurn");
}

/** Remember that this actor used Sneak Attack this turn. */
export async function markSneakAttackUsed(actor) {
  await markUsedThisTurn(actor, "sneakAttackTurn");
}

/** "Piercing" for "piercing", or "" when there is no type. */
export function damageTypeLabel(type) {
  const label = CONFIG.DND5E?.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : "";
}
