import { MODULE_ID } from "./constants.js";

// Records what one button click changed on this browser, so undo.js can put it back (How and Why 8d).

const ACTIVE = new Set();
const UPDATED = ["Actor", "Item", "ActiveEffect", "Combatant", "Token"];
const REMOVED = ["ActiveEffect", "Item"];
const MADE = ["ActiveEffect", "ChatMessage", "Item"];
// Token moves are recorded, nothing else about a token
const TOKEN_PATHS = ["x", "y", "elevation"];
// Where the GM keeps what its browser changed for a player's click, on its own User document
const RECORDS = "undoRecords";
const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

/** Deletes a key in an update. Foundry v14 deprecates the old "-=key" form. */
export const deletion = () => new foundry.data.operators.ForcedDeletion();

/**
 * Start recording. `tie` limits it to the click's own documents: { actors, tokens, messages } as Sets of uuids
 * (messages by id). Another click or a background change on this browser touches other documents and stays out.
 */
export function startRecording(tie) {
  const rec = { changes: [], removed: [], created: [], gm: [], tie };
  ACTIVE.add(rec);
  return rec;
}

/** Is a document part of the click? An actor of it, anything inside one, a token or combatant of one, or a card of it. */
function tiedTo(rec, doc) {
  const { actors, tokens, messages } = rec.tie ?? {};
  if (!actors) return true;
  if (doc.documentName === "ChatMessage") {
    const speaker = ChatMessage.getSpeakerActor?.(doc.speaker);
    const origin = doc.getOriginatingMessage?.();
    return actors.has(speaker?.uuid) || messages.has(origin?.id) || messages.has(doc.getFlag?.("dnd5e", "originatingMessage"));
  }
  if (doc.documentName === "Token") return tokens.has(doc.uuid) || actors.has(doc.actor?.uuid);
  if (doc.documentName === "Combatant") return actors.has(doc.actor?.uuid) || tokens.has(doc.token?.uuid);
  for (const uuid of actors) if (doc.uuid === uuid || doc.uuid.startsWith(`${uuid}.`)) return true;
  return false;
}

/** Stop a recording and hand it back. */
export function stopRecording(rec) {
  ACTIVE.delete(rec);
  return rec;
}

/** Is a click being recorded on this browser? askGM() then asks the GM to record its part. */
export function isRecording() {
  return ACTIVE.size > 0;
}

/** The GM recorded its part of a click under `id`: every click recording here keeps it. */
export function noteGMRecord(id) {
  for (const rec of ACTIVE) rec.gm.push(id);
}

/** Did the click change anything? */
export function recordedAnything(rec) {
  return !!(rec?.changes?.length || rec?.removed?.length || rec?.created?.length || rec?.gm?.length);
}

/** Called from main.js during "init". */
export function initRecorder() {
  for (const type of UPDATED) Hooks.on(`preUpdate${type}`, onPreUpdate);
  for (const type of REMOVED) Hooks.on(`preDelete${type}`, onPreDelete);
  for (const type of MADE) Hooks.on(`create${type}`, onCreate);
}

// Our own reverts aren't recorded again
const reverting = options => !ACTIVE.size || options?.[MODULE_ID]?.undo;

function onPreUpdate(doc, changes, options) {
  if (reverting(options) || !doc?.uuid) return;
  const recs = [...ACTIVE].filter(rec => tiedTo(rec, doc));
  if (!recs.length) return;
  const flat = foundry.utils.flattenObject(changes ?? {});
  for (const [key, value] of Object.entries(flat)) {
    const change = changeOf(doc, key, value);
    if (change) for (const rec of recs) rec.changes.push(change);
  }
}

/** One changed field as { uuid, path, had, before, after, gone }, or null for one we leave alone. */
function changeOf(doc, key, value) {
  if (key === "_id" || key.startsWith("_stats") || key.startsWith("==")) return null;
  let path = key;
  let gone = value?.constructor?.name === "ForcedDeletion";
  if (/(^|\.)-=/.test(key)) {
    path = key.replace(/(^|\.)-=/, "$1");
    gone = true;
  }
  if (doc.documentName === "Token" && !TOKEN_PATHS.includes(path)) return null;
  const current = foundry.utils.getProperty(doc._source ?? doc, path);
  const after = gone ? undefined : value;
  if (sameRecordedValue(current, after)) return null;
  return {
    uuid: doc.uuid, path, had: current !== undefined, before: foundry.utils.deepClone(current ?? null),
    after: gone ? null : foundry.utils.deepClone(after), gone
  };
}

function onPreDelete(doc, options) {
  if (reverting(options) || !doc?.parent?.uuid) return;
  const removed = { parent: doc.parent.uuid, type: doc.documentName, data: doc.toObject() };
  for (const rec of ACTIVE) if (tiedTo(rec, doc)) rec.removed.push(removed);
}

