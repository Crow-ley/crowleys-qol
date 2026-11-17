import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import {
  getRolls, rollBonus, addBonusToRoll, updateUsedEntry, isAbilityCheck, isAttackMessage, rollTarget, sourceOf, rolledEntry
} from "../rolls.js";
import { dieFromScale, promptForDie } from "../dice.js";
import { findLinkedItem, changeSpent } from "../items.js";

// Peerless Skill (Lore bard 14, 2024): add the Bardic Inspiration die to a failed check or attack.
// Spends a use like Tactical Mind does: only on a success, or refundable with no DC.
export const peerlessSkill = {
  id: "peerlessSkill",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("peerlessSkillEnabled"),

  findSource(actor, { message, roll }) {
    const attack = isAttackMessage(message);
    if (!attack && !isAbilityCheck(message)) return null;
    // No die changes a natural 20 or a natural 1 attack
    if (attack && (roll.isCritical === true || roll.isFumble === true)) return null;
    // A roll that already succeeds has nothing to fix
    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("peerless-skill")?.first();
    if (!feature) return null;
    const uses = findLinkedItem(actor, feature, "bardic-inspiration")?.system.uses?.value ?? 0;
    if (uses < 1) return null;

    const key = dc === null ? "UseNoDC" : "UseDC";
    return sourceOf(feature, game.i18n.format(`${I18N}.PeerlessSkill.${key}`, { name: feature.name, uses }), { uses });
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another client may have spent the last use since the button was drawn
    const bardic = findLinkedItem(actor, feature, "bardic-inspiration");
    if ((bardic?.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.PeerlessSkill.NoUses`, { name: feature.name }));
      return;
    }

    const formula = dieFromScale(actor, "inspiration", { single: true })
      ?? await promptForDie(game.i18n.localize(`${I18N}.PeerlessSkill.PromptTitle`));
    // The player closed the "which die?" prompt
    if (!formula) return;

    const roll = getRolls(message)[rollIndex];
    const dc = rollTarget(roll);
    const bonus = await rollBonus(formula, game.i18n.localize(`${I18N}.PeerlessSkill.Flavor`));
    // With a DC, spent only on a success, as the rules say
    const spend = dc === null || roll.total + bonus.total >= dc;

    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, {
      formula, itemUuid: bardic.uuid, spent: spend, refundable: dc === null, refunded: false
    }));

    // Spent after the roll is saved, so a failure never costs a use
    if (spend) await changeSpent(bardic, 1);
    else ui.notifications.info(game.i18n.format(`${I18N}.PeerlessSkill.StillFailed`, { name: feature.name }));
  },

  /** Give the Bardic Inspiration use back. Only offered on rolls that had no DC. */
  async refund({ message, entryIndex, entry }) {
    const bardic = await fromUuid(entry.itemUuid);
    if (!bardic) throw new Error(`Bardic Inspiration item ${entry.itemUuid} not found`);
    // The card is marked first: losing a use is better than refunding twice
    await updateUsedEntry(message, entryIndex, { spent: false, refunded: true });
    await changeSpent(bardic, -1);
  },

  usedTooltip(entry) {
    const key = entry.refunded ? "Refunded" : entry.spent ? "Spent" : "NotSpent";
    return game.i18n.format(`${I18N}.PeerlessSkill.${key}`, { name: entry.name, formula: entry.formula, result: entry.result });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.PeerlessSkill.Refund`, { name: entry.name, formula: entry.formula, result: entry.result });
  }
};
