import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, pickOption } from "../util.js";
import { getRolls, rulesVersion } from "./rolls.js";
import { changeSpent } from "./items.js";
import { registerFeatureOption } from "./feature-options.js";
// damage-bonus.js imports this file back, so these two are only called, never read at load
import { usedThisTurn, markUsedThisTurn } from "./damage-bonus.js";

// Dice modifiers before a damage roll (How and Why 7za), shown as tags in the damage dialog.

/** Damage types Elemental Adept can pick. */
const ADEPT_TYPES = ["acid", "cold", "fire", "lightning", "thunder"];

/** Roll property the preCalculateDamage hook looks for. dnd5e only shows properties it has a label for. */
const IGNORE_RESISTANCE = `${MODULE_ID}-ignoreResistance`;

/** Actor flag holding Radiant Soul's turn. */
const SOUL_FLAG = "radiantSoulTurn";

/** Elemental Affinity's types, and the item flag holding the pick (asked through feature-options.js). */
const AFFINITY_TYPES = ["acid", "cold", "fire", "lightning", "poison"];
const AFFINITY_FLAG = "affinityType";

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

/** The ability modifier dnd5e leaves off off-hand damage, or 0 when it's already in or zero. */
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

/** Has an earlier damage roll of this cast already carried this reason (one roll of a cast gets it)? */
function carriedAlready(castId, key) {
  const cast = game.messages?.get(castId);
  // dnd5e returns the damage messages, each with its own rolls
  const rolls = (cast?.getAssociatedRolls?.("damage") ?? []).flatMap(each => getRolls(each));
  return rolls.some(roll => roll.options?.[MODULE_ID]?.reasons?.some(reason => reason.key === key && !reason.off));
}

/** The cast card's id: the origin once set, else the card the Damage button was clicked on (dnd5e reads it there too). */
function castIdOf(config, message) {
  return message?.data?.system?.origin ?? config.event?.target?.closest?.("[data-message-id]")?.dataset?.messageId;
}

/** Rows that ignore resistance to one type for the owner's attacks, spells and features (How and Why 7zzp). */
const RESIST_ROWS = [
  { key: "bitingCold", setting: "bitingColdEnabled", identifier: "frigid-explorer", type: "cold", weapons: true, spells: "ranger", features: true },
  { key: "arcaneNecrosis", setting: "arcaneNecrosisEnabled", identifier: "grave-touched", type: "necrotic", weapons: true, spells: "warlock", features: true },
  { key: "overwhelmingNecrosis", setting: "overwhelmingNecrosisEnabled", identifier: "grave-power", type: "necrotic", spells: "wizard", features: true },
  { key: "searingSpellfire", setting: "searingSpellfireEnabled", identifier: "spellfire-adept", type: "radiant", weapons: true, spells: true, features: true },
  { key: "deathTouch", setting: "deathTouchEnabled", identifier: "touch-of-death", type: "necrotic", spells: "chill-touch" }
];

/** Does this row cover damage from this item? */
function resistCovers(row, item) {
  if (item.type === "weapon") return !!row.weapons;
  if (item.type === "spell") {
    return row.spells === true || row.spells === item.system.classIdentifier || row.spells === item.identifier;
  }
  return !!row.features && item.type === "feat" && ["class", "subclass"].includes(item.system.type?.value);
}

/** Tags for the feats and features that ignore resistance. */
function resistReasons(actor, item, types) {
  const reasons = [];
  for (const row of RESIST_ROWS) {
    const feat = featsOf(actor, row.identifier)[0];
    if (feat && setting(row.setting) && types.has(row.type) && resistCovers(row, item)) {
      reasons.push({ key: row.key, who: "dice", mode: 0, damageType: row.type, resist: true, feature: feat.name });
    }
  }
  return reasons;
}

