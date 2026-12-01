import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isAttackMessage, addUsedEntry, getUsedEntries, updateUsedEntry, rulesVersion, sourceOf } from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { speakerToken } from "../distance.js";
import { sizeAbove } from "../damage-bonus.js";
import { pullToken, pushBack, pickPushDistance, showFor, attackTargets, activeUse, feet } from "./weapon-masteries.js";

// Thorn Whip pulls a Large or smaller creature up to 10 feet on a hit (How and Why 7zzs), like Repelling Blast's push.

function thornWhipOn() {
  return setting("thornWhipEnabled") && rulesVersion() === "modern";
}

function whipOf(message) {
  const item = isAttackMessage(message) ? message.getAssociatedItem?.() : null;
  return item?.type === "spell" && item.system?.identifier === "thorn-whip" ? item : null;
}

export const thornWhip = {
  id: "thornWhip",
  rules: ["modern"],
  enabled: thornWhipOn,

  findSource(actor, { message, roll }) {
    const spell = whipOf(message);
    if (!spell || !showFor(roll, "hit") || activeUse(message, this.id)) return null;
    return sourceOf(spell, game.i18n.format(`${I18N}.ThornWhip.Use`, { name: escape(spell.name) }));
  },

  async use({ message, source }) {
    const target = attackTargets(message)[0];
    if (!target) return ui.notifications.warn(game.i18n.format(`${I18N}.ThornWhip.NeedTarget`, { name: source.name }));
    if (sizeAbove(target.actor, "lg")) {
      return ui.notifications.warn(game.i18n.format(`${I18N}.ThornWhip.TooBig`, { name: source.name, target: target.name }));
    }
    const distance = await pickPushDistance(source.name, "fa-solid fa-seedling", target.name, [5, 10], "ThornWhip");
    if (!distance) return;
    if (!await askGM("thornWhip", { messageId: message.id, target: target.uuid, distance })) {
      ui.notifications.warn(game.i18n.format(`${I18N}.ThornWhip.NotApplied`, { name: source.name }));
    }
  },

  usedTooltip(entry) {
    const values = { name: escape(entry.name), target: escape(entry.target), distance: (entry.pushed?.spaces ?? 0) * 5 };
    return game.i18n.format(`${I18N}.ThornWhip.${entry.pushed?.spaces ? "Used" : "Blocked"}`, values);
  },

  async refund({ message, entryIndex, entry }) {
    const done = await askGM("thornWhipUndo", { messageId: message.id, index: entryIndex });
    if (!done) ui.notifications.warn(game.i18n.format(`${I18N}.ThornWhip.UndoRefused`, { name: entry.name }));
    return done;
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.ThornWhip.UndoRequest`, { name: escape(entry.name), target: escape(entry.target) });
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

// Requests being carried out, so two at once can't pull twice before the entry is saved
const busy = new Set();

registerSocketHandler("thornWhip", async (data, user) => {
  if (busy.has(data?.messageId)) return false;
  busy.add(data?.messageId);
  try {
    return await pullFor(data, user);
  } finally {
    busy.delete(data?.messageId);
  }
});

async function pullFor({ messageId, target, distance }, user) {
  const found = thornWhipOn() ? ownSpeaker(messageId, user) : null;
  if (!found) return false;
  const { message } = found;
  const spell = whipOf(message);
  if (!spell || activeUse(message, "thornWhip")) return false;
  const token = await requestedToken(message, target);
  if (!token || sizeAbove(token.actor, "lg")) return false;
  const caster = speakerToken(message);
  if (!caster || caster.parent !== token.parent) return false;

  // 5 or 10 feet, one grid space per 5 feet
  const wanted = Math.min(2, Math.max(1, Math.round((Number(distance) || 0) / 5)));
  const pulled = await pullToken(caster, token, wanted);
  if (!pulled) return false;
  await addUsedEntry(message, {
    id: "thornWhip",
    name: spell.name,
    img: spell.img,
    text: pulled.spaces ? feet(pulled.spaces * 5) : game.i18n.localize(`${I18N}.ThornWhip.BlockedShort`),
    target: token.name,
    pushed: { token: token.uuid, from: pulled.from, spaces: pulled.spaces },
    refundable: pulled.spaces > 0
  });
}

registerSocketHandler("thornWhipUndo", async ({ messageId, index }, user) => {
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const entry = getUsedEntries(found.message)[index];
  if (entry?.id !== "thornWhip" || !entry.pushed?.spaces || entry.refunded) return false;
  // A token that walked off since stays put, and the pull stays used
  if (!(await pushBack(entry.pushed.token, entry.pushed.from))) return false;
  await updateUsedEntry(found.message, index, { refunded: true });
});
