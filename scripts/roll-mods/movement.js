import { MODULE_ID, I18N } from "../constants.js";
import { guard, chatLog, escape } from "../util.js";

// Movement tracking (1.2.0, How and Why 7zzi): reads each move's path from Foundry and never adds up distance.

const WATCHERS = [];
const UNDO_WATCHERS = [];

/** Add a function called with { token, movement, path, combat } for each recorded move. */
export function registerMoveWatcher(fn) {
  WATCHERS.push(fn);
}

/** Add a function called with { token, combat } after an undo shortened a mover's record. */
export function registerUndoWatcher(fn) {
  UNDO_WATCHERS.push(fn);
}

/** Called from main.js during "init". */
export function initMovement() {
  Hooks.on("moveToken", guard("movement", onMove));
}

/** The started combat holding this token, or null. TokenDocument#combatant only reads the combat this browser views. */
export function combatOfToken(token) {
  return findCombatant(token)?.combat ?? null;
}

/** The token's combatant in a started combat on its scene, or null. */
export function combatantOf(token) {
  return findCombatant(token)?.combatant ?? null;
}

function findCombatant(token) {
  for (const combat of game.combats ?? []) {
    if (!combat?.started) continue;
    const combatant = combat.combatants?.find?.(c => c.tokenId === token?.id && (!c.sceneId || c.sceneId === token.parent?.id));
    if (combatant) return { combat, combatant };
  }
  return null;
}

/** The squares a move passed through, its start first. Each later square carries the action that reached it. */
export function movePath(movement, token = null) {
  const path = [movement.origin, ...(movement.passed?.waypoints ?? [])];
  const grid = token?.parent?.grid;
  return grid?.isGridless ? withSteps(path, grid.size / 2) : path;
}

/**
 * Every point the token's recorded moves passed this turn, its first start first. Reads core's internal
 * _movementHistory, which Foundry wipes at each turn start. Gridless records get a point every grid space.
 */
export function recordedPath(token) {
  const history = token?._source?._movementHistory ?? [];
  const grid = token?.parent?.grid;
  return grid?.isGridless ? withSteps(history, grid.size) : [...history];
}

/** Teleports (blink, displace) jump over the squares between. */
export function isTeleport(point) {
  return !!CONFIG.Token?.movement?.actions?.[point?.action]?.teleport || point?.action === "displace";
}

/** A move the creature didn't choose: our pushes fall, Foundry's displace teleports. */
export function isForced(point) {
  return point?.action === "fall" || isTeleport(point);
}

/**
 * The longest straight stretch of chosen movement the token's record ends with, as { start, end, feet }, or null.
 * Points may stray up to half a grid space from the line, since grid moves zigzag.
 */
export function straightRun(token) {
  const history = token?._source?._movementHistory ?? [];
  const grid = token?.parent?.grid;
  if (history.length < 2 || !grid?.size) return null;
  const end = history.at(-1);
  let startIndex = history.length - 1;
  for (let j = history.length - 2; j >= 0; j--) {
    // The step into history[j + 1] must be walked, and every point between must hug the line
    if (isForced(history[j + 1])) break;
    const run = history.slice(j);
    if (!run.every(point => offLine(history[j], end, point) <= grid.size / 2)) break;
    startIndex = j;
  }
  if (startIndex === history.length - 1) return null;
  const start = history[startIndex];
  const pixels = Math.hypot(end.x - start.x, end.y - start.y);
  return { start, end, feet: (pixels / grid.size) * (grid.distance ?? 5) };
}

