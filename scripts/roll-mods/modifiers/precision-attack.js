import { I18N, MODULE_ID } from "../../constants.js";
import { getRolls, rollBonus, addBonusToRoll, isAttackMessage, rollTarget } from "../rolls.js";
import { dieFromScale, promptForDie } from "../dice.js";
import { findLinkedItem, changeSpent } from "../items.js";

/**
 * PRECISION ATTACK (Battle Master maneuver, 2024 rules)
 *
 * When a fighter misses with an attack roll, they can spend one Superiority
 * Die, roll it, and add it to the attack roll. The die is spent whether or
 * not the attack now hits, as the rules say.
 *
 * The button shows on an attack that missed the target's AC, and on an
 * attack with no AC to compare against (nothing was targeted), since only
 * the player knows then whether it missed. A natural 1 never shows it, and
 * neither does a natural 20: one always misses and the other always hits, so
 * the die can't change either.
 */
export const precisionAttack = {
  id: "precisionAttack",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "precisionAttackEnabled");
  },

  /** The character's Precision Attack maneuver, if this attack missed and a Superiority Die is left. */
  findSource(actor, { message, roll }) {
    if (!isAttackMessage(message)) return null;
    if (roll.isCritical === true || roll.isFumble === true) return null;

    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("precision-attack")?.first();
    if (!feature) return null;
    const dice = findLinkedItem(actor, feature, "combat-superiority");
    const uses = dice?.system.uses?.value ?? 0;
    if (uses < 1) return null;

    const key = dc === null ? "UseNoAC" : "UseAC";
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.PrecisionAttack.${key}`, { name: feature.name, uses }),
      uses
    };
  },

  /** Roll a Superiority Die, add it to the attack, and spend the die. */
  async use({ message, rollIndex, actor, source: feature }) {
    // Check again: another client may have spent the last die since the button was drawn.
    const dice = findLinkedItem(actor, feature, "combat-superiority");
    if ((dice?.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.PrecisionAttack.NoUses`, { name: feature.name }));
      return;
    }

    // The Battle Master's "superiority" scale value is the die size (d8 up to d12).
    const formula = dieFromScale(actor, "superiority", { single: true })
      ?? await promptForDie(game.i18n.localize(`${I18N}.PrecisionAttack.PromptTitle`), ["d8", "d10", "d12"]);
    if (!formula) return; // The player closed the "which die?" prompt.

    const roll = getRolls(message)[rollIndex];
    const ac = rollTarget(roll);
    const bonus = await rollBonus(formula, game.i18n.localize(`${I18N}.PrecisionAttack.Flavor`));

    await addBonusToRoll(message, rollIndex, bonus, {
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `+${bonus.total}`,
      formula,
      result: bonus.total,
      itemUuid: dice.uuid
    });

    // Spent after the roll is saved, so a failure never costs a die for nothing.
    await changeSpent(dice, 1);
    if (ac !== null && roll.total + bonus.total < ac) {
      ui.notifications.info(game.i18n.format(`${I18N}.PrecisionAttack.StillMissed`, { name: feature.name }));
    }
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.PrecisionAttack.Used`, {
      name: entry.name, formula: entry.formula, result: entry.result
    });
  }
};
