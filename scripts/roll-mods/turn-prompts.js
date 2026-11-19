import { MODULE_ID, I18N } from "../constants.js";
import { setting, ticked, escape, guard, onPageClick } from "../util.js";
import { askGM, registerSocketHandler, tokenFrom } from "../socket.js";
import { rulesVersion, isDamageMessage } from "./rolls.js";
import { tokenDocument, tokenCenter, withinFeet, toFeet } from "./distance.js";
import { featureItem, concentrationItem } from "./items.js";
import { sourceItem } from "./marks.js";
import { rollFromCard, useQuietly } from "./card-rolls.js";
import { turnMembers } from "./initiative-groups.js";

// Turn prompts (How and Why 7zf): when a turn starts or ends, the active GM whispers a button that runs one activity
// for the creatures of that turn (one, or a whole initiative group since 0.11.0).

const BUTTON = "crowleys-qol-turn-prompt";
const HEAT_REHEAT = "YPEmwJHX7g68307N";

/** Setting choices, in menu order. */
export const TURN_PROMPTS = [
  "spiritGuardians", "moonbeam", "cloudkill", "wallOfFire", "hungerOfHadar", "searingSmite", "heatMetal", "regeneration", "heroicWarrior"
];

// 2014 area spells hit at the start of a turn, 2024 ones at the end
const IN_AREA = { modern: "turnEnd", legacy: "turnStart" };
const START = { modern: "turnStart", legacy: "turnStart" };
const END = { modern: "turnEnd", legacy: "turnEnd" };

/**
 * find: where the creature and the caster come from. use: which activity runs, and how.
 * "save" posts the save card; the others roll damage or healing for the creature.
 */
const ROWS = [
  { key: "spiritGuardians", identifier: "spirit-guardians", find: "emanation", feet: 15, when: IN_AREA, use: "save", text: "InArea" },
  { key: "moonbeam", identifier: "moonbeam", find: "region", when: IN_AREA, use: "save", text: "InArea" },
  { key: "cloudkill", identifier: "cloudkill", find: "region", when: IN_AREA, use: "save", text: "InArea" },
  { key: "wallOfFire", identifier: "wall-of-fire", find: "region", feet: 10, when: END, use: "damage", text: "WallOfFire" },
  { key: "hungerOfHadar", identifier: "hunger-of-hadar", find: "region", when: START, use: "damage", text: "InArea" },
  { key: "hungerOfHadar", identifier: "hunger-of-hadar", find: "region", when: END, use: "save", text: "InArea" },
  { key: "searingSmite", identifier: "searing-smite", find: "effect", when: START, use: "save", text: "Seared" },
  { key: "heatMetal", identifier: "heat-metal", find: "caster", when: START, use: "reheat", text: "Reheat" },
  { key: "regeneration", identifier: "regeneration", find: "self", when: START, use: "heal", text: "Regeneration" }
];

/** Called from main.js during "init". */
export function initTurnPrompts() {
  Hooks.on("combatTurnChange", guard("turn prompts", onTurnChange));
  onPageClick(`.${BUTTON}`, guard("turn prompt click", onPromptClick));
}

/* -------------------------------------------- */
/*  Finding what to prompt                      */
/* -------------------------------------------- */

/** Only forward moves count, so going back a turn posts nothing twice. */
function movedForward(previous, current) {
  if (!previous || !current) return false;
  return current.round > previous.round || (current.round === previous.round && current.turn > previous.turn);
}

async function onTurnChange(combat, previous, current) {
  if (!game.users.activeGM?.isSelf || !combat?.started || !movedForward(previous, current)) return;
  const ended = previous.round >= 1 ? combat.combatants.get(previous.combatantId) : null;
  // A whole initiative group starts and ends its turn together (0.11.0)
  if (ended) await promptsFor(combat, turnMembers(combat, ended), "turnEnd", previous);
  if (combat.combatant) await promptsFor(combat, turnMembers(combat, combat.combatant), "turnStart", current);
}

/** One prompt per spell and caster, listing every creature of the turn it reaches. */
async function promptsFor(combat, combatants, timing, at) {
  const live = combatants.filter(each => each.token && each.actor && !each.isDefeated && !each.actor.statuses?.has("dead"));
  for (const row of ROWS) {
    if (!ticked("turnPrompts", row.key) || row.when[rulesVersion()] !== timing) continue;
    const merged = new Map();
    for (const each of live) {
      for (const found of findSources(row, each.token, each.actor)) {
        const key = `${found.item.uuid}|${found.scaling ?? 0}`;
        const entry = merged.get(key);
        if (!entry) merged.set(key, { ...found, targets: found.target ? [found.target] : [] });
        else if (found.target && !entry.targets.includes(found.target)) entry.targets.push(found.target);
      }
    }
    for (const found of merged.values()) await postPrompt(row, found, { combat, at, timing });
  }
  if (timing === "turnStart") for (const each of live) await heroicWarrior(each.actor);
}

