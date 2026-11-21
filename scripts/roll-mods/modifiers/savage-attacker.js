import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, getRolls, saveRolls, sourceOf } from "../rolls.js";
import { weaponOf, knownMiss, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

// Savage Attacker (2024): reroll the weapon's damage once per turn and keep the higher.

const TURN_FLAG = "savageAttackerTurn";

export const savageAttacker = {
  id: "savageAttacker",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("savageAttackerEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !weaponOf(message) || knownMiss(message)) return null;
    const feat = actor.identifiedItems?.get("savage-attacker")?.first();
    if (!feat || usedThisTurn(actor, TURN_FLAG)) return null;
    return sourceOf(feat, game.i18n.format(`${I18N}.SavageAttacker.Use`, { name: escape(feat.name) }));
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
      id: this.id, name: feat.name, img: feat.img, text: String(kept.total), first: first.total, second: second.total
    });
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.SavageAttacker.Used`, {
      name: escape(entry.name), first: entry.first, second: entry.second, kept: Math.max(entry.first ?? 0, entry.second ?? 0)
    });
  }
};
