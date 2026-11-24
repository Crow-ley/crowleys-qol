import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, pickOption } from "../util.js";
import { getRolls, rulesVersion } from "./rolls.js";

// Dice modifiers before a damage roll (How and Why 7za), shown as chips in the damage dialog.

/** Damage types Elemental Adept can pick. */
const ADEPT_TYPES = ["acid", "cold", "fire", "lightning", "thunder"];

/** Roll property the preCalculateDamage hook looks for. dnd5e only shows properties it has a label for. */
const IGNORE_RESISTANCE = `${MODULE_ID}-ignoreResistance`;

/** Feat items being asked about, so one roll doesn't open two dialogs. */
const asking = new Set();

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

/** The ability modifier dnd5e left off an off-hand attack's damage, or 0 when it is already in or is nothing. */
function offhandModifier(config, actor, activity) {
  const roll = config.rolls?.[0];
  if (!roll || (roll.parts ?? []).some(part => String(part).includes("@mod"))) return 0;
  const mod = roll.data?.mod ?? actor.system.abilities?.[activity.ability ?? ""]?.mod;
  return Number.isFinite(mod) ? mod : 0;
}

/** Hand crossbow and its kind: a crossbow with the Light property. */
function isLightCrossbow(item) {
  const crossbow = /crossbow/i.test(item.system.type?.baseItem ?? "") || item.system.ammunition?.type === "crossbowBolt";
  return crossbow && !!item.system.properties?.has("lgt");
}

/** Has an earlier damage roll of this cast already carried Empowered Evocation? */
function empoweredAlready(message) {
  const cast = game.messages?.get(message?.data?.system?.origin);
  // dnd5e returns the damage messages, each with its own rolls
  const rolls = (cast?.getAssociatedRolls?.("damage") ?? []).flatMap(each => getRolls(each));
  return rolls.some(roll => roll.options?.[MODULE_ID]?.reasons?.some(reason => reason.key === "empoweredEvocation" && !reason.off));
}

/** Reasons for this damage roll, one per feat that applies. `config.subject` is the activity, `message` the card config. */
export function damageDiceReasons(config, message) {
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

  // Two-Weapon Fighting and Crossbow Expert's dual wielding: the modifier dnd5e leaves off an off-hand attack (How and Why 7zze)
  if (item.type === "weapon" && (mode === "offhand" || mode === "thrown-offhand")) {
    const style = featsOf(actor, "two-weapon-fighting")[0];
    const mod = style || featsOf(actor, "crossbow-expert")[0] ? offhandModifier(config, actor, activity) : 0;
    if (mod && style && setting("twoWeaponFightingEnabled")) {
      reasons.push({ key: "twoWeaponFighting", who: "dice", mode: 0, part: "@mod", bonus: mod, feature: style.name });
    } else if (mod && setting("crossbowExpertEnabled") && rulesVersion() === "modern" && isLightCrossbow(item)) {
      const feat = featsOf(actor, "crossbow-expert")[0];
      if (feat) reasons.push({ key: "crossbowExpert", who: "dice", mode: 0, part: "@mod", bonus: mod, feature: feat.name });
    }
  }

  if (item.type === "spell") {
    const types = configTypes(config);

    // Empowered Evocation: the Intelligence modifier on one damage roll of a Wizard Evocation spell
    const evoker = featsOf(actor, "empowered-evocation")[0];
    const intMod = actor.system.abilities?.int?.mod;
    const dealsDamage = !types.size || [...types].some(type => type !== "healing" && type !== "temphp");
    if (evoker && setting("empoweredEvocationEnabled") && rulesVersion() === "modern" && item.system.school === "evo"
      && item.system.classIdentifier === "wizard" && dealsDamage && Number.isFinite(intMod) && intMod !== 0 && !empoweredAlready(message)) {
      reasons.push({ key: "empoweredEvocation", who: "dice", mode: 0, part: "@abilities.int.mod", bonus: intMod, feature: evoker.name });
    }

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
function applyDice(roll, reasons) {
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

/** Elemental Adept ignores resistance. RSR passes no message, so the roll carries a property. */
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
async function askAdeptType(feat, { warn = false } = {}) {
  if (asking.has(feat.uuid)) return null;
  asking.add(feat.uuid);
  try {
    if (warn) ui.notifications.info(game.i18n.format(`${I18N}.DamageDice.AdeptLater`, { feature: feat.name }));
    const type = await pickOption({
      title: feat.name,
      icon: "fa-fire",
      intro: game.i18n.format(`${I18N}.DamageDice.AdeptPick`, { feature: escape(feat.name) }),
      options: ADEPT_TYPES.map(key => ({ value: key, label: typeLabel(key) })),
      confirm: game.i18n.localize(`${I18N}.DamageDice.AdeptConfirm`)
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

export function initDamageDice() {
  Hooks.on("dnd5e.postDamageRollConfiguration", guard("damage dice", rolls => {
    const reasons = activeReasons(rolls);
    if (reasons.length) for (const roll of rolls) applyDice(roll, reasons);
  }));
  Hooks.on("dnd5e.preCalculateDamage", guard("Elemental Adept resistance", onPreCalculate));
  Hooks.on("createItem", guard("Elemental Adept type", onCreateItem));
  Hooks.on("renderItemSheet5e", guard("Elemental Adept sheet field", onRenderItemSheet));
}
