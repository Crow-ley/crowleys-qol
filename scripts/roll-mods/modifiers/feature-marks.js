import { MODULE_ID, I18N } from "../../constants.js";
import { ruleOn, escape, guard } from "../../util.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { isAttackMessage, isD20, addUsedEntry, resultKnown, misses, rollTarget, rollsChanged, sourceOf } from "../rolls.js";
import { tokenDocument, oneTarget } from "../distance.js";
import { featureItem, profileEffect } from "../items.js";
import { markOf, aimedAt, usedBy } from "../marks.js";
import { targetActor, nearestToken, inReach } from "../reactions.js";
import { registerFeatureOption } from "../feature-options.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Marks that class features place (1.1.1, How and Why 7zzd). marks.js reads them at roll time.

/** Features whose own activity puts the mark on the one targeted creature. feet: how close it must be. */
const PLACED = {
  vowOfEnmity: { identifier: "vow-of-enmity", feet: 30 },
  feintingAttack: { identifier: "feinting-attack", feet: 5 },
  multiattackDefense: { identifier: "defensive-tactics" }
};

const ELDRITCH_STRIKE = "eldritch-strike";
/** Defensive Tactics' option, which the PHB item doesn't record. */
const TACTICS_FLAG = "defensiveTactics";
const TACTICS = ["multiattack", "escape"];
/** A use card older than this can't place a mark through the GM. */
const CARD_AGE = 10 * 60 * 1000;

function keyFor(item) {
  const identifier = item?.system?.identifier;
  return Object.keys(PLACED).find(key => PLACED[key].identifier === identifier) ?? null;
}

function sameActor(a, b) {
  return !!a?.uuid && a.uuid === b?.uuid;
}

function warn(key, data = {}) {
  ui.notifications.warn(game.i18n.format(`${I18N}.FeatureMarks.${key}`, data));
}

function isMarkFrom(effect, key, by) {
  return !effect.disabled && effect.getFlag?.(MODULE_ID, "mark") === key && effect.getFlag?.(MODULE_ID, "by") === by.uuid;
}

/** A mark still working: core keeps a run-out effect in combat with duration.expired set. */
function isLiveMarkFrom(effect, key, by) {
  return isMarkFrom(effect, key, by) && effect.active !== false && !effect.duration?.expired;
}

/** Until the end of a turn: the actor's own, or with `current` the one going on now. Outside combat, one round. */
function untilTurnEnds(actor, { current = false } = {}) {
  const combat = game.combats?.find(c => c.started && c.getCombatantsByActor?.(actor)?.length);
  const combatant = current ? combat?.combatant : combat?.getCombatantsByActor(actor)[0];
  if (!combatant) return { start: { time: game.time.worldTime }, duration: { value: 1, units: "rounds", expiry: null } };
  return {
    start: {
      combat: combat.id, combatant: combatant.id, initiative: combatant.initiative ?? null,
      round: combat.round, turn: combat.turn, time: game.time.worldTime
    },
    // No turns left, so core ends it at that combatant's turnEnd
    duration: { value: 0, units: "turns", expiry: "turnEnd" }
  };
}

/* -------------------------------------------- */
/*  Placing a mark                              */
/* -------------------------------------------- */

/** A copy of the feature's PHB effect on `holder`, flagged as this reactor's mark. A new one replaces the old. */
async function createFeatureMark(key, item, activity, reactor, card, holder, scene = null) {
  const source = await profileEffect(activity?.effects?.[0], item);
  const base = source?.toObject?.() ?? { name: item.name, img: item.img };
  // Vow of Enmity lasts a minute; the others end with the turn
  const timing = key === "vowOfEnmity"
    ? { duration: { value: 1, units: "minutes", expiry: null } }
    : key === "multiattackDefense" ? untilTurnEnds(holder, { current: true }) : untilTurnEnds(reactor);
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    ...timing,
    description: game.i18n.format(`${I18N}.FeatureMarks.Effect.${key}`, { actor: escape(reactor.name), feature: escape(item.name) }),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: activity ? { activity: activity.uuid, message: card?.uuid ?? null } : { item: item.uuid, message: card?.uuid ?? null } },
    flags: { [MODULE_ID]: { mark: key, by: reactor.uuid } }
  });
  const old = holder.effects.filter(effect => isMarkFrom(effect, key, reactor)).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  // One vow at a time: an older vow on another creature ends
  if (key === "vowOfEnmity") await dropOldVows(reactor, scene, holder);
  await ActiveEffect.implementation.create(data, { parent: holder });
}

