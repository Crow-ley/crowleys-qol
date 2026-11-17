import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { rerollD20, isSavingThrow, rollTarget, sourceOf } from "../rolls.js";
import { changeSpent } from "../items.js";

// Indomitable (fighter, 2024): reroll a failed save with a bonus equal to the Fighter level.
// Shown on a failed save, or on one with no DC. The whole save is rolled again in the same mode.
export const indomitable = {
  id: "indomitable",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("indomitableEnabled"),

  findSource(actor, { message, roll }) {
    if (!isSavingThrow(message)) return null;
    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("indomitable")?.first();
    const uses = feature?.system.uses?.value ?? 0;
    const level = fighterLevel(actor);
    if (!feature || uses < 1 || !level) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.Indomitable.Use`, { name: feature.name, level, uses }), { uses });
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another client may have spent the last use since the button was drawn
    if ((feature.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Indomitable.NoUses`, { name: feature.name }));
      return;
    }
    const level = fighterLevel(actor);
    if (!level) return;

    const bonus = await new Roll(String(level)).evaluate();
    await rerollD20(message, rollIndex, ({ previous, result }) => ({
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `${previous}→${result} +${level}`,
      previous,
      result,
      bonus: level,
      itemUuid: feature.uuid
    }), { bonus });

    // Spent after the roll is saved, so a failure never costs a use
    await changeSpent(feature, 1);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Indomitable.Used`, {
      name: entry.name, previous: entry.previous, result: entry.result, level: entry.bonus
    });
  }
};

/** The bonus is the Fighter level, not the character's total level. */
function fighterLevel(actor) {
  return actor.classes?.fighter?.system?.levels ?? 0;
}
