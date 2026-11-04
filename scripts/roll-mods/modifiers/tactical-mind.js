import { MODULE_ID, I18N } from "../../constants.js";
import { getRolls, rollBonus, addBonusToRoll, updateUsedEntry, isAbilityCheck, rollTarget } from "../rolls.js";

/**
 * TACTICAL MIND (fighter, 2024 rules)
 *
 * When a fighter fails an ability check (skills and tools count), they can
 * roll 1d10 and add it. This costs a use of Second Wind, but only if the
 * check now succeeds.
 *
 * If the roll has a DC we can tell right away whether it succeeded, and only
 * spend the use when it did. If it has no DC, we spend the use and turn the
 * "used" marker into a refund button the player can click if the GM says
 * the check still failed.
 */
export const tacticalMind = {
  id: "tacticalMind",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "tacticalMindEnabled");
  },

  /** The character's Tactical Mind feature, if this roll is a failed check and Second Wind has a use left. */
  findSource(actor, { message, roll }) {
    if (!isAbilityCheck(message)) return null;

    // With a DC we know whether the check failed. A check that already
    // succeeds has nothing to fix.
    const dc = rollTarget(roll);
    if (dc !== null && roll.total >= dc) return null;

    const feature = findTacticalMind(actor);
    if (!feature) return null;
    const secondWind = findSecondWind(actor, feature);
    const uses = secondWind?.system.uses?.value ?? 0;
    if (uses < 1) return null;

    const key = dc === null ? "UseNoDC" : "UseDC";
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.TacticalMind.${key}`, { name: feature.name, uses }),
      uses
    };
  },

  /** Roll 1d10, add it to the check, and spend Second Wind if it should be spent. */
  async use({ message, rollIndex, actor, source: feature }) {
    // Check again: another client may have spent the last use since the button was drawn.
    const secondWind = findSecondWind(actor, feature);
    if ((secondWind?.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.TacticalMind.NoUses`, { name: feature.name }));
      return;
    }

    const roll = getRolls(message)[rollIndex];
    const dc = rollTarget(roll);
    const bonus = await rollBonus("1d10", game.i18n.localize(`${I18N}.TacticalMind.Flavor`));
    const succeeded = dc !== null && roll.total + bonus.total >= dc;

    // No DC: spend it now and let the player refund it.
    // With a DC: spend it only on a success, as the rules say.
    const spend = dc === null || succeeded;

    await addBonusToRoll(message, rollIndex, bonus, {
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `+${bonus.total}`,
      formula: "1d10",
      result: bonus.total,
      itemUuid: secondWind.uuid,
      spent: spend,
      refundable: dc === null,
      refunded: false
    });

    // Spent after the roll is saved, so a failure never costs a use for nothing.
    if (spend) await changeSpent(secondWind, 1);
    else ui.notifications.info(game.i18n.format(`${I18N}.TacticalMind.StillFailed`, { name: feature.name }));
  },

  /** Give the Second Wind use back. Only offered on rolls that had no DC. */
  async refund({ message, entryIndex, entry }) {
    const secondWind = await fromUuid(entry.itemUuid);
    if (!secondWind) throw new Error(`Second Wind item ${entry.itemUuid} not found`);

    // Mark the card first. If giving the use back then fails, the player
    // loses one use, which is better than being able to refund twice.
    await updateUsedEntry(message, entryIndex, { spent: false, refunded: true });
    await changeSpent(secondWind, -1);
  },

  usedTooltip(entry) {
    let key = "Spent";
    if (entry.refunded) key = "Refunded";
    else if (!entry.spent) key = "NotSpent";
    return game.i18n.format(`${I18N}.TacticalMind.${key}`, { name: entry.name, result: entry.result });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.TacticalMind.Refund`, { name: entry.name, result: entry.result });
  }
};

/**
 * dnd5e gives every item an identifier. The 2024 Player's Handbook feature
 * uses "tactical-mind", and items without one get it from their name.
 */
function findTacticalMind(actor) {
  return actor.identifiedItems?.get("tactical-mind")?.first() ?? null;
}

/**
 * The Second Wind item that Tactical Mind spends.
 * The Player's Handbook version of Tactical Mind has an activity whose
 * consumption target points at Second Wind, so try that first. It can be an
 * item id, a compendium UUID, or an identifier. Otherwise look for the
 * "second-wind" identifier.
 */
function findSecondWind(actor, feature) {
  for (const activity of feature.system.activities ?? []) {
    for (const target of activity.consumption?.targets ?? []) {
      if (target.type !== "itemUses" || !target.target) continue;
      const id = target.target;
      const item = actor.items.get(id)
        ?? (id.includes(".") ? actor.sourcedItems?.get(id)?.first() : null)
        ?? actor.identifiedItems?.get(id)?.first();
      if (item?.system.uses) return item;
    }
  }
  return actor.identifiedItems?.get("second-wind")?.first() ?? null;
}

/** Add `amount` to an item's spent uses, kept between 0 and its max. */
async function changeSpent(item, amount) {
  const { spent = 0, max = 0 } = item.system.uses;
  const value = Math.clamp(spent + amount, 0, Math.max(max, 0));
  await item.update({ "system.uses.spent": value });
}
