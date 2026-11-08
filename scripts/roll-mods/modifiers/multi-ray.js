import { MODULE_ID, I18N } from "../../constants.js";
import { rollFromCard } from "../card-rolls.js";

/**
 * MULTIPLE RAYS (Scorching Ray, Magic Missile, Eldritch Blast)
 *
 * These spells make several attacks or darts from one casting, but dnd5e's
 * spell data only has one attack (or one dart's damage). On a plain dnd5e
 * card the Attack button can be clicked again, though nothing counts how
 * many are left. With Ready Set Roll Reforged the button disappears after
 * the first roll, so the only way to roll the next ray was casting again.
 *
 * This puts one button at the bottom of the spell's card with a badge for
 * how many are left. A click rolls the next one (attack and damage, or the
 * dart's damage) without spending anything. Shift-click rolls all that are
 * left at the current target.
 */

/**
 * The spells, by dnd5e identifier, and how many attacks or darts each
 * casting makes. These are the same formulas the Player's Handbook writes
 * in each spell's description. `level` is the level the spell was cast at.
 */
const SPELLS = {
  "scorching-ray": { unit: "Ray", count: ({ level }) => level + 1 },
  "magic-missile": { unit: "Dart", count: ({ level }) => level + 2 },
  "eldritch-blast": { unit: "Beam", count: ({ cantripLevel }) => Math.floor((cantripLevel + 1) / 6) + 1 }
};

/** Cards that are rolling right now, so a redrawn button can't start a second run. */
const BUSY = new Set();

export const multiRay = {
  id: "multiRay",
  rollType: "usage",
  rules: ["modern", "legacy"],

  enabled() {
    return game.settings.get(MODULE_ID, "multiRayEnabled");
  },

  /** The spell, if this card is one of ours and has rays left. */
  findSource(actor, { message }) {
    const state = rayState(message, actor);
    if (!state || state.left < 1) return null;

    const { item, spell, left, total } = state;
    return {
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      uses: left,
      label: game.i18n.format(`${I18N}.MultiRay.Next${spell.unit}`, { name: item.name, left, total })
    };
  },

  /** Roll the next one, or with Shift held every one that is left. */
  async use({ message, actor, event }) {
    if (BUSY.has(message.id)) return;
    BUSY.add(message.id);
    try {
      const all = !!event?.shiftKey;
      // Counted again before every roll, so nothing ever rolls past the total.
      while ((rayState(message, actor)?.left ?? 0) > 0) {
        const rolled = await rollFromCard(message, { event });
        if (!rolled || !all) break;
      }
    } finally {
      BUSY.delete(message.id);
    }
  }
};

/**
 * How many rays this card's casting made and how many are left.
 * @returns {{ item: Item, spell: object, total: number, left: number }|null}
 */
function rayState(message, actor) {
  if (message.type !== "usage") return null;
  // The scaled copy knows the slot level the spell was cast with.
  const item = message.getAssociatedItem?.({ scaled: true });
  if (item?.type !== "spell") return null;
  const spell = SPELLS[item.identifier];
  if (!spell) return null;

  const total = spell.count({
    level: item.getRollData().item.level,
    cantripLevel: actor.system.cantripLevel?.(item) ?? actor.system.details?.level ?? 0
  });

  // Every roll made from this card, by anyone, counts: the first one rolled
  // when the spell was cast, rolls from dnd5e's own buttons, and ours.
  const activity = message.getAssociatedActivity?.();
  const kind = activity?.type === "attack" ? "attack" : "damage";
  const done = message.getAssociatedRolls?.(kind)?.length ?? 0;
  return { item, spell, total, left: Math.max(total - done, 0) };
}