async function dropOldVows(reactor, scene, keep) {
  const seen = new Set();
  for (const token of scene?.tokens ?? []) {
    const actor = token.actor;
    if (!actor || actor === keep || seen.has(actor) || !actor.isOwner) continue;
    seen.add(actor);
    const ids = actor.effects.filter(effect => isMarkFrom(effect, "vowOfEnmity", reactor)).map(effect => effect.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}

/** The reactor has a token on the holder's scene within the table's feet. Not the item's range, which its owner can edit. */
function holderInReach(key, reactor, holder) {
  const feet = PLACED[key].feet;
  if (!feet) return true;
  const near = nearestToken(reactor, holder);
  return !!near && inReach(near.feet, feet);
}

/** dnd5e.preUseActivity: refuse before dnd5e spends anything when the target is missing or too far. */
function checkUse(activity) {
  const item = activity?.item;
  const key = keyFor(item);
  if (!key || !ruleOn(key)) return;
  const reactor = item.actor;
  const holder = oneTarget();
  if (!holder?.actor || holder.actor === reactor) {
    warn("NeedTarget", { feature: item.name });
    return false;
  }
  if (!holderInReach(key, reactor, holder)) {
    warn("OutOfRange", { feature: item.name, actor: reactor.name, target: holder.name, feet: PLACED[key].feet });
    return false;
  }
}

/** Feinting Attack's PHB activity rolls its die on use; the feint rolls nothing, since the Maneuver button adds the die to the hit. */
export function quietFeint(activity, usageConfig, dialogConfig, messageConfig) {
  if (keyFor(activity?.item) !== "feintingAttack" || !ruleOn("feintingAttack")) return;
  if (usageConfig) usageConfig.subsequentActions = false;
  // RSR's quick roll reads its own card flag after the use, whatever subsequentActions says
  const rsr = messageConfig?.data?.flags?.rsreforged;
  if (rsr?.quickRoll) rsr.quickRoll = false;
}

/** dnd5e.postUseActivity: the feature was used with one creature targeted. */
async function onUseActivity(activity, config, results) {
  const item = activity?.item;
  const reactor = item?.actor;
  const key = keyFor(item);
  if (!key || !reactor?.isOwner || !ruleOn(key)) return;
  const holder = oneTarget();
  if (!holder?.actor || holder.actor === reactor) return;
  const card = results?.message ?? null;
  // A player's vow goes through the GM even on a creature they own, so an older vow on one they don't is ended too
  const viaGM = key === "vowOfEnmity" && !game.user.isGM && !!game.users.activeGM && !!card;
  if (holder.actor.isOwner && !viaGM) return createFeatureMark(key, item, activity, reactor, card, holder.actor, holder.parent);
  if (!card) return warn("Refused", { feature: item.name });
  const done = await askGM("featureMark", { key, messageId: card.id, holder: holder.uuid });
  if (!done && game.users.activeGM) warn("Refused", { feature: item.name });
}

/** Cards the GM already placed a mark for. The card's own flag is its author's to clear. */
const claimedCards = new Set();

/** GM side: the mark goes on a creature the player doesn't own, after checking the use card. */
registerSocketHandler("featureMark", async ({ key, messageId, holder }, user) => {
  if (!PLACED[key] || !ruleOn(key)) return false;
  const card = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!card || card.type !== "usage" || card.getFlag(MODULE_ID, "featureMark") || claimedCards.has(card.id)) return false;
  if (Date.now() - card.timestamp > CARD_AGE) return false;
  const reactor = card.getAssociatedActor();
  const item = card.getAssociatedItem();
  if (!reactor || item?.actor?.uuid !== reactor.uuid || keyFor(item) !== key) return false;
  if (!user.isGM && !reactor.testUserPermission(user, "OWNER")) return false;
  const token = typeof holder === "string" ? tokenDocument(holder) : null;
  if (!token?.actor || token.actor === reactor || !holderInReach(key, reactor, token)) return false;
  // Claimed first, so one use places one mark
  claimedCards.add(card.id);
  await card.setFlag(MODULE_ID, "featureMark", token.uuid);
  const activity = card.getAssociatedActivity?.() ?? null;
  await createFeatureMark(key, item, activity, reactor, card, token.actor, token.parent);
});

/* -------------------------------------------- */
/*  Multiattack Defense on every hit            */
/* -------------------------------------------- */

const marked = new Set();

/** On the active GM's browser: an attack that hits a Hunter with Multiattack Defense marks the attacker for the turn. */
async function onAttackMessage(message) {
  if (!game.users.activeGM?.isSelf || !ruleOn("multiattackDefense") || !isAttackMessage(message)) return;
  const roll = (message.rolls ?? []).find(isD20);
  const attacker = roll ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!attacker) return;
  for (const descriptor of message.system?.targets ?? []) {
    const ranger = targetActor(descriptor);
    if (!ranger || sameActor(ranger, attacker)) continue;
    const feature = featureItem(ranger, PLACED.multiattackDefense.identifier);
    // Escape the Horde has no mark; no option chosen yet counts as Multiattack Defense
    if (!feature || feature.getFlag(MODULE_ID, TACTICS_FLAG) === "escape") continue;
    const ac = descriptor?.ac;
    if (!Number.isFinite(ac) || misses(roll, ac)) continue;
    const once = `${message.id}.${ranger.uuid}`;
    if (marked.has(once) || attacker.effects.some(effect => isLiveMarkFrom(effect, "multiattackDefense", ranger))) continue;
    marked.add(once);
    if (marked.size > 200) marked.clear();
    const activities = feature.system.activities;
    const activity = activities?.find?.(each => each.effects?.length) ?? null;
    await createFeatureMark("multiattackDefense", feature, activity, ranger, null, attacker);
  }
}

