import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption } from "../../util.js";
import {
  getRolls, isDamageMessage, isSavingThrow, addRollToMessage, addUsedEntry, getUsedEntries, updateUsedEntry,
  rollBonus, addBonusToRoll, rollTarget, rulesVersion, sourceOf, rolledEntry, rollsChanged
} from "../rolls.js";
import { saveLink, linkedSave, decidedBy } from "../save-links.js";
import { dieFromScale, normalizeDie, promptForDie } from "../dice.js";
import { featureItem, findLinkedItem, changeSpent, profileEffect, firstSaveActivity } from "../items.js";
import {
  weaponOf, knownMiss, attackFor, struckToken, isMeleeWeaponHit, sizeAbove, usedThisTurn, markUsedThisTurn,
  rollExtraDamage, damageTypeLabel
} from "../damage-bonus.js";
import { userTargets, tokenDocument, describeTargets, speakerToken, withinFeet } from "../distance.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken, tokenFrom } from "../../socket.js";
import { untilYourNextTurn, pushToken, pushBack } from "./weapon-masteries.js";
import { iconFor } from "./cunning-strike.js";
import { useQuietly } from "../card-rolls.js";

// Battle Master maneuvers (How and Why 7zq): the on-hit picker, the check dice and Relentless.

/** Picker rows. save: a save activity rolls it. mark: a marks.js row placed on a hit or a failed save. */
const MANEUVERS = [
  { key: "disarming", identifier: "disarming-attack", save: true },
  { key: "distracting", identifier: "distracting-strike", mark: "distractingStrike" },
  { key: "goading", identifier: "goading-attack", save: true, mark: "goadingAttack" },
  { key: "maneuvering", identifier: "maneuvering-attack" },
  { key: "menacing", identifier: "menacing-attack", save: true },
  { key: "pushing", identifier: "pushing-attack", save: true, maxSize: "lg" },
  { key: "sweeping", identifier: "sweeping-attack", melee: true, sweep: true },
  { key: "trip", identifier: "trip-attack", save: true, maxSize: "lg" },
  // Bonus action and reaction maneuvers: the player says the condition was met
  { key: "lunging", identifier: "lunging-attack", melee: true },
  { key: "feinting", identifier: "feinting-attack" },
  { key: "riposte", identifier: "riposte", melee: true }
];

const RELENTLESS_FLAG = "relentlessTurn";
/** Flag on a posted save card and on the effects an outcome placed: the damage message it came from. */
const CARD_FLAG = "maneuverFrom";
/** Flag on a save the GM rolled with maneuverAutoSaves: `{ damage, index }` of the entry it decides. */
const SAVE_FLAG = "maneuverSaveFor";
/** Results that put something on the target, which a later success takes back. */
const FAILED = ["disarmed", "pushed", "prone", "frightened", "goaded"];

function maneuversOn() {
  return setting("maneuversEnabled") && rulesVersion() === "modern";
}

function maneuverDef(key) {
  return MANEUVERS.find(each => each.key === key) ?? null;
}

/** Combat Superiority, through any maneuver's consumption target. */
function diceItem(actor, feature) {
  const item = (feature && findLinkedItem(actor, feature, "combat-superiority")) ?? featureItem(actor, "combat-superiority");
  return item?.system?.uses ? item : null;
}

function diceLeft(item) {
  return Number(item?.system?.uses?.value ?? 0);
}

/** Relentless (fighter 15): a d8 in place of a die, once per turn. */
export function relentlessFree(actor) {
  return !!featureItem(actor, "relentless") && !usedThisTurn(actor, RELENTLESS_FLAG);
}

/** The Superiority Die as a formula ("1d10"), or null when the actor has no scale value. */
function superiorityDie(actor) {
  return dieFromScale(actor, "superiority", { single: true });
}

/** The maneuvers this fighter knows that fit this hit, each with its item. */
function knownManeuvers(actor, message) {
  const melee = isMeleeWeaponHit(message);
  const list = [];
  for (const each of MANEUVERS) {
    if (each.melee && !melee) continue;
    const item = featureItem(actor, each.identifier);
    if (item) list.push({ ...each, item });
  }
  return list;
}

/** One maneuver per attack: Precision Attack on the attack roll counts. */
function maneuverOnAttack(message) {
  const attack = attackFor(message)?.message;
  return !!attack && getUsedEntries(attack).some(entry => entry.id === "precisionAttack");
}