/** Each caster whose spell or feature reaches this creature now, as { caster, item, scaling, target }. */
export function findSources(row, token, actor) {
  switch (row.find) {
    case "emanation": return inEmanation(row, token);
    case "region": return inRegion(row, token);
    case "effect": return fromEffect(row, token, actor);
    case "caster": {
      const held = concentratingOn(actor, row.identifier);
      return held ? [{ caster: actor, ...held, target: lastTargetOf(held.item) }] : [];
    }
    case "self": {
      const item = featureItem(actor, row.identifier);
      return item && (actor.system?.attributes?.hp?.value ?? 0) >= 1 ? [{ caster: actor, item, scaling: 0, target: token }] : [];
    }
  }
  return [];
}

/** The caster's concentration on a spell with this identifier, as { item, scaling }. */
function concentratingOn(actor, identifier) {
  for (const effect of actor?.concentration?.effects ?? []) {
    const item = concentrationItem(actor, effect);
    if (identifierOf(item) !== identifier) continue;
    return { item, scaling: scalingOf(effect, item) };
  }
  return null;
}

function identifierOf(item) {
  return item?.system?.identifier ?? item?.identifier ?? null;
}

/** Levels above the spell's own that it was cast with. dnd5e saves them on the effects it places. */
function scalingOf(effect, item, spellLevel = null) {
  const saved = effect?.getFlag?.("dnd5e", "scaling");
  if (Number.isFinite(saved) && saved > 0) return saved;
  const level = spellLevel ?? effect?.getFlag?.("dnd5e", "spellLevel");
  const base = item?.system?.level ?? 0;
  return Number.isFinite(level) && level > base ? level - base : 0;
}

/** Spirit Guardians: within 15 ft of a concentrating caster, not on the caster's side. */
function inEmanation(row, token) {
  const found = [];
  const seen = new Set();
  for (const other of token.parent?.tokens ?? []) {
    const caster = other.actor;
    if (!caster || caster === token.actor || seen.has(caster)) continue;
    const held = concentratingOn(caster, row.identifier);
    if (!held) continue;
    seen.add(caster);
    if (other.disposition === token.disposition || !withinFeet(other, token, row.feet)) continue;
    found.push({ caster, ...held, target: token });
  }
  return found;
}

/** Moonbeam and the like: a region dnd5e placed for the spell, while its caster still concentrates on it. */
function inRegion(row, token) {
  const found = [];
  const seen = new Set();
  for (const region of token.parent?.regions ?? []) {
    const itemUuid = region.flags?.dnd5e?.item;
    if (!itemUuid || seen.has(itemUuid)) continue;
    const item = fromUuidSync(itemUuid, { strict: false });
    if (identifierOf(item) !== row.identifier) continue;
    const held = concentratingOn(item.actor, row.identifier);
    if (held?.item !== item) continue;
    if (!region.tokens?.has(token) && !(row.feet && nearRegion(token, region, row.feet))) continue;
    seen.add(itemUuid);
    const scaling = held.scaling || scalingOf(null, item, region.flags.dnd5e.spellLevel);
    found.push({ caster: item.actor, item, scaling, target: token });
  }
  return found;
}

/** Searing Smite: an effect from the spell on this creature. */
function fromEffect(row, token, actor) {
  const found = [];
  const seen = new Set();
  for (const effect of actor.effects ?? []) {
    if (effect.disabled || effect.isSuppressed) continue;
    const item = sourceItem(effect);
    if (identifierOf(item) !== row.identifier || !item.actor || seen.has(item)) continue;
    seen.add(item);
    found.push({ caster: item.actor, item, scaling: scalingOf(effect, item), target: token });
  }
  return found;
}

/** Wall of Fire's 10 ft: from each square the token covers to the nearest edge of the region. */
function nearRegion(token, region, feet) {
  const grid = token.parent?.grid;
  if (!grid) return false;
  const points = grid.isGridless
    ? [tokenCenter(token)]
    : token.getOccupiedGridSpaceOffsets(token._source ?? {}).map(offset => grid.getCenterPoint(offset));
  // Square centres sit half a square in, token centres half a token
  const inset = grid.isGridless ? ((token._source ?? token).width * grid.size) / 2 : -grid.size / 2;
  for (const point of points) {
    for (const polygon of region.polygons ?? []) {
      if (polygon.contains?.(point.x, point.y)) return true;
      const pixels = Math.max(0, edgeDistance(polygon.points ?? [], point) - inset);
      const units = toFeet((pixels / grid.size) * grid.distance, grid.units);
      if (units !== null && units <= feet + 0.5) return true;
    }
  }
  return false;
}