/* -------------------------------------------- */
/*  Eldritch Strike                             */
/* -------------------------------------------- */

/** The mark sits on the fighter, aimed at the creature (like Studied Attacks), so no GM is needed. */
async function placeStruck(actor, item, target) {
  const old = actor.effects.filter(effect => effect.getFlag(MODULE_ID, "mark") === "eldritchStrike"
    && aimedAt(effect, { uuid: target.uuid, actor: { uuid: target.actor } })).map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create({
    name: `${item.name}: ${target.name}`,
    img: item.img,
    description: game.i18n.format(`${I18N}.FeatureMarks.Effect.eldritchStrike`, { feature: escape(item.name), target: escape(target.name) }),
    ...untilYourNextTurn(actor, "turnEnd"),
    system: { origin: { item: item.uuid } },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { mark: "eldritchStrike", target: target.uuid, targetActor: target.actor } }
  }, { parent: actor });
}

/** dnd5e.rollAttackV2 on the roller's browser: a weapon hit the player can see places the mark. */
export async function onEldritchStrikeRoll(rolls, subject) {
  const actor = subject?.actor;
  if (!ruleOn("eldritchStrike") || !actor?.isOwner || !resultKnown() || subject?.item?.type !== "weapon") return;
  const item = featureItem(actor, ELDRITCH_STRIKE);
  const target = oneTarget();
  const roll = rolls?.[0];
  const ac = rollTarget(roll);
  if (!item || !target?.actor || target.actor === actor || ac === null || misses(roll, ac)) return;
  await placeStruck(actor, item, { uuid: target.uuid, name: target.name, actor: target.actor.uuid });
}

