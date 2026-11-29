import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, onPageClick, pickOption } from "../util.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { rulesVersion } from "./rolls.js";
import { featureItem } from "./items.js";

// Alert's Initiative Swap (2024 feat; 1.4.0, How and Why 8a). dnd5e already adds the Proficiency Bonus.

const BUTTON = "crowleys-qol-initiative-swap";
// Combat flag: the holders that swapped. A player can edit their own combatant, so it isn't kept there.
const USED_FLAG = "initiativeSwaps";

const text = (key, data = {}) => game.i18n.format(`${I18N}.InitiativeSwap.${key}`, data);
const on = () => rulesVersion() === "modern" && !!setting("initiativeSwapEnabled");

function combatantsOf(combat) {
  return combat?.combatants?.contents ?? [...(combat?.combatants?.values?.() ?? [])];
}

export function swapped(combat, combatant) {
  const list = combat.getFlag?.(MODULE_ID, USED_FLAG);
  return Array.isArray(list) && list.includes(combatant.id);
}

/** Right after the roll (owner's choice): before combat starts, or in round 1 while its turn is still to come. */
export function early(combat, combatant) {
  if (!combat.started) return true;
  if (combat.round !== 1) return false;
  return (combat.turns ?? []).indexOf(combatant) > (combat.turn ?? 0);
}

/** Could take part in a swap: rolled, on its own (a group shares one value), up and able to act. */
function swappable(combat, combatant) {
  const actor = combatant?.actor;
  return !!actor && Number.isFinite(combatant.initiative) && !combatant.group && !combatant.hidden && !combatant.isDefeated
    && !actor.statuses?.has("incapacitated") && early(combat, combatant);
}

export function canSwapNow(combat, holder) {
  return on() && !!featureItem(holder?.actor, "alert") && !swapped(combat, holder) && swappable(combat, holder);
}

/** Willing allies: same token disposition as the holder. */
export function swapPartners(combat, holder) {
  const disposition = holder.token?.disposition;
  if (disposition === undefined) return [];
  return combatantsOf(combat).filter(other => other !== holder && other.token?.disposition === disposition && swappable(combat, other));
}

async function swap(combat, holder, ally) {
  const [mine, theirs] = [holder.initiative, ally.initiative];
  await combat.updateEmbeddedDocuments("Combatant", [{ _id: holder.id, initiative: theirs }, { _id: ally.id, initiative: mine }]);
  await combat.setFlag(MODULE_ID, USED_FLAG, [...(combat.getFlag(MODULE_ID, USED_FLAG) ?? []), holder.id]);
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor: holder.actor, token: holder.token }),
    content: `<p>${escape(text("Done", { name: holder.name, ally: ally.name, mine, theirs }))}</p>`
  });
}

/* -------------------------------------------- */
/*  The tracker                                 */
/* -------------------------------------------- */

function drawTracker(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const combat = app?.viewed;
  if (!root || !combat || !on()) return;
  for (const row of root.querySelectorAll(".combatant[data-combatant-id]")) {
    const combatant = combat.combatants.get(row.dataset.combatantId);
    const controls = row.querySelector(".combatant-controls");
    if (!combatant?.actor?.isOwner || !controls || controls.querySelector(`.${BUTTON}`)) continue;
    if (!canSwapNow(combat, combatant) || !swapPartners(combat, combatant).length) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `inline-control combatant-control icon fa-solid fa-right-left ${BUTTON}`;
    button.dataset.tooltip = text("Button");
    button.setAttribute("aria-label", text("Button"));
    controls.insertBefore(button, controls.querySelector(".token-effects"));
  }
}

async function onClick(button) {
  const combat = ui.combat?.viewed;
  const holder = combat?.combatants.get(button.closest("[data-combatant-id]")?.dataset.combatantId);
  if (!holder?.actor?.isOwner || !canSwapNow(combat, holder)) return;
  const partners = swapPartners(combat, holder);
  if (!partners.length) return ui.notifications.warn(text("NoAllies"));
  const picked = await pickOption({
    title: text("Title", { name: holder.name }),
    icon: "fa-right-left",
    intro: escape(text("Pick", { initiative: holder.initiative })),
    options: partners.map(ally => ({ value: ally.id, label: ally.name, detail: String(ally.initiative) })),
    confirm: text("Confirm")
  });
  if (!picked) return;
  const done = await askGM("initiativeSwap", { combatId: combat.id, holderId: holder.id, allyId: picked });
  if (!done && game.users.activeGM) ui.notifications.warn(text("Refused"));
}

const busy = new Set();

/** The GM writes both combatants, since a player owns at most one of them. */
registerSocketHandler("initiativeSwap", async ({ combatId, holderId, allyId }, user) => {
  if (!on() || ![combatId, holderId, allyId].every(id => typeof id === "string")) return false;
  const combat = game.combats.get(combatId);
  const holder = combat?.combatants.get(holderId);
  const ally = combat?.combatants.get(allyId);
  if (!holder || !ally || !holder.actor?.testUserPermission(user, "OWNER")) return false;
  if (!canSwapNow(combat, holder) || !swapPartners(combat, holder).includes(ally) || busy.has(combat.id)) return false;
  busy.add(combat.id);
  try {
    await swap(combat, holder, ally);
  } finally {
    busy.delete(combat.id);
  }
});

/** Called from main.js during "init". */
export function initInitiativeSwap() {
  Hooks.on("renderCombatTracker", guard("Initiative Swap tracker", drawTracker));
  onPageClick(`.${BUTTON}`, guard("Initiative Swap click", onClick));
}
