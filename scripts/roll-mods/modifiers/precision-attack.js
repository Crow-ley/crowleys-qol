import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { getRolls, rollBonus, addBonusToRoll, isAttackMessage, rollTarget, sourceOf, rolledEntry } from "../rolls.js";
import { dieFromScale, promptForDie } from "../dice.js";
import { findLinkedItem, changeSpent } from "../items.js";

// Precision Attack (Battle Master, 2024): add a Superiority Die to a missed attack. The die is
// always spent. Shown on a miss against a known AC or with no AC, never on a natural 1 or 20.
export const precisionAttack = {
  id: "precisionAttack",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("precisionAttackEnabled"),

  findSource(actor, { message, roll }) {
    if (!isAttackMessage(message)) return null;
    if (roll.isCritical === true || roll.isFumble === true) return null;
    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("precision-attack")?.first();
    if (!feature) return null;
    const uses = findLinkedItem(actor, feature, "combat-superiority")?.system.uses?.value ?? 0;
    if (uses < 1) return null;

    const key = dc === null ? "UseNoAC" : "UseAC";
    return sourceOf(feature, game.i18n.format(`${I18N}.PrecisionAttack.${key}`, { name: feature.name, uses }), { uses });
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another client may have spent the last die since the button was drawn
    const dice = findLinkedItem(actor, feature, "combat-superiority");
    if ((dice?.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.PrecisionAttack.NoUses`, { name: feature.name }));
      return;
    }

    // The "superiority" scale value is the die size
    const formula = dieFromScale(actor, "superiority", { single: true })
      ?? await promptForDie(game.i18n.localize(`${I18N}.PrecisionAttack.PromptTitle`), ["d8", "d10", "d12"]);
    // The player closed the "which die?" prompt
    if (!formula) return;

    const roll = getRolls(message)[rollIndex];
    const ac = rollTarget(roll);
    const bonus = await rollBonus(formula, game.i18n.localize(`${I18N}.PrecisionAttack.Flavor`));
    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, { formula, itemUuid: dice.uuid }));

    // Spent after the roll is saved, so a failure never costs a die
    await changeSpent(dice, 1);
    if (ac !== null && roll.total + bonus.total < ac) {
      ui.notifications.info(game.i18n.format(`${I18N}.PrecisionAttack.StillMissed`, { name: feature.name }));
    }
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.PrecisionAttack.Used`, { name: entry.name, formula: entry.formula, result: entry.result });
  }
};
