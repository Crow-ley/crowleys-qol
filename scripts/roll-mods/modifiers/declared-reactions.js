import { MODULE_ID, I18N } from "../../constants.js";
import { setting, ruleOn, escape, guard } from "../../util.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { getUsedEntries, isAttackMessage, rollModeIntoD20, rulesVersion, resultKnown, misses, sourceOf } from "../rolls.js";
import { rollerOf, reactorsNear, reactorsAmongTargets, nearestToken, inReach, isHostile, cannotReact, targetActor } from "../reactions.js";
import { tokenDocument, oneTarget } from "../distance.js";
import { featureItem, changeSpent } from "../items.js";
import { markOf, holdsShield } from "../marks.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Protection, Warding Flare and Shadowy Dodge (How and Why 7t): using the feature places a mark.

/** on: who gets the mark. feet: how close the reactor must be to that creature. */
const DECLARED = {
  protection: { identifier: "protection", on: "ally", feet: 5 },
  wardingFlare: { identifier: "warding-flare", on: "attacker", feet: 30 },
  shadowyDodge: { identifier: "shadowy-dodge", on: "self" }
};

/** A use card older than this can't place a mark through the GM. */
const CARD_AGE = 10 * 60 * 1000;

/** The DECLARED key for an item, or null. */
function declaredKey(item) {
  const identifier = item?.system?.identifier;
  return Object.keys(DECLARED).find(key => DECLARED[key].identifier === identifier) ?? null;
}

/** The actor's item for the feature when they can use it right now, else null. */
function declaredReady(actor, key) {
  const item = featureItem(actor, DECLARED[key].identifier);
  const uses = item?.system?.uses;
  if (!item || cannotReact(actor) || (uses?.max && !(uses.value > 0))) return null;
  if (key === "protection" && !holdsShield(actor)) return null;
  return item;
}

/** The reactor has a token on the holder's scene within the table's feet. Not the item's range, which its owner can edit. */
function declaredInReach(key, reactor, holder) {
  const near = nearestToken(reactor, holder);
  return !!near && inReach(near.feet, DECLARED[key].feet);
}

function hasMark(actor, key) {
  return !!actor?.appliedEffects?.some(effect => !effect.disabled && markOf(effect)?.key === key);
}

function warnDeclared(key, data = {}) {
  ui.notifications.warn(game.i18n.format(`${I18N}.Declared.${key}`, data));
}

/* -------------------------------------------- */
/*  Placing the mark                            */
/* -------------------------------------------- */

/** Put the mark on `holder` until the reactor's next turn. Protection copies the PHB's "Protected" effect. */
async function createMark(key, item, activity, reactor, card, holder) {
  const source = await activity?.effects?.[0]?.getEffect?.() ?? null;
  const base = source?.toObject() ?? {
    name: item.name,
    img: item.img,
    description: game.i18n.format(`${I18N}.Declared.Effect.${key}`, { actor: escape(reactor.name), feature: escape(item.name) })
  };
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    ...untilYourNextTurn(reactor, "turnStart"),
    // Shown on the token in and out of combat
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { activity: activity?.uuid ?? null, message: card?.uuid ?? null } },
    flags: { [MODULE_ID]: { declared: key, by: reactor.uuid } }
  });
  // A new use replaces this reactor's older mark
  const old = holder.effects.filter(effect => effect.getFlag(MODULE_ID, "declared") === key
    && effect.getFlag(MODULE_ID, "by") === reactor.uuid).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create(data, { parent: holder });
}

/** dnd5e.preUseActivity: returning false cancels the use before dnd5e spends anything. */
function checkUse(activity, usageConfig) {
  const item = activity?.item;
  const key = declaredKey(item);
  if (!key || !ruleOn(key)) return;
  // Flare's PHB activity places a 30 ft emanation. The mark goes on the target, so skip it.
  if (key === "wardingFlare" && usageConfig?.create && typeof usageConfig.create === "object") usageConfig.create.measuredTemplate = false;
  const spec = DECLARED[key];
  if (spec.on === "self") return;
  const reactor = item.actor;
  const holder = oneTarget();
  if (!holder || holder.actor === reactor) {
    warnDeclared(spec.on === "ally" ? "TargetAlly" : "TargetAttacker", { feature: item.name });
    return false;
  }
  if (key === "protection" && !holdsShield(reactor)) {
    warnDeclared("NoShield", { feature: item.name, actor: reactor.name });
    return false;
  }
  if (!declaredInReach(key, reactor, holder)) {
    warnDeclared("OutOfRange", { feature: item.name, actor: reactor.name, target: holder.name, feet: spec.feet });
    return false;
  }
}

/** dnd5e.postUseActivity: the player used one of the three features. */
async function onUseActivity(activity, config, results) {
  const item = activity?.item;
  const reactor = item?.actor;
  const key = declaredKey(item);
  if (!key || !reactor?.isOwner || !ruleOn(key)) return;
  const card = results?.message ?? null;

  // checkUse() already refused a missing target, range or shield
  const holder = DECLARED[key].on === "self" ? reactor : oneTarget();
  if (!holder || holder.actor === reactor) return;

  const holderActor = holder.documentName === "Actor" ? holder : holder.actor;
  if (!holderActor) return;
  if (holderActor.isOwner) return createMark(key, item, activity, reactor, card, holderActor);
  if (!card) return warnDeclared("Refused", { feature: item.name });
  const done = await askGM("declaredMark", { key, messageId: card.id, holder: holder.uuid });
  if (!done && game.users.activeGM) warnDeclared("Refused", { feature: item.name });
}

