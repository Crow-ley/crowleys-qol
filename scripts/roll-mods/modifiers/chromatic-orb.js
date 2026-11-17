import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { isDamageMessage, addUsedEntry, sourceOf } from "../rolls.js";
import { rollFromCard } from "../card-rolls.js";

// Chromatic Orb leap (2024): when two or more of the orb's d8s match, it leaps to another creature
// with a new attack and damage roll, as many times as the slot level. The player targets the new
// creature, then clicks. dnd5e reuses the damage type picked for the first orb.
export const chromaticOrb = {
  id: "chromaticOrbLeap",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("chromaticOrbEnabled"),

  findSource(actor, { message, roll }) {
    if (!isDamageMessage(message)) return null;
    const item = message.getAssociatedItem?.();
    if (item?.type !== "spell" || item.identifier !== "chromatic-orb") return null;
    if (!hasMatchingDice(roll, 8)) return null;

    const left = leapsLeft(message);
    if (!left) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.ChromaticOrb.Leap`, { name: item.name, left }), { uses: left });
  },

  async use({ message, source: item, event }) {
    const usage = message.getOriginatingMessage?.();
    if (!usage || usage === message) return;

    // Remembered first, so a second click can't make two leaps from one roll
    await addUsedEntry(message, {
      id: this.id, name: item.name, img: item.img, text: game.i18n.localize(`${I18N}.ChromaticOrb.Leaped`)
    });
    await rollFromCard(usage, { event });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.ChromaticOrb.Used`, { name: entry.name });
  }
};

/** Do two or more of the roll's dice with this many faces show the same number? */
function hasMatchingDice(roll, faces) {
  const seen = new Set();
  for (const die of roll?.dice ?? []) {
    if (die.faces !== faces) continue;
    for (const result of die.results) {
      if (result.active === false || result.discarded) continue;
      if (seen.has(result.result)) return true;
      seen.add(result.result);
    }
  }
  return false;
}

/** Leaps left: the slot level, less every attack on the spell's card after the first. */
function leapsLeft(message) {
  const usage = message.getOriginatingMessage?.();
  if (!usage || usage === message) return 0;
  const item = usage.getAssociatedItem?.({ scaled: true });
  if (!item) return 0;

  const max = item.getRollData().item.level;
  const attacks = usage.getAssociatedRolls?.("attack")?.length ?? 1;
  return Math.max(max - Math.max(attacks - 1, 0), 0);
}
