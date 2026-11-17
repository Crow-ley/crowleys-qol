import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { isDamageMessage, addRollToMessage, rolledEntry } from "../rolls.js";
import { rollExtraDamage, weaponOf, knownMiss, damageTargets, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

// Colossus Slayer (Hunter ranger, 2024): once per turn, 1d8 extra on a weapon hit against a target
// below its hit point maximum. The Hunter's Prey item doesn't record which option was picked, so a
// Horde Breaker ranger turns this off. With no target the button shows and the player decides.

const TURN_FLAG = "colossusSlayerTurn";

export const colossusSlayer = {
  id: "colossusSlayer",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("colossusSlayerEnabled"),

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
    await addRollToMessage(message, roll, rolledEntry(this.id, { name, img: feature.img }, roll));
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
