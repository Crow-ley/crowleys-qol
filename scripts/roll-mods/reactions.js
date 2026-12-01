import { MODULE_ID, I18N } from "../constants.js";
import { askGM, registerSocketHandler, visibleTo } from "../socket.js";
import { USED, isAttackMessage, getRolls, getUsedEntries, isD20, isDamage, misses, rollTarget, rollsUpdate, rulesVersion, updateRollMessage, withRollLock } from "./rolls.js";
import { speakerToken, gapIn, tokenDocument } from "./distance.js";
import { sourceItem } from "./marks.js";
import { chatLog, guard, setting } from "../util.js";
import { featureItem } from "./items.js";

// Reactions on someone else's roll (How and Why 7o). The fields are in CLAUDE.md.

const REACTIONS = new Map();

/** Requests the GM side is working on, so a double click can't spend twice. */
const BUSY = new Set();

/** Add a reaction. Called from main.js during "init". */
export function registerReaction(reaction) {
  REACTIONS.set(reaction.id, reaction);
}

export function getReaction(id) {
  return REACTIONS.get(id);
}

/** Shield and Defensive Duelist change what an earlier attack's button says, so the attacks against that creature are redrawn. */
function redrawAttacksAgainst(effect) {
  const actor = effect?.parent;
  if (actor?.documentName !== "Actor") return;
  if (!effect.getFlag?.(MODULE_ID, "defensiveDuelist") && sourceItem(effect)?.system?.identifier !== "shield") return;
  for (const message of chatLog().slice(-30)) {
    if (isAttackMessage(message) && message.system?.targets?.some(target => target.actor === actor.uuid)) ui.chat?.updateMessage(message);
  }
}

/** Called from main.js during "init". */
export function initReactions() {
  for (const name of ["createActiveEffect", "deleteActiveEffect"]) Hooks.on(name, guard("redraw attacks", redrawAttacksAgainst));
}

/** Is this reaction on for this world's rules and settings? */
function isActive(reaction) {
  if (reaction.rules && !reaction.rules.includes(rulesVersion())) return false;
  return !reaction.enabled || reaction.enabled();
}

/* -------------------------------------------- */
/*  Shared checks                               */
/* -------------------------------------------- */

/** The creature that made the roll, and its token if it has one in a scene. */
export function rollerOf(message) {
  return { actor: ChatMessage.getSpeakerActor(message.speaker), token: speakerToken(message) };
}

/** Does any player (not a GM) own this actor? */
function playerOwned(actor) {
  return game.users.some(user => !user.isGM && actor.testUserPermission(user, "OWNER"));
}

/** A player is offered the actors they own. A GM is offered only actors no player owns. */
export function offeredTo(actor, user) {
  if (user.isGM) return !playerOwned(actor);
  return actor.testUserPermission(user, "OWNER");
}

/** May this user react with this actor? The GM side's check. */
function mayReactWith(actor, user) {
  return user.isGM || actor.testUserPermission(user, "OWNER");
}

/** One Friendly and one Hostile token. Neutral and Secret are on nobody's side. */
export function isHostile(a, b) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const pair = [a?.disposition, b?.disposition];
  return pair.includes(FRIENDLY) && pair.includes(HOSTILE);
}

/** Was this attack rolled before an AC bonus that is up now? True when every saved AC for the actor is `bonus` or more below its AC today. */
export function predatesBonus(message, actor, bonus) {
  const now = actor.system?.attributes?.ac?.value;
  const saved = targetIndexesOf(message, actor).map(index => message.system.targets[index]?.ac).filter(Number.isFinite);
  return Number.isFinite(now) && bonus > 0 && saved.length > 0 && saved.every(ac => ac + bonus <= now);
}

/** Incapacitated or dead creatures take no reaction. */
export function cannotReact(actor) {
  return !!actor.statuses?.has("incapacitated") || !!actor.statuses?.has("dead");
}

/** The actor's token nearest to `to` on the same scene, as { token, feet }, or null. */
export function nearestToken(actor, to) {
  let best = null;
  for (const token of to?.parent?.tokens ?? []) {
    if (token === to || token.actor !== actor) continue;
    const feet = gapIn(token, to, "ft");
    if (feet === null) continue;
    if (!best || feet < best.feet) best = { token, feet };
  }
  return best;
}

/** Within this many feet, with withinFeet()'s half foot of slack. */
export function inReach(feet, limit) {
  return feet !== null && feet <= limit + 0.5;
}

/** This user's creatures within `feet` of the roller, one { actor, token, feet } per actor. */
export function reactorsNear(rollerToken, user, feet, has = () => true) {
  const found = new Map();
  const skipped = new Set();
  for (const token of rollerToken?.parent?.tokens ?? []) {
    const actor = token.actor;
    if (!actor || token === rollerToken || found.has(actor) || skipped.has(actor)) continue;
    if (!has(actor) || !offeredTo(actor, user)) {
      skipped.add(actor);
      continue;
    }
    const near = nearestToken(actor, rollerToken);
    if (near && inReach(near.feet, feet)) found.set(actor, { actor, ...near });
  }
  return [...found.values()];
}

