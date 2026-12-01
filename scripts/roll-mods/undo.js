import { MODULE_ID, I18N } from "../constants.js";
import { chatLog, escape, setting } from "../util.js";
import { askGM, registerSocketHandler, setGMRecorder, visibleTo } from "../socket.js";
import {
  dropGMRecord, readGMRecord, recordedAnything, revertRecord, saveGMRecord, startRecording, stopRecording
} from "../recorder.js";
import {
  USED, cardFlags, cardTargets, fingerprint, isAttackMessage, isDamageMessage, getRolls, getUsedEntries, restoreUndone, rollsData, undoRollState, updateRollMessage, withRollLock
} from "./rolls.js";
import { getReaction } from "./reactions.js";

// Every button has an undo (setting undoEveryButton, How and Why 8d): a click is recorded, and its used entry can put
// the card and whatever the click spent back.

const RSR_APPLY = '[data-action="rsr-apply-damage"], [data-action="rsr-apply-temp"]';

/** Is every button's undo on (setting undoEveryButton)? */
export function undoOn() {
  return !!setting("undoEveryButton");
}

/** Players can't undo while the GM keeps undo to themselves. Covers every undo marker. */
export function gmOnlyUndo(user = game.user) {
  return !user.isGM && !!setting("undoGMOnly");
}

/** An entry whose click can still be undone. */
export function liveUndo(entry) {
  return !!entry?.undo && !entry.undo.done && entry.id !== "undone";
}

/** May `user` undo this entry? The GM, the reacting creature's owner, or the roller's owner who could press it. */
export function mayUndo(message, entry, user = game.user) {
  if (!undoOn() || !liveUndo(entry)) return false;
  if (user.isGM) return true;
  if (gmOnlyUndo(user)) return false;
  if (getReaction(entry.id) && typeof entry.actorUuid === "string") {
    return !!fromUuidSync(entry.actorUuid, { strict: false })?.testUserPermission?.(user, "OWNER");
  }
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!actor?.testUserPermission(user, "OWNER")) return false;
  return message.canUserModify(user, "update") || entry.undo.by === user.id;
}

/* -------------------------------------------- */
/*  Recording a click                           */
/* -------------------------------------------- */

/** The card before a click. */
function snapshot(message) {
  const rolls = rollsData(message);
  return {
    at: Date.now(), count: getUsedEntries(message).length, rolls, hash: fingerprint(rolls), flags: cardFlags(message), targets: cardTargets(message)
  };
}

/** What a click may change: the roller, the creatures it names or targets, their tokens, and cards from this one. */
function tieFor(message, extra = [], user = game.user) {
  const actors = new Set();
  const tokens = new Set();
  const addActor = actor => { if (actor?.uuid) actors.add(actor.uuid); };
  const addToken = token => {
    if (!token?.uuid) return;
    tokens.add(token.uuid);
    addActor(token.actor);
  };
  addActor(ChatMessage.getSpeakerActor(message.speaker));
  for (const { actor, token } of message.system?.targets ?? []) {
    if (typeof actor === "string") actors.add(actor);
    if (typeof token === "string") {
      tokens.add(token);
      addToken(fromUuidSync(token, { strict: false }));
    }
  }
  if (user === game.user) for (const token of game.user.targets ?? []) addToken(token.document ?? token);
  for (const uuid of extra) {
    const doc = typeof uuid === "string" ? fromUuidSync(uuid, { strict: false }) : null;
    if (doc?.documentName === "Token") addToken(doc);
    else if (doc?.documentName === "Actor") addActor(doc);
    else addActor(doc?.actor);
  }
  const origin = message.getOriginatingMessage?.();
  return { actors, tokens, messages: new Set([message.id, origin?.id].filter(Boolean)) };
}

/** Every uuid-like text in a request, for the GM's side of the tie. */
function uuidsIn(data, found = []) {
  for (const value of Object.values(data ?? {})) {
    if (typeof value === "string" && /^(Actor|Scene|Item|Compendium)./.test(value)) found.push(value);
    else if (value && typeof value === "object") uuidsIn(value, found);
  }
  return found;
}

