import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption, chatLog } from "../../util.js";
import {
  getRolls, isDamageMessage, isSavingThrow, addUsedEntry, getUsedEntries, updateUsedEntry, rollTarget, rulesVersion, sourceOf
} from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { knownMiss, struckToken } from "../damage-bonus.js";
import { featureItem, profileEffect } from "../items.js";
import { speakerToken, describeTargets, tokenDocument } from "../distance.js";
import { untilYourNextTurn, pushToken, pushBack, pickPushDistance, activeUse } from "./weapon-masteries.js";
import { flurryCard } from "./flurry-of-blows.js";

// Open Hand Technique (How and Why 7zt): Addle, Push or Topple on a Flurry of Blows hit.

const IDENTIFIER = "open-hand-technique";
const ID = "openHand";
/** Flag on a posted save card, and on the Addled copy: the damage message it came from. */
const CARD_FLAG = "openHandFrom";
/** PHB activity ids. The save ability is the fallback: Strength is Push, Dexterity is Topple. */
const TECHNIQUES = [
  { key: "addle", id: "1jdSaWanuRrdkVs3", type: "utility" },
  { key: "push", id: "XoaS0RtDCGAqrQsf", type: "save", ability: "str" },
  { key: "topple", id: "5Qgc0K3TfuonkPIG", type: "save", ability: "dex" }
];
const SAVES = ["push", "topple"];
/** Flag on a save the GM rolled with openHandAutoSaves: `{ damage, index }` of the entry it decides. */
const SAVE_FLAG = "openHandSaveFor";
/** Flag on a Prone that Topple turned on: the damage message it came from. */
const TOPPLE_FLAG = "openHandTopple";
/** Results a later success takes back. */
const FAILED = ["pushed", "prone"];

function on() {
  return setting("openHandEnabled") && rulesVersion() === "modern";
}

/** Which technique an activity of the feature is, or null. */
function techniqueOf(activity) {
  const byId = TECHNIQUES.find(each => each.id === activity?.id);
  if (byId) return byId.key;
  const name = (activity?.name ?? "").toLowerCase();
  const byName = TECHNIQUES.find(each => name.includes(each.key));
  if (byName) return byName.key;
  if (activity?.type !== "save") return null;
  const abilities = [...(activity.save?.ability ?? [])];
  return TECHNIQUES.find(each => each.ability && abilities.includes(each.ability))?.key ?? null;
}

function techniqueActivity(feature, key) {
  return feature?.system?.activities?.find(activity => techniqueOf(activity) === key) ?? null;
}

/** A Flurry of Blows hit that hasn't missed an AC `user` could see. The GM side passes the player, so a hidden miss isn't refused. */
function flurryHit(message, user = game.user) {
  return isDamageMessage(message) && !!flurryCard(message) && !knownMiss(message, user);
}

/** The newest save entry with no result yet. */
function openEntry(message) {
  return getUsedEntries(message).findLastIndex(entry => entry.id === ID && SAVES.includes(entry.technique) && !entry.result);
}

