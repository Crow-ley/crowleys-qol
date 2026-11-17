import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { rerollD20, isSettledD20 } from "../rolls.js";

const IMG = "icons/svg/d20-highlight.svg";

// Heroic Inspiration (2024): reroll any d20 while the sheet's inspiration is on, then turn it off.
// The whole roll is made again in the same mode. Initiative and death saves are left out.
export const heroicInspiration = {
  id: "heroicInspiration",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("heroicInspirationEnabled"),

  /** The actor itself is the source. */
  findSource(actor, { message }) {
    if (actor.system?.attributes?.inspiration !== true) return null;
    if (isSettledD20(message)) return null;
    const name = game.i18n.localize(`${I18N}.HeroicInspiration.Name`);
    return { uuid: actor.uuid, name, img: IMG, label: game.i18n.format(`${I18N}.HeroicInspiration.Use`, { name }) };
  },

  async use({ message, rollIndex, actor }) {
    // Another client may have used it since the button was drawn
    if (actor.system?.attributes?.inspiration !== true) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.HeroicInspiration.None`));
      return;
    }

    const name = game.i18n.localize(`${I18N}.HeroicInspiration.Name`);
    await rerollD20(message, rollIndex, ({ previous, result }) => ({
      id: this.id, name, img: IMG, text: `${previous}→${result}`, previous, result
    }));
    // Spent after the roll is saved, so a failure never costs the inspiration
    await actor.update({ "system.attributes.inspiration": false });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.HeroicInspiration.Used`, { name: entry.name, previous: entry.previous, result: entry.result });
  }
};
