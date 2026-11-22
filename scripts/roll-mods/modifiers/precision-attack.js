import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getRolls, rollBonus, addBonusToRoll, isAttackMessage, shownTarget, sourceOf, rolledEntry } from "../rolls.js";
import { dieFromScale, promptForDie } from "../dice.js";
import { findLinkedItem } from "../items.js";
import { relentlessFree, spendDie, maneuverOnDamageOf } from "./maneuvers.js";

// Precision Attack (2024): a Superiority Die on a missed attack, never on a natural 1 or 20.
export const precisionAttack = {
  id: "precisionAttack",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("precisionAttackEnabled"),

  findSource(actor, { message, roll }) {
    if (!isAttackMessage(message)) return null;
    if (roll.isCritical === true || roll.isFumble === true) return null;
    const dc = shownTarget(message, roll);
    if (dc !== null && roll.total >= dc) return null;
    // With no AC shown the damage may already carry a maneuver, and one per attack
    if (dc === null && maneuverOnDamageOf(message)) return null;

    const feature = actor.identifiedItems?.get("precision-attack")?.first();
    if (!feature) return null;
    const uses = findLinkedItem(actor, feature, "combat-superiority")?.system.uses?.value ?? 0;
    // Relentless (fighter 15) lends a d8 once per turn
    const free = relentlessFree(actor);
    if (uses < 1 && !free) return null;

    const name = escape(feature.name);
    if (uses < 1) return sourceOf(feature, game.i18n.format(`${I18N}.PrecisionAttack.UseRelentless`, { name }), { uses });
    const key = dc === null ? "UseNoAC" : "UseAC";
    let label = game.i18n.format(`${I18N}.PrecisionAttack.${key}`, { name, uses });
    if (free) label += ` ${game.i18n.localize(`${I18N}.PrecisionAttack.RelentlessShift`)}`;
    return sourceOf(feature, label, { uses });
  },

  async use({ message, rollIndex, actor, source: feature, event }) {
    // Another client may have spent the last die since the button was drawn
    const dice = findLinkedItem(actor, feature, "combat-superiority");
    const left = dice?.system.uses?.value ?? 0;
    const relentless = relentlessFree(actor) && (left < 1 || !!event?.shiftKey);
    if (!relentless && left < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.PrecisionAttack.NoUses`, { name: feature.name }));
      return;
    }

    // The "superiority" scale value is the die size
    const formula = relentless ? "1d8"
      : dieFromScale(actor, "superiority", { single: true })
        ?? await promptForDie(game.i18n.localize(`${I18N}.PrecisionAttack.PromptTitle`), ["d8", "d10", "d12"]);
    // The player closed the "which die?" prompt
    if (!formula) return;

    const roll = getRolls(message)[rollIndex];
    const ac = shownTarget(message, roll);
    const bonus = await rollBonus(formula, game.i18n.localize(`${I18N}.PrecisionAttack.Flavor`));
    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, { formula, itemUuid: dice?.uuid, relentless }));

    // Spent after the roll is saved, so a failure never costs a die
    await spendDie(actor, dice, relentless);
    if (ac !== null && roll.total + bonus.total < ac) {
      const key = relentless ? "StillMissedRelentless" : "StillMissed";
      ui.notifications.info(game.i18n.format(`${I18N}.PrecisionAttack.${key}`, { name: feature.name }));
    }
  },

  usedTooltip(entry) {
    const key = entry.relentless ? "UsedRelentless" : "Used";
    return game.i18n.format(`${I18N}.PrecisionAttack.${key}`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};