export const openHand = {
  id: ID,
  rollType: "damage",
  rules: ["modern"],
  enabled: on,

  findSource(actor, { message }) {
    if (!flurryHit(message) || activeUse(message, ID)) return null;
    const feature = featureItem(actor, IDENTIFIER);
    if (!feature || !TECHNIQUES.some(each => techniqueActivity(feature, each.key))) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.OpenHand.Use`, { name: escape(feature.name) }));
  },

  async use({ message, actor }) {
    const feature = featureItem(actor, IDENTIFIER);
    if (!feature) return;
    const warn = key => ui.notifications.warn(game.i18n.format(`${I18N}.OpenHand.${key}`, { name: feature.name }));
    const target = struckToken(message);
    if (!target) return warn("NeedTarget");

    const available = TECHNIQUES.map(each => ({ ...each, activity: techniqueActivity(feature, each.key) })).filter(each => each.activity);
    const picked = await pickOption({
      title: feature.name,
      icon: "fa-hand",
      intro: escape(game.i18n.format(`${I18N}.OpenHand.Pick`, { target: target.name })),
      options: available.map(each => ({ value: each.key, label: each.activity.name, detail: game.i18n.localize(`${I18N}.OpenHand.Detail.${each.key}`) })),
      confirm: game.i18n.localize(`${I18N}.OpenHand.Confirm`)
    });
    const chosen = available.find(each => each.key === picked);
    if (!chosen) return;
    // One technique per hit, even with a second click while the picker was open
    if (activeUse(game.messages.get(message.id) ?? message, ID)) return;

    if (chosen.key === "addle") {
      if (!await askGM("openHandAddle", { messageId: message.id, target: target.uuid })) warn("NotApplied");
      return;
    }

    const auto = setting("openHandAutoSaves");
    await addUsedEntry(message, {
      id: ID, name: chosen.activity.name, img: feature.img, technique: chosen.key, target: target.name, auto,
      text: game.i18n.localize(`${I18N}.OpenHand.${auto ? "Rolled" : "Posted"}`)
    });
    if (auto && await askGM("openHandSave", { messageId: message.id, target: target.uuid })) return;
    if (auto) {
      const index = openEntry(game.messages.get(message.id) ?? message);
      if (index !== -1) await updateUsedEntry(message, index, { auto: false, text: game.i18n.localize(`${I18N}.OpenHand.Posted`) });
    }
    // The save activity spends nothing
    await chosen.activity.use(
      { consume: false },
      { configure: false },
      { data: { system: { targets: describeTargets([target]) }, flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } } } }
    );
  },

  usedTooltip(entry) {
    const values = { name: escape(entry.name), target: escape(entry.target ?? ""), distance: entry.distance ?? "" };
    if (entry.refunded) return game.i18n.format(`${I18N}.OpenHand.Undone`, values);
    if (entry.result) return game.i18n.format(`${I18N}.OpenHand.Result.${entry.result}`, values);
    return game.i18n.format(`${I18N}.OpenHand.${entry.auto ? "UsedAuto" : "Used"}`, values);
  },

  refund({ message, entryIndex }) {
    return askGM("openHandUndo", { messageId: message.id, index: entryIndex });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.OpenHand.UndoRequest`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** What every request starts with: the monk owns a Flurry hit and has the feature. */
function request(messageId, user) {
  const found = on() ? ownSpeaker(messageId, user) : null;
  if (!found || !flurryHit(found.message, user)) return null;
  const feature = featureItem(found.actor, IDENTIFIER);
  return feature ? { ...found, feature } : null;
}

/** Addle: a copy of the PHB Addled effect until the start of the target's next turn. */
registerSocketHandler("openHandAddle", async ({ messageId, target }, user) => {
  const found = request(messageId, user);
  if (!found || activeUse(found.message, ID)) return false;
  const { message, feature } = found;
  const activity = techniqueActivity(feature, "addle");
  const token = await requestedToken(message, target);
  if (!activity || !token) return false;
  const effect = await placeAddled(activity, token.actor, message);
  if (!effect) return false;
  await addUsedEntry(message, {
    id: ID, name: activity.name, img: feature.img, technique: "addle", target: token.name,
    text: game.i18n.localize(`${I18N}.OpenHand.Short.addle`), result: "addled",
    placed: { holder: token.actor.uuid, id: effect.id }, refundable: true
  });
});

async function placeAddled(activity, target, message) {
  let source = null;
  for (const profile of activity.applicableEffects ?? activity.effects ?? []) {
    source = await profileEffect(profile, activity.item);
    if (source) break;
  }
  const base = source?.toObject() ?? { name: game.i18n.localize(`${I18N}.OpenHand.Effect`), img: activity.item?.img ?? null };
  delete base._id;
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    origin: activity.uuid,
    ...untilYourNextTurn(target, "turnStart"),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: activity.item?.uuid ?? null, activity: activity.uuid, message: message.uuid } },
    flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } }
  });
  // A new Addle starts the old one over, and the tray's copy counts too
  const old = target.effects.filter(effect => effect.getFlag(MODULE_ID, CARD_FLAG)
    || (source && effect._stats?.duplicateSource === source.uuid)).map(effect => effect.id);
  if (old.length) await target.deleteEmbeddedDocuments("ActiveEffect", old);
  return ActiveEffect.implementation.create(data, { parent: target });
}

