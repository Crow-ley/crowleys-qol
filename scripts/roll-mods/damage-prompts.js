import { MODULE_ID, I18N } from "../constants.js";
import { ticked, escape, guard, onPageClick, setting } from "../util.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { rulesVersion, getRolls, isDamage } from "./rolls.js";
import { withinFeet, describeTargets, speakerToken, actorToken } from "./distance.js";
import { featureItem, changeSpent } from "./items.js";
import { sourceItem } from "./marks.js";
import { useQuietly, freeUse } from "./card-rolls.js";
import { attackFor, concentratingOn } from "./damage-bonus.js";
import { isHostile } from "./reactions.js";
import { isMelee } from "./modifiers/parry.js";
import { promptActivity, recipients, pressPrompt, openPrompt, mayPress, runOnce } from "./turn-prompts.js";

// Prompts at 0 hit points (How and Why 7zj, 7zzv): when damage drops a creature to 0, a GM-written whisper offers its feature.

const BUTTON = "crowleys-qol-drop-prompt";

// 1.2.2's rows from the Ravenloft book, ticked once in older worlds by migrateSettings()
export const BOOK_DROP_PROMPTS = ["strengthOfTheGrave", "unholyResuscitation"];

// 1.3.2's rows, ticked once in older worlds by migrateSettings(). Bloodthirst watches Bloodied, not 0 hit points
export const FEATURE_DROP_PROMPTS = ["relentlessEndurance", "giftOfTheProtectors", "darkOnesBlessing", "knockOut", "moveMark", "bloodthirst"];

export const DROP_PROMPTS = ["undeadFortitude", "deathBurst", "relentlessRage", ...BOOK_DROP_PROMPTS, ...FEATURE_DROP_PROMPTS];

const HP = "system.attributes.hp.value";
const KNOCKED_OUT = "knockOut";
// A Short Rest, as game seconds
const SHORT_REST = 3600;

const ROWS = [
  { key: "undeadFortitude", identifier: "undead-fortitude", use: "fortitude", text: "UndeadFortitude", button: "Save" },
  { key: "deathBurst", identifier: "death-burst", use: "card", text: "DeathBurst", button: "Card" },
  { key: "relentlessRage", identifier: "relentless-rage", use: "relentless", text: "RelentlessRage", button: "Save" },
  // Power of Shadow (Shadow Sorcery): Charisma save, then Charisma modifier plus Sorcerer level
  { key: "strengthOfTheGrave", identifier: "power-of-shadow", use: "grave", text: "StrengthOfTheGrave", button: "Save" },
  // Necrotic Husk (Undead Patron): the activity spends the use, the Exhaustion and the hit points itself
  { key: "unholyResuscitation", identifier: "necrotic-husk", use: "husk", text: "UnholyResuscitation", button: "Card" },
  // Orc: 1 hit point instead, a use until a Long Rest
  { key: "relentlessEndurance", identifier: "relentless-endurance", use: "endure", text: "RelentlessEndurance", button: "Endure" }
];

// Rows whose holder isn't the creature that dropped (or the creature that became Bloodied)
const OTHER_ROWS = [
  { key: "giftOfTheProtectors", identifier: "gift-of-the-protectors", use: "gift", text: "GiftOfTheProtectors", button: "Protect" },
  { key: "darkOnesBlessing", identifier: "dark-ones-blessing", use: "blessing", text: "DarkOnesBlessing", button: "Gain" },
  { key: "knockOut", use: "knockout", text: "KnockOut", button: "KnockOut" },
  { key: "moveMark", use: "mark", text: "MoveMark", button: "Move" },
  { key: "bloodthirst", identifier: "bloodthirst", use: "bloodthirst", text: "Bloodthirst", button: "Spend" }
];

const rowFor = key => OTHER_ROWS.find(row => row.key === key);

export function initDropPrompts() {
  Hooks.on("dnd5e.calculateDamage", guard("drop prompts", noteDamageTypes));
  Hooks.on("dnd5e.preApplyDamage", guard("drop prompts", noteHitPoints));
  Hooks.on("dnd5e.preApplyDamage", guard("Death Ward", holdWithWard));
  Hooks.on("dnd5e.applyDamage", guard("drop prompts", onApplyDamage));
  Hooks.on("updateActor", guard("drop prompts", noteDrop));
  Hooks.on("updateActor", guard("Bloodthirst", onBloodied));
  Hooks.on("updateActor", guard("knocked out", endKnockOut));
  onPageClick(`.${BUTTON}`, guard("drop prompt click", pressPrompt("dropPrompt", `${I18N}.DropPrompts.Refused`)));
}