function onCreate(doc, options, userId) {
  if (reverting(options) || userId !== game.user.id || !doc?.uuid) return;
  for (const rec of ACTIVE) if (tiedTo(rec, doc)) rec.created.push({ uuid: doc.uuid, type: doc.documentName });
}

/** Same value as saved data, with a missing value equal to null. */
export function sameRecordedValue(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/* -------------------------------------------- */
/*  Putting it back                             */
/* -------------------------------------------- */

/**
 * Put back what a record holds, newest first. `allowed(doc, action)` says whether this browser may touch a document.
 * A field goes back only while it still holds what the click left, so nothing is given back twice. Returns how many
 * changes were skipped for lack of permission, for the GM to finish.
 */
export async function revertRecord(rec, allowed = () => true) {
  let skipped = 0;
  const opts = { [MODULE_ID]: { undo: true } };

  for (const { uuid } of [...(rec?.created ?? [])].reverse()) {
    const doc = await safeUuid(uuid);
    if (!doc) continue;
    if (!allowed(doc, "delete")) {
      skipped++;
      continue;
    }
    await doc.delete(opts);
  }

  // Per field: the first change's old value, the last change's new one
  const fields = new Map();
  for (const change of rec?.changes ?? []) {
    if (typeof change?.uuid !== "string" || typeof change.path !== "string") continue;
    const key = `${change.uuid}|${change.path}`;
    const known = fields.get(key);
    fields.set(key, known ? { ...known, after: change.after, gone: change.gone } : { ...change });
  }
  const byDoc = new Map();
  for (const change of fields.values()) {
    if (!byDoc.has(change.uuid)) byDoc.set(change.uuid, []);
    byDoc.get(change.uuid).push(change);
  }
  for (const [uuid, changes] of byDoc) {
    const doc = await safeUuid(uuid);
    if (!doc) continue;
    if (!allowed(doc, "update")) {
      skipped++;
      continue;
    }
    const data = {};
    for (const { path, had, before, after, gone } of changes) {
      const current = foundry.utils.getProperty(doc._source ?? doc, path);
      if (!sameRecordedValue(current, gone ? undefined : after)) continue;
      data[path] = had ? before : deletion();
    }
    if (!Object.keys(data).length) continue;
    // A token goes back as a jump, so the move isn't counted as walking
    // One document that can't be written must not stop the rest from going back
    try {
      if (doc.documentName === "Token" && typeof doc.move === "function" && ("x" in data || "y" in data)) {
        await doc.move({ x: data.x ?? doc._source.x, y: data.y ?? doc._source.y, action: "displace" }, opts);
      } else await doc.update(data, opts);
    } catch (err) {
      skipped++;
      console.error(`${MODULE_ID} | undo could not put back ${uuid} (${doc.documentName}, parent ${doc.parent?.documentName ?? "none"})`, err);
    }
  }

  for (const { parent: parentUuid, type, data } of [...(rec?.removed ?? [])].reverse()) {
    const parent = await safeUuid(parentUuid);
    const collection = type === "Item" ? parent?.items : parent?.effects;
    if (!parent || !collection || !data?._id || collection.has?.(data._id)) continue;
    if (!allowed(parent, "update")) {
      skipped++;
      continue;
    }
    await parent.createEmbeddedDocuments(type, [data], { keepId: true, ...opts });
  }
  return skipped;
}

async function safeUuid(uuid) {
  if (typeof uuid !== "string") return null;
  try {
    return await fromUuid(uuid);
  } catch {
    return null;
  }
}

/* -------------------------------------------- */
/*  The GM's records                            */
/* -------------------------------------------- */

/** Keep what the GM's browser changed for `user`'s click. Returns its id, or null. */
export async function saveGMRecord(rec, user, messageId = null) {
  if (!recordedAnything(rec)) return null;
  const id = `${game.user.id}.${foundry.utils.randomID()}`;
  const key = id.split(".")[1];
  const record = { user: user.id, message: messageId, at: Date.now(), changes: rec.changes, removed: rec.removed, created: rec.created };
  const update = { [`flags.${MODULE_ID}.${RECORDS}.${key}`]: record };
  const now = Date.now();
  for (const [old, data] of Object.entries(game.user.getFlag(MODULE_ID, RECORDS) ?? {})) {
    if (now - (data?.at ?? 0) > KEEP_MS) update[`flags.${MODULE_ID}.${RECORDS}.${old}`] = deletion();
  }
  await game.user.update(update);
  return id;
}

/** A GM record by id, or null. */
export function readGMRecord(id) {
  if (typeof id !== "string" || !id.includes(".")) return null;
  const [userId, key] = id.split(".");
  const holder = game.users.get?.(userId);
  return holder?.getFlag?.(MODULE_ID, RECORDS)?.[key] ?? null;
}

/** Forget a record once it has been put back. Only a GM can write another GM's flags. */
export async function dropGMRecord(id) {
  const [userId, key] = id.split(".");
  const holder = game.users.get?.(userId);
  if (holder) await holder.update({ [`flags.${MODULE_ID}.${RECORDS}.${key}`]: deletion() });
}
