import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addRollToMessage } from "../rolls.js";
import { rollExtraDamage, weaponOf, knownMiss, damageTargets, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

/**
 * COLOSSUS SLAYER (Hunter ranger, 2024 rules)
 *
 * Once per turn, a weapon hit deals an extra 1d8 if the target is missing
 * any of its hit points. In the Player's Handbook it is one of the two
 * options of the Hunter's Prey feature; the item doesn't record which one
 * the ranger picked, so a Horde Breaker ranger turns this off with its
 * setting.
 *
 * The owner chose to read the target's hit points: the button only shows
 * when a known target is below its maximum. With no target it shows and the
 * player decides.
 */

const TURN_FLAG = "colossusSlayerTurn";

export const colossusSlayer = {
  id: "colossusSlayer",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "colossusSlayerEnabled");
  },

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !weaponOf(message) || knownMiss(message)) return null;
    const feature = actor.identifiedItems?.get("hunters-prey")?.first();
    if (!feature || usedThisTurn(actor, TURN_FLAG)) return null;

    const targets = damageTargets(message);
    if (targets.length && !targets.some(isHurt)) return null;

    return {
      uuid: feature.uuid,
      name: game.i18n.localize(`${I18N}.ColossusSlayer.Name`),
      img: feature.img,
      label: game.i18n.localize(`${I18N}.ColossusSlayer.Use`)
    };
  },

  async use({ message, rollIndex, actor, source: feature }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.ColossusSlayer.AlreadyUsed`));
      return;
    }
    const name = game.i18n.localize(`${I18N}.ColossusSlayer.Name`);
    const roll = await rollExtraDamage(actor, message, rollIndex, "1d8", { flavor: name });
    await addRollToMessage(message, roll, {
      id: this.id,
      name,
      img: feature.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total
    });
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.ColossusSlayer.Used`, { name: entry.name, formula: entry.formula, result: entry.result });
  }
};

/** Is this creature missing any of its hit points? */
function isHurt(target) {
  const hp = target.system?.attributes?.hp;
  if (!hp) return false;
  const max = hp.effectiveMax ?? hp.max;
  return Number.isFinite(hp.value) && Number.isFinite(max) && hp.value < max;
}