/* -------------------------------------------- */
/*  Spotting the drop                           */
/* -------------------------------------------- */

// applyDamage passes one options object to its hooks, and RSR shares it across targets, so notes sit under the actor's uuid
function notes(options, actor) {
  const root = (options[MODULE_ID] ??= {});
  return ((root.drops ??= {})[actor.uuid] ??= {});
}

function noteDamageTypes(actor, damages, options) {
  if (!options) return;
  notes(options, actor).types = [...damages].filter(d => d.value > 0).map(d => d.type);
}

function noteHitPoints(actor, amount, updates, options) {
  const hp = actor.system?.attributes?.hp;
  if (!options || !hp) return;
  Object.assign(notes(options, actor), { before: hp.value, temp: hp.temp ?? 0 });
}

function fromCritical(options) {
  const message = options.origin ?? options.originatingMessage;
  return !!message && getRolls(message).some(roll => isDamage(roll) && (roll.isCritical ?? roll.options?.isCritical));
}

/** Runs on the browser that applied the damage, which owns the actor. */
async function onApplyDamage(actor, amount, options) {
  const noted = options?.[MODULE_ID]?.drops?.[actor.uuid];
  const hp = actor.system?.attributes?.hp;
  if (noted?.ward) await endWard(actor, noted.ward);
  if (!noted || !(noted.before > 0) || !(amount > 0) || !hp || hp.value > 0) return;
  // An Arcane Ward took part of it (arcane-ward.js keeps each actor's share apart)
  amount -= options[MODULE_ID].wards?.[actor.uuid]?.absorbed ?? 0;
  const report = {
    actorUuid: actor.uuid, amount,
    radiant: noted.types?.includes("radiant") ?? false,
    critical: fromCritical(options),
    // Damage past 0 that reaches the hit point maximum kills outright
    overflow: amount - noted.before - noted.temp,
    messageId: (options.origin ?? options.originatingMessage)?.id ?? null
  };
  if (game.user.isGM) {
    await postDropPrompts(actor, report);
    await postOtherPrompts(actor, report);
  } else if (dropFeatures(actor, report).length) {
    // No feature to prompt for: nothing to report, and no "no GM" warning
    await askGM("dropReport", report);
  }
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
  const lost = Math.max(0, total - hp.value - (hp.temp ?? 0));
  drops.set(actor.uuid, { before: total, lost });
  // The features of other creatures need nothing the player's browser knows
  return postOtherPrompts(actor, { messageId: null });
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
  return hasUsesLeft({ uses: item.system?.uses });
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
    } else if (row.use === "endure") {
      // "Not killed outright", and the use left
      if (overflow >= (actor.system?.attributes?.hp?.max ?? Infinity) || !hasUsesLeft(triggerUse(item))) continue;
      found.push({ row, item, dc: null });
    }
  }
  return found;
}

/* -------------------------------------------- */
/*  The prompt                                  */
/* -------------------------------------------- */

async function postDropPrompts(actor, report) {
  const token = actorToken(actor);
  for (const { row, item, dc } of dropFeatures(actor, report)) {
    await postFeaturePrompt({ row, item, dc, holder: actor, holderToken: token, victim: actor, victimToken: token });
  }
}

/** One whisper to the GM and the holder's players. `holder` owns the feature, `victim` is the creature it is about. */
async function postFeaturePrompt({ row, holder, holderToken, victim, victimToken, item = null, dc = null }) {
  const data = {
    key: row.key, use: row.use, actor: holder.uuid, victim: victim.uuid, token: victimToken?.uuid ?? null,
    holderToken: holderToken?.uuid ?? null, item: item?.uuid ?? null, dc
  };
  data.text = game.i18n.format(`${I18N}.DropPrompts.Text.${row.text}`, {
    name: victimToken?.name ?? victim.name, holder: holderToken?.name ?? holder.name, feature: item?.name ?? "", dc
  });
  const label = game.i18n.localize(`${I18N}.DropPrompts.Button.${row.button}`);
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor: holder, token: holderToken }),
    whisper: recipients(holder, [holderToken]),
    content: `<p>${escape(data.text)}</p><button type="button" class="${BUTTON}"><i class="fa-solid fa-skull"></i> ${escape(label)}</button>`,
    flags: { [MODULE_ID]: { dropPrompt: data } }
  });
}

/* -------------------------------------------- */
/*  Features of other creatures (1.3.2)         */
/* -------------------------------------------- */

