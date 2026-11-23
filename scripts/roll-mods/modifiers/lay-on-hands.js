import { MODULE_ID, I18N } from "../../constants.js";
import { setting, guard, dropStatuses } from "../../util.js";
import { askGM, registerSocketHandler, requestedToken } from "../../socket.js";
import { userTargets } from "../distance.js";

// Lay on Hands (1.1.4, How and Why 7zzg): Remove Poison also takes Poisoned off the creature.

const IDENTIFIER = "lay-on-hands";
/** The PHB 3.0.0 activity. A 2.2.0 item is found by its name. */
const POISON_ACTIVITY = "K6UeXQwTyDHWvis8";
/** A use card older than this can't ask the GM for anything. */
const CARD_AGE = 10 * 60 * 1000;

/** Is this the Remove Poison activity of a Lay on Hands item? */
export function isRemovePoison(activity) {
  const item = activity?.item;
  if (item?.system?.identifier !== IDENTIFIER || activity.type !== "utility") return false;
  return activity.id === POISON_ACTIVITY || activity._id === POISON_ACTIVITY || /poison/i.test(activity.name ?? "");
}

function warn(key, data = {}) {
  ui.notifications.warn(game.i18n.format(`${I18N}.LayOnHands.${key}`, data));
}

/** Take Poisoned off the actor. An effect with other statuses keeps them. */
export async function curePoison(actor) {
  await dropStatuses(actor, ["poisoned"]);
  return true;
}

/** dnd5e.preUseActivity: two or more targets are refused before the 5 points are spent. */
function checkUse(activity) {
  if (!isRemovePoison(activity) || !setting("layOnHandsPoisonEnabled")) return;
  if (userTargets().length > 1) {
    warn("OneTarget", { feature: activity.item.name });
    return false;
  }
}

/** dnd5e.postUseActivity: the targeted creature, or the paladin with none targeted. */
async function onUseActivity(activity, config, results) {
  if (!isRemovePoison(activity) || !setting("layOnHandsPoisonEnabled")) return;
  const paladin = activity.item.actor;
  if (!paladin?.isOwner) return;
  const [token] = userTargets();
  if (!token?.actor || token.actor === paladin) return curePoison(paladin);
  if (token.actor.isOwner) return curePoison(token.actor);
  const card = results?.message ?? null;
  const done = card ? await askGM("layOnHandsPoison", { messageId: card.id, token: token.uuid }) : false;
  if (!done && game.users.activeGM) warn("Refused", { feature: activity.item.name, target: token.name });
}

/** Cards the GM already cured from. The card's own flag is its author's to clear. */
const claimedCards = new Set();

/** GM side: Poisoned comes off a creature the player doesn't own, after checking the use card. */
registerSocketHandler("layOnHandsPoison", async ({ messageId, token: uuid }, user) => {
  if (!setting("layOnHandsPoisonEnabled")) return false;
  const card = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!card || card.type !== "usage" || card.getFlag(MODULE_ID, "layOnHandsDone") || claimedCards.has(card.id)) return false;
  if (Date.now() - card.timestamp > CARD_AGE) return false;
  const activity = card.getAssociatedActivity?.() ?? null;
  const paladin = card.getAssociatedActor?.() ?? null;
  if (!isRemovePoison(activity) || !paladin || activity.item.actor?.uuid !== paladin.uuid) return false;
  if (!user.isGM && !paladin.testUserPermission(user, "OWNER")) return false;
  const token = await requestedToken(card, uuid);
  if (!token?.actor) return false;
  // Claimed first, so one use cures once
  claimedCards.add(card.id);
  await card.setFlag(MODULE_ID, "layOnHandsDone", token.uuid);
  return curePoison(token.actor);
});

export function initLayOnHands() {
  Hooks.on("dnd5e.preUseActivity", guard("checking Lay on Hands' target", checkUse));
  Hooks.on("dnd5e.postUseActivity", guard("Lay on Hands: Remove Poison", onUseActivity));
}