/** Did a maneuver go into the damage rolled from this attack? Precision Attack then stays away, as the reverse order does. */
export function maneuverOnDamageOf(attack) {
  const damages = attack?.getOriginatingMessage?.()?.getAssociatedRolls?.("damage") ?? [];
  return damages.some(damage => attackFor(damage)?.message?.id === attack.id && getUsedEntries(damage).some(entry => entry.id === "maneuver"));
}

/** The attack had Advantage from this fighter's Feinting Attack mark, so its die was spent when they feinted. */
function feinted(message) {
  const roll = attackFor(message)?.roll;
  return !!roll?.options?.[MODULE_ID]?.reasons?.some(reason => reason.key === "feintingAttack" && !reason.off);
}

/** The newest entry for this maneuver with no result yet. */
function openManeuverEntry(message, key) {
  return getUsedEntries(message).findLastIndex(entry => entry.id === "maneuver" && entry.maneuver === key && !entry.result);
}

/** Spend the die, or Relentless's turn. */
export async function spendDie(actor, dice, relentless) {
  if (relentless) await markUsedThisTurn(actor, RELENTLESS_FLAG);
  else await changeSpent(dice, 1);
}

/* -------------------------------------------- */
/*  The picker under a weapon hit               */
/* -------------------------------------------- */

export const maneuver = {
  id: "maneuver",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  // A refused Sweeping frees the picker for another maneuver on that hit
  againAfterRefund: true,
  enabled: maneuversOn,

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !weaponOf(message) || knownMiss(message) || maneuverOnAttack(message)) return null;
    const known = knownManeuvers(actor, message);
    if (!known.length) return null;
    // A feinted attack's maneuver is the feint, already paid for
    const feint = feinted(message) ? known.find(each => each.key === "feinting") : null;
    if (feint) return sourceOf(feint.item, game.i18n.format(`${I18N}.Maneuvers.UseFeint`, { name: escape(feint.item.name) }));
    const dice = diceItem(actor, known[0].item);
    const uses = diceLeft(dice);
    if (uses < 1 && !relentlessFree(actor)) return null;
    const holder = dice ?? known[0].item;
    return sourceOf(holder, game.i18n.format(`${I18N}.Maneuvers.Use`, { name: escape(holder.name), uses }), { uses });
  },

  async use({ message, rollIndex, actor, event }) {
    const known = knownManeuvers(actor, message);
    if (!known.length) return;
    const feint = feinted(message) ? known.find(each => each.key === "feinting") : null;
    if (feint) return addFeintDie(this.id, message, rollIndex, actor, feint.item);
    const dice = diceItem(actor, known[0].item);
    const left = diceLeft(dice);
    const free = relentlessFree(actor);
    const title = dice?.name ?? game.i18n.localize(`${I18N}.Maneuvers.Title`);
    const warn = (key, data = {}) => ui.notifications.warn(game.i18n.format(`${I18N}.Maneuvers.${key}`, { name: title, ...data }));
    if (left < 1 && !free) return warn("NoDice");

    const picked = await pickOption({
      title,
      icon: "fa-chess-knight",
      intro: escape(game.i18n.format(`${I18N}.Maneuvers.Pick`, { left })),
      options: known.map(each => ({ value: each.key, label: each.item.name, detail: game.i18n.localize(`${I18N}.Maneuvers.Detail.${each.key}`) })),
      confirm: game.i18n.localize(`${I18N}.Maneuvers.Confirm`),
      checkbox: free ? { label: game.i18n.localize(`${I18N}.Maneuvers.Relentless`), checked: left < 1, locked: left < 1 } : null
    });
    if (!picked) return;
    const chosen = known.find(each => each.key === (picked.value ?? picked));
    if (!chosen) return;
    const relentless = free && (picked.checked || left < 1);
    // Another client may have spent the last die while the picker was open
    if (!relentless && diceLeft(dice) < 1) return warn("NoDice");

    const target = struckToken(message);
    if ((chosen.save || chosen.mark) && !target) return warn("NeedTarget");
    let second = null;
    if (chosen.sweep) {
      second = sweepTarget(message, target, event);
      if (!second) return;
    }

    const formula = relentless ? "1d8"
      : superiorityDie(actor) ?? await promptForDie(game.i18n.localize(`${I18N}.PrecisionAttack.PromptTitle`), ["d8", "d10", "d12"]);
    if (!formula) return;

    const entry = {
      id: this.id, name: chosen.item.name, img: chosen.item.img, maneuver: chosen.key, formula, relentless,
      target: (second ?? target)?.name ?? ""
    };

    // Sweeping deals its die to the second creature, on the GM's browser
    // The die is spent only once the GM's browser took the request, so a refusal costs nothing
    if (chosen.sweep) {
      await addUsedEntry(message, { ...entry, text: `→ ${second.name}` });
      if (await askGM("maneuverSweep", { messageId: message.id, target: second.uuid })) {
        await spendDie(actor, dice, relentless);
        return;
      }
      const index = openManeuverEntry(message, "sweeping");
      if (index !== -1) await updateUsedEntry(message, index, { result: "refused", refunded: true });
      warn("SweepRefused");
      return;
    }

    const roll = await rollExtraDamage(actor, message, rollIndex, formula, { flavor: chosen.item.name });
    Object.assign(entry, { text: `+${roll.total}`, total: roll.total, type: roll.options.type });
    if (chosen.maxSize && target && sizeAbove(target.actor, chosen.maxSize)) entry.result = "tooBig";
    // Saved before spending, so a failure never costs the die
    await addRollToMessage(message, roll, entry);
    await spendDie(actor, dice, relentless);
    if (entry.result) return;

    if (chosen.save) await startManeuverSave(chosen, message, target);
    else if (chosen.mark && !await askGM("maneuverMark", { messageId: message.id, target: target.uuid })) warn("NotApplied");
  },

  usedTooltip(entry) {
    const values = {
      name: escape(entry.name), formula: entry.formula ?? "", total: entry.total ?? "", target: escape(entry.target ?? ""),
      type: damageTypeLabel(entry.type)
    };
    const base = game.i18n.format(`${I18N}.Maneuvers.${entry.maneuver === "sweeping" ? "UsedSweep" : "Used"}`, values);
    const parts = [base];
    if (entry.relentless) parts.push(game.i18n.localize(`${I18N}.Maneuvers.UsedRelentless`));
    if (entry.paid) parts.push(game.i18n.localize(`${I18N}.Maneuvers.UsedPaid`));
    if (entry.result) parts.push(game.i18n.format(`${I18N}.Maneuvers.Result.${entry.result}`, values));
    return parts.join(" ");
  }
};

