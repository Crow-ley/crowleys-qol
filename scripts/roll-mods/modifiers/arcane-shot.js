import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption } from "../../util.js";
import {
  getRolls, isDamageMessage, isSavingThrow, addRollToMessage, addUsedEntry, getUsedEntries, updateUsedEntry, rollTarget, rulesVersion,
  sourceOf, rollsChanged
} from "../rolls.js";
import { saveLink, linkedSave, decidedBy } from "../save-links.js";
import { dieFromScale, promptForDie } from "../dice.js";
import { featureItem, changeSpent, profileEffect, firstSaveActivity } from "../items.js";
import {
  weaponOf, knownMiss, struckToken, isMeleeWeaponHit, isAttackDamage, usedThisTurn, markUsedThisTurn, rollExtraDamage, damageTypeLabel
} from "../damage-bonus.js";
import { describeTargets, withinFeet, tokenDocument } from "../distance.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { useQuietly, freeUse } from "../card-rolls.js";
import { iconFor } from "./cunning-strike.js";

// Arcane Shot (Arcana Unleashed, Arcane Archer 3; How and Why 7zzs): one option on a hit, like maneuvers.js.
// Piercing Shot and Seeking Shot replace the attack roll, so they stay on the sheet.

const OPTIONS = [
  { key: "banishing", identifier: "banishing-shot", dice: 1 },
  { key: "beguiling", identifier: "beguiling-shot", dice: 2 },
  { key: "bursting", identifier: "bursting-shot", dice: 2, burst: 10 },
  { key: "enfeebling", identifier: "enfeebling-shot", dice: 2 },
  { key: "grasping", identifier: "grasping-shot", dice: 1 },
  { key: "shadow", identifier: "shadow-shot", dice: 1 }
];

const TURN_FLAG = "arcaneShotTurn";
/** On a posted save card and the effects an outcome placed: the damage message it came from. */
const CARD_FLAG = "arcaneShotFrom";
/** On a save the GM rolled with arcaneShotAutoSaves. */
const SAVE_FLAG = "arcaneShotSaveFor";
/** On the archer: the Grasping Shot effect still up, which a new one ends. */
const GRASP_FLAG = "graspingShot";

function arcaneShotOn() {
  return setting("arcaneShotEnabled") && rulesVersion() === "modern";
}

function option(key) {
  return OPTIONS.find(each => each.key === key) ?? null;
}

function shotItem(actor) {
  const item = featureItem(actor, "arcane-shot");
  return item?.system?.uses ? item : null;
}

function shotUsesLeft(item) {
  return Number(item?.system?.uses?.value ?? 0);
}

/** The option's own damage type, from its activity. */
function typeOf(item) {
  const activity = item?.system?.activities?.find(each => each.damage?.parts?.length);
  return [...(activity?.damage.parts[0].types ?? [])][0] ?? null;
}

/** A ranged hit with an Ammunition weapon. */
function ammunitionHit(message) {
  const weapon = isDamageMessage(message) ? weaponOf(message) : null;
  return !!weapon?.system.properties?.has("amm") && isAttackDamage(message) && !isMeleeWeaponHit(message) && !knownMiss(message);
}

function knownOptions(actor) {
  return OPTIONS.map(each => ({ ...each, item: featureItem(actor, each.identifier) })).filter(each => each.item);
}

/** The Arcane Shot Die, as "1d6". */
async function shotDie(actor) {
  return dieFromScale(actor, "arcane-shot", { single: true })
    ?? promptForDie(game.i18n.localize(`${I18N}.ArcaneShot.PromptDie`), ["d6", "d8", "d10", "d12"]);
}

function openShotEntry(message, key) {
  return getUsedEntries(message).findLastIndex(entry => entry.id === "arcaneShot" && entry.option === key && !entry.result && !entry.rolling);
}

