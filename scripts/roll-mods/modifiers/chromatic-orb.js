import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addUsedEntry } from "../rolls.js";
import { rollFromCard } from "../card-rolls.js";

/**
 * CHROMATIC ORB LEAP (2024 rules)
 *
 * If two or more of the orb's d8s show the same number, the orb leaps to a
 * different creature within 30 feet: a new attack roll and a new damage
 * roll. It can leap as many times as the slot level it was cast with.
 *
 * The button goes under an orb damage roll that has matching d8s. The
 * player targets the new creature, then clicks. The new attack and damage
 * are linked to the spell's card and spend nothing. dnd5e reuses the damage
 * type picked for the first orb, since it remembers the last type per activity.
 */
export const chromaticOrb = {
  id: "chromaticOrbLeap",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "chromaticOrbEnabled");
  },

  /** The spell, if this damage roll lets the orb leap and it has leaps left. */
  findSource(actor, { message, roll }) {
    if (!isDamageMessage(message)) return null;
    const item = message.getAssociatedItem?.();
    if (item?.type !== "spell" || item.identifier !== "chromatic-orb") return null;
    if (!hasMatchingDice(roll, 8)) return null;

    const leaps = leapState(message);
    if (!leaps || leaps.left < 1) return null;

    return {
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      uses: leaps.left,
      label: game.i18n.format(`${I18N}.ChromaticOrb.Leap`, { name: item.name, left: leaps.left })
    };
  },

  /** Roll the leap's attack and damage from the spell's card. */
  async use({ message, source: item, event }) {
    const usage = message.getOriginatingMessage?.();
    if (!usage || usage === message) return;

    // Remembered first, so a second click can't make two leaps from one roll.
    await addUsedEntry(message, {
      id: this.id,
      name: item.name,
      img: item.img,
      text: game.i18n.localize(`${I18N}.ChromaticOrb.Leaped`)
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

/**
 * How many leaps this casting has made and has left. The first attack is
 * the cast itself, so every attack after it on the spell's card is a leap.
 * The most leaps is the level of the slot the spell was cast with.
 * @returns {{ left: number }|null}
 */
function leapState(message) {
  const usage = message.getOriginatingMessage?.();
  if (!usage || usage === message) return null;
  const item = usage.getAssociatedItem?.({ scaled: true });
  if (!item) return null;

  const max = item.getRollData().item.level;
  const attacks = usage.getAssociatedRolls?.("attack")?.length ?? 1;
  return { left: Math.max(max - Math.max(attacks - 1, 0), 0) };
}
