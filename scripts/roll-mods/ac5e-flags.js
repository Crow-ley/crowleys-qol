import { MODULE_ID } from "../constants.js";
import { askGM, registerSocketHandler } from "../socket.js";

/**
 * AC5E FLAGS (0.8.0)
 *
 * DDB Importer writes some of its Active Effects for Automated Conditions 5e
 * (AC5E): a change whose key is a flag like
 *   flags.automated-conditions-5e.attack.disadvantage
 *   flags.automated-conditions-5e.grants.attack.advantage
 * and whose value says when it applies. AC5E runs those values as code. We
 * don't run any code. We read only the plain ones and turn them into reasons
 * for the advantage engine (advantage.js), so a world can work without AC5E.
 *
 * The key is flags.automated-conditions-5e.[grants.]<roll>.<kind>:
 *   roll   attack, save, check (ability checks, skills, tools) or damage.
 *   kind   advantage, disadvantage, bonus or criticalThreshold.
 *   grants On the target: it applies to rolls made against that creature.
 *          Only attack and damage, and only with exactly one target.
 * AC5E also accepts the short prefix flags.ac5e., so we do too.
 *
 * The value is split on ";" like AC5E does. What we accept:
 *   1, true (or nothing)   The condition. Any other condition, like
 *                          "isSpell" or "distance <= 5", means the change is
 *                          skipped, since only code could decide it.
 *   bonus=<formula>        For bonus: plain dice and numbers like -1d4 or
 *                          1d8[radiant], checked with Roll.validate.
 *   set=<number>           For criticalThreshold: a hit is critical on this
 *                          number or higher on the d20.
 *   once                   The effect is used up by the first roll it
 *                          applies to: deleted, or turned off when it comes
 *                          from an item, the same as AC5E does.
 * Any other keyword (optin, oncePerTurn, usesCount=, description=, ...)
 * means the change is skipped.
 *
 * While AC5E itself is active, nothing here runs: AC5E applies these flags
 * already, and a bonus would be added twice.
 */

const AC5E_ID = "automated-conditions-5e";
const PREFIXES = [`flags.${AC5E_ID}.`, "flags.ac5e."];
const ROLLS = new Set(["attack", "save", "check", "damage"]);
const KINDS = { advantage: "advantage", disadvantage: "disadvantage", bonus: "bonus", criticalthreshold: "criticalThreshold" };

/** Is the setting on, and AC5E itself not running? */
export function ac5eFlagsOn() {
  if (!game.settings.get(MODULE_ID, "ac5eFlags")) return false;
  return !game.modules.get(AC5E_ID)?.active;
}

/**
 * Read an AC5E change key.
 * @returns {{ grants: boolean, roll: string, kind: string }|null}
 */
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

/**
 * A plain dice formula, or null. Only digits, d, + - * / ( ) and spaces,
 * plus flavour in square brackets like [radiant]. No @ references, no
 * functions, no words. Roll.validate then checks Foundry can read it.
 */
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

/**
 * Read an AC5E change value for one kind. Never runs it.
 * @returns {{ once: boolean, formula?: string, threshold?: number }|null}
 *   null when the value has anything we don't understand.
 */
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
  // The condition: nothing, true or a number other than 0. "0" and "false"
  // switch the change off, and anything else is code.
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

/**
 * Every AC5E change on the actor's active effects that we can read.
 * @returns {{ effect: ActiveEffect, key: object, value: object }[]}
 */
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
 * Reasons for one roll from AC5E flags. A reason is
 *   { key: "ac5e", who: "ac5e", kind, mode, source, uuid, grants?, target?,
 *     part?, threshold?, once? }
 *   kind       advantage, disadvantage, bonus or criticalThreshold.
 *   mode       1, -1, or 0 for a bonus or threshold.
 *   source     The effect's name, for the chip. (Not "effect": Sap and Vex
 *              use that for a uuid the attack deletes.)
 *   uuid       The effect's uuid, for "once" and for telling reasons apart.
 *   grants     True when the effect is on the target.
 *   part       A bonus's formula, added to the roll.
 *   threshold  The critical threshold.
 * @param {string} roll            attack, save, check or damage.
 * @param {Actor} actor            The creature rolling.
 * @param {TokenDocument|null} target  The one target, for grants.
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
  // grants.save and grants.check would need to know who called for the
  // roll, which a plain save or check doesn't say. Left out.
  if (target?.actor && target.actor !== actor && (roll === "attack" || roll === "damage")) {
    for (const change of readableChanges(target.actor)) add(change, true);
  }
  return reasons;
}

/* -------------------------------------------- */
/*  "once": using the effect up                 */
/* -------------------------------------------- */

/**
 * Does this effect have an AC5E change with "once" that we read? With
 * `grantsOnly`, only a grants. change counts: those are the only ones a
 * player legitimately asks the GM to use up, since a non-grants effect
 * sits on the roller, who owns it.
 */
function hasOnce(effect, { grantsOnly = false } = {}) {
  return changesOf(effect).some(change => {
    const key = parseKey(change?.key);
    if (!key || (grantsOnly && !key.grants)) return false;
    return !!parseValue(key.kind, change.value)?.once;
  });
}

/** Delete the effect, or turn it off when it belongs to an item (like AC5E). */
async function useUp(effect) {
  if (effect.parent?.documentName === "Item") await effect.update({ disabled: true });
  else await effect.delete();
}

/**
 * After a roll is configured, use up every "once" effect behind a reason
 * that wasn't clicked off. The roller can change effects on actors they own.
 * Effects on a target they don't own go to the GM's client.
 */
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
 * GM side of consumeOnce. The request only names effects, so only ones that
 * really carry a "once" grants. change are touched: effects made to be used
 * up by an attack against their holder. Nothing else can be removed this way.
 */
async function onGMUseUp(data) {
  for (const uuid of Array.isArray(data?.uuids) ? data.uuids.slice(0, 20) : []) {
    if (typeof uuid !== "string") continue;
    const effect = await fromUuid(uuid);
    if (effect?.documentName !== "ActiveEffect" || !hasOnce(effect, { grantsOnly: true })) continue;
    await useUp(effect);
  }
}

/** Register the GM socket handler. Called during "init". */
export function initAc5eFlags() {
  registerSocketHandler("ac5eOnce", onGMUseUp);
}
