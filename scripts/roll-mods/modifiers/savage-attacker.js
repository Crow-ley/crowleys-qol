import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, getRolls, saveRolls } from "../rolls.js";
import { weaponOf, knownMiss, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

/**
 * SAVAGE ATTACKER (2024 Origin feat)
 *
 * Once per turn when you hit with a weapon, you can roll the weapon's
 * damage dice twice and use either roll. Nobody picks the lower one, so the
 * button rolls the weapon's damage again and keeps the higher total.
 *
 * This replaces a roll instead of adding one. Foundry's Roll#reroll() makes
 * a fresh copy of the same formula and options. A dnd5e DamageRoll keeps its
 * crit dice in the formula, so a critical hit stays a critical hit. Only the
 * weapon's first damage roll is rerolled; extra damage added by other
 * buttons (Sneak Attack and so on) is left alone.
 */

const TURN_FLAG = "savageAttackerTurn";

export const savageAttacker = {
  id: "savageAttacker",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "savageAttackerEnabled");
  },

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !weaponOf(message) || knownMiss(message)) return null;
    const feat = actor.identifiedItems?.get("savage-attacker")?.first();
    if (!feat || usedThisTurn(actor, TURN_FLAG)) return null;
    return {
      uuid: feat.uuid,
      name: feat.name,
      img: feat.img,
      label: game.i18n.format(`${I18N}.SavageAttacker.Use`, { name: feat.name })
    };
  },

  async use({ message, rollIndex, actor, source: feat }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.SavageAttacker.AlreadyUsed`, { name: feat.name }));
      return;
    }
    const rolls = getRolls(message);
    const first = rolls[rollIndex];
    const second = await first.reroll();
    if (game.dice3d) await game.dice3d.showForRoll(second, game.user, true);

    const kept = second.total > first.total ? second : first;
    rolls[rollIndex] = kept;
    await saveRolls(message, rolls, {
      id: this.id,
      name: feat.name,
      img: feat.img,
      text: String(kept.total),
      first: first.total,
      second: second.total
    });
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.SavageAttacker.Used`, {
      name: entry.name,
      first: entry.first,
      second: entry.second,
      kept: Math.max(entry.first ?? 0, entry.second ?? 0)
    });
  }
};
