import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { sourceOf } from "../rolls.js";
import { rollFromCard } from "../card-rolls.js";

// Multiple rays (Scorching Ray, Magic Missile, Eldritch Blast): one button at the bottom of the
// spell's card with a badge for how many are left. RSR hides dnd5e's own Attack button after the
// first roll. A click rolls the next one and spends nothing. Shift-click rolls all that are left.

/** By dnd5e identifier: how many attacks or darts one casting makes, from the PHB descriptions. */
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
  enabled: () => setting("multiRayEnabled"),

  findSource(actor, { message }) {
    const state = rayState(message, actor);
    if (!state || state.left < 1) return null;
    const { item, spell, left, total } = state;
    return sourceOf(item, game.i18n.format(`${I18N}.MultiRay.Next${spell.unit}`, { name: item.name, left, total }), { uses: left });
  },

  async use({ message, actor, event }) {
    if (BUSY.has(message.id)) return;
    BUSY.add(message.id);
    try {
      const all = !!event?.shiftKey;
      // Counted again before every roll, so nothing rolls past the total
      while ((rayState(message, actor)?.left ?? 0) > 0) {
        const rolled = await rollFromCard(message, { event });
        if (!rolled || !all) break;
      }
    } finally {
      BUSY.delete(message.id);
    }
  }
};

/** How many rays this card's casting made and how many are left: { item, spell, total, left }, or null. */
function rayState(message, actor) {
  if (message.type !== "usage") return null;
  // The scaled copy knows the slot level the spell was cast with
  const item = message.getAssociatedItem?.({ scaled: true });
  if (item?.type !== "spell") return null;
  const spell = SPELLS[item.identifier];
  if (!spell) return null;

  const total = spell.count({
    level: item.getRollData().item.level,
    cantripLevel: actor.system.cantripLevel?.(item) ?? actor.system.details?.level ?? 0
  });

  // Every roll made from this card counts, whoever made it
  const kind = message.getAssociatedActivity?.()?.type === "attack" ? "attack" : "damage";
  const done = message.getAssociatedRolls?.(kind)?.length ?? 0;
  return { item, spell, total, left: Math.max(total - done, 0) };
}
