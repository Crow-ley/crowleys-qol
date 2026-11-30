import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, chatLog, onPageClick, waitOnCard } from "../util.js";
import {
  isDamageMessage, isSavingThrow, addRollToMessage, addUsedEntry, updateUsedEntry, getUsedEntries, rolledEntry, rulesVersion,
  rollsChanged, getRolls, rollTarget
} from "./rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken, tokenFrom } from "../socket.js";
import { rollExtraDamage, isMeleeWeaponHit, weaponOf, struckToken, markUsedThisTurn, usedThisTurn, currentTurnKey, sizeAbove, damageTypeLabel } from "./damage-bonus.js";
import { featureItem, findLinkedItem, changeSpent, profileEffect, concentrationItem } from "./items.js";
import { describeTargets, speakerToken, userTargets, withinFeet, tokenDocument } from "./distance.js";
import { useQuietly, freeUse, quickRolled, rollFromCard } from "./card-rolls.js";
import { pushToken, pushBack, untilYourNextTurn } from "./modifiers/weapon-masteries.js";
import { saveLink } from "./save-links.js";

// Smite and strike spells cast on a weapon hit (How and Why 7zzh): dice into the hit, the slot spent, then the effect or save.

/** One Bonus Action spell per turn: Divine Smite, the smite spells and the strike spells share it. */
export const TURN_FLAG = "divineSmiteTurn";
/** On a posted save card: the damage message it came from. */
const CARD_FLAG = "smiteFrom";
/** On a GM-rolled save: the damage message and entry it decides. */
const SAVE_FLAG = "smiteSaveFor";
const IDS = ["divineSmite", "strikeSpell"];
const BANISH = "crowleys-qol-banish";

// hit: which weapon hits it follows. follow: what comes after the dice. outcome: what a failed save does.
export const SPELLS = {
  "searing-smite": { family: "smite", hit: "melee", follow: "place" },
  "thunderous-smite": { family: "smite", hit: "melee", follow: "save", outcome: "push", spaces: 2 },
  "wrathful-smite": { family: "smite", hit: "melee", follow: "save", outcome: "effect" },
  "shining-smite": { family: "smite", hit: "melee", follow: "place" },
  "blinding-smite": { family: "smite", hit: "melee", follow: "place" },
  "staggering-smite": { family: "smite", hit: "melee", follow: "save", outcome: "stunned" },
  // Nothing to hold after a success, so the concentration ends as Ensnaring's does
  "banishing-smite": { family: "smite", hit: "melee", follow: "save", outcome: "banish", endsOnSave: true },
  "ensnaring-strike": { family: "strike", hit: "weapon", follow: "save", outcome: "effect", noDice: true, largeAdvantage: true, endsOnSave: true },
  "hail-of-thorns": { family: "strike", hit: "ranged", follow: "area", noDice: true }
};

// Elemental Smite (Heroes of Faerûn), its activities found by type
export const ELEMENTAL = {
  crush: { type: "check", follow: "place" },
  escape: { type: "utility", follow: "self" },
  fury: { type: "damage", follow: "fury", feet: 30 },
  surge: { type: "save", follow: "save", outcome: "push", spaces: 3, feet: 10 }
};

const ENABLED = { smite: "smiteSpellsEnabled", strike: "strikeSpellsEnabled", elemental: "elementalSmiteEnabled" };

export function familyOn(family) {
  return rulesVersion() === "modern" && !!setting(ENABLED[family]);
}

function autoSaves(family) {
  return !!setting(family === "strike" ? "strikeAutoSaves" : "smiteAutoSaves");
}

function definition(entry) {
  if (entry?.option) return ELEMENTAL[entry.option] ? { ...ELEMENTAL[entry.option], family: "elemental" } : null;
  return SPELLS[entry?.spell] ?? null;
}

/** The key placed effects carry, so a new cast replaces the old one. */
function keyOf(entry) {
  return entry.option ? `elemental-smite.${entry.option}` : entry.spell;
}

const firstOf = set => (set?.first?.() ?? [...(set ?? [])][0]) ?? null;
const text = (key, data = {}) => game.i18n.format(`${I18N}.Smite.${key}`, data);

/* -------------------------------------------- */
/*  Spells, slots and dice                      */
/* -------------------------------------------- */

