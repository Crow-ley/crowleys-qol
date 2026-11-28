import { MODULE_ID, I18N } from "../constants.js";
import { setting, ticked, escape, guard, onPageClick, chatLog } from "../util.js";
import { askGM, registerSocketHandler, tokenFrom } from "../socket.js";
import { rulesVersion, isDamageMessage, isSavingThrow, rollsChanged, getRolls, rollTarget } from "./rolls.js";
import { tokenDocument, tokenCenter, withinFeet, withinFeetAt, gapAt, toFeet, describeTargets, userTargets } from "./distance.js";
import { featureItem, concentrationItem } from "./items.js";
import { sourceItem } from "./marks.js";
import { rollFromCard, useQuietly, freeUse, quickRolled } from "./card-rolls.js";
import { turnMembers, movedForward, turnStates, claimTurn } from "./initiative-groups.js";
import { stopFollowing } from "./area-targets.js";
import { registerMoveWatcher, firstEntry, moveStamp, combatantOf } from "./movement.js";
import { currentTurnKey } from "./damage-bonus.js";

// Turn prompts (How and Why 7zf): at a turn's start or end the active GM whispers a button that runs one activity.

const BUTTON = "crowleys-qol-turn-prompt";
const HEAT_REHEAT = "YPEmwJHX7g68307N";

// 1.0.11's rows, ticked once in older worlds by migrateSettings()
export const ADDED_TURN_PROMPTS = [
  "cloudOfDaggers", "blackTentacles", "wallOfThorns", "stinkingCloud", "insectPlague", "flamingSphere", "callLightning", "auraOfVitality"
];

// 1.1.5's rows for the smite and strike spells
export const SMITE_TURN_PROMPTS = ["blindingSmite", "wrathfulSmite", "ensnaringStrike"];

// 1.2.0's rows, worth adding once entering an area could prompt
export const MOVE_TURN_PROMPTS = ["web", "sleetStorm", "stormOfRadiance"];

// 1.2.2's rows from other books (Heroes of Faerûn, Arcana Unleashed, Tasha's)
export const BOOK_TURN_PROMPTS = [
  "festeringBlast", "graveGround", "cacophonicShield", "doomtide", "spellfireStorm",
  "elementalSuffusion", "inflictDoubt", "uncertainFooting", "causticBrew"
];

// 1.2.6: Gust of Wind's save at the end of a turn in the Line, which save-moves.js turns into the push
export const GUST_TURN_PROMPTS = ["gustOfWind"];

// 1.3.3: end-of-turn repeat saves, and Heroism's temporary hit points at a turn's start
export const REPEAT_TURN_PROMPTS = [
  "holdPerson", "holdMonster", "blindnessDeafness", "slow", "hideousLaughter", "confusion", "crownOfMadness",
  "rayOfEnfeeblement", "phantasmalKiller", "heroism"
];

// 1.3.6: damage for moving (move-damage.js), Guardian of Faith and Trampling Charge
export const STEP_TURN_PROMPTS = ["spikeGrowth", "boomingBlade", "guardianOfFaith", "tramplingCharge"];

export const TURN_PROMPTS = [
  "spiritGuardians", "moonbeam", "cloudkill", "wallOfFire", "hungerOfHadar", "searingSmite", "heatMetal", "regeneration",
  ...ADDED_TURN_PROMPTS, ...SMITE_TURN_PROMPTS, ...MOVE_TURN_PROMPTS, ...BOOK_TURN_PROMPTS, ...GUST_TURN_PROMPTS,
  ...REPEAT_TURN_PROMPTS, ...STEP_TURN_PROMPTS, "heroicWarrior"
];

// 2014 area spells hit at the start of a turn, 2024 ones at the end
const IN_AREA = { modern: "turnEnd", legacy: "turnStart" };
const START = { modern: "turnStart", legacy: "turnStart" };
const END = { modern: "turnEnd", legacy: "turnEnd" };
// Rows that only prompt on entering
const NEVER = {};

