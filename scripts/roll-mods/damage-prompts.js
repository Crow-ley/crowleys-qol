import { MODULE_ID, I18N } from "../constants.js";
import { ticked, escape, guard, onPageClick } from "../util.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { rulesVersion, getRolls, isDamage } from "./rolls.js";
import { withinFeet } from "./distance.js";
import { featureItem } from "./items.js";
import { sourceItem } from "./marks.js";
import { useQuietly } from "./card-rolls.js";

// Prompts at 0 hit points (How and Why 7zj): when damage drops a creature to 0, a GM-written whisper offers its feature.

const BUTTON = "crowleys-qol-drop-prompt";

/** Setting choices, in menu order. */
export const DROP_PROMPTS = ["undeadFortitude", "deathBurst", "relentlessRage"];

const ROWS = [
  { key: "undeadFortitude", identifier: "undead-fortitude", use: "fortitude", text: "UndeadFortitude", button: "Save" },
  { key: "deathBurst", identifier: "death-burst", use: "card", text: "DeathBurst", button: "Card" },
  { key: "relentlessRage", identifier: "relentless-rage", use: "relentless", text: "RelentlessRage", button: "Save" }
];

/** Called from main.js during "init". */
export function initDropPrompts() {
  Hooks.on("dnd5e.calculateDamage", guard("drop prompts", noteDamage));
  Hooks.on("dnd5e.preApplyDamage", guard("drop prompts", noteHitPoints));
  Hooks.on("dnd5e.applyDamage", guard("drop prompts", onApplyDamage));
  onPageClick(`.${BUTTON}`, guard("drop prompt click", onPromptClick));
}

/* -------------------------------------------- */
/*  Spotting the drop                           */
/* -------------------------------------------- */

// applyDamage passes the same options object to all three hooks, so notes ride along on it
function notes(options) {
  return (options[MODULE_ID] ??= {});
}

/** Damage types that dealt any damage. */
function noteDamage(actor, damages, options) {
  if (!options) return;
  notes(options).types = [...damages].filter(d => d.value > 0).map(d => d.type);
}

function noteHitPoints(actor, amount, updates, options) {
  const hp = actor.system?.attributes?.hp;
  if (!options || !hp) return;
  Object.assign(notes(options), { before: hp.value, temp: hp.temp ?? 0 });
}

/** A damage card rolled as a Critical Hit. */
function fromCritical(options) {
  const message = options.origin ?? options.originatingMessage;
  return !!message && getRolls(message).some(roll => isDamage(roll) && (roll.isCritical ?? roll.options?.isCritical));
}

/** Runs on the browser that applied the damage, which owns the actor. */
async function onApplyDamage(actor, amount, options) {
  const noted = options?.[MODULE_ID];
  const hp = actor.system?.attributes?.hp;
  if (!noted || !(noted.before > 0) || !(amount > 0) || !hp || hp.value > 0) return;
  const report = {
    actorUuid: actor.uuid, amount,
    radiant: noted.types?.includes("radiant") ?? false,
    critical: fromCritical(options),
    // Damage left over after 0 that reaches the hit point maximum kills outright
    overflow: amount - noted.before - noted.temp
  };
  if (game.user.isGM) await postDropPrompts(actor, report);
  else await askGM("dropReport", report);
}

/** A player's browser applied it. The report is checked against the actor as it is now. */
registerSocketHandler("dropReport", async (data, user) => {
  const actor = typeof data.actorUuid === "string" ? await fromUuid(data.actorUuid) : null;
  if (actor?.documentName !== "Actor" || !actor.testUserPermission(user, "OWNER")) return false;
  if ((actor.system?.attributes?.hp?.value ?? 1) > 0) return false;
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) return false;
  await postDropPrompts(actor, { amount, radiant: !!data.radiant, critical: !!data.critical, overflow: Number(data.overflow) || 0 });
});

/** Is the barbarian's Rage effect on? Matched by the Rage item it came from. */
export function raging(actor) {
  return (actor.appliedEffects ?? []).some(effect => !effect.disabled && sourceItem(effect)?.system?.identifier === "rage");
}

function saveActivity(item) {
  return [...(item?.system?.activities ?? [])].find(activity => activity.type === "save") ?? null;
}

/** Relentless Rage's DC: the PHB activity's own formula, else 10 plus 5 for each earlier use. */
function relentlessDC(item) {
  const dc = saveActivity(item)?.save?.dc?.value;
  return Number.isFinite(dc) ? dc : 10 + 5 * (item.system?.uses?.spent ?? 0);
}

/** Each feature that applies to this drop, as { row, item, dc }. */
export function dropFeatures(actor, { amount, radiant, critical, overflow }) {
  const found = [];
  for (const row of ROWS) {
    if (!ticked("dropPrompts", row.key)) continue;
    const item = featureItem(actor, row.identifier);
    if (!item) continue;
    if (row.use === "fortitude") {
      if (radiant || critical) continue;
      found.push({ row, item, dc: 5 + amount });
    } else if (row.use === "card") {
      if (saveActivity(item)) found.push({ row, item, dc: null });
    } else if (row.use === "relentless") {
      const max = actor.system?.attributes?.hp?.max ?? Infinity;
      if (!raging(actor) || overflow >= max) continue;
      found.push({ row, item, dc: relentlessDC(item) });
    }
  }
  return found;
}

/* -------------------------------------------- */
/*  The prompt                                  */
/* -------------------------------------------- */

function tokenOf(actor) {
  return actor.token ?? actor.getActiveTokens?.(false, true)?.[0] ?? null;
}