/** Start recording a button click on `message`. `actor` adds a reacting creature. */
export function startClick(message, actor = null) {
  return { message, before: snapshot(message), rec: startRecording(tieFor(message, actor ? [actor.uuid] : [])) };
}

/** End the click: the first used entry it added keeps the undo, a click that added none gets one when it changed anything. */
export async function finishClick(click, { modifier = null, source = null } = {}) {
  stopRecording(click.rec);
  const message = game.messages.get(click.message.id);
  if (!message?.canUserModify(game.user, "update")) return;
  const synth = modifier && source ? { id: modifier.id, name: source.name, img: source.img } : null;
  await attachUndo(message, click.before, click.rec, game.user, synth);
}

/** Record a use that runs without a click (the automatic settings), so it gets an undo too. */
export async function recordedUse(message, run, { modifier = null, source = null, actor = null } = {}) {
  if (!undoOn()) return run();
  const click = startClick(message, actor);
  try {
    return await run();
  } finally {
    await finishClick(click, { modifier, source }).catch(err => console.error(`${MODULE_ID} | undo record failed`, err));
  }
}

/** Write the undo data onto the entries added since `before`. */
async function attachUndo(message, before, rec, user, synth = null) {
  await withRollLock(message.id, async () => {
    const used = getUsedEntries(message);
    const added = used.map((entry, index) => index).filter(index => index >= before.count && used[index].id !== "undone");
    const after = rollsData(message);
    const changed = fingerprint(after) !== before.hash;
    const data = {
      at: before.at, by: user.id, before: before.hash, after: fingerprint(after), rolls: changed ? before.rolls : null,
      added: changed ? appended(before.rolls, after) : null,
      flagsBefore: before.flags, flagsAfter: fingerprint(cardFlags(message)),
      targetsBefore: before.targets, targetsAfter: fingerprint(cardTargets(message)),
      changes: rec.changes, removed: rec.removed, created: rec.created, gm: [...rec.gm]
    };

    if (!added.length) {
      // A click that wrote no entry gets one only when it changed the card or the click's own creatures
      if (!synth || (!changed && !recordedAnything(rec))) return;
      used.push({ ...synth, text: "", undo: data });
    } else {
      const [first, ...rest] = added;
      used[first] = { ...used[first], undo: merged(used[first].undo, data) };
      for (const index of rest) used[index] = { ...used[index], undoWith: first };
    }
    await updateRollMessage(message, { [USED]: used });
  });
}

/** Rolls the click only appended, as JSON text, so "any order" can take them out alone. */
function appended(before, after) {
  if (after.length <= before.length) return null;
  const same = before.every((data, i) => JSON.stringify(data) === JSON.stringify(after[i]));
  return same ? after.slice(before.length).map(data => JSON.stringify(data)) : null;
}

/** The GM's browser may have written undo data for the same entry first: keep the earlier card and both records. */
function merged(old, data) {
  if (!old) return data;
  const earlier = old.at <= data.at ? old : data;
  return {
    ...data, at: earlier.at, before: earlier.before, rolls: earlier.rolls, added: earlier.added, flagsBefore: earlier.flagsBefore,
    targetsBefore: earlier.targetsBefore,
    changes: [...(old.changes ?? []), ...data.changes], removed: [...(old.removed ?? []), ...data.removed],
    created: [...(old.created ?? []), ...data.created], gm: [...new Set([...(old.gm ?? []), ...data.gm])]
  };
}

/** GM side of a player's click: record what the handler changes, and keep it on the GM's own User document. */
async function recordForPlayer(run, data, user) {
  if (!undoOn()) return run();
  const message = typeof data.messageId === "string" ? game.messages.get(data.messageId) : null;
  const before = message ? snapshot(message) : null;
  const named = uuidsIn(data);
  const rec = startRecording(message ? tieFor(message, named, user) : { actors: new Set(named), tokens: new Set(named), messages: new Set() });
  let done;
  try {
    done = await run();
  } finally {
    stopRecording(rec);
  }
  if (!done) return false;
  const id = await saveGMRecord(rec, user, message?.id ?? null);
  // A handler that wrote the entry itself (a reaction, Heroic Inspiration for a GM roll) gets the undo here
  if (message && before) await attachUndo(message, before, { changes: [], removed: [], created: [], gm: id ? [id] : [] }, user);
  return { done: true, record: id };
}

