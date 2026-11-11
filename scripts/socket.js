import { MODULE_ID, I18N } from "./constants.js";

/**
 * GM QUERIES
 *
 * Some actions change documents a player doesn't own, like rolling an
 * enemy's saving throw and putting a condition on it. Players can't do that
 * themselves, and the module never fakes GM rights. Instead the player's
 * browser asks the active GM's browser to do it, and the GM side checks the
 * request before acting.
 *
 * Since 0.8.1 this uses Foundry's own User#query (v13+). Up to 0.8.0 it was
 * a module socket, where the player's client sent its own user id along and
 * the GM side had to take that on trust. With a query the server stamps the
 * real sender on the request, so `user` in a handler is who it says it is.
 * The GM's answer also comes back, so askGM() knows whether it was done.
 */

/**
 * Action name to handler(data, user). Handlers still check everything they
 * are sent. A handler that returns false refused the request (0.9.0), and
 * askGM() then returns false too. Returning nothing counts as done.
 */
const HANDLERS = new Map();

/** Add a GM-side action. Called while the module's files load, before "init". */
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

/**
 * Ask the active GM's browser to run an action, and wait for it. If this
 * user is that GM, it runs right here.
 * @returns {Promise<boolean>}  true once the GM side has done it, false when
 *   no GM is connected or the GM side failed or refused.
 */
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