/** Who made the attack on this damage card: its token and actor, or null. */
function attackerOf(messageId) {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!message) return null;
  const token = speakerToken(message);
  const actor = token?.actor ?? (message.speaker?.actor ? game.actors.get(message.speaker.actor) : null) ?? null;
  return actor ? { actor, token, message } : null;
}

/** Gift of the Protectors, Dark One's Blessing, the knock-out and the mark move for a creature that dropped to 0. */
async function postOtherPrompts(victim, { messageId, overflow = 0 }) {
  const victimToken = actorToken(victim);
  // "Not killed outright"; a drop a player applied has no overflow to read
  const outright = overflow >= (victim.system?.attributes?.hp?.max ?? Infinity);
  const scene = victimToken?.parent;
  if (!scene) return;
  const attacker = attackerOf(messageId);
  const seen = new Set();
  for (const token of scene.tokens) {
    const holder = token.actor;
    if (!holder || seen.has(holder.uuid)) continue;
    seen.add(holder.uuid);
    const base = { holder, holderToken: token, victim, victimToken };
    const gift = ticked("dropPrompts", "giftOfTheProtectors") && !outright ? featureItem(holder, "gift-of-the-protectors") : null;
    // The page's names aren't recorded, so any creature on the warlock's side is offered
    if (gift && !isHostile(token, victimToken) && hasUsesLeft(triggerUse(gift))) {
      await postFeaturePrompt({ ...base, row: rowFor("giftOfTheProtectors"), item: gift });
    }
    const blessing = ticked("dropPrompts", "darkOnesBlessing") && holder !== victim ? featureItem(holder, "dark-ones-blessing") : null;
    if (blessing && holder.system?.attributes?.hp?.value > 0 && isHostile(victimToken, token)
      && (attacker?.actor?.uuid === holder.uuid || withinFeet(token, victimToken, 10))) {
      await postFeaturePrompt({ ...base, row: rowFor("darkOnesBlessing"), item: blessing });
    }
  }
  if (attacker && ticked("dropPrompts", "knockOut") && canKnockOut(victim, attacker)) {
    await postFeaturePrompt({ holder: attacker.actor, holderToken: attacker.token, victim, victimToken, row: rowFor("knockOut") });
  }
  if (ticked("dropPrompts", "moveMark")) {
    for (const { caster, spell } of markMoves(victim)) {
      await postFeaturePrompt({ holder: caster, holderToken: actorToken(caster), victim, victimToken, row: rowFor("moveMark"), item: spell });
    }
  }
}

/** 2024 only: another creature's melee attack dropped it. */
function canKnockOut(victim, { actor, message }) {
  if (rulesVersion() !== "modern" || actor === victim) return false;
  const attack = attackFor(message)?.message;
  return !!attack && isMelee(attack);
}

const MOVE_ACTIVITY = { "hunters-mark": "NQtVK0T5uwfMPGQL", hex: "E3f3Y8ULb3t5mBQu" };

/** The spell's own Move Mark or Curse New Creature activity: the PHB id, else a utility activity named for it. */
function markActivity(item) {
  const activities = [...(item.system?.activities ?? [])];
  return activities.find(activity => activity.id === MOVE_ACTIVITY[item.system?.identifier])
    ?? activities.find(activity => activity.type === "utility" && /move|new creature/i.test(activity.name ?? "")) ?? null;
}

/** Hunter's Mark and Hex on the dropped creature, from casters still concentrating on them. */
function markMoves(victim) {
  const found = [];
  for (const effect of victim.effects ?? []) {
    const status = ["marked", "cursed"].find(each => effect.statuses?.has?.(each));
    if (!status) continue;
    const concentration = fromUuidSync(effect.getFlag?.("dnd5e", "dependentOn") ?? "", { strict: false });
    const caster = concentration?.parent;
    const spell = caster?.documentName === "Actor" ? concentratingOn(caster, status === "marked" ? "hunters-mark" : "hex") : null;
    if (spell && markActivity(spell) && !found.some(each => each.spell === spell)) found.push({ caster, spell });
  }
  return found;
}

/* -------------------------------------------- */
/*  Death Ward and Bloodthirst                  */
/* -------------------------------------------- */

/** The Protection from Death effect of an active Death Ward, or null. */
function deathWardOn(actor) {
  return (actor.appliedEffects ?? []).find(effect => !effect.disabled && !effect.duration?.expired
    && sourceItem(effect)?.system?.identifier === "death-ward") ?? null;
}

