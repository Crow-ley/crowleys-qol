import { MODULE_ID } from "../constants.js";
import { setting, guard } from "../util.js";

// Self emanations (0.10.1): Spirit Guardians and the like go straight onto the caster's token.

export function initSelfEmanations() {
  Hooks.on("dnd5e.preCreateMeasuredTemplate", guard("self emanation", onPreCreateTemplate));
}

/** Returning false stops dnd5e's placement; anything else leaves it to dnd5e. */
function onPreCreateTemplate(activity, config) {
  if (!setting("selfEmanationsEnabled")) return;
  const data = regionData(activity, config);
  if (!data) return;
  createRegion(activity, data).catch(err => console.error(`${MODULE_ID} | self emanation failed`, err));
  return false;
}

/** The region dnd5e would create after placement, attached to the caster's token, or null to let dnd5e place it. */
function regionData(activity, config) {
  const target = activity?.target?.template;
  if (CONFIG.DND5E.areaTargetTypes?.[target?.type]?.template !== "emanation") return null;
  if (target.stationary || activity.range?.units !== "self") return null;
  const size = config?.shapes?.[0]?.size;
  if (config.shapes.length !== 1 || !size) return null;

  const scene = canvas?.scene;
  const token = activity.getUsageToken?.();
  if (!scene || !token || token.parent !== scene) return null;
  // dnd5e's placement shows the warning when the user can't create the region
  if (!CONFIG.Region.documentClass.canUserCreate(game.user) || (game.paused && !game.user.isGM)) return null;

  const source = token._source;
  const base = { x: source.x, y: source.y, rotation: 0, width: source.width, height: source.height, shape: source.shape, type: "token" };
  return {
    name: `${activity.item.name} [${game.user.name}]`,
    color: config.color ?? game.user.color,
    shapes: [{ x: 0, y: 0, rotation: 0, type: "emanation", base, radius: size * scene.grid.size / scene.grid.distance }],
    // Core keeps an attached region on its token's level and hidden state
    levels: [source.level ?? canvas.level?.id].filter(Boolean),
    hidden: !!token.hidden,
    restriction: { enabled: true, type: "move" },
    attachment: { token: token.id },
    visibility: CONST.REGION_VISIBILITY.ALWAYS,
    highlightMode: "coverage",
    flags: {
      dnd5e: {
        activity: activity.uuid,
        dimensions: { size, width: config.shapes[0].width, height: config.shapes[0].height, units: scene.grid.units },
        item: activity.item.uuid,
        origin: token.uuid,
        spellLevel: activity.getRollData?.()?.item?.level
      },
      [MODULE_ID]: { selfEmanation: true }
    }
  };
}

/** dnd5e's own create and post hooks still fire, for modules that listen to them. */
async function createRegion(activity, data) {
  if (Hooks.call("dnd5e.createMeasuredTemplate", activity, [data]) === false) return;
  const created = await canvas.scene.createEmbeddedDocuments("Region", [data]);
  Hooks.callAll("dnd5e.postCreateMeasuredTemplate", activity, created);
}
