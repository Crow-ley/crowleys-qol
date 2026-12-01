import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, pickOption } from "../util.js";
import { getRolls, isSavingThrow, rollTarget, rulesVersion, rollsChanged } from "./rolls.js";
import { speakerToken, tokenDocument, withinFeet } from "./distance.js";
import { COMPASS, pushToken, pullToken, moveToken, pushBack } from "./modifiers/weapon-masteries.js";

// Moves on a failed save from a card (How and Why 7zzs): Thunderwave, Gust of Wind, Lightning Lure,
// Telekinetic's shove, Shield Bash and Gathered Swarm. The active GM's browser moves the creature.

/** way: fixed. ways: picked on use and kept on the card as flag moveWay. */
export const MOVE_ROWS = [
  { key: "thunderwave", identifier: "thunderwave", setting: "thunderwaveEnabled", rules: ["modern"], feet: 10, way: "away" },
  { key: "gustOfWind", identifier: "gust-of-wind", setting: "gustOfWindEnabled", rules: ["modern"], feet: 15, way: "away" },
  { key: "lightningLure", identifier: "lightning-lure", setting: "lightningLureEnabled", rules: ["modern", "legacy"], feet: 10, way: "toward", reach: 5 },
  { key: "telekinetic", identifier: "telekinetic", setting: "telekineticShoveEnabled", rules: ["modern"], feet: 5, ways: ["away", "toward"] },
  { key: "shieldBash", identifier: "shield-master", setting: "shieldBashEnabled", rules: ["modern"], feet: 5, ways: ["away", "prone"] },
  { key: "gatheredSwarm", identifier: "gathered-swarm", setting: "gatheredSwarmEnabled", rules: ["modern", "legacy"], feet: 15, ways: ["away", ...Object.keys(COMPASS)] }
];

export const WAY_FLAG = "moveWay";
const DONE_FLAG = "moveDone";

function moveRow(item) {
  const identifier = item?.system?.identifier ?? item?.identifier;
  const row = MOVE_ROWS.find(each => each.identifier === identifier);
  return row && setting(row.setting) && row.rules.includes(rulesVersion()) ? row : null;
}

export function wayLabel(way) {
  return game.i18n.localize(`${I18N}.Moves.Way.${way}`);
}

/** Ask which way. Null when closed. */
export async function pickWay(row, title, target, { ways = row.ways, pick = "Moves.Pick" } = {}) {
  return pickOption({
    title,
    icon: "fa-arrows-up-down-left-right",
    intro: escape(game.i18n.format(`${I18N}.${pick}`, { target: target ?? "", distance: row.feet })),
    options: ways.map(way => ({ value: way, label: wayLabel(way) })),
    confirm: game.i18n.localize(`${I18N}.Moves.Confirm`)
  });
}

/* -------------------------------------------- */
/*  The choice, made on use                     */
/* -------------------------------------------- */

/** dnd5e.postUseActivity: a shove or bash used from the sheet asks its choice, unless our button already put it on the card. */
async function onMoveSpellUse(activity, config, results) {
  const row = activity?.type === "save" ? moveRow(activity.item) : null;
  const card = results?.message;
  if (!row?.ways || !card || card.author?.id !== game.user.id || card.getFlag(MODULE_ID, WAY_FLAG)) return;
  const target = card.system?.targets?.[0]?.name;
  const way = await pickWay(row, activity.item.name, target);
  if (way) await card.setFlag(MODULE_ID, WAY_FLAG, way);
}

/* -------------------------------------------- */
/*  Failed saves, on the active GM's browser    */
/* -------------------------------------------- */

/** The card a save was rolled from, when it names a move row. */
function moveCard(message) {
  const card = message.getOriginatingMessage?.();
  if (!card || card === message) return null;
  const activity = card.getAssociatedActivity?.();
  const row = activity?.type === "save" ? moveRow(activity.item) : null;
  const caster = activity?.actor;
  if (!row || !caster) return null;
  // A card a player wrote only counts for their own creature
  if (!card.author?.isGM && !caster.testUserPermission?.(card.author, "OWNER")) return null;
  return { card, activity, row, caster };
}

/** The saver's token: the card's saved target for that actor, else its own. */
function saverToken(card, saver) {
  return (card.system?.targets ?? []).map(each => tokenDocument(each.token)).find(each => each?.actor === saver)
    ?? saver.token ?? saver.getActiveTokens?.(false, true)?.[0] ?? null;
}

const queues = new Map();

/** Saves from one card run one at a time, so each reads the done list the one before wrote. */
function queued(id, task) {
  const next = (queues.get(id) ?? Promise.resolve()).then(task);
  const tail = next.catch(() => {});
  queues.set(id, tail);
  tail.then(() => { if (queues.get(id) === tail) queues.delete(id); });
  return next;
}

