import { MODULE_ID, I18N } from "../constants.js";
import { ticked, escape, guard, onPageClick } from "../util.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { rulesVersion, getRolls, isDamage } from "./rolls.js";
import { withinFeet, describeTargets } from "./distance.js";
import { featureItem } from "./items.js";
import { sourceItem } from "./marks.js";
import { useQuietly, freeUse } from "./card-rolls.js";
import { promptActivity, recipients, pressPrompt, openPrompt, mayPress, runOnce } from "./turn-prompts.js";

// Prompts at 0 hit points (How and Why 7zj): when damage drops a creature to 0, a GM-written whisper offers its feature.

const BUTTON = "crowleys-qol-drop-prompt";

// 1.2.2's rows from the Ravenloft book, ticked once in older worlds by migrateSettings()
export const BOOK_DROP_PROMPTS = ["strengthOfTheGrave", "unholyResuscitation"];

export const DROP_PROMPTS = ["undeadFortitude", "deathBurst", "relentlessRage", ...BOOK_DROP_PROMPTS];

const ROWS = [
  { key: "undeadFortitude", identifier: "undead-fortitude", use: "fortitude", text: "UndeadFortitude", button: "Save" },
  { key: "deathBurst", identifier: "death-burst", use: "card", text: "DeathBurst", button: "Card" },
  { key: "relentlessRage", identifier: "relentless-rage", use: "relentless", text: "RelentlessRage", button: "Save" },
  // Power of Shadow (Shadow Sorcery): Charisma save, then Charisma modifier plus Sorcerer level
  { key: "strengthOfTheGrave", identifier: "power-of-shadow", use: "grave", text: "StrengthOfTheGrave", button: "Save" },
  // Necrotic Husk (Undead Patron): the activity spends the use, the Exhaustion and the hit points itself
  { key: "unholyResuscitation", identifier: "necrotic-husk", use: "husk", text: "UnholyResuscitation", button: "Card" }
];

export function initDropPrompts() {
  Hooks.on("dnd5e.calculateDamage", guard("drop prompts", noteDamage));
  Hooks.on("dnd5e.preApplyDamage", guard("drop prompts", noteHitPoints));
  Hooks.on("dnd5e.applyDamage", guard("drop prompts", onApplyDamage));
  Hooks.on("updateActor", guard("drop prompts", noteDrop));
  onPageClick(`.${BUTTON}`, guard("drop prompt click", pressPrompt("dropPrompt", `${I18N}.DropPrompts.Refused`)));
}

/* -------------------------------------------- */
/*  Spotting the drop                           */
/* -------------------------------------------- */

// applyDamage passes one options object to all three hooks, so notes ride along on it
function notes(options) {
  return (options[MODULE_ID] ??= {});
}

function noteDamage(actor, damages, options) {
  if (!options) return;
  notes(options).types = [...damages].filter(d => d.value > 0).map(d => d.type);
}

function noteHitPoints(actor, amount, updates, options) {
  const hp = actor.system?.attributes?.hp;
  if (!options || !hp) return;
  Object.assign(notes(options), { before: hp.value, temp: hp.temp ?? 0 });
}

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
    // Damage past 0 that reaches the hit point maximum kills outright
    overflow: amount - noted.before - noted.temp,
    messageId: (options.origin ?? options.originatingMessage)?.id ?? null
  };
  if (game.user.isGM) await postDropPrompts(actor, report);
  // No feature to prompt for: nothing to report, and no "no GM" warning
  else if (dropFeatures(actor, report).length) await askGM("dropReport", report);
}

/** Drops the active GM saw a player make, by actor uuid. Each one can be reported once. */
const drops = new Map();

/** dnd5e puts the hit points before the update into options.dnd5e.hp, which reach every client. */
function noteDrop(actor, changed, options, userId) {
  if (!game.users.activeGM?.isSelf || changed?.system?.attributes?.hp?.value === undefined) return;
  const hp = actor.system?.attributes?.hp;
  if (!hp) return;
  if (hp.value > 0) return void drops.delete(actor.uuid);
  const before = options?.dnd5e?.hp;
  const by = game.users.get?.(userId);
  if (!by || by.isGM || !(before?.value > 0)) return;
  if (drops.size > 100) drops.clear();
  const total = before.value + (before.temp ?? 0);
  drops.set(actor.uuid, { before: total, lost: Math.max(0, total - hp.value - (hp.temp ?? 0)) });
}