/** dnd5e.preApplyDamage: the hit points that would be 0 become 1. endWard() ends the spell once the update lands. */
function holdWithWard(actor, amount, updates, options) {
  const hp = actor.system?.attributes?.hp;
  if (!options || !hp || !(hp.value > 0) || !(updates?.[HP] <= 0) || !setting("deathWardEnabled")) return;
  const effect = deathWardOn(actor);
  if (!effect) return;
  updates[HP] = 1;
  notes(options, actor).ward = effect.uuid;
}

async function endWard(actor, uuid) {
  await (actor.appliedEffects ?? []).find(effect => effect.uuid === uuid)?.delete();
  const token = actorToken(actor);
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor, token }),
    whisper: recipients(actor, [token]),
    content: `<p>${escape(game.i18n.format(`${I18N}.DropPrompts.WardHolds`, { name: token?.name ?? actor.name }))}</p>`
  });
}

/** At or below dnd5e's Bloodied threshold with this many hit points. */
function bloodiedAt(hp, value) {
  return !!hp.effectiveMax && (value / hp.effectiveMax) * 100 <= (hp.bloodied ?? 50);
}

/** The active GM's browser: a creature newly Bloodied and still up prompts each Bloodthirst rogue within 30 ft. */
async function onBloodied(actor, changed, options) {
  if (!game.users.activeGM?.isSelf || !ticked("dropPrompts", "bloodthirst")) return;
  const hp = actor.system?.attributes?.hp;
  const before = options?.dnd5e?.hp;
  if (!hp || changed?.system?.attributes?.hp?.value === undefined || !(before?.value > hp.value) || !(hp.value > 0)) return;
  if (bloodiedAt(hp, before.value) || !bloodiedAt(hp, hp.value)) return;
  const victimToken = actorToken(actor);
  const seen = new Set();
  for (const token of victimToken?.parent?.tokens ?? []) {
    const holder = token.actor;
    const item = holder && !seen.has(holder.uuid) ? featureItem(holder, "bloodthirst") : null;
    if (!item) continue;
    seen.add(holder.uuid);
    if (!isHostile(token, victimToken) || holder.statuses?.has("incapacitated") || !(holder.system?.attributes?.hp?.value > 0)
      || !withinFeet(token, victimToken, 30) || !hasUsesLeft(triggerUse(item))) continue;
    await postFeaturePrompt({ row: rowFor("bloodthirst"), holder, holderToken: token, victim: actor, victimToken, item });
  }
}

/** The active GM's browser: a knocked-out creature that regains hit points wakes. */
function endKnockOut(actor, changed, options) {
  if (!game.users.activeGM?.isSelf) return;
  const now = changed?.system?.attributes?.hp?.value;
  // The knock-out's own update raises the hit points from 0
  if (options?.[MODULE_ID]?.[KNOCKED_OUT] || !(now > (options?.dnd5e?.hp?.value ?? Infinity))) return;
  const ids = actor.effects.filter(effect => effect.getFlag?.(MODULE_ID, KNOCKED_OUT)).map(effect => effect.id);
  if (ids.length) return actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}

