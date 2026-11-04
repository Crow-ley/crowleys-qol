import { MODULE_ID, I18N } from "../../constants.js";
import { getRolls, isD20, isDamageMessage, addRollToMessage } from "../rolls.js";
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

    const key = roll?.isCritical ? "UseCrit" : "Use";
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.SneakAttack.${key}`, {
        name: feature.name,
        formula,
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

    await addRollToMessage(message, roll, {
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total,
      type
    });

    // Remembered after the roll is saved, so a failure never uses up the turn.
    await markUsed(actor);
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
 * A key for the current combat turn, or null outside combat.
 * Sneak Attack is once per turn, anyone's turn, so a reaction attack on an
 * enemy's turn counts separately from the rogue's own turn.
 */
function currentTurnKey() {
  const combat = game.combat;
  if (!combat?.started) return null;
  return `${combat.id}.${combat.round}.${combat.turn}`;
}

/** Has this actor already used Sneak Attack this turn? Always false outside combat. */
function usedThisTurn(actor) {
  const key = currentTurnKey();
  return !!key && actor.getFlag(MODULE_ID, "sneakAttackTurn") === key;
}

/** Remember that this actor used Sneak Attack this turn. */
async function markUsed(actor) {
  const key = currentTurnKey();
  if (key) await actor.setFlag(MODULE_ID, "sneakAttackTurn", key);
}

/** "Piercing" for "piercing", or "" when there is no type. */
function damageTypeLabel(type) {
  const label = CONFIG.DND5E?.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : "";
}