/** Feinting Attack's die into a feinted hit. The feint spent it, so nothing more is spent. */
async function addFeintDie(id, message, rollIndex, actor, item) {
  const formula = superiorityDie(actor) ?? await promptForDie(game.i18n.localize(`${I18N}.PrecisionAttack.PromptTitle`), ["d8", "d10", "d12"]);
  if (!formula) return;
  const roll = await rollExtraDamage(actor, message, rollIndex, formula, { flavor: item.name });
  await addRollToMessage(message, roll, {
    id, name: item.name, img: item.img, maneuver: "feinting", formula, paid: true, target: struckToken(message)?.name ?? "",
    text: `+${roll.total}`, total: roll.total, type: roll.options.type
  });
}

/** Sweeping's second creature: targeted now, within 5 feet of the first and within reach. Shift skips the distance check. */
function sweepTarget(message, first, event) {
  const name = game.i18n.localize(`${I18N}.Maneuvers.Title`);
  const second = userTargets().find(token => token !== first);
  if (!second) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Maneuvers.SweepNeedTarget`, { name }));
    return null;
  }
  if (!event?.shiftKey) {
    const attacker = speakerToken(message);
    const reach = weaponOf(message)?.system.properties?.has("rch") ? 10 : 5;
    // In feet, so a metric scene measures the same as a feet one
    if ((first && !withinFeet(first, second, 5)) || (attacker && !withinFeet(attacker, second, reach))) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Maneuvers.SweepTooFar`, { target: second.name, first: first?.name ?? "" }));
      return null;
    }
  }
  return second;
}

/** The GM rolls the save with maneuverAutoSaves, otherwise the PHB save card is posted. */
async function startManeuverSave(chosen, message, target) {
  if (setting("maneuverAutoSaves") && await askGM("maneuverSave", { messageId: message.id, target: target.uuid })) return;
  const activity = firstSaveActivity(chosen.item);
  if (!activity) return;
  const targets = describeTargets([target]);
  // The die is already in the hit, so the card's own damage must not roll again (RSR's quick roll)
  await useQuietly(
    activity,
    { consume: false },
    { data: { system: { targets }, flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } } } },
    { noRolls: true }
  );
}