registerSocketHandler("dropPrompt", async ({ messageId }, user) => {
  const { note, data } = openPrompt(messageId, "dropPrompt") ?? {};
  if (!note || !ticked("dropPrompts", data.key)) return false;
  // `actor` holds the feature. Older prompts have no `victim`: it was the same creature
  const holder = typeof data.actor === "string" ? await fromUuid(data.actor) : null;
  const victim = data.victim && data.victim !== data.actor ? await fromUuid(data.victim) : holder;
  const item = typeof data.item === "string" ? await fromUuid(data.item) : null;
  if (!holder || !victim || (data.use !== "knockout" && (!item || item.actor?.uuid !== holder.uuid)) || !mayPress(user, holder, note)) return false;
  const names = {
    name: (data.token ? (await fromUuid(data.token))?.name : null) ?? victim.name,
    holderName: (data.holderToken ? (await fromUuid(data.holderToken))?.name : null) ?? holder.name
  };

  return runOnce(note, async () => {
    const result = await run(data, { holder, victim, item, ...names });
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

/** Does what the pressed prompt offers. A line of text, null for nothing to add, or false when it can't be done. */
function run(data, ctx) {
  switch (data.use) {
    case "card": case "husk": return postBurst(ctx.item, data, data.use === "husk");
    case "fortitude": case "relentless": case "grave": return rollAndApply(ctx.holder, ctx.item, data);
    case "endure": case "gift": return stayUp(ctx);
    case "blessing": return gainTemporary(ctx);
    case "knockout": return knockOut(ctx);
    case "mark": return moveMark(ctx);
    case "bloodthirst": return spendBloodthirst(ctx);
  }
  return false;
}

/* -------------------------------------------- */
/*  Uses                                        */
/* -------------------------------------------- */

/** Where a feature's trigger use is kept: the activity that spends its own uses (the PHB Gift of the Protectors), else the item. */
function triggerUse(item) {
  const activity = [...(item.system?.activities ?? [])]
    .find(each => each.uses?.max && each.consumption?.targets?.some(target => target.type === "activityUses"));
  return activity ? { holder: activity, uses: activity.uses } : { holder: item, uses: item.system?.uses };
}

function hasUsesLeft({ uses }) {
  return !uses?.max || (uses.value ?? uses.max - (uses.spent ?? 0)) > 0;
}

async function spendUse({ holder, uses }) {
  if (!uses?.max) return;
  if (holder.documentName === "Item") await changeSpent(holder, 1);
  else await holder.update({ "uses.spent": (uses.spent ?? 0) + 1 });
}

/* -------------------------------------------- */
/*  What the new rows do                        */
/* -------------------------------------------- */

/** Relentless Endurance and Gift of the Protectors: 1 hit point instead of 0, then the use. */
async function stayUp({ victim, item, name }) {
  const hp = victim.system?.attributes?.hp;
  const slot = triggerUse(item);
  if (!hp || hp.value > 0 || !hasUsesLeft(slot)) return false;
  await victim.update({ [HP]: 1 });
  await spendUse(slot);
  return game.i18n.format(`${I18N}.DropPrompts.Stays`, { name, hp: 1 });
}

/** Dark One's Blessing: Charisma modifier plus Warlock level, at least 1. dnd5e keeps the larger of the old and new temporary hit points. */
async function gainTemporary({ holder, holderName, item }) {
  const amount = Math.max(1, (holder.system?.abilities?.cha?.mod ?? 0) + (holder.classes?.warlock?.system?.levels ?? 0));
  await holder.applyTempHP(amount);
  return game.i18n.format(`${I18N}.DropPrompts.Temporary`, { holder: holderName, amount, feature: item.name });
}

/**
 * 2024 knock-out: the creature is left at 1 hit point and Unconscious for a Short Rest. endKnockOut() wakes it when it regains hit points.
 * The effect keeps dnd5e's fixed id so the token HUD can turn it off. It is made while the creature is still at 0, because
 * dnd5e deletes its own "autoDowned" Unconscious as soon as the hit points rise, and ours must not carry that flag.
 */
async function knockOut({ victim, name }) {
  const hp = victim.system?.attributes?.hp;
  if (!hp || hp.value > 0) return false;
  const effect = await ActiveEffect.implementation.fromStatusEffect("unconscious");
  const knocked = { duration: { value: SHORT_REST, units: "seconds" }, flags: { [MODULE_ID]: { [KNOCKED_OUT]: true } } };
  const existing = victim.effects.find(each => each.id === effect.id);
  if (existing) {
    await existing.update({ ...knocked, "flags.dnd5e.-=autoDowned": null });
  } else {
    effect.updateSource(knocked);
    await ActiveEffect.implementation.create(effect, { parent: victim, keepId: true });
  }
  await victim.update({ [HP]: 1 }, { [MODULE_ID]: { [KNOCKED_OUT]: true } });
  return game.i18n.format(`${I18N}.DropPrompts.KnockedOut`, { name });
}

/** Hunter's Mark and Hex: the spell's own activity card, nothing spent. The caster still has to be concentrating on it. */
async function moveMark({ holder, item }) {
  const activity = markActivity(item);
  if (!activity || !concentratingOn(holder, item.system?.identifier)) return false;
  const results = await useQuietly(activity, freeUse());
  return results?.message ? null : false;
}

/** Bloodthirst: the Reaction's use. The teleport and the attack stay with the player. */
async function spendBloodthirst({ item, name, holderName }) {
  const slot = triggerUse(item);
  if (!hasUsesLeft(slot)) return false;
  await spendUse(slot);
  return game.i18n.format(`${I18N}.DropPrompts.Reacts`, { holder: holderName, name, feature: item.name });
}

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
    : relentless && rulesVersion() === "modern" ? Math.max(1, 2 * barbarianOrCharacterLevel(actor)) : 1;
  const hpAfter = Math.min(value, hp.max ?? value);
  await actor.update({ "system.attributes.hp.value": hpAfter });
  return game.i18n.format(`${I18N}.DropPrompts.Saved`, { name, hp: hpAfter });
}

function barbarianOrCharacterLevel(actor) {
  return actor.classes?.barbarian?.system?.levels ?? actor.system?.details?.level ?? 1;
}
