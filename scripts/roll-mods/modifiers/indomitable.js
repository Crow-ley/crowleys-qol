import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { rerollD20, isSavingThrow, rollTarget, getRolls, visiblyPassed, sourceOf } from "../rolls.js";
import { changeSpent } from "../items.js";

// Indomitable (2024): reroll a failed save plus the Fighter level.
export const indomitable = {
  id: "indomitable",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("indomitableEnabled"),

  findSource(actor, { message, roll }) {
    if (!isSavingThrow(message) || visiblyPassed(message, roll)) return null;

    const feature = actor.identifiedItems?.get("indomitable")?.first();
    const uses = feature?.system.uses?.value ?? 0;
    const level = fighterLevel(actor);
    if (!feature || uses < 1 || !level) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.Indomitable.Use`, { name: escape(feature.name), level, uses }), { uses });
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
    // Shown on hidden results too: a save that had already passed keeps the higher total
    const before = getRolls(message)[rollIndex];
    const dc = rollTarget(before);
    const passed = dc !== null && before?.total >= dc;
    await rerollD20(message, rollIndex, ({ previous, result }) => ({
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `${previous}→${result} +${level}`,
      previous,
      result,
      bonus: level,
      itemUuid: feature.uuid
    }), { bonus, keepHigher: passed });

    // Spent after the roll is saved, so a failure never costs a use
    await changeSpent(feature, 1);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Indomitable.Used`, {
      name: escape(entry.name), previous: entry.previous, result: entry.result, level: entry.bonus
    });
  }
};

/** The bonus is the Fighter level, not the character's total level. */
function fighterLevel(actor) {
  return actor.classes?.fighter?.system?.levels ?? 0;
}
