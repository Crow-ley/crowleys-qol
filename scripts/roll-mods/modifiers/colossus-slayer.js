import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption } from "../../util.js";
import { isDamageMessage, addRollToMessage, rolledEntry } from "../rolls.js";
import { rollExtraDamage, weaponOf, knownMiss, damageTargets, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

// Colossus Slayer (2024): 1d8 once per turn against a target below its HP maximum.

const TURN_FLAG = "colossusSlayerTurn";
const PREY_ID = "hunters-prey";
// The Hunter's Prey option, which the PHB item doesn't record
const PREY_FLAG = "huntersPrey";
const PREY_CHOICES = ["colossus", "horde"];

export const colossusSlayer = {
  id: "colossusSlayer",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("colossusSlayerEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !weaponOf(message) || knownMiss(message)) return null;
    const feature = actor.identifiedItems?.get(PREY_ID)?.first();
    if (!feature || usedThisTurn(actor, TURN_FLAG)) return null;
    // Horde Breaker hunters don't get it; no choice yet keeps the button
    if (feature.getFlag(MODULE_ID, PREY_FLAG) === "horde") return null;

    const targets = damageTargets(message);
    if (targets.length && !targets.some(isHurt)) return null;
    return {
      uuid: feature.uuid,
      name: game.i18n.localize(`${I18N}.ColossusSlayer.Name`),
      img: feature.img,
      label: game.i18n.localize(`${I18N}.ColossusSlayer.Use`)
    };
  },

  async use({ message, rollIndex, actor, source: feature }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.ColossusSlayer.AlreadyUsed`));
      return;
    }
    const name = game.i18n.localize(`${I18N}.ColossusSlayer.Name`);
    const roll = await rollExtraDamage(actor, message, rollIndex, "1d8", { flavor: name });
    await addRollToMessage(message, roll, rolledEntry(this.id, { name, img: feature.img }, roll));
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.ColossusSlayer.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};

/* -------------------------------------------- */
/*  The Hunter's Prey option                    */
/* -------------------------------------------- */

const asking = new Set();
const preyLabel = key => game.i18n.localize(`${I18N}.ColossusSlayer.Prey.${key}`);

/** Ask Colossus Slayer or Horde Breaker for this Hunter's Prey and save it. `intro` is the lang key for the question. */
async function askPrey(feature, intro = "Pick") {
  if (asking.has(feature.uuid)) return null;
  asking.add(feature.uuid);
  try {
    const current = feature.getFlag(MODULE_ID, PREY_FLAG);
    const choice = await pickOption({
      title: feature.name,
      icon: "fa-crosshairs",
      intro: game.i18n.format(`${I18N}.ColossusSlayer.Prey.${intro}`, { feature: escape(feature.name) }),
      options: PREY_CHOICES.map(key => ({ value: key, label: preyLabel(key) })),
      initial: PREY_CHOICES.includes(current) ? current : PREY_CHOICES[0],
      confirm: game.i18n.localize(`${I18N}.ColossusSlayer.Prey.Confirm`)
    });
    if (PREY_CHOICES.includes(choice) && choice !== current) await feature.setFlag(MODULE_ID, PREY_FLAG, choice);
    return choice ?? null;
  } finally {
    asking.delete(feature.uuid);
  }
}

/** createItem: ask as soon as Hunter's Prey is added to a creature. */
function onCreateItem(item, options, userId) {
  if (userId !== game.user.id || !setting("colossusSlayerEnabled")) return;
  if (item.identifier !== PREY_ID || item.parent?.documentName !== "Actor" || item.getFlag(MODULE_ID, PREY_FLAG)) return;
  return askPrey(item);
}

/** restCompleted fires on the one browser that ran the rest; short and long rests both let the ranger change the option. */
function onRestCompleted(actor) {
  if (!setting("colossusSlayerEnabled") || !actor?.isOwner) return;
  const feature = actor.identifiedItems?.get(PREY_ID)?.first();
  if (feature) return askPrey(feature, "RestPick");
}

/** A dropdown on Hunter's Prey's Details tab, to change the option by hand. */
function onRenderItemSheet(app, html) {
  const item = app.document ?? app.item;
  if (item?.identifier !== PREY_ID || !setting("colossusSlayerEnabled")) return;
  const element = html instanceof HTMLElement ? html : app.element;
  const tab = element?.querySelector("section.details.tab, .tab[data-tab='details']");
  if (!tab) return;
  tab.querySelector(".crowleys-qol-prey")?.remove();

  const current = item.getFlag(MODULE_ID, PREY_FLAG) ?? "";
  const fieldset = document.createElement("fieldset");
  fieldset.classList.add("crowleys-qol-prey");
  const legend = document.createElement("legend");
  legend.textContent = preyLabel("Legend");
  const group = document.createElement("div");
  group.classList.add("form-group");
  const label = document.createElement("label");
  label.textContent = preyLabel("Label");
  const fields = document.createElement("div");
  fields.classList.add("form-fields");
  const select = document.createElement("select");
  select.disabled = !item.isOwner;
  for (const key of ["", ...PREY_CHOICES]) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = preyLabel(key || "None");
    option.selected = key === current;
    select.append(option);
  }
  // No name, so the sheet's own form submit skips it
  select.addEventListener("change", event => {
    event.stopPropagation();
    const update = select.value ? item.setFlag(MODULE_ID, PREY_FLAG, select.value) : item.unsetFlag(MODULE_ID, PREY_FLAG);
    update.catch(err => console.error(`${MODULE_ID} | saving the Hunter's Prey option failed`, err));
  });
  fields.append(select);
  group.append(label, fields);
  fieldset.append(legend, group);
  tab.append(fieldset);
}

export function initColossusSlayer() {
  Hooks.on("createItem", guard("Hunter's Prey option", onCreateItem));
  Hooks.on("dnd5e.restCompleted", guard("Hunter's Prey option after a rest", onRestCompleted));
  Hooks.on("renderItemSheet5e", guard("Hunter's Prey sheet field", onRenderItemSheet));
}

/** Is this creature missing any of its hit points? */
function isHurt(target) {
  const hp = target.system?.attributes?.hp;
  if (!hp) return false;
  const max = hp.effectiveMax ?? hp.max;
  return Number.isFinite(hp.value) && Number.isFinite(max) && hp.value < max;
}
