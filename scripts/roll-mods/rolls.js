import { MODULE_ID } from "../constants.js";
import { setting } from "../util.js";

// Shared by every roll modifier: reading a message's rolls, changing one and saving it.

/** Ready Set Roll Reforged's module id. */
export const RSR_ID = "rsreforged";

/** Where a message keeps its list of used modifiers. */
export const USED = `flags.${MODULE_ID}.used`;

export function isD20(roll) {
  return roll instanceof CONFIG.Dice.D20Roll;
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

/** Roll a formula, label its dice and show Dice So Nice. */
export async function rollBonus(formula, flavor) {
  const roll = await new Roll(formula).evaluate();
  for (const term of roll.terms) term.options.flavor ??= flavor;
  if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
  return roll;
}

/**
 * `original` with `extra` joined on, the pattern RSR's Add Bonus uses. Keeping the roll's class and
 * options keeps the DC colouring and crit range. Sets _total and _evaluated by hand (Foundry internals).
 */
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

/** Add an evaluated bonus roll onto one roll of a message and save it with a used entry. */
export async function addBonusToRoll(message, rollIndex, bonus, usedEntry) {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  rolls[rollIndex] = joinRoll(original, "+", bonus, original.total + bonus.total);
  await saveRolls(message, rolls, usedEntry);
}

/**
 * Take an evaluated die off one roll and save it. `floor` is the lowest the total may go.
 * The saved entry gets what an undo needs: rollIndex, before, after, afterFormula and removed.
 */
export async function subtractFromRoll(message, rollIndex, die, usedEntry, { floor = null } = {}) {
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
}

/** Put one roll back from its saved data and change a used entry, in one update. */
export async function restoreRoll(message, rollIndex, rollData, entryIndex, changes) {
  const rolls = getRolls(message);
  rolls[rollIndex] = Roll.fromData(rollData);
  const used = getUsedEntries(message);
  used[entryIndex] = { ...used[entryIndex], ...changes };
  await message.update({ ...rollsUpdate(message, rolls), [USED]: used });
}

/**
 * Replace the d20 of one roll with a new one and save it. The fresh D20Roll is built from the
 * original's options, so dnd5e applies advantage, Halfling Lucky and Reliable Talent again.
 * `makeEntry({ previous, result, total })` builds the used entry. `bonus` is added after the reroll.
 */
export async function rerollD20(message, rollIndex, makeEntry, { bonus = null } = {}) {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  const RollClass = original.constructor;
  const oldDie = original.terms[0];
  if (!isD20(original) || oldDie?.faces !== 20) throw new Error("Not a roll that starts with a d20");

  const options = foundry.utils.deepClone(original.options);
  // RSR's saved pre-crit copy would bring back the old d20
  delete options.rsreforgedCriticalBase;

  const fresh = new RollClass("1d20", {}, { ...options, configured: false });
  await fresh.evaluate();
  if (game.dice3d) await game.dice3d.showForRoll(fresh, game.user, true);
  const newDie = fresh.terms[0];

  const previous = oldDie.total;
  const result = newDie.total;
  const total = original.total - previous + result + (bonus?.total ?? 0);

  const terms = [newDie, ...original.terms.slice(1)];
  if (bonus) terms.push(new foundry.dice.terms.OperatorTerm({ operator: "+" }), ...bonus.terms);
  const combined = RollClass.fromTerms(terms, options);
  // Foundry internals, as in joinRoll
  combined._total = total;
  combined._evaluated = true;
  rolls[rollIndex] = combined;

  const info = { previous, result, total };
  await saveRolls(message, rolls, makeEntry(info));
  return info;
}

/**
 * Add advantage (1) or disadvantage (-1) to a posted d20 roll and save it. A normal roll gets a
 * second d20. With the opposite mode already on, the two cancel and the first d20 stands.
 * `makeEntry({ previous, rolled, kept, cancelled })` builds the used entry.
 * Returns that info, or null when the roll already had this mode.
 */
export async function rollModeIntoD20(message, rollIndex, mode, makeEntry) {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  const die = original?.terms?.[0];
  if (!isD20(original) || die?.faces !== 20) throw new Error("Not a roll that starts with a d20");
  const { ADV_MODE } = CONFIG.Dice.D20Roll;
  const had = original.options?.advantageMode ?? ADV_MODE.NORMAL;
  const wanted = mode > 0 ? ADV_MODE.ADVANTAGE : ADV_MODE.DISADVANTAGE;
  if (had === wanted) return null;

  // dnd5e 6 marks advantage with its own adv/dis modifiers, older rolls with kh/kl
  const modifiers = (die.modifiers ?? []).filter(m => !/^(adv|dis)\d*$/i.test(m) && !/^k[hl]\d*$/i.test(m));
  const results = die.results.map(result => ({ ...result }));
  const previous = die.total;
  const info = { previous, rolled: null, kept: previous, cancelled: false };
  let newMode;

  if (had === ADV_MODE.NORMAL) {
    const extra = await new Roll(`1d20${modifiers.join("")}`).evaluate();
    if (game.dice3d) await game.dice3d.showForRoll(extra, game.user, true);
    const added = extra.terms[0].results.map(result => ({ ...result }));
    info.rolled = extra.terms[0].total;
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
    const first = results.find(result => !result.rerolled);
    for (const result of results) {
      if (result.rerolled) continue;
      result.active = result === first;
      result.discarded = result !== first;
    }
    info.cancelled = true;
    newMode = ADV_MODE.NORMAL;
  }

  const term = die.constructor.fromData({ ...die.toJSON(), modifiers, results });
  term.options.advantageMode = newMode;
  const kept = results.filter(result => result.active !== false).reduce((sum, result) => sum + (result.count ?? result.result), 0);
  const options = foundry.utils.deepClone(original.options);
  delete options.rsreforgedCriticalBase;
  options.advantageMode = newMode;
  const combined = original.constructor.fromTerms([term, ...original.terms.slice(1)], options);
  combined._total = original.total - previous + kept;
  combined._evaluated = true;
  rolls[rollIndex] = combined;
  info.kept = kept;
  info.total = combined._total;

  await saveRolls(message, rolls, makeEntry(info));
  return info;
}

/** Add a whole new evaluated roll to a message with a used entry. Extra damage is always its own roll. */
export async function addRollToMessage(message, roll, usedEntry) {
  const rolls = getRolls(message);
  rolls.push(roll);
  // Dice So Nice animates rolls added to message.rolls by itself. It doesn't watch RSR's flag.
  if (game.dice3d && usesRsrFlagRolls(message)) await game.dice3d.showForRoll(roll, game.user, true);
  // RSR's DSN hook throws every roll of a quick-roll child again, so skip DSN and throw only this one
  const skipDsn = !!game.dice3d && rsrWorkflowChild(message) && !message.getFlag("dice-so-nice", "skip");
  await saveRolls(message, rolls, usedEntry, skipDsn ? { "flags.dice-so-nice.skip": true } : {});
  if (!skipDsn) return;
  try {
    const whisper = message.whisper?.length ? message.whisper : null;
    await game.dice3d.showForRoll(roll, game.user, true, whisper, message.blind ?? false, message.id, message.speaker);
  } finally {
    await message.update({ "flags.dice-so-nice.skip": false });
  }
}

/** A damage or attack message from RSR's dnd5e 6 quick-roll workflow. */
function rsrWorkflowChild(message) {
  const flags = message.flags?.[RSR_ID];
  return flags?.workflowVersion === 2 && !!flags.parentId && !usesRsrFlagRolls(message);
}

/** The update that saves `rolls` wherever the message keeps them. */
export function rollsUpdate(message, rolls) {
  const data = rolls.map(roll => roll.toJSON());
  return usesRsrFlagRolls(message) ? { [`flags.${RSR_ID}.rolls`]: data } : { rolls: data };
}

/** Save changed rolls and add a used entry in one update, so every client redraws the card once. */
export async function saveRolls(message, rolls, usedEntry, extra = {}) {
  await message.update({ ...extra, ...rollsUpdate(message, rolls), [USED]: [...getUsedEntries(message), usedEntry] });
}

/** Remember a modifier was used without changing the message's rolls. */
export async function addUsedEntry(message, usedEntry) {
  await message.update({ [USED]: [...getUsedEntries(message), usedEntry] });
}

/** Change one used entry. `index` is its position in getUsedEntries(). */
export async function updateUsedEntry(message, index, changes) {
  const used = getUsedEntries(message);
  if (!used[index]) return;
  used[index] = { ...used[index], ...changes };
  await message.update({ [USED]: used });
}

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
