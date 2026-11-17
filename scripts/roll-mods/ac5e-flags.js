import { MODULE_ID } from "../constants.js";
import { setting } from "../util.js";
import { askGM, registerSocketHandler } from "../socket.js";

// AC5E flags (How and Why 7l): DDB Importer writes effect changes for Automated Conditions 5e, keyed
//   flags.automated-conditions-5e.[grants.]<attack|save|check|damage>.<advantage|disadvantage|bonus|criticalThreshold>
// AC5E runs their values as code. We never run code: only plain values become reasons for advantage.js.
// Accepted, split on ";": a condition of nothing, true or a positive number, bonus=<plain dice formula>,
// set=<1 to 20> for thresholds, and once. Anything else skips the change. Off while AC5E itself is active.

const AC5E_ID = "automated-conditions-5e";
const PREFIXES = [`flags.${AC5E_ID}.`, "flags.ac5e."];
const ROLLS = new Set(["attack", "save", "check", "damage"]);
const KINDS = { advantage: "advantage", disadvantage: "disadvantage", bonus: "bonus", criticalthreshold: "criticalThreshold" };

/** Is the setting on, and AC5E itself not running? */
export function ac5eFlagsOn() {
  return setting("ac5eFlags") && !game.modules.get(AC5E_ID)?.active;
}

/** Read an AC5E change key into { grants, roll, kind }, or null. */
export function parseKey(key) {
  const text = String(key ?? "").trim();
  const prefix = PREFIXES.find(start => text.toLowerCase().startsWith(start));
  if (!prefix) return null;
  const parts = text.slice(prefix.length).split(".").map(part => part.toLowerCase());
  const grants = parts[0] === "grants";
  if (grants) parts.shift();
  if (parts.length !== 2) return null;
  const [roll, kind] = parts;
  if (!ROLLS.has(roll) || !KINDS[kind]) return null;
  return { grants, roll, kind: KINDS[kind] };
}

/** A plain dice formula, or null: digits, d, + - * / ( ), spaces and [flavour]. No @ references or functions. */
export function simpleFormula(text) {
  const formula = String(text ?? "").trim().replace(/^\+\s*/, "");
  if (!formula) return null;
  const bare = formula.replace(/\[[a-z\s]*\]/gi, "");
  if (!/^[\d\s+\-*/()d]+$/i.test(bare) || !/\d/.test(bare)) return null;
  try {
    if (!Roll.validate(formula)) return null;
  } catch {
    return null;
  }
  return formula;
}

