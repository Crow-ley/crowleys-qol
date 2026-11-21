import { MODULE_ID } from "../constants.js";
import { setting, guard, chatLog } from "../util.js";
import { isHostile } from "./reactions.js";
import { describeTargets } from "./distance.js";

// Area targeting (1.0.0): placing an activity's area targets the creatures inside it.

// The cast card that follows this user's targets until their next activity card or turn
let followed = null;
let pending = null;

export function initAreaTargets() {
  // Fires only on the placing client, for dnd5e's placement and ours in self-emanations.js
  Hooks.on("dnd5e.postCreateMeasuredTemplate", guard("area targets", onAreaPlaced));
  Hooks.on("targetToken", guard("area targets", onTargetChange));
  Hooks.on("createChatMessage", guard("area targets", message => {
    if (followed && message.type === "usage" && message.isAuthor && message.id !== followed) followed = null;
  }));
  Hooks.on("combatTurnChange", () => { followed = null; });
  Hooks.on("deleteChatMessage", message => { if (message.id === followed) followed = null; });
}

function onAreaPlaced(activity, regions) {
  if (!setting("areaTargetsEnabled") || !canvas?.tokens) return;
  regions = (regions ?? []).filter(region => region?.parent && region.parent === canvas.scene);
  if (!regions.length) return;
  const tokens = tokensInside(activity, regions);
  if (!tokens) return;
  followed = null;
  canvas.tokens.setTargets(tokens.map(token => token.id));
  const card = usageCard(activity);
  if (!card) return;
  followed = card.id;
  recordOnCard(card, tokens);
}

/** Called before this module targets creatures for another reason, such as a turn prompt. */
export function stopFollowing() {
  followed = null;
  clearTimeout(pending);
  pending = null;
}

/** One card write for a burst of target changes. */
function onTargetChange(user) {
  if (!followed || !user?.isSelf || !setting("areaTargetsEnabled")) return;
  clearTimeout(pending);
  pending = setTimeout(() => {
    const card = followed && game.messages.get(followed);
    if (card?.canUserModify(game.user, "update")) recordOnCard(card, [...game.user.targets]);
  }, 100);
}

/** The tokens to target, or null when the area isn't meant for creatures. */
function tokensInside(activity, regions) {
  const affects = activity?.target?.affects ?? {};
  if (["self", "object", "space"].includes(affects.type)) return null;
  const caster = casterToken(activity, regions[0]);
  const allies = ["ally", "willing"].includes(affects.type);
  const enemies = affects.type === "enemy" || (affects.choice && !allies);
  // A Self area starts at the caster and never includes them
  const skipCaster = activity.range?.units === "self";
  const defeated = CONFIG.specialStatusEffects?.DEFEATED;

  const found = new Map();
  for (const region of regions) {
    for (const token of region.parent.tokens) {
      if (found.has(token.id) || !token.actor || !seen(token)) continue;
      if (defeated && token.actor.statuses?.has(defeated)) continue;
      if (caster && token.id === caster.id && (skipCaster || enemies)) continue;
      if (enemies && !isHostile(token, caster)) continue;
      if (allies && caster && token.disposition !== caster.disposition) continue;
      if (!token.testInsideRegion(region)) continue;
      found.set(token.id, token);
    }
  }
  return [...found.values()];
}

// The drawn flag can lag a canvas refresh, so the hidden rule is checked as well
function seen(token) {
  return !!token.object?.visible && (!token.hidden || game.user.isGM);
}

function casterToken(activity, region) {
  const token = activity.getUsageToken?.();
  const doc = token?.document ?? token;
  if (doc?.parent === region?.parent) return doc;
  const origin = region?.flags?.dnd5e?.origin;
  const fromFlag = origin ? fromUuidSync(origin, { strict: false }) : null;
  if (fromFlag?.parent === region?.parent) return fromFlag;
  // No token on this scene: the prototype's disposition still says who its enemies are
  const disposition = activity.actor?.prototypeToken?.disposition;
  return disposition === undefined ? null : { id: null, disposition };
}

// dnd5e posts the cast card before the area, so the card's saved targets are stale
function recordOnCard(card, tokens) {
  card.update({ "system.targets": describeTargets(tokens) })
    .catch(err => console.error(`${MODULE_ID} | saving area targets failed`, err));
}

/** This user's newest cast card for the activity. */
function usageCard(activity) {
  const messages = chatLog();
  for (let i = messages.length - 1; i >= Math.max(0, messages.length - 20); i--) {
    const message = messages[i];
    if (message.type !== "usage" || !message.isAuthor) continue;
    const uuid = message.system?.activity?.uuid ?? message.getFlag?.("dnd5e", "activity.uuid");
    if (uuid !== activity.uuid) continue;
    return message.canUserModify(game.user, "update") ? message : null;
  }
  return null;
}
