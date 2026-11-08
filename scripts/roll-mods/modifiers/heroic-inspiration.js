import { I18N, MODULE_ID } from "../../constants.js";
import { rerollD20, isSettledD20 } from "../rolls.js";

/**
 * HEROIC INSPIRATION (2024 rules, any character)
 *
 * A character with Heroic Inspiration (the toggle on the character sheet) can
 * reroll a die and must use the new roll. The button shows on any d20 roll
 * while the character has it. Clicking it rerolls the d20, keeps the new
 * result, and turns Heroic Inspiration off.
 *
 * With advantage or disadvantage the whole roll is made again with the same
 * mode. Initiative and death saves don't get the button: dnd5e has already
 * acted on those results.
 */
export const heroicInspiration = {
  id: "heroicInspiration",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "heroicInspirationEnabled");
  },

  /** The actor itself, if it has Heroic Inspiration and this roll can be rerolled. */
  findSource(actor, { message }) {
    if (actor.system?.attributes?.inspiration !== true) return null;
    if (isSettledD20(message)) return null;

    const name = game.i18n.localize(`${I18N}.HeroicInspiration.Name`);
    return {
      uuid: actor.uuid,
      name,
      img: "icons/svg/d20-highlight.svg",
      label: game.i18n.format(`${I18N}.HeroicInspiration.Use`, { name })
    };
  },

  /** Reroll the d20, keep the new result, and use up the inspiration. */
  async use({ message, rollIndex, actor }) {
    // Check again: another client may have used it since the button was drawn.
    if (actor.system?.attributes?.inspiration !== true) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.HeroicInspiration.None`));
      return;
    }

    const name = game.i18n.localize(`${I18N}.HeroicInspiration.Name`);
    await rerollD20(message, rollIndex, ({ previous, result }) => ({
      id: this.id,
      name,
      img: "icons/svg/d20-highlight.svg",
      text: `${previous}→${result}`,
      previous,
      result
    }));

    // Spent after the roll is saved, so a failure never costs the inspiration for nothing.
    await actor.update({ "system.attributes.inspiration": false });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.HeroicInspiration.Used`, {
      name: entry.name,
      previous: entry.previous,
      result: entry.result
    });
  }
};
