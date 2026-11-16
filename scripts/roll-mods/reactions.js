import { MODULE_ID, I18N } from "../constants.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { RSR_ID, getRolls, getUsedEntries, isD20, isDamage, rollTarget, rulesVersion, usesRsrFlagRolls } from "./rolls.js";
import { speakerToken, gapIn, tokenDocument } from "./distance.js";

/**
 * REACTIONS ON SOMEONE ELSE'S ROLL (0.9.0)
 *
 * The roll modifier engine (engine.js) draws buttons for the person who
 * made a roll. A reaction is the other way round: a player uses their own
 * creature's feature on a roll somebody else made, usually the GM. Cutting
 * Words is the first.
 *
 * Players can't edit the GM's chat messages, so the player's click only
 * asks. The active GM's browser checks the request and changes the roll
 * (a Foundry User query, see socket.js). Everything that decides whether
 * the reaction is allowed is checked again there.
 *
 * A reaction is a plain object registered with registerReaction():
 *   id          Unique name, also stored on the used entry.
 *   rollTypes   Which rolls it reacts to: ["d20"], ["damage"] or both.
 *   rules       ["modern"], ["legacy"] or both.
 *   enabled()   Optional. Return false to hide it (a setting is off).
 *   appliesTo(message, roll, rollType)
 *               Is this the kind of roll it reacts to? Runs on the
 *               player's client to draw the button, and on the GM's.
 *   findSources({ message, roll, rollIndex, rollType, user, used })
 *               Player side. Which of this user's creatures can react, as a
 *               list of { actor, source }, where source has the same shape
 *               as a modifier's: { uuid, name, img, label, uses }.
 *   prepare({ message, rollIndex, actor, source, event })
 *               Optional, player side, after the click. Returns the data to
 *               send to the GM (like a die the player picked), or null to
 *               cancel.
 *   apply({ message, rollIndex, roll, rollType, actor, source, data, user })
 *               GM side. Checks again, changes the roll, saves it, then
 *               spends the resource. Returns false to refuse.
 *   undo({ message, entryIndex, entry, actor, user })
 *               Optional, GM side. Puts things back. Returns false to refuse.
 *   usedTooltip(entry), refundTooltip(entry)
 *               Optional hover text, like a modifier's.
 *   refusedText(source)
 *               Optional (0.9.6). The warning when the GM side refuses,
 *               instead of the general one.
 *
 * Used entries a reaction saves carry `rollType` (which row the marker goes
 * in) and `actorUuid` (whose owner gets the undo button).
 */

/** Every registered reaction, by id. */
const REACTIONS = new Map();

/** How to tell a d20 roll from a damage roll. */
const ROLL_TESTS = { d20: isD20, damage: isDamage };

/** Requests the GM side is working on, so a double click can't spend twice. */
const BUSY = new Set();

/** Add a reaction. Called from main.js during "init". */
export function registerReaction(reaction) {
  REACTIONS.set(reaction.id, reaction);
}

/** A registered reaction, or undefined. */
export function getReaction(id) {
  return REACTIONS.get(id);
}

/** Is this reaction on for this world's rules and settings? */
function isActive(reaction) {
  if (reaction.rules && !reaction.rules.includes(rulesVersion())) return false;
  return !reaction.enabled || reaction.enabled();
}

/** "d20" or "damage" for a roll, or null for anything else. */
function rollTypeOf(roll) {
  return Object.keys(ROLL_TESTS).find(type => ROLL_TESTS[type](roll)) ?? null;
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

/**
 * Should this user be offered reactions for this actor? A player: the
 * actors they own. A GM: only actors no player owns, so the GM isn't offered
 * every player's bard on every roll the GM makes.
 */
function offeredTo(actor, user) {
  if (user.isGM) return !playerOwned(actor);
  return actor.testUserPermission(user, "OWNER");
}

/** May this user react with this actor? The GM side's check. */
export function mayReactWith(actor, user) {
  return user.isGM || actor.testUserPermission(user, "OWNER");
}

/**
 * Are these two tokens on opposite sides? One Friendly and one Hostile.
 * Neutral and Secret tokens are on nobody's side.
 */
export function isHostile(a, b) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const pair = [a?.disposition, b?.disposition];
  return pair.includes(FRIENDLY) && pair.includes(HOSTILE);
}

/** Is the actor Incapacitated or dead? Neither can take a reaction. */
export function cannotReact(actor) {
  return !!actor.statuses?.has("incapacitated") || !!actor.statuses?.has("dead");
}

/**
 * The actor's token nearest to `to`, on the same scene, with the distance in
 * feet. A linked actor can have several tokens; an unlinked one has its own.
 * @returns {{ token: TokenDocument, feet: number }|null}
 */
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