/** Shortest distance from a point to a closed polygon's edges, in pixels. */
export function edgeDistance(points, { x, y }) {
  let best = Infinity;
  for (let i = 0; i + 1 < points.length; i += 2) {
    const ax = points[i];
    const ay = points[i + 1];
    const bx = points[(i + 2) % points.length];
    const by = points[(i + 3) % points.length];
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

/** Heat Metal's object holder: the first saved target of the spell's newest damage roll. */
function lastTargetOf(item) {
  const recent = game.messages?.contents?.slice(-100) ?? [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const message = recent[i];
    if (!isDamageMessage(message) || message.getAssociatedItem?.()?.uuid !== item.uuid) continue;
    const token = tokenDocument(message.system?.targets?.[0]?.token);
    if (token) return token;
  }
  return null;
}

/** The activity a row runs. Picked by type, since PHB 2.2.0 and 3.0.0 name and number them differently. */
export function promptActivity(item, use) {
  const activities = [...(item?.system?.activities ?? [])];
  const ofType = type => activities.find(activity => activity.type === type);
  switch (use) {
    case "save": return ofType("save") ?? null;
    // 2.2.0 Wall of Fire has no damage activity, so its save rolls the damage
    case "damage": return ofType("damage") ?? ofType("save") ?? null;
    case "reheat": return activities.find(activity => activity.id === HEAT_REHEAT)
      ?? activities.find(activity => activity.type === "damage" && activity.activation?.type === "bonus") ?? null;
    case "heal": return ofType("heal") ?? null;
  }
  return null;
}

/* -------------------------------------------- */
/*  The prompt                                  */
/* -------------------------------------------- */

/** GMs, plus the caster's players unless one of the creatures' tokens is hidden from them. */
function recipients(caster, targets) {
  const hidden = targets.some(target => target?.hidden);
  const users = game.users.filter(user => user.isGM || (!hidden && caster.testUserPermission(user, "OWNER")));
  return users.map(user => user.id);
}

/** A prompt's creatures. 0.10.0 prompts saved one as `target`. */
function targetUuids(data) {
  return data.targets ?? (data.target ? [data.target] : []);
}

/** Has this prompt already gone out for this turn? */
function alreadyPosted(data) {
  const recent = game.messages?.contents?.slice(-100) ?? [];
  const targets = targetUuids(data).join(",");
  return recent.some(message => {
    const old = message.flags?.[MODULE_ID]?.turnPrompt;
    return old && message.author?.isGM && old.combat === data.combat && old.round === data.round && old.turn === data.turn
      && old.timing === data.timing && old.activity === data.activity && targetUuids(old).join(",") === targets;
  });
}

function listOf(names) {
  return game.i18n.getListFormatter?.().format(names) ?? names.join(", ");
}

async function postPrompt(row, { caster, item, scaling, targets }, { combat, at, timing }) {
  const activity = promptActivity(item, row.use);
  if (!activity) return;
  const uuids = targets.map(target => target.uuid);
  const data = {
    key: row.key, use: row.use, activity: activity.uuid, scaling: scaling || 0, target: uuids[0] ?? null, targets: uuids,
    combat: combat.id, round: at.round, turn: at.turn, timing
  };
  if (alreadyPosted(data)) return;

  const baseKey = row.text === "InArea" ? `InArea${timing === "turnStart" ? "Start" : "End"}` : row.text;
  const plural = targets.length > 1 && game.i18n.has(`${I18N}.TurnPrompts.Text.${baseKey}Group`);
  const names = targets.length ? listOf(targets.map(target => target.name)) : game.i18n.localize(`${I18N}.TurnPrompts.NoTarget`);
  data.text = game.i18n.format(`${I18N}.TurnPrompts.Text.${baseKey}${plural ? "Group" : ""}`, {
    target: names, targets: names, caster: caster.name, spell: item.name
  });
  const label = game.i18n.localize(`${I18N}.TurnPrompts.Button.${row.use.capitalize()}`);
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    whisper: recipients(caster, targets),
    content: `<p>${escape(data.text)}</p><button type="button" class="${BUTTON}"><i class="fa-solid fa-hourglass-half"></i> ${escape(label)}</button>`,
    flags: { [MODULE_ID]: { turnPrompt: data } }
  });
}

