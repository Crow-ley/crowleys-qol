import { MODULE_ID } from "../constants.js";

/**
 * ROLL HELPERS
 *
 * Small tools every roll modifier shares: finding a message's rolls,
 * adding a bonus to one of them, and saving the result.
 */

/** Ready Set Roll Reforged's module id. */
export const RSR_ID = "rsreforged";

/** Is this one of dnd5e's d20 rolls (attack, save, check, skill, tool)? */
export function isD20(roll) {
  return roll instanceof CONFIG.Dice.D20Roll;
}

/** Is this one of dnd5e's damage (or healing) rolls? */
export function isDamage(roll) {
  return roll instanceof CONFIG.Dice.DamageRoll;
}

/**
 * On older RSR card layouts, RSR keeps the real rolls in
 * flags.rsreforged.rolls instead of message.rolls. On dnd5e 6 cards it
 * uses message.rolls like everyone else. This tells the two apart.
 */
export function usesRsrFlagRolls(message) {
  if (message.rolls?.some(isD20)) return false;
  return Array.isArray(message.flags?.[RSR_ID]?.rolls);
}

/** Get the message's rolls from wherever they are stored. */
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

/**
 * Is this message an ability check? Skill and tool checks count, initiative
 * doesn't (changing it in chat wouldn't change the combat tracker).
 * dnd5e 6 gives check messages the type "check". Older messages kept the
 * roll type in flags.dnd5e.roll.type instead.
 */
export function isAbilityCheck(message) {
  if (message.type === "check") return message.system?.type !== "initiative";
  const type = message.system?.roll?.type ?? message.flags?.dnd5e?.roll?.type;
  return ["ability", "skill", "tool"].includes(type);
}

/**
 * Is this message an attack roll? dnd5e 6 gives attack messages the type
 * "attack". Older messages kept the roll type in flags.dnd5e.roll.type.
 */
export function isAttackMessage(message) {
  if (message.type === "attack") return true;
  const type = message.system?.roll?.type ?? message.flags?.dnd5e?.roll?.type;
  return type === "attack";
}

/**
 * Is this message a saving throw? Death saves don't count: dnd5e reads their
 * result when it posts the card (hit points, the death save tally), so
 * changing the roll in chat afterwards wouldn't change the outcome.
 * dnd5e 6 gives save messages the type "save". Older messages kept the roll
 * type in flags.dnd5e.roll.type instead.
 */
export function isSavingThrow(message) {
  if (message.type === "save") return message.system?.type !== "death";
  const type = message.system?.roll?.type ?? message.flags?.dnd5e?.roll?.type;
  return type === "save";
}

/**
 * Is this message a d20 whose result dnd5e has already acted on? That is
 * initiative (the combat tracker keeps its own copy) and death saves.
 * Rerolling those in chat wouldn't change the outcome.
 */
export function isSettledD20(message) {
  if (message.type === "check" && message.system?.type === "initiative") return true;
  return message.type === "save" && message.system?.type === "death";
}

/**
 * Is this message a damage roll (not healing)?
 * dnd5e 6 gives damage messages the type "damage". Older messages kept the
 * roll type in flags.dnd5e.roll.type instead.
 */
export function isDamageMessage(message) {
  if (message.type === "damage") return true;
  const type = message.system?.roll?.type ?? message.flags?.dnd5e?.roll?.type;
  return type === "damage";
}

/**
 * The DC a d20 roll was made against, or null if it has none.
 * dnd5e keeps it in roll.options.target and uses it to colour the total
 * green or red.
 * @returns {number|null}
 */
export function rollTarget(roll) {
  const target = roll?.options?.target;
  if (target === undefined || target === null || target === "") return null;
  const number = Number(target);
  return Number.isFinite(number) ? number : null;
}

/**
 * Which rules the world uses. dnd5e stores this as its own world setting:
 * "modern" for 2024 and "legacy" for 2014.
 * @returns {"modern"|"legacy"}
 */
export function rulesVersion() {
  try {
    return game.settings.get("dnd5e", "rulesVersion") === "legacy" ? "legacy" : "modern";
  } catch {
    return "modern";
  }
}

/**
 * Roll a formula on its own, label its dice, and show Dice So Nice if active.
 * @param {string} formula  Like "1d8".
 * @param {string} flavor   Label shown next to the dice in the breakdown.
 * @returns {Promise<Roll>}
 */
export async function rollBonus(formula, flavor) {
  const roll = await new Roll(formula).evaluate();
  for (const term of roll.terms) term.options.flavor ??= flavor;
  if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
  return roll;
}

/**
 * Add a rolled bonus onto one roll in a chat message and save it, together
 * with a record of what was used so the card can show it afterwards.
 *
 * @param {ChatMessage} message
 * @param {number} rollIndex  Which roll in the message to change.
 * @param {Roll} bonus        An evaluated roll to add on.
 * @param {object} usedEntry  What to remember, see engine.js "used markers".
 */