// find: where the creature and caster come from. use: "save" posts the save card, the rest roll damage or healing.
// trigger: prefer the activity with no activation type, the one the PHB keeps for later turns.
// endsOnSave: a success on the posted save ends the spell's effect on that creature (setting turnPromptsEndOnSave).
// enters: entering the area mid-move prompts too (2024). oncePerTurn: the spell says "only once per turn".
// foes: only creatures whose token disposition differs from the caster's (Grave Ground).
// changes: an effect from the spell counts only when it changes something (Ray of Enfeeblement).
const ROWS = [
  { key: "spiritGuardians", identifier: "spirit-guardians", find: "emanation", feet: 15, when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  { key: "moonbeam", identifier: "moonbeam", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  { key: "cloudkill", identifier: "cloudkill", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  // Entering means the wall itself; the 10 ft band only counts at turn end
  { key: "wallOfFire", identifier: "wall-of-fire", find: "region", feet: 10, when: END, use: "damage", text: "WallOfFire", enters: true },
  { key: "hungerOfHadar", identifier: "hunger-of-hadar", find: "region", when: START, use: "damage", text: "InArea" },
  { key: "hungerOfHadar", identifier: "hunger-of-hadar", find: "region", when: END, use: "save", text: "InArea" },
  { key: "searingSmite", identifier: "searing-smite", find: "effect", when: START, use: "save", text: "Seared", endsOnSave: true },
  { key: "heatMetal", identifier: "heat-metal", find: "caster", when: START, use: "reheat", text: "Reheat" },
  { key: "regeneration", identifier: "regeneration", find: "self", when: START, use: "heal", text: "Regeneration" },
  { key: "cloudOfDaggers", identifier: "cloud-of-daggers", find: "region", when: IN_AREA, use: "damage", text: "InArea", enters: true, oncePerTurn: true },
  { key: "blackTentacles", identifier: "black-tentacles", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  { key: "wallOfThorns", identifier: "wall-of-thorns", find: "region", when: END, use: "save", trigger: true, text: "InArea", enters: true, oncePerTurn: true },
  { key: "stinkingCloud", identifier: "stinking-cloud", find: "region", when: START, use: "save", text: "InArea" },
  { key: "insectPlague", identifier: "insect-plague", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  { key: "flamingSphere", identifier: "flaming-sphere", find: "summon", feet: 5, when: END, use: "save", text: "FlamingSphere" },
  // On the caster's own turn, while concentrating
  { key: "callLightning", identifier: "call-lightning", find: "own", when: START, use: "save", text: "CallLightning" },
  { key: "auraOfVitality", identifier: "aura-of-vitality", find: "own", when: START, use: "heal", trigger: true, text: "AuraOfVitality" },
  // The effect the smite placed: while it lasts the creature is Blinded, Frightened or Restrained
  { key: "blindingSmite", identifier: "blinding-smite", find: "effect", when: END, use: "save", text: "Blinded", endsOnSave: true },
  { key: "wrathfulSmite", identifier: "wrathful-smite", find: "effect", when: END, use: "save", text: "Frightened", endsOnSave: true },
  { key: "ensnaringStrike", identifier: "ensnaring-strike", find: "effect", when: START, use: "damage", trigger: true, text: "Ensnared" },
  // Entering for the first time on a turn, and a turn's start (Web, Sleet Storm) or end (Storm of Radiance) in the area
  { key: "web", identifier: "web", find: "region", when: START, use: "save", text: "InArea", enters: true },
  { key: "sleetStorm", identifier: "sleet-storm", find: "region", when: START, use: "save", text: "InArea", enters: true },
  { key: "stormOfRadiance", identifier: "storm-of-radiance", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  // Other books. Their repeat saves and later-turn activities carry the "special" activation type, hence trigger
  { key: "festeringBlast", identifier: "festering-blast", find: "effect", when: START, use: "damage", text: "Festering" },
  { key: "festeringBlast", identifier: "festering-blast", find: "effect", when: END, use: "save", trigger: true, text: "FesteringSave", endsOnSave: true },
  { key: "graveGround", identifier: "grave-ground", find: "region", when: IN_AREA, use: "save", trigger: true, text: "InArea", foes: true, enters: true, oncePerTurn: true },
  { key: "cacophonicShield", identifier: "cacophonic-shield", find: "emanation", feet: 10, when: IN_AREA, use: "save", trigger: true, text: "InArea", enters: true, oncePerTurn: true },
  { key: "doomtide", identifier: "doomtide", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  { key: "spellfireStorm", identifier: "spellfire-storm", find: "region", when: IN_AREA, use: "save", text: "InArea", enters: true, oncePerTurn: true },
  { key: "elementalSuffusion", identifier: "elemental-suffusion", find: "own", when: START, use: "save", trigger: true, text: "ElementalSuffusion" },
  { key: "inflictDoubt", identifier: "inflict-doubt", find: "effect", when: END, use: "save", text: "Doubting", endsOnSave: true },
  { key: "uncertainFooting", identifier: "uncertain-footing", find: "effect", when: END, use: "save", text: "Hampered", endsOnSave: true },
  { key: "causticBrew", identifier: "tashas-caustic-brew", find: "effect", when: START, use: "damage", text: "Caustic" },
  { key: "gustOfWind", identifier: "gust-of-wind", find: "region", when: END, use: "save", text: "InArea" },
  // 1.3.3: the PHB items keep the repeat save in their text only, so the cast's save activity is posted again
  { key: "holdPerson", identifier: "hold-person", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "holdMonster", identifier: "hold-monster", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "blindnessDeafness", identifier: "blindness-deafness", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "slow", identifier: "slow", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "hideousLaughter", identifier: "tashas-hideous-laughter", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "confusion", identifier: "confusion", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "crownOfMadness", identifier: "crown-of-madness", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true },
  { key: "rayOfEnfeeblement", identifier: "ray-of-enfeeblement", find: "effect", when: END, use: "save", text: "RepeatSave", endsOnSave: true, changes: true },
  { key: "phantasmalKiller", identifier: "phantasmal-killer", find: "effect", when: END, use: "save", text: "Haunted", endsOnSave: true },
  { key: "heroism", identifier: "heroism", find: "effect", when: START, use: "heal", text: "Heroism" },
  // 1.3.6: the summoned guardian stays put and needs no concentration. The 2014 text has no turn-start save
  { key: "guardianOfFaith", identifier: "guardian-of-faith", find: "guardian", feet: 10, when: { modern: "turnStart" }, use: "save", text: "Guardian", enters: true, oncePerTurn: true },
  // A Monster Manual bonus action: each creature whose space the charger enters saves once
  { key: "tramplingCharge", identifier: "trampling-charge", find: "trample", when: NEVER, use: "save", enterText: "Trampled", enters: true }
];

/** Rows whose spell a successful repeat save ends. */
const ENDS_ON_SAVE = new Set(ROWS.filter(row => row.endsOnSave).map(row => row.key));

export function initTurnPrompts() {
  Hooks.on("combatTurnChange", guard("turn prompts", onTurnChange));
  Hooks.on("createChatMessage", guard("turn prompts: ending a spell on a saved creature", endOnSave));
  Hooks.on("dnd5e.preCreateUsageMessage", guard("Trampling Charge: the turn it was used", stampTrample));
  Hooks.on("updateChatMessage", guard("turn prompts: ending a spell on a rerolled save", (message, changes) => (rollsChanged(changes) ? endOnSave(message) : null)));
  onPageClick(`.${BUTTON}`, guard("turn prompt click", pressPrompt("turnPrompt", `${I18N}.TurnPrompts.Refused`, presserTargets)));
  registerMoveWatcher(onEnter);
}

/** The presser's targets go along, for rows like Call Lightning that name no creature. */
function presserTargets() {
  return { targets: userTargets().map(token => token.uuid) };
}

/* -------------------------------------------- */
/*  Finding what to prompt                      */
/* -------------------------------------------- */

async function onTurnChange(combat, prior, now) {
  if (!game.users.activeGM?.isSelf || !combat?.started) return;
  const { previous, current } = turnStates(prior, now);
  if (!movedForward(previous, current, combat)) return;
  // Both sides are read before any await, since a fast second Next Turn moves combat.combatant
  const ended = previous.round >= 1 ? combat.combatants.get(previous.combatantId) : null;
  const started = combat.combatants.get(current.combatantId) ?? null;
  const endMembers = ended && claimTurn(combat, previous, "prompts.turnEnd") ? turnMembers(combat, ended) : [];
  const startMembers = started && claimTurn(combat, current, "prompts.turnStart") ? turnMembers(combat, started) : [];
  if (endMembers.length) await promptsFor(combat, endMembers, "turnEnd", previous);
  if (startMembers.length) await promptsFor(combat, startMembers, "turnStart", current);
}

/** One prompt per spell and caster, listing every creature of the turn it reaches. */
async function promptsFor(combat, combatants, timing, at) {
  const live = combatants.filter(each => each.token && each.actor && !each.isDefeated && !each.actor.statuses?.has("dead"));
  for (const row of ROWS) {
    if (!ticked("turnPrompts", row.key) || row.when[rulesVersion()] !== timing) continue;
    const merged = new Map();
    for (const each of live) {
      for (const found of findSources(row, each.token, each.actor)) {
        // "Only once per turn": a creature that entered on this turn has had its save
        if (timing === "turnEnd" && row.oncePerTurn && found.target && enteredThisTurn(row, found, combat, at)) continue;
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
    case "summon": return nearSummon(row, token);
    case "guardian": return guardiansOf(row, token).filter(({ guardian }) => withinFeet(guardian, token, row.feet));
    case "effect": return fromEffect(row, token, actor);
    case "own": {
      const held = concentratingOn(actor, row.identifier);
      return held ? [{ caster: actor, ...held, target: null }] : [];
    }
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

/** Levels above the spell's own that it was cast with. */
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

/** A region dnd5e placed for the spell, while its caster still concentrates on it. */
function inRegion(row, token) {
  const found = [];
  const seen = new Set();
  for (const { region, item, scaling } of spellRegions(row, token.parent)) {
    if (seen.has(item.uuid) || !opposed(row, item, token)) continue;
    if (!region.tokens?.has(token) && !(row.feet && nearRegion(token, region, row.feet))) continue;
    seen.add(item.uuid);
    found.push({ caster: item.actor, item, scaling, target: token });
  }
  return found;
}

/** Rows with `foes` skip the caster's side. A caster with no token on the scene can't be compared, so the creature counts. */
function opposed(row, item, token) {
  if (!row.foes) return true;
  const own = (token.parent?.tokens ?? []).find(other => other.actor === item.actor);
  return !own || own.disposition !== token.disposition;
}

/** The scene's regions placed for the row's spell whose caster still concentrates on it, as { region, item, scaling }. */
export function spellRegions(row, scene) {
  const found = [];
  for (const region of scene?.regions ?? []) {
    const itemUuid = region.flags?.dnd5e?.item;
    if (!itemUuid) continue;
    const item = fromUuidSync(itemUuid, { strict: false });
    if (identifierOf(item) !== row.identifier) continue;
    const held = concentratingOn(item.actor, row.identifier);
    if (held?.item !== item) continue;
    found.push({ region, item, scaling: held.scaling || scalingOf(null, item, region.flags.dnd5e.spellLevel) });
  }
  return found;
}

/** Flaming Sphere: near a token dnd5e summoned from the spell, while its caster concentrates on it. */
function nearSummon(row, token) {
  const found = [];
  const seen = new Set();
  const own = token.actor?.flags?.dnd5e?.summon?.origin;
  for (const other of token.parent?.tokens ?? []) {
    const origin = other.actor?.flags?.dnd5e?.summon?.origin;
    if (other === token || typeof origin !== "string" || origin === own || seen.has(origin)) continue;
    const item = fromUuidSync(origin, { strict: false });
    if (identifierOf(item) !== row.identifier) continue;
    const held = concentratingOn(item.actor, row.identifier);
    if (held?.item !== item || !withinFeet(other, token, row.feet)) continue;
    seen.add(origin);
    found.push({ caster: item.actor, ...held, target: token });
  }
  return found;
}

/** Guardian of Faith: the guardians dnd5e summoned from the spell, as { guardian, caster, item, scaling, target }. */
function guardiansOf(row, token) {
  const found = [];
  for (const other of token.parent?.tokens ?? []) {
    const origin = other.actor?.flags?.dnd5e?.summon?.origin;
    if (other === token || typeof origin !== "string") continue;
    const item = fromUuidSync(origin, { strict: false });
    // Enemies only: not the guardian's side
    if (identifierOf(item) !== row.identifier || !item.actor || item.actor === token.actor || other.disposition === token.disposition) continue;
    found.push({ guardian: other, caster: item.actor, item, scaling: 0, target: token });
  }
  return found;
}

/** Searing Smite: an effect from the spell on this creature. */
function fromEffect(row, token, actor) {
  const found = [];
  const seen = new Set();
  for (const effect of actor.effects ?? []) {
    if (effect.disabled || effect.isSuppressed) continue;
    // The caster's own "Concentrating" effect comes from the spell too
    if (effect.statuses?.has(CONFIG.specialStatusEffects?.CONCENTRATING ?? "concentrating")) continue;
    // Ray of Enfeeblement's short effect for a success changes nothing, and nothing repeats for it
    if (row.changes && !(effect.system?.changes ?? effect.changes)?.length) continue;
    const item = sourceItem(effect);
    if (identifierOf(item) !== row.identifier || !item.actor || seen.has(item)) continue;
    seen.add(item);
    found.push({ caster: item.actor, item, scaling: scalingOf(effect, item), target: token });
  }
  return found;
}

/** Wall of Fire's 10 ft, from each square the token covers to the region's nearest edge. */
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

/** Shortest distance in pixels from a point to a closed polygon's edges. */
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
  const recent = chatLog().slice(-100);
  for (let i = recent.length - 1; i >= 0; i--) {
    const message = recent[i];
    if (!isDamageMessage(message) || message.getAssociatedItem?.()?.uuid !== item.uuid) continue;
    const token = tokenDocument(message.system?.targets?.[0]?.token);
    if (token) return token;
  }
  return null;
}

// Picked by type, since PHB 2.2.0 and 3.0.0 name and number activities differently
export function promptActivity(item, use, { trigger = false } = {}) {
  const activities = [...(item?.system?.activities ?? [])];
  // Later-turn activities have no activation type (PHB) or "special" (other books)
  const ofType = type => (trigger && (activities.find(activity => activity.type === type && !activity.activation?.type)
    ?? activities.find(activity => activity.type === type && activity.activation?.type === "special")))
    || activities.find(activity => activity.type === type);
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
/*  Entering an area mid-move (1.2.0)           */
/* -------------------------------------------- */

/** movement.js watcher: the moving creature walked into an area, or a Spirit Guardians caster walked up to creatures. */
async function onEnter({ token, movement, path, combat }) {
  if (!setting("turnPromptsOnEnter") || rulesVersion() !== "modern") return;
  if (!token.actor || isDown(token)) return;
  const at = { round: combat.round, turn: combat.turn, combatantId: combat.combatant?.id ?? null };
  const moved = { ...moveStamp(token, movement, combat), flag: "turnPrompt" };
  for (const row of ROWS) {
    if (!row.enters || !ticked("turnPrompts", row.key)) continue;
    // A caster who reaches several creatures in one move gets one prompt and one save card for all of them
    const merged = new Map();
    for (const found of enteredSources(row, token, path)) {
      if (enteredThisTurn(row, found, combat, at)) continue;
      const key = `${found.item.uuid}|${found.scaling ?? 0}|${found.reached ? "reached" : "entered"}`;
      const entry = merged.get(key);
      if (!entry) merged.set(key, { ...found, targets: [found.target] });
      else if (!entry.targets.includes(found.target)) entry.targets.push(found.target);
    }
    for (const found of merged.values()) await postPrompt(row, found, { combat, at, timing: "enter", moved });
  }
}

function isDown(token) {
  const combatant = combatantOf(token);
  return !!combatant?.isDefeated || !!token.actor?.statuses?.has("dead");
}

/** Sources whose area this move took a creature into, as { caster, item, scaling, target, reached? }. */
function enteredSources(row, token, path) {
  const entered = inside => firstEntry(path, inside) > 0;
  if (row.find === "region") {
    const found = [];
    const seen = new Set();
    for (const { region, item, scaling } of spellRegions(row, token.parent)) {
      if (seen.has(item.uuid) || !opposed(row, item, token) || !entered(spot => insideRegion(token, region, spot))) continue;
      seen.add(item.uuid);
      found.push({ caster: item.actor, item, scaling, target: token });
    }
    return found;
  }
  if (row.find === "guardian") {
    return guardiansOf(row, token).filter(({ guardian }) => entered(spot => withinFeetAt(token, spot, guardian, row.feet)));
  }
  if (row.find === "trample") return trampled(row, token, path);
  if (row.find !== "emanation") return [];

  const found = [];
  const seen = new Set();
  const own = concentratingOn(token.actor, row.identifier);
  for (const other of token.parent?.tokens ?? []) {
    const actor = other.actor;
    if (!actor || other === token || actor === token.actor || other.disposition === token.disposition) continue;
    // The creature walked into a concentrating caster's emanation
    const held = seen.has(actor) ? null : concentratingOn(actor, row.identifier);
    if (held && entered(spot => withinFeetAt(token, spot, other, row.feet))) {
      seen.add(actor);
      found.push({ caster: actor, ...held, target: token });
    }
    // The caster walked its emanation onto this creature
    if (own && !isDown(other) && entered(spot => withinFeetAt(token, spot, other, row.feet))) {
      found.push({ caster: token.actor, ...own, target: other, reached: true });
    }
  }
  return found;
}

/** Trampling Charge: creatures whose space the charger entered on the turn it used the feature. */
function trampled(row, token, path) {
  const actor = token.actor;
  const item = featureItem(actor, row.identifier);
  if (!item || !declaredTrample(actor, item)) return [];
  const largest = largestSize(promptActivity(item, "save")?.target?.affects?.special);
  const found = [];
  for (const other of token.parent?.tokens ?? []) {
    if (other === token || !other.actor || isDown(other)) continue;
    if (largest !== null && sizeIndex(other.actor) > largest) continue;
    if (firstEntry(path, spot => occupies(token, spot, other)) > 0) found.push({ caster: actor, item, scaling: 0, target: other, reached: true });
  }
  return found;
}

/** A usage card for the feature from this turn, by a GM or the creature's owner. */
function declaredTrample(actor, item) {
  const turn = currentTurnKey(actor);
  return !!turn && chatLog().slice(-50).some(card => card.type === "usage" && card.flags?.[MODULE_ID]?.trampleTurn === turn
    && card.getAssociatedItem?.()?.uuid === item.uuid && (card.author?.isGM || actor.testUserPermission(card.author, "OWNER")));
}

/** dnd5e.preCreateUsageMessage: the card carries its turn from the start, so nothing writes to it later. */
function stampTrample(activity, config) {
  if (identifierOf(activity?.item) !== "trampling-charge" || !ticked("turnPrompts", "tramplingCharge")) return;
  const turn = currentTurnKey(activity.actor);
  if (turn) foundry.utils.setProperty(config, `data.flags.${MODULE_ID}.trampleTurn`, turn);
}

/** "Medium or smaller creatures" as the index of Medium, or null when no size is named. */
function largestSize(text) {
  const named = String(text ?? "").match(/(\w+)\s+or\s+smaller/i)?.[1]?.toLowerCase();
  if (!named) return null;
  const sizes = Object.entries(CONFIG.DND5E?.actorSizes ?? {});
  const index = sizes.findIndex(([key, data]) => key === named || key.startsWith(named.slice(0, 3))
    || String(game.i18n.localize(data?.label ?? "")).toLowerCase() === named);
  return index === -1 ? null : index;
}

function sizeIndex(actor) {
  return Object.keys(CONFIG.DND5E?.actorSizes ?? {}).indexOf(actor?.system?.traits?.size);
}

/** The mover standing at `spot` shares a square with `other` (gridless: their circles overlap). */
function occupies(token, spot, other) {
  const grid = token.parent?.grid;
  if (!grid?.isGridless) return gapAt(token, spot, other) === 0;
  const mine = (token._source ?? token).width ?? 1;
  const theirs = (other._source ?? other).width ?? 1;
  const a = { x: (spot.x ?? 0) + (mine * grid.size) / 2, y: (spot.y ?? 0) + (mine * grid.size) / 2 };
  const b = tokenCenter(other);
  return Math.hypot(a.x - b.x, a.y - b.y) < ((mine + theirs) * grid.size) / 2 - 1;
}

export function insideRegion(token, region, spot) {
  try {
    return !!token.testInsideRegion(region, spot);
  } catch {
    return false;
  }
}

/** A GM's entry prompt from this turn for the row's spell and this creature, not taken back by an undo. */
function enteredThisTurn(row, found, combat, at) {
  const activity = promptActivity(found.item, row.use, row)?.uuid;
  const target = found.target?.uuid;
  if (!activity || !target) return false;
  return chatLog().slice(-200).some(note => {
    const data = note.flags?.[MODULE_ID]?.turnPrompt;
    const moved = note.flags?.[MODULE_ID]?.moved;
    return data?.timing === "enter" && note.author?.isGM && moved && !moved.takenBack && data.activity === activity
      && targetUuids(data).includes(target) && data.combat === combat.id && data.round === at.round
      && (at.combatantId && data.combatantId ? data.combatantId === at.combatantId : data.turn === at.turn);
  });
}

/* -------------------------------------------- */
/*  Prompts, shared with damage-prompts.js      */
/* -------------------------------------------- */

/** GMs, plus the actor's players unless one of the tokens is hidden from them. */
export function recipients(actor, tokens) {
  const hidden = tokens.some(token => token?.hidden);
  return game.users.filter(user => user.isGM || (!hidden && actor.testUserPermission(user, "OWNER"))).map(user => user.id);
}

/** Click handler for a prompt button: the active GM runs it. `extra` adds data read on the presser's browser. */
export function pressPrompt(query, refusedKey, extra = null) {
  return async button => {
    const messageId = button.closest("[data-message-id]")?.dataset.messageId;
    if (!messageId) return;
    button.disabled = true;
    if (await askGM(query, { ...(extra?.() ?? {}), messageId })) return;
    button.disabled = false;
    ui.notifications.warn(game.i18n.localize(refusedKey));
  };
}

/** The prompt's message and data, only when a GM wrote it, since anyone can post these flags. */
export function openPrompt(messageId, flag) {
  const note = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const data = note?.flags?.[MODULE_ID]?.[flag];
  return data && !data.done && note.author?.isGM ? { note, data } : null;
}

/** A GM, or an owner of the actor the prompt was whispered to. */
export function mayPress(user, actor, note) {
  return user.isGM || (actor.testUserPermission(user, "OWNER") && !!note.whisper?.includes?.(user.id));
}

const running = new Set();

/** Refuses a second press while the first is still running. */
export async function runOnce(note, fn) {
  if (running.has(note.id)) return false;
  running.add(note.id);
  try {
    return await fn();
  } finally {
    running.delete(note.id);
  }
}

/* -------------------------------------------- */
/*  The turn prompt                             */
/* -------------------------------------------- */

/** 0.10.0 prompts saved one creature as `target`. */
function targetUuids(data) {
  return data.targets ?? (data.target ? [data.target] : []);
}

function alreadyPosted(data) {
  const recent = chatLog().slice(-100);
  const targets = targetUuids(data).join(",");
  return recent.some(message => {
    const old = message.flags?.[MODULE_ID]?.turnPrompt;
    // A prompt an undo took back doesn't count
    if (message.flags?.[MODULE_ID]?.moved?.takenBack) return false;
    return old && message.author?.isGM && old.combat === data.combat && old.round === data.round && old.turn === data.turn
      && old.timing === data.timing && old.activity === data.activity && targetUuids(old).join(",") === targets;
  });
}

function listOf(names) {
  return game.i18n.getListFormatter?.().format(names) ?? names.join(", ");
}

async function postPrompt(row, { caster, item, scaling, targets, reached = false }, { combat, at, timing, moved = null }) {
  const activity = promptActivity(item, row.use, row);
  if (!activity) return;
  const uuids = targets.map(target => target.uuid);
  const data = {
    key: row.key, use: row.use, activity: activity.uuid, scaling: scaling || 0, target: uuids[0] ?? null, targets: uuids,
    combat: combat.id, round: at.round, turn: at.turn, combatantId: at.combatantId ?? null, timing
  };
  if (alreadyPosted(data)) return;

  const baseKey = timing === "enter" ? (row.enterText ?? (reached ? "Reached" : "Entered"))
    : row.text === "InArea" ? `InArea${timing === "turnStart" ? "Start" : "End"}` : row.text;
  const plural = targets.length > 1 && game.i18n.has(`${I18N}.TurnPrompts.Text.${baseKey}Group`);
  const names = targets.length ? listOf(targets.map(target => target.name)) : game.i18n.localize(`${I18N}.TurnPrompts.NoTarget`);
  data.text = game.i18n.format(`${I18N}.TurnPrompts.Text.${baseKey}${plural ? "Group" : ""}`, {
    target: names, targets: names, caster: caster.name, spell: item.name
  });
  await postNote({ caster, data, whisper: recipients(caster, targets), moved });
}

/** The prompt's note and button. move-damage.js posts its notes through here too. */
export function postNote({ caster, data, whisper, moved = null }) {
  return ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    whisper,
    content: noteHtml(data),
    flags: { [MODULE_ID]: { turnPrompt: data, ...(moved ? { moved } : {}) } }
  });
}

/** The note's text and button, also redrawn when a move prompt's count changes. */
export function noteHtml(data) {
  const label = game.i18n.localize(`${I18N}.TurnPrompts.Button.${data.use.capitalize()}`);
  return `<p>${escape(data.text)}</p><button type="button" class="${BUTTON}"><i class="fa-solid fa-hourglass-half"></i> ${escape(label)}</button>`;
}

/** Heroic Warrior: a Champion starting a turn without Heroic Inspiration gets it. */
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

registerSocketHandler("turnPrompt", async ({ messageId, targets }, user) => {
  const { note, data } = openPrompt(messageId, "turnPrompt") ?? {};
  if (!note || !ticked("turnPrompts", data.key)) return false;
  if (data.timing === "enter" && !setting("turnPromptsOnEnter")) return false;
  const activity = typeof data.activity === "string" ? await fromUuid(data.activity) : null;
  const caster = activity?.actor;
  if (!caster || !(mayPress(user, caster, note) || moverMayPress(user, data, note))) return false;
  // An old prompt for a concentration spell dies with the concentration, and Booming Blade's with its effect
  const gone = data.ends && typeof data.effect === "string" && !fromUuidSync(data.effect, { strict: false });
  if (!stillHeld(caster, activity.item) || gone) {
    await note.update({
      content: `<p>${escape(data.text)}</p><p><em>${escape(game.i18n.localize(`${I18N}.TurnPrompts.Ended`))}</em></p>`,
      [`flags.${MODULE_ID}.turnPrompt.done`]: true
    });
    return false;
  }

  return runOnce(note, async () => {
    const pressed = targetUuids(data).length ? [] : await pressedTargets(targets, user);
    if (!(await runPrompt(data, activity, pressed))) return false;
    const by = game.i18n.format(`${I18N}.TurnPrompts.Done`, { user: user.name });
    await note.update({
      content: `<p>${escape(data.text)}</p><p><em>${escape(by)}</em></p>`,
      [`flags.${MODULE_ID}.turnPrompt.done`]: true
    });
    return true;
  });
});

/** A move prompt (move-damage.js) is the mover's to roll too: an owner of its one creature it was whispered to. */
function moverMayPress(user, data, note) {
  if (data.timing !== "move" || targetUuids(data).length !== 1 || !note.whisper?.includes?.(user.id)) return false;
  const token = fromUuidSync(targetUuids(data)[0], { strict: false });
  return !!token?.actor?.testUserPermission?.(user, "OWNER");
}

/** A concentration spell must still be the caster's concentration. Other items always count. */
function stillHeld(caster, item) {
  if (item?.type !== "spell" || !item.system?.properties?.has?.("concentration")) return true;
  return [...(caster.concentration?.items ?? [])].some(held => held === item || held.uuid === item.uuid);
}

/** Tokens the presser targeted, when each is on a scene. A player's hidden ones are dropped. */
async function pressedTargets(uuids, user) {
  if (!Array.isArray(uuids)) return [];
  const unique = [...new Set(uuids.filter(uuid => typeof uuid === "string"))].slice(0, 50);
  const tokens = await Promise.all(unique.map(tokenFrom));
  return tokens.filter(token => token?.parent?.documentName === "Scene" && (user.isGM || !token.hidden));
}

async function runPrompt(data, activity, pressed = []) {
  const uuids = targetUuids(data).filter(uuid => typeof uuid === "string");
  const tokens = uuids.length ? (await Promise.all(uuids.map(tokenFrom))).filter(Boolean) : pressed;
  const targets = describeTargets(tokens);
  aimAt(tokens);
  const scaling = Number.isFinite(data.scaling) && data.scaling > 0 ? data.scaling : 0;
  if (data.use === "save" && activity.type === "save") return postSave(activity, scaling, targets, tokens, data.key);

  let scaled = scaling ? activity.item.scaledClone(scaling).system.activities.get(activity.id) : activity;
  // Spike Growth: its dice once for every space moved (move-damage.js)
  const times = Number.isInteger(data.steps) && data.steps > 0 ? Math.min(data.steps, 100) : 0;
  if (data.timing === "move" && times) scaled = timesDice(scaled, times);
  const rolls = await scaled.rollDamage({}, { configure: false }, { data: { system: { targets } } });
  if (!rolls?.length) return false;
  // Booming Blade: the spell ends on the creature once it has taken the damage
  if (data.timing === "move" && data.ends) await endEffects(activity.item, tokens);
  return true;
}

/** A copy of the activity with each damage part's dice multiplied, on an unsaved clone of its item. */
function timesDice(activity, times) {
  const parts = [...(activity.damage?.parts ?? [])].map(part => {
    const data = part.toObject?.() ?? foundry.utils.deepClone(part);
    return { ...data, number: (data.number || 1) * times };
  });
  const clone = activity.item.clone({ [`system.activities.${activity.id}.damage.parts`]: parts }, { keepId: true });
  return clone?.system?.activities?.get?.(activity.id) ?? activity;
}

/** Delete the effects the item placed on these creatures. */
async function endEffects(item, tokens) {
  for (const token of tokens) {
    const actor = token.actor;
    const ids = (actor?.effects ?? []).filter(effect => sourceItem(effect)?.uuid === item.uuid).map(effect => effect.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}

/** Animation modules read this browser's targets, not the card's. Left set, as RSR's quick roll ends later. */
function aimAt(tokens) {
  const ids = tokens.filter(token => token.parent === canvas?.scene).map(token => token.id);
  if (!ids.length) return;
  // Otherwise the GM's last area card would take these targets
  stopFollowing();
  canvas.tokens.setTargets(ids);
}

/** One save card for the creatures, spending nothing. With the setting on, also roll each save and the damage. */
async function postSave(activity, scaling, targets, tokens, key = null) {
  const item = activity.item;
  const usage = freeUse();
  // dnd5e works the scaling out from the slot level; nothing is spent with consume off
  if (scaling && item.type === "spell") usage.spell = { slot: `spell${(item.system.level ?? 0) + scaling}` };
  const system = { targets, ...(scaling ? { scaling } : {}) };
  // The row goes on the card, so a success can end the spell (endOnSave)
  const flags = key ? { [MODULE_ID]: { turnPromptKey: key } } : {};
  const results = await useQuietly(activity, usage, { data: { system, flags } });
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
  if (scaled.damage?.parts?.length && !rsrRollsDamage(card, scaled)) await rollFromCard(card, { targets });
  return true;
}

/** A success on a save from a GM-posted prompt card ends the caster's spell effect on the saver (Searing, Blinding, Wrathful Smite). */
async function endOnSave(message) {
  if (!game.users.activeGM?.isSelf || !setting("turnPromptsEndOnSave") || !isSavingThrow(message)) return;
  const card = message.getOriginatingMessage?.();
  const key = card && card !== message && card.author?.isGM ? card.getFlag(MODULE_ID, "turnPromptKey") : null;
  if (!ENDS_ON_SAVE.has(key) || !ticked("turnPrompts", key)) return;
  const item = card.getAssociatedItem?.();
  const saver = ChatMessage.getSpeakerActor(message.speaker);
  const roll = getRolls(message)[0];
  const dc = rollTarget(roll) ?? card.getAssociatedActivity?.()?.save?.dc?.value;
  if (!item || !saver || !roll || !Number.isFinite(dc) || roll.total < dc) return;
  const ids = (saver.effects ?? []).filter(effect => sourceItem(effect)?.uuid === item.uuid).map(effect => effect.id);
  if (ids.length) await saver.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/** RSR's quick roll rolls the card's damage itself, unless its Roll Damage Manually setting leaves a button. */
function rsrRollsDamage(card, activity) {
  if (!quickRolled(card)) return false;
  if (card.getFlag?.("rsreforged", "manualDamage") === true) return false;
  let mode = 0;
  try {
    // A client setting, read on this browser, which ran the quick roll
    mode = Number(game.settings.get("rsreforged", "manualDamageMode")) || 0;
  } catch {
    // Not registered in this RSR version: keep the default
  }
  const manual = mode === 2 || (mode === 1 && activity.type === "attack");
  return activity.type === "heal" || !manual;
}
