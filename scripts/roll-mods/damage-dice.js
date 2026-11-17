import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard } from "../util.js";
import { getRolls, rulesVersion } from "./rolls.js";

// Feats that change damage dice before they are rolled (How and Why 7za):
// Great Weapon Fighting (min3), Thrown Weapon Fighting (+2), Elemental Adept (min2, ignores resistance), Healer (r1).
// advantage.js calls damageDiceReasons() from dnd5e.preRollDamageV2, so each is a chip in the damage dialog.

/** Damage types Elemental Adept can pick. */
export const ADEPT_TYPES = ["acid", "cold", "fire", "lightning", "thunder"];

/** Roll property the preCalculateDamage hook looks for. dnd5e only shows properties it has a label for. */
export const IGNORE_RESISTANCE = `${MODULE_ID}-ignoreResistance`;

/** Feat items being asked about, so one roll doesn't open two dialogs. */
const asking = new Set();

/** The actor's items with this identifier. */
function featsOf(actor, identifier) {
  return [...(actor?.identifiedItems?.get(identifier) ?? [])];
}

/** The damage types the rolls of this config may deal. */
function configTypes(config) {
  const types = new Set();
  for (const roll of config.rolls ?? []) {
    if (roll.options?.type) types.add(roll.options.type);
    for (const type of roll.options?.types ?? []) types.add(type);
  }
  return types;
}

/** Reasons for this damage roll, one per feat that applies. `config.subject` is the activity. */
export function damageDiceReasons(config) {
  const activity = config.subject;
  const item = activity?.item;
  const actor = activity?.actor;
  if (!actor || !item) return [];
  const reasons = [];
  const mode = config.attackMode ?? config.rolls?.[0]?.options?.attackMode;

  if (item.type === "weapon") {
    const props = item.system.properties;
    const action = activity.getActionType?.(mode) ?? "";

    // Great Weapon Fighting: melee, held in two hands
    const gwf = featsOf(actor, "great-weapon-fighting")[0];
    const twoHands = mode === "twoHanded" || (!mode && props?.has("two"));
    if (gwf && setting("greatWeaponFightingEnabled") && rulesVersion() === "modern" && action === "mwak"
      && twoHands && (props?.has("two") || props?.has("ver"))) {
      reasons.push({ key: "greatWeaponFighting", who: "dice", mode: 0, dice: "min3", feature: gwf.name });
    }

    // Thrown Weapon Fighting: a ranged attack with a Thrown weapon
    const twf = featsOf(actor, "thrown-weapon-fighting")[0];
    if (twf && setting("thrownWeaponFightingEnabled") && action === "rwak" && props?.has("thr")) {
      reasons.push({ key: "thrownWeaponFighting", who: "dice", mode: 0, part: "2", bonus: 2, feature: twf.name });
    }
  }

  if (item.type === "spell") {
    const types = configTypes(config);

    // Elemental Adept, once per chosen type (the feat is repeatable)
    if (setting("elementalAdeptEnabled")) {
      for (const feat of featsOf(actor, "elemental-adept")) {
        const type = feat.getFlag(MODULE_ID, "adeptType");
        if (!type) {
          // Not chosen yet: ask, and this roll goes without
          if (feat.isOwner) askAdeptType(feat, { warn: true });
          continue;
        }
        if (types.has(type) && !reasons.some(reason => reason.damageType === type)) {
          reasons.push({ key: "elementalAdept", who: "dice", mode: 0, dice: "min2", damageType: type, resist: true, feature: feat.name });
        }
      }
    }

    // Healer: healing spells only
    const healer = featsOf(actor, "healer")[0];
    if (healer && setting("healerEnabled") && rulesVersion() === "modern" && types.has("healing")) {
      reasons.push({ key: "healer", who: "dice", mode: 0, dice: "r1", damageType: "healing", feature: healer.name });
    }
  }
  return reasons;
}

/** Does this term already carry a modifier of the same kind (min, r)? */
function hasModifier(term, dice) {
  const kind = dice.replace(/\d+$/, "");
  return (term.modifiers ?? []).some(mod => mod.replace(/[<>=]*\d+$/, "") === kind);
}

/** Put the active dice reasons on one built DamageRoll, before it is evaluated. */
export function applyDice(roll, reasons) {
  if (!roll || roll._evaluated) return;
  const Die = foundry.dice.terms.Die;
  let changed = false;
  for (const reason of reasons) {
    if (!reason.dice) continue;
    if (reason.damageType && reason.damageType !== roll.options?.type) continue;
    for (const term of roll.terms) {
      if (!(term instanceof Die) || hasModifier(term, reason.dice)) continue;
      term.modifiers.push(reason.dice);
      changed = true;
    }
    if (reason.resist) {
      const props = new Set(roll.options.properties ?? []);
      props.add(IGNORE_RESISTANCE);
      roll.options.properties = [...props];
    }
  }
  if (changed) roll.resetFormula();
}

/** The dice reasons that were on for these rolls. */
function activeReasons(rolls) {
  const data = rolls.find(roll => roll.options?.[MODULE_ID]?.reasons)?.options[MODULE_ID];
  return (data?.reasons ?? []).filter(reason => reason.dice && !reason.off);
}

