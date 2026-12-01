import { MODULE_ID } from "../constants.js";
import { setting } from "../util.js";
import { deletion } from "../recorder.js";

// Shared by every roll modifier: reading a message's rolls, changing one and saving it.

export const RSR_ID = "rsreforged";

/** Where a message keeps its list of used modifiers. */
export const USED = `flags.${MODULE_ID}.used`;

export function isD20(roll) {
  return roll instanceof CONFIG.Dice.D20Roll;
}

/** A D20Roll whose first term is the d20 itself. */
export function startsWithD20(roll) {
  return isD20(roll) && roll.terms[0]?.faces === 20;
}

function requireD20(roll) {
  if (!startsWithD20(roll)) throw new Error("Not a roll that starts with a d20");
}

/** Did this update change a message's rolls, in message.rolls or RSR's flag? */
export function rollsChanged(changes) {
  return !!changes && ("rolls" in changes || foundry.utils.hasProperty(changes, "flags.rsreforged.rolls"));
}

/** Healing rolls are DamageRolls too. */
export function isDamage(roll) {
  return roll instanceof CONFIG.Dice.DamageRoll;
}

/** A healing or temporary hit point roll. */
export function isHealing(roll) {
  const type = roll?.options?.type;
  return !!type && type in (CONFIG.DND5E.healingTypes ?? {});
}

/** Older RSR layouts keep the rolls in flags.rsreforged.rolls, not message.rolls. */
export function usesRsrFlagRolls(message) {
  if (message.rolls?.some(isD20)) return false;
  return Array.isArray(message.flags?.[RSR_ID]?.rolls);
}