/** Pixels from `point` to the segment a to b. */
function offLine(a, b, point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0;
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

/** Gridless moves get no in-between points from Foundry, so add one every `step` pixels along each walked segment. */
function withSteps(path, step) {
  if (!(step > 0)) return path;
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const teleport = !!CONFIG.Token?.movement?.actions?.[to.action]?.teleport;
    const count = teleport ? 0 : Math.min(200, Math.max(0, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step) - 1));
    const climbs = Number.isFinite(from.elevation) && Number.isFinite(to.elevation);
    for (let s = 1; s <= count; s++) {
      const t = s / (count + 1);
      const point = { ...to, x: from.x + ((to.x - from.x) * t), y: from.y + ((to.y - from.y) * t), intermediate: true };
      if (climbs) point.elevation = from.elevation + ((to.elevation - from.elevation) * t);
      out.push(point);
    }
    out.push(to);
  }
  return out;
}

/** Index of the first square where `inside` turns true after being false, or -1. */
export function firstEntry(path, inside) {
  let before = inside(path[0]);
  for (let i = 1; i < path.length; i++) {
    const now = inside(path[i]);
    if (now && !before) return i;
    before = now;
  }
  return -1;
}

async function onMove(token, movement) {
  if (!game.users.activeGM?.isSelf || !movement) return;
  if (movement.method === "undo") {
    await takeBack(token);
    const combat = combatOfToken(token);
    if (combat) for (const watcher of UNDO_WATCHERS) await watcher({ token, combat });
    return;
  }
  // Foundry records moves only in a started combat, for combatants, so only those can be undone and taken back
  if (!movement.recorded || movement.method === "paste") return;
  const combat = combatOfToken(token);
  if (!combat) return;
  const path = movePath(movement, token);
  if (path.length < 2) return;
  for (const watcher of WATCHERS) await watcher({ token, movement, path, combat });
}

/* -------------------------------------------- */
/*  Prompts a move raised                       */
/* -------------------------------------------- */

/** Saved on a note a move raised, so an undo can take it back. The caller adds `flag`, the note's prompt data key. */
export function moveStamp(token, movement, combat) {
  return {
    token: token.uuid, combat: combat.id, round: combat.round, turn: combat.turn, combatantId: combat.combatant?.id ?? null,
    before: recordedBefore(token, movement)
  };
}

/** How many waypoints the mover's record held before this move. An undo puts it back to this length or less. */
function recordedBefore(token, movement) {
  const length = movement.history?.recorded?.waypoints?.length;
  if (Number.isInteger(length)) return length;
  const history = token._source?._movementHistory ?? [];
  const index = history.findIndex(waypoint => waypoint.movementId === movement.id);
  return index >= 0 ? index : history.length;
}

/** Same combat turn as now. */
function sameTurn(stamp, combat) {
  return stamp.combat === combat.id && stamp.round === combat.round
    && (stamp.combatantId ? stamp.combatantId === (combat.combatant?.id ?? null) : stamp.turn === combat.turn);
}

/** GM-written notes from this turn that this token's moves raised and nobody took back. */
function movedNotes(token, combat) {
  return chatLog().slice(-200).filter(note => {
    const moved = note.flags?.[MODULE_ID]?.moved;
    return moved && !moved.takenBack && note.author?.isGM && moved.token === token.uuid && sameTurn(moved, combat);
  });
}

/** An undo or tracker revert crosses out notes whose moves are no longer in the token's record. */
async function takeBack(token) {
  const combat = combatOfToken(token);
  if (!combat) return;
  const length = token._source?._movementHistory?.length ?? 0;
  for (const note of movedNotes(token, combat)) {
    const moved = note.flags[MODULE_ID].moved;
    if (length > moved.before) continue;
    const data = note.flags[MODULE_ID][moved.flag] ?? {};
    const key = data.done ? "Movement.UndoneAfter" : "Movement.Undone";
    const line = game.i18n.format(`${I18N}.${key}`, { target: token.name });
    await note.update({
      content: `<p><s>${escape(data.text ?? "")}</s></p><p><em>${escape(line)}</em></p>`,
      [`flags.${MODULE_ID}.moved.takenBack`]: true,
      [`flags.${MODULE_ID}.${moved.flag}.done`]: true
    });
  }
}