/* -------------------------------------------- */
/*  Undoing                                     */
/* -------------------------------------------- */

/** Did anything follow the click: a roll made from a card it posted or from this one, or damage applied from either? */
export function followedSince(message, entry) {
  const undo = entry.undo;
  const made = new Set();
  const created = [...(undo.created ?? []), ...(undo.gm ?? []).flatMap(id => readGMRecord(id)?.created ?? [])];
  for (const { uuid, type } of created) if (type === "ChatMessage" && typeof uuid === "string") made.add(uuid.split(".").pop());
  const cards = new Set([message.id, ...made]);
  for (const id of cards) if ((game.messages.get(id)?.getFlag(MODULE_ID, "appliedAt") ?? 0) > undo.at) return true;
  // Damage rolled after an attack button counts too: it comes from the same activity card, not the attack
  const card = isAttackMessage(message) ? originOf(message) : null;
  return chatLog().some(other => !cards.has(other.id) && (other.timestamp ?? 0) > undo.at && getRolls(other).length
    && (cards.has(originOf(other)) || (!!card && originOf(other) === card && isDamageMessage(other))));
}

/** The card a roll was made from, or null. */
function originOf(message) {
  const origin = message.getOriginatingMessage?.();
  if (origin && origin !== message) return origin.id;
  return message.getFlag?.("dnd5e", "originatingMessage") ?? null;
}

/** A record without the posted cards that already have rolls made from them: RSR deletes a card's rolls with it. */
function keepFollowedCards(rec, at) {
  const hasRolls = id => chatLog().some(other => other.id !== id && (other.timestamp ?? 0) > at && getRolls(other).length && originOf(other) === id);
  const created = (rec.created ?? []).filter(({ uuid, type }) => type !== "ChatMessage" || !hasRolls(String(uuid).split(".").pop()));
  return { ...rec, created };
}

/** May this browser put a document back? Only what the card's author could change, so a forged entry gains nothing. */
function trustedFor(author) {
  return (doc, action) => doc.canUserModify?.(game.user, action) !== false && (!author || doc.canUserModify?.(author, action) !== false);
}

/** Undo the entry at `index`. `own` runs the feature's own undo first, when it has one. */
export async function undoEntry(message, index, own = null) {
  let entry = getUsedEntries(message)[index];
  if (!mayUndo(message, entry)) return;
  const name = entry.name ?? "";
  const followed = followedSince(message, entry);
  if (followed && !setting("undoAfterFollowUps")) return warnUndo("Followed", name);
  const anyOrder = !!setting("undoAnyOrder");
  if (undoRollState(message, entry.undo) === "changed" && !(anyOrder && entry.undo.added?.length)) return warnUndo("Changed", name);

  if (own && (await own()) === false) return;
  message = game.messages.get(message.id) ?? message;
  entry = getUsedEntries(message)[index];
  if (!liveUndo(entry)) return;

  // What was spent comes back before the card, so every browser redraws the card with it back
  const canEdit = message.canUserModify(game.user, "update");
  const skipped = await revertRecord(keepFollowedCards(entry.undo, entry.undo.at), trustedFor(message.author));
  if ((skipped || entry.undo.gm?.length || !canEdit) && !(await askGM("undoEntry", { messageId: message.id, entryIndex: index }))) {
    if (game.users.activeGM) warnUndo("Refused", name);
    return;
  }
  if (canEdit && (await restoreUndone(message, index, { anyOrder })) === "changed") return warnUndo("Changed", name);
  if (followed) await noteFollowed(message, name);
}

function warnUndo(key, name) {
  ui.notifications.warn(game.i18n.format(`${I18N}.Undo.${key}`, { name }));
}

