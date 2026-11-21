import { MODULE_ID } from "../constants.js";
import { setting, guard } from "../util.js";
import { concentrationItemUuid } from "./items.js";

// Concentration regions (0.10.2): a spell's placed area goes when its caster's concentration ends.

export function initConcentrationRegions() {
  Hooks.on("deleteActiveEffect", guard("concentration regions", onDeleteEffect));
  // Fires on the placing client before the region exists, for dnd5e's placement and ours in self-emanations.js
  Hooks.on("dnd5e.createMeasuredTemplate", guard("concentration regions", markConcentration));
}

/** Each region remembers the concentration effect it was placed under, so a recast can tell old from new. */
function markConcentration(activity, regionData) {
  if (!Array.isArray(regionData)) return;
  const effect = newestConcentration(activity?.actor, activity?.item?.uuid);
  if (!effect) return;
  for (const data of regionData) foundry.utils.setProperty(data, `flags.${MODULE_ID}.concentration`, effect.id);
}

/** dnd5e begins the cast's concentration before it asks for the area. */
function newestConcentration(actor, itemUuid) {
  if (!actor || !itemUuid) return null;
  let newest = null;
  for (const effect of actor.concentration?.effects ?? []) {
    if (concentrationItemUuid(effect) !== itemUuid) continue;
    if (!newest || (effect._stats?.createdTime ?? 0) >= (newest._stats?.createdTime ?? 0)) newest = effect;
  }
  return newest;
}

function onDeleteEffect(effect) {
  if (!game.users.activeGM?.isSelf || !setting("concentrationRegions")) return;
  const concentrating = CONFIG.specialStatusEffects.CONCENTRATING;
  if (!effect.statuses?.has(concentrating)) return;
  const actor = effect.parent;
  const itemUuid = concentrationItemUuid(effect);
  // The effect's flags are the owner's to edit, so the item must be this actor's
  if (actor?.documentName !== "Actor" || !itemUuid?.startsWith(`${actor.uuid}.Item.`)) return;
  // Recasting the spell begins the new concentration before the old one ends
  const recast = [...(actor.effects ?? [])].some(other => other !== effect && other.active !== false
    && other.statuses?.has(concentrating) && concentrationItemUuid(other) === itemUuid);

  for (const scene of game.scenes) {
    const ids = scene.regions.filter(region => placedFor(region, itemUuid, actor) && endsWith(region, effect, recast)).map(region => region.id);
    if (!ids.length) continue;
    scene.deleteEmbeddedDocuments("Region", ids).catch(err => console.error(`${MODULE_ID} | removing regions failed`, err));
  }
}

/** A marked region goes with its own effect. An unmarked one, placed before these 1.1.0 fixes, only when no recast holds the item. */
function endsWith(region, effect, recast) {
  const marked = region.flags?.[MODULE_ID]?.concentration;
  return marked ? marked === effect.id : !recast;
}

/** A region dnd5e placed for this item, whose usage token (when it still exists) is the caster's. */
function placedFor(region, itemUuid, actor) {
  const data = region.flags?.dnd5e;
  if (data?.item !== itemUuid) return false;
  const origin = data.origin ? fromUuidSync(data.origin, { strict: false }) : null;
  return !origin?.actor || origin.actor.uuid === actor.uuid;
}
