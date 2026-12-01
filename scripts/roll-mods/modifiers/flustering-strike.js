import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, addUsedEntry, sourceOf } from "../rolls.js";
import { isAttackDamage, knownMiss, struckToken } from "../damage-bonus.js";
import { featureItem, changeSpent } from "../items.js";
import { useQuietly, freeUse } from "../card-rolls.js";

// Flustering Strike (Fairy Trickster feat, 2024): a button under a hit that spends a use and posts the feat's save card.
// The feat's Flustered effect already gives Disadvantage on saves, so dnd5e's tray applies it on a failure.

const IDENTIFIER = "fairy-trickster";

const usesLeft = item => Number(item?.system?.uses?.value ?? 0);

/** The feat has one save activity per ability. The higher DC is the one for the ability the feat raised. */
function highestDcSave(item) {
  const saves = [...(item?.system?.activities ?? [])].filter(activity => activity.type === "save");
  return saves.sort((a, b) => (Number(b.save?.dc?.value) || 0) - (Number(a.save?.dc?.value) || 0))[0] ?? null;
}

export const flusteringStrike = {
  id: "flusteringStrike",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("flusteringStrikeEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
    const item = featureItem(actor, IDENTIFIER);
    if (!item || !highestDcSave(item) || usesLeft(item) < 1) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.Flustering.Use`, { name: escape(item.name), uses: usesLeft(item) }), { uses: usesLeft(item) });
  },

  async use({ message, actor, source }) {
    const item = featureItem(actor, IDENTIFIER);
    const activity = highestDcSave(item);
    if (!activity) return;
    if (usesLeft(item) < 1) return ui.notifications.warn(game.i18n.format(`${I18N}.Flustering.NoUses`, { name: source.name }));
    const target = struckToken(message);
    if (!target) return ui.notifications.warn(game.i18n.format(`${I18N}.Flustering.NeedTarget`, { name: source.name }));

    await addUsedEntry(message, { id: this.id, name: item.name, img: item.img, text: game.i18n.localize(`${I18N}.Flustering.Posted`), target: target.name });
    const targets = [...(message.system?.targets ?? [])].map(each => each.toObject?.() ?? { ...each });
    await useQuietly(activity, freeUse(), { data: { system: targets.length ? { targets } : {}, flags: { [MODULE_ID]: { flustering: message.id } } } }, { noRolls: true });
    // Spent once the card is posted, so a failed card costs nothing
    await changeSpent(item, 1);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Flustering.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};
