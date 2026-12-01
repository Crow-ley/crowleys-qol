import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import { rulesVersion, addUsedEntry, getUsedEntries, updateRollMessage, sourceOf } from "../rolls.js";
import { featureItem, changeSpent } from "../items.js";
import { usedThisTurn, markUsedThisTurn, currentTurnKey } from "../damage-bonus.js";

// Wild Magic Surge and Tides of Chaos (Wild Magic Sorcery 3) and Tasha's Wild Surge (1.4.0, How and Why 8a).

const ID = "wildMagicSurge";
const TURN_FLAG = "wildMagicSurgeTurn";
// The cast card's flag: { level, turn, at } of a Sorcerer spell that spent a slot
const SURGE_FLAG = "surge";
// Outside combat the button lasts this long after the cast
const OPEN_FOR = 60 * 1000;
const SURGE_TABLE = { name: "Wild Magic Surge", own: "wildMagicSurgeTable", uuid: "Compendium.dnd-players-handbook.tables.RollTable.phbWildMagicSurg" };
const ERUPTION_TABLE = { name: "Wild Magic Eruption", own: "wildMagicEruptionTable", uuid: "Compendium.dnd-tashas-cauldron.tcoe-tables.RollTable.tcoeWildMagicEru" };

const text = (key, data = {}) => game.i18n.format(`${I18N}.WildMagic.${key}`, data);

/** The slot level a cast spent, or 0. dnd5e spends one only when the activity needs a slot and the use consumes it. */
export function slotSpent(activity, config) {
  const item = activity?.item;
  if (item?.type !== "spell" || !(item.system.level > 0) || item.getFlag?.("dnd5e", "cachedFor")) return 0;
  if (!activity.requiresSpellSlot || !activity.consumption?.spellSlot) return 0;
  if (config?.consume !== true && !config?.consume?.spellSlot) return 0;
  const key = config.spell?.slot;
  const level = key ? item.actor?.system?.spells?.[key]?.level : null;
  return Number(level ?? item.system.level + (Number(config.scaling) || 0)) || 0;
}

/** The table the GM named in the setting (a world table's name or a uuid), else a world table with the default name, else the book's. */
async function findTable({ name, uuid, own }) {
  const custom = String(setting(own) ?? "").trim();
  if (custom) {
    const byName = game.tables?.getName?.(custom);
    if (byName) return byName;
    const byUuid = custom.includes(".") ? await fromUuid(custom).catch(() => null) : null;
    if (byUuid?.documentName === "RollTable") return byUuid;
    ui.notifications.warn(text("NoOwnTable", { name: custom }));
  }
  const world = game.tables?.getName?.(name);
  if (world) return world;
  try {
    return await fromUuid(uuid);
  } catch {
    return null;
  }
}

/** Draws the table as the actor, in the drawer's chat mode unless `mode` names one. False when no table is found. */
export async function drawTable(actor, which = SURGE_TABLE, flavor = null, mode = null) {
  const table = await findTable(which);
  if (!table) {
    ui.notifications.warn(text("NoTable", { name: which.name }));
    return false;
  }
  const { roll, results } = await table.roll();
  if (!results.length) return false;
  const token = actor.token ?? actor.getActiveTokens?.()[0]?.document ?? null;
  await table.toMessage(results, {
    roll,
    messageData: { speaker: ChatMessage.getSpeaker({ actor, token }), ...(flavor ? { flavor } : {}) },
    messageOptions: mode ? { messageMode: mode } : {}
  });
  return true;
}

/** Rolls the d20 in chat, and the table on a 20. */
async function rollSurge(actor, feature) {
  const roll = await new Roll("1d20").evaluate();
  const token = actor.token ?? actor.getActiveTokens?.()[0]?.document ?? null;
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor, token }), flavor: text("Flavor", { name: escape(feature.name) }) });
  const surged = roll.total === 20;
  if (surged) await drawTable(actor);
  await markUsedThisTurn(actor, TURN_FLAG);
  return { result: roll.total, surged };
}

const surgeEntry = (feature, { result, surged }) => ({
  id: ID, name: feature.name, img: feature.img, text: surged ? `${result}!` : `${result}`, result, surged
});

const rolled = card => getUsedEntries(card).some(entry => entry.id === ID);