/** One bonus to one damage roll of a cast, from a feature the player may have used the wrong focus for (tag switches it off). */
function castBonusReasons(actor, item, castId, types, dealsDamage, first) {
  const reasons = [];
  const school = item.system.school;
  const free = key => !carriedAlready(castId, key);

  // Elemental Affinity (2024): Charisma on one roll of the chosen type. PHB 3.0.0's type sub-items add it themselves, so the tag is only for a sheet without one
  const affinity = featsOf(actor, "elemental-affinity")[0];
  const affinityType = affinity?.getFlag(MODULE_ID, AFFINITY_FLAG);
  if (affinity && affinityType && setting("elementalAffinityEnabled") && rulesVersion() === "modern" && (actor.system.abilities?.cha?.mod ?? 0) !== 0
    && first.has(affinityType) && !AFFINITY_TYPES.some(type => featsOf(actor, `elemental-affinity-${type}`).length) && free("elementalAffinity")) {
    const mod = actor.system.abilities.cha.mod;
    reasons.push({ key: "elementalAffinity", who: "dice", mode: 0, part: "@abilities.cha.mod", bonus: mod, damageType: affinityType, feature: affinity.name });
  }

  // Radiant Soul (2024): Charisma modifier on a Radiant or Fire roll of a spell, once per turn. The part goes on the first roll, so that must be one of the two
  const soul = featsOf(actor, "radiant-soul")[0];
  const chaMod = actor.system.abilities?.cha?.mod ?? 0;
  if (soul && setting("radiantSoulEnabled") && rulesVersion() === "modern" && chaMod !== 0 && ["radiant", "fire"].some(type => first.has(type))
    && !usedThisTurn(actor, SOUL_FLAG) && free("radiantSoul")) {
    reasons.push({ key: "radiantSoul", who: "dice", mode: 0, part: "@abilities.cha.mod", bonus: chaMod, feature: soul.name, mark: SOUL_FLAG, markActor: actor.uuid });
  }

  // Alchemical Savant: Int modifier on acid, fire or poison damage or healing, when cast through Alchemist's Supplies
  const savant = featsOf(actor, "alchemical-savant")[0];
  const intMod = Math.max(1, actor.system.abilities?.int?.mod ?? 0);
  const savantTypes = ["acid", "fire", "poison", "healing"].some(type => types.has(type));
  if (savant && setting("alchemicalSavantEnabled") && savantTypes && free("alchemicalSavant")) {
    reasons.push({ key: "alchemicalSavant", who: "dice", mode: 0, part: String(intMod), bonus: intMod, feature: savant.name });
  }

  // Guided Precision: Int modifier on one damage roll of a spell, once per turn (the item's use)
  const guided = featsOf(actor, "guided-precision")[0];
  if (guided && setting("guidedPrecisionEnabled") && dealsDamage && guided.system.uses?.value > 0
    && free("guidedPrecision") && (actor.system.abilities?.int?.mod ?? 0) !== 0) {
    reasons.push({ key: "guidedPrecision", who: "dice", mode: 0, part: "@abilities.int.mod", bonus: actor.system.abilities.int.mod, feature: guided.name, spend: guided.uuid });
  }

  // Arcane Firearm: a d8 on one damage roll of an Artificer spell
  const firearm = featsOf(actor, "arcane-firearm")[0];
  if (firearm && setting("arcaneFirearmEnabled") && dealsDamage && item.system.classIdentifier === "artificer" && free("arcaneFirearm")) {
    reasons.push({ key: "arcaneFirearm", who: "dice", mode: 0, part: "1d8", bonus: "1d8", feature: firearm.name });
  }

  // Arcane Overload (Power Surge): proficiency bonus on one damage roll of an Evocation spell, once per long rest
  const overload = featsOf(actor, "arcane-overload")[0];
  if (overload && setting("arcaneOverloadEnabled") && dealsDamage && school === "evo" && overload.system.uses?.value > 0 && free("arcaneOverload")) {
    reasons.push({ key: "arcaneOverload", who: "dice", mode: 0, part: "@prof", bonus: actor.system.attributes?.prof ?? 0, feature: overload.name, spend: overload.uuid });
  }
  return reasons;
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
      && item.system.classIdentifier === "wizard" && dealsDamage && Number.isFinite(intMod) && intMod !== 0 && !carriedAlready(castIdOf(config, message), "empoweredEvocation")) {
      reasons.push({ key: "empoweredEvocation", who: "dice", mode: 0, part: "@abilities.int.mod", bonus: intMod, feature: evoker.name });
    }

    reasons.push(...castBonusReasons(actor, item, castIdOf(config, message), types, dealsDamage, configTypes({ rolls: config.rolls?.slice(0, 1) })));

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
  reasons.push(...resistReasons(actor, item, configTypes(config)));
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
    if (!reason.dice && !reason.resist) continue;
    if (reason.damageType && reason.damageType !== roll.options?.type) continue;
    for (const term of reason.dice ? roll.terms : []) {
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
  return (data?.reasons ?? []).filter(reason => (reason.dice || reason.resist) && !reason.off);
}

/** A feature's use is spent, or its turn flag set, once its bonus is in a rolled damage roll. */
async function spendUses(rolls) {
  const data = rolls?.find?.(roll => roll.options?.[MODULE_ID]?.reasons)?.options[MODULE_ID];
  for (const reason of data?.reasons ?? []) {
    if (reason.off) continue;
    const item = reason.spend ? fromUuidSync(reason.spend, { strict: false }) : null;
    if (item?.isOwner) await changeSpent(item, 1);
    const actor = reason.mark ? fromUuidSync(reason.markActor ?? "", { strict: false }) : null;
    if (actor?.isOwner) await markUsedThisTurn(actor, reason.mark);
  }
}

/** Extra dice added to a damage card get the same treatment. rollExtraDamage() calls this before evaluating. */
export function inheritDice(message, roll) {
  const props = roll.options.properties;
  if (props?.length) roll.options.properties = props.filter(prop => prop !== IGNORE_RESISTANCE);
  applyDice(roll, activeReasons(getRolls(message)));
}

/** A die a feature adds (Polar Strikes) ignores resistance when a feature row covers its type. */
export function inheritFeatureResist(actor, roll) {
  const type = roll.options?.type;
  const covered = RESIST_ROWS.some(row => row.features && row.type === type && setting(row.setting) && featsOf(actor, row.identifier).length);
  if (!covered) return;
  roll.options.properties = [...new Set([...(roll.options.properties ?? []), IGNORE_RESISTANCE])];
}

/** Elemental Adept ignores resistance. RSR passes no message, so the roll carries a property. */
function onPreCalculate(actor, damages, options) {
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

function damageTypeName(type) {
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
      options: ADEPT_TYPES.map(key => ({ value: key, label: damageTypeName(key) })),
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
    option.textContent = key ? damageTypeName(key) : game.i18n.localize(`${I18N}.DamageDice.AdeptNone`);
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
  Hooks.on("dnd5e.rollDamageV2", guard("damage bonus uses", spendUses));
  Hooks.on("dnd5e.preCalculateDamage", guard("Elemental Adept resistance", onPreCalculate));
  Hooks.on("createItem", guard("Elemental Adept type", onCreateItem));
  Hooks.on("renderItemSheet5e", guard("Elemental Adept sheet field", onRenderItemSheet));
  registerFeatureOption({
    identifier: "elemental-affinity", flag: AFFINITY_FLAG, choices: AFFINITY_TYPES, lang: "DamageDice.AffinityType",
    icon: "fa-dragon", enabled: () => setting("elementalAffinityEnabled"), askAfterRest: false
  });
}
