import { MODULE_ID, I18N } from "./constants.js";
import { tokenDocument } from "./roll-mods/distance.js";

// GM queries through User#query, which stamps the real sender.

/** Action name to handler(data, user). Returning false refuses; returning nothing counts as done. */
const HANDLERS = new Map();

/** Add a GM-side action. Called while the files load, before "init". */
export function registerSocketHandler(action, handler) {
  HANDLERS.set(action, handler);
}

/** Register every handler as a Foundry query. Called from main.js during "init". */
export function initSocket() {
  for (const [action, handler] of HANDLERS) {
    CONFIG.queries[`${MODULE_ID}.${action}`] = async (data, { user } = {}) => {
      if (!game.users.activeGM?.isSelf || !user) return false;
      return (await handler(data ?? {}, user)) !== false;
    };
  }
}

/** Ask the active GM's browser to run an action. True once done, false with no GM or when it failed or refused. */
export async function askGM(action, data) {
  const gm = game.users.activeGM;
  if (!gm) {
    ui.notifications.warn(game.i18n.localize(`${I18N}.Socket.NoGM`));
    return false;
  }
  try {
    if (gm.isSelf) {
      const handler = HANDLERS.get(action);
      if (!handler) return false;
      return (await handler(data, game.user)) !== false;
    }
    return await gm.query(`${MODULE_ID}.${action}`, data) === true;
  } catch (err) {
    console.error(`${MODULE_ID} | GM action ${action} failed`, err);
    return false;
  }
}

/* -------------------------------------------- */
/*  Checks GM handlers share                    */
/* -------------------------------------------- */

/** The message and its speaker, when `user` owns that actor. Null otherwise. */
export function ownSpeaker(messageId, user) {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  return actor?.testUserPermission(user, "OWNER") ? { message, actor } : null;
}

/**
 * The actor behind `uuid` (an Actor, or a Token's actor) when `user` owns it. Null otherwise. For a request made before
 * there is a message to check, such as a roll RSR hasn't posted yet.
 */
export async function ownedRoller(uuid, user) {
  const doc = typeof uuid === "string" ? await fromUuid(uuid) : null;
  const actor = doc?.documentName === "Actor" ? doc : doc?.actor ?? null;
  return actor?.testUserPermission(user, "OWNER") ? actor : null;
}

/** Whether `user` could see the message: blind is GM only, a whisper needs the user. */
export function visibleTo(message, user) {
  if (user.isGM) return true;
  if (message.blind) return false;
  const whisper = message.whisper ?? [];
  return !whisper.length || whisper.includes(user.id);
}

/** The token a request names, when it has an actor. */
export async function tokenFrom(uuid) {
  const token = typeof uuid === "string" ? tokenDocument(uuid) ?? await fromUuid(uuid) : null;
  return token?.documentName === "Token" && token.actor ? token : null;
}

/** That token, when it is one of the roll's saved targets or the roll saved none. */
export async function requestedToken(message, uuid) {
  const token = await tokenFrom(uuid);
  const saved = (message.system?.targets ?? []).map(target => target.token).filter(Boolean);
  return token && saved.length && !saved.includes(token.uuid) ? null : token;
}