/** Tell the GMs what an undo left in place. */
async function noteFollowed(message, name) {
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  await ChatMessage.implementation.create({
    content: `<p>${game.i18n.format(`${I18N}.Undo.FollowedNote`, { name: escape(name), actor: escape(actor?.name ?? "") })}</p>`,
    whisper: game.users.filter(user => user.isGM).map(user => user.id)
  });
}

registerSocketHandler("undoEntry", async ({ messageId, entryIndex }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!message || !Number.isInteger(entryIndex) || !visibleTo(message, user)) return false;
  const entry = getUsedEntries(message)[entryIndex];
  if (!entry?.undo) return false;
  // The player's browser may already have put the card back
  const live = liveUndo(entry);
  const anyOrder = !!setting("undoAnyOrder");
  if (live) {
    if (!mayUndo(message, entry, user)) return false;
    if (followedSince(message, entry) && !setting("undoAfterFollowUps")) return false;
    if (undoRollState(message, entry.undo) === "changed" && !(anyOrder && entry.undo.added?.length)) return false;
    await revertRecord(keepFollowedCards(entry.undo, entry.undo.at), trustedFor(message.author));
  } else if (!user.isGM && (entry.undo.by !== user.id || gmOnlyUndo(user))) return false;

  // The GM's own records are trusted, but only the click's maker or a GM may spend them
  for (const id of entry.undo.gm ?? []) {
    const record = readGMRecord(id);
    if (!record || (record.message && record.message !== message.id)) continue;
    if (!user.isGM && record.user !== user.id) continue;
    await revertRecord(keepFollowedCards(record, entry.undo.at));
    await dropGMRecord(id);
  }
  // The card last, as on the player's side
  if (live && (await restoreUndone(message, entryIndex, { anyOrder })) === "changed") return false;
  return true;
});

/* -------------------------------------------- */
/*  Damage applied                              */
/* -------------------------------------------- */

/** Stamp a card when damage from it is applied to `actor`, if a live undo could care. */
async function markApplied(message, actor) {
  if (!message || !actor?.isOwner || !undoOn() || !watched(message)) return;
  if (message.canUserModify(game.user, "update")) {
    await withRollLock(message.id, () => updateRollMessage(message, { [`flags.${MODULE_ID}.appliedAt`]: Date.now() }));
  } else await askGM("undoApplied", { messageId: message.id, actorUuid: actor.uuid });
}

/** A card with a live undo, or one a recent click posted. */
function watched(message) {
  if (getUsedEntries(message).some(liveUndo)) return true;
  return chatLog().slice(-50).some(other => getUsedEntries(other).some(entry => liveUndo(entry)
    && (entry.undo.created ?? []).some(({ uuid }) => typeof uuid === "string" && uuid.endsWith(`.${message.id}`))));
}

registerSocketHandler("undoApplied", async ({ messageId, actorUuid }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!message || !visibleTo(message, user) || !watched(message)) return false;
  // Only someone who could apply that damage: an owner of a creature that took it
  const actor = typeof actorUuid === "string" ? fromUuidSync(actorUuid, { strict: false }) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;
  await withRollLock(message.id, () => updateRollMessage(message, { [`flags.${MODULE_ID}.appliedAt`]: Date.now() }));
});

/** Called from main.js during "init". */
export function initUndo() {
  setGMRecorder(recordForPlayer);
  // dnd5e's damage tray names the card; RSR's apply buttons don't, so their click is caught first
  Hooks.on("dnd5e.applyDamage", (actor, amount, options) => {
    markApplied(options?.originatingMessage, actor).catch(err => console.error(`${MODULE_ID} | undo stamp failed`, err));
  });
  window.addEventListener("click", event => {
    const button = event.target instanceof Element ? event.target.closest(RSR_APPLY) : null;
    if (!button || !game.user.targets?.size) return;
    const host = button.closest("[data-rsr-message-id], [data-message-id]");
    const message = game.messages.get(host?.dataset.rsrMessageId ?? host?.dataset.messageId);
    const actor = [...game.user.targets].map(token => token.actor).find(each => each?.isOwner);
    markApplied(message, actor).catch(err => console.error(`${MODULE_ID} | undo stamp failed`, err));
  }, true);
}
