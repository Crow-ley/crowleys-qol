import { MODULE_ID, I18N } from "../constants.js";
import { ticked, escape, guard, chatLog } from "../util.js";
import { registerMoveWatcher, registerUndoWatcher, recordedPath, isTeleport, isForced, moveStamp } from "./movement.js";
import { spellRegions, insideRegion, recipients, postNote, noteHtml } from "./turn-prompts.js";
import { sourceItem } from "./marks.js";
import { noAutoRolls } from "./card-rolls.js";

// Damage for moving (1.3.6, How and Why 7zzz): Spike Growth and Booming Blade, on the turnPrompt note and handler.

const SPIKE = { key: "spikeGrowth", identifier: "spike-growth" };
const BOOM = { key: "boomingBlade", identifier: "booming-blade" };

/** Called from main.js during "init". */
export function initMoveDamage() {
  registerMoveWatcher(guard("move damage", onMove));
  registerUndoWatcher(guard("move damage: an undo", ({ token, combat }) => spikeGrowth(token, combat, null)));
  // After RSR's own hook, which sets its quick roll flag
  Hooks.once("ready", () => Hooks.on("dnd5e.preUseActivity", guard("Booming Blade's cast", quietBoom)));
}

/** The cast posts the move damage activity, so its dice wait for the creature to move (test pass 1.4.0, N2). */
export function quietBoom(activity, usage, dialog, message) {
  if (!ticked("turnPrompts", BOOM.key) || identifierOf(activity?.item) !== BOOM.identifier) return;
  if (activity === boomActivity(activity.item)) noAutoRolls(usage, message);
}

/** The damage activity that places the Booming Energy effect. */
function boomActivity(item) {
  return firstDamage(item, each => [...(each.effects ?? [])].length > 0);
}

async function onMove({ token, movement, path, combat }) {
  if (!token.actor) return;
  await spikeGrowth(token, combat, movement);
  await boomingBlade(token, combat, movement, path);
}

function turnOf(combat) {
  return { combat: combat.id, round: combat.round, turn: combat.turn, combatantId: combat.combatant?.id ?? null };
}

/** GM-written move prompts from this turn for one row, activity and creature, not taken back. */
function notesFor(key, activity, token, combat) {
  const at = turnOf(combat);
  return chatLog().slice(-200).filter(note => {
    const data = note.flags?.[MODULE_ID]?.turnPrompt;
    return data?.timing === "move" && data.key === key && note.author?.isGM && !note.flags[MODULE_ID].moved?.takenBack
      && data.activity === activity.uuid && data.targets?.[0] === token.uuid && data.combat === at.combat && data.round === at.round
      && (at.combatantId && data.combatantId ? data.combatantId === at.combatantId : data.turn === at.turn);
  });
}

/** The caster's side and the mover's players: the mover rolls once it has decided how far to go. */
function whisperTo(caster, token) {
  const ids = new Set(recipients(caster, [token]));
  for (const user of game.users.filter(user => !user.isGM && token.actor?.testUserPermission(user, "OWNER"))) ids.add(user.id);
  return [...ids];
}

function firstDamage(item, pick = () => true) {
  const damage = [...(item?.system?.activities ?? [])].filter(activity => activity.type === "damage");
  return damage.find(pick) ?? damage[0] ?? null;
}

/* -------------------------------------------- */
/*  Spike Growth                                */
/* -------------------------------------------- */

/** Spaces the creature entered inside the area this turn, counted again from the record on every move and undo. */
function stepsInside(token, region) {
  const path = recordedPath(token);
  let steps = 0;
  for (let i = 1; i < path.length; i++) {
    // Pushed counts, teleported doesn't
    if (!isTeleport(path[i]) && insideRegion(token, region, path[i])) steps++;
  }
  return steps;
}

