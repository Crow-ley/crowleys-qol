import { MODULE_ID } from "../constants.js";
import { chatLog } from "../util.js";
import { getUsedEntries } from "./rolls.js";

// Saves that decide a used entry on a damage message (maneuvers, Open Hand), so a later reroll can take the outcome back.

/** Usage data for rollSavingThrow(): the save remembers the damage message and entry it decides. */
export function saveLink(flag, damage, index) {
  return { data: { flags: { [MODULE_ID]: { [flag]: { damage: damage.id, index } } } } };
}

/** The newest save linked to this damage message and entry, or undefined. */
export function linkedSave(flag, damage, index) {
  return chatLog().findLast(each => each.getFlag?.(MODULE_ID, flag)?.damage === damage.id && each.getFlag(MODULE_ID, flag).index === index);
}

/** The damage message and entry this save decided, or null: a GM-rolled save by its own link, a card save by its card and saveId. */
export function decidedBy(message, { saveFlag, cardFlag, entryId }) {
  const link = message.author?.isGM ? message.getFlag(MODULE_ID, saveFlag) : null;
  if (link) {
    const damage = game.messages.get(link.damage);
    const entry = damage ? getUsedEntries(damage)[link.index] : null;
    return entry?.id === entryId ? { damage, index: link.index, entry } : null;
  }
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, cardFlag) : null;
  const damage = damageId ? game.messages.get(damageId) : null;
  if (!damage) return null;
  const index = getUsedEntries(damage).findIndex(entry => entry.id === entryId && entry.saveId === message.id);
  return index === -1 ? null : { damage, index, entry: getUsedEntries(damage)[index] };
}