/** The update can land a moment after the report, so it is looked for twice. */
async function takeDrop(uuid) {
  if (!drops.has(uuid)) await new Promise(resolve => setTimeout(resolve, 250));
  const drop = drops.get(uuid) ?? null;
  drops.delete(uuid);
  return drop;
}

/** Radiant damage on the named card, unless the creature is immune to it. */
function radiantOn(message, actor) {
  if (actor.system?.traits?.di?.value?.has?.("radiant")) return false;
  return getRolls(message).some(roll => isDamage(roll) && roll.options?.type === "radiant" && roll.total > 0);
}

/** A player's browser applied it. Only a drop the GM saw counts, once, and the player's numbers can only make it harder. */
registerSocketHandler("dropReport", async (data, user) => {
  const actor = typeof data.actorUuid === "string" ? await fromUuid(data.actorUuid) : null;
  if (actor?.documentName !== "Actor" || !actor.testUserPermission(user, "OWNER")) return false;
  if ((actor.system?.attributes?.hp?.value ?? 1) > 0) return false;
  const drop = await takeDrop(actor.uuid);
  if (!drop) return false;
  const message = typeof data.messageId === "string" ? game.messages.get(data.messageId) : null;
  const reported = Number(data.amount);
  const amount = Math.max(drop.lost, Number.isFinite(reported) ? reported : 0);
  if (!(amount > 0)) return false;
  await postDropPrompts(actor, {
    amount,
    radiant: !!data.radiant || (!!message && radiantOn(message, actor)),
    critical: !!data.critical || (!!message && fromCritical({ origin: message })),
    overflow: Math.max(Number.isFinite(Number(data.overflow)) ? Number(data.overflow) : 0, amount - drop.before)
  });
});

/** Matched by the Rage item the effect came from. */
export function raging(actor) {
  return (actor.appliedEffects ?? []).some(effect => !effect.disabled && sourceItem(effect)?.system?.identifier === "rage");
}

/** The PHB activity's own DC, else 10 plus 5 for each earlier use. */
function relentlessDC(item) {
  const dc = promptActivity(item, "save")?.save?.dc?.value;
  return Number.isFinite(dc) ? dc : 10 + 5 * (item.system?.uses?.spent ?? 0);
}

/** True unless the item tracks uses and none are left. */
function hasUse(item) {
  const uses = item.system?.uses;
  return !uses?.max || (uses.value ?? uses.max - (uses.spent ?? 0)) > 0;
}

