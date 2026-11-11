import { I18N, MODULE_ID } from "../../constants.js";
import { rerollD20, isSavingThrow, rollTarget } from "../rolls.js";
import { changeSpent } from "../items.js";

/**
 * INDOMITABLE (fighter, 2024 rules)
 *
 * When a fighter fails a saving throw, they can reroll it with a bonus equal
 * to their Fighter level and must use the new roll. This costs one use of
 * Indomitable, which is spent whenever the reroll is made.
 *
 * With a DC the button only shows on a failed save. A save with no DC shows
 * it too, since only the player and GM know whether it failed. With advantage
 * or disadvantage the whole save is rolled again with the same mode.
 */
export const indomitable = {
  id: "indomitable",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "indomitableEnabled");
  },

  /** The character's Indomitable feature, if this save failed and a use is left. */
  findSource(actor, { message, roll }) {
    if (!isSavingThrow(message)) return null;

    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("indomitable")?.first();
    if (!feature) return null;
    const uses = feature.system.uses?.value ?? 0;
    if (uses < 1) return null;
    const level = fighterLevel(actor);
    if (!level) return null;

    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.Indomitable.Use`, { name: feature.name, level, uses }),
      uses
    };
  },

  /** Reroll the save, add the Fighter level, and spend a use. */
  async use({ message, rollIndex, actor, source: feature }) {
    // Check again: another client may have spent the last use since the button was drawn.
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

    // Spent after the roll is saved, so a failure never costs a use for nothing.
    await changeSpent(feature, 1);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Indomitable.Used`, {
      name: entry.name,
      previous: entry.previous,
      result: entry.result,
      level: entry.bonus
    });
  }
};

/** The character's Fighter level. Indomitable's bonus is this, not their total level. */
function fighterLevel(actor) {
  return actor.classes?.fighter?.system?.levels ?? 0;
}
