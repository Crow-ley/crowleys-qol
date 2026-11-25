import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, addRollToMessage, rolledEntry } from "../rolls.js";
import { rollExtraDamage, weaponOf, knownMiss, damageTargets, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { registerFeatureOption } from "../feature-options.js";

// Colossus Slayer (2024): 1d8 once per turn against a target below its HP maximum.

const TURN_FLAG = "colossusSlayerTurn";
const PREY_ID = "hunters-prey";
// The Hunter's Prey option, which the PHB item doesn't record
const PREY_FLAG = "huntersPrey";
const PREY_CHOICES = ["colossus", "horde"];

export const colossusSlayer = {
  id: "colossusSlayer",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("colossusSlayerEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !weaponOf(message) || knownMiss(message)) return null;
    const feature = actor.identifiedItems?.get(PREY_ID)?.first();
    if (!feature || usedThisTurn(actor, TURN_FLAG)) return null;
    // Horde Breaker hunters don't get it; no choice yet keeps the button
    if (feature.getFlag(MODULE_ID, PREY_FLAG) === "horde") return null;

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
    return game.i18n.format(`${I18N}.ColossusSlayer.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};

/** The Hunter's Prey option: asked when added and after a rest, with a Details tab dropdown (feature-options.js). */
export function initColossusSlayer() {
  registerFeatureOption({
    identifier: PREY_ID, flag: PREY_FLAG, choices: PREY_CHOICES, lang: "ColossusSlayer.Prey", icon: "fa-crosshairs",
    enabled: () => setting("colossusSlayerEnabled")
  });
}

/** Is this creature missing any of its hit points? */
export function isHurt(target) {
  const hp = target.system?.attributes?.hp;
  if (!hp) return false;
  const max = hp.effectiveMax ?? hp.max;
  return Number.isFinite(hp.value) && Number.isFinite(max) && hp.value < max;
}
