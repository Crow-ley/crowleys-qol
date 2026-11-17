import { I18N } from "../constants.js";

// Working out which die an ability uses.

const DIE_ONLY = /^\s*(\d*)d(4|6|8|10|12|20)\s*$/i;
const DIE_IN_TEXT = /\b(\d*d(?:4|6|8|10|12|20))\b/i;

/** "d8" or "1d8" becomes "1d8". Anything else is null. */
export function normalizeDie(value) {
  if (typeof value !== "string") return null;
  const match = value.match(DIE_ONLY);
  if (!match) return null;
  return `${match[1] || 1}d${match[2]}`;
}

/** Look through a flags object, a few levels deep, for a die formula. */
export function searchFlagsForDie(flags, depth = 0) {
  if (!flags || typeof flags !== "object" || depth > 3) return null;
  for (const value of Object.values(flags)) {
    const found = normalizeDie(value) ?? searchFlagsForDie(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** A die written in plain text, like "Roll a d8 and add it". */
export function dieFromText(text) {
  if (typeof text !== "string") return null;
  return normalizeDie(text.match(DIE_IN_TEXT)?.[1]);
}

/**
 * A class scale value whose name contains `keyword` (actor.system.scale.<class>.<name>).
 * `single` reads one die of a value like the Battle Master's 4d8.
 */
export function dieFromScale(actor, keyword, { single = false } = {}) {
  const scale = actor?.system?.scale;
  if (!scale) return null;
  for (const values of Object.values(scale)) {
    for (const [key, value] of Object.entries(values ?? {})) {
      if (!key.toLowerCase().includes(keyword)) continue;
      const formula = single
        ? normalizeDie(value?.die)
        : normalizeDie(value?.formula) ?? normalizeDie(value?.die);
      if (formula) return formula;
    }
  }
  return null;
}

/** Last resort: ask the player which die. Returns a formula like "1d8", or null if closed. */
export async function promptForDie(title, dice = ["d6", "d8", "d10", "d12"]) {
  const { DialogV2 } = foundry.applications.api;
  const choice = await DialogV2.wait({
    window: { title },
    content: `<p>${game.i18n.localize(`${I18N}.RollMods.PromptDie`)}</p>`,
    buttons: dice.map((die, i) => ({ action: die, label: die, default: i === 0 })),
    rejectClose: false
  });
  return normalizeDie(choice);
}