/* -------------------------------------------- */
/*  The creatures an attack targets             */
/* -------------------------------------------- */

/** The creature behind a saved target descriptor { token, actor, name, ac }. The token's own actor wins. */
export function targetActor(descriptor) {
  const token = tokenDocument(descriptor?.token);
  if (token?.actor) return token.actor;
  const actor = typeof descriptor?.actor === "string" ? fromUuidSync(descriptor.actor, { strict: false }) : null;
  return actor?.documentName === "Actor" ? actor : null;
}

/** Positions in message.system.targets that stand for this actor, compared by uuid. */
export function targetIndexesOf(message, actor) {
  const indexes = [];
  (message.system?.targets ?? []).forEach((descriptor, index) => {
    if (targetActor(descriptor)?.uuid === actor.uuid) indexes.push(index);
  });
  return indexes;
}

/** This user's creatures among an attack's targets. `allForGM` offers the GM all of them (Shield). `anyState` keeps Incapacitated ones (not a reaction). */
export function reactorsAmongTargets(message, user, has = () => true, { allForGM = false, anyState = false } = {}) {
  const offered = actor => (allForGM && user.isGM) || offeredTo(actor, user);
  const found = new Map();
  const skipped = new Set();
  (message.system?.targets ?? []).forEach((descriptor, index) => {
    const actor = targetActor(descriptor);
    if (!actor || skipped.has(actor)) return;
    if (found.has(actor)) {
      found.get(actor).indexes.push(index);
      return;
    }
    if (!has(actor) || !offered(actor) || (!anyState && cannotReact(actor))) {
      skipped.add(actor);
      return;
    }
    found.set(actor, { actor, indexes: [index] });
  });
  return [...found.values()];
}

function savedTargets(message) {
  return foundry.utils.deepClone(message.system?.toObject?.()?.targets ?? message.system?.targets ?? []);
}

/** The update that sets the attack roll's options.target, when it still equals `from`. Empty otherwise. */
function rollTargetUpdate(message, from, to) {
  const rolls = getRolls(message);
  const rollIndex = rolls.findIndex(isD20);
  const roll = rolls[rollIndex];
  if (!roll || rollTarget(roll) !== from) return {};
  const changed = Roll.fromData(roll.toJSON());
  changed.options.target = to;
  rolls[rollIndex] = changed;
  return rollsUpdate(message, rolls);
}

/** GM side: raise the saved AC of some targets and add the used entry in one update (How and Why 7q). `miss` blanks the AC instead, which dnd5e shows as a miss even on a Critical Hit. */
export async function changeTargetAC(message, indexes, delta, usedEntry, { miss = false } = {}) {
  const targets = savedTargets(message);
  const acChanges = [];
  for (const index of new Set(indexes)) {
    const target = targets[index];
    if (!target || !Number.isFinite(target.ac)) continue;
    const after = miss ? null : target.ac + delta;
    acChanges.push({ index, token: target.token ?? null, before: target.ac, after });
    target.ac = after;
  }
  if (!acChanges.length) return null;

  const { before, after } = acChanges[0];
  const rollUpdate = targets.length === 1 && !miss ? rollTargetUpdate(message, before, after) : {};
  const rollTargetBefore = Object.keys(rollUpdate).length ? before : null;
  const entry = { ...usedEntry, acChanges, rollTargetBefore };
  await updateRollMessage(message, { "system.targets": targets, ...rollUpdate, [USED]: [...getUsedEntries(message), entry] });
  return entry;
}

/** GM side: undo a changeTargetAC() entry, only while each target still has the AC the entry left. */
export async function restoreTargetAC(message, entryIndex, entry) {
  const changes = entry?.acChanges ?? [];
  if (!changes.length) return false;
  const targets = savedTargets(message);
  for (const { index, before, after } of changes) {
    if (targets[index]?.ac !== after) return false;
    targets[index].ac = before;
  }
  const rollUpdate = entry.rollTargetBefore === null || entry.rollTargetBefore === undefined
    ? {} : rollTargetUpdate(message, changes[0].after, entry.rollTargetBefore);

  const used = getUsedEntries(message);
  used[entryIndex] = { ...used[entryIndex], refunded: true };
  await updateRollMessage(message, { "system.targets": targets, ...rollUpdate, [USED]: used });
  return true;
}

/* -------------------------------------------- */
/*  Buttons                                     */
/* -------------------------------------------- */

/** Every reaction this user could use on a roll, as { reaction, actor, source }, for engine.js to draw. */
export function reactionSources(message, roll, rollIndex, rollType, used) {
  if (!REACTIONS.size || !roll) return [];
  const found = [];
  for (const reaction of REACTIONS.values()) {
    if (!reaction.rollTypes.includes(rollType) || !isActive(reaction)) continue;
    try {
      if (!reaction.appliesTo(message, roll, rollType)) continue;
      const sources = reaction.findSources({ message, roll, rollIndex, rollType, user: game.user, used }) ?? [];
      for (const { actor, source } of sources) found.push({ reaction, actor, source });
    } catch (err) {
      console.error(`${MODULE_ID} | ${reaction.id}: findSources failed`, err);
    }
  }
  return found;
}