/** openHandAutoSaves: the GM rolls the save and applies a failure. */
registerSocketHandler("openHandSave", async ({ messageId, target }, user) => {
  if (!setting("openHandAutoSaves")) return false;
  const found = request(messageId, user);
  if (!found) return false;
  const { message, feature } = found;
  const index = openEntry(message);
  if (index === -1) return false;
  const entry = getUsedEntries(message)[index];
  if (entry.rolling) return false;
  const activity = techniqueActivity(feature, entry.technique);
  const token = await requestedToken(message, target);
  if (!activity || !token) return false;
  const ability = [...(activity.save?.ability ?? [])][0];
  const dc = activity.save?.dc?.value;
  if (!ability || !Number.isFinite(dc)) return false;
  // Marked first, so a second request finds nothing to do
  await updateUsedEntry(message, index, { rolling: true });
  // The save remembers its entry, so a reroll that succeeds can take the outcome back
  const link = { data: { flags: { [MODULE_ID]: { [SAVE_FLAG]: { damage: message.id, index } } } } };
  const roll = (await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, link))?.[0];
  if (!roll) return false;
  const outcome = roll.total >= dc ? { result: "saved" } : await applyOutcome(entry.technique, activity, token, message);
  await updateUsedEntry(message, index, { ...outcome, dc });
  // A reroll may have landed while the GM picked the distance
  const save = chatLog().findLast(each => each.getFlag?.(MODULE_ID, SAVE_FLAG)?.damage === message.id && each.getFlag(MODULE_ID, SAVE_FLAG).index === index);
  if (save) await retract(save);
});

/** A failed save: pushed up to 15 feet (the GM picks), or Prone. Returns the entry's new fields. */
async function applyOutcome(technique, activity, token, message) {
  if (technique === "topple") {
    if (token.actor.statuses?.has("prone")) return { result: "alreadyProne" };
    const prone = await token.actor.toggleStatusEffect("prone", { active: true });
    if (!prone?.update) return { result: "prone" };
    // Flagged, so a take-back removes only this Prone
    await prone.update({ [`flags.${MODULE_ID}.${TOPPLE_FLAG}`]: message.id });
    return { result: "prone", placed: { holder: token.actor.uuid, id: prone.id } };
  }
  const attacker = speakerToken(message);
  if (!attacker || attacker.parent !== token.parent) return { result: "pushFailed" };
  const distance = await pickPushDistance(activity.name, "fa-hand", token.name, [5, 10, 15]);
  if (!distance) return { result: "notPushed" };
  const pushed = await pushToken(attacker, token, Math.round(distance / 5));
  if (!pushed) return { result: "pushFailed" };
  if (!pushed.spaces) return { result: "blocked" };
  return {
    result: "pushed", distance: pushed.spaces * 5, refundable: true,
    pushed: { token: token.uuid, from: pushed.from, spaces: pushed.spaces }
  };
}

/** The monk's undo: move the target back or take Addled off. The damage stays. */
registerSocketHandler("openHandUndo", async ({ messageId, index }, user) => {
  const found = on() ? ownSpeaker(messageId, user) : null;
  if (!found) return false;
  const { message } = found;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== ID || !entry.refundable || entry.refunded) return false;
  if (entry.pushed?.spaces && !await pushBack(entry.pushed.token, entry.pushed.from)) return false;
  if (entry.placed) {
    const holder = await fromUuid(entry.placed.holder);
    const effect = holder?.effects?.get(entry.placed.id);
    // Only an effect this hit placed
    if (effect?.getFlag(MODULE_ID, CARD_FLAG) === message.id) await effect.delete();
  }
  await updateUsedEntry(message, index, { refunded: true });
});