export const arcaneShot = {
  id: "arcaneShot",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: arcaneShotOn,

  findSource(actor, { message }) {
    if (!ammunitionHit(message) || usedThisTurn(actor, TURN_FLAG)) return null;
    const item = shotItem(actor);
    const uses = shotUsesLeft(item);
    if (uses < 1 || !knownOptions(actor).length) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.ArcaneShot.Use`, { name: escape(item.name), uses }), { uses });
  },

  async use({ message, rollIndex, actor }) {
    const item = shotItem(actor);
    const known = knownOptions(actor);
    const warn = (key, data = {}) => ui.notifications.warn(game.i18n.format(`${I18N}.ArcaneShot.${key}`, { name: item?.name ?? "", ...data }));
    if (shotUsesLeft(item) < 1) return warn("NoUses");
    if (usedThisTurn(actor, TURN_FLAG)) return warn("AlreadyUsed");
    const target = struckToken(message);
    if (!target) return warn("NeedTarget");

    const picked = await pickOption({
      title: item.name,
      icon: "fa-bullseye",
      intro: escape(game.i18n.format(`${I18N}.ArcaneShot.Pick`, { left: shotUsesLeft(item) })),
      options: known.map(each => ({ value: each.key, label: each.item.name, detail: game.i18n.localize(`${I18N}.ArcaneShot.Detail.${each.key}`) })),
      confirm: game.i18n.localize(`${I18N}.ArcaneShot.Confirm`)
    });
    const chosen = known.find(each => each.key === picked);
    if (!chosen) return;
    const die = await shotDie(actor);
    if (!die) return;
    // Another client may have spent the last use while the picker was open
    if (shotUsesLeft(item) < 1) return warn("NoUses");
    const formula = die.replace(/^\d*d/, `${chosen.dice}d`);
    const type = typeOf(chosen.item);
    const entry = { id: this.id, name: chosen.item.name, img: chosen.item.img, option: chosen.key, formula, target: target.name };

    if (chosen.burst) {
      await burst(chosen, message, actor, target, formula, type, entry);
    } else {
      const roll = await rollExtraDamage(actor, message, rollIndex, formula, { type, flavor: chosen.item.name });
      Object.assign(entry, { text: `+${roll.total}`, total: roll.total, type: roll.options.type });
      // Saved before spending, so a failure never costs the use
      await addRollToMessage(message, roll, entry);
    }
    await changeSpent(item, 1);
    await markUsedThisTurn(actor, TURN_FLAG);
    if (!chosen.burst) await startShotSave(chosen, message, target);
  },

  usedTooltip(entry) {
    const values = {
      name: escape(entry.name), formula: entry.formula ?? "", total: entry.total ?? "", target: escape(entry.target ?? ""),
      type: damageTypeLabel(entry.type), count: entry.count ?? 0
    };
    const parts = [game.i18n.format(`${I18N}.ArcaneShot.${entry.option === "bursting" ? "UsedBurst" : "Used"}`, values)];
    if (entry.result && entry.result !== "burst") parts.push(game.i18n.format(`${I18N}.ArcaneShot.Result.${entry.result}`, values));
    return parts.join(" ");
  }
};

/** Bursting Shot: one roll of Force damage for the target and every creature within 10 feet of it, on its own card. */
async function burst(chosen, message, actor, target, formula, type, entry) {
  const near = (target.parent?.tokens ?? []).filter(token => token !== target && token.actor
    && !token.actor.statuses?.has("dead") && withinFeet(target, token, chosen.burst));
  const tokens = [target, ...near];
  const roll = await new CONFIG.Dice.DamageRoll(formula, actor.getRollData(), { type: type ?? "force", types: [type ?? "force"] }).evaluate();
  await ChatMessage.implementation.create({
    type: "damage",
    rolls: [roll],
    sound: CONFIG.sounds?.dice,
    speaker: message.speaker,
    flavor: escape(chosen.item.name),
    whisper: message.whisper,
    blind: message.blind,
    system: { targets: describeTargets(tokens) },
    flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } }
  });
  await addUsedEntry(message, { ...entry, text: `${roll.total} → ${tokens.length}`, total: roll.total, type: roll.options.type, count: tokens.length, result: "burst" });
}

/** The GM rolls the save with arcaneShotAutoSaves, otherwise the option's save card is posted with its damage left off. */
async function startShotSave(chosen, message, target) {
  if (setting("arcaneShotAutoSaves") && await askGM("arcaneShotSave", { messageId: message.id, target: target.uuid })) return;
  const activity = firstSaveActivity(chosen.item);
  if (!activity) return;
  // The die is already in the hit, so the card's own damage must not roll
  await useQuietly(activity, freeUse(), {
    data: { system: { targets: describeTargets([target]) }, flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } } }
  }, { noRolls: true });
}

/* -------------------------------------------- */
/*  Outcomes, on the GM's browser               */
/* -------------------------------------------- */

/** A failed save: the option's effects, chosen by the archer's level like dnd5e's tray, with their own durations. */
async function applyShotOutcome(chosen, activity, archer, token, damage) {
  const target = token.actor;
  if (chosen.key === "grasping") await endOldGrasp(archer);
  let placed = null;
  for (const profile of activity.applicableEffects ?? activity.effects ?? []) {
    const source = await profileEffect(profile, activity.item);
    if (!source) continue;
    const data = source.toObject();
    delete data._id;
    Object.assign(data, { disabled: false, transfer: false, origin: activity.uuid, showIcon: iconFor(source) });
    foundry.utils.setProperty(data, `_stats.${source.inCompendium ? "compendiumSource" : "duplicateSource"}`, source.uuid);
    foundry.utils.setProperty(data, "system.origin", { item: activity.item.uuid, activity: activity.uuid, message: damage.uuid ?? null });
    foundry.utils.setProperty(data, `flags.${MODULE_ID}.arcaneShot`, chosen.key);
    foundry.utils.setProperty(data, `flags.${MODULE_ID}.${CARD_FLAG}`, damage.id);
    placed = await ActiveEffect.implementation.create(data, { parent: target });
  }
  if (chosen.key === "grasping" && placed?.uuid) await archer.setFlag(MODULE_ID, GRASP_FLAG, placed.uuid);
  return placed ? { result: "failed", holder: target.uuid } : { result: "noEffect" };
}

/** Grasping Shot lasts until the option is used again. */
async function endOldGrasp(archer) {
  const uuid = archer.getFlag(MODULE_ID, GRASP_FLAG);
  const old = uuid ? await fromUuid(uuid) : null;
  if (old?.getFlag?.(MODULE_ID, "arcaneShot") === "grasping") await old.delete();
}

/** arcaneShotAutoSaves: the GM rolls the target's save for the archer's open entry. */
registerSocketHandler("arcaneShotSave", async ({ messageId, target }, user) => {
  if (!setting("arcaneShotAutoSaves")) return false;
  const found = arcaneShotOn() ? ownSpeaker(messageId, user) : null;
  if (!found || !isDamageMessage(found.message)) return false;
  const { message, actor } = found;
  const index = getUsedEntries(message).findLastIndex(entry => entry.id === "arcaneShot" && !entry.result && !entry.rolling);
  const entry = getUsedEntries(message)[index];
  const chosen = option(entry?.option);
  const item = chosen && !chosen.burst ? featureItem(actor, chosen.identifier) : null;
  const activity = firstSaveActivity(item);
  const token = activity ? await requestedToken(message, target) : null;
  if (!token) return false;
  const ability = [...(activity.save.ability ?? [])][0];
  const dc = activity.save.dc.value;
  if (!ability || !Number.isFinite(dc)) return false;
  // Marked first, so a second request finds nothing to do
  await updateUsedEntry(message, index, { rolling: true });
  const roll = (await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, saveLink(SAVE_FLAG, message, index)))?.[0];
  if (!roll) return false;
  const outcome = roll.total >= dc ? { result: "saved" } : await applyShotOutcome({ ...chosen, item }, activity, actor, token, message);
  await updateUsedEntry(message, index, { ...outcome, dc });
  const save = linkedSave(SAVE_FLAG, message, index);
  if (save) await retractShot(save);
});

/** Card mode: a save rolled from a posted option card. The active GM applies a failure, once per creature. */
async function onArcaneShotSave(message) {
  if (!game.users.activeGM?.isSelf || !arcaneShotOn() || !isSavingThrow(message)) return;
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
  const damage = damageId ? game.messages.get(damageId) : null;
  if (!damage) return;
  const activity = card.getAssociatedActivity?.();
  const chosen = OPTIONS.find(each => !each.burst && each.identifier === activity?.item?.system?.identifier);
  const archer = ChatMessage.getSpeakerActor(damage.speaker);
  // The card must be the damage roller's own option, with that roll still waiting for it
  if (activity?.type !== "save" || !chosen || !archer || activity.actor?.uuid !== archer.uuid) return;
  const index = openShotEntry(damage, chosen.key);
  if (index === -1) return;
  const saver = ChatMessage.getSpeakerActor(message.speaker);
  const token = (card.system?.targets ?? []).map(each => tokenDocument(each.token)).find(each => each?.actor === saver);
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? activity.save.dc.value;
  if (!saver || !token || !roll || !Number.isFinite(dc)) return;

  await updateUsedEntry(damage, index, { rolling: true });
  const outcome = roll.total >= dc ? { result: "saved" } : await applyShotOutcome({ ...chosen, item: activity.item }, activity, archer, token, damage);
  await updateUsedEntry(damage, index, { ...outcome, dc, saveId: message.id });
  // A reroll may have landed while the outcome was applied
  await retractShot(game.messages.get(message.id) ?? message);
}

const retracting = new Set();

/** A failed save that later succeeds (Indomitable, Countercharm) takes the effects back, once. */
async function retractShot(message) {
  if (!game.users.activeGM?.isSelf || !arcaneShotOn() || !message || retracting.has(message.id)) return;
  const found = decidedBy(message, { saveFlag: SAVE_FLAG, cardFlag: CARD_FLAG, entryId: "arcaneShot" });
  if (found?.entry.result !== "failed") return;
  const { damage, index, entry } = found;
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? entry.dc;
  if (!roll || !Number.isFinite(dc) || roll.total < dc) return;
  retracting.add(message.id);
  try {
    const holder = entry.holder ? await fromUuid(entry.holder) : null;
    const ids = (holder?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, CARD_FLAG) === damage.id
      && effect.getFlag(MODULE_ID, "arcaneShot") === entry.option).map(effect => effect.id);
    if (ids.length) await holder.deleteEmbeddedDocuments("ActiveEffect", ids);
    await updateUsedEntry(damage, index, { result: "rerolled" });
  } finally {
    retracting.delete(message.id);
  }
}

/** Called from main.js during "init". */
export function initArcaneShot() {
  Hooks.on("createChatMessage", guard("Arcane Shot: applying the save result", onArcaneShotSave));
  Hooks.on("updateChatMessage", guard("Arcane Shot: taking back a rerolled save", (message, changes) => {
    if (isSavingThrow(message) && rollsChanged(changes)) return retractShot(message);
  }));
}
