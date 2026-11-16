import { MODULE_ID, I18N } from "../../constants.js";
import { isAttackMessage, addUsedEntry, getUsedEntries, updateUsedEntry, rulesVersion } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument, speakerToken } from "../distance.js";
import { sizeAbove } from "../damage-bonus.js";
import { enchantedBy } from "../items.js";
import { pushToken, showFor, attackTargets, activeUse } from "./weapon-masteries.js";

// 0.9.13: Repelling Blast pushes on a hit with the enchanted cantrip (How and Why 7y).

const IDENTIFIER = "repelling-blast";
const ELDRITCH_BLAST = "eldritch-blast";

function on() {
  return game.settings.get(MODULE_ID, "repellingBlastEnabled") && rulesVersion() === "modern";
}

/** The actor's item with this identifier, skipping dnd5e's cached copies. */
function featureItem(actor, identifier) {
  const items = actor?.identifiedItems?.get(identifier) ?? actor?.items?.filter(item => item.system?.identifier === identifier) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/**
 * The cantrip carrying the Repelling Blast enchantment. With no cantrip
 * enchanted, Eldritch Blast counts, as in the 2014 rules.
 */
function isRepellingCantrip(actor, item) {
  if (item?.type !== "spell") return false;
  if (enchantedBy(item, IDENTIFIER)) return true;
  const enchanted = actor.items.some(each => each.type === "spell" && enchantedBy(each, IDENTIFIER));
  return !enchanted && item.system?.identifier === ELDRITCH_BLAST;
}

/** The Repelling Blast feature when this attack qualifies. */
function repellingFor(actor, message) {
  if (!actor || !isAttackMessage(message)) return null;
  const feature = featureItem(actor, IDENTIFIER);
  if (!feature || !isRepellingCantrip(actor, message.getAssociatedItem?.())) return null;
  return feature;
}

function feet(distance) {
  return game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance });
}

export const repellingBlast = {
  id: "repellingBlast",
  rules: ["modern"],

  enabled() {
    return on();
  },

  findSource(actor, { message, roll }) {
    const feature = repellingFor(actor, message);
    if (!feature || !showFor(roll, "hit") || activeUse(message, this.id)) return null;
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.Repelling.Use`, { name: escape(feature.name) })
    };
  },

  /** Ask how far, then the GM's browser moves the token and saves the entry. */
  async use({ message, source }) {
    const target = attackTargets(message)[0];
    if (!target) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Repelling.NeedTarget`, { name: source.name }));
      return;
    }
    if (sizeAbove(target.actor, "lg")) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Repelling.TooBig`, { name: source.name, target: target.name }));
      return;
    }
    const { DialogV2 } = foundry.applications.api;
    const distance = await DialogV2.wait({
      window: { title: source.name, icon: "fa-solid fa-hand-sparkles" },
      content: `<p>${escape(game.i18n.format(`${I18N}.Masteries.Push.Pick`, { target: target.name }))}</p>`,
      rejectClose: false,
      buttons: [
        { action: "near", label: feet(5), callback: () => 5 },
        { action: "far", label: feet(10), default: true, callback: () => 10 }
      ]
    });
    if (!distance) return;

    const sent = await askGM("repellingBlast", { messageId: message.id, target: target.uuid, distance });
    if (!sent) ui.notifications.warn(game.i18n.format(`${I18N}.Repelling.NotApplied`, { name: source.name }));
  },

  usedTooltip(entry) {
    const values = { name: escape(entry.name), target: escape(entry.target), distance: (entry.pushed?.spaces ?? 0) * 5 };
    return game.i18n.format(`${I18N}.Repelling.${entry.pushed?.spaces ? "Used" : "Blocked"}`, values);
  },

  refund({ message, entryIndex }) {
    return askGM("repellingUndo", { messageId: message.id, index: entryIndex });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.Repelling.UndoRequest`, { name: escape(entry.name), target: escape(entry.target) });
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** Push the target. Only the warlock's owner may ask, for a saved target, Large or smaller. */
registerSocketHandler("repellingBlast", async ({ messageId, target, distance }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!message || !actor?.testUserPermission?.(user, "OWNER")) return false;
  const feature = repellingFor(actor, message);
  if (!feature || activeUse(message, "repellingBlast")) return false;

  const token = tokenDocument(target) ?? (typeof target === "string" ? await fromUuid(target) : null);
  if (token?.documentName !== "Token" || !token.actor || sizeAbove(token.actor, "lg")) return false;
  const saved = (message.system?.targets ?? []).map(each => each.token).filter(Boolean);
  if (saved.length && !saved.includes(token.uuid)) return false;
  const attacker = speakerToken(message);
  if (!attacker || attacker.parent !== token.parent) return false;

  // 5 or 10 feet, one grid space per 5 feet
  const wanted = Math.min(2, Math.max(1, Math.round((Number(distance) || 0) / 5)));
  const pushed = await pushToken(attacker, token, wanted);
  if (!pushed) return false;
  await addUsedEntry(message, {
    id: "repellingBlast",
    name: feature.name,
    img: feature.img,
    text: pushed.spaces ? feet(pushed.spaces * 5) : game.i18n.localize(`${I18N}.Repelling.BlockedShort`),
    target: token.name,
    pushed: { token: token.uuid, from: pushed.from, spaces: pushed.spaces },
    refundable: pushed.spaces > 0
  });
});

/** The player's undo: put the target back where it was. */
registerSocketHandler("repellingUndo", async ({ messageId, index }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== "repellingBlast" || !entry.pushed?.spaces || entry.refunded) return false;

  const token = await fromUuid(entry.pushed.token);
  if (token) await token.update({ x: entry.pushed.from.x, y: entry.pushed.from.y, action: "displace" });
  await updateUsedEntry(message, index, { refunded: true });
});

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