/** Card mode: a save rolled from a posted Push or Topple card. The active GM applies a failure, once per creature. */
async function onSaveMessage(message) {
  if (!game.users.activeGM?.isSelf || !on() || !isSavingThrow(message)) return;
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
  const damage = damageId ? game.messages.get(damageId) : null;
  // Judged as the monk's player saw the hit
  if (!damage || !flurryHit(damage, damage.author ?? game.user)) return;
  const activity = card.getAssociatedActivity?.();
  const technique = techniqueOf(activity);
  if (activity?.type !== "save" || activity.item?.system?.identifier !== IDENTIFIER || !SAVES.includes(technique)) return;
  // The card must be the damage roller's own, with that hit still waiting for it
  const monk = ChatMessage.getSpeakerActor(damage.speaker);
  if (!monk || activity.actor?.uuid !== monk.uuid) return;
  const index = openEntry(damage);
  if (index === -1 || getUsedEntries(damage)[index].technique !== technique) return;

  const saver = ChatMessage.getSpeakerActor(message.speaker);
  if (!saver) return;
  const done = card.getFlag(MODULE_ID, "openHandDone") ?? [];
  if (done.includes(saver.uuid)) return;
  const targets = (card.system?.targets ?? []).map(each => each.actor ?? fromUuidSync(each.token ?? "", { strict: false })?.actor?.uuid);
  if (targets.length && !targets.includes(saver.uuid)) return;
  const token = (card.system?.targets ?? []).map(each => tokenDocument(each.token)).find(each => each?.actor === saver)
    ?? saver.token ?? saver.getActiveTokens?.(false, true)?.[0];
  const roll = message.rolls?.[0];
  const dc = roll?.options?.target ?? activity.save.dc.value;
  if (!roll || !token || !Number.isFinite(dc)) return;

  await card.setFlag(MODULE_ID, "openHandDone", [...done, saver.uuid]);
  const outcome = roll.total >= dc ? { result: "saved" } : await applyOutcome(technique, activity, token, damage);
  await updateUsedEntry(damage, index, { ...outcome, dc, saveId: message.id });
  // A reroll may have landed while the GM picked the distance
  await retract(game.messages.get(message.id) ?? message);
}

/* -------------------------------------------- */
/*  A failed save that later succeeds           */
/* -------------------------------------------- */

/** The damage message and entry this save decided, or null. A GM-rolled save links itself, a card-mode save through its card. */
function decidedBy(message) {
  const link = message.author?.isGM ? message.getFlag(MODULE_ID, SAVE_FLAG) : null;
  if (link) {
    const damage = game.messages.get(link.damage);
    const entry = damage ? getUsedEntries(damage)[link.index] : null;
    return entry?.id === ID ? { damage, index: link.index, entry } : null;
  }
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
  const damage = damageId ? game.messages.get(damageId) : null;
  if (!damage) return null;
  const index = getUsedEntries(damage).findIndex(entry => entry.id === ID && entry.saveId === message.id);
  return index === -1 ? null : { damage, index, entry: getUsedEntries(damage)[index] };
}

const retracting = new Set();

/** Countercharm, Heroic Inspiration and the like turned the failure into a success: take the outcome back, once. */
async function retract(message) {
  if (!game.users.activeGM?.isSelf || !on() || !message || retracting.has(message.id)) return;
  const found = decidedBy(message);
  if (!found || !FAILED.includes(found.entry.result) || found.entry.refunded) return;
  const { damage, index, entry } = found;
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? entry.dc;
  if (!roll || !Number.isFinite(dc) || roll.total < dc) return;

  retracting.add(message.id);
  try {
    // pushBack() checks the token still stands where the push left it
    const movedBack = entry.pushed?.spaces ? await pushBack(entry.pushed.token, entry.pushed.from) : true;
    if (entry.placed) {
      const holder = await fromUuid(entry.placed.holder);
      const effect = holder?.effects?.get(entry.placed.id);
      // Only the Prone this hit turned on
      if (effect?.getFlag(MODULE_ID, TOPPLE_FLAG) === damage.id) await effect.delete();
    }
    await updateUsedEntry(damage, index, { result: movedBack ? "rerolled" : "rerolledMoved", failedWith: entry.result, refundable: false });
  } finally {
    retracting.delete(message.id);
  }
}

/** updateChatMessage: only a change to the save's rolls can turn it into a success. */
function onSaveUpdate(message, changes) {
  if (!isSavingThrow(message)) return;
  if (!("rolls" in (changes ?? {})) && !foundry.utils.hasProperty(changes ?? {}, "flags.rsreforged.rolls")) return;
  return retract(message);
}

/** Watch saves rolled from the posted cards. Called from main.js during "init". */
export function initOpenHand() {
  Hooks.on("createChatMessage", guard("Open Hand Technique: applying the save result", onSaveMessage));
  Hooks.on("updateChatMessage", guard("Open Hand Technique: taking back a rerolled save", onSaveUpdate));
}
