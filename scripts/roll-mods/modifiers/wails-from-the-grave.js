import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, addUsedEntry, getUsedEntries, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { userTargets, withinFeet, describeTargets } from "../distance.js";
import { rollFromCard, useQuietly, quickRolled } from "../card-rolls.js";
import { struckToken, ownTurn } from "../damage-bonus.js";

// Wails from the Grave (Phantom 3, 2024): half the Sneak Attack dice as Necrotic to a second creature within 30 ft.

const IDENTIFIER = "wails-from-the-grave";

const damageActivity = item => item?.system?.activities?.find(activity => activity.type === "damage") ?? null;

export const wailsFromTheGrave = {
  id: "wailsFromTheGrave",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("wailsFromTheGraveEnabled"),

  findSource(actor, { message }) {
    const item = featureItem(actor, IDENTIFIER);
    if (!item || !damageActivity(item) || !ownTurn(actor) || !isDamageMessage(message)) return null;
    if (!getUsedEntries(message).some(entry => ["sneakAttack", "cunningStrike"].includes(entry.id))) return null;
    const uses = Number(item.system.uses?.value ?? 0);
    if (uses < 1) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.Wails.Use`, { name: escape(item.name), uses }), { uses });
  },

  /** Roll the activity at the creature targeted now, which must stand within 30 ft of the one hit. */
  async use({ message, actor, source: item }) {
    const warn = key => ui.notifications.warn(game.i18n.format(`${I18N}.Wails.${key}`, { name: item.name }));
    const first = struckToken(message);
    const second = userTargets().filter(token => token.uuid !== first?.uuid);
    if (!first || second.length !== 1) return warn("NeedTarget");
    if (!withinFeet(first, second[0], 30)) return warn("TooFar");
    const activity = damageActivity(featureItem(actor, IDENTIFIER));
    if (!activity || Number(activity.item.system.uses?.value ?? 0) < 1) return warn("NoUses");

    const targets = describeTargets([second[0]]);
    // The activity spends the use itself
    const posted = await useQuietly(activity, { create: { measuredTemplate: false }, subsequentActions: false }, { data: { system: { targets } } });
    const card = posted?.message;
    if (!card) return;
    await addUsedEntry(message, { id: this.id, name: item.name, img: item.img, text: second[0].name, target: second[0].name });
    if (quickRolled(card) || card.getAssociatedRolls?.("damage")?.length) return;
    await rollFromCard(card, { targets, flags: { [MODULE_ID]: { wails: true } } });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Wails.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};