/** The message's rolls from wherever they are stored. */
export function getRolls(message) {
  if (!usesRsrFlagRolls(message)) return Array.from(message.rolls ?? []);
  return message.flags[RSR_ID].rolls
    .map(data => {
      if (data instanceof Roll) return data;
      try {
        return Roll.fromData(data);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/** Messages from before dnd5e 6 kept the roll type in a flag. */
function oldType(message) {
  return message.system?.roll?.type ?? message.flags?.dnd5e?.roll?.type;
}

/** Skill and tool checks count. Initiative doesn't: the combat tracker keeps its own copy. */
export function isAbilityCheck(message) {
  if (message.type === "check") return message.system?.type !== "initiative";
  return ["ability", "skill", "tool"].includes(oldType(message));
}

export function isAttackMessage(message) {
  return message.type === "attack" || oldType(message) === "attack";
}

/** Death saves don't count: dnd5e reads their result when it posts the card. */
export function isSavingThrow(message) {
  if (message.type === "save") return message.system?.type !== "death";
  return oldType(message) === "save";
}

/** Initiative and death saves: dnd5e already acted on the result, so a reroll changes nothing. */
export function isSettledD20(message) {
  if (message.type === "check" && message.system?.type === "initiative") return true;
  return message.type === "save" && message.system?.type === "death";
}

export function isDamageMessage(message) {
  return message.type === "damage" || oldType(message) === "damage";
}

/** The DC or AC a d20 roll was made against (roll.options.target), or null. */
export function rollTarget(roll) {
  const target = roll?.options?.target;
  if (target === undefined || target === null || target === "") return null;
  const number = Number(target);
  return Number.isFinite(number) ? number : null;
}

/** dnd5e's rules setting: "modern" for 2024, "legacy" for 2014. */
export function rulesVersion() {
  return setting("rulesVersion", "dnd5e") === "legacy" ? "legacy" : "modern";
}

/** dnd5e's Attack Roll Visibility: "all", "hideAC" or "none". */
export function attackVisibility() {
  return setting("attackRollVisibility", "dnd5e");
}

/** Can this user see hit or miss on attack cards? dnd5e's own test (AttackMessageData#displayResult). */
export function resultKnown(user = game.user) {
  return user.isGM || attackVisibility() !== "none";
}

/** Can this user see the DC and outcome of a check or save? dnd5e's own test (ChatMessage5e#shouldDisplayChallenge). */
export function challengeKnown(message, user = game.user) {
  if (user.isGM || message.author === user || message.author?.id === user.id) return true;
  // dnd5e's own getter answers for this browser's user
  if (user === game.user && typeof message.shouldDisplayChallenge === "boolean") return message.shouldDisplayChallenge;
  const visibility = setting("challengeVisibility", "dnd5e");
  return visibility === "all" || (visibility === "player" && !message.author?.isGM);
}

/** The DC or AC this user may know, else null, so a hidden result works like a roll with no DC. */
export function shownTarget(message, roll, user = game.user) {
  const known = isAttackMessage(message) ? resultKnown(user) : challengeKnown(message, user);
  return known ? rollTarget(roll) : null;
}

/** Can this user see that the roll already succeeded? A hidden result keeps failure-only buttons, so nothing leaks. */
export function visiblyPassed(message, roll, user = game.user) {
  const target = rollTarget(roll);
  if (target === null) return false;
  if (isAttackMessage(message)) return resultKnown(user) && !misses(roll, target);
  return challengeKnown(message, user) && roll.total >= target;
}

/** Does the roll miss this AC? dnd5e's own test (AttackMessageData#evaluatedTargets). */
export function misses(roll, ac) {
  if (roll?.isCritical) return false;
  return roll.total < ac || roll.isFumble === true;
}

/** A button's source from the document that grants it. */
export function sourceOf(doc, label, extra = {}) {
  return { uuid: doc.uuid, name: doc.name, img: doc.img, label, ...extra };
}

/** What a used marker remembers about dice added to a roll. `source` gives the name and icon. */
export function rolledEntry(id, source, roll, extra = {}) {
  return { id, name: source.name, img: source.img, text: `+${roll.total}`, formula: roll.formula, result: roll.total, ...extra };
}

/** Show a roll in Dice So Nice, but stop waiting after a few seconds: a window that draws no frames never ends the animation. */
export async function showDice(roll, ...args) {
  // A hidden window draws no frames, so show the roll and don't wait.
  if (document.hidden) {
    game.dice3d.showForRoll(roll, ...args)?.catch?.(() => {});
    return;
  }
  let timer;
  const wait = new Promise(resolve => { timer = setTimeout(resolve, 4000); });
  try {
    await Promise.race([game.dice3d.showForRoll(roll, ...args), wait]);
  } finally {
    clearTimeout(timer);
  }
}

/** Roll a formula, label its dice and show Dice So Nice. */
export async function rollBonus(formula, flavor) {
  const roll = await new Roll(formula).evaluate();
  for (const term of roll.terms) term.options.flavor ??= flavor;
  if (game.dice3d) await showDice(roll, game.user, true);
  return roll;
}

/**
 * Set an evaluated save's total (auto-fail, Careful Spell, Sculpt Spells). Sets _total, a Foundry internal: dnd5e's damage
 * tray reads pass or fail from the total, so a flag alone would not halve or zero the damage (REVIEW.md).
 */
export function forceTotal(roll, total) {
  roll._total = total;
}

/**
 * Swap kept dice for new results (Piercer, Empowered Spell). Each old result is marked rerolled with the new one kept after it,
 * then the total is worked out again from the dice by core's Roll#_evaluateTotal(), the internal Roll#evaluate() uses
 * (Foundry v14). `swaps` is a list of { termIndex, resultIndex, value }. Changes `roll` and returns it.
 */
export function swapDieResults(roll, swaps) {
  // Later results first, so earlier indexes stay right
  const order = [...swaps].sort((a, b) => b.termIndex - a.termIndex || b.resultIndex - a.resultIndex);
  for (const { termIndex, resultIndex, value } of order) {
    const results = roll.terms[termIndex].results;
    const old = results[resultIndex];
    old.active = false;
    old.rerolled = true;
    results.splice(resultIndex + 1, 0, { result: value, active: true });
  }
  roll._total = roll._evaluateTotal();
  return roll;
}

/** Join `extra` onto a roll like RSR's Add Bonus. Sets _total and _evaluated (Foundry internals). */
function joinRoll(original, operator, extra, total) {
  const combined = original.constructor.fromTerms([
    ...original.terms.map(term => foundry.utils.deepClone(term)),
    new foundry.dice.terms.OperatorTerm({ operator }),
    ...extra.terms
  ]);
  combined.options = foundry.utils.deepClone(original.options);
  // RSR's saved pre-crit copy would undo the change
  delete combined.options.rsreforgedCriticalBase;
  combined._total = total;
  combined._evaluated = true;
  return combined;
}

// Pending writes per message in this browser
const locks = new Map();

/** Run changes to one message one after another, so two clicks never both start from the same old rolls. */
export function withRollLock(id, fn) {
  const before = locks.get(id) ?? Promise.resolve();
  const run = before.then(fn);
  const tail = run.catch(() => {});
  locks.set(id, tail);
  tail.then(() => { if (locks.get(id) === tail) locks.delete(id); });
  return run;
}

/** Wrap a writer that takes the message first, so it waits its turn for that message. */
const locked = fn => (message, ...args) => withRollLock(message.id, () => fn(message, ...args));

/** RSR's extra d20 (Always Roll Multiple Dice) belongs to the old d20, so a changed d20 drops it. */
function dropAlternates(options) {
  delete options.rsreforgedAlternates;
}

/** Add an evaluated bonus roll onto one roll of a message and save it with a used entry. */
export const addBonusToRoll = locked(async (message, rollIndex, bonus, usedEntry) => {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  rolls[rollIndex] = joinRoll(original, "+", bonus, original.total + bonus.total);
  await saveRolls(message, rolls, usedEntry);
});

/** Take an evaluated die off one roll, no lower than `floor`, recording what undo needs. */
export const subtractFromRoll = locked(async (message, rollIndex, die, usedEntry, { floor = null } = {}) => {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  let total = original.total - die.total;
  if (floor !== null) total = Math.max(floor, total);
  const combined = joinRoll(original, "-", die, total);
  rolls[rollIndex] = combined;

  const entry = {
    ...usedEntry, rollIndex, before: original.toJSON(), after: total, afterFormula: combined.formula,
    removed: original.total - total
  };
  await saveRolls(message, rolls, entry);
  return entry;
});

/** Put one roll back from its saved data and change a used entry, in one update. */
export const restoreRoll = locked(async (message, rollIndex, rollData, entryIndex, changes) => {
  const rolls = getRolls(message);
  rolls[rollIndex] = Roll.fromData(rollData);
  const used = getUsedEntries(message);
  used[entryIndex] = { ...used[entryIndex], ...changes };
  await updateRollMessage(message, { ...rollsUpdate(message, rolls), [USED]: used });
});

/** Halve a damage card, rounded down over the whole card, each damage roll giving up its share. Keeps the old rolls for an undo. */
export const halveDamage = locked(async (message, makeEntry) => {
  const rolls = getRolls(message);
  const indexes = rolls.map((roll, index) => index).filter(index => isDamage(rolls[index]) && !isHealing(rolls[index]));
  const total = indexes.reduce((sum, index) => sum + Math.max(0, rolls[index].total), 0);
  const after = Math.floor(total / 2);
  let left = total - after;
  if (!left) return null;
  const halved = [];
  for (const index of indexes) {
    const original = rolls[index];
    const cut = Math.min(Math.ceil(Math.max(0, original.total) / 2), left);
    if (!cut) continue;
    left -= cut;
    const amount = await new Roll(String(cut)).evaluate();
    const combined = joinRoll(original, "-", amount, original.total - cut);
    rolls[index] = combined;
    halved.push({ index, before: original.toJSON(), after: combined.total, afterFormula: combined.formula });
  }
  const entry = { ...makeEntry({ before: total, after }), halved };
  await saveRolls(message, rolls, entry);
  return entry;
});

/** Put back the rolls halveDamage() changed, only while each is still as it left it. */
export const restoreHalved = locked(async (message, entryIndex, entry) => {
  const rolls = getRolls(message);
  const halved = Array.isArray(entry?.halved) ? entry.halved : [];
  if (!halved.length) return false;
  for (const { index, after, afterFormula } of halved) {
    if (!rolls[index] || rolls[index].total !== after || rolls[index].formula !== afterFormula) return false;
  }
  for (const { index, before } of halved) rolls[index] = Roll.fromData(before);
  const used = getUsedEntries(message);
  used[entryIndex] = { ...used[entryIndex], refunded: true };
  await updateRollMessage(message, { ...rollsUpdate(message, rolls), [USED]: used });
  return true;
});

/** Replace the d20 with a fresh roll, so dnd5e reapplies advantage, Lucky and Reliable Talent. */
export const rerollD20 = locked(async (message, rollIndex, makeEntry, { bonus = null, advantage = false, keepHigher = false } = {}) => {
  const first = getRolls(message)[rollIndex];
  requireD20(first);
  const RollClass = first.constructor;
  const freshOptions = rerollOptions(first, advantage);
  const fresh = new RollClass("1d20", {}, { ...freshOptions, configured: false });
  await fresh.evaluate();
  if (game.dice3d) await showDice(fresh, game.user, true);
  const newDie = fresh.terms[0];

  // Read again after the dice landed: another browser may have changed the roll meanwhile
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  requireD20(original);
  const oldDie = original.terms[0];
  const options = rerollOptions(original, advantage);

  const previous = oldDie.total;
  const result = newDie.total;
  const total = original.total - previous + result + (bonus?.total ?? 0);

  // `keepHigher`: a feature shown on a hidden result that had already passed never makes it worse
  const kept = keepHigher && total < original.total;
  if (!kept) {
    const terms = [newDie, ...original.terms.slice(1)];
    if (bonus) terms.push(new foundry.dice.terms.OperatorTerm({ operator: "+" }), ...bonus.terms);
    const combined = RollClass.fromTerms(terms, options);
    // Foundry internals, as in joinRoll
    combined._total = total;
    combined._evaluated = true;
    rolls[rollIndex] = combined;
  }

  const info = { previous, result, total: kept ? original.total : total, kept };
  await saveRolls(message, rolls, makeEntry(info));
  return info;
});

/** A reroll's options: no RSR copies of the old d20, and Countercharm's Advantage. */
function rerollOptions(original, advantage) {
  const options = foundry.utils.deepClone(original.options);
  // RSR's saved pre-crit copy would bring back the old d20
  delete options.rsreforgedCriticalBase;
  dropAlternates(options);
  if (advantage) {
    // Advantage on the new roll cancels any Disadvantage the save had, even when it already cancelled an Advantage
    const { ADV_MODE } = CONFIG.Dice.D20Roll;
    const disadvantaged = options.advantageMode === ADV_MODE.DISADVANTAGE || options.disadvantage === true;
    options.advantageMode = disadvantaged ? ADV_MODE.NORMAL : ADV_MODE.ADVANTAGE;
  }
  return options;
}

/** Make a failed d20 succeed by adding the gap to the DC as a number term. Keeps the old roll in the entry for an undo. */
export const succeedRoll = locked(async (message, rollIndex, makeEntry, { flavor } = {}) => {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  const dc = rollTarget(original);
  if (!isD20(original) || dc === null || original.total >= dc) throw new Error("Not a failed roll with a DC");
  // A term, since RSR adds its card totals up from the terms. Evaluated, since fromTerms refuses a mix.
  const gap = await new Roll(String(dc - original.total)).evaluate();
  if (flavor) for (const term of gap.terms) term.options.flavor = flavor;
  const combined = joinRoll(original, "+", gap, dc);
  rolls[rollIndex] = combined;
  const entry = { ...makeEntry({ previous: original.total, dc }), rollIndex, before: original.toJSON(), after: dc, afterFormula: combined.formula };
  await saveRolls(message, rolls, entry);
  return entry;
});

/** Turn the kept d20 into a 20 and keep every other term. Sets _total and the term's results, Foundry internals. */
export const setD20 = locked(async (message, rollIndex, value, makeEntry) => {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  requireD20(original);
  const die = original.terms[0];

  const previous = die.total;
  const results = die.results.map(result => ({ ...result }));
  const kept = results.filter(result => result.active !== false);
  // With advantage or disadvantage two dice sit in the term, and the kept one becomes the 20
  for (const result of kept) {
    result.result = value;
    delete result.count;
  }
  const term = die.constructor.fromData({ ...die.toJSON(), results });

  const options = foundry.utils.deepClone(original.options);
  // RSR's saved pre-crit copy would undo the change
  delete options.rsreforgedCriticalBase;
  dropAlternates(options);
  const combined = original.constructor.fromTerms([term, ...original.terms.slice(1)], options);
  const total = original.total - previous + value;
  combined._total = total;
  combined._evaluated = true;
  rolls[rollIndex] = combined;

  const entry = { ...makeEntry({ previous, result: value, total }), rollIndex, before: original.toJSON(), after: total, afterFormula: combined.formula };
  await saveRolls(message, rolls, entry);
  return entry;
});

/** A d20 term's modifiers without the advantage ones. dnd5e 6 marks advantage with adv/dis, older rolls with kh/kl. */
function keptModifiers(die) {
  return (die.modifiers ?? []).filter(m => !/^(adv|dis)\d*$/i.test(m) && !/^k[hl]\d*$/i.test(m));
}

/** Add advantage or disadvantage to a posted d20. Opposite modes cancel and the first d20 stands. */
export const rollModeIntoD20 = locked(async (message, rollIndex, mode, makeEntry) => {
  const first = getRolls(message)[rollIndex];
  requireD20(first);
  const { ADV_MODE } = CONFIG.Dice.D20Roll;
  const wanted = mode > 0 ? ADV_MODE.ADVANTAGE : ADV_MODE.DISADVANTAGE;
  if ((first.options?.advantageMode ?? ADV_MODE.NORMAL) === wanted) return null;

  // A second d20 for a normal roll: RSR's stored extra die when there is one, as its own late advantage does
  let added = null;
  if ((first.options?.advantageMode ?? ADV_MODE.NORMAL) === ADV_MODE.NORMAL) {
    const stored = first.options?.rsreforgedAlternates;
    if (Array.isArray(stored) && stored.length) added = [{ ...stored[0], active: true }];
    else {
      const extra = await new Roll(`1d20${keptModifiers(first.terms[0]).join("")}`).evaluate();
      if (game.dice3d) await showDice(extra, game.user, true);
      added = extra.terms[0].results.map(result => ({ ...result }));
    }
  }

  // Read again after the dice landed: another browser may have changed the roll meanwhile
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  requireD20(original);
  const die = original.terms[0];
  const had = original.options?.advantageMode ?? ADV_MODE.NORMAL;
  if (had === wanted || (had === ADV_MODE.NORMAL && !added)) return null;

  const modifiers = keptModifiers(die);
  const results = die.results.map(result => ({ ...result }));
  const previous = die.total;
  const info = { previous, rolled: null, kept: previous, cancelled: false };
  let newMode;

  if (had === ADV_MODE.NORMAL) {
    info.rolled = added.filter(result => result.active !== false).reduce((sum, result) => sum + (result.count ?? result.result), 0);
    const keepNew = mode < 0 ? info.rolled < previous : info.rolled > previous;
    for (const result of keepNew ? results : added) {
      if (result.active === false) continue;
      result.active = false;
      result.discarded = true;
    }
    results.push(...added);
    modifiers.push(mode < 0 ? "dis" : "adv");
    newMode = wanted;
  } else {
    // The two cancel: the first d20 rolled stands (the owner's rule)
    const firstDie = results.find(result => !result.rerolled);
    for (const result of results) {
      if (result.rerolled) continue;
      result.active = result === firstDie;
      result.discarded = result !== firstDie;
    }
    info.cancelled = true;
    newMode = ADV_MODE.NORMAL;
  }

  const term = die.constructor.fromData({ ...die.toJSON(), modifiers, results });
  term.options.advantageMode = newMode;
  const kept = results.filter(result => result.active !== false).reduce((sum, result) => sum + (result.count ?? result.result), 0);
  const options = foundry.utils.deepClone(original.options);
  delete options.rsreforgedCriticalBase;
  dropAlternates(options);
  options.advantageMode = newMode;
  const combined = original.constructor.fromTerms([term, ...original.terms.slice(1)], options);
  combined._total = original.total - previous + kept;
  combined._evaluated = true;
  rolls[rollIndex] = combined;
  info.kept = kept;
  info.total = combined._total;

  await saveRolls(message, rolls, makeEntry(info));
  return info;
});

/** Add a whole new evaluated roll to a message with a used entry. Extra damage is always its own roll. */
export const addRollToMessage = locked(async (message, roll, usedEntry) => {
  const rolls = getRolls(message);
  rolls.push(roll);
  // Dice So Nice animates rolls added to message.rolls by itself. It doesn't watch RSR's flag.
  if (game.dice3d && usesRsrFlagRolls(message)) await showDice(roll, game.user, true);
  await saveRolls(message, rolls, usedEntry);
  // The skip flag stops Dice So Nice on RSR's quick rolls, so throw only the new roll here
  if (!game.dice3d || !rsrRethrows(message)) return;
  const whisper = message.whisper?.length ? message.whisper : null;
  await showDice(roll, game.user, true, whisper, message.blind ?? false, message.id, message.speaker);
});

/** RSR throws every roll on these again when Dice So Nice reacts to them: quick-roll children and checks with its extra d20. */
function rsrRethrows(message) {
  if (usesRsrFlagRolls(message)) return false;
  const flags = message.flags?.[RSR_ID];
  if (flags?.workflowVersion === 2 && flags.parentId) return true;
  return (message.rolls ?? []).some(roll => roll.options?.rsreforgedAlternates?.length);
}

/** Dice So Nice's skip flag for a message RSR would throw again. It stays on, so no later write wakes it (How and Why 7zn). */
export function quietDice(message) {
  if (!game.dice3d || !rsrRethrows(message) || message.getFlag("dice-so-nice", "skip") === true) return {};
  return { "flags.dice-so-nice.skip": true };
}

/** Every module write to a roll message goes through here, so it never throws the card's dice again. */
export function updateRollMessage(message, data) {
  return message.update({ ...quietDice(message), ...data });
}

/** The update that saves `rolls` wherever the message keeps them. */
export function rollsUpdate(message, rolls) {
  const data = rolls.map(roll => roll.toJSON());
  return usesRsrFlagRolls(message) ? { [`flags.${RSR_ID}.rolls`]: data } : { rolls: data };
}

/** Save changed rolls and add a used entry in one update, so every client redraws the card once. */
export async function saveRolls(message, rolls, usedEntry) {
  await updateRollMessage(message, { ...rollsUpdate(message, rolls), [USED]: [...getUsedEntries(message), usedEntry] });
}

/** Remember a modifier was used without changing the message's rolls. */
export const addUsedEntry = locked(async (message, usedEntry) => {
  await updateRollMessage(message, { [USED]: [...getUsedEntries(message), usedEntry] });
});

/** Change one used entry. `index` is its position in getUsedEntries(). */
export const updateUsedEntry = locked(async (message, index, changes) => {
  const used = getUsedEntries(message);
  if (!used[index]) return;
  used[index] = { ...used[index], ...changes };
  await updateRollMessage(message, { [USED]: used });
});

/* -------------------------------------------- */
/*  Undo (How and Why 8d)                       */
/* -------------------------------------------- */

/** The message's rolls as saved data. */
export function rollsData(message) {
  return getRolls(message).map(roll => roll.toJSON());
}

/** A short fingerprint of saved data, to tell whether a card is still as a click left it. */
export function fingerprint(data) {
  const text = JSON.stringify(data ?? null);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

// Flags of ours that an undo leaves alone: the used list and the applied stamp
const KEPT_FLAGS = ["used", "appliedAt"];

/** Our flags on the message other than the used list, which buttons like the masteries set. */
export function cardFlags(message) {
  const flags = foundry.utils.deepClone(message.flags?.[MODULE_ID] ?? {});
  for (const key of KEPT_FLAGS) delete flags[key];
  return flags;
}

/** The saved targets, whose AC Shield, Parry and Combat Inspiration raise. */
export function cardTargets(message) {
  return foundry.utils.deepClone(message.system?.targets ?? null);
}

/** Is the card's roll list still as the click left it ("after"), already back ("before"), or changed since? */
export function undoRollState(message, undo) {
  if (!undo?.rolls) return "before";
  const now = fingerprint(rollsData(message));
  if (now === undo.before) return "before";
  return now === undo.after ? "after" : "changed";
}

/**
 * Put the card back for the used entry at `index` and mark it and the entries made with it undone, in one update.
 * With `anyOrder`, rolls the click only added are taken out even when later clicks changed the card. Returns "ok",
 * "done" when it was already undone, or "changed" when the card can't go back.
 */
export const restoreUndone = locked(async (message, index, { anyOrder = false } = {}) => {
  const used = getUsedEntries(message);
  const undo = used[index]?.undo;
  if (!undo || undo.done) return "done";

  let rolls = null;
  const state = undoRollState(message, undo);
  if (state === "after") rolls = undo.rolls.map(data => Roll.fromData(data));
  else if (state === "changed") {
    if (!anyOrder || !Array.isArray(undo.added) || !undo.added.length) return "changed";
    const left = rollsData(message).map(data => JSON.stringify(data));
    for (const added of undo.added) {
      const at = left.indexOf(added);
      if (at === -1) return "changed";
      left.splice(at, 1);
    }
    rolls = left.map(text => Roll.fromData(JSON.parse(text)));
  }

  const update = rolls ? rollsUpdate(message, rolls) : {};
  // Our other flags go back only while nothing changed them since
  if (undo.flagsAfter && fingerprint(cardFlags(message)) === undo.flagsAfter) {
    const before = undo.flagsBefore ?? {};
    for (const [key, value] of Object.entries(cardFlags(message))) {
      if (!(key in before)) update[`flags.${MODULE_ID}.${key}`] = deletion();
      else if (JSON.stringify(value) !== JSON.stringify(before[key])) update[`flags.${MODULE_ID}.${key}`] = before[key];
    }
    for (const [key, value] of Object.entries(before)) if (!(key in cardFlags(message))) update[`flags.${MODULE_ID}.${key}`] = value;
  }
  if (undo.targetsBefore && fingerprint(cardTargets(message)) === undo.targetsAfter) update["system.targets"] = undo.targetsBefore;

  const undone = entry => ({ ...entry, id: "undone", undoneId: entry.undoneId ?? entry.id, refunded: true });
  used.forEach((entry, i) => {
    if (i === index) used[i] = { ...undone(entry), undo: { ...undo, done: true } };
    else if (entry.undoWith === index) used[i] = undone(entry);
  });
  await updateRollMessage(message, { ...update, [USED]: used });
  return "ok";
});

/** Every modifier used on this message. Never reorder it: refund buttons store an entry's index. */
export function getUsedEntries(message) {
  const used = message.getFlag(MODULE_ID, "used");
  const list = Array.isArray(used) ? [...used] : [];

  // 0.1.0 stored one "bardicInspiration" flag in place of the list
  const legacy = message.getFlag(MODULE_ID, "bardicInspiration");
  if (legacy && !list.some(entry => entry.id === "bardicInspiration")) {
    list.push({
      id: "bardicInspiration",
      name: legacy.name,
      img: legacy.img,
      text: `+${legacy.result}`,
      formula: legacy.formula,
      result: legacy.result
    });
  }
  return list;
}
