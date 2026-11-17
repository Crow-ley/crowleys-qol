import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { getRolls, rollBonus, addBonusToRoll, updateUsedEntry, isAbilityCheck, rollTarget, sourceOf, rolledEntry } from "../rolls.js";
import { findLinkedItem, changeSpent } from "../items.js";

// Tactical Mind (fighter, 2024): add 1d10 to a failed ability check. It costs a use of Second Wind
// only when the check then succeeds. With no DC the use is spent and the marker becomes a refund button.
export const tacticalMind = {
  id: "tacticalMind",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("tacticalMindEnabled"),

  findSource(actor, { message, roll }) {
    if (!isAbilityCheck(message)) return null;
    // A check that already succeeds has nothing to fix
    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("tactical-mind")?.first();
    if (!feature) return null;
    const uses = findLinkedItem(actor, feature, "second-wind")?.system.uses?.value ?? 0;
    if (uses < 1) return null;

    const key = dc === null ? "UseNoDC" : "UseDC";
    return sourceOf(feature, game.i18n.format(`${I18N}.TacticalMind.${key}`, { name: feature.name, uses }), { uses });
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another client may have spent the last use since the button was drawn
    const secondWind = findLinkedItem(actor, feature, "second-wind");
    if ((secondWind?.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.TacticalMind.NoUses`, { name: feature.name }));
      return;
    }

    const roll = getRolls(message)[rollIndex];
    const dc = rollTarget(roll);
    const bonus = await rollBonus("1d10", game.i18n.localize(`${I18N}.TacticalMind.Flavor`));
    // With a DC, spent only on a success, as the rules say
    const spend = dc === null || roll.total + bonus.total >= dc;

    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, {
      formula: "1d10", itemUuid: secondWind.uuid, spent: spend, refundable: dc === null, refunded: false
    }));

    // Spent after the roll is saved, so a failure never costs a use
    if (spend) await changeSpent(secondWind, 1);
    else ui.notifications.info(game.i18n.format(`${I18N}.TacticalMind.StillFailed`, { name: feature.name }));
  },

  /** Give the Second Wind use back. Only offered on rolls that had no DC. */
  async refund({ message, entryIndex, entry }) {
    const secondWind = await fromUuid(entry.itemUuid);
    if (!secondWind) throw new Error(`Second Wind item ${entry.itemUuid} not found`);
    // The card is marked first: losing a use is better than refunding twice
    await updateUsedEntry(message, entryIndex, { spent: false, refunded: true });
    await changeSpent(secondWind, -1);
  },

  usedTooltip(entry) {
    const key = entry.refunded ? "Refunded" : entry.spent ? "Spent" : "NotSpent";
    return game.i18n.format(`${I18N}.TacticalMind.${key}`, { name: entry.name, result: entry.result });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.TacticalMind.Refund`, { name: entry.name, result: entry.result });
  }
};