/** The attack's one saved target, if it isn't the attacker. */
function messageTarget(message, actor) {
  const targets = message.system?.targets ?? [];
  const target = targets.length === 1 ? targets[0] : null;
  if (!target?.token || !target.actor || target.actor === actor.uuid) return null;
  return { uuid: target.token, name: target.name ?? "", actor: target.actor };
}

/** While the player can't see hit or miss, a button under the weapon attack places the mark once the GM says it hit. */
export const eldritchStrike = {
  id: "eldritchStrike",
  rollType: "d20",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => ruleOn("eldritchStrike"),

  findSource(actor, { message }) {
    if (resultKnown() || !isAttackMessage(message) || message.getAssociatedItem?.()?.type !== "weapon") return null;
    const target = messageTarget(message, actor);
    const item = target ? featureItem(actor, ELDRITCH_STRIKE) : null;
    if (!item) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.FeatureMarks.Strike.Button`, { name: escape(item.name), target: escape(target.name) }));
  },

  async use({ message, actor, source }) {
    const item = featureItem(actor, ELDRITCH_STRIKE);
    const target = messageTarget(message, actor);
    if (!item || !target) return;
    await placeStruck(actor, item, target);
    await addUsedEntry(message, { id: this.id, name: source.name, img: source.img, text: target.name, target: target.name });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.FeatureMarks.Strike.Used`, { name: escape(entry.name), target: escape(entry.target) });
  }
};

/** A save against the fighter's spell: Disadvantage from our mark on the fighter, or the PHB "Struck" effect on the creature. */
export function eldritchStrikeReasons(actor, message) {
  if (!ruleOn("eldritchStrike") || !actor) return [];
  const originId = message?.data?.system?.origin;
  const card = originId ? game.messages?.get(originId) : null;
  const spell = card?.getAssociatedItem?.();
  const caster = spell?.type === "spell" ? (spell.actor ?? card.getAssociatedActor?.() ?? null) : null;
  if (!caster || sameActor(caster, actor)) return [];
  const token = actor.token ?? actor.getActiveTokens?.(false, true)?.[0]?.document ?? null;
  const self = { uuid: token?.uuid ?? null, actor };
  const live = effect => !effect.disabled && effect.active !== false;
  const effect = (caster.appliedEffects ?? []).find(each => live(each) && each.getFlag?.(MODULE_ID, "mark") === "eldritchStrike" && aimedAt(each, self))
    ?? (actor.appliedEffects ?? []).find(each => live(each) && markOf(each)?.key === "eldritchStrike" && sameActor(usedBy(each), caster));
  if (!effect) return [];
  const feature = featureItem(caster, ELDRITCH_STRIKE);
  return [{ key: "eldritchStrike", mode: -1, who: "mark", spell: feature?.name ?? effect.name, by: caster.name, effect: effect.uuid }];
}

export function initFeatureMarks() {
  Hooks.on("dnd5e.preUseActivity", guard("checking a feature mark's target", checkUse));
  Hooks.on("dnd5e.postUseActivity", guard("placing a feature mark", onUseActivity));
  // On "ready", so it runs after RSR's init-time hook has set its quick roll flag
  Hooks.once("ready", () => Hooks.on("dnd5e.preUseActivity", guard("Feinting Attack's roll", quietFeint)));
  Hooks.on("createChatMessage", guard("Multiattack Defense", onAttackMessage));
  Hooks.on("updateChatMessage", guard("Multiattack Defense", (message, changes) => {
    if (rollsChanged(changes)) return onAttackMessage(message);
  }));
  registerFeatureOption({
    identifier: PLACED.multiattackDefense.identifier, flag: TACTICS_FLAG, choices: TACTICS, lang: "FeatureMarks.Tactics", icon: "fa-shield",
    enabled: () => ruleOn("multiattackDefense")
  });
}