function onMoveSave(message) {
  if (!game.users.activeGM?.isSelf || !isSavingThrow(message)) return;
  const found = moveCard(message);
  if (found) return queued(found.card.id, () => moveSaver(message, found));
}

async function moveSaver(message, { card, activity, row, caster }) {
  const saver = ChatMessage.getSpeakerActor(message.speaker);
  if (!saver || saver === caster) return;
  const targets = (card.system?.targets ?? []).map(each => each.actor ?? tokenDocument(each.token)?.actor?.uuid);
  if (targets.length && !targets.includes(saver.uuid)) return;
  const done = card.getFlag(MODULE_ID, DONE_FLAG) ?? [];
  if (done.some(each => each.actor === saver.uuid)) return;
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? activity.save?.dc?.value;
  if (!roll || !Number.isFinite(dc) || roll.total >= dc) return;
  const way = row.way ?? card.getFlag(MODULE_ID, WAY_FLAG);
  if (!(row.ways ?? [row.way]).includes(way)) return;
  const token = saverToken(card, saver);
  const from = speakerToken(card) ?? caster.getActiveTokens?.(false, true)?.[0] ?? null;
  if (!token || !from || from.parent !== token.parent) return;

  // Marked first, so a second copy of the save finds it done
  await card.setFlag(MODULE_ID, DONE_FLAG, [...done, { actor: saver.uuid, save: message.id }]);
  const result = await applyMove(row, way, from, token);
  const now = card.getFlag(MODULE_ID, DONE_FLAG) ?? [];
  await card.setFlag(MODULE_ID, DONE_FLAG, now.map(each => (each.actor === saver.uuid ? { ...each, ...result } : each)));
  if (row.reach && result.moved !== undefined && !withinFeet(from, token, row.reach)) {
    await noteGM(game.i18n.format(`${I18N}.Moves.OutOfReach`, { name: escape(activity.item.name), target: escape(token.name), reach: row.reach }));
  }
  // A pull on a creature already beside the caster has nowhere to go
  const beside = way === "toward" && withinFeet(from, token, 5);
  if (result.blocked && !beside) await noteGM(game.i18n.format(`${I18N}.Moves.Blocked`, { name: escape(activity.item.name), target: escape(token.name) }));
}

/** Push, pull, a compass step or Prone. Returns what a reroll needs to take it back. */
async function applyMove(row, way, from, token) {
  if (way === "prone") {
    if (token.actor.statuses?.has("prone")) return { prone: false };
    await token.actor.toggleStatusEffect("prone", { active: true });
    return { prone: true, holder: token.actor.uuid };
  }
  const spaces = Math.max(1, Math.round(row.feet / 5));
  const moved = way === "away" ? await pushToken(from, token, spaces)
    : way === "toward" ? await pullToken(from, token, spaces)
      : COMPASS[way] ? await moveToken(token, COMPASS[way], spaces) : null;
  if (!moved) return { failed: true };
  if (!moved.spaces) return { moved: 0, blocked: true };
  return { moved: moved.spaces, token: token.uuid, from: moved.from };
}

async function noteGM(content) {
  await ChatMessage.implementation.create({ content: `<p>${content}</p>`, whisper: game.users.filter(user => user.isGM).map(user => user.id) });
}

/** A failed save rerolled to a success takes the move back, while the creature still stands where it was moved. */
function onMoveSaveUpdate(message, changes) {
  if (!game.users.activeGM?.isSelf || !isSavingThrow(message) || !rollsChanged(changes)) return;
  const found = moveCard(message);
  if (found) return queued(found.card.id, () => retractMove(message, found));
}

async function retractMove(message, { card, activity }) {
  const done = card.getFlag(MODULE_ID, DONE_FLAG) ?? [];
  const entry = done.find(each => each.save === message.id && !each.retracted);
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? activity.save?.dc?.value;
  if (!entry || !roll || !Number.isFinite(dc) || roll.total < dc) return;
  await card.setFlag(MODULE_ID, DONE_FLAG, done.map(each => (each === entry ? { ...each, retracted: true } : each)));
  if (entry.moved) await pushBack(entry.token, entry.from);
  if (entry.prone) {
    const holder = await fromUuid(entry.holder);
    if (holder?.statuses?.has("prone")) await holder.toggleStatusEffect("prone", { active: false });
  }
}

/** Called from main.js during "init". */
export function initSaveMoves() {
  Hooks.on("dnd5e.postUseActivity", guard("Moves: asking the direction", onMoveSpellUse));
  Hooks.on("createChatMessage", guard("Moves: a failed save", onMoveSave));
  Hooks.on("updateChatMessage", guard("Moves: a rerolled save", onMoveSaveUpdate));
}
