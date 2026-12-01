import { MODULE_ID, I18N } from "../constants.js";
import { setting, guard, chatLog, escape } from "../util.js";
import { askGM, registerSocketHandler, ownSpeaker } from "../socket.js";
import { turnMembers, movedForward, turnStates } from "./initiative-groups.js";

// Instant areas (1.0.0, How and Why 7zl): Fireball's area goes at the end of the caster's turn, or from its card.

const IMG = "icons/svg/explosion.svg";

export function initInstantAreas() {
  Hooks.on("combatTurnChange", guard("instant areas", onInstantAreaTurn));
  // Fires on the placing client before the region exists, for dnd5e's placement and ours in self-emanations.js
  Hooks.on("dnd5e.createMeasuredTemplate", guard("instant areas", markCard));
  // A removed area takes the button off its card
  const refresh = foundry.utils.debounce(refreshAreaCards, 150);
  Hooks.on("deleteRegion", guard("instant areas", region => {
    if (region.flags?.dnd5e?.activity) refresh();
  }));
}

/** The activity's area is spent once it resolves: no concentration and an instantaneous duration. */
export function isInstant(activity) {
  const duration = activity?.duration;
  if (!duration || duration.concentration || activity.item?.system?.properties?.has?.("concentration")) return false;
  return duration.units === "inst";
}

/** The region's activity when it is instant and belongs to `actorUuid` (or any actor when none is given). */
function instantActivity(region, actorUuid) {
  const data = region.flags?.dnd5e;
  if (!data?.activity) return null;
  const activity = fromUuidSync(data.activity, { strict: false });
  if (!isInstant(activity) || !activity.actor) return null;
  if (actorUuid && activity.actor.uuid !== actorUuid) return null;
  // The usage token (when it still exists) must be that actor's too
  const origin = data.origin ? fromUuidSync(data.origin, { strict: false }) : null;
  if (origin?.actor && origin.actor.uuid !== activity.actor.uuid) return null;
  return activity;
}

async function onInstantAreaTurn(combat, prior, now) {
  if (!game.users.activeGM?.isSelf || !setting("instantAreasEnabled")) return;
  const { previous, current } = turnStates(prior, now);
  if (!combat?.started || !movedForward(previous, current) || previous.round < 1) return;
  const ended = combat.combatants.get(previous.combatantId);
  if (!ended) return;
  const casters = new Set(turnMembers(combat, ended).map(member => member.actor?.uuid).filter(Boolean));
  if (!casters.size) return;
  const scenes = combat.scene ? [combat.scene] : game.scenes;
  for (const scene of scenes) {
    const ids = scene.regions.filter(region => {
      const activity = instantActivity(region);
      return activity && casters.has(activity.actor.uuid);
    }).map(region => region.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  }
}

/* -------------------------------------------- */
/*  Remove button on the cast card              */
/* -------------------------------------------- */

/** Regions have no creation time, so each one remembers the cast card it was placed for. */
function markCard(activity, regionData) {
  if (!isInstant(activity) || !Array.isArray(regionData)) return;
  const card = newestCastCard(activity);
  if (!card) return;
  for (const data of regionData) foundry.utils.setProperty(data, `flags.${MODULE_ID}.card`, card.id);
}

/** This user's newest cast card for the activity. dnd5e posts it before the area is placed. */
function newestCastCard(activity) {
  const messages = chatLog();
  for (let i = messages.length - 1; i >= Math.max(0, messages.length - 20); i--) {
    const message = messages[i];
    if (message.type === "usage" && message.isAuthor && activityUuidOf(message) === activity.uuid) return message;
  }
  return null;
}

function activityUuidOf(message) {
  return message.system?.activity?.uuid ?? message.getFlag?.("dnd5e", "activity.uuid");
}

/** The card's instant areas on one scene, when they are the speaker's. */
function cardRegions(scene, message, actor) {
  if (!scene || !actor) return [];
  const activityUuid = activityUuidOf(message);
  return scene.regions.filter(region => region.flags?.[MODULE_ID]?.card === message.id
    && region.flags.dnd5e?.activity === activityUuid && instantActivity(region, actor.uuid));
}

export const instantArea = {
  id: "instantArea",
  rollType: "usage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("instantAreasButton"),

  findSource(actor, { message }) {
    const regions = cardRegions(canvas?.scene, message, actor);
    if (!regions.length) return null;
    const item = message.getAssociatedItem?.();
    return {
      uuid: regions[0].uuid,
      name: item?.name ?? regions[0].name,
      img: IMG,
      label: game.i18n.format(`${I18N}.InstantAreas.Use`, { name: escape(item?.name ?? regions[0].name) })
    };
  },

  async use({ message }) {
    if (!(await askGM("clearInstantArea", { messageId: message.id }))) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.InstantAreas.Refused`));
    }
  }
};

registerSocketHandler("clearInstantArea", async ({ messageId }, user) => {
  if (!setting("instantAreasButton")) return false;
  const { message, actor } = ownSpeaker(messageId, user) ?? {};
  if (message?.type !== "usage") return false;
  let removed = 0;
  for (const scene of game.scenes) {
    const ids = cardRegions(scene, message, actor).map(region => region.id);
    if (!ids.length) continue;
    await scene.deleteEmbeddedDocuments("Region", ids);
    removed += ids.length;
  }
  return removed > 0;
});

/** Redraw the drawn cards that show our button. */
function refreshAreaCards() {
  for (const button of document.querySelectorAll(`.crowleys-qol-mod-button[data-modifier="${instantArea.id}"]`)) {
    const id = button.closest(".chat-message[data-message-id]")?.dataset.messageId;
    const message = id && game.messages.get(id);
    if (message) ui.chat?.updateMessage(message);
  }
}
