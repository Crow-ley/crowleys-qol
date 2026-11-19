import { MODULE_ID } from "../constants.js";
import { setting, guard } from "../util.js";
import { concentrationItemUuid } from "./items.js";

// Concentration regions (0.10.2): a spell's placed area goes when its caster's concentration ends.

export function initConcentrationRegions() {
  Hooks.on("deleteActiveEffect", guard("concentration regions", onDeleteEffect));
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
  for (const other of actor.effects) {
    if (other !== effect && other.active !== false && other.statuses?.has(concentrating) && concentrationItemUuid(other) === itemUuid) return;
  }

  for (const scene of game.scenes) {
    const ids = scene.regions.filter(region => placedFor(region, itemUuid, actor)).map(region => region.id);
    if (!ids.length) continue;
    scene.deleteEmbeddedDocuments("Region", ids).catch(err => console.error(`${MODULE_ID} | removing regions failed`, err));
  }
}

/** A region dnd5e placed for this item, whose usage token (when it still exists) is the caster's. */
function placedFor(region, itemUuid, actor) {
  const data = region.flags?.dnd5e;
  if (data?.item !== itemUuid) return false;
  const origin = data.origin ? fromUuidSync(data.origin, { strict: false }) : null;
  return !origin?.actor || origin.actor.uuid === actor.uuid;
}