/* -------------------------------------------- */
/*  Outcomes, on the GM's browser               */
/* -------------------------------------------- */

/** A failed save: Prone, Frightened, Goaded, pushed or disarmed. Returns the entry's new fields. */
async function applyManeuverOutcome(chosen, activity, fighter, token, card) {
  const target = token.actor;
  const holder = target.uuid;
  switch (chosen.key) {
    case "disarming": return { result: "disarmed" };
    case "pushing": {
      const attacker = speakerToken(card) ?? fighter.getActiveTokens?.(false, true)?.[0];
      if (!attacker || attacker.parent !== token.parent) return { result: "pushFailed" };
      // 15 feet is three grid spaces, as Push counts them
      const pushed = await pushToken(attacker, token, 3);
      if (!pushed) return { result: "pushFailed" };
      if (!pushed.spaces) return { result: "blocked" };
      return { result: "pushed", pushed: { token: token.uuid, from: pushed.from, spaces: pushed.spaces } };
    }
    case "trip":
      if (target.statuses?.has("prone")) return { result: "alreadyProne" };
      await placeManeuverEffects(chosen, activity, fighter, target, card, null);
      if (!target.statuses?.has("prone")) await markStatus(await target.toggleStatusEffect("prone", { active: true }), chosen, card);
      return { result: "prone", holder };
    case "menacing":
      await placeManeuverEffects(chosen, activity, fighter, target, card, "turnEnd");
      if (!target.statuses?.has("frightened")) await markStatus(await target.toggleStatusEffect("frightened", { active: true }), chosen, card);
      return { result: "frightened", holder };
    case "goading":
      await placeManeuverEffects(chosen, activity, fighter, target, card, "turnEnd");
      return { result: "goaded", holder };
  }
  return { result: "failed" };
}

/** A status we turned on carries the same flags as the copied effects, so a take-back finds it. */
async function markStatus(effect, chosen, card) {
  if (!effect?.update || !card) return;
  await effect.update({ [`flags.${MODULE_ID}.maneuver`]: chosen.key, [`flags.${MODULE_ID}.${CARD_FLAG}`]: card.id });
}

/** Copy the activity's effects onto the target like dnd5e's tray, lasting until the fighter's next turn when `until` is set. */
async function placeManeuverEffects(chosen, activity, fighter, target, card, until) {
  const effects = [];
  for (const profile of activity?.applicableEffects ?? activity?.effects ?? []) {
    const effect = await profileEffect(profile, activity.item);
    if (effect) effects.push(effect);
  }
  // Goading's mark still needs an effect when the item has none
  if (!effects.length && chosen.mark) effects.push(null);
  for (const source of effects) {
    const data = source?.toObject() ?? { name: game.i18n.localize(`${I18N}.Maneuvers.Effect.${chosen.key}`), img: chosen.item?.img ?? null };
    delete data._id;
    Object.assign(data, { disabled: false, transfer: false, origin: activity?.uuid ?? chosen.item?.uuid });
    if (source) data.showIcon = iconFor(source);
    if (until) Object.assign(data, untilYourNextTurn(fighter, until), { showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS });
    const sourceKey = source?.inCompendium ? "compendiumSource" : "duplicateSource";
    if (source) foundry.utils.setProperty(data, `_stats.${sourceKey}`, source.uuid);
    foundry.utils.setProperty(data, "system.origin", { item: chosen.item?.uuid ?? null, activity: activity?.uuid ?? null, message: card?.uuid ?? null });
    foundry.utils.setProperty(data, `flags.${MODULE_ID}.maneuver`, chosen.key);
    if (card) foundry.utils.setProperty(data, `flags.${MODULE_ID}.${CARD_FLAG}`, card.id);
    if (chosen.mark) foundry.utils.setProperty(data, `flags.${MODULE_ID}.mark`, chosen.mark);
    // A new use starts the old one over
    const old = target.effects.filter(effect => effect.getFlag(MODULE_ID, "maneuver") === chosen.key
      || (source && effect._stats?.[sourceKey] === source.uuid)).map(effect => effect.id);
    if (old.length) await target.deleteEmbeddedDocuments("ActiveEffect", old);
    await ActiveEffect.implementation.create(data, { parent: target });
  }
}