/** GM side: the player can't change the holder, so the GM places the mark after checking the use card. */
registerSocketHandler("declaredMark", async ({ key, messageId, holder }, user) => {
  const spec = DECLARED[key];
  if (!spec || spec.on === "self" || !ruleOn(key)) return false;
  const card = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!card || card.type !== "usage" || card.getFlag(MODULE_ID, "declaredMark")) return false;
  if (Date.now() - card.timestamp > CARD_AGE) return false;
  const reactor = card.getAssociatedActor();
  const item = card.getAssociatedItem();
  if (!reactor || item?.actor?.uuid !== reactor.uuid || declaredKey(item) !== key) return false;
  if (!user.isGM && !reactor.testUserPermission(user, "OWNER")) return false;
  const token = typeof holder === "string" ? tokenDocument(holder) : null;
  if (!token?.actor || token.actor === reactor) return false;
  const activity = card.getAssociatedActivity?.() ?? item.system.activities?.contents[0];
  // Same checks as checkUse(): a reactor token on the holder's scene, in range, and Protection's shield
  if (!declaredInReach(key, reactor, token)) return false;
  if (key === "protection" && !holdsShield(reactor)) return false;
  // Claim the card first, so one use places one mark
  await card.setFlag(MODULE_ID, "declaredMark", token.uuid);
  await createMark(key, item, activity, reactor, card, token.actor);
});

/* -------------------------------------------- */
/*  The GM's hint tags                         */
/* -------------------------------------------- */

/** One [actor, nearest token] pair per actor on the scene that passes `test` within `feet` of `to`. */
function nearbyWith(scene, to, feet, test) {
  const found = new Map();
  for (const token of scene?.tokens ?? []) {
    const actor = token.actor;
    if (!actor || found.has(actor) || !test(actor, token)) continue;
    const near = nearestToken(actor, to);
    if (near && inReach(near.feet, feet)) found.set(actor, near.token);
  }
  return [...found.entries()];
}

function offer(key, actor, item, extra = {}) {
  return { key, mode: -1, who: "offer", by: actor.name, feature: item.name, off: true, offer: { key, actor: actor.uuid, item: item.uuid, ...extra } };
}

/** Off tags in the GM's attack dialog for creatures that could react. */
export function declaredOffers(attacker, target, token) {
  if (!game.user?.isGM || !attacker || !token) return [];
  const offers = [];
  const victim = target?.actor;
  try {
    if (victim && ruleOn("protection") && !hasMark(victim, "protection")) {
      const test = actor => actor !== attacker && actor !== victim && !!declaredReady(actor, "protection");
      for (const [actor, near] of nearbyWith(target.parent, target, 5, test)) {
        if (isHostile(near, token)) offers.push(offer("protection", actor, declaredReady(actor, "protection"), { holder: target.uuid, target: target.name }));
      }
    }
    if (ruleOn("wardingFlare") && !hasMark(attacker, "wardingFlare")) {
      const test = actor => actor !== attacker && !!declaredReady(actor, "wardingFlare");
      for (const [actor, near] of nearbyWith(token.parent, token, 30, test)) {
        if (isHostile(near, token)) offers.push(offer("wardingFlare", actor, declaredReady(actor, "wardingFlare")));
      }
    }
    if (victim && ruleOn("shadowyDodge") && !hasMark(victim, "shadowyDodge") && isHostile(target, token)) {
      const item = declaredReady(victim, "shadowyDodge");
      if (item) offers.push(offer("shadowyDodge", victim, item));
    }
  } catch (err) {
    console.error(`${MODULE_ID} | reaction hints failed`, err);
  }
  return offers;
}

/** dnd5e.rollAttackV2 on the GM's side: spend what a tag the GM turned on costs. */
export async function spendOffers(reasons) {
  if (!game.user?.isGM) return;
  for (const reason of reasons) {
    if (reason.who !== "offer" || reason.off || !reason.offer) continue;
    const item = await fromUuid(reason.offer.item);
    const reactor = item?.actor;
    if (!reactor) continue;
    if (reason.key === "wardingFlare") await changeSpent(item, 1);
    if (reason.key === "lucky" && (item.system.uses?.value ?? 0) > 0) await changeSpent(item, 1);
    // 2024 Protection keeps the disadvantage on the ally until the protector's next turn
    if (reason.key === "protection" && rulesVersion() === "modern") {
      const holder = tokenDocument(reason.offer.holder)?.actor;
      if (holder) await createMark("protection", item, item.system.activities?.contents[0], reactor, null, holder);
    }
  }
}

/* -------------------------------------------- */
/*  After the roll (setting lateAdvantage)      */
/* -------------------------------------------- */