/** Each feature that applies to this drop, as { row, item, dc }. */
function dropFeatures(actor, { amount, radiant, critical, overflow }) {
  const found = [];
  for (const row of ROWS) {
    if (!ticked("dropPrompts", row.key)) continue;
    const item = featureItem(actor, row.identifier);
    if (!item) continue;
    if (row.use === "fortitude") {
      if (radiant || critical) continue;
      found.push({ row, item, dc: 5 + amount });
    } else if (row.use === "card") {
      if (promptActivity(item, "save")) found.push({ row, item, dc: null });
    } else if (row.use === "grave" || row.use === "husk") {
      // "Not die outright", and a use left
      const max = actor.system?.attributes?.hp?.max ?? Infinity;
      if (overflow >= max || !hasUse(item) || !promptActivity(item, "save")) continue;
      found.push({ row, item, dc: row.use === "grave" ? 5 + amount : null });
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

async function postDropPrompts(actor, report) {
  const token = actor.token ?? actor.getActiveTokens?.(false, true)?.[0] ?? null;
  for (const { row, item, dc } of dropFeatures(actor, report)) {
    const data = { key: row.key, use: row.use, actor: actor.uuid, token: token?.uuid ?? null, item: item.uuid, dc };
    data.text = game.i18n.format(`${I18N}.DropPrompts.Text.${row.text}`, { name: token?.name ?? actor.name, feature: item.name, dc });
    const label = game.i18n.localize(`${I18N}.DropPrompts.Button.${row.button}`);
    await ChatMessage.implementation.create({
      speaker: ChatMessage.getSpeaker({ actor, token }),
      whisper: recipients(actor, [token]),
      content: `<p>${escape(data.text)}</p><button type="button" class="${BUTTON}"><i class="fa-solid fa-skull"></i> ${escape(label)}</button>`,
      flags: { [MODULE_ID]: { dropPrompt: data } }
    });
  }
}

registerSocketHandler("dropPrompt", async ({ messageId }, user) => {
  const { note, data } = openPrompt(messageId, "dropPrompt") ?? {};
  if (!note || !ticked("dropPrompts", data.key)) return false;
  const actor = typeof data.actor === "string" ? await fromUuid(data.actor) : null;
  const item = typeof data.item === "string" ? await fromUuid(data.item) : null;
  if (!actor || !item || item.actor?.uuid !== actor.uuid || !mayPress(user, actor, note)) return false;

  return runOnce(note, async () => {
    const result = data.use === "card" || data.use === "husk" ? await postBurst(item, data, data.use === "husk") : await rollAndApply(actor, item, data);
    if (result === false) return false;
    const by = game.i18n.format(`${I18N}.TurnPrompts.Done`, { user: user.name });
    const lines = [data.text, result, by].filter(line => typeof line === "string");
    await note.update({
      content: lines.map((line, i) => (i === lines.length - 1 ? `<p><em>${escape(line)}</em></p>` : `<p>${escape(line)}</p>`)).join(""),
      [`flags.${MODULE_ID}.dropPrompt.done`]: true
    });
    return true;
  });
});

/** Death Burst: the save card with nothing spent, aimed at the creatures in its emanation. Unholy Resuscitation spends its own costs. */
async function postBurst(item, data, spends = false) {
  const activity = promptActivity(item, "save");
  if (!activity || (spends && !hasUse(item))) return false;
  const token = data.token ? await fromUuid(data.token) : null;
  const feet = Number(activity.target?.template?.size) || 5;
  const near = (token?.parent?.tokens ?? []).filter(other => other !== token && other.actor && withinFeet(token, other, feet));
  const usage = spends ? { ...freeUse(), consume: { resources: true } } : freeUse();
  const results = await useQuietly(activity, usage, { data: { system: { targets: describeTargets(near) } } });
  return results?.message ? null : false;
}

/** Undead Fortitude and Relentless Rage: the GM's browser rolls the Constitution save and sets the hit points. */
async function rollAndApply(actor, item, data) {
  const hp = actor.system?.attributes?.hp;
  if (!hp || hp.value > 0) return false;
  const relentless = data.use === "relentless";
  const grave = data.use === "grave";
  if (grave && !hasUse(item)) return false;
  const dc = relentless ? relentlessDC(item) : Number(data.dc);
  if (!Number.isFinite(dc)) return false;
  const token = data.token ? await fromUuid(data.token) : null;

  const rolls = await actor.rollSavingThrow({ ability: grave ? "cha" : "con", target: dc }, { configure: false }, {
    data: { speaker: ChatMessage.getSpeaker({ actor, token }) }
  });
  const roll = rolls?.[0];
  if (!roll) return false;
  // Every use raises the next DC, success or not
  if (relentless && item.system?.uses?.max) await item.update({ "system.uses.spent": (item.system.uses.spent ?? 0) + 1 });

  const name = token?.name ?? actor.name;
  const saved = roll.isSuccess ?? roll.total >= dc;
  if (!saved) return game.i18n.format(`${I18N}.DropPrompts.Failed`, { name });
  // The use is spent on a success only
  if (grave && item.system?.uses?.max) await item.update({ "system.uses.spent": (item.system.uses.spent ?? 0) + 1 });
  const value = grave ? Math.max(1, (actor.system?.abilities?.cha?.mod ?? 0) + (actor.classes?.sorcerer?.system?.levels ?? 0))
    : relentless && rulesVersion() === "modern" ? Math.max(1, 2 * barbarianLevel(actor)) : 1;
  const hpAfter = Math.min(value, hp.max ?? value);
  await actor.update({ "system.attributes.hp.value": hpAfter });
  return game.i18n.format(`${I18N}.DropPrompts.Saved`, { name, hp: hpAfter });
}

function barbarianLevel(actor) {
  return actor.classes?.barbarian?.system?.levels ?? actor.system?.details?.level ?? 1;
}
