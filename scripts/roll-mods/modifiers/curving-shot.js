import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isAttackMessage, addUsedEntry, rulesVersion, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { ownTurn, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { oneTarget, withinFeet, tokenDocument } from "../distance.js";
import { useQuietly, freeUse, quickRolled, rollFromCard, spendNoAmmo, stopSpendingNoAmmo } from "../card-rolls.js";
import { showFor } from "./weapon-masteries.js";

// Curving Shot (Arcana Unleashed, Arcane Archer 7; How and Why 7zzs): a missed Ammunition shot ricochets to another creature.

const TURN_FLAG = "curvingShotTurn";
const FLAG = "curvingShot";

function warnCurving(key, data) {
  ui.notifications.warn(game.i18n.format(`${I18N}.CurvingShot.${key}`, data));
}

export const curvingShot = {
  id: "curvingShot",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("curvingShotEnabled") && rulesVersion() === "modern",

  findSource(actor, { message, roll }) {
    const item = featureItem(actor, "curving-shot");
    const weapon = isAttackMessage(message) ? message.getAssociatedItem?.() : null;
    if (!item || weapon?.type !== "weapon" || !weapon.system.properties?.has("amm")) return null;
    // A Bonus Action, so on the archer's own turn, once
    if (!showFor(roll, "miss") || !ownTurn(actor) || usedThisTurn(actor, TURN_FLAG)) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.CurvingShot.Use`, { name: escape(item.name) }));
  },

  /** Attack the creature targeted now, within 60 feet of the first. Shift skips the distance check. Nothing is spent. */
  async use({ message, actor, source: item, event }) {
    if (usedThisTurn(actor, TURN_FLAG)) return warnCurving("AlreadyUsed", { name: item.name });
    const first = (message.system?.targets ?? []).map(each => tokenDocument(each.token)).find(Boolean) ?? null;
    const target = oneTarget();
    if (!target || target === first) return warnCurving("NeedTarget", { name: item.name });
    if (first && !event?.shiftKey && !withinFeet(first, target, 60)) return warnCurving("TooFar", { name: item.name, target: target.name, first: first.name });
    const activity = message.getAssociatedActivity?.();
    if (activity?.type !== "attack") return;

    // dnd5e spends the arrow when the attack is rolled, not when the card is posted
    spendNoAmmo(activity);
    const posted = await useQuietly(activity, freeUse(), { data: { flags: { [MODULE_ID]: { [FLAG]: message.id } } } });
    const card = posted?.message;
    if (!card) return stopSpendingNoAmmo(activity);
    await addUsedEntry(message, { id: this.id, name: item.name, img: item.img, target: target.name, text: `→ ${target.name}` });
    await markUsedThisTurn(actor, TURN_FLAG);
    if (quickRolled(card) || card.getAssociatedRolls?.("attack")?.length) return;
    await rollFromCard(card, { event, flags: { [MODULE_ID]: { [FLAG]: message.id } } });
    stopSpendingNoAmmo(activity);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.CurvingShot.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};