/** This user can see that the attack missed every target. */
function visibleMiss(message, roll, user) {
  if (!resultKnown(user)) return false;
  const targets = message.system?.targets ?? [];
  return targets.length > 0 && targets.every(target => Number.isFinite(target?.ac) && misses(roll, target.ac));
}

/** The attack's targets as { index, token, actor }. */
function targetTokens(message) {
  return (message.system?.targets ?? []).map((descriptor, index) => ({ index, token: tokenDocument(descriptor?.token), actor: targetActor(descriptor) }))
    .filter(entry => entry.token && entry.actor);
}

/** The attack's target this protector stands next to, or null. */
function protectedTarget(message, protector) {
  return targetTokens(message).find(({ token, actor }) => {
    if (actor === protector) return false;
    const near = nearestToken(protector, token);
    return near && inReach(near.feet, 5);
  }) ?? null;
}

function hasDisadvantage(roll) {
  return roll?.options?.advantageMode === CONFIG.Dice.D20Roll.ADV_MODE.DISADVANTAGE;
}

/** One late button for all three features: disadvantage on a rolled attack. */
export const lateDeclared = {
  id: "lateDeclared",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],
  enabled: () => setting("lateAdvantage"),

  appliesTo(message, roll) {
    return isAttackMessage(message) && !hasDisadvantage(roll);
  },

  findSources({ message, roll, user, used }) {
    if (used.some(entry => entry.id === this.id && !entry.refunded) || visibleMiss(message, roll, user)) return [];
    const roller = rollerOf(message);
    const rollerToken = roller.token;
    if (!rollerToken) return [];
    const sources = [];
    const seen = new Set();
    const add = (actor, key) => {
      const item = declaredReady(actor, key);
      if (!item || seen.has(`${actor.uuid}.${key}`)) return;
      seen.add(`${actor.uuid}.${key}`);
      const label = game.i18n.format(`${I18N}.Declared.Late.${key}`, { name: escape(item.name), actor: escape(actor.name) });
      sources.push({ actor, source: sourceOf(item, label) });
    };

    if (ruleOn("protection")) {
      for (const { token, actor: victim } of targetTokens(message)) {
        const near = reactorsNear(token, user, 5, actor => actor !== victim && actor !== roller.actor && !!declaredReady(actor, "protection"));
        for (const { actor, token: own } of near) if (isHostile(own, rollerToken)) add(actor, "protection");
      }
    }
    if (ruleOn("wardingFlare")) {
      for (const { actor, token } of reactorsNear(rollerToken, user, 30, actor => actor !== roller.actor && !!declaredReady(actor, "wardingFlare"))) {
        if (isHostile(token, rollerToken)) add(actor, "wardingFlare");
      }
    }
    if (ruleOn("shadowyDodge")) {
      for (const { actor } of reactorsAmongTargets(message, user, actor => !!declaredReady(actor, "shadowyDodge"))) add(actor, "shadowyDodge");
    }
    return sources;
  },

  /** GM side: check again, roll the second d20, then spend. */
  async apply({ message, rollIndex, roll, actor, source: item }) {
    const key = declaredKey(item);
    if (!key || !ruleOn(key) || hasDisadvantage(roll) || !declaredReady(actor, key)) return false;
    if (getUsedEntries(message).some(entry => entry.id === this.id && !entry.refunded)) return false;
    const roller = rollerOf(message);
    let holder = null;
    if (key === "protection") {
      const found = protectedTarget(message, actor);
      if (!found || !roller.token || !isHostile(nearestToken(actor, found.token)?.token, roller.token)) return false;
      holder = found.actor;
    } else if (key === "wardingFlare") {
      const near = roller.token ? nearestToken(actor, roller.token) : null;
      if (!near || !inReach(near.feet, 30) || !isHostile(near.token, roller.token)) return false;
    } else if (!targetTokens(message).some(entry => entry.actor === actor)) {
      return false;
    }

    const info = await rollModeIntoD20(message, rollIndex, -1, info => ({
      id: this.id,
      key,
      name: item.name,
      img: item.img,
      text: String(info.kept),
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      previous: info.previous,
      rolled: info.rolled,
      kept: info.kept,
      cancelled: info.cancelled
    }));
    if (!info) return false;
    if (key === "wardingFlare") await changeSpent(item, 1);
    if (holder && rulesVersion() === "modern") {
      await createMark("protection", item, item.system.activities?.contents[0], actor, null, holder);
    }
    return true;
  },

  usedTooltip(entry) {
    const data = { name: escape(entry.name), actor: escape(entry.actorName), previous: entry.previous, rolled: entry.rolled, kept: entry.kept };
    return game.i18n.format(`${I18N}.Declared.Late.${entry.cancelled ? "UsedCancelled" : "Used"}`, data);
  },

  refusedText(item) {
    return game.i18n.format(`${I18N}.Declared.Late.Refused`, { name: escape(item.name) });
  }
};

export function initDeclaredReactions() {
  Hooks.on("dnd5e.preUseActivity", guard("checking a reaction's target", checkUse));
  Hooks.on("dnd5e.postUseActivity", guard("placing a reaction's mark", onUseActivity));
}