/** GMs, plus the creature's players unless its token is hidden from them. */
function recipients(actor, token) {
  return game.users.filter(user => user.isGM || (!token?.hidden && actor.testUserPermission(user, "OWNER"))).map(user => user.id);
}

async function postDropPrompts(actor, report) {
  const token = tokenOf(actor);
  for (const { row, item, dc } of dropFeatures(actor, report)) {
    const data = { key: row.key, use: row.use, actor: actor.uuid, token: token?.uuid ?? null, item: item.uuid, dc };
    data.text = game.i18n.format(`${I18N}.DropPrompts.Text.${row.text}`, { name: token?.name ?? actor.name, feature: item.name, dc });
    const label = game.i18n.localize(`${I18N}.DropPrompts.Button.${row.button}`);
    await ChatMessage.implementation.create({
      speaker: ChatMessage.getSpeaker({ actor, token }),
      whisper: recipients(actor, token),
      content: `<p>${escape(data.text)}</p><button type="button" class="${BUTTON}"><i class="fa-solid fa-skull"></i> ${escape(label)}</button>`,
      flags: { [MODULE_ID]: { dropPrompt: data } }
    });
  }
}

async function onPromptClick(button) {
  const messageId = button.closest("[data-message-id]")?.dataset.messageId;
  if (!messageId) return;
  button.disabled = true;
  const done = await askGM("dropPrompt", { messageId });
  if (!done) {
    button.disabled = false;
    ui.notifications.warn(game.i18n.localize(`${I18N}.DropPrompts.Refused`));
  }
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

const running = new Set();

/** Only a prompt a GM's browser wrote counts, since anyone can post a message with these flags. */
registerSocketHandler("dropPrompt", async ({ messageId }, user) => {
  const note = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const data = note?.flags?.[MODULE_ID]?.dropPrompt;
  if (!data || data.done || !note.author?.isGM || !ticked("dropPrompts", data.key)) return false;
  const actor = typeof data.actor === "string" ? await fromUuid(data.actor) : null;
  const item = typeof data.item === "string" ? await fromUuid(data.item) : null;
  if (!actor || !item || item.actor?.uuid !== actor.uuid) return false;
  if (!user.isGM && (!actor.testUserPermission(user, "OWNER") || !note.whisper?.includes?.(user.id))) return false;
  if (running.has(note.id)) return false;

  running.add(note.id);
  try {
    const result = data.use === "card" ? await postBurst(actor, item, data) : await rollAndApply(actor, item, data);
    if (result === false) return false;
    const by = game.i18n.format(`${I18N}.TurnPrompts.Done`, { user: user.name });
    const lines = [data.text, result, by].filter(line => typeof line === "string");
    await note.update({
      content: lines.map((line, i) => (i === lines.length - 1 ? `<p><em>${escape(line)}</em></p>` : `<p>${escape(line)}</p>`)).join(""),
      [`flags.${MODULE_ID}.dropPrompt.done`]: true
    });
    return true;
  } finally {
    running.delete(note.id);
  }
});

/** What dnd5e saves on a message about a target. */
function describe(token) {
  const actor = token.actor;
  return { actor: actor.uuid, ac: actor.system?.attributes?.ac?.value ?? null, img: token.texture?.src, name: token.name, token: token.uuid };
}

/** Death Burst: post the save card with nothing spent, aimed at the creatures in its emanation. */
async function postBurst(actor, item, data) {
  const activity = saveActivity(item);
  if (!activity) return false;
  const token = data.token ? await fromUuid(data.token) : null;
  const feet = Number(activity.target?.template?.size) || 5;
  const near = (token?.parent?.tokens ?? []).filter(other => other !== token && other.actor && withinFeet(token, other, feet));
  const usage = { consume: false, create: { measuredTemplate: false }, concentration: { begin: false } };
  const results = await useQuietly(activity, usage, { data: { system: { targets: near.map(describe) } } });
  return results?.message ? null : false;
}

/** Undead Fortitude and Relentless Rage: the GM's browser rolls the Constitution save and sets the hit points. */
async function rollAndApply(actor, item, data) {
  const hp = actor.system?.attributes?.hp;
  if (!hp || hp.value > 0) return false;
  const relentless = data.use === "relentless";
  const dc = relentless ? relentlessDC(item) : Number(data.dc);
  if (!Number.isFinite(dc)) return false;
  const token = data.token ? await fromUuid(data.token) : null;

  const rolls = await actor.rollSavingThrow({ ability: "con", target: dc }, { configure: false }, {
    data: { speaker: ChatMessage.getSpeaker({ actor, token }) }
  });
  const roll = rolls?.[0];
  if (!roll) return false;
  // Every use counts toward the next DC, success or not
  if (relentless && item.system?.uses?.max) await item.update({ "system.uses.spent": (item.system.uses.spent ?? 0) + 1 });

  const name = token?.name ?? actor.name;
  const saved = roll.isSuccess ?? roll.total >= dc;
  if (!saved) return game.i18n.format(`${I18N}.DropPrompts.Failed`, { name });
  const value = relentless && rulesVersion() === "modern" ? Math.max(1, 2 * barbarianLevel(actor)) : 1;
  await actor.update({ "system.attributes.hp.value": Math.min(value, hp.max ?? value) });
  return game.i18n.format(`${I18N}.DropPrompts.Saved`, { name, hp: Math.min(value, hp.max ?? value) });
}

function barbarianLevel(actor) {
  return actor.classes?.barbarian?.system?.levels ?? actor.system?.details?.level ?? 1;
}
