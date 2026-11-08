import { I18N, MODULE_ID } from "../../constants.js";
import {
  getRolls, rollBonus, addBonusToRoll, updateUsedEntry, isAbilityCheck, isAttackMessage, rollTarget
} from "../rolls.js";
import { dieFromScale, promptForDie } from "../dice.js";
import { findLinkedItem, changeSpent } from "../items.js";

/**
 * PEERLESS SKILL (College of Lore bard, level 14, 2024 rules)
 *
 * When a bard fails an ability check or an attack roll, they can roll their
 * Bardic Inspiration die and add it. This costs a use of Bardic Inspiration,
 * but only if the roll now succeeds.
 *
 * Works the same way as Tactical Mind: with a DC (or the target's AC) we know
 * right away whether it succeeded and only spend the use when it did. With no
 * DC we spend the use and turn the "used" marker into a refund button.
 */
export const peerlessSkill = {
  id: "peerlessSkill",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "peerlessSkillEnabled");
  },

  /** The character's Peerless Skill feature, if this roll failed and Bardic Inspiration has a use left. */
  findSource(actor, { message, roll }) {
    const attack = isAttackMessage(message);
    if (!attack && !isAbilityCheck(message)) return null;

    // A natural 20 always hits and a natural 1 always misses, so no die changes an attack.
    if (attack && (roll.isCritical === true || roll.isFumble === true)) return null;

    // With a DC or AC we know whether the roll failed. One that already
    // succeeds has nothing to fix.
    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = actor.identifiedItems?.get("peerless-skill")?.first();
    if (!feature) return null;
    const bardic = findLinkedItem(actor, feature, "bardic-inspiration");
    const uses = bardic?.system.uses?.value ?? 0;
    if (uses < 1) return null;

    const key = dc === null ? "UseNoDC" : "UseDC";
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.PeerlessSkill.${key}`, { name: feature.name, uses }),
      uses
    };
  },

  /** Roll the Bardic Inspiration die, add it, and spend a use if it should be spent. */
  async use({ message, rollIndex, actor, source: feature }) {
    // Check again: another client may have spent the last use since the button was drawn.
    const bardic = findLinkedItem(actor, feature, "bardic-inspiration");
    if ((bardic?.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.PeerlessSkill.NoUses`, { name: feature.name }));
      return;
    }

    // The die is the bard's "inspiration" scale value. Ask if it can't be found.
    const formula = dieFromScale(actor, "inspiration", { single: true })
      ?? await promptForDie(game.i18n.localize(`${I18N}.PeerlessSkill.PromptTitle`));
    if (!formula) return; // The player closed the "which die?" prompt.

    const roll = getRolls(message)[rollIndex];
    const dc = rollTarget(roll);
    const bonus = await rollBonus(formula, game.i18n.localize(`${I18N}.PeerlessSkill.Flavor`));
    const succeeded = dc !== null && roll.total + bonus.total >= dc;

    // No DC: spend it now and let the player refund it.
    // With a DC: spend it only on a success, as the rules say.
    const spend = dc === null || succeeded;

    await addBonusToRoll(message, rollIndex, bonus, {
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `+${bonus.total}`,
      formula,
      result: bonus.total,
      itemUuid: bardic.uuid,
      spent: spend,
      refundable: dc === null,
      refunded: false
    });

    // Spent after the roll is saved, so a failure never costs a use for nothing.
    if (spend) await changeSpent(bardic, 1);
    else ui.notifications.info(game.i18n.format(`${I18N}.PeerlessSkill.StillFailed`, { name: feature.name }));
  },

  /** Give the Bardic Inspiration use back. Only offered on rolls that had no DC. */
  async refund({ message, entryIndex, entry }) {
    const bardic = await fromUuid(entry.itemUuid);
    if (!bardic) throw new Error(`Bardic Inspiration item ${entry.itemUuid} not found`);

    // Mark the card first. If giving the use back then fails, the player
    // loses one use, which is better than being able to refund twice.
    await updateUsedEntry(message, entryIndex, { spent: false, refunded: true });
    await changeSpent(bardic, -1);
  },

  usedTooltip(entry) {
    let key = "Spent";
    if (entry.refunded) key = "Refunded";
    else if (!entry.spent) key = "NotSpent";
    return game.i18n.format(`${I18N}.PeerlessSkill.${key}`, {
      name: entry.name, formula: entry.formula, result: entry.result
    });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.PeerlessSkill.Refund`, {
      name: entry.name, formula: entry.formula, result: entry.result
    });
  }
};
