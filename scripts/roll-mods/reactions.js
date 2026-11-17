import { MODULE_ID, I18N } from "../constants.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { USED, getRolls, getUsedEntries, isD20, isDamage, rollTarget, rollsUpdate, rulesVersion } from "./rolls.js";
import { speakerToken, gapIn, tokenDocument } from "./distance.js";

// Reactions: a player's own creature acting on someone else's roll, like Cutting Words (How and Why 7o).
// The click only asks. The active GM's browser checks everything again and changes the roll.
// The reaction fields are listed in CLAUDE.md. Used entries carry `rollType` and `actorUuid`.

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
function offeredTo(actor, user) {
  if (user.isGM) return !playerOwned(actor);
  return actor.testUserPermission(user, "OWNER");
}

/** May this user react with this actor? The GM side's check. */
export function mayReactWith(actor, user) {
  return user.isGM || actor.testUserPermission(user, "OWNER");
}

/** One Friendly and one Hostile token. Neutral and Secret are on nobody's side. */
export function isHostile(a, b) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const pair = [a?.disposition, b?.disposition];
  return pair.includes(FRIENDLY) && pair.includes(HOSTILE);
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

/**
 * Creatures this user may react with within `feet` of the roller's token: one { actor, token, feet }
 * per actor. `has(actor)` runs first, so the GM's many tokens are measured only when they could react.
 */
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

/**
 * Creatures this user may react with among an attack's saved targets: one { actor, indexes } each.
 * Same ownership rule as reactorsNear(). `allForGM` offers a GM every targeted creature (Shield).
 */
export function reactorsAmongTargets(message, user, has = () => true, { allForGM = false } = {}) {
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
    if (!has(actor) || !offered(actor) || cannotReact(actor)) {
      skipped.add(actor);
      return;
    }
    found.set(actor, { actor, indexes: [index] });
  });
  return [...found.values()];
}

/** The attack's saved targets as plain data. */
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

/**
 * GM side: add `delta` to the saved AC of some of an attack's targets and add a used entry, in one
 * update. dnd5e draws hit or miss from that AC (How and Why 7q). With one target the roll's
 * options.target is changed too. Targets with no AC (total cover) are skipped.
 * Returns the entry with `acChanges` and `rollTargetBefore` for a later undo, or null.
 */
export async function changeTargetAC(message, indexes, delta, usedEntry) {
  const targets = savedTargets(message);
  const acChanges = [];
  for (const index of new Set(indexes)) {
    const target = targets[index];
    if (!target || !Number.isFinite(target.ac)) continue;
    acChanges.push({ index, token: target.token ?? null, before: target.ac, after: target.ac + delta });
    target.ac += delta;
  }
  if (!acChanges.length) return null;

  const { before, after } = acChanges[0];
  const rollUpdate = targets.length === 1 ? rollTargetUpdate(message, before, after) : {};
  const rollTargetBefore = Object.keys(rollUpdate).length ? before : null;
  const entry = { ...usedEntry, acChanges, rollTargetBefore };
  await message.update({ "system.targets": targets, ...rollUpdate, [USED]: [...getUsedEntries(message), entry] });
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
  await message.update({ "system.targets": targets, ...rollUpdate, [USED]: used });
  return true;
}

/** Could this user see the message's roll? Blind rolls are hidden from players, whispers need the user. */
function visibleTo(message, user) {
  if (user.isGM) return true;
  if (message.blind) return false;
  const whisper = message.whisper ?? [];
  return !whisper.length || whisper.includes(user.id);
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

/** A reaction's undo marker was clicked. */
export async function undoReaction(message, entryIndex, entry) {
  const done = await askGM("reactionUndo", { messageId: message.id, entryIndex });
  if (!done && game.users.activeGM) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Reactions.UndoRefused`, { name: entry.name ?? "" }));
  }
}

/** May this user undo this entry? Only the owner of the creature that reacted. */
export function canUndo(entry) {
  const reaction = REACTIONS.get(entry.id);
  if (!reaction?.undo || !entry.refundable || entry.refunded) return false;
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
    return await reaction.apply({
      message, rollIndex, roll, rollType, actor, source, data: data && typeof data === "object" ? data : {}, user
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
  const actor = typeof entry.actorUuid === "string" ? await fromUuid(entry.actorUuid) : null;
  if (actor?.documentName !== "Actor" || !mayReactWith(actor, user)) return false;
  return reaction.undo({ message, entryIndex, entry, actor, user });
});