/** What every GM request starts with: the fighter owns the damage roll and has an open entry for the maneuver. */
function openManeuverRequest(messageId, user, keys) {
  const found = maneuversOn() ? ownSpeaker(messageId, user) : null;
  if (!found || !isDamageMessage(found.message)) return null;
  for (const key of keys) {
    const index = openManeuverEntry(found.message, key);
    if (index === -1) continue;
    const entry = getUsedEntries(found.message)[index];
    if (entry.rolling) return null;
    const chosen = maneuverDef(key);
    const item = featureItem(found.actor, chosen.identifier);
    if (!item) return null;
    return { ...found, index, entry, chosen: { ...chosen, item } };
  }
  return null;
}

/** maneuverAutoSaves: the GM rolls the target's save and applies a failure. */
registerSocketHandler("maneuverSave", async ({ messageId, target }, user) => {
  if (!setting("maneuverAutoSaves")) return false;
  const request = openManeuverRequest(messageId, user, MANEUVERS.filter(each => each.save).map(each => each.key));
  if (!request) return false;
  const { message, actor, index, chosen } = request;
  const activity = firstSaveActivity(chosen.item);
  const token = await requestedToken(message, target);
  if (!activity || !token) return false;
  if (chosen.maxSize && sizeAbove(token.actor, chosen.maxSize)) {
    await updateUsedEntry(message, index, { result: "tooBig" });
    return;
  }
  const ability = activity.save.ability?.first?.() ?? [...(activity.save.ability ?? [])][0];
  const dc = activity.save.dc.value;
  if (!ability || !Number.isFinite(dc)) return false;
  // Marked first, so a second request finds nothing to do
  await updateUsedEntry(message, index, { rolling: true });
  // The save remembers its entry, so a reroll that succeeds can take the outcome back
  const link = saveLink(SAVE_FLAG, message, index);
  const roll = (await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, link))?.[0];
  if (!roll) return false;
  const outcome = roll.total >= dc ? { result: "saved" } : await applyManeuverOutcome(chosen, activity, actor, token, message);
  await updateUsedEntry(message, index, { ...outcome, dc });
  // A reroll may have landed while the outcome was applied
  const save = linkedSave(SAVE_FLAG, message, index);
  if (save) await retractManeuver(save);
});

/** Distracting Strike: the next attack against the target by someone else has Advantage. */
registerSocketHandler("maneuverMark", async ({ messageId, target }, user) => {
  const request = openManeuverRequest(messageId, user, ["distracting"]);
  if (!request) return false;
  const { message, actor, index, chosen } = request;
  const token = await requestedToken(message, target);
  if (!token) return false;
  await updateUsedEntry(message, index, { rolling: true });
  const activity = chosen.item.system.activities?.find(each => each.type === "damage") ?? null;
  await placeManeuverEffects(chosen, activity, actor, token.actor, message, "turnStart");
  await updateUsedEntry(message, index, { result: "distracted" });
});

/** Sweeping Attack: the die hits the second creature when the attack total would hit it. */
registerSocketHandler("maneuverSweep", async ({ messageId, target }, user) => {
  const request = openManeuverRequest(messageId, user, ["sweeping"]);
  if (!request) return false;
  const { message, actor, index, entry, chosen } = request;
  const token = await tokenFrom(target);
  const first = tokenDocument(message.system?.targets?.[0]?.token);
  if (!token || token === first) return false;
  // Only the fighter's own die, or Relentless's d8
  const allowed = [normalizeDie(superiorityDie(actor)), featureItem(actor, "relentless") ? "1d8" : null].filter(Boolean);
  if (!allowed.includes(normalizeDie(entry.formula))) return false;
  const attack = attackFor(message)?.roll;
  if (!attack) return false;
  await updateUsedEntry(message, index, { rolling: true });

  const ac = token.actor.system.attributes?.ac?.value;
  const hit = attack.isCritical === true || (attack.isFumble !== true && Number.isFinite(ac) && attack.total >= ac);
  if (!hit) {
    await updateUsedEntry(message, index, { result: "sweepMissed" });
    return;
  }
  const type = getRolls(message)[0]?.options?.type;
  const roll = await new CONFIG.Dice.DamageRoll(entry.formula, actor.getRollData(), { type, types: type ? [type] : [] }).evaluate();
  // Created directly: toMessage() would apply the GM's own chat mode over the attack's whisper and blind
  await ChatMessage.implementation.create({
    type: "damage",
    rolls: [roll],
    sound: CONFIG.sounds?.dice,
    speaker: message.speaker,
    flavor: escape(chosen.item.name),
    whisper: message.whisper,
    blind: message.blind,
    system: { targets: describeTargets([token]) },
    flags: { [MODULE_ID]: { sweepFrom: message.id } }
  });
  await updateUsedEntry(message, index, { result: "swept", total: roll.total, type });
});

