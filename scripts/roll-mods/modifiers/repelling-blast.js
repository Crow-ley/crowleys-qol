import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isAttackMessage, addUsedEntry, getUsedEntries, updateUsedEntry, rulesVersion, sourceOf } from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { speakerToken } from "../distance.js";
import { sizeAbove } from "../damage-bonus.js";
import { featureItem, enchantedBy } from "../items.js";
import { pushToken, pushBack, pickPushDistance, showFor, attackTargets, activeUse, feet } from "./weapon-masteries.js";

// Repelling Blast pushes on a hit with the enchanted cantrip (How and Why 7y).

const IDENTIFIER = "repelling-blast";
const ELDRITCH_BLAST = "eldritch-blast";

function repellingBlastOn() {
  return setting("repellingBlastEnabled") && rulesVersion() === "modern";
}

/** The cantrip carrying the Repelling Blast enchantment. With no cantrip enchanted, Eldritch Blast counts. */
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

export const repellingBlast = {
  id: "repellingBlast",
  rules: ["modern"],
  enabled: repellingBlastOn,

  findSource(actor, { message, roll }) {
    const feature = repellingFor(actor, message);
    if (!feature || !showFor(roll, "hit") || activeUse(message, this.id)) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.Repelling.Use`, { name: escape(feature.name) }));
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
    const distance = await pickPushDistance(source.name, "fa-solid fa-hand-sparkles", target.name);
    if (!distance) return;

    const sent = await askGM("repellingBlast", { messageId: message.id, target: target.uuid, distance });
    if (!sent) ui.notifications.warn(game.i18n.format(`${I18N}.Repelling.NotApplied`, { name: source.name }));
  },

  usedTooltip(entry) {
    const values = { name: escape(entry.name), target: escape(entry.target), distance: (entry.pushed?.spaces ?? 0) * 5 };
    return game.i18n.format(`${I18N}.Repelling.${entry.pushed?.spaces ? "Used" : "Blocked"}`, values);
  },

  async refund({ message, entryIndex, entry }) {
    const done = await askGM("repellingUndo", { messageId: message.id, index: entryIndex });
    if (!done) ui.notifications.warn(game.i18n.format(`${I18N}.Repelling.UndoRefused`, { name: entry.name }));
    return done;
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.Repelling.UndoRequest`, { name: escape(entry.name), target: escape(entry.target) });
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

// Requests being carried out, so two at once can't push twice before the entry is saved
const busy = new Set();

/** Push the target for the warlock's owner: a saved target, Large or smaller. */
registerSocketHandler("repellingBlast", async (data, user) => {
  if (busy.has(data?.messageId)) return false;
  busy.add(data?.messageId);
  try {
    return await pushFor(data, user);
  } finally {
    busy.delete(data?.messageId);
  }
});

async function pushFor({ messageId, target, distance }, user) {
  const found = repellingBlastOn() ? ownSpeaker(messageId, user) : null;
  if (!found) return false;
  const { message, actor } = found;
  const feature = repellingFor(actor, message);
  if (!feature || activeUse(message, "repellingBlast")) return false;

  const token = await requestedToken(message, target);
  if (!token || sizeAbove(token.actor, "lg")) return false;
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
}

/** The player's undo: put the target back where it was. */
registerSocketHandler("repellingUndo", async ({ messageId, index }, user) => {
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const entry = getUsedEntries(found.message)[index];
  if (entry?.id !== "repellingBlast" || !entry.pushed?.spaces || entry.refunded) return false;
  // A token that walked off since stays put, and the push stays used
  if (!(await pushBack(entry.pushed.token, entry.pushed.from))) return false;
  await updateUsedEntry(found.message, index, { refunded: true });
});