/** A reaction button was clicked: collect what it needs here, then ask the GM. */
export async function useReaction(button, event) {
  const reaction = REACTIONS.get(button.dataset.reaction);
  const message = game.messages.get(button.dataset.messageId);
  const actor = fromUuidSync(button.dataset.actorUuid);
  const source = fromUuidSync(button.dataset.sourceUuid);
  if (!reaction || !message || !actor || !source) {
    button.remove();
    return;
  }

  const rollIndex = Number(button.dataset.rollIndex);
  let data = {};
  if (reaction.prepare) {
    data = await reaction.prepare({ message, rollIndex, actor, source, event });
    // The player closed a prompt
    if (data === null) return;
  }

  const done = await askGM("reaction", {
    id: reaction.id, messageId: message.id, rollIndex, actorUuid: actor.uuid, sourceUuid: source.uuid, data
  });
  // askGM already warned when no GM is connected
  if (!done && game.users.activeGM) {
    ui.notifications.warn(reaction.refusedText?.(source)
      ?? game.i18n.format(`${I18N}.Reactions.Refused`, { name: source.name }));
  }
}

export async function undoReaction(message, entryIndex, entry) {
  const done = await askGM("reactionUndo", { messageId: message.id, entryIndex });
  if (!done && game.users.activeGM) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Reactions.UndoRefused`, { name: entry.name ?? "" }));
  }
  return done;
}

/** May this user undo this entry? Only the owner of the creature that reacted. */
export function canUndo(entry) {
  const reaction = REACTIONS.get(entry.id);
  if (!reaction?.undo || !entry.refundable || entry.refunded) return false;
  // The GM may keep every undo to themselves (setting undoGMOnly)
  if (!game.user.isGM && setting("undoGMOnly")) return false;
  const actor = entry.actorUuid ? fromUuidSync(entry.actorUuid, { strict: false }) : null;
  return !!actor?.isOwner;
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

registerSocketHandler("reaction", async ({ id, messageId, rollIndex, actorUuid, sourceUuid, data }, user) => {
  const reaction = REACTIONS.get(id);
  if (!reaction || !isActive(reaction)) return false;
  const message = game.messages.get(messageId);
  if (!message || !visibleTo(message, user) || !Number.isInteger(rollIndex)) return false;
  const roll = getRolls(message)[rollIndex];
  const rollType = isD20(roll) ? "d20" : isDamage(roll) ? "damage" : null;
  if (!rollType || !reaction.rollTypes.includes(rollType)) return false;
  if (!reaction.appliesTo(message, roll, rollType)) return false;

  if (typeof actorUuid !== "string" || typeof sourceUuid !== "string") return false;
  const actor = await fromUuid(actorUuid);
  if (actor?.documentName !== "Actor" || !mayReactWith(actor, user)) return false;
  // The feature or effect must belong to that actor
  const source = await fromUuid(sourceUuid);
  if (!source || (source.actor ?? source.parent) !== actor) return false;

  const key = `${messageId}.${id}.${actorUuid}`;
  if (BUSY.has(key)) return false;
  BUSY.add(key);
  try {
    // One reaction at a time per message, so a second one sees the first's entry (one Countercharm per save)
    return await withRollLock(`reaction.${messageId}`, async () => {
      const current = getRolls(message)[rollIndex];
      if (!current) return false;
      return reaction.apply({
        message, rollIndex, roll: current, rollType, actor, source, data: data && typeof data === "object" ? data : {}, user
      });
    });
  } finally {
    BUSY.delete(key);
  }
});

registerSocketHandler("reactionUndo", async ({ messageId, entryIndex }, user) => {
  const message = game.messages.get(messageId);
  if (!message || !Number.isInteger(entryIndex)) return false;
  const entry = getUsedEntries(message)[entryIndex];
  const reaction = entry ? REACTIONS.get(entry.id) : null;
  if (!reaction?.undo || !entry.refundable || entry.refunded) return false;
  if (!user.isGM && setting("undoGMOnly")) return false;
  const actor = typeof entry.actorUuid === "string" ? await fromUuid(entry.actorUuid) : null;
  if (actor?.documentName !== "Actor" || !mayReactWith(actor, user)) return false;
  return reaction.undo({ message, entryIndex, entry, actor, user });
});

/** The actor's target indexes the attack hits by the saved AC. */
export function hitTargetIndexes(message, roll, actor) {
  return targetIndexesOf(message, actor).filter(index => {
    const ac = message.system.targets[index]?.ac;
    return Number.isFinite(ac) && !misses(roll, ac);
  });
}

/** The actor's feature with this identifier, when the actor can react and the feature has a use left. */
export function featureWithUse(actor, identifier) {
  const feature = featureItem(actor, identifier);
  if (!feature || cannotReact(actor)) return null;
  return (feature.system.uses?.value ?? 0) >= 1 ? feature : null;
}