export async function addBonusToRoll(message, rollIndex, bonus, usedEntry) {
  // Build a new roll: the old roll's pieces + "+" + the bonus.
  // Using the old roll's own class (D20Roll) and options keeps the
  // success/failure colouring, advantage info, crit ranges, etc.
  // This is the same pattern RSR uses for its own "Add Bonus" button.
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  const RollClass = original.constructor;

  const combined = RollClass.fromTerms([
    ...original.terms.map(term => foundry.utils.deepClone(term)),
    new foundry.dice.terms.OperatorTerm({ operator: "+" }),
    ...bonus.terms
  ]);
  combined.options = foundry.utils.deepClone(original.options);
  delete combined.options.rsreforgedCriticalBase; // RSR's saved pre-crit copy would drop our bonus
  combined._total = original.total + bonus.total;
  combined._evaluated = true;
  rolls[rollIndex] = combined;

  await saveRolls(message, rolls, usedEntry);
}

/**
 * Take a rolled die off one roll in a chat message and save it, the reverse
 * of addBonusToRoll. Used by Cutting Words (0.9.0). The new roll reads
 * "<old formula> - 1d8" in the breakdown.
 *
 * Touches roll internals like addBonusToRoll: `_total` and `_evaluated` are
 * set by hand, since Roll has no public way to add a term to a finished roll.
 *
 * The saved entry also gets what an undo needs: `rollIndex`, `before` (the
 * roll as it was, as data), `after` and `afterFormula` (its new total and
 * formula, to tell whether anything changed it since) and `removed` (how
 * much the total really dropped, less than the die when `floor` stopped it).
 *
 * @param {ChatMessage} message
 * @param {number} rollIndex  Which roll in the message to change.
 * @param {Roll} die          An evaluated roll to subtract.
 * @param {object} usedEntry  What to remember, see engine.js "used markers".
 * @param {object} [options]
 * @param {number|null} [options.floor]  Lowest the total may go, like 0 for damage.
 * @returns {Promise<object>}  The entry as saved.
 */
export async function subtractFromRoll(message, rollIndex, die, usedEntry, { floor = null } = {}) {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  const RollClass = original.constructor;

  const combined = RollClass.fromTerms([
    ...original.terms.map(term => foundry.utils.deepClone(term)),
    new foundry.dice.terms.OperatorTerm({ operator: "-" }),
    ...die.terms
  ]);
  combined.options = foundry.utils.deepClone(original.options);
  delete combined.options.rsreforgedCriticalBase; // RSR's saved pre-crit copy would bring back the old total
  let total = original.total - die.total;
  if (floor !== null) total = Math.max(floor, total);
  combined._total = total;
  combined._evaluated = true;
  rolls[rollIndex] = combined;

  const entry = {
    ...usedEntry, rollIndex, before: original.toJSON(), after: total, afterFormula: combined.formula,
    removed: original.total - total
  };
  await saveRolls(message, rolls, entry);
  return entry;
}

/**
 * Put one roll back the way it was (from its saved data) and change a used
 * entry, in one update. The undo of subtractFromRoll.
 * @param {ChatMessage} message
 * @param {number} rollIndex
 * @param {object} rollData    The roll as data, from roll.toJSON().
 * @param {number} entryIndex  The entry's position in getUsedEntries().
 * @param {object} changes     Merged into that entry, like { refunded: true }.
 */
export async function restoreRoll(message, rollIndex, rollData, entryIndex, changes) {
  const rolls = getRolls(message);
  rolls[rollIndex] = Roll.fromData(rollData);
  const used = getUsedEntries(message);
  used[entryIndex] = { ...used[entryIndex], ...changes };

  const update = { [`flags.${MODULE_ID}.used`]: used };
  const serialized = rolls.map(roll => roll.toJSON());
  if (usesRsrFlagRolls(message)) update[`flags.${RSR_ID}.rolls`] = serialized;
  else update.rolls = serialized;
  await message.update(update);
}

/**
 * Replace the d20 of one roll in a chat message with a new d20 and save it.
 * Everything else in the roll stays: modifiers, bonuses added earlier, and
 * the roll's options (the DC, so the card still turns green or red).
 * Used by abilities that reroll instead of adding a bonus, like Indomitable
 * and Heroic Inspiration.
 *
 * The new d20 is rolled the way dnd5e configured the original: a fresh
 * D20Roll built from the original's options, so advantage, disadvantage,
 * Elven Accuracy, Halfling Lucky and Reliable Talent all apply again.
 * That keeps the advantage mode and nothing else from the first roll.
 *
 * Touches roll internals, like addBonusToRoll does: the finished roll's
 * `_total` and `_evaluated` are set by hand because Roll has no public way to
 * swap one term and keep the rest.
 *
 * @param {ChatMessage} message
 * @param {number} rollIndex   Which roll in the message to change.
 * @param {function(object): object} makeEntry
 *        Builds the used entry (see engine.js "used markers") once the new
 *        d20 is known. It gets { previous, result, total }: the old d20, the
 *        new d20 and the new total.
 * @param {object} [options]
 * @param {Roll} [options.bonus]  An evaluated roll to add after rerolling,
 *        like Indomitable's Fighter level.
 * @returns {Promise<{previous: number, result: number, total: number}>}
 */