/** Extra dice added to a damage card get the same treatment. rollExtraDamage() calls this before evaluating. */
export function inheritDice(message, roll) {
  const props = roll.options.properties;
  if (props?.length) roll.options.properties = props.filter(prop => prop !== IGNORE_RESISTANCE);
  applyDice(roll, activeReasons(getRolls(message)));
}

/**
 * dnd5e.preCalculateDamage: resistance to an Elemental Adept type doesn't count. RSR's apply
 * buttons pass no source message, which is why the roll carries a property.
 */
function onPreCalculate(actor, damages, options) {
  if (!setting("elementalAdeptEnabled")) return;
  const marked = prop => prop?.has?.(IGNORE_RESISTANCE) || (Array.isArray(prop) && prop.includes(IGNORE_RESISTANCE));
  const types = damages.filter(damage => marked(damage.properties)).map(damage => damage.type);
  if (!types.length) return;
  if (options.ignore === true || options.ignore?.resistance === true) return;
  const resistance = new Set(options.ignore?.resistance ?? []);
  for (const type of types) resistance.add(type);
  // A new object, so the tray's own saved choices aren't changed
  options.ignore = { ...(options.ignore ?? {}), resistance };
}

/* -------------------------------------------- */
/*  Elemental Adept's damage type               */
/* -------------------------------------------- */

function typeLabel(type) {
  const label = CONFIG.DND5E.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : type;
}

/** Ask which damage type this copy of Elemental Adept is for, and save it. `warn` says the asking roll goes without. */
export async function askAdeptType(feat, { warn = false } = {}) {
  if (asking.has(feat.uuid)) return null;
  asking.add(feat.uuid);
  try {
    if (warn) ui.notifications.info(game.i18n.format(`${I18N}.DamageDice.AdeptLater`, { feature: feat.name }));
    const { DialogV2 } = foundry.applications.api;
    const type = await DialogV2.wait({
      window: { title: feat.name, icon: "fa-solid fa-fire" },
      content: `<p>${game.i18n.format(`${I18N}.DamageDice.AdeptPick`, { feature: escape(feat.name) })}</p>`,
      rejectClose: false,
      buttons: ADEPT_TYPES.map((key, index) => ({ action: key, label: typeLabel(key), default: index === 0, callback: () => key }))
    });
    if (ADEPT_TYPES.includes(type)) await feat.setFlag(MODULE_ID, "adeptType", type);
    return type ?? null;
  } finally {
    asking.delete(feat.uuid);
  }
}

/** createItem: ask as soon as the feat is added to a creature. */
function onCreateItem(item, options, userId) {
  if (userId !== game.user.id || !setting("elementalAdeptEnabled")) return;
  if (item.identifier !== "elemental-adept" || item.parent?.documentName !== "Actor") return;
  if (item.getFlag(MODULE_ID, "adeptType")) return;
  return askAdeptType(item);
}

/** A damage type dropdown on the feat's Details tab, to change the pick later. */
function onRenderItemSheet(app, html) {
  const item = app.document ?? app.item;
  if (item?.identifier !== "elemental-adept" || !setting("elementalAdeptEnabled")) return;
  const element = html instanceof HTMLElement ? html : app.element;
  const tab = element?.querySelector("section.details.tab, .tab[data-tab='details']");
  if (!tab) return;
  tab.querySelector(".crowleys-qol-adept")?.remove();

  const current = item.getFlag(MODULE_ID, "adeptType") ?? "";
  const set = document.createElement("fieldset");
  set.classList.add("crowleys-qol-adept");
  const legend = document.createElement("legend");
  legend.textContent = game.i18n.localize(`${I18N}.DamageDice.AdeptLegend`);
  const group = document.createElement("div");
  group.classList.add("form-group");
  const label = document.createElement("label");
  label.textContent = game.i18n.localize(`${I18N}.DamageDice.AdeptLabel`);
  const fields = document.createElement("div");
  fields.classList.add("form-fields");
  const select = document.createElement("select");
  select.disabled = !item.isOwner;
  for (const key of ["", ...ADEPT_TYPES]) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = key ? typeLabel(key) : game.i18n.localize(`${I18N}.DamageDice.AdeptNone`);
    option.selected = key === current;
    select.append(option);
  }
  // No name, so the sheet's own form submit skips it
  select.addEventListener("change", event => {
    event.stopPropagation();
    const value = select.value;
    const update = value ? item.setFlag(MODULE_ID, "adeptType", value) : item.unsetFlag(MODULE_ID, "adeptType");
    update.catch(err => console.error(`${MODULE_ID} | saving the Elemental Adept type failed`, err));
  });
  fields.append(select);
  group.append(label, fields);
  set.append(legend, group);
  tab.append(set);
}

/** Called from main.js during "init". */
export function initDamageDice() {
  Hooks.on("dnd5e.postDamageRollConfiguration", guard("damage dice", rolls => {
    const reasons = activeReasons(rolls);
    if (reasons.length) for (const roll of rolls) applyDice(roll, reasons);
  }));
  Hooks.on("dnd5e.preCalculateDamage", guard("Elemental Adept resistance", onPreCalculate));
  Hooks.on("createItem", guard("Elemental Adept type", onCreateItem));
  Hooks.on("renderItemSheet5e", guard("Elemental Adept sheet field", onRenderItemSheet));
}
