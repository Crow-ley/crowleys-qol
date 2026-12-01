import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, pickOption } from "../../util.js";
import { isDamageMessage, addRollToMessage, addUsedEntry, getUsedEntries, updateUsedEntry, sourceOf, rolledEntry } from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { speakerToken, gapAt, gapBetween, toFeet } from "../distance.js";
import { featureItem } from "../items.js";
import { knownMiss, isAttackDamage, attackFor, struckToken, weaponOf, ownTurn, usedThisTurn, markUsedThisTurn, currentTurnKey, rollExtraDamage } from "../damage-bonus.js";
import { straightRun } from "../movement.js";
import { isMelee } from "./parry.js";
import { canCrush } from "./damage-type-feats.js";
import { pushToken, pushBack } from "./weapon-masteries.js";

// Charger's Charge Attack (1.3.6, How and Why 7zzz): 1d8 or a 10 ft push after a straight 10 ft run at the target.

const TURN = "chargerTurn";
const RUN = 10;

function chargerText(key, values = {}) {
  return game.i18n.format(`${I18N}.Charger.${key}`, values);
}

/** The attacker's record ends with 10 feet in a straight line that brought it 10 feet closer to the target. */
export function charged(token, target) {
  const run = token && target ? straightRun(token) : null;
  if (!run || token.parent !== target.parent) return false;
  const units = token.parent?.grid?.units;
  const closer = toFeet(gapAt(token, run.start, target) - gapBetween(token, target), units);
  return toFeet(run.feet, units) >= RUN - 0.5 && closer !== null && closer >= RUN - 0.5;
}

/** The feat when this damage is the actor's own-turn melee weapon hit right after a charge. Read again on the GM's side. */
function chargeFeat(actor, message) {
  if (!setting("chargerEnabled") || !isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
  const item = featureItem(actor, "charger");
  const attack = item ? attackFor(message) : null;
  if (!attack || !weaponOf(message) || !isMelee(attack.message) || !ownTurn(actor) || usedThisTurn(actor, TURN)) return null;
  return charged(speakerToken(message), struckToken(message)) ? item : null;
}

function spent(message) {
  return getUsedEntries(message).some(entry => entry.id === "charger" && !entry.refunded);
}

export const charger = {
  id: "charger",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  findSource(actor, { message }) {
    const item = chargeFeat(actor, message);
    return item && !spent(message) ? sourceOf(item, chargerText("Use", { name: escape(item.name) })) : null;
  },

  async use({ message, rollIndex, actor, source: item }) {
    const target = struckToken(message);
    const pushable = !!target?.actor && canCrush(actor, target.actor);
    const picked = await pickOption({
      title: item.name,
      icon: "fa-person-running",
      options: [
        { value: "bonus", label: chargerText("Bonus") },
        ...(pushable ? [{ value: "push", label: chargerText("Push") }] : [])
      ],
      confirm: chargerText("Confirm")
    });
    if (!picked || !chargeFeat(actor, message)) return;

    if (picked === "bonus") {
      const roll = await rollExtraDamage(actor, message, rollIndex, "1d8", { flavor: item.name });
      await addRollToMessage(message, roll, rolledEntry(this.id, item, roll));
      await markUsedThisTurn(actor, TURN);
      return;
    }
    const sent = await askGM("charger", { messageId: message.id, target: target.uuid });
    if (!sent) {
      ui.notifications.warn(chargerText("NotApplied", { name: item.name }));
      return;
    }
    const entry = getUsedEntries(game.messages.get(message.id) ?? message).findLast(each => each.id === this.id);
    if (entry?.done !== false) await markUsedThisTurn(actor, TURN);
  },

  usedTooltip(entry) {
    const values = { name: escape(entry.name), target: escape(entry.target ?? ""), result: entry.result ?? "" };
    if (entry.refunded) return chargerText("Undone", values);
    if (entry.pushed) return chargerText(entry.done === false ? "Blocked" : "Pushed", values);
    return chargerText("Added", values);
  },

  async refund({ message, entryIndex, actor }) {
    const done = await askGM("chargerUndo", { messageId: message.id, index: entryIndex });
    if (done && actor.getFlag(MODULE_ID, TURN) === currentTurnKey(actor)) await actor.unsetFlag(MODULE_ID, TURN);
    return done;
  },

  refundTooltip(entry) {
    return chargerText("UndoRequest", { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};

/** The push, for the attacker's owner: the charge, the hit and the size are all checked again here. */
registerSocketHandler("charger", async ({ messageId, target }, user) => {
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const { message, actor } = found;
  const item = chargeFeat(actor, message);
  if (!item || spent(message)) return false;
  const token = await requestedToken(message, target);
  const attacker = speakerToken(message);
  if (!token?.actor || !attacker || attacker.parent !== token.parent || !canCrush(actor, token.actor)) return false;
  const pushed = await pushToken(attacker, token, 2);
  if (!pushed) return false;
  const moved = pushed.spaces > 0;
  const feet = pushed.spaces * (token.parent?.grid?.distance ?? 5);
  await addUsedEntry(message, {
    id: "charger", name: item.name, img: item.img, target: token.name,
    text: moved ? game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance: feet }) : chargerText("BlockedShort"),
    done: moved,
    pushed: { token: token.uuid, from: pushed.from, spaces: pushed.spaces },
    refundable: moved
  });
});

registerSocketHandler("chargerUndo", async ({ messageId, index }, user) => {
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const { message } = found;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== "charger" || !entry.refundable || entry.refunded || !entry.pushed?.spaces) return false;
  await pushBack(entry.pushed.token, entry.pushed.from);
  await updateUsedEntry(message, index, { refunded: true });
});
