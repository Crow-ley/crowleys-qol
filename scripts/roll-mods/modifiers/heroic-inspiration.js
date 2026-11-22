import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { rerollD20, isSettledD20, isD20, getRolls, getUsedEntries, rulesVersion } from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, visibleTo } from "../../socket.js";

const IMG = "icons/svg/d20-highlight.svg";
/** Messages the GM side is rerolling right now. */
const BUSY = new Set();

function inspired(actor) {
  return actor.system?.attributes?.inspiration === true;
}

/** Reroll the d20, then spend the inspiration once the roll is saved. */
async function reroll(message, rollIndex, actor) {
  const name = game.i18n.localize(`${I18N}.HeroicInspiration.Name`);
  await rerollD20(message, rollIndex, ({ previous, result }) => ({
    id: heroicInspiration.id, name, img: IMG, text: `${previous}→${result}`, previous, result
  }));
  await actor.update({ "system.attributes.inspiration": false });
}

// Heroic Inspiration (2024): reroll a d20 while inspiration is on.
export const heroicInspiration = {
  id: "heroicInspiration",
  rules: ["modern"],
  oncePerRoll: true,
  // Shown to the owner on a roll the GM made, and carried out by the GM's browser
  viaGM: true,
  enabled: () => setting("heroicInspirationEnabled"),

  /** The actor itself is the source. */
  findSource(actor, { message }) {
    if (!inspired(actor)) return null;
    if (isSettledD20(message)) return null;
    const name = game.i18n.localize(`${I18N}.HeroicInspiration.Name`);
    return { uuid: actor.uuid, name, img: IMG, label: game.i18n.format(`${I18N}.HeroicInspiration.Use`, { name }) };
  },

  async use({ message, rollIndex, actor }) {
    // Another client may have used it since the button was drawn
    if (!inspired(actor)) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.HeroicInspiration.None`));
      return;
    }
    if (message.canUserModify(game.user, "update")) return reroll(message, rollIndex, actor);
    // askGM already warns when no GM is connected
    if (!await askGM("heroicInspiration", { messageId: message.id, rollIndex }) && game.users.activeGM) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.HeroicInspiration.Refused`));
    }
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.HeroicInspiration.Used`, { name: escape(entry.name), previous: entry.previous, result: entry.result });
  }
};

// A player's request for a roll they can't edit, usually one the GM rolled for their character
registerSocketHandler("heroicInspiration", async ({ messageId, rollIndex }, user) => {
  if (!setting("heroicInspirationEnabled") || rulesVersion() !== "modern") return false;
  const own = ownSpeaker(messageId, user);
  if (!own || !visibleTo(own.message, user)) return false;
  const { message, actor } = own;
  if (!inspired(actor) || isSettledD20(message)) return false;
  if (!Number.isInteger(rollIndex)) return false;
  const roll = getRolls(message)[rollIndex];
  if (!isD20(roll) || roll.terms[0]?.faces !== 20 || roll.options?.[MODULE_ID]?.autoFail?.forced) return false;
  if (getUsedEntries(message).some(entry => entry.id === heroicInspiration.id)) return false;
  // Two requests at once must not reroll twice
  if (BUSY.has(message.id)) return false;
  BUSY.add(message.id);
  try {
    await reroll(message, rollIndex, actor);
  } finally {
    BUSY.delete(message.id);
  }
});