/** Read an AC5E change value for one kind into { once, formula?, threshold? }. Null for anything not understood. */
export function parseValue(kind, raw) {
  const parts = String(raw ?? "").split(";").map(part => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  let once = false;
  let bonus = null;
  let set = null;
  const conditions = [];
  for (const part of parts) {
    if (part.toLowerCase() === "once") {
      once = true;
      continue;
    }
    const match = /^(bonus|set)\s*[:=]\s*(.+)$/i.exec(part);
    if (match) {
      if (match[1].toLowerCase() === "bonus") bonus = match[2];
      else set = match[2];
      continue;
    }
    conditions.push(part.toLowerCase());
  }
  // "0" and "false" switch the change off, and anything else is code
  if (conditions.length > 1) return null;
  if (conditions.length === 1 && !(conditions[0] === "true" || /^[1-9]\d*$/.test(conditions[0]))) return null;

  if (kind === "advantage" || kind === "disadvantage") {
    if (bonus !== null || set !== null) return null;
    return { once };
  }
  if (kind === "bonus") {
    const formula = bonus === null || set !== null ? null : simpleFormula(bonus);
    return formula ? { once, formula } : null;
  }
  if (kind === "criticalThreshold") {
    if (bonus !== null || set === null || !/^\d+$/.test(set.trim())) return null;
    const threshold = Number(set);
    return threshold >= 1 && threshold <= 20 ? { once, threshold } : null;
  }
  return null;
}

/** An effect's changes. Foundry v14 keeps them in system.changes. */
function changesOf(effect) {
  const changes = effect?.system?.changes ?? effect?.changes ?? [];
  return Array.isArray(changes) ? changes : [];
}

/** Every AC5E change on the actor's active effects that we can read, as { effect, key, value }. */
function readableChanges(actor) {
  const found = [];
  for (const effect of actor?.appliedEffects ?? []) {
    for (const change of changesOf(effect)) {
      const key = parseKey(change?.key);
      if (!key) continue;
      const value = parseValue(key.kind, change.value);
      if (value) found.push({ effect, key, value });
    }
  }
  return found;
}

/**
 * Reasons for one roll (attack, save, check or damage) from AC5E flags on the roller, and from
 * `grants.` flags on the one target of an attack or damage roll. A reason is
 * { key: "ac5e", who: "ac5e", kind, mode, source, uuid, grants?, target?, part?, threshold?, once? }.
 * `source` is the effect's name. `effect` is taken: Sap and Vex use it for a uuid the attack deletes.
 */
export function ac5eReasons(roll, actor, target = null) {
  if (!actor || !ac5eFlagsOn()) return [];
  const reasons = [];
  const add = ({ effect, key, value }, grants) => {
    if (key.roll !== roll || key.grants !== grants) return;
    if (key.kind === "criticalThreshold" && roll !== "attack") return;
    const reason = {
      key: "ac5e", who: "ac5e", kind: key.kind,
      mode: key.kind === "advantage" ? 1 : key.kind === "disadvantage" ? -1 : 0,
      source: effect.name, uuid: effect.uuid
    };
    if (grants) Object.assign(reason, { grants: true, target: target?.name ?? "" });
    if (value.formula) reason.part = value.formula;
    if (value.threshold) reason.threshold = value.threshold;
    if (value.once) reason.once = true;
    reasons.push(reason);
  };
  for (const change of readableChanges(actor)) add(change, false);
  // grants.save and grants.check would need to know who called for the roll, so they are left out
  if (target?.actor && target.actor !== actor && (roll === "attack" || roll === "damage")) {
    for (const change of readableChanges(target.actor)) add(change, true);
  }
  return reasons;
}

/* -------------------------------------------- */
/*  "once": using the effect up                 */
/* -------------------------------------------- */

/** Does this effect have a readable "once" change? `grantsOnly` counts only grants. changes. */
function hasOnce(effect, { grantsOnly = false } = {}) {
  return changesOf(effect).some(change => {
    const key = parseKey(change?.key);
    if (!key || (grantsOnly && !key.grants)) return false;
    return !!parseValue(key.kind, change.value)?.once;
  });
}

/** Delete the effect, or turn it off when it belongs to an item, as AC5E does. */
async function useUp(effect) {
  if (effect.parent?.documentName === "Item") await effect.update({ disabled: true });
  else await effect.delete();
}

/** After a roll is configured, use up every "once" effect behind a reason that is still on. */
export async function consumeOnce(rolls) {
  const uuids = new Set();
  for (const roll of rolls ?? []) {
    for (const reason of roll.options?.[MODULE_ID]?.reasons ?? []) {
      if (reason.who === "ac5e" && reason.once && !reason.off && reason.uuid) uuids.add(reason.uuid);
    }
  }
  const forGM = [];
  for (const uuid of uuids) {
    const effect = await fromUuid(uuid);
    if (!effect || !hasOnce(effect)) continue;
    if (effect.isOwner) await useUp(effect);
    else forGM.push(uuid);
  }
  if (forGM.length) await askGM("ac5eOnce", { uuids: forGM });
}

/**
 * GM side. Only effects with a "once" grants. change are touched: a non-grants effect sits on the
 * roller, who owns it, so a request for one is bogus.
 */
async function onGMUseUp(data) {
  if (!ac5eFlagsOn()) return false;
  for (const uuid of Array.isArray(data?.uuids) ? data.uuids.slice(0, 20) : []) {
    if (typeof uuid !== "string") continue;
    const effect = await fromUuid(uuid);
    if (effect?.documentName !== "ActiveEffect" || !hasOnce(effect, { grantsOnly: true })) continue;
    await useUp(effect);
  }
}

/** Register the GM handler. Called during "init". */
export function initAc5eFlags() {
  registerSocketHandler("ac5eOnce", onGMUseUp);
}