/** Card mode: a save rolled from a posted maneuver card. The active GM applies a failure, once per creature. */
async function onManeuverSave(message) {
  if (!game.users.activeGM?.isSelf || !maneuversOn() || !isSavingThrow(message)) return;
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
  const damage = damageId ? game.messages.get(damageId) : null;
  if (!damage) return;
  const activity = card.getAssociatedActivity?.();
  const chosen = MANEUVERS.find(each => each.save && each.identifier === activity?.item?.system?.identifier);
  if (activity?.type !== "save" || !chosen) return;
  // The card must be the damage roller's own maneuver, with that roll still waiting for it
  const fighter = ChatMessage.getSpeakerActor(damage.speaker);
  if (!fighter || activity.actor?.uuid !== fighter.uuid) return;
  const index = openManeuverEntry(damage, chosen.key);
  if (index === -1) return;

  const saver = ChatMessage.getSpeakerActor(message.speaker);
  if (!saver) return;
  const done = card.getFlag(MODULE_ID, "maneuverDone") ?? [];
  if (done.includes(saver.uuid)) return;
  const targets = (card.system?.targets ?? []).map(each => each.actor ?? fromUuidSync(each.token ?? "", { strict: false })?.actor?.uuid);
  if (targets.length && !targets.includes(saver.uuid)) return;
  const token = (card.system?.targets ?? []).map(each => tokenDocument(each.token)).find(each => each?.actor === saver)
    ?? saver.token ?? saver.getActiveTokens?.(false, true)?.[0];
  const roll = message.rolls?.[0];
  const dc = roll?.options?.target ?? activity.save.dc.value;
  if (!roll || !token || !Number.isFinite(dc)) return;

  await card.setFlag(MODULE_ID, "maneuverDone", [...done, saver.uuid]);
  const outcome = roll.total >= dc ? { result: "saved" } : await applyManeuverOutcome({ ...chosen, item: activity.item }, activity, fighter, token, damage);
  await updateUsedEntry(damage, index, { ...outcome, dc, saveId: message.id });
  // A reroll may have landed while the outcome was applied
  await retractManeuver(game.messages.get(message.id) ?? message);
}

/* -------------------------------------------- */
/*  A failed save that later succeeds           */
/* -------------------------------------------- */

const retracting = new Set();

/** Countercharm, Indomitable and the like turned the failure into a success: take the outcome back, once. */
async function retractManeuver(message) {
  if (!game.users.activeGM?.isSelf || !maneuversOn() || !message || retracting.has(message.id)) return;
  const found = decidedBy(message, { saveFlag: SAVE_FLAG, cardFlag: CARD_FLAG, entryId: "maneuver" });
  if (!found || !FAILED.includes(found.entry.result)) return;
  const { damage, index, entry } = found;
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? entry.dc;
  if (!roll || !Number.isFinite(dc) || roll.total < dc) return;

  retracting.add(message.id);
  try {
    // pushBack() checks the token still stands where the push left it
    const movedBack = entry.pushed?.spaces ? await pushBack(entry.pushed.token, entry.pushed.from) : true;
    const holder = entry.holder ? await fromUuid(entry.holder) : null;
    const ids = (holder?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, CARD_FLAG) === damage.id
      && effect.getFlag(MODULE_ID, "maneuver") === entry.maneuver).map(effect => effect.id);
    if (ids.length) await holder.deleteEmbeddedDocuments("ActiveEffect", ids);
    await updateUsedEntry(damage, index, { result: movedBack ? "rerolled" : "rerolledMoved", failedWith: entry.result });
  } finally {
    retracting.delete(message.id);
  }
}