/**
 * Within this many feet, with the same half foot of slack for metric
 * squares as withinFeet() in distance.js.
 */
export function inReach(feet, limit) {
  return feet !== null && feet <= limit + 0.5;
}

/**
 * Creatures this user may react with, near the roller's token: one entry per
 * actor, its nearest token, within `feet`. `has(actor)` is checked first
 * (like "has the feature"), so the GM's many tokens are only measured when
 * they could react at all.
 * @returns {{ actor: Actor, token: TokenDocument, feet: number }[]}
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
/*  The creatures an attack targets (0.9.6)     */
/* -------------------------------------------- */

/**
 * The creature a saved target stands for. dnd5e saves an attack's targets
 * as descriptors { token, actor, name, ac } in message.system.targets. The
 * token's actor comes first, since an unlinked token has its own; the saved
 * actor uuid is the fallback when the token is gone.
 * @returns {Actor|null}
 */
export function targetActor(descriptor) {
  const token = tokenDocument(descriptor?.token);
  if (token?.actor) return token.actor;
  const actor = typeof descriptor?.actor === "string" ? fromUuidSync(descriptor.actor, { strict: false }) : null;
  return actor?.documentName === "Actor" ? actor : null;
}

/**
 * Positions in message.system.targets that stand for this actor. A linked
 * actor can have several targeted tokens. Compared by uuid, so the GM side
 * matches the actor it loaded with fromUuid.
 * @returns {number[]}
 */
export function targetIndexesOf(message, actor) {
  const indexes = [];
  (message.system?.targets ?? []).forEach((descriptor, index) => {
    if (targetActor(descriptor)?.uuid === actor.uuid) indexes.push(index);
  });
  return indexes;
}

/**
 * Creatures this user may react with among an attack's saved targets: the
 * counterpart of reactorsNear() for reactions by the creature being
 * attacked, like Shield. Same ownership rule (a player gets the actors they
 * own, a GM the actors no player owns), and creatures that can't react are
 * left out. `has(actor)` runs first, like reactorsNear()'s.
 * `allForGM: true` offers a GM every targeted creature, player characters
 * too (Shield, the owner's choice: a GM can cast it for a player who isn't
 * at the keyboard). Reactions without it keep the usual rule.
 * @returns {{ actor: Actor, indexes: number[] }[]}  One entry per actor, with
 *   its positions in message.system.targets.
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

/**
 * GM side: change the saved AC of some of an attack's targets, so dnd5e
 * draws hit or miss for them again, and add a used entry, in one update.
 * Shield uses it; the monster's Parry and Combat Inspiration's Defense are
 * meant to.
 *
 * dnd5e works out hit or miss for each target when it draws the card
 * (AttackMessageData#evaluatedTargets: a miss when the total is below the
 * saved `ac`, unless the roll is a critical hit, or always when `ac` is null
 * for total cover). Changing system.targets redraws the attack card, and
 * dnd5e also redraws the activity card it is summarised on.
 *
 * With one target, dnd5e also copied that AC into the attack roll as
 * options.target, which colours the total and which our own buttons read
 * (rollTarget()). That is changed too, when it still matches the old AC.
 * RSR redraws its sections only when a message's rolls or flags change,
 * which this update always includes (the used entry is a flag).
 *
 * Targets with no AC (total cover) are skipped.
 *
 * @param {ChatMessage} message  An attack message.
 * @param {number[]} indexes     Positions in message.system.targets.
 * @param {number} delta         Added to each of those ACs.
 * @param {object} usedEntry     What to remember, see engine.js "used markers".
 * @returns {Promise<object|null>}  The entry as saved, with `acChanges`
 *   ({ index, token, before, after } for each target changed) and
 *   `rollTargetBefore` (the roll's old options.target, or null when it was
 *   left alone), so a later undo can put them back. Null when no target had
 *   an AC to change.
 */
