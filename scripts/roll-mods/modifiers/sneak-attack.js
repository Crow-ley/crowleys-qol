import { MODULE_ID, I18N } from "../../constants.js";
import { getRolls, isD20, isDamageMessage, addRollToMessage, getUsedEntries } from "../rolls.js";
import { dieFromScale } from "../dice.js";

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

  const attack = attackRollFor(message);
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
  const weaponRoll = getRolls(message)[rollIndex];
  const type = weaponRoll.options.type;

  // A dnd5e DamageRoll doubles its own dice when isCritical is set, using
  // the same critical settings as the weapon's roll. Bonus crit dice from
  // features like Brutal Critical only belong on the weapon's roll.
  const critical = foundry.utils.deepClone(weaponRoll.options.critical ?? {});
  delete critical.bonusDice;
  delete critical.bonusDamage;

  const DamageRoll = CONFIG.Dice.DamageRoll;
  const roll = new DamageRoll(formula, actor.getRollData(), {
    type,
    types: type ? [type] : [],
    properties: weaponRoll.options.properties,
    isCritical: weaponRoll.isCritical,
    critical
  });
  await roll.evaluate();
  const flavor = game.i18n.localize(`${I18N}.SneakAttack.Flavor`);
  for (const term of roll.terms) term.options.flavor ??= flavor;
  if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
  return roll;
}

/** Sneak Attack needs a Finesse weapon or a Ranged weapon. */
function qualifyingWeapon(item) {
  if (item?.type !== "weapon") return false;
  if (item.system.properties?.has("fin")) return true;
  return ["simpleR", "martialR"].includes(item.system.type?.value);
}

/**
 * The attack roll this damage belongs to, if dnd5e can tell us.
 * On dnd5e 6 the attack and damage are separate messages that share an
 * originating message (the item card). dnd5e's own "roll damage" button
 * uses the newest attack from that card the same way.
 * @returns {Roll|null}
 */
function attackRollFor(message) {
  const origin = message.getOriginatingMessage?.();
  if (!origin || origin === message) return null;
  const attack = origin.getAssociatedRolls?.("attack")?.at(-1);
  return attack?.rolls?.find(isD20) ?? null;
}

/**
 * A key for the current turn of a combat this actor is fighting in, or null
 * when they aren't in one. Sneak Attack is once per turn, anyone's turn, so a
 * reaction attack on an enemy's turn counts separately from the rogue's own.
 *
 * Only a started combat with this actor as a combatant counts. Up to 0.3.1
 * any started combat did, so an encounter left running in the tracker (even
 * one not tied to any scene, which Foundry shows everywhere) locked Sneak
 * Attack for rogues who weren't in it.
 */
function currentTurnKey(actor) {
  const combat = game.combats?.find(c => c.started && c.combatants?.some(combatant =>
    combatant.actor === actor || combatant.actor?.uuid === actor.uuid || combatant.actorId === actor.id));
  if (!combat) return null;
  return `${combat.id}.${combat.round}.${combat.turn}`;
}

/** Has this actor already used Sneak Attack this turn? Always false outside combat. */
export function usedThisTurn(actor) {
  const key = currentTurnKey(actor);
  return !!key && actor.getFlag(MODULE_ID, "sneakAttackTurn") === key;
}

/** Remember that this actor used Sneak Attack this turn. */
export async function markSneakAttackUsed(actor) {
  const key = currentTurnKey(actor);
  if (key) await actor.setFlag(MODULE_ID, "sneakAttackTurn", key);
}

/** "Piercing" for "piercing", or "" when there is no type. */
export function damageTypeLabel(type) {
  const label = CONFIG.DND5E?.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : "";
}