/** The roll comes right after the cast: the same turn in combat, else the first minute. */
function stillOpen(card, actor) {
  const surge = card.getFlag(MODULE_ID, SURGE_FLAG);
  if (!(surge?.level > 0)) return false;
  return surge.turn ? surge.turn === currentTurnKey(actor) : Date.now() - (surge.at ?? 0) < OPEN_FOR;
}

/** The button on a cast card that spent a Sorcerer slot. */
export const wildMagicSurge = {
  id: ID,
  rollType: "usage",
  rules: ["modern"],
  enabled: () => setting("wildMagicSurgeEnabled"),

  findSource(actor, { message }) {
    if (message.type !== "usage" || rolled(message) || !stillOpen(message, actor)) return null;
    const feature = featureItem(actor, "wild-magic-surge");
    if (!feature || usedThisTurn(actor, TURN_FLAG)) return null;
    return sourceOf(feature, text("Use", { name: escape(feature.name) }));
  },

  async use({ message, actor }) {
    const feature = featureItem(actor, "wild-magic-surge");
    if (!feature || rolled(message)) return;
    if (!stillOpen(message, actor)) return ui.notifications.warn(text("TooLate", { name: feature.name }));
    if (usedThisTurn(actor, TURN_FLAG)) return ui.notifications.warn(text("ThisTurn", { name: feature.name }));
    await addUsedEntry(message, surgeEntry(feature, await rollSurge(actor, feature)));
  },

  usedTooltip(entry) {
    if (entry.tides) return text("TidesUsed", { name: escape(entry.name) });
    return text(entry.surged ? "Surged" : "Calm", { name: escape(entry.name), result: entry.result });
  }
};

/** dnd5e.postUseActivity on the caster's browser. */
async function onCast(activity, config, results) {
  const actor = activity?.item?.actor;
  if (!actor?.isOwner || rulesVersion() !== "modern" || !setting("wildMagicSurgeEnabled")) return;
  if (activity.item.system.classIdentifier !== "sorcerer") return;
  const level = slotSpent(activity, config);
  const feature = level ? featureItem(actor, "wild-magic-surge") : null;
  if (!feature) return;
  const card = results?.message ?? null;

  // A spent Tides of Chaos: the table is rolled and the use comes back
  const tides = featureItem(actor, "tides-of-chaos");
  if ((tides?.system?.uses?.spent ?? 0) > 0) {
    // The cast is what brings Tides back, so it comes back even when no table is found
    await drawTable(actor, SURGE_TABLE, text("TidesFlavor", { name: escape(tides.name) }));
    await changeSpent(tides, -tides.system.uses.spent);
    if (card) await addUsedEntry(card, { id: ID, name: tides.name, img: tides.img, text: "!", tides: true, surged: true });
    return;
  }

  if (setting("wildMagicSurgeAutomatic")) {
    if (usedThisTurn(actor, TURN_FLAG)) return;
    const outcome = await rollSurge(actor, feature);
    if (card) await addUsedEntry(card, surgeEntry(feature, outcome));
    return;
  }
  if (card) await updateRollMessage(card, { [`flags.${MODULE_ID}.${SURGE_FLAG}`]: { level, turn: currentTurnKey(actor), at: Date.now() } });
}

/* -------------------------------------------- */
/*  Tasha's Wild Surge                          */
/* -------------------------------------------- */

/** When each actor last surged, so a Rage that starts twice in one update rolls once. */
const lastSurge = new Map();

/** Called by rage-upkeep.js on the active GM's browser when a Rage starts. Both rules: the item is 2014 only. */
export async function surgeOnRage(actor) {
  if (!setting("wildSurgeEnabled")) return;
  const feature = featureItem(actor, "wild-surge");
  if (!feature) return;
  const now = Date.now();
  if (now - (lastSurge.get(actor.uuid) ?? 0) < 2000) return;
  lastSurge.set(actor.uuid, now);
  // The GM's browser draws it, so it is public: the table needs to see the effect
  await drawTable(actor, ERUPTION_TABLE, text("RageFlavor", { name: escape(feature.name) }), "public");
}

/** Called from main.js during "init". */
export function initWildMagic() {
  Hooks.on("dnd5e.postUseActivity", guard("Wild Magic Surge", onCast));
}