export async function changeTargetAC(message, indexes, delta, usedEntry) {
  const targets = foundry.utils.deepClone(message.system?.toObject?.()?.targets ?? message.system?.targets ?? []);
  const acChanges = [];
  for (const index of new Set(indexes)) {
    const target = targets[index];
    if (!target || !Number.isFinite(target.ac)) continue;
    acChanges.push({ index, token: target.token ?? null, before: target.ac, after: target.ac + delta });
    target.ac += delta;
  }
  if (!acChanges.length) return null;
  const update = { "system.targets": targets };

  let rollTargetBefore = null;
  const rolls = getRolls(message);
  const rollIndex = rolls.findIndex(isD20);
  const roll = rolls[rollIndex];
  if (targets.length === 1 && roll && rollTarget(roll) === acChanges[0].before) {
    rollTargetBefore = acChanges[0].before;
    const changed = Roll.fromData(roll.toJSON());
    changed.options.target = acChanges[0].after;
    rolls[rollIndex] = changed;
    const serialized = rolls.map(each => each.toJSON());
    if (usesRsrFlagRolls(message)) update[`flags.${RSR_ID}.rolls`] = serialized;
    else update.rolls = serialized;
  }

  const entry = { ...usedEntry, acChanges, rollTargetBefore };
  update[`flags.${MODULE_ID}.used`] = [...getUsedEntries(message), entry];
  await message.update(update);
  return entry;
}

/**
 * GM side: undo a changeTargetAC() entry (0.9.17, Parry). Only while each
 * changed target still has the AC it left, so a later Shield on top isn't
 * lost. Marks the entry refunded in the same update.
 * @returns {Promise<boolean>}
 */
export async function restoreTargetAC(message, entryIndex, entry) {
  const changes = entry?.acChanges ?? [];
  if (!changes.length) return false;
  const targets = foundry.utils.deepClone(message.system?.toObject?.()?.targets ?? message.system?.targets ?? []);
  for (const { index, before, after } of changes) {
    if (targets[index]?.ac !== after) return false;
    targets[index].ac = before;
  }
  const update = { "system.targets": targets };

  if (entry.rollTargetBefore !== null && entry.rollTargetBefore !== undefined) {
    const rolls = getRolls(message);
    const rollIndex = rolls.findIndex(isD20);
    const roll = rolls[rollIndex];
    if (roll && rollTarget(roll) === changes[0].after) {
      const changed = Roll.fromData(roll.toJSON());
      changed.options.target = entry.rollTargetBefore;
      rolls[rollIndex] = changed;
      const serialized = rolls.map(each => each.toJSON());
      if (usesRsrFlagRolls(message)) update[`flags.${RSR_ID}.rolls`] = serialized;
      else update.rolls = serialized;
    }
  }

  const used = getUsedEntries(message);
  used[entryIndex] = { ...used[entryIndex], refunded: true };
  update[`flags.${MODULE_ID}.used`] = used;
  await message.update(update);
  return true;
}

/**
 * Could this user see the message's roll? The GM side's version of
 * isContentVisible, which only answers for the user whose browser asks.
 * Blind rolls are hidden from every player; whispers need the user in them.
 */
function visibleTo(message, user) {
  if (user.isGM) return true;
  if (message.blind) return false;
  const whisper = message.whisper ?? [];
  return !whisper.length || whisper.includes(user.id);
}

/* -------------------------------------------- */
/*  Buttons                                     */
/* -------------------------------------------- */

/**
 * Every reaction button this user could have on a roll, for engine.js to
 * draw. The engine has already checked that the user can see the roll.
 * @returns {{ reaction: object, actor: Actor, source: object }[]}
 */
export function reactionSources(message, rollIndex, rollType, used) {
  if (!REACTIONS.size || rollIndex < 0) return [];
  const roll = getRolls(message)[rollIndex];
  if (!roll) return [];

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

/**
 * A reaction button was clicked. Let the reaction collect what it needs on
 * this side, then ask the GM to carry it out.
 */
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
    if (data === null) return; // The player closed a prompt.
  }

  const done = await askGM("reaction", {
    id: reaction.id, messageId: message.id, rollIndex, actorUuid: actor.uuid, sourceUuid: source.uuid, data
  });
  // askGM already warned when no GM is connected.
  if (!done && game.users.activeGM) {
    ui.notifications.warn(reaction.refusedText?.(source)
      ?? game.i18n.format(`${I18N}.Reactions.Refused`, { name: source.name }));
  }
}

/** The undo marker of a reaction was clicked. The GM side does the work. */
export async function undoReaction(message, entryIndex, entry) {
  const done = await askGM("reactionUndo", { messageId: message.id, entryIndex });
  if (!done && game.users.activeGM) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Reactions.UndoRefused`, { name: entry.name ?? "" }));
  }
}

/** May this user undo this entry? Drawn as a button only for them. */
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
  const rollType = rollTypeOf(roll);
  if (!rollType || !reaction.rollTypes.includes(rollType)) return false;
  if (!reaction.appliesTo(message, roll, rollType)) return false;

  if (typeof actorUuid !== "string" || typeof sourceUuid !== "string") return false;
  const actor = await fromUuid(actorUuid);
  if (actor?.documentName !== "Actor" || !mayReactWith(actor, user)) return false;
  // The feature (or effect) must belong to that actor.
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