/** Heroic Warrior: a Champion starting a turn in combat without Heroic Inspiration gets it. */
async function heroicWarrior(actor) {
  if (!ticked("turnPrompts", "heroicWarrior") || rulesVersion() !== "modern") return;
  if (!featureItem(actor, "heroic-warrior") || actor.system?.attributes?.inspiration) return;
  await actor.update({ "system.attributes.inspiration": true });
  const text = game.i18n.format(`${I18N}.TurnPrompts.Text.HeroicWarrior`, { caster: actor.name });
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: recipients(actor, []),
    content: `<p>${escape(text)}</p>`
  });
}

/** Any user the prompt was whispered to can press it. The GM's browser does the work. */
async function onPromptClick(button) {
  const messageId = button.closest("[data-message-id]")?.dataset.messageId;
  if (!messageId) return;
  button.disabled = true;
  const done = await askGM("turnPrompt", { messageId });
  if (!done) {
    button.disabled = false;
    ui.notifications.warn(game.i18n.localize(`${I18N}.TurnPrompts.Refused`));
  }
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

const running = new Set();

/** Only a prompt a GM's browser wrote counts, since anyone can post a message with these flags. */
registerSocketHandler("turnPrompt", async ({ messageId }, user) => {
  const note = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const data = note?.flags?.[MODULE_ID]?.turnPrompt;
  if (!data || data.done || !note.author?.isGM || !ticked("turnPrompts", data.key)) return false;
  const activity = typeof data.activity === "string" ? await fromUuid(data.activity) : null;
  const caster = activity?.actor;
  if (!caster) return false;
  if (!user.isGM && (!caster.testUserPermission(user, "OWNER") || !note.whisper?.includes?.(user.id))) return false;
  if (running.has(note.id)) return false;

  running.add(note.id);
  try {
    if (!(await runPrompt(data, activity))) return false;
    const by = game.i18n.format(`${I18N}.TurnPrompts.Done`, { user: user.name });
    await note.update({
      content: `<p>${escape(data.text)}</p><p><em>${escape(by)}</em></p>`,
      [`flags.${MODULE_ID}.turnPrompt.done`]: true
    });
    return true;
  } finally {
    running.delete(note.id);
  }
});

/** What dnd5e saves on a message about a target. */
function describe(token) {
  const actor = token.actor;
  return {
    actor: actor.uuid, ac: actor.system?.attributes?.ac?.value ?? null, img: token.texture?.src, name: token.name, token: token.uuid
  };
}

async function runPrompt(data, activity) {
  const uuids = targetUuids(data).filter(uuid => typeof uuid === "string");
  const tokens = (await Promise.all(uuids.map(tokenFrom))).filter(Boolean);
  const targets = tokens.map(describe);
  const scaling = Number.isFinite(data.scaling) && data.scaling > 0 ? data.scaling : 0;
  if (data.use === "save" && activity.type === "save") return postSave(activity, scaling, targets, tokens);

  // Damage or healing alone needs no card
  const scaled = scaling ? activity.item.scaledClone(scaling).system.activities.get(activity.id) : activity;
  const rolls = await scaled.rollDamage({}, { configure: false }, { data: { system: { targets } } });
  return !!rolls?.length;
}

/** Post one save card for the creatures, spending nothing. With the setting on, also roll each save and the damage. */
async function postSave(activity, scaling, targets, tokens) {
  const item = activity.item;
  const usage = { consume: false, create: { measuredTemplate: false }, concentration: { begin: false } };
  // The slot level is how dnd5e works out the scaling. Nothing is spent with consume off.
  if (scaling && item.type === "spell") usage.spell = { slot: `spell${(item.system.level ?? 0) + scaling}` };
  const system = { targets, ...(scaling ? { scaling } : {}) };
  const results = await useQuietly(activity, usage, { data: { system } });
  const card = results?.message;
  if (!card) return false;
  const savers = tokens.filter(token => token.actor);
  if (!setting("turnPromptsAutoSaves") || !savers.length) return true;

  const scaled = card.getAssociatedActivity?.({ scaled: true }) ?? activity;
  const ability = scaled.save?.ability?.first?.() ?? [...(scaled.save?.ability ?? [])][0];
  const dc = scaled.save?.dc?.value;
  if (ability && Number.isFinite(dc)) {
    // origin links each save to the card, so the damage tray halves damage on a success
    for (const token of savers) {
      await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, {
        data: { speaker: ChatMessage.getSpeaker({ actor: token.actor, token }), system: { ...(scaled.messageSources ?? {}), origin: card.id } }
      });
    }
  }
  // RSR's quick roll rolls the card's damage itself
  if (scaled.damage?.parts?.length && !card.getFlag?.("rsreforged", "quickRoll")) await rollFromCard(card, { targets });
  return true;
}