/** updateChatMessage: only a change to the save's rolls can turn it into a success. */
function onManeuverSaveUpdate(message, changes) {
  if (isSavingThrow(message) && rollsChanged(changes)) return retractManeuver(message);
}

/* -------------------------------------------- */
/*  Ambush, Tactical Assessment, Commanding Presence */
/* -------------------------------------------- */

/** A d20 button that adds the die to certain checks, like Precision Attack. Shift uses Relentless while dice are left. */
function checkManeuver({ id, identifier, skills, initiative = false }) {
  return {
    id,
    rules: ["modern"],
    oncePerRoll: true,
    enabled: () => maneuversOn() && setting("maneuverChecksEnabled"),

    findSource(actor, { message, roll }) {
      if (message.type !== "check") return null;
      const isInitiative = message.system?.type === "initiative";
      if (isInitiative ? !initiative : !skills.includes(message.system?.skill)) return null;
      if (!isInitiative) {
        const dc = rollTarget(roll);
        if (dc !== null && roll.total >= dc) return null;
      }
      if (identifier === "ambush" && actor.statuses?.has("incapacitated")) return null;
      const feature = featureItem(actor, identifier);
      if (!feature) return null;
      const uses = diceLeft(diceItem(actor, feature));
      if (uses < 1 && !relentlessFree(actor)) return null;
      return sourceOf(feature, game.i18n.format(`${I18N}.Maneuvers.CheckUse`, { name: escape(feature.name), uses }), { uses });
    },

    async use({ message, rollIndex, actor, source: feature, event }) {
      const dice = diceItem(actor, feature);
      const left = diceLeft(dice);
      const free = relentlessFree(actor);
      const relentless = free && (left < 1 || !!event?.shiftKey);
      if (!relentless && left < 1) {
        ui.notifications.warn(game.i18n.format(`${I18N}.Maneuvers.NoDice`, { name: feature.name }));
        return;
      }
      const formula = relentless ? "1d8"
        : superiorityDie(actor) ?? await promptForDie(game.i18n.localize(`${I18N}.PrecisionAttack.PromptTitle`), ["d8", "d10", "d12"]);
      if (!formula) return;

      const before = getRolls(message)[rollIndex]?.total;
      const bonus = await rollBonus(formula, feature.name);
      await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, feature, bonus, { formula, relentless }));
      await spendDie(actor, dice, relentless);
      if (message.system?.type === "initiative") await raiseInitiative(message, actor, before, bonus.total);
    },

    usedTooltip(entry) {
      const text = game.i18n.format(`${I18N}.Maneuvers.CheckUsed`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
      return entry.relentless ? `${text} ${game.i18n.localize(`${I18N}.Maneuvers.UsedRelentless`)}` : text;
    }
  };
}

/** Ambush on Initiative: the combatant's initiative goes up by the die, while it still shows the rolled total. */
async function raiseInitiative(message, actor, before, amount) {
  const tokenId = message.speaker?.token;
  for (const combat of game.combats ?? []) {
    const combatant = combat.combatants?.find(each => (tokenId && each.tokenId === tokenId) || each.actor === actor);
    if (!combatant || combatant.initiative === null || combatant.initiative === undefined) continue;
    if (Number.isFinite(before) && Math.floor(combatant.initiative) !== Math.floor(before)) {
      // A grouped combatant shows the group's averaged value, not this roll
      ui.notifications.warn(game.i18n.localize(`${I18N}.Maneuvers.InitiativeNotRaised`));
      return;
    }
    if (!combatant.isOwner) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.Maneuvers.InitiativeNotOwner`));
      return;
    }
    await combatant.update({ initiative: combatant.initiative + amount });
    return;
  }
}

export const ambush = checkManeuver({ id: "ambush", identifier: "ambush", skills: ["ste"], initiative: true });
export const tacticalAssessment = checkManeuver({ id: "tacticalAssessment", identifier: "tactical-assessment", skills: ["his", "inv", "ins"] });
export const commandingPresence = checkManeuver({ id: "commandingPresence", identifier: "commanding-presence", skills: ["itm", "prf", "per"] });

/** Watch saves rolled from posted maneuver cards. Called from main.js during "init". */
export function initManeuvers() {
  Hooks.on("createChatMessage", guard("Maneuvers: applying the save result", onManeuverSave));
  Hooks.on("updateChatMessage", guard("Maneuvers: taking back a rerolled save", onManeuverSaveUpdate));
}
