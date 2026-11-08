import { MODULE_ID, I18N } from "./constants.js";

/**
 * GM SOCKET
 *
 * Some actions change documents a player doesn't own, like rolling an
 * enemy's saving throw and putting a condition on it. Players can't do that
 * themselves, and the module never fakes GM rights. Instead the player's
 * browser sends a request over the module's socket ("socket": true in
 * module.json), and the active GM's browser does the work, after checking
 * the request itself.
 *
 * Foundry relays module socket messages to every other connected client.
 * Only the one active GM (game.users.activeGM) acts on them, so two GMs
 * never do the same thing twice.
 */

const CHANNEL = `module.${MODULE_ID}`;

/** Action name to handler(data, user). Handlers must check everything they are sent. */
const HANDLERS = new Map();

/** Add a GM-side action. Called during "init". */
export function registerSocketHandler(action, handler) {
  HANDLERS.set(action, handler);
}

/** Start listening. Called once on "ready", when game.socket and game.users exist. */
export function initSocket() {
  game.socket.on(CHANNEL, async payload => {
    if (!game.users.activeGM?.isSelf) return;
    const handler = HANDLERS.get(payload?.action);
    const user = game.users.get(payload?.userId);
    if (!handler || !user) return;
    try {
      await handler(payload.data ?? {}, user);
    } catch (err) {
      console.error(`${MODULE_ID} | socket action ${payload.action} failed`, err);
    }
  });
}

/**
 * Ask the active GM's browser to run an action. If this user is that GM, it
 * runs right here. Returns false when no GM is connected to do it.
 * @returns {Promise<boolean>}
 */
export async function askGM(action, data) {
  const gm = game.users.activeGM;
  if (!gm) {
    ui.notifications.warn(game.i18n.localize(`${I18N}.Socket.NoGM`));
    return false;
  }
  if (gm.isSelf) {
    await HANDLERS.get(action)?.(data, game.user);
    return true;
  }
  game.socket.emit(CHANNEL, { action, userId: game.user.id, data });
  return true;
}
