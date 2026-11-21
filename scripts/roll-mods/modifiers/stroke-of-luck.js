import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import {
  getRolls, isAttackMessage, isAbilityCheck, isSavingThrow, isSettledD20, rollTarget, resultKnown, misses,
  setD20, restoreRoll, sourceOf
} from "../rolls.js";
import { featureItem, changeSpent } from "../items.js";

// Stroke of Luck (rogue 20, 2024, How and Why 7zw): a failed D20 Test becomes a 20.

const IDENTIFIER = "stroke-of-luck";

export const strokeOfLuck = {
  id: "strokeOfLuck",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("strokeOfLuckEnabled"),

  findSource(actor, { message, roll }) {
    if (isSettledD20(message)) return null;
    const attack = isAttackMessage(message);
    if (!attack && !isAbilityCheck(message) && !isSavingThrow(message)) return null;
    // A natural 20 or a roll that already shows 20 has nothing to gain
    if (roll.isCritical === true || roll.d20?.total === 20) return null;
    if (visiblyPassed(message, roll, attack)) return null;

    const feature = featureItem(actor, IDENTIFIER);
    const uses = feature?.system.uses?.value ?? 0;
    if (!feature || uses < 1) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.StrokeOfLuck.Use`, { name: escape(feature.name) }), { uses });
  },

  async use({ message, rollIndex, source: feature }) {
    // Another client may have spent the use since the button was drawn
    if ((feature.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.StrokeOfLuck.NoUses`, { name: feature.name }));
      return;
    }
    await setD20(message, rollIndex, 20, ({ previous, total }) => ({
      id: this.id, name: feature.name, img: feature.img, text: `${previous}→20`, previous, total, refundable: true, refunded: false
    }));
    // Spent after the roll is saved, so a failure never costs the use
    await changeSpent(feature, 1);
  },

  /** Put the roll back and give the use back, while the roll is still as Stroke of Luck left it. */
  async refund({ message, entryIndex, entry, actor }) {
    const roll = getRolls(message)[entry.rollIndex];
    if (!roll || !entry.before || roll.total !== entry.after || roll.formula !== entry.afterFormula) {
      ui.notifications.warn(game.i18n.format(`${I18N}.StrokeOfLuck.UndoRefused`, { name: entry.name }));
      return;
    }
    await restoreRoll(message, entry.rollIndex, entry.before, entryIndex, { refunded: true });
    // The actor's own feature, since the entry sits on a message its author can edit
    const feature = featureItem(actor, IDENTIFIER);
    if (feature) await changeSpent(feature, -1);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.StrokeOfLuck.Used`, { name: escape(entry.name), previous: entry.previous });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.StrokeOfLuck.Undo`, { name: escape(entry.name), previous: entry.previous });
  }
};

/** Can this user see that the roll succeeded? When the result is hidden the button stays, so nothing leaks. */
function visiblyPassed(message, roll, attack) {
  const target = rollTarget(roll);
  if (target === null) return false;
  if (attack) return resultKnown() && !misses(roll, target);
  const known = game.user.isGM || (message.shouldDisplayChallenge ?? true);
  return known && roll.total >= target;
}