/** One open prompt per creature, spell and turn, whose count follows the creature's moves. Pressed ones stay as they were. */
async function spikeGrowth(token, combat, movement) {
  if (!ticked("turnPrompts", SPIKE.key) || !token.actor) return;
  // Any creature, the caster too
  for (const { region, item } of spellRegions(SPIKE, token.parent)) {
    const activity = firstDamage(item);
    if (!activity) continue;
    const notes = notesFor(SPIKE.key, activity, token, combat);
    const pressed = notes.filter(note => note.flags[MODULE_ID].turnPrompt.done)
      .reduce((sum, note) => sum + (note.flags[MODULE_ID].turnPrompt.steps ?? 0), 0);
    const steps = stepsInside(token, region) - pressed;
    const open = notes.find(note => !note.flags[MODULE_ID].turnPrompt.done);
    if (open) {
      await recount(open, token, item, activity, steps);
      continue;
    }
    if (steps < 1 || !movement) continue;
    const data = {
      key: SPIKE.key, use: "damage", activity: activity.uuid, scaling: 0, target: token.uuid, targets: [token.uuid],
      ...turnOf(combat), timing: "move", steps
    };
    data.text = spikeText(token, item, activity, steps);
    await postNote({ caster: item.actor, data, whisper: whisperTo(item.actor, token), moved: { ...moveStamp(token, movement, combat), flag: "turnPrompt" } });
  }
}

async function recount(note, token, item, activity, steps) {
  const data = note.flags[MODULE_ID].turnPrompt;
  if (steps === data.steps) return;
  if (steps < 1) {
    // Every space in the area was undone
    const line = game.i18n.format(`${I18N}.Movement.Undone`, { target: token.name });
    await note.update({
      content: `<p><s>${escape(data.text)}</s></p><p><em>${escape(line)}</em></p>`,
      [`flags.${MODULE_ID}.moved.takenBack`]: true,
      [`flags.${MODULE_ID}.turnPrompt.done`]: true
    });
    return;
  }
  const text = spikeText(token, item, activity, steps);
  await note.update({
    content: noteHtml({ ...data, text }),
    [`flags.${MODULE_ID}.turnPrompt.steps`]: steps,
    [`flags.${MODULE_ID}.turnPrompt.text`]: text
  });
}

function spikeText(token, item, activity, steps) {
  const grid = token.parent?.grid;
  const distance = `${steps * (grid?.distance ?? 5)} ${grid?.units ?? "ft"}`;
  const part = [...(activity.damage?.parts ?? [])][0];
  const dice = part?.denomination ? `${(part.number || 1) * steps}d${part.denomination}` : `×${steps}`;
  return game.i18n.format(`${I18N}.TurnPrompts.Text.SpikeGrowth`, { target: token.name, caster: item.actor.name, spell: item.name, distance, dice });
}

/* -------------------------------------------- */
/*  Booming Blade                               */
/* -------------------------------------------- */

/** Feet the creature moved by its own choice on this move. Pushes and teleports aren't willing. */
function willingFeet(token, path) {
  const grid = token.parent?.grid;
  if (!grid?.size) return 0;
  let pixels = 0;
  for (let i = 1; i < path.length; i++) {
    if (isForced(path[i])) continue;
    pixels += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  }
  return (pixels / grid.size) * (grid.distance ?? 5);
}

/** A creature sheathed in booming energy that moves 5 feet or more: one prompt for the caster's damage. */
async function boomingBlade(token, combat, movement, path) {
  if (!ticked("turnPrompts", BOOM.key)) return;
  const effects = (token.actor.effects ?? []).filter(effect => !effect.disabled && identifierOf(sourceItem(effect)) === BOOM.identifier);
  if (!effects.length) return;
  const grid = token.parent?.grid;
  if (willingFeet(token, path) < (grid?.distance ?? 5) - 0.01) return;
  for (const effect of effects) {
    const item = sourceItem(effect);
    const caster = item?.actor;
    if (!caster || caster === token.actor) continue;
    const activity = boomActivity(item);
    if (!activity || alreadyBoomed(effect)) continue;
    const data = {
      key: BOOM.key, use: "damage", activity: activity.uuid, scaling: 0, target: token.uuid, targets: [token.uuid],
      ...turnOf(combat), timing: "move", ends: true, effect: effect.uuid
    };
    data.text = game.i18n.format(`${I18N}.TurnPrompts.Text.BoomingBlade`, { target: token.name, caster: caster.name, spell: item.name });
    await postNote({ caster, data, whisper: whisperTo(caster, token), moved: { ...moveStamp(token, movement, combat), flag: "turnPrompt" } });
  }
}

/** One open prompt per effect. Pressing deletes the effect, so a later cast is a new one. */
function alreadyBoomed(effect) {
  return chatLog().slice(-200).some(note => {
    const data = note.flags?.[MODULE_ID]?.turnPrompt;
    return data?.key === BOOM.key && data.effect === effect.uuid && note.author?.isGM && !data.done && !note.flags[MODULE_ID].moved?.takenBack;
  });
}

function identifierOf(item) {
  return item?.system?.identifier ?? item?.identifier ?? null;
}