export async function rerollD20(message, rollIndex, makeEntry, { bonus = null } = {}) {
  const rolls = getRolls(message);
  const original = rolls[rollIndex];
  const RollClass = original.constructor;
  const oldDie = original.terms[0];
  if (!isD20(original) || oldDie?.faces !== 20) throw new Error("Not a roll that starts with a d20");

  const options = foundry.utils.deepClone(original.options);
  delete options.rsreforgedCriticalBase; // RSR's saved pre-crit copy would bring back the old d20

  // A fresh d20, configured by dnd5e from the original's options.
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
  combined._total = total;
  combined._evaluated = true;
  rolls[rollIndex] = combined;

  const info = { previous, result, total };
  await saveRolls(message, rolls, makeEntry(info));
  return info;
}

/**
 * Add advantage (1) or disadvantage (-1) to a posted d20 roll and save it (0.9.9).
 * A normal roll gets a second d20; with the opposite mode already on, the two cancel and the first d20 stands.
 * Sets `_total` and `_evaluated` by hand, like rerollD20.
 * @param {ChatMessage} message
 * @param {number} rollIndex
 * @param {1|-1} mode
 * @param {function(object): object} makeEntry  Gets { previous, rolled, kept, cancelled }.
 * @returns {Promise<object|null>}  That info, or null when the roll already had this mode.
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
    info.kept = keepNew ? info.rolled : previous;
    newMode = wanted;
  } else {
    // Advantage and disadvantage cancel: the first d20 rolled stands (the owner's rule)
    const first = results.find(result => !result.rerolled);
    for (const result of results) {
      if (result.rerolled) continue;
      result.active = result === first;
      result.discarded = result !== first;
    }
    info.kept = first?.result ?? previous;
    info.cancelled = true;
    newMode = ADV_MODE.NORMAL;
  }

  const term = die.constructor.fromData({ ...die.toJSON(), modifiers, results });
  term.options.advantageMode = newMode;
  const kept = results.filter(result => result.active !== false).reduce((sum, result) => sum + (result.count ?? result.result), 0);
  const options = foundry.utils.deepClone(original.options);
  delete options.rsreforgedCriticalBase; // RSR's saved copy would bring back the old d20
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

/**
 * Add a whole new roll to a chat message and save it, with a record of what
 * was used. Used for extra damage: dnd5e totals every damage roll in the
 * message, and applies each one by its own damage type.
 *
 * @param {ChatMessage} message
 * @param {Roll} roll         An evaluated roll to add.
 * @param {object} usedEntry  What to remember, see engine.js "used markers".
 */
export async function addRollToMessage(message, roll, usedEntry) {
  const rolls = getRolls(message);
  rolls.push(roll);
  // Dice So Nice 6 animates any roll added to a message's `rolls` by itself,
  // on every client and with the message's own visibility. Throwing the dice
  // here as well showed them twice. Older RSR layouts keep rolls in a flag,
  // which DSN doesn't watch, so those still get our throw.
  if (game.dice3d && usesRsrFlagRolls(message)) await game.dice3d.showForRoll(roll, game.user, true);
  // RSR's DSN hook throws every roll of a quick-roll child again, so skip DSN and throw only this one (0.9.13)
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

/**
 * Save changed rolls back to wherever the message keeps them, and add an
 * entry to the message's list of used modifiers. One update, so every
 * connected player redraws the card once with both changes.
 */
export async function saveRolls(message, rolls, usedEntry, extra = {}) {
  const serialized = rolls.map(roll => roll.toJSON());
  const used = [...getUsedEntries(message), usedEntry];

  const update = { ...extra, [`flags.${MODULE_ID}.used`]: used };
  if (usesRsrFlagRolls(message)) update[`flags.${RSR_ID}.rolls`] = serialized;
  else update.rolls = serialized;
  await message.update(update);
}

/**
 * Remember that a modifier was used on a message without changing its rolls,
 * for abilities that make new rolls elsewhere (like a Chromatic Orb leap).
 */
export async function addUsedEntry(message, usedEntry) {
  const used = [...getUsedEntries(message), usedEntry];
  await message.update({ [`flags.${MODULE_ID}.used`]: used });
}

/**
 * Change one entry in the message's list of used modifiers, for example to
 * mark a refund. `index` is the entry's position in getUsedEntries().
 */
export async function updateUsedEntry(message, index, changes) {
  const used = getUsedEntries(message);
  if (!used[index]) return;
  used[index] = { ...used[index], ...changes };
  await message.update({ [`flags.${MODULE_ID}.used`]: used });
}

/**
 * Every modifier already used on this message.
 * Messages from version 0.1.0 stored a single "bardicInspiration" flag
 * instead of a list, so read that too and treat it as one entry.
 * @returns {object[]}
 */
export function getUsedEntries(message) {
  const used = message.getFlag(MODULE_ID, "used");
  const list = Array.isArray(used) ? [...used] : [];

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