/** The actor's spell, skipping copies an item's Cast activity keeps. */
export function spellItem(actor, identifier) {
  return [...(actor?.identifiedItems?.get(identifier) ?? [])].find(item => item.type === "spell" && !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/** A character's spell must be prepared when its method prepares spells. */
function prepared(actor, spell) {
  if (actor.type !== "character" || !spell.system.canPrepare) return true;
  return spell.system.prepared > 0;
}

export function fitsHit(hit, message) {
  if (hit === "melee") return isMeleeWeaponHit(message);
  const weapon = weaponOf(message);
  if (!weapon || message.getFlag?.(MODULE_ID, "mastery") === "graze") return false;
  // dnd5e keeps Unarmed Strike as a weapon item, but the 2024 rules don't count it as one
  if ((weapon.system?.identifier ?? weapon.identifier) === "unarmed-strike") return false;
  return hit === "weapon" || (weapon.system?.type?.value ?? "").endsWith("R");
}

/** Ways to pay: the spell's own free use, slots of its level or higher, and Pact Magic. Each spends from the count at that moment. */
export function payOptions(actor, spell, freeLabel = null) {
  const left = key => Number(actor.system.spells?.[key]?.value) || 0;
  const base = Math.max(1, spell.system.level || 1);
  const options = [];
  const uses = spell.system.uses;
  if (uses?.max && uses.value > 0) {
    options.push({
      key: "free", level: base,
      label: freeLabel ?? text("Free", { left: uses.value }),
      spend: () => spell.update({ "system.uses.spent": (spell.system.uses?.spent ?? 0) + 1 })
    });
  }
  const spells = actor.system.spells ?? {};
  for (let level = base; level <= 9; level++) {
    const slot = spells[`spell${level}`];
    if (!(slot?.value > 0)) continue;
    options.push({
      key: `spell${level}`, level,
      label: game.i18n.format(`${I18N}.DivineSmite.Slot`, { level, left: slot.value }),
      spend: () => actor.update({ [`system.spells.spell${level}.value`]: Math.max(0, left(`spell${level}`) - 1) })
    });
  }
  const pact = spells.pact;
  if (pact?.value > 0 && pact.level >= base) {
    options.push({
      key: "pact", level: pact.level,
      label: game.i18n.format(`${I18N}.DivineSmite.Pact`, { level: pact.level, left: pact.value }),
      spend: () => actor.update({ "system.spells.pact.value": Math.max(0, left("pact") - 1) })
    });
  }
  return options;
}

/** Divine Smite: 2d8, +1d8 per level above 1, +1d8 against a Fiend or Undead. */
export function divineDice(level, unholy) {
  return 2 + (level - 1) + (unholy ? 1 : 0);
}

/** The damage activity a cast rolls: the one with an activation type. Later-turn ones have none. */
function castDamage(item) {
  const list = item.system.activities?.filter?.(activity => activity.type === "damage") ?? [];
  return list.find(activity => activity.activation?.type) ?? list[0] ?? null;
}

function saveActivityOf(item) {
  return item.system.activities?.find?.(activity => activity.type === "save") ?? null;
}

/** The dice a spell adds at `scaling` levels above its own, read from its damage activity. */
export function spellDice(item, scaling) {
  const part = castDamage(item)?.damage?.parts?.[0];
  if (!part) return null;
  const formula = part.scaledFormula ? part.scaledFormula(scaling) : part.formula;
  return formula ? { formula, type: firstOf(part.types) } : null;
}

/** The activity a GM step works from. */
function stepActivity(item, def) {
  if (def.family === "elemental") return item.system.activities?.find?.(activity => activity.type === def.type) ?? null;
  return def.follow === "place" ? castDamage(item) : saveActivityOf(item);
}

/** The concentration this cast would end, when the caster is at its limit. */
function concentrationToEnd(actor, spell) {
  if (!spell.system.properties?.has?.("concentration")) return null;
  const effects = [...(actor.concentration?.effects ?? [])];
  const limit = actor.system.attributes?.concentration?.limit ?? 0;
  if (!limit || effects.length < limit) return null;
  return effects.find(effect => concentrationItem(actor, effect)?.id === spell.id) ?? effects[0];
}

/** Begin concentrating as dnd5e's cast would, ending the oldest one at the limit. */
async function concentrate(actor, spell, level) {
  if (!spell.system.properties?.has?.("concentration") || !actor.beginConcentrating) return null;
  // dnd5e refuses an activity whose duration has no concentration, like Banishing's save
  const activity = spell.system.activities?.find?.(each => each.duration?.concentration) ?? null;
  if (!activity) return null;
  const ending = concentrationToEnd(actor, spell);
  if (ending) await actor.endConcentration?.(ending);
  const base = Math.max(1, spell.system.level || 1);
  try {
    return (await actor.beginConcentrating(activity, { "flags.dnd5e.scaling": level - base })) ?? null;
  } catch (err) {
    // The slot is already spent, so the effect or save still follows
    console.warn(`${MODULE_ID} | ${spell.name}: concentration could not begin`, err);
    ui.notifications.warn(text("NoConcentration", { name: spell.name }));
    return null;
  }
}

function concentrationOf(caster, item) {
  return [...(caster?.concentration?.effects ?? [])].find(effect => concentrationItem(caster, effect)?.id === item.id) ?? null;
}

/** The spells of one family this actor can cast on this hit. */
export function spellChoices(actor, message, family) {
  if (!familyOn(family)) return [];
  const list = [];
  for (const [identifier, def] of Object.entries(SPELLS)) {
    if (def.family !== family || !fitsHit(def.hit, message)) continue;
    const item = spellItem(actor, identifier);
    if (!item || !prepared(actor, item) || !stepActivity(item, def) || (!def.noDice && !spellDice(item, 0))) continue;
    const options = payOptions(actor, item);
    if (options.length) list.push({ key: identifier, item, def, options, ends: concentrationToEnd(actor, item)?.name ?? null });
  }
  return list;
}

/* -------------------------------------------- */
/*  Elemental Smite                             */
/* -------------------------------------------- */

/** The paladin's Channel Divinity. HoF links "channel-divinity", but the PHB 3.0.0 item is "channel-divinity-paladin". */
function channelDivinity(actor, feature) {
  const item = findLinkedItem(actor, feature, "channel-divinity-paladin") ?? actor.identifiedItems?.get("channel-divinity")?.first();
  return item?.system?.uses ? item : null;
}

/** Elemental Smite's options while a Channel Divinity use is left, as pickOption rows. */
export function elementalOptions(actor) {
  if (!familyOn("elemental")) return [];
  const feature = featureItem(actor, "elemental-smite");
  const channel = feature ? channelDivinity(actor, feature) : null;
  if (!(Number(channel?.system?.uses?.value) >= 1)) return [];
  return Object.entries(ELEMENTAL)
    .map(([key, def]) => ({ key, activity: feature.system.activities?.find?.(activity => activity.type === def.type) }))
    .filter(each => each.activity)
    .map(each => ({ value: each.key, label: each.activity.name }));
}

/** Efreeti's Fury: the one other creature this user targets within 30 feet of the paladin. */
function furyTarget(message, actor, struck, feet) {
  const from = speakerToken(message) ?? actor.getActiveTokens?.(false, true)?.[0];
  const others = userTargets().filter(token => token !== struck && token.uuid !== struck?.uuid && token.actor
    && (!from || withinFeet(from, token, feet)));
  return others.length === 1 ? others[0] : null;
}

async function elementalSmite(id, { message, rollIndex, actor, option, target }) {
  const def = ELEMENTAL[option];
  const feature = featureItem(actor, "elemental-smite");
  const activity = feature?.system.activities?.find?.(each => each.type === def?.type);
  const channel = feature ? channelDivinity(actor, feature) : null;
  if (!activity || !(Number(channel?.system?.uses?.value) >= 1)) {
    ui.notifications.warn(text("NoChannel", { name: feature?.name ?? "" }));
    return;
  }
  const entry = {
    id, name: feature.name, img: feature.img, text: activity.name, spell: "elemental-smite", option, follow: def.follow,
    target: target.name, auto: def.follow === "save" && autoSaves("elemental")
  };
  const common = { message, actor, item: feature, level: null, target };

  if (def.follow === "fury") {
    const part = activity.damage?.parts?.[0];
    const formula = part?.formula || "2d4";
    const type = firstOf(part?.types) ?? "fire";
    const roll = await rollExtraDamage(actor, message, rollIndex, formula, { type, flavor: activity.name });
    const second = furyTarget(message, actor, target, def.feet);
    await addRollToMessage(message, roll, rolledEntry(id, feature, roll, { ...entry, text: `+${roll.total}`, type, second: second?.name ?? null, done: true }));
    await changeSpent(channel, 1);
    if (second) await furyDamage(message, actor, activity, second, formula, type);
    return;
  }
  await addUsedEntry(message, { ...entry, done: def.follow === "self" });
  await changeSpent(channel, 1);
  if (def.follow === "self") {
    // Djinni's Escape: the teleport is moved by hand
    await placeEffects(activity, actor, { caster: actor, item: feature, damage: message, level: null, key: keyOf(entry) }, { until: "turnEnd" });
    return;
  }
  if (def.follow === "place") return placeOnTarget(common);
  // Marid's Surge: the smite's target and the creatures this user targets within 10 feet of the paladin
  const from = speakerToken(message) ?? actor.getActiveTokens?.(false, true)?.[0];
  const others = userTargets().filter(token => token !== target && token.uuid !== target.uuid && token.actor && from && withinFeet(from, token, def.feet));
  await startSave({ ...common, def: { ...def, family: "elemental" }, activity, tokens: [target, ...others] });
}

/** Created directly, like Sweeping Attack: toMessage() would apply the user's chat mode over the hit's whisper and blind. */
async function furyDamage(message, actor, activity, token, formula, type) {
  const roll = await new CONFIG.Dice.DamageRoll(formula, actor.getRollData(), { type, types: [type] }).evaluate();
  await ChatMessage.implementation.create({
    type: "damage",
    rolls: [roll],
    sound: CONFIG.sounds?.dice,
    speaker: message.speaker,
    flavor: escape(activity.name),
    whisper: message.whisper,
    blind: message.blind,
    system: { targets: describeTargets([token]) },
    flags: { [MODULE_ID]: { elementalFrom: message.id } }
  });
}

/* -------------------------------------------- */
/*  The picker                                  */
/* -------------------------------------------- */

/** The dice text beside a slot row. */
function diceLabel(choice, option, unholy) {
  if (choice.divine) return `${divineDice(option.level, unholy)}d8`;
  if (choice.def?.noDice) return text("SaveOnly");
  return spellDice(choice.item, Math.max(0, option.level - Math.max(1, choice.item.system.level || 1)))?.formula ?? "";
}

/** Ask which spell and slot. Every spell's slot rows are in the form, the others hidden. { choice, option, unholy, elemental } or null. */
export async function pickCast({ title, icon, choices, unholy = false, elemental = [] }) {
  const spellRows = choices.map((choice, index) => `<label class="crowleys-qol-strike">
      <input type="radio" name="spell" value="${escape(choice.key)}" ${index === 0 ? "checked" : ""}>
      <span>${escape(choice.item.name)}</span>
    </label>`).join("");
  const slotRows = choices.flatMap((choice, index) => choice.options.map((option, at) => `<label class="crowleys-qol-strike" data-spell="${escape(choice.key)}">
      <input type="radio" name="slot" value="${escape(choice.key)}|${option.key}" data-level="${option.level}" ${index === 0 && at === 0 ? "checked" : ""}>
      <span>${escape(option.label)}</span>
      <span class="crowleys-qol-strike-cost" data-dice>${escape(diceLabel(choice, option, unholy))}</span>
    </label>`)).join("");
  const ends = choices.filter(choice => choice.ends).map(choice => `<p class="hint" data-ends="${escape(choice.key)}">${escape(text("EndsConcentration", { name: choice.ends }))}</p>`).join("");
  const elementalRow = elemental.length && choices.some(choice => choice.divine)
    ? `<label class="crowleys-qol-strike" data-divine><span>${escape(text("ElementalPick"))}</span>
        <select name="elemental"><option value="">${escape(text("ElementalNone"))}</option>${elemental.map(each => `<option value="${escape(each.value)}">${escape(each.label)}</option>`).join("")}</select></label>`
    : "";
  const content = `${choices.length > 1 ? `<p>${escape(text("PickSpell"))}</p><div class="crowleys-qol-strikes">${spellRows}</div>` : `<div style="display:none">${spellRows}</div>`}
    <p>${escape(game.i18n.localize(`${I18N}.DivineSmite.Pick`))}</p>
    <div class="crowleys-qol-strikes">${slotRows}</div>
    ${choices.some(choice => choice.divine) ? `<label class="crowleys-qol-strike" data-divine><input type="checkbox" name="unholy" ${unholy ? "checked" : ""}>
      <span>${escape(game.i18n.localize(`${I18N}.DivineSmite.Unholy`))}</span></label>` : ""}
    ${elementalRow}${ends}`;

  const result = await waitOnCard({
    window: { title, icon },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element;
      const update = () => {
        const spell = root.querySelector('input[name="spell"]:checked')?.value;
        const choice = choices.find(each => each.key === spell) ?? choices[0];
        const box = root.querySelector('input[name="unholy"]');
        for (const row of root.querySelectorAll("[data-spell]")) {
          const mine = row.dataset.spell === choice.key;
          row.style.display = mine ? "" : "none";
          const radio = row.querySelector('input[name="slot"]');
          const option = choice.options.find(each => radio.value === `${choice.key}|${each.key}`);
          if (option) row.querySelector("[data-dice]").textContent = diceLabel(choice, option, !!box?.checked);
        }
        // The first slot of the spell picked, when the ticked one belongs to another spell
        const ticked = root.querySelector('input[name="slot"]:checked');
        if (!ticked || !ticked.value.startsWith(`${choice.key}|`)) {
          const first = root.querySelector(`[data-spell="${CSS.escape(choice.key)}"] input[name="slot"]`);
          if (first) first.checked = true;
        }
        for (const row of root.querySelectorAll("[data-divine]")) row.style.display = choice.divine ? "" : "none";
        for (const row of root.querySelectorAll("[data-ends]")) row.style.display = row.dataset.ends === choice.key ? "" : "none";
      };
      root.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "cast",
        label: game.i18n.localize(`${I18N}.DivineSmite.Confirm`),
        icon,
        default: true,
        callback: (event, button) => ({
          spell: button.form.querySelector('input[name="spell"]:checked')?.value,
          slot: button.form.querySelector('input[name="slot"]:checked')?.value,
          unholy: !!button.form.querySelector('input[name="unholy"]')?.checked,
          elemental: button.form.querySelector('select[name="elemental"]')?.value || null
        })
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.CunningStrike.Cancel`) }
    ]
  });
  const choice = choices.find(each => each.key === result?.spell);
  if (!choice) return null;
  // A slot ticked for another spell falls back to this spell's first
  const option = choice.options.find(each => result.slot === `${choice.key}|${each.key}`) ?? choice.options[0];
  const picked = elemental.find(each => each.value === result.elemental)?.value ?? null;
  return { choice, option, unholy: choice.divine ? result.unholy : false, elemental: choice.divine ? picked : null };
}

/* -------------------------------------------- */
/*  Casting on the hit                          */
/* -------------------------------------------- */

/** The newest entry for this spell on the message. */
function latestEntry(message, id, spell) {
  return getUsedEntries(message).findLastIndex(entry => entry.id === id && entry.spell === spell);
}

/** Roll the dice into the hit, spend, concentrate, then place the effect or start the save. */
export async function castOnHit(id, { message, rollIndex, actor, item, option, unholy = false, elemental = null }) {
  const identifier = item.system.identifier;
  const def = SPELLS[identifier] ?? null;
  const target = struckToken(message);
  if ((def || elemental) && !target) {
    ui.notifications.warn(text("NeedTarget", { name: item.name }));
    return;
  }
  const level = option.level;
  const scaling = Math.max(0, level - Math.max(1, item.system.level || 1));
  const entry = {
    spell: identifier, slot: option.label, level, follow: def?.follow ?? null, target: target?.name ?? "",
    auto: def && def.follow !== "place" ? autoSaves(def.family) : false
  };

  if (def?.noDice) {
    await addUsedEntry(message, { id, name: item.name, img: item.img, text: text("Cast"), ...entry });
  } else {
    const dice = def ? spellDice(item, scaling) : { formula: `${divineDice(level, unholy)}d8`, type: "radiant" };
    if (!dice) {
      ui.notifications.warn(text("NoDamage", { name: item.name }));
      return;
    }
    const roll = await rollExtraDamage(actor, message, rollIndex, dice.formula, { type: dice.type, flavor: item.name });
    await addRollToMessage(message, roll, rolledEntry(id, item, roll, { ...entry, type: dice.type, unholy: !def && unholy }));
  }
  // Spent after the roll is saved, so a failure never costs a slot
  await option.spend();
  await markUsedThisTurn(actor, TURN_FLAG);
  const concentration = await concentrate(actor, item, level);

  const common = { message, actor, item, level, target, concentration, index: latestEntry(message, id, identifier) };
  if (def?.follow === "place") await placeOnTarget(common);
  else if (def?.follow === "save") await startSave({ ...common, def, activity: saveActivityOf(item), tokens: [target] });
  else if (def?.follow === "area") await hailOfThorns({ ...common, def, activity: saveActivityOf(item) });
  if (elemental && !def) await elementalSmite(id, { message, rollIndex, actor, option: elemental, target });
}

async function placeOnTarget({ message, item, target }) {
  if (await askGM("smiteEffect", { messageId: message.id, target: target.uuid })) return;
  ui.notifications.warn(text("NotApplied", { name: item.name }));
}

/** The GM rolls with the setting on, otherwise the save card is posted. */
async function startSave({ message, def, activity, tokens, level, concentration, index }) {
  if (!activity) return;
  const uuids = tokens.map(token => token.uuid);
  if (autoSaves(def.family) && await askGM("smiteSave", { messageId: message.id, targets: uuids })) return;
  // Its damage isn't due on the hit (Ensnaring Strike's comes at the start of a turn), so RSR mustn't roll it
  await postSaveCard(message, activity, level, tokens, concentration, index ?? openEntry(message, "save"), { auto: false }, { noRolls: true });
}

/** Hail of Thorns: the target and each creature within 5 feet of it. */
async function hailOfThorns({ message, def, activity, target, level, index }) {
  if (!activity) return;
  const tokens = [target, ...creaturesNear(target, 5)];
  const card = await postSaveCard(message, activity, level, tokens, null, index, {});
  if (!card || !autoSaves(def.family)) return;
  if (await askGM("smiteAreaSaves", { messageId: message.id, card: card.id }) && !quickRolled(card)) {
    await rollFromCard(card, { targets: describeTargets(tokens) });
  }
}

function creaturesNear(target, feet) {
  return [...(target.parent?.tokens ?? [])].filter(other => other !== target && other.actor && (game.user.isGM || !other.hidden)
    && !other.actor.statuses?.has?.("dead") && withinFeet(target, other, feet));
}

/** The save card at the cast level, spending nothing. Its id goes on the entry, so the card's saves find it. */
async function postSaveCard(message, activity, level, tokens, concentration, index, changes, { noRolls = false } = {}) {
  const item = activity.item;
  const usage = freeUse();
  // dnd5e scales the card from the slot level; nothing is spent with consume off
  if (item.type === "spell" && level > (item.system.level || 0)) usage.spell = { slot: `spell${level}` };
  const system = { targets: describeTargets(tokens) };
  if (concentration) system.concentration = concentration.id;
  const results = await useQuietly(activity, usage, { data: { system, flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } } } }, { noRolls });
  const card = results?.message ?? null;
  if (card && index !== -1) await updateUsedEntry(message, index, { card: card.id, ...changes });
  return card;
}

/* -------------------------------------------- */
/*  Effects, on the GM's browser                */
/* -------------------------------------------- */

/** A plain effect when the item has none: Staggering Smite's Stunned. */
function builtEffect(status, item) {
  return { name: game.i18n.localize(`${I18N}.Smite.Effect.${status}`), img: item?.img ?? null, statuses: [status], system: { changes: [] } };
}

/** Copy the activity's effects onto the target like dnd5e's tray, tied to concentration and the cast level. Returns how many. */
async function placeEffects(activity, target, { caster, item, damage, level, key }, { fallback = null, until = null } = {}) {
  const sources = [];
  for (const profile of activity.applicableEffects ?? activity.effects ?? []) {
    const effect = await profileEffect(profile, item);
    if (effect) sources.push(effect);
  }
  if (!sources.length && fallback) sources.push(null);
  const concentration = concentrationOf(caster, item);
  const spell = item.type === "spell" && Number.isFinite(level);
  const base = Math.max(1, item.system?.level || 1);
  let placed = 0;
  for (const source of sources) {
    const data = source?.toObject() ?? builtEffect(fallback, item);
    delete data._id;
    const sourceKey = source?.inCompendium ? "compendiumSource" : "duplicateSource";
    foundry.utils.mergeObject(data, {
      disabled: false,
      transfer: false,
      origin: activity.uuid,
      showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
      system: { origin: { item: item.uuid, activity: activity.uuid, message: damage?.uuid ?? null } },
      flags: {
        [MODULE_ID]: { smite: key, by: caster.uuid, [CARD_FLAG]: damage?.id ?? null },
        // Turn prompts read the cast level, and dnd5e ends the effect with the concentration
        dnd5e: { ...(spell ? { scaling: level - base, spellLevel: level } : {}), ...(concentration ? { dependentOn: concentration.uuid } : {}) }
      }
    });
    if (source) foundry.utils.setProperty(data, `_stats.${sourceKey}`, source.uuid);
    if (until) Object.assign(data, untilYourNextTurn(caster, until));
    // As dnd5e's tray does: an effect with no duration of its own lasts as long as the activity (Blinding Smite's minute)
    else if (source) foundry.utils.mergeObject(data, activity.getAppliedEffectChanges?.(source, { target }) ?? {});
    if (data.system?.changes?.length && ActiveEffect.implementation.forApplication) {
      data.system.changes = await ActiveEffect.implementation.forApplication(data.system.changes, activity, target);
    }
    // A new cast starts the old one over, and the tray's copy counts too
    const old = target.effects.filter(effect => (effect.getFlag?.(MODULE_ID, "smite") === key && effect.getFlag(MODULE_ID, "by") === caster.uuid)
      || (source && effect._stats?.[sourceKey] === source.uuid)).map(effect => effect.id);
    if (old.length) await target.deleteEmbeddedDocuments("ActiveEffect", old);
    await ActiveEffect.implementation.create(data, { parent: target });
    placed++;
  }
  return placed;
}

async function removeEffects(holder, damageId, key) {
  const ids = (holder?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, CARD_FLAG) === damageId
    && effect.getFlag(MODULE_ID, "smite") === key).map(effect => effect.id);
  if (ids.length) await holder.deleteEmbeddedDocuments("ActiveEffect", ids);
  return ids.length;
}

/** A failed save. Returns the outcome's fields. */
async function applyOutcome({ message, actor, entry, def, item, activity }, token) {
  const target = token.actor;
  const common = { caster: actor, item, damage: message, level: entry.level, key: keyOf(entry) };
  switch (def.outcome) {
    case "push": {
      const from = speakerToken(message) ?? actor.getActiveTokens?.(false, true)?.[0];
      const pushed = from && from.parent === token.parent ? await pushToken(from, token, def.spaces) : null;
      await placeEffects(activity, target, common, { fallback: "prone" });
      return pushed?.spaces ? { result: "pushedProne", pushed: { token: token.uuid, from: pushed.from, spaces: pushed.spaces } } : { result: "prone" };
    }
    case "stunned":
      await placeEffects(activity, target, common, { fallback: "stunned", until: "turnEnd" });
      return { result: "stunned" };
    case "banish": {
      // Only if the hit leaves it at 50 HP or fewer. Above that, onDamageApplied() checks once the damage lands
      const hp = target.system?.attributes?.hp?.value;
      const waiting = Number.isFinite(hp) && hp > 50;
      if (!waiting) await placeEffects(activity, target, common);
      await banishNote(message, entry, token, waiting ? "Waiting" : "Banished");
      return { result: waiting ? "waiting" : "banished" };
    }
    default:
      await placeEffects(activity, target, common);
      return { result: "effect" };
  }
}

/* -------------------------------------------- */
/*  GM requests                                 */
/* -------------------------------------------- */

/** The entry's cast level, kept between the spell's own level and 9, since the entry is the player's to edit. */
function castLevel(entry, item) {
  if (item?.type !== "spell") return null;
  const base = Math.max(1, item.system.level || 1);
  const level = Math.floor(Number(entry?.level));
  return Number.isFinite(level) ? Math.clamp(level, base, 9) : base;
}

/** Ensnaring Strike ends on a success: so does the concentration the cast began. */
async function endOnSuccess(def, caster, item) {
  return def.endsOnSave ? endConcentrationOn(caster, item) : false;
}

/** End the caster's concentration on this item. False when there was none. */
async function endConcentrationOn(caster, item) {
  const concentration = concentrationOf(caster, item);
  if (!concentration) return false;
  if (caster.endConcentration) await caster.endConcentration(concentration);
  else await concentration.delete?.();
  return true;
}

function openEntry(message, follow) {
  return getUsedEntries(message).findLastIndex(entry => IDS.includes(entry.id) && entry.follow === follow && !entry.done);
}

function itemFor(actor, entry, def) {
  return def.family === "elemental" ? featureItem(actor, "elemental-smite") : spellItem(actor, entry.spell);
}

/** What every request starts with: the caster owns the damage roll, its setting is on, and an entry waits for this step. */
function openRequest(messageId, user, follow) {
  const found = ownSpeaker(messageId, user);
  if (!found || !isDamageMessage(found.message)) return null;
  const index = openEntry(found.message, follow);
  if (index === -1) return null;
  const entry = getUsedEntries(found.message)[index];
  const def = definition(entry);
  if (entry.rolling || !def || !familyOn(def.family)) return null;
  // In combat the cast marks the turn after paying, so an entry typed onto the message alone gets nothing
  if (currentTurnKey(found.actor) && !usedThisTurn(found.actor, TURN_FLAG)) return null;
  const item = itemFor(found.actor, entry, def);
  const activity = item ? stepActivity(item, def) : null;
  return activity ? { ...found, index, entry: { ...entry, level: castLevel(entry, item) }, def, item, activity } : null;
}

/** Searing, Shining and Blinding Smite and Dao's Crush: the effect goes on the creature hit, no save. */
registerSocketHandler("smiteEffect", async ({ messageId, target }, user) => {
  const request = openRequest(messageId, user, "place");
  if (!request) return false;
  const { message, actor, index, entry, item, activity } = request;
  const token = await requestedToken(message, target);
  if (!token) return false;
  // Marked first, so a second request finds nothing to do
  await updateUsedEntry(message, index, { rolling: true });
  const placed = await placeEffects(activity, token.actor, { caster: actor, item, damage: message, level: entry.level, key: keyOf(entry) });
  await updateUsedEntry(message, index, {
    rolling: false, done: true, outcomes: [{ holder: token.actor.uuid, name: token.name, result: placed ? "placed" : "noEffect" }]
  });
});

/** The saved target, or for Marid's Surge also creatures within 10 feet of the paladin. Null when any is refused. */
async function allowedTokens(message, actor, def, uuids) {
  const wanted = [...new Set(uuids.filter(uuid => typeof uuid === "string"))];
  if (!wanted.length || (!def.feet && wanted.length !== 1)) return null;
  const from = speakerToken(message) ?? actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const tokens = [];
  for (const uuid of wanted) {
    const saved = await requestedToken(message, uuid);
    if (saved) {
      tokens.push(saved);
      continue;
    }
    const token = def.feet ? await tokenFrom(uuid) : null;
    if (!token || !from || token.parent !== from.parent || !withinFeet(from, token, def.feet)) return null;
    tokens.push(token);
  }
  return tokens;
}

/** The setting is on: the GM rolls each creature's save and applies a failure. */
registerSocketHandler("smiteSave", async ({ messageId, targets }, user) => {
  const request = openRequest(messageId, user, "save");
  if (!request || !autoSaves(request.def.family) || !Array.isArray(targets)) return false;
  const { message, actor, index, def, activity } = request;
  const tokens = await allowedTokens(message, actor, def, targets);
  const ability = firstOf(activity.save?.ability);
  const dc = activity.save?.dc?.value;
  if (!tokens || !ability || !Number.isFinite(dc)) return false;
  await updateUsedEntry(message, index, { rolling: true });

  const outcomes = [];
  for (const token of tokens) {
    // strikeSaveReasons() reads the link for Ensnaring Strike's Advantage
    const roll = (await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, saveLink(SAVE_FLAG, message, index)))?.[0];
    if (!roll) continue;
    const outcome = roll.total >= dc
      ? { result: (await endOnSuccess(def, actor, request.item)) ? "savedEnded" : "saved" }
      : await applyOutcome(request, token);
    outcomes.push({ holder: token.actor.uuid, name: token.name, ...outcome });
  }
  await updateUsedEntry(message, index, { rolling: false, done: true, outcomes, dc });
  // A reroll may have landed while the outcomes were applied
  const saves = chatLog().filter(each => each.getFlag?.(MODULE_ID, SAVE_FLAG)?.damage === message.id && each.getFlag(MODULE_ID, SAVE_FLAG).index === index);
  for (const save of saves) await retract(save);
});

/** Hail of Thorns with the setting on: the GM rolls each save from the card, so the damage tray halves on a success. */
registerSocketHandler("smiteAreaSaves", async ({ messageId, card: cardId }, user) => {
  const request = openRequest(messageId, user, "area");
  if (!request || !autoSaves(request.def.family)) return false;
  const { message, actor, index, entry, item } = request;
  const card = typeof cardId === "string" ? game.messages.get(cardId) : null;
  if (!card || card.id !== entry.card || card.type !== "usage" || card.getFlag(MODULE_ID, CARD_FLAG) !== message.id) return false;
  const activity = card.getAssociatedActivity?.({ scaled: true }) ?? card.getAssociatedActivity?.();
  if (activity?.type !== "save" || activity.item?.id !== item.id || activity.actor?.uuid !== actor.uuid) return false;
  const ability = firstOf(activity.save?.ability);
  const dc = activity.save?.dc?.value;
  if (!ability || !Number.isFinite(dc)) return false;
  // The card is the player's to edit: only the creature hit and creatures within 5 feet of it
  const listed = (await Promise.all((card.system?.targets ?? []).map(each => tokenFrom(each.token)))).filter(Boolean);
  const center = tokenDocument(message.system?.targets?.[0]?.token) ?? listed[0];
  const tokens = listed.filter(token => token === center || (token.parent === center?.parent && withinFeet(center, token, 5)));
  if (!tokens.length || tokens.length !== listed.length) return false;
  await updateUsedEntry(message, index, { rolling: true });
  for (const token of tokens) {
    await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, {
      data: { speaker: ChatMessage.getSpeaker({ actor: token.actor, token }), system: { ...(activity.messageSources ?? {}), origin: card.id } }
    });
  }
  await updateUsedEntry(message, index, { rolling: false, done: true });
});

/* -------------------------------------------- */
/*  Saves rolled from a posted card             */
/* -------------------------------------------- */

/** The active GM applies a failure, once per creature. */
async function onSaveMessage(message) {
  if (!game.users.activeGM?.isSelf || !isSavingThrow(message)) return;
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
  const damage = damageId ? game.messages.get(damageId) : null;
  if (!damage) return;
  const activity = card.getAssociatedActivity?.();
  const caster = ChatMessage.getSpeakerActor(damage.speaker);
  if (activity?.type !== "save" || !caster || activity.actor?.uuid !== caster.uuid) return;
  const index = getUsedEntries(damage).findIndex(entry => IDS.includes(entry.id) && entry.card === card.id);
  if (index === -1) return;
  const entry = getUsedEntries(damage)[index];
  const def = definition(entry);
  if (!def?.outcome || !familyOn(def.family)) return;
  const item = itemFor(caster, entry, def);
  if (!item || activity.item?.id !== item.id) return;

  const saver = ChatMessage.getSpeakerActor(message.speaker);
  if (!saver) return;
  const done = card.getFlag(MODULE_ID, "smiteDone") ?? [];
  if (done.includes(saver.uuid)) return;
  const targets = card.system?.targets ?? [];
  const named = targets.find(each => each.actor === saver.uuid || fromUuidSync(each.token ?? "", { strict: false })?.actor === saver);
  if (targets.length && !named) return;
  const token = (named ? await tokenFrom(named.token) : null) ?? saver.token ?? saver.getActiveTokens?.(false, true)?.[0];
  const roll = message.rolls?.[0];
  const dc = roll?.options?.target ?? activity.save?.dc?.value;
  if (!roll || !token || !Number.isFinite(dc)) return;

  await card.setFlag(MODULE_ID, "smiteDone", [...done, saver.uuid]);
  const request = { message: damage, actor: caster, entry: { ...entry, level: castLevel(entry, item) }, def, item, activity };
  const outcome = roll.total >= dc
    ? { result: (await endOnSuccess(def, caster, item)) ? "savedEnded" : "saved" }
    : await applyOutcome(request, token);
  const fresh = getUsedEntries(damage)[index];
  await updateUsedEntry(damage, index, { outcomes: [...(fresh.outcomes ?? []), { holder: saver.uuid, name: token.name, ...outcome }], dc });
  // A reroll may have landed while the outcome was applied
  await retract(game.messages.get(message.id) ?? message);
}

/* -------------------------------------------- */
/*  A failed save that later succeeds           */
/* -------------------------------------------- */

const FAILED = ["prone", "pushedProne", "effect", "stunned", "banished", "waiting"];
const retracting = new Set();

/** The damage message and entry this save decided: a GM-rolled save by its link, a card save by its card. */
function decided(save) {
  const link = save.author?.isGM ? save.getFlag?.(MODULE_ID, SAVE_FLAG) : null;
  let damage = null;
  let index = -1;
  if (link) {
    damage = game.messages.get(link.damage);
    index = link.index;
  } else {
    const card = save.getOriginatingMessage?.();
    const damageId = card && card !== save ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
    damage = damageId ? game.messages.get(damageId) : null;
    index = damage ? getUsedEntries(damage).findIndex(entry => IDS.includes(entry.id) && entry.card === card.id) : -1;
  }
  const entry = damage ? getUsedEntries(damage)[index] : null;
  return entry && IDS.includes(entry.id) ? { damage, index, entry } : null;
}

/** Countercharm, Indomitable and the like turned the failure into a success: take the outcome back, once. */
async function retract(save) {
  if (!game.users.activeGM?.isSelf || !save || retracting.has(save.id) || !isSavingThrow(save)) return;
  const found = decided(save);
  const saver = ChatMessage.getSpeakerActor(save.speaker);
  if (!found || !saver) return;
  const { damage, index, entry } = found;
  const at = (entry.outcomes ?? []).findIndex(outcome => outcome.holder === saver.uuid);
  const outcome = entry.outcomes?.[at];
  if (!outcome || !FAILED.includes(outcome.result)) return;
  const roll = getRolls(save)[0];
  const dc = rollTarget(roll) ?? entry.dc;
  if (!roll || !Number.isFinite(dc) || roll.total < dc) return;

  retracting.add(save.id);
  try {
    // pushBack() checks the token still stands where the push left it
    const movedBack = outcome.pushed?.spaces ? await pushBack(outcome.pushed.token, outcome.pushed.from) : true;
    await removeEffects(saver, damage.id, keyOf(entry));
    // Ensnaring Strike ends on a success, so the concentration the cast began goes too
    const def = definition(entry);
    const caster = def?.endsOnSave ? ChatMessage.getSpeakerActor(damage.speaker) : null;
    const item = caster ? itemFor(caster, entry, def) : null;
    const ended = item ? await endOnSuccess(def, caster, item) : false;
    const outcomes = [...entry.outcomes];
    outcomes[at] = { ...outcome, result: ended ? "rerolledEnded" : movedBack ? "rerolled" : "rerolledMoved", failedWith: outcome.result };
    await updateUsedEntry(damage, index, { outcomes });
  } finally {
    retracting.delete(save.id);
  }
}

function onSaveUpdate(message, changes) {
  if (isSavingThrow(message) && rollsChanged(changes)) return retract(message);
}

/* -------------------------------------------- */
/*  Banishing Smite's GM note                   */
/* -------------------------------------------- */

function banishHtml(note, applied) {
  const label = game.i18n.localize(`${I18N}.Smite.Banish.${applied ? "Undo" : "Apply"}`);
  const icon = applied ? "fa-rotate-left" : "fa-door-open";
  return `<p>${escape(note)}</p><button type="button" class="${BANISH}"><i class="fa-solid ${icon}"></i> ${escape(label)}</button>`;
}

/** Whisper the GMs what happened, with a button that banishes or brings back. */
async function banishNote(damage, entry, token, state) {
  const hp = token.actor.system?.attributes?.hp?.value ?? "?";
  const applied = state === "Banished";
  const note = text(`Banish.${state}`, { target: token.name, spell: entry.name, hp });
  await ChatMessage.implementation.create({
    speaker: damage.speaker,
    whisper: game.users.filter(user => user.isGM).map(user => user.id),
    content: banishHtml(note, applied),
    flags: { [MODULE_ID]: { banishNote: { damage: damage.id, holder: token.actor.uuid, target: token.name, applied } } }
  });
}

/** The newest GM note for this hit and creature. */
function noteFor(damage, holder) {
  return chatLog().findLast(note => note.author?.isGM && note.getFlag?.(MODULE_ID, "banishNote")?.damage === damage.id
    && note.getFlag(MODULE_ID, "banishNote").holder === holder.uuid) ?? null;
}

const checking = new Set();

/** A Banishing Smite entry whose creature failed the save above 50 Hit Points and waits for the hit's damage. */
function waitsFor(actor) {
  return entry => IDS.includes(entry.id) && entry.spell === "banishing-smite"
    && (entry.outcomes ?? []).some(outcome => outcome.holder === actor.uuid && outcome.result === "waiting");
}

/** Actors this browser is applying damage to with a named message: that hook decides, not the hit point drop. */
const trayApplying = new Set();

function onPreApplyDamage(actor, amount, updates, options) {
  if (!actor || !options?.originatingMessage) return;
  trayApplying.add(actor.uuid);
  // A hook that cancels the update never reaches dnd5e.applyDamage
  setTimeout(() => trayApplying.delete(actor.uuid), 5000);
}

/** dnd5e.applyDamage on the active GM's browser, with the damage message dnd5e's tray passes. */
function onDamageApplied(actor, amount, options) {
  if (actor) trayApplying.delete(actor.uuid);
  if (!game.users.activeGM?.isSelf || !actor) return;
  const origin = options?.originatingMessage;
  const damage = typeof origin === "string" ? game.messages.get(origin) : origin;
  if (damage?.id) return checkBanish(actor, damage);
}

/** How many recent chat messages a hit point drop is matched against. */
const RECENT = 30;

/** updateActor on the active GM's browser, for RSR's apply buttons and other browsers: the first drop after the failed save counts. */
function onActorUpdate(actor, changed, options) {
  if (!game.users.activeGM?.isSelf || !foundry.utils.hasProperty(changed, "system.attributes.hp")) return;
  if (trayApplying.has(actor.uuid)) return;
  const before = options?.dnd5e?.hp;
  const hp = actor.system?.attributes?.hp;
  if (!before || !hp || !((hp.value ?? 0) < (before.value ?? 0) || (hp.temp ?? 0) < (before.temp ?? 0))) return;
  const damage = chatLog().slice(-RECENT).findLast(message => getUsedEntries(message).some(waitsFor(actor)));
  if (damage) return checkBanish(actor, damage);
}

/** A creature that failed the save above 50 Hit Points is checked again once the hit's damage lands. */
async function checkBanish(actor, damage) {
  const index = getUsedEntries(damage).findLastIndex(waitsFor(actor));
  const lock = `${damage.id}.${actor.uuid}`;
  if (index === -1 || checking.has(lock)) return;
  const entry = getUsedEntries(damage)[index];
  const def = definition(entry);
  const caster = def && familyOn(def.family) ? ChatMessage.getSpeakerActor(damage.speaker) : null;
  const item = caster ? itemFor(caster, entry, def) : null;
  const activity = item ? stepActivity(item, def) : null;
  if (!activity) return;
  checking.add(lock);
  try {
    const hp = actor.system?.attributes?.hp?.value;
    const banish = Number.isFinite(hp) && hp <= 50;
    if (banish) await placeEffects(activity, actor, { caster, item, damage, level: castLevel(entry, item), key: keyOf(entry) });
    // Nothing to hold, so the paladin's concentration ends; the GM's note begins it again
    else await endConcentrationOn(caster, item);
    const result = banish ? "banished" : "tooHealthy";
    const outcomes = (getUsedEntries(damage)[index].outcomes ?? [])
      .map(outcome => (outcome.holder === actor.uuid && outcome.result === "waiting" ? { ...outcome, result } : outcome));
    await updateUsedEntry(damage, index, { outcomes });
    const note = noteFor(damage, actor);
    const name = note?.getFlag(MODULE_ID, "banishNote")?.target ?? actor.name;
    const line = text(`Banish.${banish ? "BanishedAfter" : "TooHealthy"}`, { target: name, spell: entry.name, hp: hp ?? "?" });
    if (note) await note.update({ content: banishHtml(line, banish), [`flags.${MODULE_ID}.banishNote.applied`]: banish });
  } finally {
    checking.delete(lock);
  }
}

/** Only a GM's click on a note a GM wrote counts. */
export async function onBanishClick(button) {
  if (!game.user.isGM) return;
  const note = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  const data = note?.author?.isGM ? note.getFlag(MODULE_ID, "banishNote") : null;
  const damage = data ? game.messages.get(data.damage) : null;
  const caster = damage ? ChatMessage.getSpeakerActor(damage.speaker) : null;
  const item = spellItem(caster, "banishing-smite");
  const activity = item ? saveActivityOf(item) : null;
  const holder = activity ? await fromUuid(data.holder) : null;
  if (!holder) return;
  const index = getUsedEntries(damage).findLastIndex(entry => IDS.includes(entry.id) && entry.spell === "banishing-smite");
  const entry = getUsedEntries(damage)[index];
  button.disabled = true;
  if (data.applied) {
    // Brought back: the spell is over, so its concentration goes too
    await removeEffects(holder, damage.id, "banishing-smite");
    await endConcentrationOn(caster, item);
  }
  // A creature found too healthy ended the concentration, so banishing it anyway begins it again
  else if (!concentrationOf(caster, item)) await concentrate(caster, item, castLevel(entry, item) ?? item.system.level);
  if (!data.applied) await placeEffects(activity, holder, { caster, item, damage, level: castLevel(entry, item), key: "banishing-smite" });
  const applied = !data.applied;
  const line = text(`Banish.${applied ? "GMBanished" : "GMReturned"}`, { target: data.target, spell: item.name });
  await note.update({ content: banishHtml(line, applied), [`flags.${MODULE_ID}.banishNote.applied`]: applied });
  if (!entry) return;
  const outcomes = (entry.outcomes ?? []).map(outcome => (outcome.holder === data.holder ? { ...outcome, result: applied ? "banished" : "returned" } : outcome));
  await updateUsedEntry(damage, index, { outcomes });
}

/* -------------------------------------------- */
/*  Ensnaring Strike's Advantage on the card    */
/* -------------------------------------------- */

/** A Large or larger creature saving from an Ensnaring Strike card has Advantage. Called from onPreRoll() in advantage.js. */
export function strikeSaveReasons(actor, message) {
  if (!familyOn("strike") || !sizeAbove(actor, "med")) return [];
  const reason = name => [{ key: "ensnaringLarge", mode: 1, who: "feature", feature: name, why: "EnsnaringLarge" }];
  // A save the GM rolls carries the link to its entry
  const link = message?.data?.flags?.[MODULE_ID]?.[SAVE_FLAG];
  const linked = link ? getUsedEntries(game.messages?.get(link.damage) ?? { getFlag: () => null })[link.index] : null;
  if (linked) return linked.spell === "ensnaring-strike" ? reason(linked.name) : [];
  const originId = message?.data?.system?.origin;
  const card = originId ? game.messages?.get(originId) : null;
  const activity = card?.type === "usage" ? card.getAssociatedActivity?.() : null;
  if (activity?.type !== "save" || activity.item?.system?.identifier !== "ensnaring-strike") return [];
  return reason(activity.item.name);
}

/* -------------------------------------------- */
/*  The used marker                             */
/* -------------------------------------------- */

/** One line for the dice or the cast, then the outcome so far. */
export function entryTooltip(entry) {
  const name = escape(entry.name);
  const parts = [];
  if (entry.option) parts.push(text(`Elemental.${entry.option}`, { name, target: escape(entry.target ?? ""), second: escape(entry.second ?? "") }));
  if (entry.formula && !entry.option) {
    const type = damageTypeLabel(entry.type ?? "radiant").toLowerCase();
    parts.push(game.i18n.format(`${I18N}.DivineSmite.Used`, { name, formula: entry.formula, result: entry.result, slot: entry.slot ?? "", type }));
  } else if (entry.formula) {
    parts.push(text("Rolled", { formula: entry.formula, result: entry.result }));
  } else if (!entry.option) {
    parts.push(text("CastOn", { name, slot: entry.slot ?? "", target: escape(entry.target ?? "") }));
  }
  const outcomes = entry.outcomes ?? [];
  for (const outcome of outcomes) {
    const distance = outcome.pushed?.spaces ? `${outcome.pushed.spaces * 5} ft` : "";
    parts.push(text(`Outcome.${outcome.result}`, { target: escape(outcome.name ?? ""), distance }));
  }
  if (entry.follow === "area") parts.push(text(entry.done ? "AreaRolled" : entry.card ? "AreaPosted" : "Waiting"));
  else if (!outcomes.length && entry.follow === "save") parts.push(text(entry.auto ? "Rolling" : entry.card ? "Posted" : "Waiting"));
  return parts.join(" ");
}

/** Watch saves rolled from posted cards and Banishing's GM note. Called from main.js during "init". */
export function initSmiteSpells() {
  Hooks.on("createChatMessage", guard("Smite spells: applying the save result", onSaveMessage));
  Hooks.on("updateChatMessage", guard("Smite spells: taking back a rerolled save", onSaveUpdate));
  Hooks.on("dnd5e.applyDamage", guard("Banishing Smite after the damage", onDamageApplied));
  Hooks.on("updateActor", guard("Banishing Smite after the damage", onActorUpdate));
  Hooks.on("dnd5e.preApplyDamage", guard("Banishing Smite after the damage", onPreApplyDamage));
  onPageClick(`.${BANISH}`, guard("Banishing Smite note", onBanishClick));
}
